const Input = {
    gamepadIndex: null,

    calibrationData: Array(6).fill(null).map(() => ({ min: -1, center: 0, max: 1 })),
    isCalibrating: false,

    init: function () {
        this.loadCalibration();

        window.addEventListener("gamepadconnected", (e) => {
            console.log("Gamepad connected at index %d: %s.", e.gamepad.index, e.gamepad.id);
            this.gamepadIndex = e.gamepad.index;
            document.getElementById("noController").style.display = "none";
        });

        window.addEventListener("gamepaddisconnected", (e) => {
            console.log("Gamepad disconnected from index %d.", e.gamepad.index);
            if (this.gamepadIndex === e.gamepad.index) {
                this.gamepadIndex = null;
            }
            if (!this.hasActiveGamepadSource()) {
                this.showNoController();
            }
        });
    },

    hasActiveGamepadSource: function () {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        const gamepad = this.gamepadIndex !== null ? gamepads[this.gamepadIndex] : null;
        return !!gamepad;
    },

    showNoController: function () {
        const noCtrl = document.getElementById("noController");
        if (!noCtrl) return;
        noCtrl.style.display = "block";
        const messageEl = noCtrl.querySelector("div");
        if (messageEl && window.UI) {
            messageEl.innerText = window.UI.translations[window.UI.currentLang].no_controller;
        }
    },

    loadCalibration: function () {
        const saved = localStorage.getItem("stick_calibration");
        if (saved) {
            try {
                this.calibrationData = JSON.parse(saved);
            } catch (e) {
                console.error("Failed to load calibration", e);
            }
        }
    },

    saveCalibration: function () {
        localStorage.setItem("stick_calibration", JSON.stringify(this.calibrationData));
    },

    startCalibration: function () {
        this.isCalibrating = true;
        this.calibrationData = Array(6).fill(null).map(() => ({ min: 0, center: 0, max: 0, initial: true }));
        window.calibrationMode = true;
    },

    stopCalibration: function () {
        this.isCalibrating = false;
        window.calibrationMode = false;

        this.calibrationData.forEach((axis) => {
            if (axis.initial) {
                axis.min = -1;
                axis.center = 0;
                axis.max = 1;
            }
            if (axis.max === axis.min) {
                axis.max = axis.min + 0.1;
            }
        });
        this.saveCalibration();
    },

    poll: function () {
        if (this.gamepadIndex === null) {
            const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
            for (let i = 0; i < gamepads.length; i++) {
                if (gamepads[i]) {
                    this.gamepadIndex = i;
                    document.getElementById("noController").style.display = "none";
                    break;
                }
            }
        }

        if (this.gamepadIndex !== null) {
            const gamepad = navigator.getGamepads()[this.gamepadIndex];
            if (gamepad) {
                return this.processInput(gamepad);
            }
            this.gamepadIndex = null;
        }

        this.showNoController();
        return null;
    },

    currentInput: { lx: 0, ly: 0, rx: 0, ry: 0, raw: null },
    prevInput: { lx: 0, ly: 0, rx: 0, ry: 0 },

    processInput: function (gamepad) {
        const settings = window.Settings.get();
        const map = settings.input.mapping;

        if (this.isCalibrating) {
            gamepad.axes.forEach((val, i) => {
                if (i >= 6) return;
                const axis = this.calibrationData[i];
                if (axis.initial) {
                    axis.min = val;
                    axis.max = val;
                    axis.center = val;
                    axis.initial = false;
                } else {
                    if (val < axis.min) axis.min = val;
                    if (val > axis.max) axis.max = val;
                }
            });

            for (let i = 0; i < 6; i++) {
                const el = document.getElementById(`cal-axis-${i}`);
                if (el && gamepad.axes[i] !== undefined) {
                    el.textContent = gamepad.axes[i].toFixed(2);
                }
            }
        }

        const normalize = (axisIndex, rawVal) => {
            const cal = this.calibrationData[axisIndex] || { min: -1, center: 0, max: 1 };
            if (cal.max === cal.min) return 0;

            let norm = (2 * (rawVal - cal.min) / (cal.max - cal.min)) - 1;
            norm = Math.max(-1, Math.min(1, norm));

            const deadzone = settings.input.deadzone !== undefined ? settings.input.deadzone : 0.05;
            if (Math.abs(norm) < deadzone) {
                return 0;
            }
            return Math.sign(norm) * ((Math.abs(norm) - deadzone) / (1 - deadzone));
        };

        let lx = normalize(map.lx, gamepad.axes[map.lx] || 0);
        let ly = normalize(map.ly, gamepad.axes[map.ly] || 0);
        let rx = normalize(map.rx, gamepad.axes[map.rx] || 0);
        let ry = normalize(map.ry, gamepad.axes[map.ry] || 0);

        if (settings.input.invertLy) ly = -ly;
        if (settings.input.invertRy) ry = -ry;

        const smoothing = settings.input.smoothing || 0;
        if (smoothing > 0) {
            lx = lx * (1 - smoothing) + this.prevInput.lx * smoothing;
            ly = ly * (1 - smoothing) + this.prevInput.ly * smoothing;
            rx = rx * (1 - smoothing) + this.prevInput.rx * smoothing;
            ry = ry * (1 - smoothing) + this.prevInput.ry * smoothing;
        }

        this.prevInput.lx = lx;
        this.prevInput.ly = ly;
        this.prevInput.rx = rx;
        this.prevInput.ry = ry;

        this.currentInput.lx = lx;
        this.currentInput.ly = ly;
        this.currentInput.rx = rx;
        this.currentInput.ry = ry;
        this.currentInput.raw = gamepad;

        return this.currentInput;
    }
};

window.Input = Input;
