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

	var req api.DownloadRequest
	if !api.Decode(w, r, &req, 8192) {
		return
	}
	switch r.URL.Query().Get("action") {
	case "create":
		s.Subscription(w, "subscribe", req)
	case "remove":
		s.Subscription(w, "unsubscribe", req)
	case "update":
		s.Subscription(w, "update-subscription", req)
	case "check":
		s.Subscription(w, "check-subscription", req)
	default:
		api.UnknownAction(w)
	}
}
