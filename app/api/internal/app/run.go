// Modified for Stash desktop startup.
package app

import (
	"database/sql"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"syscall"

	"stash/internal/outbound"

	_ "github.com/mattn/go-sqlite3"
)

func setting(key string, n int) int {
	if s := os.Getenv(key); s != "" {
		v, e := strconv.Atoi(s)
		if e != nil || v < 0 {
			log.Fatal("Invalid ", key)
		}
		return v
	}
	return n
}
func Run(static fs.FS) {
	token := os.Getenv("STASH_DESKTOP_TOKEN")
	if token == "" {
		log.Fatal("Missing service session")
	}
	os.Unsetenv("STASH_DESKTOP_TOKEN")
	syscall.Umask(0077)
	if dir := os.Getenv("STASH_MEDIA_DIR"); dir != "" {
		if !filepath.IsAbs(dir) {
			log.Fatal("Expected an absolute media directory")
		}
		media = filepath.Clean(dir)
		stage = filepath.Join(media, ".stash")
		if os.Getenv("STASH_BROWSER") == "1" {
			stage = filepath.Join(media, ".stash-web")
		}
	}
	reserve = int64(setting("RESERVE_MB", 1024)) << 20
	workers = setting("WORKERS", 4)
	if workers < 1 {
		log.Fatal("Set WORKERS above zero")
	}
	for _, d := range []string{"state", media, stage} {
		if os.MkdirAll(d, 0700) != nil {
			log.Fatal("Cannot create ", d, ". Check folder permissions.")
		}
		if f, e := os.Lstat(d); e != nil || !f.IsDir() {
			log.Fatal("Invalid storage directory")
		}
	}
	if os.Chmod(stage, 0700) != nil {
		log.Fatal("Cannot secure staging")
	}
	// A second server must not restore or clean another process's active queue.
	lock, err := os.OpenFile("state/queue.lock", os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		log.Fatal(err)
	}
	defer lock.Close()
	if syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
		log.Fatal("Queue already in use")
	}
	db, err = sql.Open("sqlite3", "state/stash.db")
	if err != nil {
		log.Fatal("Database unavailable")
	}
	if _, err = db.Exec(schema); err != nil {
		log.Fatal("Database unavailable")
	}
	restore()
	if os.Getenv("STASH_SMOKE") != "1" {
		outbound.StartProxy()
	}
	startTelegram()
	go schedule()
	go pollSubscriptions()
	signal()
	serveDesktop(static, token)
}
