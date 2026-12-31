package app

import (
	"crypto/sha256"
	"encoding/json"
	"io/fs"
	"net/http"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	downloads "stash/downloads"
	integrations "stash/integrations"
	"stash/internal/api"
	libraryRoutes "stash/library"
	queue "stash/queue"
	settings "stash/settings"
	subscriptionRoutes "stash/subscriptions"
)

type eventSnapshot struct {
	frame     []byte
	filesJSON []byte
	revision  uint64
	digest    [32]byte
	expires   time.Time
}

var libraryRevision atomic.Uint64

type eventStream struct {
	cookies cookieCache
	scanned uint64
	rescan  time.Time
	lock    sync.Mutex
	latest  eventSnapshot
	files   []File
}

// Build at most one immutable frame per second, only while clients are connected.
func (stream *eventStream) snapshot() eventSnapshot {
	stream.lock.Lock()
	defer stream.lock.Unlock()
	if time.Now().Before(stream.latest.expires) {
		return stream.latest
	}

	mu.Lock()
	list := make([]Job, len(jobs))
	for i, j := range jobs {
		list[i] = *j
		list[i].Source = ""
		list[i].Telegram = nil
		list[i].password = ""
	}
	metrics := performance(time.Now())
	mu.Unlock()

	next := stream.latest
	if rev := libraryRevision.Load(); next.filesJSON == nil || stream.scanned != rev || !time.Now().Before(stream.rescan) {
		stream.scanned = rev
		files := library()
		stream.rescan = time.Now().Add(30 * time.Second)
		if next.filesJSON == nil || !slices.Equal(stream.files, files) {
			stream.files = files
			next.filesJSON, _ = json.Marshal(files)
			next.revision++
		}
	}

	configured, summary := stream.cookies.status(time.Now().Unix())
	data, _ := json.Marshal(map[string]any{
		"performance": metrics, "jobs": list, "free": free(), "reserve": reserve,
		"cookies": configured, "cookieSummary": summary, "subscriptions": subscriptions(),
	})
	frame := make([]byte, 0, len(data)+8)
	frame = append(frame, "data: "...)
	frame = append(frame, data...)
	frame = append(frame, '\n', '\n')
	next.frame = frame
	next.digest = sha256.Sum256(data)
	next.expires = time.Now().Add(time.Second)
	stream.latest = next
	return next
}

// Each connection starts with a full snapshot. Only opted-in clients can
// reuse an unchanged Library. Write the cached array without copying it.
func (s eventSnapshot) writeTo(w http.ResponseWriter, compact bool, previousRevision uint64) error {
	if compact && previousRevision == s.revision {
		_, err := w.Write(s.frame)
		return err
	}
	// Insert the files field before the closing brace and SSE delimiter.
	end := len(s.frame) - len("}\n\n")
	for _, part := range [][]byte{s.frame[:end], []byte(`,"files":`), s.filesJSON, s.frame[end:]} {
		if _, err := w.Write(part); err != nil {
			return err
		}
	}
	return nil
}

func (stream *eventStream) events(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store, no-transform")
	compact := r.URL.Query().Get("compact") == "1"
	var revision uint64
	var previous [32]byte
	var sent time.Time
	for {
		snapshot := stream.snapshot()
		if snapshot.revision != revision || snapshot.digest != previous || time.Since(sent) >= 15*time.Second {
			if err := snapshot.writeTo(w, compact, revision); err != nil {
				return
			}
			w.(http.Flusher).Flush()
			revision = snapshot.revision
			previous = snapshot.digest
			sent = time.Now()
		}
		select {
		case <-r.Context().Done():
			return
		case <-time.After(time.Until(snapshot.expires)):
		}
	}
}

func routes(static fs.FS) http.Handler {
	m := http.NewServeMux()
	m.Handle("GET /", http.FileServerFS(static))
	m.HandleFunc("GET /api/queue", queue.GET)
	m.HandleFunc("POST /api/queue", queue.POST)
	m.HandleFunc("GET /api/downloads", downloads.GET)
	m.HandleFunc("POST /api/downloads", downloads.POST)
	m.HandleFunc("GET /api/library", libraryRoutes.GET)
	m.HandleFunc("POST /api/library", libraryRoutes.POST)
	m.HandleFunc("POST /api/subscriptions", subscriptionRoutes.POST)
	m.HandleFunc("POST /api/settings", settings.POST)
	m.HandleFunc("POST /api/integrations", integrations.POST)
	service := &api.Service{
		Cancel:    func(id string) error { return controlJobs("cancel", id, false) },
		Pause:     func(id string) error { return controlJobs("pause", id, false) },
		Resume:    func(id string) error { return controlJobs("resume", id, false) },
		CancelAll: func() error { return controlJobs("cancel", "", true) },
		PauseAll:  func() error { return controlJobs("pause", "", true) },
		ResumeAll: func() error { return controlJobs("resume", "", true) },
		Rename:    func(id, title string) error { mu.Lock(); defer mu.Unlock(); return renameTitle(id, title) },
		Add:       addDownload, Retry: retryDownload, Clear: clearJob, URLs: exportQueue, Inspect: inspect,
		Playlist: func(w http.ResponseWriter, r *http.Request, a api.DownloadRequest) {
			addPlaylist(w, r, a.ID, a.Mode, a.Indices, a.Titles, DownloadOptions(a.Options), a.Password, a.Confirm, a.SkipExisting)
		},
		Subscription: func(w http.ResponseWriter, op string, a api.DownloadRequest) {
			manageSubscription(w, op, a.ID, a.Mode, a.Title, DownloadOptions(a.Options), a.Subscription)
		},
		Events: new(eventStream).events, Files: files, Cover: cover, Preview: itemPreview,
		UploadCookies: uploadCookies, RemoveCookies: removeCookies, Telegram: telegramSettings,
		ShortcutSettings: shortcutSettings, ShortcutDownload: shortcutDownload,
	}
	endpoints := api.WithService(m, service)
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			w.Header().Set("Cache-Control", "no-store")
		}
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'")
		if r.Method == "POST" && r.Header.Get("X-Stash") != "1" {
			http.Error(w, "Forbidden", 403)
			return
		}
		endpoints.ServeHTTP(w, r)
	})
	return http.NewCrossOriginProtection().Handler(handler)
}
