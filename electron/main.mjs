import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from "electron";
import { installDownloads } from "./downloads.mjs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

const windows = process.platform === "win32";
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
  backend = spawn(path.join(root, "desktop-bin", windows ? "stash.exe" : "stash"), [], {
    cwd: data,
    windowsHide: true,
    env: {
      ...process.env,
      ...(mac ? { PATH: "/opt/homebrew/bin:/usr/local/bin:" + process.env.PATH } : {}),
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
let started = false;

// Any website can invoke this scheme. Only prefill Home, never start a transfer.
function linkDraft(raw) {
  if (typeof raw !== "string" || raw.length > 26000) return;
  try {
    const request = new URL(raw);
    if (request.protocol !== "stashget:" || request.host !== "send" ||
        request.username || request.password || request.pathname || request.hash) return;
    const mode = request.searchParams.get("mode");
    if (mode !== "auto" && mode !== "file") return;
    const url = new URL(request.searchParams.get("url"));
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.href.length > 8192) return;
    return { url: url.href, mode };
  } catch { return; }
}

app.on("open-url", (event, raw) => {
  event.preventDefault();
  const draft = linkDraft(raw);
  if (!draft) return;
  if (started) showWindow(draft);
  else pendingCommand = draft;
});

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
      item("Home", "CmdOrCtrl+1", "Home"),
      item("Downloads", "CmdOrCtrl+2", "Downloads"),
      item("Subscriptions", "CmdOrCtrl+3", "Subscriptions"),
      item("Extensions", "CmdOrCtrl+4", "Extensions"),
      separator, item("Search Downloads…", "CmdOrCtrl+F", "find"),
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
  contents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) ready = false;
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (url === "https://github.com/StashGet/stash-extension") void shell.openExternal(url);
    return { action: "deny" };
  });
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
        const sidebar = document.querySelector(".sidebar");
        const navbar = document.querySelector(".app-navbar");
        if (!sidebar || !navbar || sidebar.querySelector("h1, img") ||
            getComputedStyle(sidebar).backgroundColor !== getComputedStyle(navbar).backgroundColor)
          throw Error("Navigation appearance mismatch");
        if (!window.stashDesktop || tabs.length !== 4)
          throw Error(document.body.innerText.slice(0,200) || "UI unavailable");
        const toggle = navbar.querySelector(".sidebar-toggle");
        const toggleX = toggle.getBoundingClientRect().left;
        const sidebarWidth = sidebar.offsetWidth;
        for (const hidden of [true, false]) {
          toggle.click();
          await new Promise(resolve => setTimeout(resolve, 260));
          if (sidebar.inert !== hidden || sidebar.offsetWidth !== (hidden ? 0 : sidebarWidth) ||
              toggle.getBoundingClientRect().left !== toggleX ||
              toggle.getAttribute("aria-expanded") !== String(!hidden))
            throw Error("Sidebar toggle failed");
        }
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
    if (result[0].join(",") !== "Home,Downloads,Subscriptions,Extensions") throw Error("Unexpected sidebar labels");
    await checkMenu("Search Downloads…", `document.activeElement.getAttribute("aria-label") === "Search downloads" && !!document.querySelector('section[aria-label="Downloads"]')`, "/downloads");
    await checkMenu("Subscriptions", `!!document.querySelector('section[aria-label="Subscriptions"]')`, "/subscriptions");
    await checkMenu("Extensions", `!!document.querySelector(".extensions-page input")`, "/extensions");
    await contents.executeJavaScript(`
      document.querySelector(".extensions-page input").click();
    `);
    await contents.executeJavaScript(`
      (async () => {
        const waitFor = async predicate => {
          for (let i = 0; i < 80; i++) {
            if (predicate()) return;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          throw Error("Cookie settings did not update");
        };
        const panel = document.querySelector(".cookie-settings");
        const input = panel.querySelector("input");
        const transfer = new DataTransfer();
        const fixture = ["# HTTP Cookie File", "example.org\\tFALSE\\t/\\tTRUE\\t1\\ttest\\tfixture"].join("\\n");
        transfer.items.add(new File([fixture], "cookies.txt", { type: "text/plain" }));
        input.files = transfer.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        const accept = () => document.querySelector('dialog[open] button[value="accept"]');
        await waitFor(accept);
        accept().click();
        await waitFor(() => panel.innerText.includes("1 expired"));
        document.querySelector('.navbar-tools button[aria-label="Settings"]').click();
        const settings = () => document.querySelector("dialog.preferences[open] .cookie-settings");
        await waitFor(() => settings()?.innerText.includes("1 expired"));
        settings().querySelector(".cookie-buttons button:last-child").click();
        await waitFor(accept);
        accept().click();
        await waitFor(() => settings()?.innerText.includes("No cookies imported"));
        settings().closest("dialog").close();
        await waitFor(() => panel.innerText.includes("No cookies imported"));
      })()
    `);
    console.log("Cookie import, expiry and removal passed");
    app.emit("open-url", { preventDefault() {} }, "stashget://send?mode=file&url=https://example.org/blocked");
    await new Promise(resolve => setTimeout(resolve, 250));
    await contents.executeJavaScript(`
      if (!document.querySelector(".extensions-page input:disabled")) throw Error("Extension settings failed");
      document.querySelector(".extensions-page input").click();
    `);
    await checkMenu("Home", '!!document.querySelector(".composer input")', "/");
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
      const batch = [1, 2, 3, 4, 4].map(n => link + "?batch=" + n);
      await contents.executeJavaScript(`window.stashDesktop.addDownloads(${JSON.stringify(batch)})`);
      await waitFor(rows => rows.length === 6 &&
        rows.filter(row => row.status === "waiting").length === 1 &&
        rows.filter(row => row.status === "downloading").length === 3);
      await waitFor(rows => rows.length === 6 && rows.every(row => row.status === "completed"));
      await contents.executeJavaScript(`
        const search = document.querySelector(".app-navbar .navbar-search input");
        if (!search?.offsetWidth) throw Error("Downloads search should be visible");
        search.focus();
      `);
      await contents.insertText("fixture (4)");
      await contents.executeJavaScript(`
        (async () => {
          await new Promise(resolve => setTimeout(resolve, 150));
          const results = document.querySelectorAll(".list article");
          if (results.length !== 1 || !results[0].innerText.includes("fixture (4).txt"))
            throw Error("Downloads search failed");
          const input = document.querySelector(".navbar-search input");
          input.select();
        })()
      `);
      await contents.insertText(" ");
      console.log("Batch queue and search passed");
    } finally {
      server.close();
    }
    await contents.executeJavaScript(`
      (async () => {
        const queue = document.querySelector('section[aria-label="Downloads"]');
        if (queue.innerText.includes("Queue performance")) throw Error("Unexpected performance panel");
        const list = queue.querySelector(".list");
        const listTop = list.getBoundingClientRect().top;
        queue.querySelector(".select-downloads").click();
        await new Promise(resolve => setTimeout(resolve, 50));
        if (list.getBoundingClientRect().top !== listTop) throw Error("Selection moved downloads");
        queue.querySelector(".exit-selection").click();
        await new Promise(resolve => setTimeout(resolve, 50));
        const filters = Array.from(queue.querySelectorAll(".file-filters button"));
        for (const label of ["Active", "Finished", "All"]) {
          const filter = filters.find(button => button.firstChild.textContent === label);
          filter.click();
          await new Promise(resolve => setTimeout(resolve, 50));
          const visible = queue.innerText.includes("fixture.txt") && queue.innerText.includes("sample (1)");
          if (visible !== (label !== "Active")) throw Error("File visibility failed " + label);
          if (filter.getAttribute("aria-pressed") !== "true") throw Error("Downloads filter failed " + label);
        }
      })()
    `);
    await checkMenu("New Download…", `document.activeElement.getAttribute("aria-label") === "Media URL" && !!document.querySelector('section[aria-label="Home"]')`, "/");
    if (await contents.executeJavaScript('!!document.querySelector(".file-filters")'))
      throw Error("Download filters leaked into Home");
    if (linkDraft("stashget://send?mode=file&url=file:///tmp/a")) throw Error("Invalid handoff accepted");
    await checkMenu("Subscriptions", `!!document.querySelector('section[aria-label="Subscriptions"]')`, "/subscriptions");
    const sample = "https://example.org/fixture?q=a+b&n=2#part";
    app.emit("open-url", { preventDefault() {} }, "stashget://send?" + new URLSearchParams({ url: sample, mode: "file" }));
    await contents.executeJavaScript(`
      (async () => {
        const pause = () => new Promise(resolve => setTimeout(resolve, 50));
        for (let i = 0; i < 60 && !document.querySelector('input[aria-label="File URL"]'); i++) await pause();
        if (document.querySelector("dialog[open]") || !document.querySelector('section[aria-label="Home"]'))
          throw Error("Handoff did not open Home directly");
        if (document.querySelector('input[aria-label="File URL"]')?.value !== ${JSON.stringify(sample)})
          throw Error("Failed to import draft");
      })()
    `);
    console.log("Direct Home handoff passed");
    await checkMenu("Settings…", '!!document.querySelector("dialog[open]")');
    await contents.executeJavaScript(`
      document.querySelector('dialog[open] input[aria-label="Accept browser links"]').click();
      document.querySelector("dialog[open]").close();
    `);
    const sendAuto = () => app.emit("open-url", { preventDefault() {} }, "stashget://send?" +
      new URLSearchParams({ url: "https://example.org/archive", mode: "auto" }));
    sendAuto();
    await new Promise(resolve => setTimeout(resolve, 250));
    await contents.executeJavaScript(`
      if (document.querySelector('input[aria-label="File URL"]')?.value !== ${JSON.stringify(sample)})
        throw Error("Disabled extension replaced the draft");
    `);
    await checkMenu("Extensions", '!!document.querySelector(".extensions-page input:disabled")', "/extensions");
    await contents.executeJavaScript('document.querySelector(".extensions-page input").click()');
    await contents.executeJavaScript(`document.querySelector('.extensions-page input[aria-label="Prefer direct files"]').click()`);
    sendAuto();
    for (let i = 0; i < 60; i++) {
      if (await contents.executeJavaScript(`document.querySelector('input[aria-label="File URL"]')?.value === "https://example.org/archive"`)) break;
      if (i === 59) throw Error("Direct file preference ignored");
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    console.log("Extension preferences passed");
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
  started = true;
  installMenu();
  app.on("activate", () => showWindow());
  if (windows && !smoke) pendingCommand = process.argv.map(linkDraft).find(Boolean);
  app.on("second-instance", (_, argv) => showWindow(windows ? argv.map(linkDraft).find(Boolean) : undefined));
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
