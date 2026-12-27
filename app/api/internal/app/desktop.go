package app

import (
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"time"
)

// API requests always run locally. Only UI assets and HMR use Next dev.
func serveDesktop(static fs.FS, token string) {
	address := "127.0.0.1:3211"
	browser := os.Getenv("STASH_BROWSER") == "1"
	if browser {
		address = "127.0.0.1:0"
	} else if os.Getenv("STASH_SMOKE") == "1" {
		address = "127.0.0.1:3212"
	}
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		log.Fatal(err)
	}
	api := routes(static)
	ui := http.FileServerFS(static)
	dev := os.Getenv("STASH_DEV") == "1"
	if dev {
		ui = httputil.NewSingleHostReverseProxy(&url.URL{Scheme: "http", Host: "127.0.0.1:3210"})
	}
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != listener.Addr().String() || r.Header.Get("X-Stash-Desktop") != token {
			http.Error(w, "Forbidden", 403)
			return
		}
		r.Header.Del("X-Stash-Desktop")
		p := r.URL.Path
		if strings.HasPrefix(p, "/api/") {
			api.ServeHTTP(w, r)
			return
		}
		if browser {
			http.NotFound(w, r)
			return
		}
		if !dev {
			w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		}
		ui.ServeHTTP(w, r)
	})
	go func() {
		io.Copy(io.Discard, os.Stdin)
		mu.Lock()
		for _, cancel := range running {
			cancel()
		}
		mu.Unlock()
		os.Exit(0)
	}()
	if browser {
		fmt.Println(listener.Addr().String())
	} else {
		fmt.Println("ready")
	}
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(server.Serve(listener))
}
