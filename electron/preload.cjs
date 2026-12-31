// eslint-disable-next-line @typescript-eslint/no-require-imports -- Sandboxed Electron preloads use CommonJS.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("stashDesktop", {
  mac: process.platform === "darwin",
  listDownloads: () => ipcRenderer.invoke("downloads:list"),
  addDownloads: urls => ipcRenderer.invoke("downloads:batch", urls),
  addDownload: url => ipcRenderer.invoke("downloads:add", url),
  downloadAction: (action, id) => ipcRenderer.invoke("downloads:action", action, id),
  onDownloads(callback) {
    const listener = (_, rows) => callback(rows);
    ipcRenderer.on("downloads:changed", listener);
    return () => ipcRenderer.removeListener("downloads:changed", listener);
  },
  onCommand(callback) {
    const listener = (_, command) => callback(command);
    ipcRenderer.on("stash:command", listener);
    ipcRenderer.send("stash:ready");
    return () => ipcRenderer.removeListener("stash:command", listener);
  },
  reveal: (name) => ipcRenderer.invoke("stash:reveal", name),
});
