const Render = {
    leftStickPoint: null,
    rightStickPoint: null,
    canvas: null,
    ctx: null,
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
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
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

        this.stickCenters.left = getCenter('leftStick');
        this.stickCenters.right = getCenter('rightStick');
    },

    update: function (inputData) {
        if (!inputData) return;

        const settings = window.Settings.get();

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.updateStick(this.leftStickPoint, inputData.lx, inputData.ly, 'leftStick', this.stickCenters.left, settings, this.posCache.left);
        this.updateStick(this.rightStickPoint, inputData.rx, inputData.ry, 'rightStick', this.stickCenters.right, settings, this.posCache.right);

        if (settings.trails.enabled) {
            this.updateTrails(this.posCache.left, this.posCache.right, settings);
        } else {
            this.trailHistory.left = [];
            this.trailHistory.right = [];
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
        const maxLength = parseInt(settings.trails.length) || 20;

        const addToHistory = (history, pos) => {
            if (history.length >= maxLength) {
                const reusedPos = history.shift();
                reusedPos.x = pos.x;
                reusedPos.y = pos.y;
                history.push(reusedPos);
            } else {
                history.push({ x: pos.x, y: pos.y });
            }
            while (history.length > maxLength) {
                history.shift();
            }
        };

        addToHistory(this.trailHistory.left, leftPos);
        addToHistory(this.trailHistory.right, rightPos);

        const hex = settings.trails.color.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        const rgbColor = `rgb(${r}, ${g}, ${b})`;

        const steps = maxLength < 30 ? 10 : maxLength < 80 ? 7 : 5;

        const drawTrail = (history) => {
            if (history.length < 2) return;

            const lineWidth = settings.trails.width;
            this.ctx.lineCap = 'round';
            this.ctx.lineJoin = 'round';

            if (settings.trails.fade) {
                const histLen = history.length;

                for (let i = 0; i < histLen - 1; i++) {
                    const progress = i / histLen;
                    const alpha = progress * progress * progress;

                    this.ctx.globalAlpha = alpha;
                    this.ctx.lineWidth = lineWidth;
                    this.ctx.strokeStyle = rgbColor;

                    const p0 = history[Math.max(0, i - 1)];
                    const p1 = history[i];
                    const p2 = history[i + 1];
                    const p3 = history[Math.min(histLen - 1, i + 2)];

                    this.ctx.beginPath();
                    this.ctx.moveTo(p1.x, p1.y);

                    for (let s = 1; s <= steps; s++) {
                        const t = s / steps;
                        this.catmullRomPoint(p0, p1, p2, p3, t, this.posCache.point);
                        this.ctx.lineTo(this.posCache.point.x, this.posCache.point.y);
                    }

                    this.ctx.stroke();
                }

                this.ctx.globalAlpha = 1.0;
            } else {
                const histLen = history.length;

                this.ctx.beginPath();
                this.ctx.moveTo(history[0].x, history[0].y);

                for (let i = 0; i < histLen - 1; i++) {
                    const p0 = history[Math.max(0, i - 1)];
                    const p1 = history[i];
                    const p2 = history[i + 1];
                    const p3 = history[Math.min(histLen - 1, i + 2)];

                    for (let s = 1; s <= steps; s++) {
                        const t = s / steps;
                        this.catmullRomPoint(p0, p1, p2, p3, t, this.posCache.point);
                        this.ctx.lineTo(this.posCache.point.x, this.posCache.point.y);
                    }
                }

                this.ctx.lineWidth = lineWidth;
                this.ctx.strokeStyle = settings.trails.color;
                this.ctx.shadowBlur = 10;
                this.ctx.shadowColor = settings.trails.color;
                this.ctx.stroke();
                this.ctx.shadowBlur = 0;
            }
        };

        drawTrail(this.trailHistory.left);
        drawTrail(this.trailHistory.right);
    }
};

window.Render = Render;
