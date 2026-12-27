import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from "electron";
import { installDownloads } from "./downloads.mjs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

const mac = process.platform === "darwin";
const dev = !app.isPackaged && process.argv.includes("--dev");
const smoke = process.argv.includes("--smoke-test");
const home = smoke ? "http://127.0.0.1:3212/" : "http://127.0.0.1:3211/";
const root = app.isPackaged ? process.resourcesPath : app.getAppPath();
const web = path.join(root, app.isPackaged ? "out" : ".generated/out");
const data = smoke ? mkdtempSync(path.join(app.getPath("temp"), "stash-test-"))
  : path.join(app.getPath("userData"), "library");
if (smoke) app.setPath("userData", data);
const downloads = smoke ? path.join(data, "Test Downloads") : app.getPath("downloads");
const mediaDir = path.join(downloads, "Stashget");
const token = randomUUID();
let quitting = false;
let backend;

function fail(error) {
  if (quitting) return;
  quitting = true;
  console.error(error);
  if (!smoke) dialog.showErrorBox("Stash could not run", String(error));
  app.exit(1);
}

async function startService() {
  mkdirSync(data, { recursive: true, mode: 0o700 });
  if (smoke) {
    mkdirSync(mediaDir, { recursive: true });
    copyFileSync(path.join(web, "icon-512.png"), path.join(mediaDir, "sample.png"));
  }
  backend = spawn(path.join(root, "desktop-bin", "stash"), [], {
    cwd: data,
    env: {
      ...process.env,
      PATH: "/opt/homebrew/bin:/usr/local/bin:" + process.env.PATH,
      STASH_DESKTOP_TOKEN: token,
      STASH_MEDIA_DIR: mediaDir,
      STASH_WEB: web,
      STASH_DEV: dev ? "1" : "0",
      STASH_SMOKE: smoke ? "1" : "0",
    },
  });
  let diagnostic = "";
  backend.stderr.on("data", chunk => { diagnostic = (diagnostic + chunk).slice(-1024); });
  backend.on("error", fail);
  backend.on("exit", () => fail(diagnostic || "The download service stopped."));
  const [message] = await once(backend.stdout, "data", { signal: AbortSignal.timeout(20000) });
  if (message.toString().trim() !== "ready") throw Error("Unexpected service response");
}

let mainWindow;
let pendingCommand;
let ready = false;

function showWindow(command) {
  if (quitting) return;
  if (command) pendingCommand = command;
  if (!mainWindow) {
    createWindow().catch(fail);
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!smoke) mainWindow.show();
  if (ready && pendingCommand) {
    mainWindow.webContents.send("stash:command", pendingCommand);
    pendingCommand = undefined;
  }
}

function installMenu() {
  const item = (label, accelerator, action) => ({
    label, accelerator, click: () => showWindow(action),
  });
  const separator = { type: "separator" };
  const settings = item("Settings…", "CmdOrCtrl+,", "settings");
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: app.name, submenu: [
      { role: "about" }, separator, settings, separator, { role: "services" },
      separator, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" },
      separator, { role: "quit" },
    ] }] : []),
    { label: "File", submenu: [
      item("New Download…", "CmdOrCtrl+N", "download"),
      { label: "Open Media Folder", accelerator: "CmdOrCtrl+Shift+M",
        click: () => shell.openPath(mediaDir) },
      separator, { role: "close" },
      ...(!mac ? [separator, settings, { role: "quit" }] : []),
    ] },
    { role: "editMenu" },
    { label: "View", submenu: [
      item("Queue", "CmdOrCtrl+1", "Queue"),
      item("Library", "CmdOrCtrl+2", "Library"),
      item("Subscriptions", "CmdOrCtrl+3", "Subscriptions"),
      separator, item("Search Library…", "CmdOrCtrl+F", "find"),
      separator, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
      separator, { role: "togglefullscreen" },
    ] },
    { label: "Window", submenu: [
      { role: "minimize" }, { role: "zoom" }, separator,
      { label: "Show Stashget", click: () => showWindow() },
      ...(mac ? [separator, { role: "front" }] : []),
    ] },
    ...(dev ? [{ label: "Developer", submenu: [
      { role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" },
    ] }] : []),
  ]));
}

async function createWindow() {
  const window = new BrowserWindow({
    width: 1200, height: 820, minWidth: 640, minHeight: 480,
    ...(mac ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 23 } } : {}),
    backgroundColor: "#101011", show: false,
    webPreferences: { backgroundThrottling: !smoke, preload: path.join(import.meta.dirname, "preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  mainWindow = window;
  if (!smoke) window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    mainWindow = undefined;
    ready = false;
  });
  const contents = window.webContents;
  contents.on("did-start-loading", () => { ready = false; });
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, url) => {
    if (!url.startsWith(home)) event.preventDefault();
  });
  await window.loadURL(home);
  if (smoke) {
    const result = await contents.executeJavaScript(`
      (async () => {
        for (let i = 0; i < 100 && !document.querySelector("nav"); i++)
          await new Promise(resolve => setTimeout(resolve, 100));
        const tabs = [...document.querySelectorAll("nav button")];
        if (!window.stashDesktop || tabs.length !== 3 || !document.querySelector("h1 img")?.naturalWidth)
          throw Error(document.body.innerText.slice(0,200) || "UI unavailable");
        const stream = new EventSource("/api/queue");
        return new Promise((resolve, reject) => {
          setTimeout(() => reject(Error("No queue updates")), 30000);
          stream.onmessage = async e => {
            stream.close();
            const state = JSON.parse(e.data);
            const file = state.files.find(f => f.Name === "sample.png");
            if (!file) return reject(Error("Missing library item"));
            const media = await fetch("/api/library?action=file&id=" + file.ID, { headers: { Range: "bytes=0-7" } });
            if (media.status !== 206) return reject(Error("Cannot stream media"));
            const queue = await fetch("/api/queue?action=urls", { method: "POST", headers: { "X-Stash": "1" }, body: "{}" });
            if (!queue.ok) return reject(Error("Cannot access queue"));
            const save = document.createElement("a");
            save.href = "/api/library?action=file&id=" + file.ID + "&save";
            save.download = "";
            save.click();
            resolve([tabs.map(t => t.innerText), state.jobs.length, state.files.length]);
          };
        });
      })()
    `);
    const menu = Menu.getApplicationMenu();
    const items = menu.items.flatMap(group => group.submenu?.items ?? []);
    const checkMenu = async (label, condition, route) => {
      const item = items.find(entry => entry.label === label);
      if (!item) throw Error("Missing menu item: " + label);
      item.click();
      if (route) {
        const url = new URL(route, home);
        condition = `(location.pathname === "${url.pathname}" || location.pathname === "${url.pathname}/") && (${condition})`;
      }
      for (let i = 0; i < 160; i++) {
        if (await contents.executeJavaScript(condition)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw Error("Menu action failed: " + label);
    };
    await checkMenu("Search Library…", `document.activeElement.getAttribute("aria-label") === "Search library" && !!document.querySelector('section[aria-label="Library"]')`, "/library");
    await checkMenu("Subscriptions", `!!document.querySelector('section[aria-label="Subscriptions"]')`, "/subscriptions");
    await checkMenu("Queue", '!!document.querySelector(".composer input")', "/");
    const server = createServer((req, res) => {
      res.writeHead(200, {
        "Content-Disposition": 'attachment; filename="fixture.txt"',
        "Content-Type": "application/octet-stream",
        "Content-Length": 8196,
      });
      res.write("t".repeat(8192));
      setTimeout(() => res.end("ting"), 1500);
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const link = "http://127.0.0.1:" + server.address().port + "/file.txt";
      await contents.executeJavaScript('document.querySelector(".composer input").focus()');
      await contents.insertText(link);
      await contents.executeJavaScript(`
        if (!document.querySelector('input[aria-label="File URL"]')) throw Error("File link was not detected");
        document.querySelector(".composer .primary").click();
      `);
      const waitFor = async predicate => {
        let rows;
        for (let i = 0; i < 120; i++) {
          rows = await contents.executeJavaScript("window.stashDesktop.listDownloads()");
          if (predicate(rows)) return;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw Error("Unexpected download state " + JSON.stringify(rows));
      };
      for (const [state, label] of [["downloading", "Pause"], ["paused", "Resume"]]) {
        await waitFor(rows => rows.some(row => row.status === state && row.name === "fixture.txt"));
        const selector = JSON.stringify('button[title="' + label + '"]');
        for (let i = 0; i < 50; i++) {
          if (await contents.executeJavaScript('!!document.querySelector(' + selector + ')')) break;
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        await contents.executeJavaScript('document.querySelector(' + selector + ').click()');
      }
      await waitFor(rows => rows.length === 2 && rows.every(row => row.status === "completed"));
      if (await readFile(path.join(mediaDir, "fixture.txt"), "utf8") !== "t".repeat(8192) + "ting" ||
          !(await readFile(path.join(mediaDir, "sample (1).png"))).equals(await readFile(path.join(mediaDir, "sample.png"))))
        throw Error("Download content mismatch");
      console.log("File transfers passed");
    } finally {
      server.close();
    }
    await checkMenu("New Download…", `document.activeElement.getAttribute("aria-label") === "Media URL" && !!document.querySelector('section[aria-label="Queue"]')`, "/");
    await contents.executeJavaScript(`
      (async () => {
        const queue = document.querySelector('section[aria-label="Queue"]');
        if (queue.innerText.includes("Queue performance")) throw Error("Unexpected performance panel");
        const filters = Array.from(queue.querySelectorAll(".file-filters button"));
        for (const label of ["Active", "Finished", "All"]) {
          const filter = filters.find(button => button.innerText === label);
          filter.click();
          await new Promise(resolve => setTimeout(resolve, 50));
          const visible = queue.innerText.includes("fixture.txt") && queue.innerText.includes("sample (1).png");
          if (visible !== (label !== "Active")) throw Error("File visibility failed " + label);
          if (filter.getAttribute("aria-pressed") !== "true") throw Error("Queue filter failed " + label);
        }
      })()
    `);
    await checkMenu("Settings…", '!!document.querySelector("dialog[open]")');
    await contents.loadURL("about:blank");
    console.log("Menu actions passed");
    console.log("Stash ready", result);
    app.quit();
  }
}

async function start() {
  await startService();
  installDownloads({ home, data, directory: mediaDir, getWindow: () => mainWindow });
  ipcMain.handle("stash:reveal", async (event, name) => {
    if (!event.senderFrame?.url.startsWith(home) || typeof name !== "string") return false;
    const file = path.resolve(mediaDir, name);
    if (!file.startsWith(mediaDir + path.sep)) return false;
    const canonical = await realpath(file);
    if (!canonical.startsWith(await realpath(mediaDir) + path.sep)) return false;
    shell.showItemInFolder(canonical);
    return true;
  });
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [home + "*", home.replace("http:", "ws:") + "*"] },
    ({ requestHeaders }, next) => {
      requestHeaders["X-Stash-Desktop"] = token;
      next({ requestHeaders });
    },
  );
  ipcMain.on("stash:ready", event => {
    if (event.sender !== mainWindow?.webContents) return;
    ready = true;
    showWindow();
  });
  installMenu();
  app.on("activate", () => showWindow());
  app.on("second-instance", () => showWindow());
  await createWindow();
}

app.on("before-quit", () => {
  quitting = true;
  backend?.stdin.end();
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
if (app.requestSingleInstanceLock()) {
  app.whenReady().then(start).catch(fail);
} else app.quit();
