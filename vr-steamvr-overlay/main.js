const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

let win;
let clickThrough = true;
let openvrProcess = null;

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

function startOpenVRBridge() {
    if (openvrProcess) {
        console.log("OpenVR bridge is already running");
        return;
    }

    const scriptPath = app.isPackaged
        ? path.join(process.resourcesPath, "openvr_bridge.py")
        : path.join(__dirname, "openvr_bridge.py");
    console.log("Starting OpenVR bridge:", scriptPath);

    if (!fs.existsSync(scriptPath)) {
        const message = `OpenVR bridge script not found: ${scriptPath}`;
        console.error(message);
        if (win) {
            win.webContents.send("openvr-status", {
                connected: false,
                error: "bridge_script_not_found",
                message
            });
        }
        return;
    }

    const pythonCmd = process.platform === "win32" ? "python" : "python3";

    openvrProcess = spawn(pythonCmd, [scriptPath], {
        stdio: ["pipe", "pipe", "pipe"]
    });

    let lineBuffer = "";

    openvrProcess.stdout.on("data", (data) => {
        lineBuffer += data.toString();
        const lines = lineBuffer.split("\n");
        lineBuffer = lines.pop();

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            try {
                const parsed = JSON.parse(trimmed);

                if (parsed.error) {
                    console.error("OpenVR bridge error:", parsed.message);
                    if (win) {
                        win.webContents.send("openvr-status", {
                            connected: false,
                            error: parsed.error,
                            message: parsed.message
                        });
                    }
                } else if (parsed.status === "connected") {
                    console.log("OpenVR bridge connected");
                    if (win) {
                        win.webContents.send("openvr-status", {
                            connected: true,
                            message: parsed.message
                        });
                    }
                } else if (parsed.type === "input" && win) {
                    win.webContents.send("openvr-input", parsed);
                }
            } catch (e) {
                console.error("Failed to parse OpenVR data:", trimmed);
            }
        }
    });

    openvrProcess.stderr.on("data", (data) => {
        const message = data.toString().trim();
        console.error("OpenVR bridge stderr:", message);
        if (win && message) {
            win.webContents.send("openvr-status", {
                connected: false,
                error: "bridge_stderr",
                message
            });
        }
    });

    openvrProcess.on("close", (code) => {
        console.log("OpenVR bridge exited with code:", code);
        openvrProcess = null;
        if (win) {
            win.webContents.send("openvr-status", {
                connected: false,
                error: "process_exited",
                message: `Bridge process exited (code: ${code})`
            });
        }
    });

    openvrProcess.on("error", (err) => {
        console.error("Failed to start OpenVR bridge:", err.message);
        openvrProcess = null;
        if (win) {
            win.webContents.send("openvr-status", {
                connected: false,
                error: "spawn_failed",
                message: `Failed to start Python: ${err.message}`
            });
        }
    });
}

function stopOpenVRBridge() {
    if (!openvrProcess) return;

    console.log("Stopping OpenVR bridge");
    openvrProcess.kill("SIGTERM");

    setTimeout(() => {
        if (openvrProcess) {
            try {
                openvrProcess.kill("SIGKILL");
            } catch (e) {
                // Already stopped.
            }
            openvrProcess = null;
        }
    }, 1000);
}

ipcMain.on("start-openvr", () => {
    startOpenVRBridge();
});

ipcMain.on("stop-openvr", () => {
    stopOpenVRBridge();
});

ipcMain.on("set-ignore-mouse-events", (event, ignore, options) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (senderWindow) {
        senderWindow.setIgnoreMouseEvents(ignore, options);
    }
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
    stopOpenVRBridge();
    if (process.platform !== "darwin") {
        app.quit();
    }
});

app.on("before-quit", () => {
    stopOpenVRBridge();
});

app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
