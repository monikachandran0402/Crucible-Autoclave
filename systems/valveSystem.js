import { CONFIG } from '../engine/config.js';
import { clamp, damp } from '../engine/animation.js';

/**
 * Interactive Steam Valve System for Crucible Autoclave.
 * Provides 4 rotatable industrial handwheel valves with smooth angular
 * animation, chamber pressure/temperature relief, cooldown rings,
 * pressurized steam jet plumes, and keyboard/mouse proximity controls.
 */
export class ValveSystem {
    constructor() {
        this.valves = [];
        this._steamJets = [];
        this._nearbyValve = null;
        this._hoveredValve = null;
        this._time = 0;

        // Phase 10: every 3rd successful valve activation reverses adjacent conveyors
        this.activationCount = 0;
        this.reversalInterval = 3;
        this.reversalCount = 0;
        this.reversalFlashTimer = 0;
        this.lastReversedLanes = [];
    }

    init(game) {
        this._createValves();
        this.reversalEnabled = game.currentLevel?.reversalEnabled !== false;
        this.reversalInterval = game.currentLevel?.reversalInterval ?? 3;
        this.activationCount = 0;
        this.reversalCount = 0;
        this.reversalFlashTimer = 0;
        this.lastReversedLanes = [];
        this._syncState(game.state);
    }

    reset(game, level) {
        this._createValves();
        this._steamJets = [];
        this._nearbyValve = null;
        this._hoveredValve = null;
        this._time = 0;
        this.reversalEnabled = level?.reversalEnabled !== false;
        this.reversalInterval = level?.reversalInterval ?? 3;
        this.activationCount = 0;
        this.reversalCount = 0;
        this.reversalFlashTimer = 0;
        this.lastReversedLanes = [];
        this._syncState(game.state);
    }

    _createValves() {
        const defs = [
            {
                id: 'valve-l1',
                label: 'VALVE A1',
                x: 294,
                y: 422,
                pressureRelief: 2.4,
                tempRelief: 10,
                cooldownDuration: 4.5,
                ventDuration: 1.05,
                color: 'amber',
                wheelColor: '#d95322',
                jetDir: -1,
                adjacentLanes: ['intake'],
            },
            {
                id: 'valve-l2',
                label: 'COOLANT L',
                x: 422,
                y: 368,
                pressureRelief: 1.8,
                tempRelief: 20,
                cooldownDuration: 5.5,
                ventDuration: 1.2,
                color: 'cyan',
                wheelColor: '#0284c7',
                jetDir: -0.6,
                adjacentLanes: ['intake', 'chamber'],
            },
            {
                id: 'valve-r1',
                label: 'VALVE B1',
                x: 986,
                y: 422,
                pressureRelief: 2.4,
                tempRelief: 10,
                cooldownDuration: 4.5,
                ventDuration: 1.05,
                color: 'amber',
                wheelColor: '#d95322',
                jetDir: 1,
                adjacentLanes: ['discharge'],
            },
            {
                id: 'valve-r2',
                label: 'COOLANT R',
                x: 858,
                y: 368,
                pressureRelief: 1.8,
                tempRelief: 20,
                cooldownDuration: 5.5,
                ventDuration: 1.2,
                color: 'cyan',
                wheelColor: '#0284c7',
                jetDir: 0.6,
                adjacentLanes: ['chamber', 'discharge'],
            },
        ];

        this.valves = defs.map((d) => ({
            ...d,
            radius: 24,
            proximityRadius: 96,
            clickRadius: 42,
            angle: 0,
            angularVelocity: 0,
            ventTimer: 0,
            cooldownTimer: 0,
            state: 'READY', // READY | VENTING | COOLDOWN
            flash: 0,
            puffTimer: 0,
        }));
    }

    get readyCount() {
        return this.valves.filter((v) => v.state === 'READY').length;
    }

    /**
     * Activates a valve by ID or object reference. Returns true if triggered.
     */
    activateValve(valveOrId, game, source = 'keyboard') {
        const valve =
            typeof valveOrId === 'string'
                ? this.valves.find((v) => v.id === valveOrId)
                : valveOrId;
        if (!valve || valve.state !== 'READY') return false;

        valve.state = 'VENTING';
        valve.ventTimer = valve.ventDuration;
        valve.angularVelocity = 15.5; // rapid spin as wheel cracks open
        valve.flash = 0.6;
        valve.puffTimer = 0;

        // Instant initial steam burst & subtle screen shake
        this._emitSteamBurst(valve, 14);
        game?.camera?.addShake(0.22);
        game?.triggerPulse?.(valve.x, valve.y, valve.color);

        // Increment successful activation counter & check reversal trigger
        this.activationCount += 1;
        const cyclePos = this.activationCount % this.reversalInterval;

        // Emit decoupled event for HUD toast, audio, and future scoring/objectives
        game?.events?.emit('valve:activated', {
            valve,
            source,
            pressureRelief: valve.pressureRelief,
            tempRelief: valve.tempRelief,
            activationCount: this.activationCount,
            cyclePos: cyclePos === 0 ? this.reversalInterval : cyclePos,
        });

        // Warn when the NEXT activation will trigger a conveyor reversal
        if (this.reversalEnabled !== false && cyclePos === this.reversalInterval - 1) {
            game?.events?.emit('reversal:warning', {
                nextActivation: this.activationCount + 1,
                remaining: 1,
            });
        }

        // Every 3rd successful activation reverses all adjacent conveyor lanes
        if (this.reversalEnabled !== false && cyclePos === 0) {
            const reversedLanes = [];
            const cs = game?.conveyorSystem;
            if (cs && Array.isArray(valve.adjacentLanes)) {
                for (const laneId of valve.adjacentLanes) {
                    const current = cs.getState(laneId);
                    const next = current === 'REVERSE' ? 'FORWARD' : 'REVERSE';
                    cs.setLaneState(laneId, next, game, 'reversal');
                    reversedLanes.push({ id: laneId, from: current, to: next });
                }
            }
            this.reversalCount += 1;
            this.reversalFlashTimer = 2.4;
            this.lastReversedLanes = reversedLanes.map((l) => l.id);
            game?.camera?.addShake(0.28);
            game?.events?.emit('reversal:triggered', {
                valve,
                activationCount: this.activationCount,
                reversalCount: this.reversalCount,
                reversedLanes,
            });
        }

        this._syncState(game?.state);
        return true;
    }

    update(dt, game) {
        this._time += dt;
        if (this.reversalFlashTimer > 0) {
            this.reversalFlashTimer = Math.max(0, this.reversalFlashTimer - dt);
        }
        const input = game.input;
        const player = game.playerSystem?.player;
        const vessel = game.state.autoclave;

        // 1. Proximity & mouse hover detection
        let closest = null;
        let closestDist = Infinity;
        if (player) {
            for (const v of this.valves) {
                const d = Math.hypot(player.x - v.x, player.y - v.y);
                if (d <= v.proximityRadius && d < closestDist) {
                    closest = v;
                    closestDist = d;
                }
            }
        }
        this._nearbyValve = closest;

        let hovered = null;
        if (input.pointer?.inside) {
            for (const v of this.valves) {
                const d = Math.hypot(input.pointer.x - v.x, input.pointer.y - v.y);
                if (d <= v.clickRadius) {
                    hovered = v;
                    break;
                }
            }
        }
        this._hoveredValve = hovered;

        // 2. Keyboard activation (E / F when near a valve)
        if (closest && input.wasPressed(CONFIG.KEYS.INTERACT)) {
            if (closest.state === 'READY') {
                this.activateValve(closest, game, 'keyboard');
            } else {
                game.events?.emit('valve:cooldown', { valve: closest });
            }
        }

        // 3. Mouse click activation (when hovering a valve)
        if (hovered && input.pointer.justPressed) {
            if (closest && hovered.id === closest.id) {
                if (hovered.state === 'READY') {
                    this.activateValve(hovered, game, 'mouse');
                } else {
                    game.events?.emit('valve:cooldown', { valve: hovered });
                }
            } else {
                game.events?.emit('player:outOfRange', { fixture: { id: hovered.id, label: hovered.label } });
            }
        }

        // 4. Advance valve rotation, pressure relief, steam jets, and cooldowns
        for (const v of this.valves) {
            if (v.flash > 0) v.flash = Math.max(0, v.flash - dt);

            if (v.state === 'VENTING') {
                v.ventTimer -= dt;
                // Smoothly relieve chamber pressure & temperature over vent duration
                const pStep = (v.pressureRelief / v.ventDuration) * dt;
                const tStep = (v.tempRelief / v.ventDuration) * dt;
                vessel.pressure = Math.max(1.0, vessel.pressure - pStep);
                vessel.temperature = Math.max(24, vessel.temperature - tStep);

                // Keep wheel spinning smoothly while pressurized steam escapes
                v.angularVelocity = damp(v.angularVelocity, 6.2, 5.5, dt);
                v.angle += v.angularVelocity * dt;

                // Continuous directional steam jet emission
                v.puffTimer += dt;
                if (v.puffTimer >= 0.032 && this._steamJets.length < 110) {
                    v.puffTimer = 0;
                    this._emitSteamBurst(v, 2);
                }

                if (v.ventTimer <= 0) {
                    v.state = 'COOLDOWN';
                    v.cooldownTimer = v.cooldownDuration;
                    v.ventTimer = 0;
                    // Reverse wheel slightly as it snaps shut
                    v.angularVelocity = -5.4;
                }
            } else if (v.state === 'COOLDOWN') {
                v.cooldownTimer -= dt;
                // Smoothly spin back down to idle closed position
                v.angularVelocity = damp(v.angularVelocity, 0, 5.0, dt);
                v.angle += v.angularVelocity * dt;

                if (v.cooldownTimer <= 0) {
                    v.state = 'READY';
                    v.cooldownTimer = 0;
                    v.flash = 0.4;
                    game.events?.emit('valve:ready', { valve: v });
                }
            } else {
                // Gentle idle rattle when chamber pressure runs high
                const pressureRatio = vessel.pressure / (vessel.maxPressure || 12);
                if (pressureRatio > 0.72) {
                    v.angle += Math.sin(this._time * 28 + v.x) * 0.015 * pressureRatio;
                }
                v.angularVelocity = damp(v.angularVelocity, 0, 8, dt);
                v.angle += v.angularVelocity * dt;
            }
        }

        // 5. Update active steam jet puffs
        for (let i = this._steamJets.length - 1; i >= 0; i -= 1) {
            const p = this._steamJets[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                this._steamJets.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.28, dt);
            p.vy *= Math.pow(0.55, dt);
            p.r += p.grow * dt;
        }

        this._syncState(game.state);
    }

    _syncState(state) {
        if (!state?.valves) return;
        const cycleProgress = this.activationCount % this.reversalInterval;
        state.valves.ready = this.readyCount;
        state.valves.total = this.valves.length;
        state.valves.venting = this.valves.some((v) => v.state === 'VENTING');
        state.valves.activations = this.activationCount;
        state.valves.cycleProgress = cycleProgress;
        state.valves.reversalInterval = this.reversalInterval;
        state.valves.reversalArmed = cycleProgress === this.reversalInterval - 1;
        state.valves.reversalFlash = this.reversalFlashTimer;
        state.valves.reversalCount = this.reversalCount;
    }

    _emitSteamBurst(valve, count) {
        for (let i = 0; i < count; i += 1) {
            const spread = (Math.random() - 0.5) * 0.55;
            const angle = -Math.PI / 2 + valve.jetDir * 0.35 + spread;
            const speed = 115 + Math.random() * 110;
            this._steamJets.push({
                x: valve.x + (Math.random() - 0.5) * 8,
                y: valve.y - 12,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                r: 4.5 + Math.random() * 4.5,
                grow: 24 + Math.random() * 18,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.45,
                tint: valve.color,
            });
        }
    }

    render(renderer, game) {
        const ctx = renderer.ctx;
        const onMenu = game.state.mode === 'menu';
        const time = this._time;
        const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);

        // 1. Render active pressurized steam jets behind/around wheels
        ctx.save();
        for (const p of this._steamJets) {
            const ratio = clamp(p.life / p.maxLife, 0, 1);
            const alpha = (1 - ratio) * 0.52;
            const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);
            if (p.tint === 'cyan') {
                grad.addColorStop(0, `rgba(186, 230, 253, ${alpha.toFixed(3)})`);
                grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
            } else {
                grad.addColorStop(0, `rgba(241, 245, 249, ${alpha.toFixed(3)})`);
                grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // 2. Render each valve assembly
        for (const v of this.valves) {
            const isNear = !onMenu && this._nearbyValve?.id === v.id;
            const isHover = !onMenu && this._hoveredValve?.id === v.id;

            ctx.save();
            ctx.translate(v.x, v.y);

            // Pipe mounting flange collar behind valve wheel
            ctx.fillStyle = '#1e2634';
            ctx.strokeStyle = '#526077';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, v.radius + 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Corner mounting bolts
            ctx.fillStyle = '#b87333';
            for (let i = 0; i < 4; i += 1) {
                const a = (Math.PI / 2) * i + Math.PI / 4;
                ctx.beginPath();
                ctx.arc(Math.cos(a) * (v.radius + 3), Math.sin(a) * (v.radius + 3), 2.2, 0, Math.PI * 2);
                ctx.fill();
            }

            // Radial state ring (READY pulse, VENTING sweep, COOLDOWN countdown arc)
            const ringR = v.radius + 13;
            ctx.lineWidth = isNear || isHover ? 3.5 : 2.6;
            if (v.state === 'READY') {
                const baseAlpha = isNear ? 0.72 + pulse * 0.25 : isHover ? 0.65 : 0.28 + pulse * 0.14;
                ctx.strokeStyle =
                    v.color === 'cyan'
                        ? `rgba(56, 189, 248, ${baseAlpha.toFixed(3)})`
                        : `rgba(245, 158, 11, ${baseAlpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(0, 0, ringR, 0, Math.PI * 2);
                ctx.stroke();
            } else if (v.state === 'VENTING') {
                const frac = clamp(v.ventTimer / v.ventDuration, 0, 1);
                ctx.strokeStyle = v.color === 'cyan' ? '#7dd3fc' : '#fde047';
                ctx.beginPath();
                ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
                ctx.stroke();
            } else {
                // Track
                ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
                ctx.beginPath();
                ctx.arc(0, 0, ringR, 0, Math.PI * 2);
                ctx.stroke();
                // Remaining cooldown arc
                const readyFrac = clamp(1 - v.cooldownTimer / v.cooldownDuration, 0, 1);
                ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
                ctx.beginPath();
                ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * readyFrac);
                ctx.stroke();
            }

            // Rotating industrial handwheel
            ctx.save();
            ctx.rotate(v.angle);

            // Outer wheel shadow
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(0, 2, v.radius - 2, 0, Math.PI * 2);
            ctx.stroke();

            // 6 spokes
            ctx.strokeStyle = v.state === 'COOLDOWN' ? '#475569' : v.wheelColor;
            ctx.lineWidth = 4;
            for (let i = 0; i < 6; i += 1) {
                const a = (Math.PI / 3) * i;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(a) * (v.radius - 2), Math.sin(a) * (v.radius - 2));
                ctx.stroke();
            }

            // Main wheel rim
            ctx.strokeStyle =
                v.flash > 0
                    ? '#fef08a'
                    : v.state === 'COOLDOWN'
                      ? '#64748b'
                      : v.wheelColor;
            ctx.lineWidth = 6.5;
            ctx.beginPath();
            ctx.arc(0, 0, v.radius - 2, 0, Math.PI * 2);
            ctx.stroke();

            // Specular highlight arc on rim
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, v.radius - 0.5, -Math.PI * 0.8, -Math.PI * 0.25);
            ctx.stroke();

            // Brass center spindle nut
            ctx.fillStyle = '#c88d55';
            ctx.strokeStyle = '#1e1610';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // Status LED indicator dot below valve
            const ledColor =
                v.state === 'READY'
                    ? '#22c55e'
                    : v.state === 'VENTING'
                      ? '#fde047'
                      : '#ef4444';
            ctx.fillStyle = ledColor;
            ctx.beginPath();
            ctx.arc(0, v.radius + 20, 3.2, 0, Math.PI * 2);
            ctx.fill();

            // Compact valve label / cooldown numeric readout
            ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const subLabel =
                v.state === 'COOLDOWN'
                    ? `${v.cooldownTimer.toFixed(1)}s`
                    : v.state === 'VENTING'
                      ? 'VENTING'
                      : v.label;
            ctx.fillStyle =
                v.state === 'COOLDOWN'
                    ? '#fca5a5'
                    : v.state === 'VENTING'
                      ? '#fef08a'
                      : '#cbd5e1';
            ctx.fillText(subLabel, 0, v.radius + 32);

            // Floating proximity prompt badge
            if (isNear) {
                const floatY = -v.radius - 26 + Math.sin(time * 4.5) * 2;
                const willReverse =
                    v.state === 'READY' &&
                    this.activationCount % this.reversalInterval === this.reversalInterval - 1;
                const promptText =
                    v.state === 'READY'
                        ? willReverse
                            ? `⚠ [E / CLICK] VENT — REVERSES ${v.adjacentLanes.join('+')}`
                            : `[E / CLICK] VENT -${v.pressureRelief.toFixed(1)} atm`
                        : v.state === 'VENTING'
                          ? 'RELEASING STEAM...'
                          : `COOLING ${v.cooldownTimer.toFixed(1)}s`;
                ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
                const tw = ctx.measureText(promptText).width + 18;
                ctx.fillStyle = willReverse
                    ? 'rgba(127, 29, 29, 0.92)'
                    : 'rgba(10, 14, 22, 0.92)';
                ctx.strokeStyle = willReverse
                    ? '#f87171'
                    : v.state === 'READY'
                        ? v.color === 'cyan'
                            ? '#38bdf8'
                            : '#f59e0b'
                        : '#64748b';
                ctx.lineWidth = 1.25;
                ctx.beginPath();
                ctx.roundRect(-tw / 2, floatY - 11, tw, 22, 5);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = willReverse ? '#fee2e2' : v.state === 'READY' ? '#e6edf7' : '#cbd5e1';
                ctx.fillText(promptText, 0, floatY);
            }

            ctx.restore();
        }

        // 3. Reversal warning / active banner above chamber when armed (2/3) or triggered
        if (!onMenu && (this.reversalFlashTimer > 0 || this.activationCount % this.reversalInterval === this.reversalInterval - 1)) {
            const isTriggered = this.reversalFlashTimer > 0;
            const blink = 0.65 + 0.35 * Math.sin(time * 9);
            const bannerText = isTriggered
                ? `CONVEYOR REVERSAL! (${this.lastReversedLanes.join(', ').toUpperCase()})`
                : 'WARNING: NEXT VALVE ACTIVATION REVERSES ADJACENT CONVEYORS';
            ctx.save();
            ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
            const bw = ctx.measureText(bannerText).width + 26;
            const bx = 640 - bw / 2;
            const by = 122;
            ctx.fillStyle = isTriggered
                ? `rgba(127, 29, 29, ${(0.88 * blink).toFixed(3)})`
                : 'rgba(120, 53, 15, 0.88)';
            ctx.strokeStyle = isTriggered ? '#f87171' : '#fbbf24';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 24, 5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(bannerText, 640, by + 12);
            ctx.restore();
        }
    }
}
