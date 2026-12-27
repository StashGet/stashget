// Desktop entry point adapted from Stash. Electron supplies the static export.
package main

import (
	"os"
	"stash/internal/app"
)

func main() {
	app.Run(os.DirFS(os.Getenv("STASH_WEB")))
}
