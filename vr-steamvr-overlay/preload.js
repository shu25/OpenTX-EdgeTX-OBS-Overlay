const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    setIgnoreMouseEvents: (ignore, options) => ipcRenderer.send('set-ignore-mouse-events', ignore, options),

    // OpenVR Bridge API
    startOpenVR: () => ipcRenderer.send('start-openvr'),
    stopOpenVR: () => ipcRenderer.send('stop-openvr'),
    onOpenVRInput: (callback) => ipcRenderer.on('openvr-input', (event, data) => callback(data)),
    onOpenVRStatus: (callback) => ipcRenderer.on('openvr-status', (event, data) => callback(data)),
    removeOpenVRListeners: () => {
        ipcRenderer.removeAllListeners('openvr-input');
        ipcRenderer.removeAllListeners('openvr-status');
    }
});
