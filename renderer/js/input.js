const Input = {
    gamepadIndex: null,

    calibrationData: Array(6).fill(null).map(() => ({ min: -1, center: 0, max: 1 })),
    isCalibrating: false,

    init: function () {
        this.loadCalibration();

        window.addEventListener("gamepadconnected", (e) => {
            console.log("Gamepad connected at index %d: %s.", e.gamepad.index, e.gamepad.id);
            // Do not let a second device steal input from the active one.
            if (this.gamepadIndex === null) {
                this.gamepadIndex = e.gamepad.index;
                this.resetSmoothing();
            }
            (this._noCtrl || (this._noCtrl = document.getElementById("noController"))).style.display = "none";
        });

        window.addEventListener("gamepaddisconnected", (e) => {
            console.log("Gamepad disconnected from index %d.", e.gamepad.index);
            if (this.gamepadIndex === e.gamepad.index) {
                this.gamepadIndex = null;
                this.resetSmoothing();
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
        const noCtrl = (this._noCtrl || (this._noCtrl = document.getElementById("noController")));
        if (!noCtrl) return;
        noCtrl.style.display = "block";
        const messageEl = noCtrl.querySelector("div");
        if (messageEl && window.UI) {
            messageEl.innerText = window.UI.translations[window.UI.currentLang].no_controller;
        }
    },

    resetSmoothing: function () {
        this.prevInput = { lx: 0, ly: 0, rx: 0, ry: 0 };
    },

    loadCalibration: function () {
        try {
            const saved = localStorage.getItem("stick_calibration");
            if (!saved) return;
            const parsed = JSON.parse(saved);
            if (!Array.isArray(parsed)) throw new Error('calibration is not an array');
            this.calibrationData = Array(6).fill(null).map((_, i) => {
                const a = parsed[i];
                if (a && Number.isFinite(a.min) && Number.isFinite(a.max) && Number.isFinite(a.center) && a.max > a.min) {
                    return { min: a.min, center: Math.min(a.max, Math.max(a.min, a.center)), max: a.max };
                }
                return { min: -1, center: 0, max: 1 };
            });
        } catch (e) {
            console.error("Failed to load calibration", e);
            this.calibrationData = Array(6).fill(null).map(() => ({ min: -1, center: 0, max: 1 }));
        }
    },

    saveCalibration: function () {
        localStorage.setItem("stick_calibration", JSON.stringify(this.calibrationData));
    },

    startCalibration: function () {
        this.isCalibrating = true;
        this._calibrationBefore = JSON.parse(JSON.stringify(this.calibrationData));
        this.calibrationData = Array(6).fill(null).map(() => ({ min: 0, center: 0, max: 0, initial: true }));
        window.calibrationMode = true;
    },

    stopCalibration: function () {
        this.isCalibrating = false;
        window.calibrationMode = false;

        this.calibrationData = this.calibrationData.map((axis, i) => {
            // Axes that were not swept far enough keep their previous
            // calibration instead of becoming a hair-trigger axis.
            if (axis.initial || (axis.max - axis.min) < 0.5) {
                return (this._calibrationBefore && this._calibrationBefore[i]) || { min: -1, center: 0, max: 1 };
            }
            if (!(axis.center > axis.min && axis.center < axis.max)) {
                axis.center = (axis.min + axis.max) / 2;
            }
            delete axis.initial;
            return axis;
        });
        this._calibrationBefore = null;
        this.saveCalibration();
    },

    poll: function () {
        if (this.gamepadIndex === null) {
            const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
            for (let i = 0; i < gamepads.length; i++) {
                if (gamepads[i]) {
                    this.gamepadIndex = i;
                    (this._noCtrl || (this._noCtrl = document.getElementById("noController"))).style.display = "none";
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

            // Piecewise linear around the recorded center so a stick whose
            // rest position is off-center actually gets corrected.
            const center = (cal.center > cal.min && cal.center < cal.max) ? cal.center : (cal.min + cal.max) / 2;
            let norm = rawVal >= center
                ? (rawVal - center) / (cal.max - center)
                : (rawVal - center) / (center - cal.min);
            norm = Math.max(-1, Math.min(1, norm));

            const deadzone = Math.min(0.9, Math.max(0, Number(settings.input.deadzone) || 0));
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

        const smoothing = Math.min(0.95, Math.max(0, Number(settings.input.smoothing) || 0));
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
