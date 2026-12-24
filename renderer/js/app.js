document.addEventListener('DOMContentLoaded', () => {
    console.log("Initializing Stick Overlay...");

    window.Settings.load();
    window.Input.init();
    window.Render.init();
    window.UI.init();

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
