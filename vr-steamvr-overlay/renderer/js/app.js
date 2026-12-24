document.addEventListener('DOMContentLoaded', () => {
    console.log("Initializing Stick Overlay...");

    window.Settings.load();
    window.Settings.get().input.source = 'openvr';
    window.Settings.save();
    window.Input.init();
    window.Render.init();
    window.UI.init();

    if (window.electronAPI && window.electronAPI.startOpenVR) {
        window.electronAPI.startOpenVR();
    }

    function loop() {
        const inputData = window.Input.poll();

        if (inputData) {
            window.Render.update(inputData);
            window.UI.updateDebug(inputData);
        }

        requestAnimationFrame(loop);
    }

    loop();
});
