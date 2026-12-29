import { CONFIG } from './config.js';

/**
 * Canvas 2D renderer with DPR-aware sizing, aspect-ratio letterboxing,
 * and a virtual coordinate space (1280x720).
 */
export class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = CONFIG.CANVAS_WIDTH;
        this.height = CONFIG.CANVAS_HEIGHT;

        this._viewport = {
            scale: 1,
            offsetX: 0,
            offsetY: 0,
            cssWidth: 0,
            cssHeight: 0,
        };

        this._handleResize = this.resize.bind(this);
        window.addEventListener('resize', this._handleResize);
        this.resize();
    }

    destroy() {
        window.removeEventListener('resize', this._handleResize);
    }

    resize() {
        const rect = this.canvas.parentElement?.getBoundingClientRect() ?? {
            width: window.innerWidth,
            height: window.innerHeight,
        };

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = Math.max(1, Math.floor(rect.width));
        const cssHeight = Math.max(1, Math.floor(rect.height));

        this.canvas.width = Math.floor(cssWidth * dpr);
        this.canvas.height = Math.floor(cssHeight * dpr);
        this.canvas.style.width = `${cssWidth}px`;
        this.canvas.style.height = `${cssHeight}px`;

        const scaleX = cssWidth / this.width;
        const scaleY = cssHeight / this.height;
        const scale = Math.min(scaleX, scaleY);

        const offsetX = (cssWidth - this.width * scale) / 2;
        const offsetY = (cssHeight - this.height * scale) / 2;

        this._dpr = dpr;
        this._viewport = { scale, offsetX, offsetY, cssWidth, cssHeight };
    }

    /**
     * Converts browser client coordinates into logical canvas coordinates.
     * @param {number} clientX
     * @param {number} clientY
     */
    screenToWorld(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const localX = clientX - rect.left;
        const localY = clientY - rect.top;
        return {
            x: (localX - this._viewport.offsetX) / this._viewport.scale,
            y: (localY - this._viewport.offsetY) / this._viewport.scale,
        };
    }

    beginFrame() {
        const { ctx, _dpr, _viewport } = this;
        ctx.save();
        ctx.setTransform(_dpr, 0, 0, _dpr, 0, 0);

        // Fill outer letterbox frame
        ctx.fillStyle = '#06070a';
        ctx.fillRect(0, 0, _viewport.cssWidth, _viewport.cssHeight);

        // Translate & scale to logical coordinate space
        ctx.translate(_viewport.offsetX, _viewport.offsetY);
        ctx.scale(_viewport.scale, _viewport.scale);

        // Clip to playfield bounds
        ctx.beginPath();
        ctx.rect(0, 0, this.width, this.height);
        ctx.clip();

        // Chamber background gradient
        const bg = ctx.createRadialGradient(
            this.width * 0.5,
            this.height * 0.48,
            60,
            this.width * 0.5,
            this.height * 0.5,
            this.width * 0.65
        );
        bg.addColorStop(0, '#171c26');
        bg.addColorStop(0.55, '#0e1219');
        bg.addColorStop(1, CONFIG.COLORS.bgDeep);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, this.width, this.height);
    }

    endFrame() {
        this.ctx.restore();
    }

    /**
     * Renders the technical blueprint grid behind chamber elements.
     */
    drawBlueprintGrid() {
        const { ctx, width, height } = this;
        const minor = 32;
        const major = 128;

        ctx.save();
        ctx.lineWidth = 1;

        ctx.strokeStyle = CONFIG.COLORS.gridMinor;
        ctx.beginPath();
        for (let x = 0; x <= width; x += minor) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = 0; y <= height; y += minor) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();

        ctx.strokeStyle = CONFIG.COLORS.gridMajor;
        ctx.beginPath();
        for (let x = 0; x <= width; x += major) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = 0; y <= height; y += major) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Renders the starter Crucible Autoclave chamber schematic so Phase 01
     * provides clear visual feedback that the engine loop & renderer are live.
     * @param {Object} state
     * @param {number} timeSec
     * @param {Object | null} level
     */
    drawChamberPreview(state, timeSec, level) {
        const { ctx, width, height } = this;
        const cx = width * 0.5;
        const cy = height * 0.5;
        const radius = level?.chamber?.radius ?? 190;
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.1);

        ctx.save();

        // Outer structural containment frame
        const pad = 44;
        ctx.strokeStyle = 'rgba(123, 140, 163, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

        // Corner calibration brackets
        const corner = 24;
        ctx.strokeStyle = CONFIG.COLORS.amber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(pad, pad + corner);
        ctx.lineTo(pad, pad);
        ctx.lineTo(pad + corner, pad);
        // Top-right
        ctx.moveTo(width - pad - corner, pad);
        ctx.lineTo(width - pad, pad);
        ctx.lineTo(width - pad, pad + corner);
        // Bottom-right
        ctx.moveTo(width - pad, height - pad - corner);
        ctx.lineTo(width - pad, height - pad);
        ctx.lineTo(width - pad - corner, height - pad);
        // Bottom-left
        ctx.moveTo(pad + corner, height - pad);
        ctx.lineTo(pad, height - pad);
        ctx.lineTo(pad, height - pad - corner);
        ctx.stroke();

        // Soft thermal core glow
        const coreGlow = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius * 1.15);
        const heatRatio = Math.min(1, Math.max(0, (state.autoclave.temperature - 20) / 1000));
        const glowAlpha = 0.14 + pulse * 0.08 + heatRatio * 0.18;
        coreGlow.addColorStop(0, `rgba(245, 158, 11, ${glowAlpha.toFixed(3)})`);
        coreGlow.addColorStop(0.55, `rgba(239, 91, 37, ${(glowAlpha * 0.45).toFixed(3)})`);
        coreGlow.addColorStop(1, 'rgba(239, 91, 37, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // Outer autoclave vessel ring
        ctx.strokeStyle = CONFIG.COLORS.steel;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating calibration dashed ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(timeSec * 0.12);
        ctx.setLineDash([12, 10]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Inner vessel pressure ring
        ctx.strokeStyle = `rgba(245, 158, 11, ${(0.45 + pulse * 0.35).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 24, 0, Math.PI * 2);
        ctx.stroke();

        // Crucible inner hex core
        const hexRadius = 56 + pulse * 3;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-timeSec * 0.08);
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const px = Math.cos(angle) * hexRadius;
            const py = Math.sin(angle) * hexRadius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(245, 158, 11, 0.1)';
        ctx.fill();
        ctx.strokeStyle = CONFIG.COLORS.amber;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        // Crosshair axes
        ctx.strokeStyle = 'rgba(123, 140, 163, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - radius - 60, cy);
        ctx.lineTo(cx + radius + 60, cy);
        ctx.moveTo(cx, cy - radius - 60);
        ctx.lineTo(cx, cy + radius + 60);
        ctx.stroke();

        // Technical centerline readout inside the vessel
        ctx.fillStyle = CONFIG.COLORS.textMuted;
        ctx.font = '600 12px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const statusLabel = level ? level.name.toUpperCase() : 'CHAMBER STANDBY';
        ctx.fillText(statusLabel, cx, cy + radius + 48);

        ctx.restore();
    }

    /**
     * Draws an optional developer debug overlay toggled via ` or F3.
     */
    drawDebugOverlay({ fps, mode, pointer, entityCount, levelId }) {
        const { ctx } = this;
        const x = 60;
        const y = 60;
        const lines = [
            `FPS: ${fps}`,
            `STATE: ${mode}`,
            `LEVEL: ${levelId ?? 'none'}`,
            `ENTITIES: ${entityCount}`,
            `POINTER: ${Math.round(pointer.x)}, ${Math.round(pointer.y)}`,
        ];

        ctx.save();
        ctx.fillStyle = 'rgba(9, 11, 15, 0.8)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1;
        ctx.fillRect(x, y, 210, lines.length * 18 + 16);
        ctx.strokeRect(x, y, 210, lines.length * 18 + 16);

        ctx.fillStyle = CONFIG.COLORS.cyan;
        ctx.font = '12px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((line, idx) => {
            ctx.fillText(line, x + 10, y + 9 + idx * 18);
        });
        ctx.restore();
    }
}
