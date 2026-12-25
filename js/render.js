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
//     in CSS pixels, matching the canvas 2d transform (DPR-scaled).
(function () {
    'use strict';

    var STICK_BOX = 150; // .stick width/height in CSS px (border-box)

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
    function catmullRomPoint(p0, p1, p2, p3, t, out) {
        var t2 = t * t, t3 = t2 * t;
        var v0 = (p2.x - p0.x) * 0.5, v1 = (p3.x - p1.x) * 0.5;
        var w0 = (p2.y - p0.y) * 0.5, w1 = (p3.y - p1.y) * 0.5;
        out.x = (2 * p1.x - 2 * p2.x + v0 + v1) * t3 +
            (-3 * p1.x + 3 * p2.x - 2 * v0 - v1) * t2 + v0 * t + p1.x;
        out.y = (2 * p1.y - 2 * p2.y + w0 + w1) * t3 +
            (-3 * p1.y + 3 * p2.y - 2 * w0 - w1) * t2 + w0 * t + p1.y;
        var padX = Math.abs(p2.x - p1.x) * 0.15 + 1;
        var padY = Math.abs(p2.y - p1.y) * 0.15 + 1;
        out.x = Math.min(Math.max(out.x, Math.min(p1.x, p2.x) - padX), Math.max(p1.x, p2.x) + padX);
        out.y = Math.min(Math.max(out.y, Math.min(p1.y, p2.y) - padY), Math.max(p1.y, p2.y) + padY);
        return out;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { computeCenters: computeCenters, stickToCanvas: stickToCanvas, catmullRomPoint: catmullRomPoint };
        return;
    }

    var Render = {
        canvas: null,
        ctx: null,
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
        _ptA: { x: 0, y: 0 },
        _ptB: { x: 0, y: 0 },

        init: function () {
            this.canvas = document.getElementById('trail-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.container = document.getElementById('container');
            this.points.left = document.getElementById('leftStickPoint');
            this.points.right = document.getElementById('rightStickPoint');
            this.containers.left = document.getElementById('leftStick');
            this.containers.right = document.getElementById('rightStick');

            this.resizeCanvas();
            this.updateLayout();
            var self = this;
            window.addEventListener('resize', function () {
                self.resizeCanvas();
                self.updateLayout();
            });
            this.watchDpr();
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
            this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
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

            this._clearDirty(settings, scale);
            this.forceRedraw = false;

            if (settings.trails.enabled) {
                this._updateTrails(settings, scale);
            } else if (this._trailLength(this.trails.left) || this._trailLength(this.trails.right)) {
                this.clearTrails();
            }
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

        // Trails are confined to the stick boxes; clear only those
        // regions instead of the whole fullscreen canvas. A layout
        // change forces one full clear (old pixels may sit elsewhere).
        _clearDirty: function (settings, scale) {
            var ctx = this.ctx;
            if (this.forceRedraw) {
                ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
                return;
            }
            var lineWidth = Math.max(1, Number(settings.trails.width) || 4);
            var radius = (STICK_BOX / 2) * scale + lineWidth * 1.2 * scale + 2;
            var c = this.centers.left;
            ctx.clearRect(c.x - radius, c.y - radius, radius * 2, radius * 2);
            c = this.centers.right;
            ctx.clearRect(c.x - radius, c.y - radius, radius * 2, radius * 2);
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
            // length = frames kept at 60fps, converted to a lifetime.
            var lifetimeMs = Math.max(120, maxLength * (1000 / 60));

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

            // Wide faint pass as glow (shadowBlur per segment was the
            // frame-drop cause), then the core pass.
            this._drawTrail(this.trails.left, lineWidth * 2.4, 0.10, now, lifetimeMs, fade);
            this._drawTrail(this.trails.right, lineWidth * 2.4, 0.10, now, lifetimeMs, fade);
            this._drawTrail(this.trails.left, lineWidth, 1, now, lifetimeMs, fade);
            this._drawTrail(this.trails.right, lineWidth, 1, now, lifetimeMs, fade);
        },

        _alphaAt: function (t, now, lifetimeMs, fade) {
            var remain = 1 - (now - t) / lifetimeMs;
            if (remain <= 0) return 0;
            // Fade off: still drop the last 15% to avoid pop-out.
            return fade ? remain * remain : Math.min(1, remain / 0.15);
        },

        _drawTrail: function (trail, lineWidth, alphaScale, now, lifetimeMs, fade) {
            var pts = trail.pts, head = trail.head;
            var len = pts.length - head;
            if (len < 2) return;
            var ctx = this.ctx;
            var cc = this.colorCache;
            ctx.save();
            // butt cap: round caps double-draw at joints and look grainy.
            // Sub-segment ends are extended slightly to fill wedge gaps.
            ctx.lineCap = 'butt';
            ctx.lineJoin = 'round';

            for (var i = 0; i < len - 1; i++) {
                var p0 = pts[head + Math.max(0, i - 1)];
                var p1 = pts[head + i];
                var p2 = pts[head + i + 1];
                var p3 = pts[head + Math.min(len - 1, i + 2)];

                var dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                // Subdivide so alpha interpolates within the segment;
                // per-segment alpha caused visible banding.
                var steps = Math.max(2, Math.min(10, Math.ceil(dist / 3)));

                for (var s = 0; s < steps; s++) {
                    var tMid = p1.t + (p2.t - p1.t) * ((s + 0.5) / steps);
                    var alpha = this._alphaAt(tMid, now, lifetimeMs, fade) * alphaScale;
                    if (alpha <= 0.003) continue;

                    catmullRomPoint(p0, p1, p2, p3, s / steps, this._ptA);
                    catmullRomPoint(p0, p1, p2, p3, (s + 1) / steps, this._ptB);

                    var remain = Math.max(0, 1 - (now - tMid) / lifetimeMs);
                    var w = lineWidth * (0.35 + 0.65 * remain);
                    var dx = this._ptB.x - this._ptA.x;
                    var dy = this._ptB.y - this._ptA.y;
                    var segLen = Math.hypot(dx, dy) || 1;
                    var ext = w * 0.5;

                    ctx.beginPath();
                    ctx.moveTo(this._ptA.x, this._ptA.y);
                    ctx.lineTo(this._ptB.x + (dx / segLen) * ext, this._ptB.y + (dy / segLen) * ext);
                    ctx.lineWidth = w;
                    ctx.strokeStyle = 'rgba(' + cc.r + ',' + cc.g + ',' + cc.b + ',' + alpha.toFixed(3) + ')';
                    ctx.stroke();
                }
            }

            // Round head cap over the butt end.
            var headPt = pts[pts.length - 1];
            var headAlpha = this._alphaAt(headPt.t, now, lifetimeMs, fade) * alphaScale;
            if (headAlpha > 0.003) {
                ctx.beginPath();
                ctx.arc(headPt.x, headPt.y, lineWidth / 2, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(' + cc.r + ',' + cc.g + ',' + cc.b + ',' + headAlpha.toFixed(3) + ')';
                ctx.fill();
            }
            ctx.restore();
        }
    };

    window.Render = Render;
})();
