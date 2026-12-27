// Package api defines the in-process boundary between HTTP and the download engine.
package api

import (
	"context"
	"encoding/json"
	"net/http"
)

type DownloadOptions struct {
	Codec, CaptionSource               string
	Bitrate                            int
	ImageFormat                        string
	ImageSize                          int
	Folder, Prefix, Start, End, Preset string
	Limit                              int
	Paused, Split, Sponsor, Cookies    bool
	Metadata, Chapters, Artwork        bool
	Subtitle, Rate                     string
}

type SubscriptionSettings struct {
	Minutes     int
	Filter      string
	SkipMembers bool
	Disabled    bool
}

type DownloadRequest struct {
	URL, Mode, ID, Title, Password string
	Subscription                   SubscriptionSettings
	Options                        DownloadOptions
	Indices                        []int
	Titles                         map[int]string
	Confirm, SkipExisting          bool
	Inspection                     string
}

type Service struct {
	Cancel, Pause, Resume              func(string) error
	CancelAll, PauseAll, ResumeAll     func() error
	Clear                              func(string) error
	Rename                             func(string, string) error
	Add                                func(DownloadRequest) error
	Retry                              func(string, bool) error
	URLs                               func(http.ResponseWriter)
	Inspect                            func(http.ResponseWriter, *http.Request, string, string, bool, bool)
	Playlist                           func(http.ResponseWriter, *http.Request, DownloadRequest)
	Subscription                       func(http.ResponseWriter, string, DownloadRequest)
	Events, Files, Cover, Preview      http.HandlerFunc
	UploadCookies, RemoveCookies       http.HandlerFunc
	Telegram                           http.HandlerFunc
	ShortcutSettings, ShortcutDownload http.HandlerFunc
}

type serviceKey struct{}

func WithService(handler http.Handler, service *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := context.WithValue(r.Context(), serviceKey{}, service)
		handler.ServeHTTP(w, r.WithContext(ctx))
	})
}

func FromRequest(w http.ResponseWriter, r *http.Request) *Service {
	service, _ := r.Context().Value(serviceKey{}).(*Service)
	if service == nil {
		http.Error(w, "Download service unavailable.", http.StatusServiceUnavailable)
	}
	return service
}

func Decode(w http.ResponseWriter, r *http.Request, dst any, limit int64) bool {
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, limit)).Decode(dst) != nil {
		http.Error(w, "Invalid request.", http.StatusConflict)
		return false
	}
	return true
}

func Result(w http.ResponseWriter, err error) {
	if err != nil {
		http.Error(w, err.Error(), http.StatusConflict)
	}
}

func UnknownAction(w http.ResponseWriter) {
	http.Error(w, "Unknown action.", http.StatusBadRequest)
}
