const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require("electron");
const path = require("path");

let win;
let clickThrough = true;

function createWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    win = new BrowserWindow({
        width,
        height,
        x: 0,
        y: 0,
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

    win.maximize();
    win.loadFile(path.join(__dirname, "renderer/index.html"));

    // Ignore mouse events by default so the overlay is click-through.
    win.setIgnoreMouseEvents(true, { forward: true });

    globalShortcut.register("F1", () => {
        clickThrough = !clickThrough;
        win.setIgnoreMouseEvents(clickThrough, { forward: true });
        console.log("ClickThrough:", clickThrough);
    });

    const switchScreen = (index) => {
        const displays = screen.getAllDisplays();
        if (displays[index]) {
            const display = displays[index];
            win.setBounds(display.bounds);
            win.maximize();
            console.log(`Switched to screen ${index}:`, display.bounds);
        } else {
            console.log(`Screen ${index} not found`);
        }
    };

    globalShortcut.register("F5", () => switchScreen(0));
    globalShortcut.register("F6", () => switchScreen(1));
    globalShortcut.register("F7", () => switchScreen(2));
    globalShortcut.register("F8", () => switchScreen(3));

    globalShortcut.register("Escape", () => {
        app.quit();
    });

    win.on("closed", () => {
        win = null;
    });
}

ipcMain.on("set-ignore-mouse-events", (event, ignore, options) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (senderWindow) {
        senderWindow.setIgnoreMouseEvents(ignore, options);
    }
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});

app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
