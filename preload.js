const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
    setSettingsOpen: (open) => ipcRenderer.send("set-settings-open", !!open),
    setIgnoreMouseEvents: (ignore, options) => ipcRenderer.send("set-ignore-mouse-events", ignore, options),
    onToggleSettings: (cb) => ipcRenderer.on("toggle-settings", () => cb())
});
