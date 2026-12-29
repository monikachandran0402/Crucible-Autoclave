import { clamp, damp } from '../engine/animation.js';

/**
 * Functional Autoclave Tray Sterilization System (Phase 08).
 *
 * Lifecycle per sealed tray:
 *   QUEUED → ENTERING (slides in from left conveyor)
 *          → STERILIZING (advances elapsed/duration ONLY when pressure === 'SAFE')
 *          ⇄ PAUSED (freezes progress & elapsed timer when pressure is unsafe)
 *          → EXITING (glides out toward right conveyor)
 *          → COMPLETE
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

        // Spatial coordinates for physical tray movement across the vessel rack
        this._entryX = 430;
        this._slotXs = [556, 640, 724];
        this._exitX = 850;
        this._rackY = 448;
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
        const baseDuration = level?.trayDuration ?? 6.5; // seconds required to sterilize
        this.trays = [];

        for (let i = 0; i < count; i += 1) {
            const targetX = this._slotXs[i] ?? 556 + i * 84;
            const duration = Number((baseDuration + i * 1.1).toFixed(1));
            this.trays.push({
                id: `tray-${this.batch}-${i + 1}`,
                label: `TRAY 0${i + 1}`,
                x: this._entryX - i * 96, // staggered on left intake line
                targetX,
                y: this._rackY,
                progress: 0,     // 0..100 %
                elapsed: 0,      // seconds spent sterilizing in SAFE pressure
                duration,        // total required processing duration (seconds)
                remaining: duration,
                status: i === 0 ? 'ENTERING' : 'QUEUED', // QUEUED | ENTERING | STERILIZING | PAUSED | EXITING | COMPLETE
                completedAt: null,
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
        const intakeDir = game.conveyorSystem?.getDirection?.('intake') ?? 1;
        const chamberDir = game.conveyorSystem?.getDirection?.('chamber') ?? 1;
        const dischargeDir = game.conveyorSystem?.getDirection?.('discharge') ?? 1;

        // 1. Decay flashes & move EXITING trays according to discharge lane direction
        for (const tray of this.trays) {
            if (tray.flash > 0) tray.flash = Math.max(0, tray.flash - dt);

            if (tray.status === 'EXITING') {
                const moveSpeed = 105;
                tray.x += moveSpeed * dischargeDir * dt;

                if (dischargeDir > 0 && tray.x >= this._exitX) {
                    tray.x = this._exitX;
                    tray.status = 'COMPLETE';
                    tray.completedAt = this._time;
                    game.events?.emit('tray:exited', { tray });
                } else if (dischargeDir < 0 && tray.x < tray.targetX) {
                    // Reverse lane pulls tray back toward its chamber slot
                    tray.x = tray.targetX;
                }
            }
        }

        // 2. Roll out the next batch after all trays finish exiting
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

        // 3. Gently queue waiting trays according to intake lane direction
        for (let i = this.activeIndex + 1; i < this.trays.length; i += 1) {
            const qt = this.trays[i];
            if (qt.status === 'QUEUED') {
                if (intakeDir > 0) {
                    const queueGoalX = this._entryX - (i - this.activeIndex - 1) * 92;
                    qt.x = damp(qt.x, queueGoalX, 3.2, dt);
                } else if (intakeDir < 0) {
                    const retreatX = this._entryX - 180 - (i - this.activeIndex - 1) * 92;
                    qt.x = damp(qt.x, retreatX, 2.2, dt);
                }
            }
        }

        const tray = this.activeTray;
        if (!tray || tray.status === 'COMPLETE' || tray.status === 'EXITING') {
            this._syncState(game.state);
            return;
        }

        // 4. Physical movement phase: intake & chamber lanes govern ENTERING motion
        if (tray.status === 'ENTERING') {
            const effectiveDir = intakeDir === 0 ? 0 : intakeDir * (chamberDir === 0 ? 0 : 1);
            if (effectiveDir > 0) {
                tray.x = damp(tray.x, tray.targetX, 6.2, dt);
                if (Math.abs(tray.x - tray.targetX) < 1.5) {
                    tray.x = tray.targetX;
                    tray.status = isSafe ? 'STERILIZING' : 'PAUSED';
                    this._wasPausedByPressure = !isSafe;
                    game.events?.emit('tray:entered', { tray });
                    if (!isSafe) {
                        game.events?.emit('tray:paused', {
                            tray,
                            pressureZone: vessel.pressureZone,
                            pressure: vessel.pressure,
                        });
                    }
                }
            } else if (effectiveDir < 0 || (intakeDir < 0 && chamberDir >= 0)) {
                // Reverse pulls the entering tray back toward the intake queue
                tray.x = Math.max(this._entryX - 96, tray.x - 84 * dt);
            }
            this._syncState(game.state);
            return;
        }

        // 5. Sterilization processing phase (strictly gated by safe pressure)
        if (isSafe) {
            if (this._wasPausedByPressure) {
                this._wasPausedByPressure = false;
                game.events?.emit('tray:resumed', { tray });
            }

            tray.status = 'STERILIZING';
            tray.elapsed = Math.min(tray.duration, tray.elapsed + dt);
            tray.remaining = Math.max(0, tray.duration - tray.elapsed);
            tray.progress = clamp((tray.elapsed / tray.duration) * 100, 0, 100);

            if (tray.elapsed >= tray.duration) {
                tray.progress = 100;
                tray.remaining = 0;
                tray.status = 'EXITING';
                tray.flash = 0.95;
                this.totalCompleted += 1;
                game.state.score = (game.state.score ?? 0) + 250 * this.batch;
                game.triggerPulse?.(tray.x, tray.y, 'cyan');

                game.events?.emit('tray:complete', {
                    tray,
                    completedInBatch: this.completedInBatch + 1,
                    total: this.trays.length,
                    batch: this.batch,
                    duration: tray.duration,
                    score: game.state.score,
                });

                // Advance to the next queued tray or schedule next batch
                const nextIdx = this.activeIndex + 1;
                if (nextIdx < this.trays.length) {
                    this.activeIndex = nextIdx;
                    this.trays[nextIdx].status = 'ENTERING';
                    this._wasPausedByPressure = false;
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
            // Pause sterilization progress & timer immediately while pressure is unsafe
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
        const finishedCount = this.trays.filter(
            (t) => t.status === 'COMPLETE' || t.status === 'EXITING'
        ).length;
        state.trays.batch = this.batch;
        state.trays.completed = finishedCount;
        state.trays.total = this.trays.length;
        state.trays.totalCompleted = this.totalCompleted;
        state.trays.activeProgress = active ? active.progress : 100;
        state.trays.activeElapsed = active ? active.elapsed : 0;
        state.trays.activeDuration = active ? active.duration : 0;
        state.trays.activeRemaining = active ? active.remaining : 0;
        state.trays.status = active ? active.status : 'COMPLETE';
    }

    /**
     * Renders the autoclave sterilization rail, moving sealed trays,
     * processing duration timers, and completion/paused indicators.
     */
    render(renderer, game) {
        if (game.state.mode === 'menu') return;

        const ctx = renderer.ctx;
        const cx = 640;
        const railY = this._rackY;
        const slotW = 76;
        const slotH = 32;
        const pulse = 0.5 + 0.5 * Math.sin(this._time * 5.2);

        const railLeft = 510;
        const railRight = 770;

        ctx.save();

        // 1. Dark steel sterilization chamber rail housing
        ctx.fillStyle = 'rgba(11, 15, 23, 0.9)';
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(railLeft, railY - 20, railRight - railLeft, slotH + 28, 7);
        ctx.fill();
        ctx.stroke();

        // Subtle roller rail track inside chamber
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(railLeft + 6, railY + slotH + 2);
        ctx.lineTo(railRight - 6, railY + slotH + 2);
        ctx.stroke();

        // 2. Header status bar
        const active = this.activeTray;
        const headerText =
            this._batchResetTimer > 0
                ? 'BATCH COMPLETE — STERILIZED'
                : active?.status === 'PAUSED'
                  ? 'PAUSED — UNSAFE PRESSURE'
                  : active?.status === 'ENTERING'
                    ? `LOADING ${active.label}`
                    : active?.status === 'STERILIZING'
                      ? `STERILIZING • ${active.remaining.toFixed(1)}s LEFT`
                      : `BATCH 0${this.batch} • STERILIZATION`;

        ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle =
            this._batchResetTimer > 0
                ? '#4ade80'
                : active?.status === 'PAUSED'
                  ? '#fbbf24'
                  : active?.status === 'STERILIZING'
                    ? '#7dd3fc'
                    : '#94a3b8';
        ctx.fillText(headerText, cx, railY - 10);

        // 3. Draw moving sealed trays clipped smoothly to the chamber travel corridor
        ctx.save();
        ctx.beginPath();
        ctx.rect(railLeft - 42, railY - 12, railRight - railLeft + 84, slotH + 24);
        ctx.clip();

        for (const t of this.trays) {
            if (t.status === 'COMPLETE') continue;
            const sx = t.x - slotW / 2;
            const sy = t.y;
            const pct = clamp(t.progress / 100, 0, 1);
            const isExiting = t.status === 'EXITING';

            const borderColor = isExiting
                ? '#4ade80'
                : t.status === 'STERILIZING'
                  ? `rgba(56, 189, 248, ${(0.58 + pulse * 0.35).toFixed(3)})`
                  : t.status === 'PAUSED'
                    ? `rgba(245, 158, 11, ${(0.58 + pulse * 0.38).toFixed(3)})`
                    : 'rgba(148, 163, 184, 0.5)';

            // Tray body
            ctx.fillStyle = t.flash > 0 ? 'rgba(74, 222, 128, 0.28)' : 'rgba(22, 28, 38, 0.96)';
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = t.status === 'STERILIZING' || t.status === 'PAUSED' ? 1.8 : 1.2;
            ctx.beginPath();
            ctx.roundRect(sx, sy, slotW, slotH, 4);
            ctx.fill();
            ctx.stroke();

            // Brass side seal latches
            ctx.fillStyle = isExiting ? '#4ade80' : '#b87333';
            ctx.fillRect(sx - 2, sy + 10, 3, 12);
            ctx.fillRect(sx + slotW - 1, sy + 10, 3, 12);

            // Progress track inside tray
            const barX = sx + 6;
            const barY = sy + 21;
            const barW = slotW - 12;
            const barH = 5;
            ctx.fillStyle = 'rgba(100, 116, 139, 0.25)';
            ctx.fillRect(barX, barY, barW, barH);

            if (pct > 0) {
                ctx.fillStyle = isExiting
                    ? '#22c55e'
                    : t.status === 'PAUSED'
                      ? '#f59e0b'
                      : '#38bdf8';
                ctx.fillRect(barX, barY, barW * pct, barH);
            }

            // Primary label + remaining processing duration
            ctx.font = '600 8px "JetBrains Mono", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const topText = isExiting
                ? 'STERILE ✓'
                : t.status === 'PAUSED'
                  ? `HOLD ${Math.floor(t.progress)}%`
                  : t.status === 'STERILIZING'
                    ? `${Math.floor(t.progress)}% • ${t.remaining.toFixed(1)}s`
                    : t.status === 'ENTERING'
                      ? 'LOADING...'
                      : t.label;
            ctx.fillStyle = isExiting
                ? '#86efac'
                : t.status === 'PAUSED'
                  ? '#fde68a'
                  : '#e2e8f0';
            ctx.fillText(topText, t.x, sy + 10);
        }

        ctx.restore();

        // 4. Compact slot completion pips along bottom edge of the rail
        for (let i = 0; i < this.trays.length; i += 1) {
            const t = this.trays[i];
            const px = cx + (i - (this.trays.length - 1) / 2) * 16;
            const py = railY + slotH + 13;
            ctx.fillStyle =
                t.status === 'COMPLETE' || t.status === 'EXITING'
                    ? '#22c55e'
                    : t.status === 'STERILIZING'
                      ? '#38bdf8'
                      : t.status === 'PAUSED'
                        ? '#f59e0b'
                        : 'rgba(100, 116, 139, 0.45)';
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }
}
