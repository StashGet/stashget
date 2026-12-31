import { usePathname, useRouter } from "next/navigation";
import { StashContext } from "@/hooks/useStash";
import { Ellipsis, ImageIcon, Music, Film, Palette, Download, Server } from "lucide-react";
import { useBatch } from "@/hooks/useBatch";
import { post, postBatch, type Action, queueEvents, previewURL } from "@/lib/api";
import { URLTools } from "@/components/downloads/URLTools";
import { AdvancedOptions } from "@/components/downloads/AdvancedOptions";
import { defaults, audioFormats } from "@/lib/downloadSettings";
import { duration } from "@/lib/duration";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Select } from "@/components/ui/Select";
import { Toaster } from "@/components/ui/Toast";
import { toast } from "@/lib/toast-store";
import { libraryItems, sameFiles, titleFor, visibleFiles, type Media } from "@/lib/library";
import { canRetry, availableIndices, isCancellable, isPausable, isRetryable } from "@/lib/queue";
import { useDownloads, isActive } from "@/hooks/useDownloads";
import type { StatusFilter } from "@/components/downloads/StatusFilters";
import { AppNavbar } from "@/components/layout/AppNavbar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { Landscape } from "@/components/layout/Landscape";
import { type Snapshot, type Preview } from "@/types/downloads";
import { views, routes, type View, preferenceKey, readPreferences } from "@/lib/preferences";
import { size } from "@/lib/size";
import { Icon } from "@/components/ui/Icon";
import { EditableTitle } from "@/components/library/EditableTitle";
import { TelegramSettings } from "@/components/settings/TelegramSettings";
import { CookieSettings } from "@/components/settings/CookieSettings";
import { ExtensionSettings } from "@/components/settings/ExtensionSettings";
import { PreferenceSwitch } from "@/components/settings/PreferenceSwitch";

const defaultHeights = [2160, 1440, 1080, 720, 480, 360, 240];
const captionFormats = ["srt", "vtt", "txt", "ttml", "sbv", "scc", "dfxp"];
const imageFormats = ["jpg", "png"];

export default function StashApp({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState(readPreferences);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const navigationDrawer = useRef<HTMLDialogElement>(null);
  const preferencesDialog = useRef<HTMLDialogElement>(null);
  const [systemLight, setSystemLight] = useState(
    () => matchMedia("(prefers-color-scheme: light)").matches,
  );
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: light)");
    const sync = () => setSystemLight(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const light = preferences.systemTheme ? systemLight : preferences.light;
  useLayoutEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", light ? "#f8f7f5" : "#101011");
    document.documentElement.dataset.theme = light ? "light" : "dark";
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    } catch {
      /* Keep settings in memory. */
    }
  }, [preferences, light]);
  const [data, setData] = useState<Snapshot>({
    jobs: [],
    files: [],
    free: -1,
    reserve: 0,
  });
  const [online, connect] = useState(false);
  const [fileChoice, setFileMode] = useState<boolean>();
  const [url, setUrl] = useState("");
  const [names, setNames] = useState<Record<number, string>>({});
  const [preview, show] = useState<Preview>();
  const lastEntry = useRef<number | null>(null);
  const [selectedVideos, selectVideos] = useState<Set<number>>(new Set());
  const [extras, setExtras] = useState({
    Metadata: false,
    Chapters: false,
    Artwork: false,
    Rate: "",
    Subtitle: "",
  });
  const folderDialog = useRef<HTMLDialogElement>(null);
  const [downloadSettings, setSettings] = useState(defaults);
  const folderChoices = useMemo(() => {
    const choices = new Set([
      "", "Videos", "Music", "Podcasts", "Courses", "Clips", "Images",
      downloadSettings.Folder,
    ]);
    for (const { Name } of data.files) {
      const slash = Name.indexOf("/");
      if (slash > 0 && !Name.startsWith("@")) choices.add(Name.slice(0, slash));
    }
    return [...choices, "/custom"];
  }, [data.files, downloadSettings.Folder]);
  const settings = { ...downloadSettings, Paused: !preferences.autoStart };
  const [password, setPassword] = useState("");
  const [cookieRefresh, refreshCookies] = useState(0);
  const [advanced, setAdvanced] = useState(preferences.advanced);
  const [preferredMode, choose] = useState("best");
  const [imageSize, setImageSize] = useState("original");
  const [imageFormat, setImageFormat] = useState("original");
  const [codec, setCodec] = useState("");
  const [bitrate, setBitrate] = useState("");
  const [captionSource, setCaptionSource] = useState("");
  const [container, setContainer] = useState("original");
  const [language, setLanguage] = useState("");
  const [error, warn] = useState("");
  const [libraryQuery, searchLibrary] = useState("");
  const [subscriptionQuery, searchSubscriptions] = useState("");
  const router = useRouter();
  const pathname = usePathname().replace(/\/$/, "") || "/";
  const downloads = useDownloads();
  const view = views.find(name => routes[name] === pathname) ?? "Home";
  const setView = useCallback((name: View) => router.push(routes[name]), [router]);
  const [selected, selectFile] = useState<Media>();
  const input = useRef<HTMLInputElement>(null);
  const browsing = view === "Downloads";
  const focusTarget = useRef<View | null>(null);
  const focusInput = useCallback((target: View) => {
    if (target === view) {
      input.current?.focus();
      input.current?.select();
    } else {
      focusTarget.current = target;
      setView(target);
    }
  }, [view, setView]);
  useEffect(() => {
    if (focusTarget.current === view) {
      focusTarget.current = null;
      focusInput(view);
    }
  }, [view, focusInput]);
  useEffect(() => {
    if (!browsing || window.stashDesktop) return;
    function find(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f" &&
          !document.querySelector("dialog[open]")) {
        event.preventDefault();
        focusInput("Downloads");
      }
    }
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, [browsing, focusInput]);
  const dialog = useRef<HTMLDialogElement>(null);
  const alertDialog = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState<{
    title: string;
    message: string;
    label: string;
    resolve: (accepted: boolean) => void;
  }>();
  function ask(title: string, message: string, label: string) {
    return new Promise<boolean>((resolve) => {
      setQuestion({ title, message, label, resolve });
      alertDialog.current?.showModal();
    });
  }
  const cancelAllDialog = useRef<HTMLDialogElement>(null);
  const subscriptions = view === "Subscriptions";
  const home = view === "Home";
  const query = subscriptions ? subscriptionQuery : libraryQuery;
  function search(value: string) {
    if (subscriptions) searchSubscriptions(value);
    else {
      queueBatch.setIds(undefined);
      searchLibrary(value);
    }
  }
  const term = query.trim().toLowerCase();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const stream = new EventSource(queueEvents);
    let last: Map<string, string> | undefined;
    let previousFiles: Media[] | undefined;
    stream.onmessage = (e) => {
      const update: Omit<Snapshot, "files"> & { files?: Media[] } = JSON.parse(e.data);
      const next: Snapshot = { ...update, files: update.files ?? previousFiles ?? [] };
      if (last)
        for (const job of next.jobs) {
          if (!last.has(job.ID) || last.get(job.ID) === job.Status) continue;
          if (job.Status === "failed")
            toast.error("Download failed", { description: job.Error });
        }
      if (previousFiles && sameFiles(previousFiles, next.files)) {
        next.files = previousFiles;
      } else if (previousFiles) {
        const known = new Set(previousFiles.map((file) => file.ID));
        const added = next.files.filter((file) => !known.has(file.ID));
        if (added.length === 1)
          toast.success("Download complete", { description: titleFor(added[0]) });
        else if (added.length > 1)
          toast.success(added.length + " files added to Downloads");
      }
      previousFiles = next.files;
      last = new Map(next.jobs.map((job) => [job.ID, job.Status]));
      setData(next);
      connect(true);
    };
    stream.onerror = () => connect(false);
    return () => stream.close();
  }, []);
  const fileMode = !!window.stashDesktop && (fileChoice ??
    /\.(zip|7z|rar|tar|gz|xz|bz2|pdf|dmg|pkg|iso|exe|msi|apk|docx?|xlsx?|pptx?|csv|epub|txt)$/i.test(url.trim().split(/[?#]/)[0]));
  const directImage = /\.(jpe?g|png|gif|webp|avif)$/i.test(
    url.trim().split(/[?#]/)[0],
  );
  const requestGallery = preferredMode === "gallery" || directImage;
  const gallery = requestGallery || !!preview?.Gallery;
  const useCookies = !!data.cookies && settings.Cookies;
  useEffect(() => {
    if (fileMode || !url.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const p: Preview = await (
          await post(
            "inspect",
            {
              URL: url.trim(),
              Password: requestGallery ? "" : password,
              Mode: requestGallery ? "gallery" : "",
              Options: { Cookies: useCookies },
            },
            controller.signal,
          )
        ).json();
        if (!controller.signal.aborted) {
          show(p);
          lastEntry.current = null;
          selectVideos(new Set(availableIndices(p)));
          setLanguage(p.Captions?.[0]?.Code ?? (p.Playlist ? "en" : ""));
        }
      } catch (e) {
        if (!controller.signal.aborted) warn((e as Error).message);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fileMode, url, password, useCookies, cookieRefresh, requestGallery]);
  function edit(value: string) {
    if (!value || (url && value !== url)) setPassword("");
    resetInspection();
    if (!value || (url && !value.startsWith(url) && !url.startsWith(value))) setFileMode(undefined);
    setUrl(value);
  }
  async function downloadFile() {
    if (!window.stashDesktop || !url.trim() || low) return;
    try {
      await window.stashDesktop.addDownload(url.trim());
      edit("");
      setQueueFilter("All");
      searchLibrary("");
      queueBatch.setIds(undefined);
      setView("Downloads");
    } catch (error) {
      toast.error(error instanceof Error && error.message.includes("already queued")
        ? "This link is already queued." : "Paste a direct HTTP or HTTPS file link.");
    }
  }
  async function updateCookies(file?: File) {
    if (file && file.size > 4 * 1024 * 1024) {
      toast.error("Choose a cookies.txt file up to 4 MB.");
      return;
    }
    const action = file ? (data.cookies ? "Replace" : "Upload") : "Remove";
    if (
      !(await ask(
        action + " cookies?",
        file
          ? "Only upload cookies for sites you trust. Everyone using this Stash server can use the session."
          : "New downloads and subscriptions using these cookies will lose access. Running downloads may keep their copy.",
        action,
      ))
    )
      return;
    setBusy(true);
    try {
      await post(file ? "uploadCookies" : "removeCookies", file);
      setData((prev) => ({ ...prev, cookies: !!file, cookieSummary: null }));
      setSettings((prev) => ({ ...prev, Cookies: !!file }));
      resetInspection();
      refreshCookies((n) => n + 1);
      toast.success(file ? "Cookies uploaded and enabled" : "Cookies removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function act(action: Action, body: object = {}) {
    setBusy(true);
    try {
      let response: Response;
      try {
        response = await post(action, body);
      } catch (e) {
        const msg = (e as Error).message;
        if (!msg.startsWith("Already downloaded")) throw e;
        if (!(await ask("Download another copy?", msg, "Download"))) return;
        response = await post(action, { ...body, Confirm: true });
      }
      if (action === "add" || action === "playlist") {
        edit("");
        setQueueFilter("All");
        searchLibrary("");
        queueBatch.setIds(undefined);
        setView("Downloads");
        if (action === "playlist") {
          const result = await response.json();
          const message = `Queued ${result.Added} download${result.Added === 1 ? "" : "s"}`;
          if (result.Skipped)
            toast.warning(message, {
              description: `Skipped ${result.Skipped} due to limits or duplicates.`,
            });
          else toast.success(message);
        } else toast.success("Download queued");
      } else if (action === "deleteFile") toast.success("File deleted");
      else {
        if (action === "retry") setQueueFilter("All");
        if (action === "subscribe") {
          searchSubscriptions("");
          setView("Subscriptions");
        }
        const messages: Record<string, string> = {
          "subscribe": "Watching for new playlist videos",
          "unsubscribe": "Subscription removed",
          "checkSubscription": "Subscription check requested",
          "clear": "Download entry cleared",
          "retry": "Retry queued",
          "resume": "Download queued to resume",
          "pause": "Pause requested",
          "pauseAll": "Pausing all queued and downloading items",
          "resumeAll": "All paused downloads queued to resume",
          "cancelAll": "Cancelling all unfinished downloads",
          "cancel": "Cancellation requested",
        };
        if (messages[action]) toast.info(messages[action]);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const low = data.free < data.reserve;
  const library = useMemo(
    () => (view === "Downloads" ? libraryItems(data.files) : []),
    [view, data.files],
  );
  const files = useMemo(
    () => visibleFiles(library, term),
    [library, term],
  );
  const confirmDelete = useCallback((file: Media) => {
    selectFile(file);
    dialog.current?.showModal();
  }, []);
  const queueBatch = useBatch();
  const batchProps = { ask, disabled: busy || !online };
  const [queueFilter, setQueueFilter] = useState<StatusFilter>("All");
  const activeCount = data.jobs.filter(job => !isRetryable(job)).length + downloads.filter(isActive).length;
  const indexed = useMemo(() => new Set(library.map(file => file.Name)), [library]);
  const jobs = data.jobs.filter(job => !term ||
    [job.Title, job.File, job.Status, job.Mode].some(value => value?.toLowerCase().includes(term)));
  const matches = downloads.filter(row => {
    if (row.status === "completed" && indexed.has(row.name)) return false;
    return !term || [row.name, row.source, row.status].some(value => value.toLowerCase().includes(term));
  });
  const all = jobs.length + matches.length + files.length;
  const active = jobs.filter(job => !isRetryable(job)).length + matches.filter(isActive).length;
  const counts = { All: all, Active: active, Finished: all - active };
  const queueJobs = jobs.filter(job =>
    queueFilter === "All" || isRetryable(job) === (queueFilter === "Finished"));
  const transfers = matches.filter(row =>
    queueFilter === "All" || isActive(row) === (queueFilter === "Active"));
  const queueRows = [...queueJobs, ...transfers.filter(row => row.status !== "completed").map(row => ({
    ID: row.id, Title: row.name, Status: row.status, desktop: true, retryable: row.retryable,
  }))];
  const retryable = queueRows.filter(isRetryable);
  const failedCount = retryable.filter((job) => job.Status === "failed").length;
  const cancelledCount = retryable.length - failedCount;
  const breakdown = [
    failedCount && failedCount + " failed",
    cancelledCount && cancelledCount + " cancelled",
  ]
    .filter(Boolean)
    .join(" · ");
  function addSubscription() {
    if (gallery) {
      edit("");
      choose("best");
    }
    setFileMode(undefined);
    focusInput("Home");
    setAdvanced(true);
  }
  async function handleBulk(action: "retry" | "clear" | "pause" | "resume" | "cancel") {
    const targets = action === "retry" ? retryable.filter(canRetry)
      : action === "clear" ? retryable
      : action === "pause" ? queueRows.filter(isPausable)
      : action === "resume" ? queueRows.filter(canResume)
      : cancellable;
    if (
      action === "clear" &&
      !(await ask(
        "Clear these downloads?",
        breakdown + ". This removes the entries from the queue.",
        "Clear all",
      ))
    )
      return;
    setBusy(true);
    try {
      const { failed, reason } = await postBatch(action, targets);
      const count = targets.length - failed.size;
      const result =
        ({ retry: "Queued", clear: "Cleared", pause: "Paused", resume: "Resumed", cancel: "Cancelled" }[action]) +
        " " +
        count +
        " of " +
        targets.length +
        (targets.length === 1 ? " download" : " downloads");
      if (reason) toast.warning(result, { description: reason });
      else toast.success(result);
    } finally {
      setBusy(false);
    }
  }
  const canResume = (j: { Status?: string }) => j.Status === "paused" || j.Status === "interrupted";
  const canPauseAll = queueRows.some(isPausable);
  const canResumeAll = queueRows.some(canResume);
  const cancellable = queueRows.filter(isCancellable);
  const available = availableIndices(preview);
  const allSelected =
    available.length > 0 && selectedVideos.size === available.length;
  const heights = preview?.Heights ?? defaultHeights;
  const tracks = preview?.Captions ?? [];
  const trackLabels = new Map(tracks.map((track) => {
    const name = track.Name.replace(/ *\(auto-generated\)$/i, "");
    const label = name === track.Code ? name : name + " (" + track.Code + ")";
    return [track.Code, label + (track.Auto ? " · Auto" : "")];
  }));
  const trackCodes = Array.from(trackLabels.keys());
  const playlistTracks = !!preview?.Playlist && !gallery;
  const supported =
    !preview ||
    (audioFormats.includes(preferredMode)
      ? preview.Audio
      : imageFormats.includes(preferredMode)
        ? preview.HasThumbnail
        : captionFormats.includes(preferredMode)
          ? tracks.length > 0 || playlistTracks
          : preview.Video &&
            (preferredMode === "best" ||
              preferredMode === "worst" ||
              heights.includes(Number(preferredMode))));
  const mode = gallery
    ? "gallery"
    : supported
      ? preferredMode
      : preview?.Video
        ? "best"
        : "audio";
  const audio = audioFormats.includes(mode);
  const captions = captionFormats.includes(mode);
  const image = imageFormats.includes(mode);
  const singleImage =
    preview?.Gallery && preview.Items?.length === 1
      ? preview.Items[0]
      : undefined;
  const type = gallery
    ? "Gallery"
    : audio
      ? "Audio"
      : image
        ? "Thumbnail"
        : captions
          ? "Captions"
          : "Video";
  const canEmbed = audio || type === "Video";
  const canArtwork =
    ((type === "Video" && container !== "original") ||
      (audio && ["mp3", "m4a", "flac", "opus"].includes(mode))) &&
    (!preview || preview.Playlist || preview.HasThumbnail);
  const bitrates =
    mode === "mp3"
      ? ["", "320", "192", "128"]
      : mode === "m4a"
        ? ["", "192", "128"]
        : [];
  const options = {
    Codec: type === "Video" && container !== "ios" ? codec : "",
    Bitrate: bitrates.includes(bitrate) ? Number(bitrate) : 0,
    CaptionSource:
      captions ||
      (type === "Video" && tracks.some((t) => t.Code === extras.Subtitle))
        ? captionSource
        : "",
    ImageSize: gallery && imageSize !== "original" ? Number(imageSize) : 0,
    ImageFormat: gallery && imageFormat !== "original" ? imageFormat : "",
    Folder: settings.Folder.trim(),
    Prefix: settings.Prefix.trim(),
    Start: canEmbed ? settings.Start.trim() : "",
    End: canEmbed ? settings.End.trim() : "",
    Split: canEmbed && settings.Split,
    Sponsor: canEmbed && settings.Sponsor,
    Limit: Number(settings.Limit),
    Preset: canEmbed ? settings.Preset : "",
    Cookies: useCookies,
    Rate: extras.Rate,
    Metadata: canEmbed && extras.Metadata,
    Chapters: canEmbed && extras.Chapters,
    Artwork: !!canArtwork && extras.Artwork,
    Subtitle:
      type === "Video" && tracks.some((t) => t.Code === extras.Subtitle)
        ? extras.Subtitle
        : "",
  };
  const automaticOptions = { ...options, Paused: settings.Paused };
  const output = captions
    ? mode + ":" + language
    : type === "Video" && container !== "original"
      ? container + ":" + mode
      : mode;
  const queueDialog = useRef<HTMLDialogElement>(null);
  const bulk = (
    <>
      <button title="Download actions" aria-label="Download actions" aria-haspopup="dialog"
        onClick={() => queueDialog.current?.showModal()}>
        <Ellipsis size={18} />
      </button>
      <dialog
        ref={queueDialog}
        aria-labelledby="queue-actions-title"
        className="queue-actions"
      >
        <h2 id="queue-actions-title">Download actions</h2>
        {cancellable.length > 1 && canPauseAll && (
          <button
            disabled={busy || !online}
            onClick={() => {
              queueDialog.current?.close();
              void handleBulk("pause");
            }}
          >
            Pause all
          </button>
        )}
        {cancellable.length > 1 && canResumeAll && (
          <button
            disabled={busy || low || !online}
            onClick={() => {
              queueDialog.current?.close();
              void handleBulk("resume");
            }}
          >
            Resume all
          </button>
        )}
        {retryable.length > 0 && (
          <>
            <small>{breakdown}</small>
            <button
              disabled={busy || low || !online || !retryable.some(canRetry)}
              onClick={() => {
                queueDialog.current?.close();
                void handleBulk("retry");
              }}
            >
              Retry all
            </button>
            <button
              className="cancel-all"
              disabled={busy || !online}
              onClick={() => {
                queueDialog.current?.close();
                void handleBulk("clear");
              }}
            >
              Clear all
            </button>
          </>
        )}
        {cancellable.length > 1 && (
          <button
            className="cancel-all"
            disabled={busy || !online}
            onClick={() => {
              queueDialog.current?.close();
              cancelAllDialog.current?.showModal();
            }}
          >
            Cancel all
          </button>
        )}
        <button onClick={() => queueDialog.current?.close()}>Close</button>
      </dialog>
    </>
  );
  function resetInspection() {
    show(undefined);
    warn("");
    selectVideos(new Set());
    setNames({});
  }
  const handleCommand = useEffectEvent((action: import("@/types/desktop").DesktopCommand) => {
    if (typeof action !== "string") {
      if (!preferences.extensionEnabled) {
        toast.warning("Browser links are disabled. Enable them in Extensions.");
        return;
      }
      for (const modal of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
        modal.close("cancel");
      }
      if (url !== action.url) edit(action.url);
      setPassword("");
      setFileMode(preferences.extensionDirect || action.mode === "file" ? true : undefined);
      setQueueFilter("All");
      searchLibrary("");
      queueBatch.setIds(undefined);
      focusInput("Home");
      window.scrollTo(0, 0);
      return;
    }
    if (document.querySelector("dialog[open]")) return;
    if (action === "settings") {
      setSettingsOpen(true);
      preferencesDialog.current?.showModal();
      return;
    }
    const destination = views.find(name => name === action);
    if (destination) setView(destination);
    if (action === "download" || action === "find") {
      focusInput(action === "download" ? "Home" : "Downloads");
    }
    window.scrollTo(0, 0);
  });
  useEffect(() => window.stashDesktop?.onCommand(action => void handleCommand(action)), []);
  const extensionSettings = window.stashDesktop ? (
    <ExtensionSettings options={preferences}
      update={change => setPreferences(prev => ({ ...prev, ...change }))} />
  ) : null;
  return (
    <>
      <AppSidebar
        drawer={navigationDrawer}
        open={preferences.sidebarOpen}
        view={view}
        activeCount={activeCount}
        onViewChange={setView}
      />
      <AppNavbar
        onOpenDrawer={() => navigationDrawer.current?.showModal()}
        sidebarOpen={preferences.sidebarOpen}
        onToggleSidebar={() => setPreferences(prev => ({ ...prev, sidebarOpen: !prev.sidebarOpen }))}
        light={light}
        onToggleTheme={() => setPreferences({ ...preferences, systemTheme: false, light: !light })}
        onSettings={() => {
          setSettingsOpen(true);
          preferencesDialog.current?.showModal();
        }}
      >
        {browsing && (
          <div className="navbar-search">
            <Icon name="search" />
            <input
              ref={input}
              type="search"
              aria-label="Search downloads"
              placeholder="Search downloads…"
              value={query}
              onChange={event => search(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  search("");
                }
              }}
            />
          </div>
        )}
      </AppNavbar>
      <main className="wrap">
        {view !== "Extensions" && <section
          className={home ? "composer home-composer" : "composer"}
          aria-label={home ? "Home" : undefined}
        >
          {preferences.landscape && <Landscape lightMode={light} />}
          {!browsing && (
            <div className="input url">
              <Icon name={home ? "link" : "search"} />
              <input
                ref={input}
                key={view}
                onKeyDown={event => {
                  if (home && fileMode && event.key === "Enter") void downloadFile();
                }}
                aria-label={home ? fileMode ? "File URL" : "Media URL" : "Search " + view.toLowerCase()}
                type={home ? "url" : "search"}
                placeholder={
                  home && fileMode ? "Paste a direct file link…" : home
                    ? gallery
                      ? "Paste a gallery or image link…"
                      : "Paste a link or playlist…"
                    : "Search subscriptions…"
                }
                value={home ? url : query}
                onChange={(e) =>
                  home ? edit(e.target.value) : search(e.target.value)
                }
              />
              {(home ? url : query) ? (
                <button
                  aria-label={home ? "Clear link" : "Clear search"}
                  onClick={() => {
                    if (home) edit("");
                    else search("");
                    input.current?.focus();
                  }}
                >
                  <Icon name="close" />
                </button>
              ) : (
                home && (
                  <button
                    onClick={async () => {
                      try {
                        edit(await navigator.clipboard.readText());
                      } catch {
                        toast.error(
                          "Clipboard unavailable. Paste directly in the link field.",
                        );
                      }
                    }}
                  >
                    <Icon name="paste" />
                    Paste
                  </button>
                )
              )}
              {subscriptions && (
                <button className="add-subscription" onClick={addSubscription}>
                  Add playlist
                </button>
              )}
            </div>
          )}
          {home && !fileMode && (
            <div role="status" className={error ? "error" : "loading"}>
              {error || (!preview && url.trim() ? "Inspecting link…" : "")}
            </div>
          )}
          {home && error && !fileMode && (
            <div className="actions">
              <button aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
                Advanced options
              </button>
              {!requestGallery && <button onClick={() => {
                resetInspection();
                choose("gallery");
              }}>Try gallery</button>}
              {window.stashDesktop && <button onClick={() => {
                resetInspection();
                setFileMode(true);
              }}>Use direct file</button>}
            </div>
          )}
          {home && url.trim() && (fileMode || preview) && (
            <div className="card preview" aria-label="Download options">
              {preview && !fileMode && (
                <div className="row">
                  {preview.Thumb && (
                    <img
                      key={preview.Thumb}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      src={preview.Thumb}
                      onError={(event) => { event.currentTarget.hidden = true; }}
                    />
                  )}
                  <div>
                    {preview.Playlist && !singleImage ? (
                      <strong title={preview.Title}>{preview.Title}</strong>
                    ) : (
                      <EditableTitle
                        title={
                          names[0] ?? singleImage?.Title ?? preview.Title
                        }
                        onDraft={(name) => setNames({ 0: name })}
                      />
                    )}
                    <small>
                      {singleImage?.Format ?? preview.Source}
                      {preview.Duration > 0 &&
                        " · " + duration(preview.Duration)}
                      {preview.Estimates[mode] > 0 &&
                        " · About " + size(preview.Estimates[mode])}
                    </small>
                  </div>
                  {preview.Items && !singleImage && (
                    <div className="selection">
                      <span role="status">
                        {selectedVideos.size}/{available.length}
                        <span> selected</span>
                      </span>
                      <PreferenceSwitch
                        label="Select all"
                        checked={allSelected}
                        disabled={busy || !available.length}
                        onChange={(checked) =>
                          selectVideos(new Set(checked ? available : []))
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              <div className="options">
                <Select
                  showLabel
                  label="Download type"
                  display={(v) =>
                    v === "Gallery" && singleImage ? "Image" : v
                  }
                  value={fileMode ? "File" : type}
                  options={[
                    ...(directImage || (preview?.Gallery && !requestGallery)
                      ? ["Gallery"]
                      : [
                          ...(!preview || gallery || preview.Video
                            ? ["Video"]
                            : []),
                          ...(!preview || gallery || preview.Audio
                            ? ["Audio"]
                            : []),
                          ...(!preview || gallery || preview.HasThumbnail
                            ? ["Thumbnail"]
                            : []),
                          ...(!preview ||
                          gallery ||
                          playlistTracks ||
                          tracks.length
                            ? ["Captions"]
                            : []),
                          "Gallery",
                        ]),
                    ...(window.stashDesktop ? ["File"] : []),
                  ]}
                  onChange={(v) => {
                    setFileMode(v === "File");
                    if (v === "File") {
                      resetInspection();
                      return;
                    }
                    if ((v === "Gallery") !== gallery) resetInspection();
                    choose(
                      v === "Gallery"
                        ? "gallery"
                        : v === "Video"
                          ? "best"
                          : v === "Audio"
                            ? "audio"
                            : v === "Thumbnail"
                              ? "jpg"
                              : "srt",
                    );
                  }}
                />
                {fileMode ? (
                  <button className="primary" disabled={!url.trim() || low} onClick={downloadFile}>
                    <Icon name="download" /> Download
                  </button>
                ) : <>
                {type === "Video" && (
                  <Select
                    showLabel
                    label="Quality"
                    value={mode}
                    onChange={choose}
                    options={["best", ...heights.map(String), "worst"]}
                    display={(v) =>
                      v === "best"
                        ? "Best quality"
                        : v === "worst"
                          ? "Lowest quality"
                          : "Up to " + v + "p"
                    }
                  />
                )}
                {bitrates.length > 0 && (
                  <Select
                    showLabel
                    label="Audio bitrate"
                    value={bitrates.includes(bitrate) ? bitrate : ""}
                    options={bitrates}
                    onChange={setBitrate}
                    display={(v) => (v ? v + " kbps" : "Best quality")}
                  />
                )}
                {captions && playlistTracks && (
                  <label className="dropdown language-input">
                    <span className="field-label">Caption language</span>
                    <input
                      aria-label="Caption language"
                      value={language}
                      placeholder="en"
                      maxLength={40}
                      onChange={(e) => setLanguage(e.target.value)}
                    />
                  </label>
                )}
                {captions && preview && !playlistTracks && (
                  <Select
                    showLabel
                    label="Caption language"
                    options={trackCodes}
                    value={language}
                    onChange={setLanguage}
                    display={(v) => trackLabels.get(v) ?? v}
                  />
                )}
                {gallery ? (
                  <>
                    <Select
                      showLabel
                      label="Quality"
                      value={imageSize}
                      options={["original", "2160", "1080", "720", "480"]}
                      display={(v) =>
                        v === "original"
                          ? "Original size"
                          : "Up to " + v + " px"
                      }
                      onChange={(v) => {
                        setImageSize(v);
                        if (v !== "original" && imageFormat === "original")
                          setImageFormat(
                            ["JPG", "JPEG"].includes(singleImage?.Format ?? "")
                              ? "jpg"
                              : "png",
                          );
                      }}
                    />
                    <Select
                      showLabel
                      label="Format"
                      value={imageFormat}
                      options={["original", "jpg", "png"]}
                      display={(v) =>
                        v === "original" ? "Original" : v.toUpperCase()
                      }
                      onChange={(v) => {
                        setImageFormat(v);
                        if (v === "original") setImageSize("original");
                      }}
                    />
                  </>
                ) : (
                  <Select
                    showLabel
                    label="Format"
                    value={type === "Video" ? container : mode}
                    onChange={type === "Video" ? setContainer : choose}
                    options={
                      audio
                        ? audioFormats
                        : image
                          ? imageFormats
                          : captions
                            ? captionFormats
                            : ["original", "mp4", "mkv", "ios"]
                    }
                    display={(v) =>
                      v === "ios"
                        ? "iOS compatible"
                        : v === "audio" || v === "original"
                          ? "Original"
                          : v.toUpperCase()
                    }
                  />
                )}
                <Select
                  showLabel
                  label="Save to folder"
                  value={settings.Folder}
                  onChange={(Folder) => {
                    if (Folder === "/custom") {
                      folderDialog.current?.showModal();
                    } else {
                      setSettings({ ...downloadSettings, Folder });
                    }
                  }}
                  options={folderChoices}
                  display={(s) =>
                    s === "/custom" ? "New folder…" : s || "Default"
                  }
                />
                <button
                  className="advanced-toggle"
                  aria-expanded={advanced}
                  onClick={() => setAdvanced(!advanced)}
                >
                  <Icon name="filter" /> Advanced options
                </button>
                <button
                  className="primary"
                  disabled={
                    !preview ||
                    (captions && !language.trim()) ||
                    busy ||
                    low ||
                    !online ||
                    Object.entries(names).some(
                      ([i, name]) =>
                        (!preview.Playlist || selectedVideos.has(Number(i))) &&
                        !name.trim(),
                    ) ||
                    (!!preview.Playlist && !selectedVideos.size)
                  }
                  onClick={() =>
                    preview?.Playlist
                      ? act("playlist", {
                          ID: preview.Playlist,
                          Mode: output,
                          Options: options,
                          Password: gallery ? "" : password,
                          Indices: [...selectedVideos],
                          Titles: Object.fromEntries(
                            Object.entries(names).filter(([i]) =>
                              selectedVideos.has(Number(i)),
                            ),
                          ),
                        })
                      : act("add", {
                          Inspection: preview?.Inspection,
                          URL: url.trim(),
                          Mode: output,
                          Options: options,
                          Password: gallery ? "" : password,
                          Title: names[0],
                        })
                  }
                >
                  <Icon name="download" />
                  Download
                </button>
                </>}
              </div>
              {preview && !fileMode && preview.Items && !singleImage && (
                <fieldset className="playlist" disabled={busy}>
                  <legend className="sr-only">
                    Choose items to download
                  </legend>
                  {preview.Truncated && (
                    <small>Showing the first 200 images.</small>
                  )}
                  <div className="entries">
                    {preview.Items.map((item, i) => (
                      <div
                        className="entry"
                        key={preview.Playlist + "-" + i}
                      >
                        <button
                          type="button"
                          className="entry-cover"
                          aria-label={names[i] ?? item.Title}
                          aria-pressed={selectedVideos.has(i)}
                          disabled={item.Unavailable}
                          onClick={(event) => {
                            const next = new Set(selectedVideos);
                            const start = event.shiftKey
                              ? (lastEntry.current ?? i)
                              : i;
                            const remove = next.has(i);
                            for (const n of available) {
                              if (
                                n < Math.min(i, start) ||
                                n > Math.max(i, start)
                              )
                                continue;
                              if (remove) next.delete(n);
                              else next.add(n);
                            }
                            lastEntry.current = i;
                            selectVideos(next);
                          }}
                        >
                          {item.Audio ? (
                            <Music />
                          ) : preview.Gallery ? (
                            <ImageIcon />
                          ) : (
                            <Film />
                          )}
                          {!item.Unavailable && !item.Audio && (
                            <img
                              alt=""
                              loading="lazy"
                              decoding="async"
                              src={
                                previewURL(preview.Playlist!, i)
                              }
                              onError={(e) => {
                                e.currentTarget.hidden = true;
                              }}
                            />
                          )}
                          <span className="entry-index">{i + 1}</span>
                          {(item.Unavailable ||
                            item.Format ||
                            item.Duration > 0) && (
                            <span className="entry-info">
                              {item.Unavailable
                                ? "Unavailable"
                                : item.Format || duration(item.Duration)}
                            </span>
                          )}
                        </button>
                        {item.Unavailable ? (
                          <strong>{item.Title}</strong>
                        ) : (
                          <EditableTitle
                            title={names[i] ?? item.Title}
                            onDraft={(name) =>
                              setNames((prev) => ({ ...prev, [i]: name }))
                            }
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          )}
          {home && !fileMode && (
            <>
              {advanced && (
                <AdvancedOptions
                  value={settings}
                  change={(next) => {
                    if (settings.Cookies !== next.Cookies) resetInspection();
                    if (settings.Paused !== next.Paused)
                      setPreferences({
                        ...preferences,
                        autoStart: !next.Paused,
                      });
                    setSettings(next);
                  }}
                  password={password}
                  setPassword={(value) => {
                    resetInspection();
                    setPassword(value);
                  }}
                  gallery={gallery}
                  media={canEmbed}
                  playlist={!!preview?.Playlist}
                  cookies={data.cookies}
                  updateCookies={updateCookies}
                  busy={busy || !online}
                  subscribe={() =>
                    act("subscribe", {
                      ID: preview?.Playlist,
                      Mode: output,
                      Options: automaticOptions,
                      Subscription: {
                        Minutes: Number(settings.Minutes || 60),
                        Filter: settings.Filter,
                        SkipMembers: settings.SkipMembers,
                      },
                    })
                  }
                  bulk={
                    <URLTools
                      disabled={busy || !online}
                      empty={!data.jobs.length}
                      mode={output}
                      options={automaticOptions}
                    />
                  }
                >
                  {type === "Video" && container !== "ios" && (
                    <Select
                      showLabel
                      label="Preferred video codec"
                      options={["", "h264", "h265", "av1", "vp9"]}
                      value={codec}
                      onChange={setCodec}
                      display={(v) =>
                        v === "h264"
                          ? "H.264"
                          : v === "h265"
                            ? "H.265 (HEVC)"
                            : v.toUpperCase() || "Auto"
                      }
                    />
                  )}
                  {(captions || (type === "Video" && tracks.length > 0)) && (
                    <Select
                      showLabel
                      label="Caption source"
                      options={["", "prefer-auto", "manual", "auto"]}
                      value={captionSource}
                      onChange={setCaptionSource}
                      display={(v) =>
                        v === "manual"
                          ? "Manual only"
                          : v === "auto"
                            ? "Automatic only"
                            : v === "prefer-auto"
                              ? "Prefer automatic"
                              : "Prefer manual"
                      }
                    />
                  )}
                  <Select
                    showLabel
                    label="Speed limit"
                    value={extras.Rate}
                    onChange={(Rate) => setExtras({ ...extras, Rate })}
                    options={["", "500K", "1M", "2M", "5M", "10M"]}
                    display={(v) =>
                      v
                        ? v.slice(0, -1) + " " + v.slice(-1) + "B/s"
                        : "Unlimited"
                    }
                  />
                  {type === "Video" && tracks.length > 0 && (
                    <Select
                      showLabel
                      label="Embed subtitles"
                      value={options.Subtitle}
                      onChange={(Subtitle) =>
                        setExtras({ ...extras, Subtitle })
                      }
                      options={["", ...trackCodes]}
                      display={(v) => trackLabels.get(v) ?? "Off"}
                    />
                  )}
                  {canEmbed && (
                    <div className="embed-choices">
                      {(["Metadata", "Chapters", "Artwork"] as const).map(
                        (key) =>
                          key === "Artwork" && !canArtwork ? null : (
                            <label key={key}>
                              <input
                                type="checkbox"
                                role="switch"
                                checked={extras[key]}
                                onChange={(e) =>
                                  setExtras({
                                    ...extras,
                                    [key]: e.target.checked,
                                  })
                                }
                              />
                              {key === "Artwork"
                                ? "Embed cover art"
                                : key === "Metadata"
                                  ? "Embed metadata"
                                  : "Embed chapters"}
                            </label>
                          ),
                      )}
                    </div>
                  )}
                </AdvancedOptions>
              )}
              {preview && audio && (
                <small>
                  {mode !== "audio"
                    ? "Converts audio to " +
                      mode.toUpperCase() +
                      " when needed."
                    : "Keeps the source audio codec when possible."}
                </small>
              )}
            </>
          )}
          {online && low && (
            <p role="alert">
              Free up space to keep {size(data.reserve)} in reserve.
            </p>
          )}
        </section>}
        <Toaster />
        <StashContext.Provider value={{
          updateCookies, useServerCookies: useCookies,
          extensionSettings, queueFilter, setQueueFilter, queueJobs, counts, activeCount,
          downloads: transfers, queueRows, data, busy, online, act, batchProps, queueBatch, bulk,
          files, confirmDelete, query, search,
        }}>
          {children}
          <dialog
            ref={preferencesDialog}
            onClose={() => setSettingsOpen(false)}
            className="preferences"
            aria-labelledby="preferences-title"
          >
            <div className="preferences-heading">
              <h2 id="preferences-title">Settings</h2>
              <button
                aria-label="Close settings"
                onClick={() => preferencesDialog.current?.close()}
              >
                <Icon name="close" />
              </button>
            </div>
            <section aria-labelledby="appearance-heading">
              <h3 id="appearance-heading">
                <Palette size={17} />
                Appearance
              </h3>
              <PreferenceSwitch
                label="Use system theme"
                description="Follow your device’s appearance."
                checked={preferences.systemTheme}
                onChange={(systemTheme) =>
                  setPreferences({ ...preferences, systemTheme })
                }
              />
              <PreferenceSwitch
                label="Light mode"
                disabled={preferences.systemTheme}
                description="Use a light background across Stash."
                checked={light}
                onChange={(light) => setPreferences({ ...preferences, light })}
              />
              <PreferenceSwitch
                label="Show landscape"
                description="Display the mountains above the search and link fields."
                checked={preferences.landscape}
                onChange={(landscape) =>
                  setPreferences({ ...preferences, landscape })
                }
              />
            </section>
            {extensionSettings}
            {settingsOpen && <CookieSettings inDialog />}
            <section aria-labelledby="downloads-heading">
              <h3 id="downloads-heading">
                <Download size={17} />
                Downloads
              </h3>
              <PreferenceSwitch
                label="Auto start imports and subscriptions"
                description="Applies to URL imports and new subscriptions. Download always starts as soon as a slot opens."
                checked={preferences.autoStart}
                onChange={(autoStart) => {
                  setPreferences({ ...preferences, autoStart });
                }}
              />
              <PreferenceSwitch
                label="Show advanced options"
                description="Expand the download settings by default."
                checked={preferences.advanced}
                onChange={(advanced) => {
                  setPreferences({ ...preferences, advanced });
                  setAdvanced(advanced);
                }}
              />
            </section>
            {settingsOpen && <TelegramSettings />}
            <section aria-labelledby="server-heading">
              <h3 id="server-heading">
                <Server size={17} />
                Server
              </h3>
              <div className="server">
                <span className={online ? "connected" : ""}>
                  {online ? "Online" : "Connecting…"}
                </span>
                <span className="disk">
                  <Icon name="disk" />
                  {online ? size(data.free) + " free" : "—"}
                </span>
              </div>
            </section>
          </dialog>
        </StashContext.Provider>
        <dialog
          ref={alertDialog}
          role="alertdialog"
          aria-labelledby="alert-title"
          aria-describedby="alert-description"
          onClose={(e) => {
            question?.resolve(e.currentTarget.returnValue === "accept");
            e.currentTarget.returnValue = "";
            setQuestion(undefined);
          }}
        >
          <form method="dialog">
            <h2 id="alert-title">{question?.title}</h2>
            <p id="alert-description">{question?.message}</p>
            <div>
              <button value="cancel">Cancel</button>
              <button
                value="accept"
                className={
                  question?.label === "Clear all" ||
                  question?.label === "Remove"
                    ? "remove"
                    : "primary"
                }
              >
                {question?.label}
              </button>
            </div>
          </form>
        </dialog>
        <dialog
          ref={folderDialog}
          className="feed-editor"
          aria-labelledby="folder-title"
          onClose={(e) => {
            e.currentTarget.querySelector("input")?.setCustomValidity("");
            e.currentTarget.querySelector("form")?.reset();
          }}
        >
          <form
            method="dialog"
            onSubmit={(e) => {
              const input = e.currentTarget.querySelector("input")!;
              const Folder = input.value.trim();
              if (
                !Folder ||
                /^[.@]|\.$|^metube(?:\.|$)|[\\/:*?"<>|]/i.test(Folder) ||
                new TextEncoder().encode(Folder).length > 100
              ) {
                e.preventDefault();
                input.setCustomValidity("Enter a short folder name without paths or reserved characters.");
                input.reportValidity();
                return;
              }
              setSettings({ ...downloadSettings, Folder });
            }}
          >
            <h3 id="folder-title">New folder</h3>
            <label>
              Folder name
              <input
                name="folder"
                required
                maxLength={100}
                placeholder="e.g. Concerts"
                onInput={(e) => e.currentTarget.setCustomValidity("")}
              />
            </label>
            <small>Stash creates the folder when it saves the first file.</small>
            <div>
              <button type="button" onClick={() => folderDialog.current?.close()}>
                Cancel
              </button>
              <button className="primary" type="submit">Use folder</button>
            </div>
          </form>
        </dialog>
        <dialog ref={cancelAllDialog} aria-labelledby="cancel-all-title">
          <form method="dialog">
            <h2 id="cancel-all-title">Cancel {cancellable.length} matching downloads?</h2>
            <p>
              This stops queued, running and paused jobs for everyone and
              removes their partial files. Completed files stay in Downloads.
            </p>
            <div>
              <button>Keep downloads</button>
              <button
                className="remove"
                disabled={busy || !online || !cancellable.length}
                type="button"
                onClick={() => {
                  cancelAllDialog.current?.close();
                  void handleBulk("cancel");
                }}
              >
                Cancel all
              </button>
            </div>
          </form>
        </dialog>
        <dialog ref={dialog} aria-labelledby="delete-title">
          <form method="dialog">
            <h2 id="delete-title">Permanently delete file?</h2>
            {selected && (
              <strong>
                {titleFor(selected)} · {size(selected.Size)}
              </strong>
            )}
            <p>
              This removes the file for everyone, including Samba users. You
              can’t undo this.
            </p>
            <div>
              <button>Cancel</button>
              <button
                className="remove"
                onClick={() => selected && act("deleteFile", { ID: selected.ID })}
              >
                Delete file
              </button>
            </div>
          </form>
        </dialog>
      </main>
    </>
  );
}
