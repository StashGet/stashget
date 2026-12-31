package app

import (
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestCookieUpload(t *testing.T) {
	setup(t)
	must(t, os.Mkdir("state", 0700))
	jar := "# Netscape HTTP Cookie File\n#HttpOnly_.example.org\tTRUE\t/\tTRUE\t0\tfixture\tsample\n"
	upload := func(body string) int { return request("POST", "/api/settings?action=upload-cookies", body).Code }
	r := httptest.NewRequest("POST", "/api/settings?action=upload-cookies", strings.NewReader(jar))
	w := httptest.NewRecorder()
	routes(os.DirFS(".")).ServeHTTP(w, r)
	if w.Code != 403 || cookiesConfigured() {
		t.Fatal("accepted upload without Stash header")
	}
	if upload("\ufeff"+strings.ReplaceAll(jar, "\n", "\r\n")) != 204 || !cookiesConfigured() {
		t.Fatal("upload failed")
	}
	info, err := os.Stat(cookiePath)
	must(t, err)
	if info.Mode().Perm()&0077 != 0 {
		t.Fatal("cookie file permissions")
	}
	for _, bad := range []string{"", "# Netscape HTTP Cookie File\n", jar + "incomplete", strings.Replace(jar, "TRUE", "FALSE", 1), strings.Repeat("x", maxCookies+1)} {
		if upload(bad) < 400 {
			t.Fatal("invalid replacement accepted")
		}
		data, err := os.ReadFile(cookiePath)
		must(t, err)
		if string(data) != jar {
			t.Fatal("invalid upload changed existing file")
		}
	}
	if upload(strings.Replace(jar, "sample", "replacement", 1)) != 204 {
		t.Fatal("replacement failed")
	}
	if request("POST", "/api/settings?action=remove-cookies", "{}").Code != 204 || cookiesConfigured() {
		t.Fatal("removal failed")
	}
}

func TestCookieExpiry(t *testing.T) {
	setup(t)
	must(t, os.Mkdir("state", 0700))
	jar := "# HTTP Cookie File\n# comment\n"
	for _, expiry := range []string{"0", "", "10", "30", "20"} {
		jar += "#HttpOnly_.example.org\tTRUE\t/\tTRUE\t" + expiry + "\tfixture\tsample\n"
	}
	must(t, writePrivateFile(cookiePath, []byte(jar)))
	var cache cookieCache
	if ok, s := cache.status(10); !ok || s == nil || *s != (cookieSummary{Total: 5, Session: 2, Expired: 1, Next: 20}) {
		t.Fatal("incorrect expiry counts")
	}
	if _, s := cache.status(20); s == nil || s.Next != 30 || s.Expired != 2 {
		t.Fatal("stale expiry")
	}
	must(t, writePrivateFile(cookiePath, []byte(strings.Replace(jar, "30", "40", 1))))
	if _, s := cache.status(20); s == nil || s.Next != 40 {
		t.Fatal("stale replacement")
	}
	must(t, os.Remove(cookiePath))
	if ok, s := cache.status(20); ok || s != nil {
		t.Fatal("stale removal")
	}
}
