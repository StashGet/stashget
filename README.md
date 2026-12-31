# Stashget Desktop

A macOS and Windows desktop port of [Stash](https://github.com/StashGet/stash/tree/dc2bfeb1229c25c50c29e91dad6e3cd8f129abf9236ad414b00991e3d40d57c2). Run the Next.js interface in a local browser or Electron. Both use a Go service for downloads, SQLite storage, library streaming and subscriptions. The upstream React components, styles, assets and Go implementation are included under the [Apache 2.0 license](LICENSE).

## Run on macOS

Install Bun 1.5, Node 24 and Xcode Command Line Tools. The project installs a local Node binary on Apple Silicon. Go 1.27.5 or newer with CGO is required to build.

```sh
brew install go ffmpeg yt-dlp gallery-dl
bun install
bun run dev
```

Open [localhost:3000](http://localhost:3000) in a browser. The first API request starts Go automatically. Keep the server running for downloads and scheduled checks. For production, run `bun run build` followed by `bun run start`.

For the desktop window, use `bun run electron:dev`. Paste a public media link on Home. Choose File under Download type on Home for a direct HTTP or HTTPS file link. Track transfers, saved files, and exports in Downloads. Files and videos share the same Downloads/Stashget folder. Removing a history entry keeps the file on disk. The last 200 finished transfers are retained. Retry links and paused transfers last only until you quit. Use Downloads to play the result or Show in Finder to locate it. The File menu opens the media folder with Command-Shift-M. Closing the window keeps downloads running on macOS. Quit with Command-Q to stop the service.

## Manage downloads

In Downloads on desktop, choose **Add files** to paste up to 100 direct HTTP or HTTPS links, one per line. Stashget skips duplicates already in progress. Three direct transfers can be in progress at once. Paused transfers keep their slots until resumed or cancelled. Waiting items can also be paused or cancelled. Media jobs and Library saves run separately.

Search by filename, title, status, or file host. The All, Active, and Finished counts follow the search. Download actions affect matching entries in the selected filter. Direct transfers show estimated time left when both the size and speed are known.

## GitHub Actions builds

Open [Build Stashget](https://github.com/StashGet/stashget/actions/workflows/build.yml) and choose **Run workflow**. Leave **release_tag** empty to test the Apple Silicon DMG and Windows x64 setup EXE without publishing a release. Test builds do not carry trusted publisher signatures.

Pushing a new tag or specifying an existing **release_tag** builds the tagged source, requires signing on both platforms, and publishes the installers and SHA256SUMS after both tests pass. Use a new version tag for each release. Existing draft notes are preserved. Published releases are left untouched.

### Signing configuration

Configure the following in GitHub **Settings → Secrets and variables → Actions** before tagging. Keep credentials out of source control.

- **macOS secrets** — `MAC_CERTIFICATE` (base64 Developer ID Application P12 including the private key), `MAC_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_TEAM_ID`, and `APPLE_APP_PASSWORD` (app-specific password for notarization).
- **Windows secrets** — `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, and `AZURE_CLIENT_SECRET` for an app with certificate profile signing access in Microsoft Artifact Signing.
- **Windows variables** — `SIGNING_ENDPOINT`, `SIGNING_ACCOUNT`, and `SIGNING_PROFILE` for a public trust certificate profile.

## Windows x64

Run the setup EXE to install for the current user. Install FFmpeg (including ffprobe), yt-dlp and gallery-dl on PATH and restart Stashget. Development builds require Node 24, Bun 1.5, Go 1.27.5 or newer and a MinGW-w64 GCC toolchain for SQLite. Run `bun install --frozen-lockfile`, enable CGO, then run `bun run electron:package` and `./scripts/windows-installer.ps1` from PowerShell with Inno Setup 6 installed.

## Build and test

```sh
bun run lint
go -C app/api test ./...
bun run electron:package
bun run electron:test
```

The app is in `build/Stashget-darwin-arm64/Stashget.app` on Apple Silicon. It includes the Go executable and static Next.js export. It requires FFmpeg, ffprobe, yt-dlp and gallery-dl on the target Mac. Run `bash scripts/macos-installer.sh` to create a local test DMG.

Use `bun run electron:build` followed by `bun run electron:start` for a local production preview. The smoke test uses a temporary library and checks the page, preload bridge, event stream, queue API and media byte ranges.

## Local data and networking

- Stashget saves media to the Stashget subfolder of your system Downloads folder (normally `~/Downloads/Stashget`). The packaged app keeps its database and settings in `~/Library/Application Support/Stashget/library/state`. Earlier downloads remain in the adjacent `media` directory. Move completed files into the new folder to see them in Downloads.
- Browser mode keeps its own queue, subscriptions and settings in `~/.stashget/web/state`. The browser and desktop share completed files in `~/Downloads/Stashget`. Deleting a file affects both. Set `STASH_BROWSER_DATA` and `STASH_MEDIA_DIR` to absolute paths for an isolated browser instance. Only one server can use a queue at a time.
- The local Next.js server uses `proxy.ts` to connect browser requests to its Go process on an automatically assigned loopback port. Keep the server local.
- Desktop Go listens on loopback port 3211 and requires a per-launch token supplied by Electron. The downloader uses the upstream loopback proxy on port 18493. External sharing links and Apple Shortcuts are omitted.
- Electron development runs Next.js with Turbopack on port 3210. The Go process runs the grouped handlers directly and proxies only the UI and hot reload to Next.js.
- Electron packaging stages the renderer under `.generated/` and uses Tailwind CLI before the Turbopack static export. The desktop Go service serves those files and handles API requests directly because static exports exclude native routes. Changes to Go or Electron require restarting the development app.

## Project structure

- `app/` contains Home at `/`, Downloads at `/downloads`, Subscriptions at `/subscriptions`, and the shared layout and global CSS.
- `components/` contains the StashApp entry point, feature folders, layout and shared UI.
- `hooks/`, `lib/` and `types/` contain React hooks, frontend utilities and shared TypeScript definitions.
- `electron/` contains the desktop process, preload bridge and packaging script.
- `app/api/` contains one Go module with feature-specific route handlers, the desktop entry point in `cmd/stash/`, and backend packages and tests in `internal/`.
- `public/` contains static assets. The desktop build generates CSS under `.generated/`.

## API routes

Each feature has one `route.go` file. POST requests select an operation through the `action` query parameter, for example `POST /api/queue?action=cancel` with a JSON job ID. The frontend defines the available actions once in `lib/api.ts`. The handlers run in the same Go process as the queue and SQLite connection.

| Endpoint | Operations |
| --- | --- |
| `/api/queue` | Add, cancel, pause, resume, retry, clear, export URLs and stream updates |
| `/api/downloads` | Inspect links, select playlists and preview artwork |
| `/api/library` | Read, delete and rename media or load covers |
| `/api/subscriptions` | Create, update, check and remove subscriptions |
| `/api/settings` | Upload and remove cookies |
| `/api/integrations` | Telegram and Shortcuts handlers |
