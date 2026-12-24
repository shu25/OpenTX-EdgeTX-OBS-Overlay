const defaultSettings = {
    preset: 'default',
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
        backgroundEnabled: true,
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
        spacing: 20,
        leftPos: 35,
        rightPos: 65,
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
        color: '#FFFFFF'
    },
    input: {
        invertLy: true,
        invertRy: true,
        smoothing: 0.1,
        mapping: { lx: 3, ly: 2, rx: 0, ry: 1 },
        source: 'openvr'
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
    },
    quest: {
        name: "Meta Quest",
        mapping: { lx: 0, ly: 1, rx: 2, ry: 3 },
        invert: { ly: false, ry: false }
    }
};

let currentSettings = JSON.parse(JSON.stringify(defaultSettings));

function loadSettings() {
    const saved = localStorage.getItem('stickOverlaySettings');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            currentSettings = {
                ...defaultSettings,
                ...parsed,
                visuals: {
                    ...defaultSettings.visuals,
                    ...parsed.visuals,
                    labelTexts: {
                        left: { ...defaultSettings.visuals.labelTexts.left, ...(parsed.visuals?.labelTexts?.left || {}) },
                        right: { ...defaultSettings.visuals.labelTexts.right, ...(parsed.visuals?.labelTexts?.right || {}) }
                    }
                },
                layout: { ...defaultSettings.layout, ...parsed.layout },
                trails: { ...defaultSettings.trails, ...parsed.trails },
                input: { ...defaultSettings.input, ...parsed.input }
            };
        } catch (error) {
            console.warn('Failed to load saved settings. Falling back to defaults.', error);
            localStorage.removeItem('stickOverlaySettings');
        }
    }
    applySettings();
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
    localStorage.setItem('stickOverlaySettings', JSON.stringify(currentSettings));
    applySettings();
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

    if (currentSettings.visuals.backgroundEnabled) {
        document.body.style.backgroundColor = currentSettings.visuals.bgColor;
    } else {
        document.body.style.backgroundColor = 'transparent';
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

    if (spacing === undefined || offset === undefined) {
        spacing = 30;
        offset = 0;
        currentSettings.layout.spacing = spacing;
        currentSettings.layout.offset = offset;
    }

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

    updateSettingsUI();
    if (window.Render && window.Render.updateLayout) {
        window.Render.updateLayout();
    }
}

window.Settings = {
    get: () => currentSettings,
    set: (key, value) => {
    },
    save: saveSettings,
    load: loadSettings,
    updateMappingFromPreset: updateMappingFromPreset,
    presets: presets
};
