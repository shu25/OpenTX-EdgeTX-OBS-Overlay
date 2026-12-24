document.addEventListener('DOMContentLoaded', () => {
    console.log("Initializing Stick Overlay...");

    window.Settings.load();
    window.Input.init();
    window.Render.init();
    window.UI.init();

    const neutral = { lx: 0, ly: 0, rx: 0, ry: 0, raw: null };
    function loop() {
        requestAnimationFrame(loop); // re-register first: one bad frame must not freeze the overlay
        try {
            const inputData = window.Input.poll();
            if (inputData) {
                window.Render.update(inputData);
                window.UI.updateDebug(inputData);
            } else {
                // Disconnected: draw neutral sticks instead of freezing.
                window.Render.update(neutral);
                window.UI.updateDebug(null);
            }
        } catch (e) {
            console.error('Render loop error:', e);
        }
    }
    loop();
});
