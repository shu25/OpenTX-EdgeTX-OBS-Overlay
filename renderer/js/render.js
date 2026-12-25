const Render = {
    leftStickPoint: null,
    rightStickPoint: null,
    canvas: null,
    ctx: null,
    viewportWidth: 0,
    viewportHeight: 0,
    trailHistory: { left: [], right: [] },

    stickCenters: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
    
    // オブジェクトプール・キャッシュ用
    posCache: {
        left: { x: 0, y: 0 },
        right: { x: 0, y: 0 },
        point: { x: 0, y: 0 }
    },

    init: function () {
        this.leftStickPoint = document.getElementById('leftStickPoint');
        this.rightStickPoint = document.getElementById('rightStickPoint');
        this.canvas = document.getElementById('trail-canvas');
        this.ctx = this.canvas.getContext('2d');

        this.resizeCanvas();
        this.updateLayout();
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.updateLayout();
        });
    },

    resizeCanvas: function () {
        const dpr = window.devicePixelRatio || 1;
        this.viewportWidth = window.innerWidth;
        this.viewportHeight = window.innerHeight;
        this.canvas.style.width = `${this.viewportWidth}px`;
        this.canvas.style.height = `${this.viewportHeight}px`;
        this.canvas.width = Math.round(this.viewportWidth * dpr);
        this.canvas.height = Math.round(this.viewportHeight * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.clearTrailHistory();
    },

    updateLayout: function () {
        const getCenter = (id) => {
            const el = document.getElementById(id);
            if (el) {
                const rect = el.getBoundingClientRect();
                return {
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2
                };
            }
            return { x: 0, y: 0 };
        };

        const nextLeft = getCenter('leftStick');
        const nextRight = getCenter('rightStick');
        const moved = Math.abs(nextLeft.x - this.stickCenters.left.x) > 0.5 ||
            Math.abs(nextLeft.y - this.stickCenters.left.y) > 0.5 ||
            Math.abs(nextRight.x - this.stickCenters.right.x) > 0.5 ||
            Math.abs(nextRight.y - this.stickCenters.right.y) > 0.5;

        this.stickCenters.left = nextLeft;
        this.stickCenters.right = nextRight;

        if (moved) {
            this.clearTrailHistory();
        }
    },

    clearTrailHistory: function () {
        this.trailHistory.left.length = 0;
        this.trailHistory.right.length = 0;
    },

    update: function (inputData) {
        if (!inputData) return;

        const settings = window.Settings.get();

        this.ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);

        this.updateStick(this.leftStickPoint, inputData.lx, inputData.ly, 'leftStick', this.stickCenters.left, settings, this.posCache.left);
        this.updateStick(this.rightStickPoint, inputData.rx, inputData.ry, 'rightStick', this.stickCenters.right, settings, this.posCache.right);

        if (settings.trails.enabled) {
            this.updateTrails(this.posCache.left, this.posCache.right, settings);
        } else {
            this.clearTrailHistory();
        }
    },

    updateStick: function (element, x, y, parentId, center, settings, outPos) {
        // Calculate maxOffset dynamically based on stick size to allow edge contact
        const parent = document.getElementById(parentId);
        const paddingRadius = parent ? (parent.clientWidth / 2) : 75; 
        
        const stickSize = (settings.visuals && settings.visuals.stickSize) || 16;
        const stickRadius = stickSize / 2;
        const maxOffset = paddingRadius - stickRadius;

        const xOffset = x * maxOffset;
        const yOffset = y * maxOffset;

        element.style.transform = `translate(${xOffset}px, ${yOffset}px)`;

        const scale = settings.layout.scale || 1.0;

        outPos.x = center.x + (xOffset * scale);
        outPos.y = center.y + (yOffset * scale);
        return outPos;
    },

    catmullRomPoint: function (p0, p1, p2, p3, t, outPoint) {
        const t2 = t * t;
        const t3 = t2 * t;

        const v0 = (p2.x - p0.x) * 0.5;
        const v1 = (p3.x - p1.x) * 0.5;
        outPoint.x = (2 * p1.x - 2 * p2.x + v0 + v1) * t3 +
            (-3 * p1.x + 3 * p2.x - 2 * v0 - v1) * t2 +
            v0 * t + p1.x;

        const w0 = (p2.y - p0.y) * 0.5;
        const w1 = (p3.y - p1.y) * 0.5;
        outPoint.y = (2 * p1.y - 2 * p2.y + w0 + w1) * t3 +
            (-3 * p1.y + 3 * p2.y - 2 * w0 - w1) * t2 +
            w0 * t + p1.y;

        return outPoint;
    },

    updateTrails: function (leftPos, rightPos, settings) {
        const maxLength = Math.max(1, Math.floor(Number(settings.trails.length) || 20));
        const now = performance.now();
        // length は 60fps 換算の保持フレーム数として寿命(ms)に変換する。
        // 個数だけで管理すると、スティック静止時に新しい点が増えず
        // 古い軌跡が残り続ける。時刻で失効させれば止めた後も消える。
        const lifetimeMs = Math.max(120, maxLength * (1000 / 60));

        const addToHistory = (history, pos) => {
            const last = history[history.length - 1];
            if (!last || Math.abs(last.x - pos.x) >= 0.01 || Math.abs(last.y - pos.y) >= 0.01) {
                history.push({ x: pos.x, y: pos.y, t: now });
            }
            while (history.length > maxLength) {
                history.shift();
            }
            while (history.length && now - history[0].t > lifetimeMs) {
                history.shift();
            }
        };

        addToHistory(this.trailHistory.left, leftPos);
        addToHistory(this.trailHistory.right, rightPos);

        const color = /^#[0-9a-f]{6}$/i.test(settings.trails.color) ? settings.trails.color : '#FFFFFF';
        const hex = color.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);

        // 年齢からアルファを決める。remain: 1=最新, 0=失効
        const alphaAt = (t) => {
            const remain = 1 - (now - t) / lifetimeMs;
            if (remain <= 0) return 0;
            if (!settings.trails.fade) {
                // フェード無効でも末尾だけ短く落としてポップ消去を避ける
                return Math.min(1, remain / 0.15);
            }
            return remain * remain;
        };

        const drawTrail = (history, widthScale, alphaScale) => {
            const histLen = history.length;
            if (histLen < 2) return;

            const lineWidth = Math.max(1, Number(settings.trails.width) || 4);
            const ctx = this.ctx;
            ctx.save();
            // round cap は継ぎ目で二重描画になり粒状の濃淡が出るため butt cap。
            // 楔形の隙間は各サブセグメント終端を少し伸ばして埋める。
            ctx.lineCap = 'butt';
            ctx.lineJoin = 'round';

            const ptA = { x: 0, y: 0 };
            const ptB = { x: 0, y: 0 };

            for (let i = 0; i < histLen - 1; i++) {
                const p0 = history[Math.max(0, i - 1)];
                const p1 = history[i];
                const p2 = history[i + 1];
                const p3 = history[Math.min(histLen - 1, i + 2)];

                const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                // 距離に応じて分割。アルファをサブセグメント単位で補間するので
                // セグメント境界の段差（バンディング）が出ない。
                const steps = Math.max(2, Math.min(10, Math.ceil(dist / 3)));

                for (let s = 0; s < steps; s++) {
                    const t0 = s / steps;
                    const t1 = (s + 1) / steps;
                    const tMid = p1.t + (p2.t - p1.t) * ((s + 0.5) / steps);
                    const alpha = alphaAt(tMid) * alphaScale;
                    if (alpha <= 0.003) continue;

                    this.catmullRomPoint(p0, p1, p2, p3, t0, ptA);
                    this.catmullRomPoint(p0, p1, p2, p3, t1, ptB);

                    const remain = Math.max(0, 1 - (now - tMid) / lifetimeMs);
                    const w = lineWidth * widthScale * (0.35 + 0.65 * remain);
                    const dx = ptB.x - ptA.x;
                    const dy = ptB.y - ptA.y;
                    const len = Math.hypot(dx, dy) || 1;
                    const ext = w * 0.5;

                    ctx.beginPath();
                    ctx.moveTo(ptA.x, ptA.y);
                    ctx.lineTo(ptB.x + (dx / len) * ext, ptB.y + (dy / len) * ext);
                    ctx.lineWidth = w;
                    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
                    ctx.stroke();
                }
            }

            // 先端の丸み（butt cap の平らな頭を隠す）
            const head = history[histLen - 1];
            const headAlpha = alphaAt(head.t) * alphaScale;
            if (headAlpha > 0.003) {
                ctx.beginPath();
                ctx.arc(head.x, head.y, (lineWidth * widthScale) / 2, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${headAlpha.toFixed(3)})`;
                ctx.fill();
            }

            ctx.restore();
        };

        // shadowBlur はセグメント毎に掛けると重くフレーム落ちの原因になるため、
        // 太く薄い線を下に敷く方式でグロー代わりにする
        drawTrail(this.trailHistory.left, 2.4, 0.10);
        drawTrail(this.trailHistory.right, 2.4, 0.10);
        drawTrail(this.trailHistory.left, 1, 1);
        drawTrail(this.trailHistory.right, 1, 1);
    }

};

window.Render = Render;
