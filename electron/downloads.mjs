import { app, ipcMain, session, shell } from "electron";
import { randomUUID } from "node:crypto";
import {
  linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync,
} from "node:fs";
import path from "node:path";

function filename(input) {
  const safe = path.basename(input).normalize("NFC")
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, "_").replace(/^[. ]+|[. ]+$/g, "");
  if (!safe) return "download";
  const ext = path.extname(safe);
  if (Buffer.byteLength(safe) <= 220) return safe;
  return Array.from(safe.slice(0, safe.length - ext.length)).slice(0, 42).join("") +
    (Buffer.byteLength(ext) <= 48 ? ext : ".bin");
}

// Publish only finished downloads. A hard link cannot replace an existing file.
function publish(source, directory, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let i = 0; i < 10000; i++) {
    const candidate = i ? `${stem} (${i})${ext}` : name;
    try {
      linkSync(source, path.join(directory, candidate));
      return candidate;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  throw Error("Too many copies");
}

function directLink(value) {
  if (typeof value !== "string" || value.length > 8192) return;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    url.hash = "";
    return url.href;
  } catch { return; }
}

export function installDownloads({ home, data, directory, getWindow }) {
  const history = path.join(data, "downloads.json");
  const rows = new Map();
  const active = new Map();
  const links = new Map();
  const pending = new Map();
  const direct = session.fromPartition("stash-file-links");
  direct.setPermissionRequestHandler((_, __, callback) => callback(false));
  const origin = new URL(home).origin;
  const trusted = event => event.sender === getWindow()?.webContents &&
    event.senderFrame === event.sender.mainFrame && event.senderFrame.url.startsWith(home);

  try {
    for (const row of JSON.parse(readFileSync(history, "utf8"))) {
      if (typeof row.name === "string" && filename(row.name) === row.name) rows.set(row.id, row);
    }
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("Could not load download history");
  }

  function snapshot() {
    return Array.from(rows.values(), row => ({
      ...row, retryable: links.has(row.id) && ["failed", "cancelled"].includes(row.status),
    })).reverse();
  }

  let scheduled;
  function notify() {
    clearTimeout(scheduled);
    scheduled = undefined;
    const window = getWindow();
    if (!window || window.isDestroyed()) return;
    const list = snapshot();
    window.webContents.send("downloads:changed", list);
    const running = list.filter(row => row.status === "downloading");
    const total = running.reduce((n, row) => n + row.total, 0);
    window.setProgressBar(!running.length ? -1 : running.some(row => !row.total) ? 2 :
      running.reduce((n, row) => n + row.received, 0) / total);
  }

  function save() {
    queueMicrotask(pump);
    const finished = [...rows.values()].filter(row => ["completed","failed","cancelled"].includes(row.status));
    for (const { id } of finished.slice(0, -200)) {
      rows.delete(id);
      links.delete(id);
    }
    try {
      // Do not persist source links, cookies, or signed query strings.
      writeFileSync(history + ".tmp", JSON.stringify(finished.slice(-200)), { mode: 0o600 });
      renameSync(history + ".tmp", history);
    } catch { console.warn("Could not save download history"); }
    notify();
  }

  // Library saves have their own Chromium items. Limit only pasted links.
  let stopping = false;
  function pump() {
    if (stopping) return;
    let slots = 3 - pending.size;
    for (const id of active.keys()) if (links.has(id)) slots--;
    for (const row of rows.values()) {
      if (slots <= 0) return;
      if (row.status !== "waiting") continue;
      slots--;
      connect(row, links.get(row.id));
    }
  }

  function enqueue(url, id = randomUUID()) {
    for (const [key, link] of links) {
      if (link === url && !["failed", "cancelled"].includes(rows.get(key).status)) return false;
    }
    const row = { id, name: filename(new URL(url).pathname), status: "waiting",
      source: new URL(url).hostname, received: 0, total: 0, speed: 0 };
    rows.set(id, row);
    links.set(id, url);
    return true;
  }

  function connect(row, url) {
    row.status = "connecting";
    const fail = () => {
      pending.delete(url);
      row.status = "failed";
      save();
    };
    const timer = setTimeout(fail, 60000);
    pending.set(url, { row, timer });
    try { direct.downloadURL(url); }
    catch { clearTimeout(timer); fail(); }
    notify();
  }

  function capture(pasted, event, item, contents) {
    let row;
    if (pasted) {
      const url = directLink(item.getURLChain()[0] || item.getURL());
      const entry = pending.get(url);
      if (!entry) return event.preventDefault();
      clearTimeout(entry.timer);
      pending.delete(url);
      row = entry.row;
    } else {
      if (contents !== getWindow()?.webContents || !contents.getURL().startsWith(home) ||
          ![origin, ""].includes(item.getInitiatorOrigin())) return event.preventDefault();
      row = { id: randomUUID(), source: "Stashget", received: 0, total: 0, speed: 0 };
      rows.set(row.id, row);
    }
    const id = row.id;
    let temp, source;
    row.name = filename(item.getFilename());
    try {
      mkdirSync(directory, { recursive: true });
      temp = mkdtempSync(path.join(directory, ".transfer-"));
      source = path.join(temp, row.name);
      item.setSavePath(source);
    } catch {
      event.preventDefault();
      row.status = "failed";
      save();
      return;
    }
    active.set(id, item);
    function update(state) {
      row.received = item.getReceivedBytes();
      row.total = Math.max(0, item.getTotalBytes());
      row.speed = item.getCurrentBytesPerSecond();
      row.status = state === "interrupted" ? "interrupted" : item.isPaused() ? "paused" : "downloading";
      if (!scheduled) scheduled = setTimeout(notify, 180);
    }
    item.on("updated", (_, state) => update(state));
    item.once("done", (_, state) => {
      active.delete(id);
      row.received = item.getReceivedBytes();
      row.total = item.getTotalBytes() || row.received;
      row.speed = 0;
      row.status = state === "interrupted" ? "failed" : state;
      if (state === "completed") {
        try {
          row.name = publish(source, directory, row.name);
          links.delete(id);
          try { unlinkSync(source); } catch { console.warn("Could not remove temporary link"); }
        } catch { row.status = "failed"; }
      }
      try { rmdirSync(temp); } catch { /* Chromium may still be cleaning up. */ }
      save();
    });
    update(item.getState());
    notify();
  }

  app.once("before-quit", () => {
    stopping = true;
    for (const row of rows.values()) if (row.status === "waiting" || row.status === "paused") row.status = "cancelled";
    for (const { row, timer } of pending.values()) {
      clearTimeout(timer);
      row.status = "cancelled";
    }
    pending.clear();
    for (const [id, item] of active) {
      rows.get(id).status = "cancelled";
      item.cancel();
    }
    save();
  });

  direct.on("will-download", capture.bind(null, true));
  session.defaultSession.on("will-download", capture.bind(null, false));
  ipcMain.handle("downloads:list", event => trusted(event) ? snapshot() : []);
  ipcMain.handle("downloads:add", (event, input) => {
    if (!trusted(event)) throw Error("Invalid window");
    const url = directLink(input);
    if (!url) throw Error("Paste a direct HTTP or HTTPS link.");
    if (!enqueue(url)) throw Error("This link is already queued.");
    pump();
    notify();
  });
  ipcMain.handle("downloads:batch", (event, inputs) => {
    if (!trusted(event) || !Array.isArray(inputs) || !inputs.length || inputs.length > 100)
      throw Error("Invalid batch");
    const urls = inputs.map(directLink);
    if (urls.some(url => !url)) throw Error("Invalid link");
    let added = 0;
    for (const url of urls) if (enqueue(url)) added++;
    pump();
    notify();
    return added;
  });
  ipcMain.handle("downloads:action", async (event, action, id) => {
    if (!trusted(event)) return;
    if (action === "folder") return shell.openPath(directory);
    const row = rows.get(id);
    if (!row) return;
    const item = active.get(id);
    if (item) {
      if (action === "pause" || action === "resume") {
        item[action]();
        row.status = item.isPaused() ? "paused" : "downloading";
        notify();
      }
      if (action === "cancel") item.cancel();
      return;
    }
    if (row.status === "waiting" || row.status === "paused") {
      if (action === "pause" || action === "resume") {
        row.status = action === "pause" ? "paused" : "waiting";
        pump();
        notify();
      }
      if (action === "cancel") {
        row.status = "cancelled";
        save();
      }
      return;
    }
    if (row.status === "connecting") {
      if (action === "cancel") {
        const url = links.get(id);
        clearTimeout(pending.get(url).timer);
        pending.delete(url);
        row.status = "cancelled";
        save();
      }
      return;
    }
    if (action === "retry" && links.has(id)) {
      if (!enqueue(links.get(id), id)) throw Error("This link is already queued.");
      pump();
      notify();
    }
    if (action === "reveal" && row.status === "completed") shell.showItemInFolder(path.join(directory, row.name));
    if (action === "forget") {
      rows.delete(id);
      links.delete(id);
      save();
    }
  });
}
