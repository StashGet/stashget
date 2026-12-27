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
	s.Preview(w, r)
}

func POST(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}

	var req api.DownloadRequest
	switch r.URL.Query().Get("action") {
	case "inspect":
		if api.Decode(w, r, &req, 8192) {
			s.Inspect(w, r, req.URL, req.Password, req.Options.Cookies, req.Mode == "gallery")
		}
	case "playlist":
		if api.Decode(w, r, &req, 128<<10) {
			s.Playlist(w, r, req)
		}
	default:
		api.UnknownAction(w)
	}
}
