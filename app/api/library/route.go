package route

import (
	"net/http"
	"strings"

	"stash/internal/api"
)

func GET(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}
	q := r.URL.Query()
	switch q.Get("action") {
	case "cover":
		s.Cover(w, r)
	case "file":
		s.Files(w, r)
	default:
		api.UnknownAction(w)
	}
}

func POST(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}

	switch r.URL.Query().Get("action") {
	case "file":
		s.Files(w, r)
	case "rename":
		var req struct{ ID, Title string }
		if api.Decode(w, r, &req, 8192) {
			api.Result(w, s.Rename(req.ID, strings.TrimSpace(req.Title)))
		}
	default:
		api.UnknownAction(w)
	}
}
