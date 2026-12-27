package route

import (
	"net/http"

	"stash/internal/api"
)

func GET(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}
	s.Events(w, r)
}

func POST(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}

	var req api.DownloadRequest
	if !api.Decode(w, r, &req, 8192) {
		return
	}
	action := r.URL.Query().Get("action")
	switch action {
	case "add":
		api.Result(w, s.Add(req))
	case "urls":
		s.URLs(w)
	case "pause-all":
		api.Result(w, s.PauseAll())
	case "resume-all":
		api.Result(w, s.ResumeAll())
	case "cancel-all":
		if !req.Confirm {
			http.Error(w, "Confirm cancellation of all unfinished downloads.", http.StatusConflict)
			return
		}
		api.Result(w, s.CancelAll())
	case "pause", "resume", "cancel", "clear", "retry":
		if req.ID == "" {
			http.Error(w, "Job unavailable.", http.StatusConflict)
			return
		}
		switch action {
		case "pause":
			api.Result(w, s.Pause(req.ID))
		case "resume":
			api.Result(w, s.Resume(req.ID))
		case "cancel":
			api.Result(w, s.Cancel(req.ID))
		case "clear":
			api.Result(w, s.Clear(req.ID))
		case "retry":
			api.Result(w, s.Retry(req.ID, req.Confirm))
		}
	default:
		api.UnknownAction(w)
	}
}
