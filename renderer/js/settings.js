const defaultSettings = {
    preset: 'default',
    lang: 'ja',
    visuals: {
        bgColor: '#0f0f12',
        stickColor: '#ffffff',
        glowEnabled: true,
        glowColor: '#00ffff',
        stickShape: 'circle',
        stickSize: 16,
        showOutline: true,
        crosshairStyle: 'solid',
        dashedCrosshair: false,
        showFrame: true,
        crosshairColor: '#FFFFFF',
        frameColor: '#FFFFFF',
        backgroundEnabled: false, // overlay default: transparent
        stickBgEnabled: true,
        stickBgColor: '#ffffff',
        stickBgOpacity: 0.1,
        frameRoundness: 16,
        showLabels: true,
        labelTexts: {
            left: { top: 'Y+', bottom: 'Y-', left: 'X-', right: 'X+' },
            right: { top: 'Y+', bottom: 'Y-', left: 'X-', right: 'X+' }
        },
        stickEmoji: '🌺'
    },
    layout: {
        spacing: 30,
        offset: 0,
        verticalPos: 50,
        scale: 1.0,
        deviceLabel: { enabled: false, x: 50, y: 20, size: 24 },
        modeLabel: { enabled: false, x: 50, y: 80, size: 24 }
    },
    trails: {
        enabled: false,
        length: 20,
        width: 4,
        fade: true,
        color: '#FFFFFF',
        fadeCurve: 'ease', // 'linear' | 'ease' (remain^2) | 'exp' (remain^3)
        lifetime: 0,       // ms; 0 = derive from length (frames at 60fps)
        smoothness: 0.5,   // 0..1 resample density + spline tension
        glow: 0.3,         // glow pass alpha 0..1 (0 = no glow)
        taper: 0.65        // width taper toward the tail 0..1
    },
    input: {
        invertLy: true,
        invertRy: true,
        smoothing: 0.1,
        mapping: { lx: 3, ly: 2, rx: 0, ry: 1 },
        source: 'gamepad',
        deadzone: 0.05
    }
};

const presets = {
    default: {
        name: "Propo (Mode 2)",
        mapping: { lx: 3, ly: 2, rx: 0, ry: 1 },
        invert: { ly: true, ry: true }
    },
    mode1: {
        name: "Propo (Mode 1)",
        mapping: { lx: 3, ly: 1, rx: 0, ry: 2 },
        invert: { ly: true, ry: true }
    },
    xbox: {
        name: "Xbox",
        mapping: { lx: 0, ly: 1, rx: 2, ry: 3 },
        invert: { ly: false, ry: false }
    },
    ps: {
        name: "PlayStation",
        mapping: { lx: 0, ly: 1, rx: 2, ry: 5 },
        invert: { ly: false, ry: false }
    }
};

let currentSettings = JSON.parse(JSON.stringify(defaultSettings));

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

// Deep-merge saved settings over defaults, keeping only values whose type
// matches the default. A corrupt/old save can no longer crash startup.
function mergeSettings(defaults, saved) {
    if (!isPlainObject(saved)) return JSON.parse(JSON.stringify(defaults));
    const out = {};
    for (const key of Object.keys(defaults)) {
        const d = defaults[key];
        const v = saved[key];
        if (isPlainObject(d)) out[key] = mergeSettings(d, isPlainObject(v) ? v : {});
        else if (typeof d === 'number') out[key] = Number.isFinite(v) ? v : d;
        else if (typeof d === 'boolean') out[key] = typeof v === 'boolean' ? v : d;
        else if (typeof d === 'string') out[key] = typeof v === 'string' ? v : d;
        else out[key] = d;
    }
    return out;
}

function clampNum(v, min, max, fallback) {
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function sanitizeSettings() {
    const s = currentSettings, d = defaultSettings;
    if (!presets[s.preset] && s.preset !== 'custom') s.preset = d.preset;
    if (s.lang !== 'ja' && s.lang !== 'en') s.lang = d.lang;
    if (!['circle', 'square', 'diamond', 'emoji', 'filled'].includes(s.visuals.stickShape)) s.visuals.stickShape = d.visuals.stickShape;
    s.visuals.stickSize = clampNum(s.visuals.stickSize, 5, 50, d.visuals.stickSize);
    s.visuals.frameRoundness = clampNum(s.visuals.frameRoundness, 0, 50, d.visuals.frameRoundness);
    s.visuals.stickBgOpacity = clampNum(s.visuals.stickBgOpacity, 0, 1, d.visuals.stickBgOpacity);
    s.layout.spacing = clampNum(s.layout.spacing, 0, 100, d.layout.spacing);
    s.layout.offset = clampNum(s.layout.offset, -50, 50, d.layout.offset);
    s.layout.verticalPos = clampNum(s.layout.verticalPos, 0, 100, d.layout.verticalPos);
    s.layout.scale = clampNum(s.layout.scale, 0.5, 2, d.layout.scale);
    for (const lbl of [s.layout.deviceLabel, s.layout.modeLabel]) {
        lbl.x = clampNum(lbl.x, 0, 100, 50);
        lbl.y = clampNum(lbl.y, 0, 100, 50);
        lbl.size = clampNum(lbl.size, 10, 100, 24);
    }
    s.trails.length = clampNum(s.trails.length, 1, 200, d.trails.length);
    s.trails.width = clampNum(s.trails.width, 1, 20, d.trails.width);
    if (!['linear', 'ease', 'exp'].includes(s.trails.fadeCurve)) s.trails.fadeCurve = d.trails.fadeCurve;
    s.trails.lifetime = clampNum(s.trails.lifetime, 0, 5000, d.trails.lifetime);
    s.trails.smoothness = clampNum(s.trails.smoothness, 0, 1, d.trails.smoothness);
    s.trails.glow = clampNum(s.trails.glow, 0, 1, d.trails.glow);
    s.trails.taper = clampNum(s.trails.taper, 0, 1, d.trails.taper);
    s.input.smoothing = clampNum(s.input.smoothing, 0, 0.95, d.input.smoothing);
    s.input.deadzone = clampNum(s.input.deadzone, 0, 0.9, d.input.deadzone);
    for (const k of ['lx', 'ly', 'rx', 'ry']) {
        s.input.mapping[k] = Math.round(clampNum(s.input.mapping[k], 0, 10, d.input.mapping[k]));
    }
    if (s.input.source !== 'gamepad') s.input.source = 'gamepad';
}

function loadSettings() {
    try {
        const saved = localStorage.getItem('stickOverlaySettings');
        if (saved) currentSettings = mergeSettings(defaultSettings, JSON.parse(saved));
    } catch (error) {
        console.warn('Failed to load saved settings. Falling back to defaults.', error);
        try { localStorage.removeItem('stickOverlaySettings'); } catch (e) { /* ignore */ }
        currentSettings = JSON.parse(JSON.stringify(defaultSettings));
    }
    sanitizeSettings();
    try {
        applySettings();
    } catch (error) {
        console.error('applySettings failed; resetting to defaults.', error);
        currentSettings = JSON.parse(JSON.stringify(defaultSettings));
        applySettings();
    }
}

function updateMappingFromPreset(presetName) {
    const preset = presets[presetName];
    if (preset) {
        currentSettings.input.mapping = { ...preset.mapping };
        if (preset.invert) {
            currentSettings.input.invertLy = preset.invert.ly;
            currentSettings.input.invertRy = preset.invert.ry;
        }
        saveSettings();
    }
}

function saveSettings() {
    sanitizeSettings();
    applySettings(); // normalizes colors etc. before persisting
    try {
        localStorage.setItem('stickOverlaySettings', JSON.stringify(currentSettings));
    } catch (e) {
        console.warn('Failed to save settings.', e);
    }
}

function normalizeHexColor(value, fallback) {
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function applySettings() {
    currentSettings.visuals.bgColor = normalizeHexColor(currentSettings.visuals.bgColor, defaultSettings.visuals.bgColor);
    currentSettings.visuals.glowColor = normalizeHexColor(currentSettings.visuals.glowColor, defaultSettings.visuals.glowColor);
    currentSettings.visuals.crosshairColor = normalizeHexColor(currentSettings.visuals.crosshairColor, defaultSettings.visuals.crosshairColor);
    currentSettings.visuals.frameColor = normalizeHexColor(currentSettings.visuals.frameColor, defaultSettings.visuals.frameColor);
    currentSettings.visuals.stickColor = normalizeHexColor(currentSettings.visuals.stickColor, defaultSettings.visuals.stickColor);
    currentSettings.visuals.stickBgColor = normalizeHexColor(currentSettings.visuals.stickBgColor, defaultSettings.visuals.stickBgColor);
    currentSettings.trails.color = normalizeHexColor(currentSettings.trails.color, defaultSettings.trails.color);

    const bgLayer = document.getElementById('background-layer');
    if (currentSettings.visuals.backgroundEnabled) {
        document.body.style.backgroundColor = currentSettings.visuals.bgColor;
        if (bgLayer) bgLayer.style.display = '';
    } else {
        document.body.style.backgroundColor = 'transparent';
        if (bgLayer) bgLayer.style.display = 'none';
    }

    document.documentElement.style.setProperty('--glow-color', currentSettings.visuals.glowColor);
    document.documentElement.style.setProperty('--crosshair-color', currentSettings.visuals.crosshairColor);
    document.documentElement.style.setProperty('--frame-color', currentSettings.visuals.frameColor);
    document.documentElement.style.setProperty('--stick-color', currentSettings.visuals.stickColor);

    const sticks = document.querySelectorAll('.stick-point');
    sticks.forEach(el => {
        el.style.borderColor = currentSettings.visuals.stickColor;
        el.style.backgroundColor = currentSettings.visuals.stickShape === 'filled' ? currentSettings.visuals.stickColor : 'transparent';

        const size = currentSettings.visuals.stickSize;
        // Fix for alignment: box-sizing is border-box, so explicit width includes border.
        // We should just center based on the full size.
        const offset = size / 2;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.marginLeft = `-${offset}px`;
        el.style.marginTop = `-${offset}px`;

        // Emoji Handling
        if (currentSettings.visuals.stickShape === 'emoji') {
            el.innerText = currentSettings.visuals.stickEmoji || '🌺';
            el.classList.add('emoji');
            el.style.fontSize = `${size * 1.5}px`;
            el.style.backgroundColor = 'transparent';
            el.style.border = 'none';
        } else {
            el.innerText = '';
            el.classList.remove('emoji');
            el.style.border = '';
            el.style.fontSize = '';
        }
    });

    const crosshairs = document.querySelectorAll('.stick-horizontal, .stick-vertical');
    crosshairs.forEach(el => {
        const isDashed = currentSettings.visuals.dashedCrosshair;
        const color = currentSettings.visuals.crosshairColor || '#FFFFFF';

        if (isDashed) {
            el.style.backgroundColor = 'transparent';
            if (el.classList.contains('stick-horizontal')) {
                el.style.height = '1px';
                el.style.background = `repeating-linear-gradient(to right, ${color} 0px, ${color} 8px, transparent 8px, transparent 12px)`;
            } else {
                el.style.width = '1px';
                el.style.background = `repeating-linear-gradient(to bottom, ${color} 0px, ${color} 8px, transparent 8px, transparent 12px)`;
            }
        } else {
            el.style.backgroundColor = color;
            el.style.background = color;
            if (el.classList.contains('stick-horizontal')) {
                el.style.height = '2px';
            } else {
                el.style.width = '2px';
            }
        }
    });

    // Layout Shape Logic
    const stickContainers = document.querySelectorAll('.stick');
    stickContainers.forEach(el => {
        if (currentSettings.visuals.showFrame) {
            el.style.border = `2px solid ${currentSettings.visuals.frameColor}`;
            el.classList.add('show-frame');
        } else {
            el.style.border = 'none';
            el.classList.remove('show-frame');
        }

        // Revert to just roundness logic
        el.style.borderRadius = `${currentSettings.visuals.frameRoundness}%`;

        if (currentSettings.visuals.stickBgEnabled) {
            const hex = currentSettings.visuals.stickBgColor.replace('#', '');
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            const opacity = currentSettings.visuals.stickBgOpacity !== undefined ? currentSettings.visuals.stickBgOpacity : defaultSettings.visuals.stickBgOpacity;
            el.style.backgroundColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        } else {
            el.style.backgroundColor = 'transparent';
        }

        const labels = el.querySelector('.stick-labels');
        if (labels) {
            labels.style.display = currentSettings.visuals.showLabels ? 'block' : 'none';
        }
    });

    // Device Label Logic
    const devLabel = document.getElementById('device-label');
    if (devLabel) {
        const conf = currentSettings.layout.deviceLabel || { enabled: false, x: 50, y: 20 };
        devLabel.style.display = conf.enabled ? 'block' : 'none';
        devLabel.style.left = `${conf.x}%`;
        devLabel.style.top = `${conf.y}%`;
        devLabel.style.fontSize = `${conf.size !== undefined ? conf.size : 24}px`;

        // Update Text (Example: use Gamepad ID or "Controller")
        // This is usually updated by Input loop but we ensure visibility here
    }

    // Mode Label Logic
    const modeLabel = document.getElementById('mode-label');
    if (modeLabel) {
        const conf = currentSettings.layout.modeLabel || { enabled: false, x: 50, y: 80 };
        modeLabel.style.display = conf.enabled ? 'block' : 'none';
        modeLabel.style.left = `${conf.x}%`;
        modeLabel.style.top = `${conf.y}%`;
        modeLabel.style.fontSize = `${conf.size !== undefined ? conf.size : 24}px`;

        // Set Mode Text
        const presetKey = currentSettings.preset || 'default';
        const presetName = presets[presetKey] ? presets[presetKey].name : 'Custom';
        modeLabel.innerText = presetName;
    }
    const updateLabels = (stickId, mappingX, mappingY) => {
        const stick = document.getElementById(stickId);
        if (!stick) return;

        const top = stick.querySelector('.label-top');
        const bottom = stick.querySelector('.label-bottom');
        const left = stick.querySelector('.label-left');
        const right = stick.querySelector('.label-right');

        if (currentSettings.visuals.showLabels) {
            const isLeft = stickId === 'leftStick';
            const labels = isLeft ? currentSettings.visuals.labelTexts.left : currentSettings.visuals.labelTexts.right;
            if (top) {
                top.innerText = labels.top || "";
                top.style.display = labels.top && labels.top.trim() !== "" ? "" : "none";
            }
            if (bottom) {
                bottom.innerText = labels.bottom || "";
                bottom.style.display = labels.bottom && labels.bottom.trim() !== "" ? "" : "none";
            }
            if (left) {
                left.innerText = labels.left || "";
                left.style.display = labels.left && labels.left.trim() !== "" ? "" : "none";
            }
            if (right) {
                right.innerText = labels.right || "";
                right.style.display = labels.right && labels.right.trim() !== "" ? "" : "none";
            }
        }
    };

    updateLabels('leftStick', currentSettings.input.mapping.lx, currentSettings.input.mapping.ly);
    updateLabels('rightStick', currentSettings.input.mapping.rx, currentSettings.input.mapping.ry);

    const container = document.getElementById('container');
    if (currentSettings.visuals.glowEnabled) {
        container.classList.add('glow-effect');
    } else {
        container.classList.remove('glow-effect');
    }

    const points = document.querySelectorAll('.stick-point');
    points.forEach(p => {
        p.className = 'stick-point';
        p.classList.add(currentSettings.visuals.stickShape);
        if (!currentSettings.visuals.showOutline) {
            p.classList.add('no-outline');
        }
    });



    const leftStick = document.getElementById('leftStick');
    const rightStick = document.getElementById('rightStick');
    const scale = currentSettings.layout.scale || 1.0;

    // Spacing / Offset Logic
    // Fallback if missing
    let spacing = currentSettings.layout.spacing;
    let offset = currentSettings.layout.offset;

    if (!Number.isFinite(spacing)) spacing = currentSettings.layout.spacing = defaultSettings.layout.spacing;
    if (!Number.isFinite(offset)) offset = currentSettings.layout.offset = defaultSettings.layout.offset;

    const vPos = currentSettings.layout.verticalPos !== undefined ? currentSettings.layout.verticalPos : 50;

    // Calculate Positions
    const leftPos = 50 + offset - (spacing / 2);
    const rightPos = 50 + offset + (spacing / 2);

    if (leftStick && rightStick) {
        leftStick.style.left = `${leftPos}%`;
        leftStick.style.top = `${vPos}%`;
        leftStick.style.transform = `translate(-50%, -50%) scale(${scale})`;

        rightStick.style.left = `${rightPos}%`;
        rightStick.style.top = `${vPos}%`;
        rightStick.style.transform = `translate(-50%, -50%) scale(${scale})`;
    }

    if (typeof updateSettingsUI === 'function') updateSettingsUI();
    if (window.Render && window.Render.updateLayout) {
        window.Render.updateLayout();
    }
}

window.Settings = {
    get: () => currentSettings,
    set: (key, value) => {
        const parts = String(key).split('.');
        let obj = currentSettings;
        for (let i = 0; i < parts.length - 1; i++) {
            if (!isPlainObject(obj[parts[i]])) return;
            obj = obj[parts[i]];
        }
        obj[parts[parts.length - 1]] = value;
        saveSettings();
    },
    save: saveSettings,
    load: loadSettings,
    apply: applySettings, // re-apply without persisting (OBS params)
    updateMappingFromPreset: updateMappingFromPreset,
    presets: presets
};
