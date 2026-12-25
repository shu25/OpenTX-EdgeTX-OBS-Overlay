// Build the single-file OBS browser-source version:
//   node scripts/build-obs.js [output.html]
// Inlines renderer/ CSS+JS into one HTML file with transparent
// background, clean view (no debug/settings UI), and URL-parameter
// overrides. OBS: add a Browser source, check "Local file", pick the
// generated HTML, set width/height (e.g. 800x450). Append parameters
// to the file URL if needed, e.g. stick-overlay-obs.html?trail=1&curve=exp
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = process.argv[2] || path.join(root, 'stick-overlay-obs.html');
let html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');

for (const css of ['css/style.css', 'css/effects.css']) {
    const tag = `<link rel="stylesheet" href="${css}">`;
    if (!html.includes(tag)) throw new Error('missing ' + tag);
    const body = fs.readFileSync(path.join(root, 'renderer', css), 'utf8');
    html = html.replace(tag, `<style>\n/* ${css} */\n${body}\n</style>`);
}

// OBS bootstrap: runs after app.js init (its DOMContentLoaded listener
// registers later), applies ?param overrides without persisting them.
const bootstrap = `<script>
/* OBS browser-source bootstrap (generated; see scripts/build-obs.js) */
document.addEventListener('DOMContentLoaded', function () {
    var q = new URLSearchParams(location.search);
    var s = window.Settings.get();
    function num(name, set) {
        if (!q.has(name)) return;
        var v = parseFloat(q.get(name));
        if (Number.isFinite(v)) set(v);
    }
    function bool(name, set) {
        if (!q.has(name)) return;
        set(!/^(0|false|no|off)$/i.test(q.get(name)));
    }
    function color(name, set) {
        if (!q.has(name)) return;
        var v = q.get(name).trim();
        if (/^#?[0-9a-f]{6}$/i.test(v)) set('#' + v.replace('#', ''));
    }
    // Layout / visuals
    num('scale', function (v) { s.layout.scale = v; });
    num('spacing', function (v) { s.layout.spacing = v; });
    num('offset', function (v) { s.layout.offset = v; });
    num('vpos', function (v) { s.layout.verticalPos = v; });
    num('stickSize', function (v) { s.visuals.stickSize = v; });
    num('roundness', function (v) { s.visuals.frameRoundness = v; });
    bool('labels', function (v) { s.visuals.showLabels = v; });
    bool('frame', function (v) { s.visuals.showFrame = v; });
    bool('deviceLabel', function (v) { s.layout.deviceLabel.enabled = v; });
    bool('modeLabel', function (v) { s.layout.modeLabel.enabled = v; });
    color('stickColor', function (v) { s.visuals.stickColor = v; });
    color('frameColor', function (v) { s.visuals.frameColor = v; });
    color('crosshairColor', function (v) { s.visuals.crosshairColor = v; });
    color('glowColor', function (v) { s.visuals.glowColor = v; });
    // Background: transparent by default (OBS compositing).
    s.visuals.backgroundEnabled = false;
    if (q.has('bg') && q.get('bg') !== 'transparent') {
        color('bg', function (v) {
            s.visuals.bgColor = v;
            s.visuals.backgroundEnabled = true;
        });
    }
    // Trails
    bool('trail', function (v) { s.trails.enabled = v; });
    num('trailLength', function (v) { s.trails.length = v; });
    num('trailWidth', function (v) { s.trails.width = v; });
    color('trailColor', function (v) { s.trails.color = v; });
    bool('fade', function (v) { s.trails.fade = v; });
    if (['linear', 'ease', 'exp'].indexOf(q.get('curve')) >= 0) s.trails.fadeCurve = q.get('curve');
    num('lifetime', function (v) { s.trails.lifetime = v; });
    num('smoothness', function (v) { s.trails.smoothness = v; });
    num('glow', function (v) { s.trails.glow = v; });
    num('taper', function (v) { s.trails.taper = v; });
    // Input
    if (window.Settings.presets[q.get('preset')]) {
        s.preset = q.get('preset');
        var p = window.Settings.presets[s.preset];
        s.input.mapping = Object.assign({}, p.mapping);
        if (p.invert) { s.input.invertLy = p.invert.ly; s.input.invertRy = p.invert.ry; }
    }
    ['lx', 'ly', 'rx', 'ry'].forEach(function (k) {
        num(k, function (v) { s.input.mapping[k] = Math.round(v); });
    });
    bool('invertLy', function (v) { s.input.invertLy = v; });
    bool('invertRy', function (v) { s.input.invertRy = v; });
    num('deadzone', function (v) { s.input.deadzone = v; });
    num('smoothing', function (v) { s.input.smoothing = v; });

    window.Settings.apply();
    if (window.Render && window.Render.updateLayout) window.Render.updateLayout();
    // Clean view hides debug/settings UI; ?debug=1 keeps it for setup.
    if (!/^(1|true|yes|on)$/i.test(q.get('debug') || '')) {
        document.body.classList.add('clean-view');
    }
});
</script>`;

for (const js of ['js/settings.js', 'js/render.js', 'js/input.js', 'js/ui.js', 'js/app.js']) {
    const tag = `<script src="${js}"></script>`;
    if (!html.includes(tag)) throw new Error('missing ' + tag);
    const body = fs.readFileSync(path.join(root, 'renderer', js), 'utf8')
        .replace(/<\/script>/gi, '<\\/script>');
    html = html.replace(tag, `<script>\n/* ${js} */\n${body}\n</script>`);
}
html = html.replace('</body>', bootstrap + '\n</body>');
html = html.replace('<title>Stick Overlay V6</title>',
    '<title>Stick Overlay V6 (OBS)</title>');
fs.writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');
