package route

import (
	"net/http"

	"stash/internal/api"
)

func POST(w http.ResponseWriter, r *http.Request) {
	s := api.FromRequest(w, r)
	if s == nil {
		return
	}

	switch r.URL.Query().Get("action") {
	case "upload-cookies":
		s.UploadCookies(w, r)
	case "remove-cookies":
		s.RemoveCookies(w, r)
	default:
		api.UnknownAction(w)
	}
}
