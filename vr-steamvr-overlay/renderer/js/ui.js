const UI = {
    // Dictionary for Localization
    translations: {
        en: {
            hint_settings: "Settings",
            hint_clean: "Clean View",
            no_controller: "Controller Disconnected",
            no_vr_controller: "VR controller not detected",
            settings_title: "Configuration",
            tab_general: "General",
            tab_visuals: "Visuals",
            tab_trails: "Trails",
            tab_layout: "Layout",
            tab_bindings: "Input",
            preset: "Preset",
            label_config: "Label Configuration",
            left_stick_labels: "Left Stick Labels (T/B/L/R)",
            right_stick_labels: "Right Stick Labels (T/B/L/R)",
            bg_transparent: "Transparent Background",
            bg_color: "Background Color",
            stick_color: "Stick Color",
            glow_effect: "Glow Effect",
            stick_shape: "Stick Shape",
            shape_circle: "Circle",
            shape_square: "Square",
            shape_diamond: "Diamond",
            stick_size: "Stick Size",
            show_frame: "Show Frame",
            frame_roundness: "Frame Roundness",
            stick_bg_enabled: "Inner Background",
            stick_bg_color: "Inner Color",
            stick_bg_opacity: "Inner Opacity",
            enable_trails: "Enable Trails",
            trail_length: "Length",
            trail_color: "Color",
            trail_width: "Width",
            trail_fade: "Fade Out",
            stick_spacing: "Stick Spacing",
            center_offset: "Center Offset",
            scale: "Scale",
            left_pos_x: "Left Stick X",
            right_pos_x: "Right Stick X",
            vertical_pos: "Vertical Pos",
            invert_left_y: "Invert Left Y",
            invert_right_y: "Invert Right Y",
            smoothing: "Smoothing",
            axis_mapping: "Axis Mapping",
            calibration: "Calibration",
            btn_start: "Start",
            btn_stop: "Stop",
            cal_hint: "Move sticks to identify axis numbers",
            input_source: "Input Source",
            source_type: "Source",
            source_gamepad: "Gamepad API (Browser)",
            source_vr_gamepad: "VR Controller (Gamepad API)",
            source_openvr: "SteamVR (OpenVR)",
            axis_settings: "Axis Settings",

            // New Keys
            auto_transition: "Auto Transition",
            enable_auto_hide: "Enable Auto Hide",
            effect: "Effect",
            timeout: "Timeout (s)",
            device_label_settings: "Device Label Settings",
            show_device_label: "Show Label",
            position: "Position",
            color: "Color",
            general_visuals: "General Visuals",
            layout_shape: "Layout Shape",
            shape_box: "Box",
            shape_emoji: "Emoji",
            emoji_char: "Emoji Character",
            tab_credits: "Credits",
            mode_label_settings: "Mode Label Settings",
            show_mode_label: "Show Mode Label",
            position_x: "Position X",
            position_y: "Position Y",
            label_size: "Size",
        },
        ja: {
            hint_settings: "設定",
            hint_clean: "UI非表示",
            no_controller: "コントローラー未接続",
            no_vr_controller: "VRコントローラー未接続",
            settings_title: "設定",
            tab_general: "一般",
            tab_visuals: "外観",
            tab_trails: "軌跡",
            tab_layout: "配置",
            tab_bindings: "入力",
            preset: "プリセット",
            label_config: "ラベル設定",
            left_stick_labels: "左スティック (上/下/左/右)",
            right_stick_labels: "右スティック (上/下/左/右)",
            bg_transparent: "背景透明化",
            bg_color: "背景色",
            stick_color: "スティック色",
            glow_effect: "発光エフェクト",
            stick_shape: "形状",
            shape_circle: "円形",
            shape_square: "四角",
            shape_diamond: "ひし形",
            stick_size: "サイズ",
            show_frame: "枠を表示",
            frame_roundness: "枠の丸み",
            stick_bg_enabled: "枠内背景",
            stick_bg_color: "枠内色",
            stick_bg_opacity: "枠内透明度",
            enable_trails: "軌跡を表示",
            trail_length: "長さ",
            trail_color: "色",
            trail_width: "太さ",
            trail_fade: "フェード",
            scale: "スケール",
            left_pos_x: "左スティック位置(X)",
            right_pos_x: "右スティック位置(X)",
            vertical_pos: "垂直位置",
            invert_left_y: "左スティックY反転",
            invert_right_y: "右スティックY反転",
            smoothing: "スムージング",
            axis_mapping: "軸割り当て",
            calibration: "キャリブレーション",
            btn_start: "開始",
            btn_stop: "停止",
            cal_hint: "スティックを動かして軸を確認してください",
            input_source: "入力ソース",
            source_type: "ソース",
            source_gamepad: "Gamepad API (ブラウザ)",
            source_vr_gamepad: "VRコントローラー (Gamepad API)",
            source_openvr: "SteamVR (OpenVR)",
            axis_settings: "軸設定",

            // New Keys
            auto_transition: "自動非表示",
            enable_auto_hide: "自動非表示を有効化",
            effect: "エフェクト",
            timeout: "待機時間 (秒)",
            device_label_settings: "デバイス名表示",
            show_device_label: "表示する",
            position: "位置",
            color: "色",
            general_visuals: "一般設定",
            layout_shape: "外枠形状",
            shape_box: "四角",
            shape_emoji: "絵文字",
            emoji_char: "表示する絵文字",
            tab_credits: "クレジット",
            mode_label_settings: "モード表示",
            show_mode_label: "モードを表示",
            position_x: "位置 (横)",
            position_y: "位置 (縦)",
            label_size: "サイズ",
        }
    },

    currentLang: 'ja', // Default

    init: function () {
        this.setupKeyboardNav();
        this.bindSettings();
        this.bindLanguageSwitcher();
        this.updateLanguage('ja'); // Init language

        document.getElementById('close-settings').addEventListener('click', () => {
            this.toggleSettings(false);
        });

        const tabs = document.querySelectorAll('.tab-btn');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                this.switchTab(tab.dataset.tab);
            });
        });
    },

    bindLanguageSwitcher: function () {
        const langBtns = document.querySelectorAll('.lang-btn');
        langBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const lang = btn.dataset.lang;
                this.updateLanguage(lang);

                // Update active state
                langBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });
    },

    updateLanguage: function (lang) {
        if (!this.translations[lang]) return;
        this.currentLang = lang;

        const t = this.translations[lang];
        const elements = document.querySelectorAll('[data-i18n]');

        elements.forEach(el => {
            const key = el.dataset.i18n;
            if (t[key]) {
                // If it has specialized content like key-badges, we might need a different approach
                // but for now, most simple text replacements work.
                // For 'hint_settings' and 'hint_clean', they have inner HTML spans.
                // We handle these specific cases or just replace text node if possible.

                if (el.tagName === 'INPUT' && el.type === 'button') {
                    el.value = t[key];
                } else {
                    el.textContent = t[key];
                }
            }
        });

        // Loop checks for dynamic buttons like calibration
        const calBtn = document.getElementById('calibration-btn');
        if (calBtn) {
            const isStart = calBtn.classList.contains('active');
            // Logic handled in click listener, but text needs update
            calBtn.textContent = isStart ? t.btn_stop : t.btn_start;
        }
    },

    toggleSettings: function (forceState) {
        const modal = document.getElementById('settings-modal');
        const isHidden = modal.classList.contains('hidden');
        const newState = forceState !== undefined ? !forceState : !isHidden;

        if (newState) {
            modal.classList.add('hidden');
            if (window.electronAPI) {
                window.electronAPI.setIgnoreMouseEvents(true, { forward: true });
            }
        } else {
            modal.classList.remove('hidden');
            if (window.electronAPI) {
                window.electronAPI.setIgnoreMouseEvents(false);
            }
            this.focusFirstElement();
        }
    },

    switchTab: function (tabName) {
        document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        const tabBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
        const tabContent = document.getElementById(`tab-${tabName}`);

        if (tabBtn && tabContent) {
            tabBtn.classList.add('active');
            tabContent.classList.add('active');
            this.focusFirstElement();
        }
    },

    setupKeyboardNav: function () {
        document.addEventListener('keydown', (e) => {
            if (e.key === 's' || e.key === 'S') {
                if (document.activeElement.tagName !== 'INPUT' || document.activeElement.type !== 'text') {
                    e.preventDefault();
                    this.toggleSettings();
                    return;
                }
            }
            if (e.key === 'c' || e.key === 'C') {
                if (document.activeElement.tagName !== 'INPUT' || document.activeElement.type !== 'text') {
                    document.body.classList.toggle('clean-view');
                    return;
                }
            }

            const modal = document.getElementById('settings-modal');
            if (modal.classList.contains('hidden')) return;

            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) {
                this.handleNavigation(e);
            }
        });
    },

    getFocusables: function () {
        const activeTab = document.querySelector('.tab-content.active');
        if (!activeTab) return [];
        const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
        const contentElements = Array.from(activeTab.querySelectorAll('input, select, button'));
        return [...tabButtons, ...contentElements];
    },

    focusFirstElement: function () {
        const focusables = this.getFocusables();
        if (focusables.length > 0) {
            focusables[0].focus();
        }
    },

    handleNavigation: function (e) {
        const focusables = this.getFocusables();
        const currentIndex = focusables.indexOf(document.activeElement);

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const nextIndex = (currentIndex + 1) % focusables.length;
            focusables[nextIndex].focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prevIndex = (currentIndex - 1 + focusables.length) % focusables.length;
            focusables[prevIndex].focus();
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            if (document.activeElement.classList.contains('tab-btn')) {
                // Could implement tab switching with arrows here
            }
        }
    },

    bindSettings: function () {
        const bind = (id, category, key, type = 'value') => {
            const el = document.getElementById(id);
            if (!el) return;

            const current = window.Settings.get();
            if (category) {
                if (type === 'checkbox') {
                    el.checked = current[category][key];
                } else if (key.includes('.')) {
                    const parts = key.split('.');
                    let value = current[category];
                    for (let part of parts) {
                        value = value[part];
                    }
                    el.value = value;
                } else {
                    el.value = current[category][key];
                }
            } else {
                if (type === 'checkbox') el.checked = current[key];
                else el.value = current[key];
            }

            // Update sample if exists
            const sample = document.getElementById(id + '-sample');
            if (sample) {
                sample.style.backgroundColor = el.value;
            }

            const eventType = (type === 'range' || type === 'text') ? 'input' : 'change';
            el.addEventListener(eventType, (e) => {
                let val;
                if (type === 'checkbox') val = e.target.checked;
                else if (type === 'number') val = parseInt(e.target.value) || 0;
                else if (type === 'range') val = parseFloat(e.target.value) || 0;
                else val = e.target.value;

                // Sync sample
                if (sample) {
                    sample.style.backgroundColor = val;
                }

                if (category) {
                    if (key.includes('.')) {
                        const parts = key.split('.');
                        let obj = window.Settings.get()[category];
                        for (let i = 0; i < parts.length - 1; i++) {
                            obj = obj[parts[i]];
                        }
                        obj[parts[parts.length - 1]] = val;
                    } else {
                        window.Settings.get()[category][key] = val;
                    }
                } else {
                    window.Settings.get()[key] = val;
                }
                window.Settings.save();
            });
        };

        const bgTransparent = document.getElementById('bg-transparent');
        if (bgTransparent) {
            bgTransparent.checked = !window.Settings.get().visuals.backgroundEnabled;
            bgTransparent.addEventListener('change', (e) => {
                window.Settings.get().visuals.backgroundEnabled = !e.target.checked;
                window.Settings.save();
            });
        }

        bind('bg-color', 'visuals', 'bgColor', 'text');
        bind('stick-color', 'visuals', 'stickColor', 'text');
        bind('glow-enabled', 'visuals', 'glowEnabled', 'checkbox');
        bind('glow-color', 'visuals', 'glowColor', 'text');
        bind('stick-shape', 'visuals', 'stickShape');
        document.getElementById('stick-shape').addEventListener('change', (e) => {
            const isEmoji = e.target.value === 'emoji';
            document.getElementById('emoji-settings').style.display = isEmoji ? 'block' : 'none';
        });
        bind('emoji-char', 'visuals', 'stickEmoji', 'text');

        // Initial check for emoji input visibility
        if (window.Settings.get().visuals.stickShape === 'emoji') {
            document.getElementById('emoji-settings').style.display = 'block';
        }

        bind('stick-size', 'visuals', 'stickSize', 'range');
        bind('dashed-crosshair', 'visuals', 'dashedCrosshair', 'checkbox');
        bind('show-frame', 'visuals', 'showFrame', 'checkbox');
        bind('frame-roundness', 'visuals', 'frameRoundness', 'range');
        bind('stick-bg-enabled', 'visuals', 'stickBgEnabled', 'checkbox');
        bind('stick-bg-color', 'visuals', 'stickBgColor', 'text');
        bind('stick-bg-opacity', 'visuals', 'stickBgOpacity', 'range');
        bind('show-labels', 'visuals', 'showLabels', 'checkbox');

        bind('label-left-top', 'visuals', 'labelTexts.left.top', 'text');
        bind('label-left-bottom', 'visuals', 'labelTexts.left.bottom', 'text');
        bind('label-left-left', 'visuals', 'labelTexts.left.left', 'text');
        bind('label-left-right', 'visuals', 'labelTexts.left.right', 'text');
        bind('label-right-top', 'visuals', 'labelTexts.right.top', 'text');
        bind('label-right-bottom', 'visuals', 'labelTexts.right.bottom', 'text');
        bind('label-right-left', 'visuals', 'labelTexts.right.left', 'text');
        bind('label-right-right', 'visuals', 'labelTexts.right.right', 'text');

        // New Labels
        bind('device-label-enabled', 'layout', 'deviceLabel.enabled', 'checkbox');
        bind('device-label-x', 'layout', 'deviceLabel.x', 'range');
        bind('device-label-y', 'layout', 'deviceLabel.y', 'range');
        bind('device-label-size', 'layout', 'deviceLabel.size', 'range');

        bind('mode-label-enabled', 'layout', 'modeLabel.enabled', 'checkbox');
        bind('mode-label-x', 'layout', 'modeLabel.x', 'range');
        bind('mode-label-y', 'layout', 'modeLabel.y', 'range');
        bind('mode-label-size', 'layout', 'modeLabel.size', 'range');

        document.querySelectorAll('.reset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.reset;
                const defaultValue = btn.dataset.default;
                const targetInput = document.getElementById(targetId);

                if (targetInput) {
                    if (targetInput.type === 'range' || targetInput.type === 'number') {
                        targetInput.value = defaultValue;
                        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                }
            });
        });

        bind('layout-scale', 'layout', 'scale', 'range');
        bind('layout-spacing', 'layout', 'spacing', 'range');
        bind('layout-offset', 'layout', 'offset', 'range');
        bind('layout-vertical-pos', 'layout', 'verticalPos', 'range');

        bind('trails-enabled', 'trails', 'enabled', 'checkbox');
        bind('trail-length', 'trails', 'length', 'range');
        bind('trail-color', 'trails', 'color', 'text');
        bind('trail-width', 'trails', 'width', 'range');
        bind('trail-fade', 'trails', 'fade', 'checkbox');

        bind('input-source', 'input', 'source');
        const sourceSelect = document.getElementById('input-source');
        if (sourceSelect) {
            const isOpenVRSource = (value) => value === 'openvr';
            const setNoControllerMessage = (message) => {
                const noCtrl = document.getElementById('noController');
                if (!noCtrl) return;
                noCtrl.style.display = 'block';
                const messageEl = noCtrl.querySelector('div');
                if (messageEl) messageEl.innerText = message;
            };

            sourceSelect.addEventListener('change', (e) => {
                if (window.electronAPI) {
                    if (isOpenVRSource(e.target.value)) {
                        window.electronAPI.startOpenVR();
                        setNoControllerMessage('Connecting to SteamVR...');
                    } else {
                        window.electronAPI.stopOpenVR();
                        // Re-evaluate gamepad status
                        const hasGamepad = window.Input && window.Input.hasActiveGamepadSource();
                        document.getElementById('noController').style.display = hasGamepad ? 'none' : 'block';
                        const message = e.target.value === 'vrgamepad'
                            ? window.UI.translations[window.UI.currentLang].no_vr_controller
                            : window.UI.translations[window.UI.currentLang].no_controller;
                        document.getElementById('noController').querySelector('div').innerText = message;
                    }
                }
            });
            // Initial call
            if (isOpenVRSource(window.Settings.get().input.source) && window.electronAPI) {
                window.electronAPI.startOpenVR();
            }
        }

        bind('invert-ly', 'input', 'invertLy', 'checkbox');
        bind('invert-ry', 'input', 'invertRy', 'checkbox');
        bind('input-smoothing', 'input', 'smoothing', 'range');

        bind('map-lx', 'input', 'mapping.lx', 'number');
        bind('map-ly', 'input', 'mapping.ly', 'number');
        bind('map-rx', 'input', 'mapping.rx', 'number');
        bind('map-ry', 'input', 'mapping.ry', 'number');

        const presetButtons = document.querySelectorAll('.preset-btn');
        presetButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.preset;
                window.Settings.get().preset = preset;
                window.Settings.updateMappingFromPreset(preset);
                presetButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const newSettings = window.Settings.get();
                document.getElementById('map-lx').value = newSettings.input.mapping.lx;
                document.getElementById('map-ly').value = newSettings.input.mapping.ly;
                document.getElementById('map-rx').value = newSettings.input.mapping.rx;
                document.getElementById('map-ry').value = newSettings.input.mapping.ry;
                document.getElementById('invert-ly').checked = newSettings.input.invertLy;
                document.getElementById('invert-ry').checked = newSettings.input.invertRy;
                window.Settings.save();
            });
        });
        const calibrationBtn = document.getElementById('calibration-btn');
        const calibrationDisplay = document.getElementById('calibration-display');
        if (calibrationBtn && calibrationDisplay) {
            calibrationBtn.addEventListener('click', () => {
                const isActive = calibrationBtn.classList.toggle('active');
                const t = this.translations[this.currentLang];

                if (isActive) {
                    calibrationBtn.textContent = t.btn_stop;
                    calibrationDisplay.classList.remove('hidden');
                    document.body.classList.add('calibration-mode');
                    if (window.Input) window.Input.startCalibration();
                } else {
                    calibrationBtn.textContent = t.btn_start;
                    calibrationDisplay.classList.add('hidden');
                    document.body.classList.remove('calibration-mode');
                    if (window.Input) window.Input.stopCalibration();
                }
            });
        }
    },

    lastDebugUpdate: '',
    lastControllerInfo: '',
    prevLx: null, prevLy: null, prevRx: null, prevRy: null,

    updateDebug: function (inputData) {
        if (!inputData) return;
        const axisDiv = document.getElementById('axisValues');
        
        // 入力値に変更があった場合のみ文字列生成処理を行う
        if (axisDiv && (
            this.prevLx !== inputData.lx || this.prevLy !== inputData.ly ||
            this.prevRx !== inputData.rx || this.prevRy !== inputData.ry
        )) {
            this.prevLx = inputData.lx;
            this.prevLy = inputData.ly;
            this.prevRx = inputData.rx;
            this.prevRy = inputData.ry;
            
            const newText = `LX: ${inputData.lx.toFixed(2)} LY: ${inputData.ly.toFixed(2)} RX: ${inputData.rx.toFixed(2)} RY: ${inputData.ry.toFixed(2)}`;
            if (this.lastDebugUpdate !== newText) {
                axisDiv.textContent = newText;
                this.lastDebugUpdate = newText;
            }
        }

        const infoDiv = document.getElementById('controllerInfo');
        if (infoDiv && inputData.raw) {
            const newInfo = inputData.raw.id;
            if (this.lastControllerInfo !== newInfo) {
                infoDiv.textContent = newInfo;
                this.lastControllerInfo = newInfo;
            }
        }
    },

    lastVrRawText: '',

    updateVrRawData: function (data) {
        const rawEl = document.getElementById('vrRawData');
        if (!rawEl) return;

        const text = JSON.stringify(data, null, 2);
        if (text === this.lastVrRawText) return;

        rawEl.textContent = text;
        this.lastVrRawText = text;
    }
};

window.updateSettingsUI = function () { };
window.UI = UI;
