import { CONFIG } from './config.js';
import { clamp } from './animation.js';

/**
 * Responsive Canvas 2D renderer with:
 * - ResizeObserver & DPR-aware backing buffer
 * - Aspect-ratio letterboxing into a virtual 1280x720 coordinate space
 * - Offscreen-cached background grid for consistent high-refresh performance
 * - Multi-layer drawing pipeline (background, chamber, particles, post, debug)
 */
export class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false });
        this.width = CONFIG.CANVAS_WIDTH;
        this.height = CONFIG.CANVAS_HEIGHT;

        this._dpr = 1;
        this._viewport = {
            scale: 1,
            offsetX: 0,
            offsetY: 0,
            cssWidth: 0,
            cssHeight: 0,
        };

        this._backdropCache = null;
        this._buildBackdropCache();

        this._handleResize = this.resize.bind(this);
        window.addEventListener('resize', this._handleResize);
        window.addEventListener('orientationchange', this._handleResize);

        if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
            this._resizeObserver = new ResizeObserver(() => this.resize());
            this._resizeObserver.observe(this.canvas.parentElement);
        } else {
            this._resizeObserver = null;
        }

        this.resize();
    }

    get viewport() {
        return { ...this._viewport, dpr: this._dpr };
    }

    destroy() {
        window.removeEventListener('resize', this._handleResize);
        window.removeEventListener('orientationchange', this._handleResize);
        this._resizeObserver?.disconnect();
        this._resizeObserver = null;
        this._backdropCache = null;
    }

    resize() {
        const rect = this.canvas.parentElement?.getBoundingClientRect() ?? {
            width: window.innerWidth,
            height: window.innerHeight,
        };

        const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);
        const cssWidth = Math.max(1, Math.floor(rect.width));
        const cssHeight = Math.max(1, Math.floor(rect.height));

        const backingWidth = Math.max(1, Math.floor(cssWidth * dpr));
        const backingHeight = Math.max(1, Math.floor(cssHeight * dpr));

        // Only mutate canvas backing store when dimensions or DPR actually change
        if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight) {
            this.canvas.width = backingWidth;
            this.canvas.height = backingHeight;
        }

        this.canvas.style.width = `${cssWidth}px`;
        this.canvas.style.height = `${cssHeight}px`;

        const scaleX = cssWidth / this.width;
        const scaleY = cssHeight / this.height;
        const scale = Math.min(scaleX, scaleY);

        const offsetX = (cssWidth - this.width * scale) / 2;
        const offsetY = (cssHeight - this.height * scale) / 2;

        this._dpr = dpr;
        this._viewport = { scale, offsetX, offsetY, cssWidth, cssHeight };

        // Ensure crisp image smoothing defaults
        if (this.ctx) {
            this.ctx.imageSmoothingEnabled = true;
            this.ctx.imageSmoothingQuality = 'high';
        }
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

    /**
     * Pre-renders the static radial chamber gradient and blueprint grid
     * into an offscreen canvas to avoid re-stroking lines every frame.
     */
    _buildBackdropCache() {
        const cache = document.createElement('canvas');
        cache.width = this.width;
        cache.height = this.height;
        const c = cache.getContext('2d');
        if (!c) return;

        const bg = c.createRadialGradient(
            this.width * 0.5,
            this.height * 0.48,
            60,
            this.width * 0.5,
            this.height * 0.5,
            this.width * 0.68
        );
        bg.addColorStop(0, '#181e29');
        bg.addColorStop(0.52, '#0e1219');
        bg.addColorStop(1, CONFIG.COLORS.bgDeep);
        c.fillStyle = bg;
        c.fillRect(0, 0, this.width, this.height);

        const minor = 32;
        const major = 128;

        c.lineWidth = 1;
        c.strokeStyle = CONFIG.COLORS.gridMinor;
        c.beginPath();
        for (let x = 0; x <= this.width; x += minor) {
            c.moveTo(x + 0.5, 0);
            c.lineTo(x + 0.5, this.height);
        }
        for (let y = 0; y <= this.height; y += minor) {
            c.moveTo(0, y + 0.5);
            c.lineTo(this.width, y + 0.5);
        }
        c.stroke();

        c.strokeStyle = CONFIG.COLORS.gridMajor;
        c.beginPath();
        for (let x = 0; x <= this.width; x += major) {
            c.moveTo(x + 0.5, 0);
            c.lineTo(x + 0.5, this.height);
        }
        for (let y = 0; y <= this.height; y += major) {
            c.moveTo(0, y + 0.5);
            c.lineTo(this.width, y + 0.5);
        }
        c.stroke();

        this._backdropCache = cache;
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

        // Draw cached backdrop + grid in a single blit
        if (this._backdropCache) {
            ctx.drawImage(this._backdropCache, 0, 0);
        } else {
            ctx.fillStyle = CONFIG.COLORS.bgDeep;
            ctx.fillRect(0, 0, this.width, this.height);
        }
    }

    /**
     * Pushes a camera transform layer onto the canvas stack.
     * @param {import('./camera.js').Camera} camera
     */
    beginCamera(camera) {
        this.ctx.save();
        camera.apply(this.ctx);
    }

    endCamera() {
        this.ctx.restore();
    }

    endFrame() {
        this.ctx.restore();
    }

    /**
     * Optional dynamic blueprint grid accent helper kept for backwards compatibility.
     */
    drawBlueprintGrid() {
        // Static grid is already blitted from _backdropCache inside beginFrame().
    }

    /**
     * Renders the animated Crucible Autoclave chamber schematic with smooth
     * entrance easing, thermal scan sweep, vernier ring ticks, and pulse waves.
     * @param {Object} state
     * @param {number} timeSec
     * @param {Object | null} level
     * @param {Array<Object>} [ripples]
     */
    drawChamberPreview(state, timeSec, level, ripples = []) {
        const { ctx, width, height } = this;
        const cx = width * 0.5;
        const cy = height * 0.5;
        const reveal = clamp(state.visuals?.chamberReveal ?? 1, 0, 1);
        const pulseImpulse = clamp(state.visuals?.corePulse ?? 0, 0, 1);
        const baseRadius = level?.chamber?.radius ?? 190;
        const radius = baseRadius * (0.76 + 0.24 * reveal);
        const breathe = 0.5 + 0.5 * Math.sin(timeSec * 2.1);

        ctx.save();
        ctx.globalAlpha = 0.25 + 0.75 * reveal;

        // Heavy vessel drop shadow onto the foundry wall arch
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.arc(cx, cy + 10, radius + 16, 0, Math.PI * 2);
        ctx.fill();

        // Soft thermal core glow reactive to temperature + pulse impulse
        const glowRadius = radius * (1.28 + pulseImpulse * 0.3);
        const coreGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, glowRadius);
        const heatRatio = clamp((state.autoclave.temperature - 20) / 1000, 0, 1);
        const glowAlpha = clamp(
            0.18 + breathe * 0.08 + heatRatio * 0.18 + pulseImpulse * 0.25,
            0,
            0.72
        );
        coreGlow.addColorStop(0, `rgba(255, 198, 70, ${glowAlpha.toFixed(3)})`);
        coreGlow.addColorStop(0.5, `rgba(239, 91, 37, ${(glowAlpha * 0.52).toFixed(3)})`);
        coreGlow.addColorStop(1, 'rgba(239, 91, 37, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Expanding impulse shockwave ripples
        for (const ripple of ripples) {
            const alpha = (1 - ripple.progress) * 0.58;
            ctx.strokeStyle =
                ripple.color === 'cyan'
                    ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
                    : `rgba(245, 158, 11, ${alpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(1, 3 * (1 - ripple.progress));
            ctx.beginPath();
            ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Recessed furnace chamber interior behind the hex core
        const interiorGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius - 6);
        interiorGrad.addColorStop(0, '#2d1c10');
        interiorGrad.addColorStop(0.55, '#151923');
        interiorGrad.addColorStop(1, '#0b0e14');
        ctx.fillStyle = interiorGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 6, 0, Math.PI * 2);
        ctx.fill();

        // Outer heavy cast-steel autoclave vessel collar
        const rimGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
        rimGrad.addColorStop(0, '#5a697f');
        rimGrad.addColorStop(0.5, '#2b3444');
        rimGrad.addColorStop(1, '#1a202c');
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Brass locking bolts / lugs spaced around the autoclave hatch
        const boltCount = 12;
        for (let i = 0; i < boltCount; i += 1) {
            const angle = (Math.PI * 2 * i) / boltCount;
            const bx = cx + Math.cos(angle) * radius;
            const by = cy + Math.sin(angle) * radius;
            ctx.fillStyle = '#c88d55';
            ctx.beginPath();
            ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#1e1610';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // Subtle metallic bevel highlight on vessel ring
        ctx.strokeStyle = 'rgba(230, 237, 247, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 8.5, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();

        // Rotating vernier calibration ticks
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(timeSec * 0.06);
        const tickCount = 48;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
        for (let i = 0; i < tickCount; i += 1) {
            const angle = (Math.PI * 2 * i) / tickCount;
            const isMajor = i % 6 === 0;
            const inner = radius + 16;
            const outer = radius + (isMajor ? 26 : 21);
            ctx.lineWidth = isMajor ? 2 : 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
            ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
            ctx.stroke();
        }
        ctx.restore();

        // Rotating cyan dashed tracking ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-timeSec * 0.14);
        ctx.setLineDash([12, 10]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Smooth thermal radar scan sweep arc
        const scanAngle = state.visuals?.scanAngle ?? timeSec * 0.9;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, radius - 26, scanAngle, scanAngle + 0.85);
        ctx.stroke();
        ctx.restore();

        // Inner vessel pressure ring
        ctx.strokeStyle = `rgba(245, 158, 11, ${(0.48 + breathe * 0.32 + pulseImpulse * 0.25).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 26, 0, Math.PI * 2);
        ctx.stroke();

        // Segmented pressure arc indicator with safe operating band markers
        const maxP = state.autoclave.maxPressure || 12;
        const safeMinRatio = clamp((state.autoclave.safeMin ?? 3.5) / maxP, 0, 1);
        const safeMaxRatio = clamp((state.autoclave.safeMax ?? 8.5) / maxP, 0, 1);
        const pressureRatio = clamp(state.autoclave.pressure / maxP, 0.04, 1);
        const zone = state.autoclave.pressureZone ?? 'SAFE';
        const startArc = Math.PI * 0.75;
        const maxSweep = Math.PI * 1.5;

        // Track background arc
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 44, startArc, startArc + maxSweep);
        ctx.stroke();

        // Shaded safe operating band (safeMin..safeMax)
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(
            cx,
            cy,
            radius - 44,
            startArc + maxSweep * safeMinRatio,
            startArc + maxSweep * safeMaxRatio
        );
        ctx.stroke();

        // Active live pressure fill colored by zone
        const zoneColor =
            zone === 'CRITICAL'
                ? '#ef4444'
                : zone === 'HIGH'
                  ? '#f59e0b'
                  : zone === 'LOW'
                    ? '#38bdf8'
                    : '#22c55e';
        ctx.strokeStyle = zoneColor;
        ctx.lineWidth = zone === 'CRITICAL' ? 5.5 + breathe * 1.5 : 4.2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 44, startArc, startArc + maxSweep * pressureRatio);
        ctx.stroke();

        // Tick markers at safeMin and safeMax thresholds
        for (const tRatio of [safeMinRatio, safeMaxRatio]) {
            const ta = startArc + maxSweep * tRatio;
            ctx.strokeStyle = tRatio === safeMaxRatio ? '#f87171' : '#7dd3fc';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ta) * (radius - 52), cy + Math.sin(ta) * (radius - 52));
            ctx.lineTo(cx + Math.cos(ta) * (radius - 36), cy + Math.sin(ta) * (radius - 36));
            ctx.stroke();
        }

        // Crucible inner hex core with smooth pulse scale
        const hexRadius = 56 + breathe * 3 + pulseImpulse * 14;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-timeSec * 0.1 - pulseImpulse * 0.15);
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const px = Math.cos(angle) * hexRadius;
            const py = Math.sin(angle) * hexRadius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(245, 158, 11, ${(0.18 + pulseImpulse * 0.22).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = CONFIG.COLORS.amber;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Glowing central crucible eye
        const coreCenter = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 + pulseImpulse * 10);
        coreCenter.addColorStop(0, 'rgba(255, 248, 200, 0.92)');
        coreCenter.addColorStop(0.5, 'rgba(245, 158, 11, 0.5)');
        coreCenter.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = coreCenter;
        ctx.beginPath();
        ctx.arc(0, 0, 26 + pulseImpulse * 10, 0, Math.PI * 2);
        ctx.fill();

        // Inner counter-rotating containment diamond
        ctx.rotate(timeSec * 0.35);
        const innerR = 22 + breathe * 1.5 + pulseImpulse * 5;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -innerR);
        ctx.lineTo(innerR, 0);
        ctx.lineTo(0, innerR);
        ctx.lineTo(-innerR, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Subtle engraved pedestal nameplate below the vessel
        const label = level ? level.name.toUpperCase() : 'CHAMBER STANDBY';
        ctx.font = '600 11px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(12, 16, 24, 0.8)';
        ctx.fillRect(cx - 124, cy + radius + 42, 248, 22);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - 124, cy + radius + 42, 248, 22);
        ctx.fillStyle = CONFIG.COLORS.text;
        ctx.fillText(label, cx, cy + radius + 53);

        ctx.restore();
    }

    /**
     * Renders smoothly drifting thermal motes & steam wisps driven by delta time.
     * @param {Array<Object>} particles
     */
    drawAmbientParticles(particles) {
        if (!particles || particles.length === 0) return;
        const { ctx } = this;
        ctx.save();

        for (const p of particles) {
            const lifeRatio = clamp(p.life / p.maxLife, 0, 1);
            // Smooth fade-in and fade-out envelope
            const alpha = Math.sin(lifeRatio * Math.PI) * p.maxAlpha;
            if (alpha <= 0.01) continue;

            ctx.fillStyle =
                p.kind === 'steam'
                    ? `rgba(148, 210, 255, ${alpha.toFixed(3)})`
                    : `rgba(245, 165, 36, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    /**
     * Draws a crisp pointer calibration reticle when the cursor is inside the viewport.
     * @param {{ x: number, y: number, inside: boolean, isDown: boolean }} pointer
     */
    drawPointerReticle(pointer) {
        if (!pointer?.inside) return;
        const { ctx } = this;
        const r = pointer.isDown ? 10 : 14;

        ctx.save();
        ctx.translate(pointer.x, pointer.y);
        ctx.strokeStyle = pointer.isDown
            ? 'rgba(245, 158, 11, 0.85)'
            : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-r - 5, 0);
        ctx.lineTo(-r + 4, 0);
        ctx.moveTo(r - 4, 0);
        ctx.lineTo(r + 5, 0);
        ctx.moveTo(0, -r - 5);
        ctx.lineTo(0, -r + 4);
        ctx.moveTo(0, r - 4);
        ctx.lineTo(0, r + 5);
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draws a pulsing edge warning vignette when autoclave pressure exits
     * safe minimum / maximum operating limits.
     * @param {Object} autoclave
     * @param {number} timeSec
     */
    drawPressureWarning(autoclave, timeSec) {
        const level = autoclave?.warningLevel ?? 0;
        if (level <= 0) return;

        const { ctx, width, height } = this;
        const isCritical = level >= 2;
        const isLow = autoclave?.pressureZone === 'LOW';
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * (isCritical ? 9.5 : 4.5));
        const alpha = isCritical ? 0.16 + pulse * 0.22 : 0.08 + pulse * 0.1;

        const color = isLow
            ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
            : isCritical
              ? `rgba(239, 68, 68, ${alpha.toFixed(3)})`
              : `rgba(245, 158, 11, ${alpha.toFixed(3)})`;

        ctx.save();
        const edgeGrad = ctx.createRadialGradient(
            width * 0.5,
            height * 0.5,
            width * 0.28,
            width * 0.5,
            height * 0.5,
            width * 0.62
        );
        edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        edgeGrad.addColorStop(1, color);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, width, height);

        // Top-center warning banner on critical overpressure or stall
        if (isCritical) {
            const text = isLow
                ? 'LOW PRESSURE STALL'
                : 'CRITICAL OVERPRESSURE — VENT VALVES';
            ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
            const tw = ctx.measureText(text).width + 28;
            ctx.fillStyle = isLow
                ? 'rgba(12, 74, 110, 0.88)'
                : 'rgba(127, 29, 29, 0.9)';
            ctx.strokeStyle = isLow ? '#38bdf8' : '#f87171';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(width / 2 - tw / 2, 86, tw, 26, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, width / 2, 99);
        }
        ctx.restore();
    }

    /**
     * Applies a subtle radial vignette around the logical playfield edges.
     */
    drawVignette() {
        const { ctx, width, height } = this;
        const vig = ctx.createRadialGradient(
            width * 0.5,
            height * 0.5,
            width * 0.28,
            width * 0.5,
            height * 0.5,
            width * 0.66
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(3, 5, 9, 0.52)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
    }

    /**
     * Draws an optional developer debug overlay (toggled via ` or F3)
     * with delta-time telemetry and a live frame-time sparkline graph.
     */
    drawDebugOverlay({
        fps,
        frameTimeMs,
        deltaMs,
        alpha,
        droppedSteps,
        mode,
        pointer,
        entityCount,
        tweenCount,
        levelId,
        frameHistory,
    }) {
        const { ctx, _viewport, _dpr } = this;
        const x = 60;
        const y = 78;
        const panelW = 248;
        const lines = [
            `FPS: ${fps}  (${frameTimeMs.toFixed(1)} ms)`,
            `DT: ${deltaMs.toFixed(2)} ms  α: ${alpha.toFixed(2)}`,
            `DROPPED: ${droppedSteps}  TWEENS: ${tweenCount}`,
            `VIEW: ${_viewport.cssWidth}×${_viewport.cssHeight} @${_dpr.toFixed(1)}x`,
            `SCALE: ${_viewport.scale.toFixed(3)}`,
            `STATE: ${mode}`,
            `LEVEL: ${levelId ?? 'none'}`,
            `ENTITIES: ${entityCount}`,
            `POINTER: ${Math.round(pointer.x)}, ${Math.round(pointer.y)}`,
        ];

        const graphH = 38;
        const panelH = lines.length * 16 + 22 + graphH + 8;

        ctx.save();
        ctx.fillStyle = 'rgba(9, 11, 15, 0.86)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1;
        ctx.fillRect(x, y, panelW, panelH);
        ctx.strokeRect(x, y, panelW, panelH);

        ctx.fillStyle = CONFIG.COLORS.cyan;
        ctx.font = '11px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((line, idx) => {
            ctx.fillText(line, x + 10, y + 10 + idx * 16);
        });

        // Frame-time sparkline graph (0..33.3ms target band)
        if (Array.isArray(frameHistory) && frameHistory.length > 1) {
            const gx = x + 10;
            const gy = y + lines.length * 16 + 16;
            const gw = panelW - 20;

            ctx.fillStyle = 'rgba(15, 23, 36, 0.9)';
            ctx.fillRect(gx, gy, gw, graphH);

            // 16.67ms (60 FPS) reference line
            const targetY = gy + graphH - (16.67 / 33.33) * graphH;
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(gx, targetY);
            ctx.lineTo(gx + gw, targetY);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = CONFIG.COLORS.cyan;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            const maxMs = 33.33;
            for (let i = 0; i < frameHistory.length; i += 1) {
                const px = gx + (i / (frameHistory.length - 1)) * gw;
                const norm = clamp(frameHistory[i] / maxMs, 0, 1);
                const py = gy + graphH - norm * graphH;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.stroke();
        }

        ctx.restore();
    }
}
