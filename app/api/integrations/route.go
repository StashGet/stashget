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
	case "telegram":
		s.Telegram(w, r)
	case "shortcuts":
		s.ShortcutDownload(w, r)
	case "shortcuts-settings":
		s.ShortcutSettings(w, r)
	default:
		api.UnknownAction(w)
	}
}
