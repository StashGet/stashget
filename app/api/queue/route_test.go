package route

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"stash/internal/api"
)

func TestCancel(t *testing.T) {
	for _, tc := range []struct {
		body   string
		code   int
		wantID string
	}{
		{`{"ID":"job-1"}`, 200, "job-1"},
		{`{}`, 409, ""},
		{`{"ID":`, 409, ""},
	} {
		var got string
		handler := api.WithService(http.HandlerFunc(POST), &api.Service{Cancel: func(id string) error {
			if id == "" || got != "" {
				t.Fatal("unexpected cancellation")
			}
			got = id
			return nil
		}})
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("POST", "/api/queue?action=cancel", strings.NewReader(tc.body)))
		if w.Code != tc.code || got != tc.wantID {
			t.Errorf("%s: status %d, cancelled %q", tc.body, w.Code, got)
		}
	}
}
