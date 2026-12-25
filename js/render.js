// Stick rendering + trails.
//
// Coordinate model (single source of truth):
//   - Stick containers are positioned by settings.js as
//     left/top = percentages of #container, with
//     transform: translate(-50%,-50%) scale(layout.scale).
//     The container center therefore lands exactly on that percentage
//     point, so centers are computed analytically from layout settings
//     instead of getBoundingClientRect(). Measuring the DOM was the
//     trail-offset bug: .stick had a 0.2s transform transition, so the
//     rect read in applySettings() was the pre-/mid-transition position
//     and the trail stayed shifted after the stick settled.
//   - The stick point is centered in its container (top/left 50% +
//     negative margin) and moved by translate(offset) in local px.
//     The parent scale multiplies that offset on screen, so:
//       canvasPos = center + input * maxOffset * scale
//     in CSS pixels, matching the canvas transform (DPR-scaled).
//
// Trail drawing:
//   The trail is one continuous ribbon (triangle strip), NOT a stack of
//   short strokes. The previous renderer stroked every sub-segment
//   separately with a butt cap and extended each stroke end by half the
//   line width to fill wedge gaps. Those translucent rectangles overlapped
//   heavily -- especially at slow stick speeds, where sub-segments are
//   shorter than the extension -- and source-over compositing stacked
//   their alpha, which is exactly the grainy/beaded look. It also made
//   the trail read as a chain of little rectangles ("squares").
//   Now the history is resampled along a Catmull-Rom spline and built
//   into a ribbon whose vertices carry alpha/width; a WebGL layer
//   interpolates alpha across triangles, so there are no segment seams,
//   no double-drawn joints, and the fade is continuous. A cross-section
//   profile (alpha 0 at the outer edge) feathers the ribbon edge.
//   If WebGL is unavailable, the same ribbon geometry is filled on a
//   2D canvas in alpha-quantized runs (still no overlapping strokes).
(function () {
    'use strict';

    var STICK_BOX = 150; // .stick width/height in CSS px (border-box)
    var SAMPLE_SPACING = 2; // CSS px between ribbon samples
    var MAX_SAMPLES = 900;
    // Cross-section profiles: [offset fraction of half-width, alpha mul].
    // The inner offset is recomputed per pass so the feather is ~1px
    // for the core and proportionally wider for the glow.
    var PROFILE_CORE = [[-1, 0], [-0.7, 1], [0.7, 1], [1, 0]];
    var PROFILE_GLOW = [[-1, 0], [-0.55, 0.45], [0, 1], [0.55, 0.45], [1, 0]];

    // Pure geometry, exported for unit tests under Node.
    function computeCenters(containerW, containerH, layout) {
        var spacing = Number.isFinite(layout.spacing) ? layout.spacing : 30;
        var offset = Number.isFinite(layout.offset) ? layout.offset : 0;
        var vPos = Number.isFinite(layout.verticalPos) ? layout.verticalPos : 50;
        return {
            left: { x: (50 + offset - spacing / 2) / 100 * containerW, y: vPos / 100 * containerH },
            right: { x: (50 + offset + spacing / 2) / 100 * containerW, y: vPos / 100 * containerH }
        };
    }

    function stickToCanvas(center, input, maxOffset, scale, out) {
        out.x = center.x + input.x * maxOffset * scale;
        out.y = center.y + input.y * maxOffset * scale;
        return out;
    }

    // Catmull-Rom point, clamped to the segment bounding box (expanded a
    // little) so sharp reversals don't bulge outside the actual path.
    // tension: tangent scale. 0.5 = classic Catmull-Rom (default),
    // lower = straighter segments, higher = rounder corners.
    function catmullRomPoint(p0, p1, p2, p3, t, out, tension) {
        var k = Number.isFinite(tension) ? tension : 0.5;
        var t2 = t * t, t3 = t2 * t;
        var v0 = (p2.x - p0.x) * k, v1 = (p3.x - p1.x) * k;
        var w0 = (p2.y - p0.y) * k, w1 = (p3.y - p1.y) * k;
        out.x = (2 * p1.x - 2 * p2.x + v0 + v1) * t3 +
            (-3 * p1.x + 3 * p2.x - 2 * v0 - v1) * t2 + v0 * t + p1.x;
        out.y = (2 * p1.y - 2 * p2.y + w0 + w1) * t3 +
            (-3 * p1.y + 3 * p2.y - 2 * w0 - w1) * t2 + w0 * t + p1.y;
        var pad = Math.max(Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y)) * 0.4 + 2;
        var padX = pad, padY = pad;
        out.x = Math.min(Math.max(out.x, Math.min(p1.x, p2.x) - padX), Math.max(p1.x, p2.x) + padX);
        out.y = Math.min(Math.max(out.y, Math.min(p1.y, p2.y) - padY), Math.max(p1.y, p2.y) + padY);
        return out;
    }

    // curve: 'linear' | 'ease' (remain^2, default) | 'exp' (remain^3).
    // Higher powers keep the head bright and drop the tail faster.
    function alphaAt(t, now, lifetimeMs, fade, curve) {
        var remain = 1 - (now - t) / lifetimeMs;
        if (remain <= 0) return 0;
        if (!fade) return Math.min(1, remain / 0.15); // avoid pop-out
        if (curve === 'linear') return remain;
        if (curve === 'exp') return remain * remain * remain;
        return remain * remain;
    }

    // Normalize trail fade options from settings (defensive: the root
    // web build's settings.js has no sanitizer).
    function trailOptions(trails) {
        var t = trails || {};
        function num(v, min, max, dflt) {
            return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : dflt;
        }
        var smoothness = num(t.smoothness, 0, 1, 0.5);
        return {
            curve: (t.fadeCurve === 'linear' || t.fadeCurve === 'exp') ? t.fadeCurve : 'ease',
            lifetimeMs: num(t.lifetime, 0, 5000, 0),
            // smoothness 0 -> 4px spacing / straight, 0.5 -> 2px / CR,
            // 1 -> 1px spacing / rounder corners.
            spacing: SAMPLE_SPACING * Math.pow(4, 0.5 - smoothness),
            tension: smoothness, // 0.5 = classic Catmull-Rom
            glow: num(t.glow, 0, 1, 0.3),
            taper: num(t.taper, 0, 1, 0.65)
        };
    }

    // Resample trail history (pts[head..]) into evenly spaced ribbon
    // samples with per-sample alpha and width factor. `out` is a reused
    // array of sample objects; returns the sample count.
    function resampleTrail(pts, head, now, lifetimeMs, fade, out, opts) {
        opts = opts || trailOptions(null);
        var len = pts.length - head;
        var n = 0;
        if (len < 2) return 0;
        var tmp = { x: 0, y: 0 };

        function push(x, y, t) {
            if (n >= MAX_SAMPLES) return;
            if (n > 0) {
                var prev = out[n - 1];
                var dx = x - prev.x, dy = y - prev.y;
                if (dx * dx + dy * dy < 0.25) return; // <0.5px from prev
            }
            var s = out[n] || (out[n] = { x: 0, y: 0, alpha: 0, wf: 1, cap: 0, capX: 0, capY: 0 });
            var remain = Math.max(0, 1 - (now - t) / lifetimeMs);
            s.x = x; s.y = y;
            s.alpha = alphaAt(t, now, lifetimeMs, fade, opts.curve);
            s.wf = (1 - opts.taper) + opts.taper * remain;
            s.cap = 0; s.capX = 0; s.capY = 0;
            n++;
        }

        for (var i = 0; i < len - 1; i++) {
            var p0 = pts[head + Math.max(0, i - 1)];
            var p1 = pts[head + i];
            var p2 = pts[head + i + 1];
            var p3 = pts[head + Math.min(len - 1, i + 2)];
            var dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            var steps = Math.max(1, Math.min(64, Math.ceil(dist / opts.spacing)));
            for (var sIdx = 0; sIdx < steps; sIdx++) {
                var t = sIdx / steps;
                catmullRomPoint(p0, p1, p2, p3, t, tmp, opts.tension);
                push(tmp.x, tmp.y, p1.t + (p2.t - p1.t) * t);
            }
        }
        var last = pts[pts.length - 1];
        // Always include the head point, even if it is close to the
        // previous sample, so the ribbon tip tracks the stick exactly.
        if (n === 0 || out[n - 1].x !== last.x || out[n - 1].y !== last.y) {
            if (n > 0) {
                var prevS = out[n - 1];
                var ddx = last.x - prevS.x, ddy = last.y - prevS.y;
                if (ddx * ddx + ddy * ddy < 0.25) n--; // replace, don't stack
            }
            var remainL = Math.max(0, 1 - (now - last.t) / lifetimeMs);
            var sL = out[n] || (out[n] = { x: 0, y: 0, alpha: 0, wf: 1, cap: 0, capX: 0, capY: 0 });
            sL.x = last.x; sL.y = last.y;
            sL.alpha = alphaAt(last.t, now, lifetimeMs, fade, opts.curve);
            sL.wf = (1 - opts.taper) + opts.taper * remainL;
            sL.cap = 0; sL.capX = 0; sL.capY = 0;
            n++;
        }
        if (n < 2) return n;

        // Round caps: pseudo-samples past both ends, width shrinking.
        // Their offset is in half-width units (applied per pass, since
        // glow and core have different widths) along the end tangent.
        function addCap(atStart) {
            var end = atStart ? out[0] : out[n - 1];
            var near = atStart ? out[1] : out[n - 2];
            var dx = end.x - near.x, dy = end.y - near.y;
            var d = Math.hypot(dx, dy);
            if (d < 0.001) return;
            dx /= d; dy /= d;
            var caps = [[0.72, 0.7], [1.0, 0.08]]; // [offset, width mul]
            for (var c = 0; c < caps.length; c++) {
                if (n >= MAX_SAMPLES) return;
                var s = out[n] || (out[n] = { x: 0, y: 0, alpha: 0, wf: 1, cap: 0, capX: 0, capY: 0 });
                s.x = end.x; s.y = end.y;
                s.alpha = end.alpha;
                s.wf = end.wf * caps[c][1];
                s.cap = caps[c][0]; s.capX = dx; s.capY = dy;
                if (atStart) {
                    // rotate into place at the front
                    for (var k = n; k > 0; k--) out[k] = out[k - 1];
                    out[0] = s;
                }
                n++;
            }
        }
        addCap(false); // head cap appended
        addCap(true);  // tail cap prepended
        return n;
    }

    // Build the ribbon vertex grid for one pass into reused arrays.
    // grid: {x, y, a} Float32Arrays sized MAX_SAMPLES * 5.
    // Returns {samples, profile} actually used.
    function buildGrid(samples, count, lineWidth, alphaScale, profile, grid) {
        var hw = lineWidth / 2;
        var profN = profile.length;
        // Feather: core gets a ~1px soft edge regardless of width.
        var feather = profile === PROFILE_CORE
            ? Math.min(1, hw * 0.6)
            : hw * 0.45;
        var inner = hw > 0 ? Math.max(0, (hw - feather) / hw) : 0;
        var prevTx = 1, prevTy = 0;
        for (var i = 0; i < count; i++) {
            var s = samples[i];
            var a = samples[Math.max(0, i - 1)];
            var b = samples[Math.min(count - 1, i + 1)];
            var tx = b.x - a.x, ty = b.y - a.y;
            var tl = Math.hypot(tx, ty);
            if (tl < 0.001) { tx = prevTx; ty = prevTy; }
            else { tx /= tl; ty /= tl; prevTx = tx; prevTy = ty; }
            // Narrow the ribbon at sharp bends so the outside of the
            // turn doesn't bulge and fold over itself.
            var bend = 1;
            if (i > 0 && i < count - 1) {
                var p = samples[i - 1], q = samples[i + 1];
                var d1x = s.x - p.x, d1y = s.y - p.y;
                var d2x = q.x - s.x, d2y = q.y - s.y;
                var l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
                if (l1 > 0.001 && l2 > 0.001) {
                    var dot = (d1x * d2x + d1y * d2y) / (l1 * l2);
                    bend = Math.max(0.35, Math.sqrt(Math.max(0, (1 + dot) / 2)));
                }
            }
            var w = hw * s.wf * bend;
            var cx = s.x + s.capX * hw * s.wf * s.cap;
            var cy = s.y + s.capY * hw * s.wf * s.cap;
            var nx = -ty, ny = tx;
            for (var j = 0; j < profN; j++) {
                var off = profile[j][0];
                if (profile === PROFILE_CORE && Math.abs(off) === 0.7) {
                    off = off < 0 ? -inner : inner;
                }
                var idx = i * profN + j;
                grid.x[idx] = cx + nx * off * w;
                grid.y[idx] = cy + ny * off * w;
                grid.a[idx] = s.alpha * alphaScale * profile[j][1];
            }
        }
        return { samples: count, profile: profN };
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            computeCenters: computeCenters,
            stickToCanvas: stickToCanvas,
            catmullRomPoint: catmullRomPoint,
            alphaAt: alphaAt,
            trailOptions: trailOptions,
            resampleTrail: resampleTrail,
            buildGrid: buildGrid,
            PROFILE_CORE: PROFILE_CORE,
            PROFILE_GLOW: PROFILE_GLOW,
            MAX_SAMPLES: MAX_SAMPLES
        };
        return;
    }

    var VERT_SRC =
        'attribute vec2 aPos;' +
        'attribute vec4 aColor;' +
        'uniform vec2 uViewport;' +
        'varying vec4 vColor;' +
        'void main() {' +
        '  vec2 clip = (aPos / uViewport) * 2.0 - 1.0;' +
        '  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);' +
        '  vColor = aColor;' +
        '}';
    var FRAG_SRC =
        'precision mediump float;' +
        'varying vec4 vColor;' +
        'void main() { gl_FragColor = vColor; }';

    var Render = {
        canvas: null,
        ctx: null,      // 2D fallback context (null when WebGL is used)
        gl: null,
        glProg: null,
        glPosLoc: -1,
        glColorLoc: -1,
        glViewportLoc: null,
        glVertBuf: null,
        glIdxBuf: null,
        container: null,
        points: { left: null, right: null },
        containers: { left: null, right: null },
        centers: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
        viewportWidth: 0,
        viewportHeight: 0,
        dpr: 1,
        maxOffset: 65,
        forceRedraw: true,
        lastInput: { lx: null, ly: null, rx: null, ry: null },
        lastTransform: { left: '', right: '' },
        pos: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
        // Trail histories with a head index instead of shift() (O(n)).
        trails: {
            left: { pts: [], head: 0 },
            right: { pts: [], head: 0 }
        },
        pointPool: [],
        colorCache: { key: '', r: 255, g: 255, b: 255 },
        samples: [],
        grid: {
            x: new Float32Array(MAX_SAMPLES * 5),
            y: new Float32Array(MAX_SAMPLES * 5),
            a: new Float32Array(MAX_SAMPLES * 5)
        },
        vertData: new Float32Array(MAX_SAMPLES * 5 * 6),
        idxData: new Uint16Array((MAX_SAMPLES - 1) * 4 * 6),

        init: function () {
            this.canvas = document.getElementById('trail-canvas');
            this.container = document.getElementById('container');
            this.points.left = document.getElementById('leftStickPoint');
            this.points.right = document.getElementById('rightStickPoint');
            this.containers.left = document.getElementById('leftStick');
            this.containers.right = document.getElementById('rightStick');

            this._initGl();
            if (!this.gl) this.ctx = this.canvas.getContext('2d');

            this.resizeCanvas();
            this.updateLayout();
            var self = this;
            window.addEventListener('resize', function () {
                self.resizeCanvas();
                self.updateLayout();
            });
            this.watchDpr();
        },

        _initGl: function () {
            var gl = null;
            try {
                gl = this.canvas.getContext('webgl', {
                    alpha: true,
                    premultipliedAlpha: true,
                    antialias: true,
                    depth: false,
                    stencil: false,
                    preserveDrawingBuffer: false
                }) || this.canvas.getContext('experimental-webgl');
            } catch (e) { gl = null; }
            if (!gl) return;
            function shader(type, src) {
                var sh = gl.createShader(type);
                gl.shaderSource(sh, src);
                gl.compileShader(sh);
                return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
            }
            var vs = shader(gl.VERTEX_SHADER, VERT_SRC);
            var fs = shader(gl.FRAGMENT_SHADER, FRAG_SRC);
            if (!vs || !fs) return;
            var prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
            this.gl = gl;
            this.glProg = prog;
            this.glPosLoc = gl.getAttribLocation(prog, 'aPos');
            this.glColorLoc = gl.getAttribLocation(prog, 'aColor');
            this.glViewportLoc = gl.getUniformLocation(prog, 'uViewport');
            this.glVertBuf = gl.createBuffer();
            this.glIdxBuf = gl.createBuffer();
            gl.clearColor(0, 0, 0, 0);
            gl.enable(gl.BLEND);
            // Premultiplied colors: rgb already scaled by alpha.
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            var self = this;
            this.canvas.addEventListener('webglcontextlost', function (ev) {
                ev.preventDefault();
            });
            this.canvas.addEventListener('webglcontextrestored', function () {
                self._initGl();
                self.resizeCanvas();
            });
        },

        // Moving the window to a monitor with different scaling (F5-F8)
        // may not fire resize if the CSS size is unchanged.
        watchDpr: function () {
            var self = this;
            var mq = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
            var onChange = function () {
                self.resizeCanvas();
                self.updateLayout();
                self.watchDpr();
            };
            if (mq.addEventListener) mq.addEventListener('change', onChange, { once: true });
            else if (mq.addListener) mq.addListener(onChange);
        },

        resizeCanvas: function () {
            this.dpr = window.devicePixelRatio || 1;
            this.viewportWidth = window.innerWidth;
            this.viewportHeight = window.innerHeight;
            this.canvas.style.width = this.viewportWidth + 'px';
            this.canvas.style.height = this.viewportHeight + 'px';
            this.canvas.width = Math.round(this.viewportWidth * this.dpr);
            this.canvas.height = Math.round(this.viewportHeight * this.dpr);
            if (this.gl) {
                this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            } else if (this.ctx) {
                this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            }
            this.clearTrails();
            this.forceRedraw = true;
        },

        // Recompute geometry from settings. Called on resize and from
        // applySettings(); cheap and exact, no DOM measurement of the
        // (possibly transitioning) stick elements.
        updateLayout: function () {
            if (!this.container) return;
            var settings = window.Settings.get();
            var w = this.container.clientWidth || this.viewportWidth;
            var h = this.container.clientHeight || this.viewportHeight;
            var next = computeCenters(w, h, settings.layout);
            var moved = Math.abs(next.left.x - this.centers.left.x) > 0.5 ||
                Math.abs(next.left.y - this.centers.left.y) > 0.5 ||
                Math.abs(next.right.x - this.centers.right.x) > 0.5 ||
                Math.abs(next.right.y - this.centers.right.y) > 0.5;
            this.centers = next;

            // maxOffset: point edge touches the frame's inner edge.
            // clientWidth excludes the border, matching the padding box
            // that top/left 50% resolves against.
            var box = this.containers.left ? this.containers.left.clientWidth : STICK_BOX;
            var stickSize = (settings.visuals && settings.visuals.stickSize) || 16;
            this.maxOffset = Math.max(0, box / 2 - stickSize / 2);

            if (moved) this.clearTrails();
            this.forceRedraw = true;
        },

        clearTrails: function () {
            this._recycle(this.trails.left);
            this._recycle(this.trails.right);
        },

        _recycle: function (trail) {
            for (var i = trail.head; i < trail.pts.length; i++) this.pointPool.push(trail.pts[i]);
            trail.pts.length = 0;
            trail.head = 0;
        },

        _trailLength: function (trail) { return trail.pts.length - trail.head; },

        update: function (inputData) {
            if (!inputData) return;
            var settings = window.Settings.get();
            var li = this.lastInput;
            var inputChanged = li.lx !== inputData.lx || li.ly !== inputData.ly ||
                li.rx !== inputData.rx || li.ry !== inputData.ry;
            var trailsActive = settings.trails.enabled &&
                (this._trailLength(this.trails.left) > 0 || this._trailLength(this.trails.right) > 0);

            // Idle frame: sticks still, no trail left to fade, no layout
            // change -> nothing to repaint on a fullscreen overlay.
            if (!inputChanged && !trailsActive && !this.forceRedraw) return;
            li.lx = inputData.lx; li.ly = inputData.ly;
            li.rx = inputData.rx; li.ry = inputData.ry;

            var scale = settings.layout.scale || 1.0;
            this._updateStick('left', inputData.lx, inputData.ly, scale);
            this._updateStick('right', inputData.rx, inputData.ry, scale);

            if (settings.trails.enabled) {
                this._updateTrails(settings, scale);
            } else {
                this._clearAll(settings, scale);
                if (this._trailLength(this.trails.left) || this._trailLength(this.trails.right)) {
                    this.clearTrails();
                }
            }
            this.forceRedraw = false;
        },

        _updateStick: function (side, x, y, scale) {
            var xOff = x * this.maxOffset;
            var yOff = y * this.maxOffset;
            var transform = 'translate(' + xOff.toFixed(2) + 'px,' + yOff.toFixed(2) + 'px)';
            if (this.lastTransform[side] !== transform) {
                this.lastTransform[side] = transform;
                this.points[side].style.transform = transform;
            }
            stickToCanvas(this.centers[side], { x: x, y: y }, this.maxOffset, scale, this.pos[side]);
        },

        // Dirty region around one stick box (trails are confined to it).
        _dirtyRect: function (side, settings, scale) {
            var lineWidth = Math.max(1, Number(settings.trails.width) || 4);
            var radius = (STICK_BOX / 2) * scale + lineWidth * 1.2 * scale + 4;
            var c = this.centers[side];
            return { x: c.x - radius, y: c.y - radius, w: radius * 2, h: radius * 2 };
        },

        _clearRect: function (rect) {
            if (this.gl) {
                var gl = this.gl;
                gl.enable(gl.SCISSOR_TEST);
                gl.scissor(
                    Math.floor(rect.x * this.dpr),
                    Math.floor(this.canvas.height - (rect.y + rect.h) * this.dpr),
                    Math.ceil(rect.w * this.dpr),
                    Math.ceil(rect.h * this.dpr)
                );
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.disable(gl.SCISSOR_TEST);
            } else if (this.ctx) {
                this.ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
            }
        },

        _clearAll: function (settings, scale) {
            if (this.forceRedraw) {
                if (this.gl) this.gl.clear(this.gl.COLOR_BUFFER_BIT);
                else if (this.ctx) this.ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
                return;
            }
            this._clearRect(this._dirtyRect('left', settings, scale));
            this._clearRect(this._dirtyRect('right', settings, scale));
        },

        _addToTrail: function (trail, pos, now, maxLength, lifetimeMs) {
            var pts = trail.pts;
            var last = pts[pts.length - 1];
            if (!last || Math.abs(last.x - pos.x) >= 0.01 || Math.abs(last.y - pos.y) >= 0.01) {
                var p = this.pointPool.pop() || { x: 0, y: 0, t: 0 };
                p.x = pos.x; p.y = pos.y; p.t = now;
                pts.push(p);
            }
            // Expire by age so the trail fades out after the stick stops,
            // and cap by count. Advance the head index; compact rarely.
            while (trail.head < pts.length &&
                   (now - pts[trail.head].t > lifetimeMs ||
                    pts.length - trail.head > maxLength)) {
                this.pointPool.push(pts[trail.head]);
                trail.head++;
            }
            if (trail.head > 64) {
                pts.splice(0, trail.head);
                trail.head = 0;
            }
        },

        _updateTrails: function (settings, scale) {
            var maxLength = Math.max(1, Math.floor(Number(settings.trails.length) || 20));
            var now = performance.now();
            var opts = trailOptions(settings.trails);
            // Explicit lifetime wins; otherwise length = frames kept at
            // 60fps, converted to a lifetime.
            var lifetimeMs = opts.lifetimeMs > 0
                ? Math.max(60, opts.lifetimeMs)
                : Math.max(120, maxLength * (1000 / 60));
            // Point-count cap must not cut a long explicit lifetime short
            // (points arrive at most once per frame; 240fps headroom).
            if (opts.lifetimeMs > 0) {
                maxLength = Math.max(maxLength, Math.ceil(lifetimeMs / 1000 * 240));
            }

            this._addToTrail(this.trails.left, this.pos.left, now, maxLength, lifetimeMs);
            this._addToTrail(this.trails.right, this.pos.right, now, maxLength, lifetimeMs);

            var color = settings.trails.color;
            if (this.colorCache.key !== color) {
                var valid = /^#[0-9a-f]{6}$/i.test(color) ? color : '#FFFFFF';
                this.colorCache = {
                    key: color,
                    r: parseInt(valid.substring(1, 3), 16),
                    g: parseInt(valid.substring(3, 5), 16),
                    b: parseInt(valid.substring(5, 7), 16)
                };
            }

            // Line width follows layout scale so the trail matches the
            // scaled stick point instead of staying a fixed width.
            var lineWidth = Math.max(1, Number(settings.trails.width) || 4) * scale;
            var fade = !!settings.trails.fade;

            if (this.forceRedraw) this._clearAll(settings, scale);
            this._drawSide('left', settings, scale, lineWidth, now, lifetimeMs, fade, opts);
            this._drawSide('right', settings, scale, lineWidth, now, lifetimeMs, fade, opts);
        },

        _drawSide: function (side, settings, scale, lineWidth, now, lifetimeMs, fade, opts) {
            if (!this.forceRedraw) this._clearRect(this._dirtyRect(side, settings, scale));
            var trail = this.trails[side];
            var count = resampleTrail(trail.pts, trail.head, now, lifetimeMs, fade, this.samples, opts);
            if (count < 2) return;
            // Wide faint glow pass, then the core pass. Both are single
            // ribbons; alpha interpolates inside the triangles.
            // Alpha/width compensated: the old stacked strokes inflated
            // both (glow alpha 0.10 stacked to ~0.5), so a single ribbon
            // pass needs more to keep the same visual weight.
            if (opts.glow > 0) this._drawRibbon(count, lineWidth * 3.0, opts.glow, PROFILE_GLOW);
            this._drawRibbon(count, lineWidth * 1.35, 1, PROFILE_CORE);
        },

        _drawRibbon: function (count, lineWidth, alphaScale, profile) {
            var built = buildGrid(this.samples, count, lineWidth, alphaScale, profile, this.grid);
            if (this.gl) this._drawRibbonGl(built);
            else if (this.ctx) this._drawRibbon2d(built);
        },

        _drawRibbonGl: function (built) {
            var gl = this.gl;
            var samples = built.samples, profN = built.profile;
            var cc = this.colorCache;
            var r = cc.r / 255, g = cc.g / 255, b = cc.b / 255;
            var verts = samples * profN;
            var vd = this.vertData;
            for (var i = 0; i < verts; i++) {
                var a = this.grid.a[i];
                var o = i * 6;
                vd[o] = this.grid.x[i];
                vd[o + 1] = this.grid.y[i];
                vd[o + 2] = r * a;
                vd[o + 3] = g * a;
                vd[o + 4] = b * a;
                vd[o + 5] = a;
            }
            var idx = this.idxData;
            var ii = 0;
            for (var s = 0; s < samples - 1; s++) {
                for (var j = 0; j < profN - 1; j++) {
                    var v0 = s * profN + j;
                    var v1 = v0 + profN;
                    idx[ii++] = v0; idx[ii++] = v1; idx[ii++] = v0 + 1;
                    idx[ii++] = v0 + 1; idx[ii++] = v1; idx[ii++] = v1 + 1;
                }
            }
            gl.useProgram(this.glProg);
            gl.uniform2f(this.glViewportLoc, this.viewportWidth, this.viewportHeight);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.glVertBuf);
            gl.bufferData(gl.ARRAY_BUFFER, vd.subarray(0, verts * 6), gl.DYNAMIC_DRAW);
            gl.enableVertexAttribArray(this.glPosLoc);
            gl.enableVertexAttribArray(this.glColorLoc);
            gl.vertexAttribPointer(this.glPosLoc, 2, gl.FLOAT, false, 24, 0);
            gl.vertexAttribPointer(this.glColorLoc, 4, gl.FLOAT, false, 24, 8);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.glIdxBuf);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.subarray(0, ii), gl.DYNAMIC_DRAW);
            gl.drawElements(gl.TRIANGLES, ii, gl.UNSIGNED_SHORT, 0);
        },

        // 2D fallback: fill the ribbon outline in contiguous runs of
        // quantized alpha. One path per run, no overlapping strokes.
        _drawRibbon2d: function (built) {
            var ctx = this.ctx;
            var samples = built.samples, profN = built.profile;
            var cc = this.colorCache;
            var LEVELS = 48;
            var runStart = 0;
            var self = this;
            function levelAt(i) {
                // Center profile alpha represents the run.
                var mid = Math.floor(profN / 2);
                return Math.round(self.grid.a[i * profN + mid] * LEVELS);
            }
            function fillRun(from, to) { // samples [from, to]
                if (to - from < 1) return;
                var alpha = levelAt(Math.floor((from + to) / 2)) / LEVELS;
                if (alpha <= 0.003) return;
                ctx.beginPath();
                // Left edge forward, right edge back. Only the outer
                // profile columns are used; the feather is approximated
                // by the quantized alpha steps.
                for (var i = from; i <= to; i++) {
                    var idxL = i * profN;
                    if (i === from) ctx.moveTo(self.grid.x[idxL], self.grid.y[idxL]);
                    else ctx.lineTo(self.grid.x[idxL], self.grid.y[idxL]);
                }
                for (var k = to; k >= from; k--) {
                    var idxR = k * profN + (profN - 1);
                    ctx.lineTo(self.grid.x[idxR], self.grid.y[idxR]);
                }
                ctx.closePath();
                ctx.fillStyle = 'rgba(' + cc.r + ',' + cc.g + ',' + cc.b + ',' + alpha.toFixed(3) + ')';
                ctx.fill();
            }
            for (var i = 1; i < samples; i++) {
                if (levelAt(i) !== levelAt(runStart)) {
                    fillRun(runStart, i);
                    runStart = i;
                }
            }
            fillRun(runStart, samples - 1);
        }
    };

    window.Render = Render;
})();
