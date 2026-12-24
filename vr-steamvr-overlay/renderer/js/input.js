const Input = {
    gamepadIndex: null,
    vrGamepadIndex: null,
    vrLeftGamepadIndex: null,
    vrRightGamepadIndex: null,

    // Calibration State: [min, center, max] for 6 axes
    calibrationData: Array(6).fill(null).map(() => ({ min: -1, center: 0, max: 1 })),
    isCalibrating: false,

    openvrData: null,
    openvrStatus: { connected: false, message: '' },

    getInputSource: function () {
        const settings = window.Settings.get();
        return settings.input ? (settings.input.source || 'gamepad') : 'gamepad';
    },

    isOpenVRSource: function () {
        return this.getInputSource() === 'openvr';
    },

    isVrGamepadSource: function () {
        return this.getInputSource() === 'vrgamepad';
    },

    isVrGamepad: function (gamepad) {
        if (!gamepad || !gamepad.id) return false;
        return /(vr|xr|openvr|steamvr|oculus|quest|touch|vive|index|wmr|windows mixed reality)/i.test(gamepad.id);
    },

    getVrHand: function (gamepad) {
        if (!gamepad) return '';
        if (gamepad.hand === 'left' || gamepad.hand === 'right') return gamepad.hand;
        const id = gamepad.id || '';
        if (/\b(left|lhand|left hand|左)\b/i.test(id)) return 'left';
        if (/\b(right|rhand|right hand|右)\b/i.test(id)) return 'right';
        return '';
    },

    hasActiveGamepadSource: function () {
        const source = this.getInputSource();
        if (source === 'vrgamepad') {
            const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
            const left = this.vrLeftGamepadIndex !== null ? gamepads[this.vrLeftGamepadIndex] : null;
            const right = this.vrRightGamepadIndex !== null ? gamepads[this.vrRightGamepadIndex] : null;
            const fallback = this.vrGamepadIndex !== null ? gamepads[this.vrGamepadIndex] : null;
            return !!(left || right || fallback);
        }
        if (source === 'gamepad') {
            const gamepad = this.gamepadIndex !== null ? navigator.getGamepads()[this.gamepadIndex] : null;
            return !!gamepad;
        }
        return false;
    },

    showNoController: function () {
        const noCtrl = document.getElementById('noController');
        if (!noCtrl) return;
        noCtrl.style.display = 'block';
        const messageEl = noCtrl.querySelector('div');
        if (!messageEl || !window.UI) return;
        const t = window.UI.translations[window.UI.currentLang];
        messageEl.innerText = this.isVrGamepadSource()
            ? t.no_vr_controller
            : t.no_controller;
    },

    refreshVrGamepads: function () {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        this.vrGamepadIndex = null;
        this.vrLeftGamepadIndex = null;
        this.vrRightGamepadIndex = null;

        for (let i = 0; i < gamepads.length; i++) {
            const gamepad = gamepads[i];
            if (!this.isVrGamepad(gamepad)) continue;

            if (this.vrGamepadIndex === null) {
                this.vrGamepadIndex = i;
            }

            const hand = this.getVrHand(gamepad);
            if (hand === 'left' && this.vrLeftGamepadIndex === null) {
                this.vrLeftGamepadIndex = i;
            } else if (hand === 'right' && this.vrRightGamepadIndex === null) {
                this.vrRightGamepadIndex = i;
            } else if (!hand && this.vrLeftGamepadIndex === null) {
                this.vrLeftGamepadIndex = i;
            } else if (!hand && this.vrRightGamepadIndex === null && this.vrLeftGamepadIndex !== i) {
                this.vrRightGamepadIndex = i;
            }
        }
    },

    init: function () {
        this.loadCalibration();

        window.addEventListener("gamepadconnected", (e) => {
            console.log("Gamepad connected at index %d: %s.", e.gamepad.index, e.gamepad.id);
            if (this.isVrGamepad(e.gamepad)) {
                this.vrGamepadIndex = e.gamepad.index;
            }
            if (!this.isVrGamepadSource()) {
                this.gamepadIndex = e.gamepad.index;
            }
            if (!this.isOpenVRSource() && (!this.isVrGamepadSource() || this.isVrGamepad(e.gamepad))) {
                document.getElementById('noController').style.display = 'none';
            }
        });

        window.addEventListener("gamepaddisconnected", (e) => {
            console.log("Gamepad disconnected from index %d.", e.gamepad.index);
            if (this.gamepadIndex === e.gamepad.index) {
                this.gamepadIndex = null;
            }
            if (this.vrGamepadIndex === e.gamepad.index) {
                this.vrGamepadIndex = null;
            }
            if (this.vrLeftGamepadIndex === e.gamepad.index) {
                this.vrLeftGamepadIndex = null;
            }
            if (this.vrRightGamepadIndex === e.gamepad.index) {
                this.vrRightGamepadIndex = null;
            }
            if (!this.isOpenVRSource() && !this.hasActiveGamepadSource()) {
                this.showNoController();
            }
        });

        if (window.electronAPI) {
            window.electronAPI.onOpenVRInput((data) => {
                this.openvrData = data;
                if (window.UI && window.UI.updateVrRawData) {
                    window.UI.updateVrRawData(data);
                }
            });
            window.electronAPI.onOpenVRStatus((data) => {
                this.openvrStatus = data;
                if (window.UI && window.UI.updateVrRawData) {
                    window.UI.updateVrRawData({ type: "status", ...data });
                }
                if (this.isOpenVRSource()) {
                    const noCtrl = document.getElementById('noController');
                    if (noCtrl) {
                        noCtrl.style.display = data.connected ? 'none' : 'block';
                        if (!data.connected) {
                            noCtrl.querySelector('div').innerText = `SteamVR: ${data.message || 'Disconnected'}`;
                        } else {
                            noCtrl.querySelector('div').innerText = window.UI ? window.UI.translations[window.UI.currentLang].no_controller : 'Controller Disconnected';
                        }
                    }
                }
            });
        }
    },

    loadCalibration: function () {
        // In a real app, we might load this from localStorage/settings
        // For now, defaults are fine (-1, 0, 1)
        const saved = localStorage.getItem('stick_calibration');
        if (saved) {
            try {
                this.calibrationData = JSON.parse(saved);
            } catch (e) { console.error('Failed to load calibration', e); }
        }
    },

    saveCalibration: function () {
        localStorage.setItem('stick_calibration', JSON.stringify(this.calibrationData));
    },

    startCalibration: function () {
        this.isCalibrating = true;
        // Reset to raw limits for capturing
        this.calibrationData = Array(6).fill(null).map(() => ({ min: 0, center: 0, max: 0, initial: true }));
        window.calibrationMode = true;
    },

    stopCalibration: function () {
        this.isCalibrating = false;
        window.calibrationMode = false;

        // Sanity check: ensure min < center < max
        this.calibrationData.forEach(axis => {
            if (axis.initial) { // If untouched, revert to defaults
                axis.min = -1; axis.center = 0; axis.max = 1;
            }
            if (axis.max === axis.min) { axis.max = axis.min + 0.1; } // Prevent div by zero
        });
        this.saveCalibration();
    },

    poll: function () {
        const source = this.getInputSource();

        if (this.isOpenVRSource()) {
            if (this.openvrStatus && this.openvrStatus.connected && this.openvrData) {
                return this.processOpenVRInput(this.openvrData);
            }
            return null;
        }

        if (this.isVrGamepadSource()) {
            this.refreshVrGamepads();
            if (this.hasActiveGamepadSource()) {
                document.getElementById('noController').style.display = 'none';
                return this.processVrGamepadInput();
            }
            this.showNoController();
            return null;
        }

        if (this.gamepadIndex === null) {
            const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
            for (let i = 0; i < gamepads.length; i++) {
                if (gamepads[i]) {
                    this.gamepadIndex = i;
                    document.getElementById('noController').style.display = 'none';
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

        // Handle Calibration Logic
        if (this.isCalibrating) {
            gamepad.axes.forEach((val, i) => {
                if (i >= 6) return;
                const axis = this.calibrationData[i];
                if (axis.initial) {
                    axis.min = axis.max = axis.center = val;
                    axis.initial = false;
                } else {
                    if (val < axis.min) axis.min = val;
                    if (val > axis.max) axis.max = val;
                    // Center is tricky to auto-detect without user stopping, 
                    // usually we assume start pos is center or simply take mid?
                    // Wochawo implies rigorous min/max. We will treat 'center' as 0 or 
                    // capture it at start? simpler: loose calibration just expands min/max.
                    // For better center, we might assume 0.0 unless specified.
                    // Let's stick to expanding bounds.
                }
            });
            // Update UI
            for (let i = 0; i < 6; i++) {
                const el = document.getElementById(`cal-axis-${i}`);
                if (el && gamepad.axes[i] !== undefined) el.textContent = gamepad.axes[i].toFixed(2);
            }
        }

        const normalize = (axisIndex, rawVal) => {
            // Apply deadzone from settings if needed (omitted for now as requested 'wochawo' style often relies on calib)
            // Normalization:
            const cal = this.calibrationData[axisIndex] || { min: -1, center: 0, max: 1 };

            // Simple expansion calibration (wochawo style often just maps min..max to -1..1)
            // or (min..center -> -1..0) and (center..max -> 0..1)

            // Avoid division by zero
            if (cal.max === cal.min) return 0;

            let norm = 0;
            // Assuming default center is roughly 0 in raw coords usually, 
            // but if calibration captured a specific center we'd use it.
            // For now, let's map min..max to -1..1
            norm = (2 * (rawVal - cal.min) / (cal.max - cal.min)) - 1;

            // Clamp
            if (norm > 1) norm = 1;
            if (norm < -1) norm = -1;

            // Apply Deadzone
            const deadzone = settings.input.deadzone !== undefined ? settings.input.deadzone : 0.05; // Default 5%
            if (Math.abs(norm) < deadzone) {
                norm = 0;
            } else {
                // Rescale to 0-1 range outside deadzone
                norm = Math.sign(norm) * ((Math.abs(norm) - deadzone) / (1 - deadzone));
            }

            return norm;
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
    },

    processVrGamepadInput: function () {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        const left = this.vrLeftGamepadIndex !== null ? gamepads[this.vrLeftGamepadIndex] : null;
        const right = this.vrRightGamepadIndex !== null ? gamepads[this.vrRightGamepadIndex] : null;
        const fallback = this.vrGamepadIndex !== null ? gamepads[this.vrGamepadIndex] : null;

        const readAxis = (gamepad, axisIndex) => {
            if (!gamepad || !gamepad.axes || gamepad.axes[axisIndex] === undefined) return 0;
            const value = Number(gamepad.axes[axisIndex]);
            return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
        };

        const settings = window.Settings.get();
        let lx = readAxis(left || fallback, 0);
        let ly = readAxis(left || fallback, 1);
        let rx = readAxis(right, 0);
        let ry = readAxis(right, 1);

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
        this.currentInput.raw = {
            id: [
                left ? `L: ${left.id}` : null,
                right ? `R: ${right.id}` : null
            ].filter(Boolean).join(' / ') || (fallback ? fallback.id : 'VR Controller')
        };

        return this.currentInput;
    },

    processOpenVRInput: function (data) {
        const settings = window.Settings.get();

        let lx = data.lx;
        let ly = data.ly;
        let rx = data.rx;
        let ry = data.ry;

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
        this.currentInput.raw = { id: "SteamVR Controller" };

        return this.currentInput;
    }
};

window.Input = Input;
