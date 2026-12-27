package app

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"stash/internal/api"
	"stash/internal/outbound"
)

func addDownload(a api.DownloadRequest) error {
	mu.Lock()
	defer mu.Unlock()
	options := DownloadOptions(a.Options)
	key := a.Inspection
	if key == "" {
		key = a.URL
	}
	p, ok := lookup(key)
	if (a.Inspection != "" && p.Inspection != key) || (p.Inspection != "" && p.parent != a.URL) {
		ok = false
	}
	if !ok || p.Playlist != "" || !p.valid(a.Mode) {
		return errors.New("Inspect this link again.")
	}
	if err := options.outputError(a.Mode, p.Duration); err != nil {
		return err
	}
	if p.protected != (a.Password != "") || !options.valid(p, a.Mode) {
		return errors.New("Invalid download options for this format.")
	}
	if a.Title != "" {
		p.Title = strings.TrimSpace(a.Title)
		if err := validateTitle(p.Title); err != nil {
			return err
		}
	}

	// Resolve a known caption preference before enqueueing. Playlist
	// entries without individual metadata still use the worker fallback.
	if options.CaptionSource == "prefer-auto" {
		_, code, _ := strings.Cut(a.Mode, ":")
		if options.Subtitle != "" {
			code = options.Subtitle
		}
		if auto, known := p.automatic[code]; known {
			options.CaptionSource = "manual"
			if auto {
				options.CaptionSource = "auto"
			}
		}
	}
	next := newJob(time.Now(), 0, a.URL, p.Title, a.Mode, options)
	next.password, next.Protected = a.Password, p.protected
	if a.Mode == "best" {
		next.DirectMP4 = p.direct
		next.genericUntil = p.genericUntil
	}
	return enqueue(next, p.art, a.Confirm, false)
}

func retryDownload(id string, confirm bool) error {
	mu.Lock()
	defer mu.Unlock()
	for _, j := range jobs {
		if j.ID == id && (j.Status == "cancelled" || j.Status == "failed") {
			return enqueue(j, nil, confirm, true)
		}
	}
	return errors.New("Job unavailable.")
}

func clearJob(id string) error {
	mu.Lock()
	defer mu.Unlock()
	for i, j := range jobs {
		if j.ID != id || running[id] != nil || (j.Status != "failed" && j.Status != "complete" && j.Status != "cancelled") {
			continue
		}
		if _, err := db.Exec("DELETE FROM jobs WHERE id=?", id); err != nil {
			return errors.New("Cannot clear this queue entry.")
		}
		if j.Cover {
			os.Remove(filepath.Join("state", "cover-"+id))
		}
		jobs = append(jobs[:i], jobs[i+1:]...)
		return nil
	}
	return errors.New("Job unavailable.")
}

// Caller holds mu through admission, persistence and scheduler notification.
func enqueue(next *Job, art *artwork, confirm, retry bool) error {
	if free() < reserve {
		return errors.New(low)
	}
	for _, j := range jobs {
		if j == next || j.Source != next.Source || !sameDownload(j.Mode, next.Mode) {
			continue
		}
		if j.active() && (!j.temporary() || next.temporary()) {
			return errors.New("This link is already in the queue.")
		}
	}
	if !confirm && existingMedia(next.Source, next.Mode) {
		return errors.New("Already downloaded. Download another copy?")
	}
	before := *next
	if retry {
		next.genericUntil = time.Time{}
		next.Submitted = time.Now().UnixNano()
		next.Status = "queued"
	}
	next.Error = ""
	next.File = ""
	next.Done = 0
	next.Size = 0
	next.Speed = 0
	next.ETA = 0
	if save(next) != nil {
		*next = before
		return errors.New("Could not save download. Check storage and retry.")
	}
	if !retry {
		jobs = append(jobs, next)
		if art != nil {
			go art.attach(next)
		}
	} else {
		for i, j := range jobs {
			if j == next {
				jobs = append(append(jobs[:i], jobs[i+1:]...), j)
				break
			}
		}
	}
	signal()
	return nil
}

// Exports are explicit. Do not include credentials or arbitrary signed query strings.
func exportQueue(w http.ResponseWriter) {
	mu.Lock()
	defer mu.Unlock()
	seen := map[string]bool{}
	links := []string{}
	skipped := 0
	for _, j := range jobs {
		if j.Status == "complete" || seen[j.Source] {
			continue
		}
		u, ok := outbound.MediaURL(j.Source)
		if !ok || j.Protected || j.Options.Cookies || u.Fragment != "" {
			skipped++
			continue
		}
		if u.RawQuery != "" {
			host := strings.ToLower(u.Hostname())
			if (host == "youtube.com" || strings.HasSuffix(host, ".youtube.com")) && u.Path == "/watch" && languageCode.MatchString(u.Query().Get("v")) {
				u.RawQuery = "v=" + u.Query().Get("v")
			} else if host == "youtu.be" {
				u.RawQuery = ""
			} else {
				skipped++
				continue
			}
		}
		link := u.String()
		if !seen[link] {
			links = append(links, link)
			seen[link] = true
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{"URLs": links, "Skipped": skipped})
}
