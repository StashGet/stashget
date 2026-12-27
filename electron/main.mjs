import { app, BrowserWindow, net, protocol, shell } from "electron";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dev = !app.isPackaged && process.argv.includes("--dev");
const home = dev ? "http://127.0.0.1:3210/" : "stashget://app/";
const root = path.join(app.getAppPath(), "out");

protocol.registerSchemesAsPrivileged([{
  scheme: "stashget",
  privileges: { standard: true, secure: true, supportFetchAPI: true },
}]);

function serve({ url }) {
  const { host, pathname } = new URL(url);
  const file = path.resolve(root, "." + decodeURIComponent(pathname),
    pathname.endsWith("/") ? "index.html" : "");
  if (host !== "app" || !file.startsWith(root + path.sep)) {
    return new Response(null, { status: 403 });
  }
  return net.fetch(pathToFileURL(file).href);
}

function openExternal(url) {
  const target = new URL(url);
  if (target.protocol === "https:" && ["nextjs.org", "vercel.com"].includes(target.hostname)) {
    void shell.openExternal(url);
  }
}

async function createWindow() {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(home)) {
      event.preventDefault();
      openExternal(url);
    }
  });
  await window.loadURL(home);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.whenReady().then(async () => {
  protocol.handle("stashget", serve);
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) void createWindow();
  });
  await createWindow();
  if (process.argv.includes("--smoke-test")) {
    const [window] = BrowserWindow.getAllWindows();
    const loaded = await window.webContents.executeJavaScript(`
      getComputedStyle(document.querySelector("main")).display === "flex" &&
      document.images[0].naturalWidth > 0
    `);
    app.exit(loaded ? 0 : 1);
  }
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
