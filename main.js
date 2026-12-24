const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require("electron");
const path = require("path");

let win = null;
// Mouse-through state is owned here only. The renderer merely reports
// whether the settings modal is open; the effective state is the AND of
// "user wants click-through" and "settings closed".
let clickThroughWanted = true;
let settingsOpen = false;

function applyMouseState() {
    if (!win || win.isDestroyed()) return;
    const ignore = clickThroughWanted && !settingsOpen;
    win.setIgnoreMouseEvents(ignore, { forward: true });
}

function createWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { x, y, width, height } = primaryDisplay.bounds;

    win = new BrowserWindow({
        width, height, x, y,
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        hasShadow: false,
        resizable: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, "preload.js"),
            backgroundThrottling: false
        }
    });

    win.loadFile(path.join(__dirname, "renderer/index.html"));
    applyMouseState();

    win.on("closed", () => { win = null; settingsOpen = false; });
}

function switchScreen(index) {
    if (!win || win.isDestroyed()) return;
    const displays = screen.getAllDisplays();
    const display = displays[index];
    if (!display) { console.log(`Screen ${index} not found`); return; }
    if (win.isMaximized()) win.unmaximize();
    win.setBounds(display.bounds);
}

function registerShortcuts() {
    const reg = (accel, fn) => {
        if (!globalShortcut.register(accel, fn)) {
            console.warn(`Failed to register shortcut: ${accel} (already in use?)`);
        }
    };
    // F1: toggle click-through. Turning it off also focuses the window so
    // the S/C keys and the settings UI are reachable.
    reg("F1", () => {
        clickThroughWanted = !clickThroughWanted;
        applyMouseState();
        if (!clickThroughWanted && win && !win.isDestroyed()) win.focus();
        console.log("ClickThrough:", clickThroughWanted);
    });
    // Works even while another app has focus / overlay is click-through.
    reg("CommandOrControl+Shift+S", () => {
        if (!win || win.isDestroyed()) return;
        win.focus();
        win.webContents.send("toggle-settings");
    });
    reg("F5", () => switchScreen(0));
    reg("F6", () => switchScreen(1));
    reg("F7", () => switchScreen(2));
    reg("F8", () => switchScreen(3));
    // NOTE: Escape is intentionally NOT a global shortcut; it used to steal
    // Esc from every other app and quit the overlay. Esc now only closes
    // the settings modal (renderer keydown), quit is Ctrl+Q there.
}

ipcMain.on("set-settings-open", (event, open) => {
    settingsOpen = !!open;
    applyMouseState();
});
// Back-compat for older renderer builds.
ipcMain.on("set-ignore-mouse-events", (event, ignore) => {
    settingsOpen = !ignore;
    applyMouseState();
});

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on("second-instance", () => {
        if (win && !win.isDestroyed()) win.focus();
    });
    app.whenReady().then(() => {
        createWindow();
        registerShortcuts();
    });
}

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("will-quit", () => globalShortcut.unregisterAll());
