import { clamp } from '../engine/animation.js';

/**
 * Functional Autoclave Tray Progression System.
 * Manages sealed industrial trays inside the central Crucible Autoclave.
 * Active trays progress ONLY when vessel pressure remains inside the
 * safe operating band (pressureZone === 'SAFE').
 */
export class TraySystem {
    constructor() {
        this.trays = [];
        this.batch = 1;
        this.totalCompleted = 0;
        this.activeIndex = 0;
        this._time = 0;
        this._wasPausedByPressure = false;
        this._batchResetTimer = 0;
    }

    init(game) {
        this.batch = 1;
        this.totalCompleted = 0;
        this._buildBatch(game.currentLevel);
        this._syncState(game.state);
    }

    reset(game, level) {
        this.batch = 1;
        this.totalCompleted = 0;
        this._time = 0;
        this._wasPausedByPressure = false;
        this._batchResetTimer = 0;
        this._buildBatch(level);
        this._syncState(game.state);
    }

    _buildBatch(level) {
        const count = level?.trayCount ?? 3;
        const baseRate = level?.trayCureRate ?? 14; // % per second when pressure is SAFE
        this.trays = [];
        for (let i = 0; i < count; i += 1) {
            this.trays.push({
                id: `tray-${this.batch}-${i + 1}`,
                label: `TRAY 0${i + 1}`,
                progress: 0, // 0..100
                cureRate: baseRate - i * 1.2, // slightly longer cure for deeper trays
                status: i === 0 ? 'CURING' : 'QUEUED', // QUEUED | CURING | PAUSED | COMPLETE
                flash: 0,
            });
        }
        this.activeIndex = 0;
        this._wasPausedByPressure = false;
        this._batchResetTimer = 0;
    }

    get activeTray() {
        return this.trays[this.activeIndex] ?? null;
    }

    get completedInBatch() {
        return this.trays.filter((t) => t.status === 'COMPLETE').length;
    }

    update(dt, game) {
        if (dt <= 0) return;
        this._time += dt;

        const vessel = game.state.autoclave;
        const isSafe = vessel.pressureZone === 'SAFE';

        // Decay completion flashes
        for (const tray of this.trays) {
            if (tray.flash > 0) tray.flash = Math.max(0, tray.flash - dt);
        }

        // Advance to a fresh batch briefly after all sealed trays complete
        if (this._batchResetTimer > 0) {
            this._batchResetTimer -= dt;
            if (this._batchResetTimer <= 0) {
                this.batch += 1;
                this._buildBatch(game.currentLevel);
                game.events?.emit('batch:started', { batch: this.batch });
            }
            this._syncState(game.state);
            return;
        }

        const tray = this.activeTray;
        if (!tray || tray.status === 'COMPLETE') {
            this._syncState(game.state);
            return;
        }

        if (isSafe) {
            // Resume notice if pressure just returned to safe range
            if (this._wasPausedByPressure) {
                this._wasPausedByPressure = false;
                game.events?.emit('tray:resumed', { tray });
            }

            tray.status = 'CURING';
            tray.progress = clamp(tray.progress + tray.cureRate * dt, 0, 100);

            if (tray.progress >= 100) {
                tray.status = 'COMPLETE';
                tray.flash = 0.9;
                this.totalCompleted += 1;
                game.state.score = (game.state.score ?? 0) + 250 * this.batch;
                game.triggerPulse?.(640, 360, 'cyan');
                game.events?.emit('tray:complete', {
                    tray,
                    completedInBatch: this.completedInBatch,
                    total: this.trays.length,
                    batch: this.batch,
                    score: game.state.score,
                });

                // Move to next queued tray or complete the batch
                const nextIdx = this.activeIndex + 1;
                if (nextIdx < this.trays.length) {
                    this.activeIndex = nextIdx;
                    this.trays[nextIdx].status = 'CURING';
                } else {
                    this._batchResetTimer = 2.6;
                    game.events?.emit('batch:complete', {
                        batch: this.batch,
                        totalCompleted: this.totalCompleted,
                        score: game.state.score,
                    });
                }
            }
        } else {
            // Freeze tray progress strictly while pressure is outside safe limits
            tray.status = 'PAUSED';
            if (!this._wasPausedByPressure) {
                this._wasPausedByPressure = true;
                game.events?.emit('tray:paused', {
                    tray,
                    pressureZone: vessel.pressureZone,
                    pressure: vessel.pressure,
                });
            }
        }

        this._syncState(game.state);
    }

    _syncState(state) {
        if (!state?.trays) return;
        const active = this.activeTray;
        state.trays.batch = this.batch;
        state.trays.completed = this.completedInBatch;
        state.trays.total = this.trays.length;
        state.trays.totalCompleted = this.totalCompleted;
        state.trays.activeProgress = active ? active.progress : 100;
        state.trays.status = active ? active.status : 'COMPLETE';
    }

    /**
     * Renders a crisp diegetic Sealed Tray Rack integrated beneath the
     * central autoclave core window.
     */
    render(renderer, game) {
        if (game.state.mode === 'menu') return;

        const ctx = renderer.ctx;
        const cx = 640;
        const rackY = 446;
        const slotW = 76;
        const slotH = 28;
        const gap = 8;
        const totalW = this.trays.length * slotW + (this.trays.length - 1) * gap;
        const startX = cx - totalW / 2;
        const pulse = 0.5 + 0.5 * Math.sin(this._time * 5.2);

        ctx.save();
        // Dark steel housing frame behind the 3 sealed trays
        ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(startX - 8, rackY - 18, totalW + 16, slotH + 26, 7);
        ctx.fill();
        ctx.stroke();

        // Compact header label
        const active = this.activeTray;
        const headerStatus =
            this._batchResetTimer > 0
                ? 'BATCH COMPLETE'
                : active?.status === 'PAUSED'
                  ? 'HOLD — UNSAFE PRESSURE'
                  : `BATCH 0${this.batch} • SEALED TRAYS`;
        ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle =
            this._batchResetTimer > 0
                ? '#4ade80'
                : active?.status === 'PAUSED'
                  ? '#fbbf24'
                  : '#94a3b8';
        ctx.fillText(headerStatus, cx, rackY - 9);

        // Draw individual sealed autoclave tray slots
        for (let i = 0; i < this.trays.length; i += 1) {
            const t = this.trays[i];
            const sx = startX + i * (slotW + gap);
            const sy = rackY;
            const pct = clamp(t.progress / 100, 0, 1);

            const borderColor =
                t.status === 'COMPLETE'
                    ? '#4ade80'
                    : t.status === 'CURING'
                      ? `rgba(56, 189, 248, ${(0.55 + pulse * 0.35).toFixed(3)})`
                      : t.status === 'PAUSED'
                        ? `rgba(245, 158, 11, ${(0.55 + pulse * 0.4).toFixed(3)})`
                        : 'rgba(100, 116, 139, 0.4)';

            // Tray casing
            ctx.fillStyle = t.flash > 0 ? 'rgba(74, 222, 128, 0.25)' : 'rgba(22, 28, 38, 0.95)';
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = t.status === 'CURING' || t.status === 'PAUSED' ? 1.8 : 1.2;
            ctx.beginPath();
            ctx.roundRect(sx, sy, slotW, slotH, 4);
            ctx.fill();
            ctx.stroke();

            // Brass seal latch tabs on left & right sides
            ctx.fillStyle = t.status === 'COMPLETE' ? '#4ade80' : '#b87333';
            ctx.fillRect(sx - 2, sy + 9, 3, 10);
            ctx.fillRect(sx + slotW - 1, sy + 9, 3, 10);

            // Inner progress bar
            const barX = sx + 6;
            const barY = sy + 17;
            const barW = slotW - 12;
            const barH = 5;
            ctx.fillStyle = 'rgba(100, 116, 139, 0.25)';
            ctx.fillRect(barX, barY, barW, barH);

            if (pct > 0) {
                ctx.fillStyle =
                    t.status === 'COMPLETE'
                        ? '#22c55e'
                        : t.status === 'PAUSED'
                          ? '#f59e0b'
                          : '#38bdf8';
                ctx.fillRect(barX, barY, barW * pct, barH);
            }

            // Tray label & percentage
            ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const label =
                t.status === 'COMPLETE'
                    ? 'SEALED ✓'
                    : t.status === 'PAUSED'
                      ? `HOLD ${Math.floor(t.progress)}%`
                      : t.status === 'CURING'
                        ? `${Math.floor(t.progress)}%`
                        : t.label;
            ctx.fillStyle =
                t.status === 'COMPLETE'
                    ? '#86efac'
                    : t.status === 'PAUSED'
                      ? '#fde68a'
                      : '#e2e8f0';
            ctx.fillText(label, sx + slotW / 2, sy + 9);
        }

        ctx.restore();
    }
}
