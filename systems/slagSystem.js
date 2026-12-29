import { clamp } from '../engine/animation.js';

/**
 * Foundry Slag Hazard System (Phase 11).
 *
 * Lifecycle per slag hazard:
 *   MOLTEN     — high heat damage + knockback + spark burst + bubbling glow
 *   COOLING    — moderate heat damage + gentle pushback + pulsing crust
 *   SOLIDIFIED — hard obstacle collider that pushes player back; can be
 *                chipped/cleared when nearby (E / Click) or auto-crumbles
 *
 * Includes marked dangerous conveyor drop zones over the intake & discharge lanes.
 */
export const SLAG_STATES = Object.freeze({
    MOLTEN: 'MOLTEN',
    COOLING: 'COOLING',
    SOLIDIFIED: 'SOLIDIFIED',
});

export class SlagSystem {
    constructor() {
        this.hazards = [];
        this.dangerZones = [];
        this._sparks = [];
        this._spawnTimer = 2.8;
        this._nextId = 1;
        this._time = 0;
        this._nearbySolid = null;
    }

    init(game) {
        this._setupZones();
        this._configureLevel(game.currentLevel, game);
    }

    reset(game, level) {
        this._setupZones();
        this._time = 0;
        this._nearbySolid = null;
        this._configureLevel(level, game);
    }

    _configureLevel(level, game) {
        this.hazards = [];
        this._sparks = [];
        this.enabled = level?.slagEnabled !== false;
        this._spawnInterval = level?.slagSpawnInterval ?? 6.2;
        this._maxHazards = level?.slagMaxHazards ?? 6;
        this._spawnTimer = Math.min(2.6, this._spawnInterval * 0.5);

        if (this.enabled) {
            const initial = level?.initialHazards ?? 2;
            const seeds = [
                { x: 242, y: 526, lane: 'intake', state: SLAG_STATES.MOLTEN },
                { x: 1038, y: 526, lane: 'discharge', state: SLAG_STATES.COOLING },
                { x: 204, y: 526, lane: 'intake', state: SLAG_STATES.COOLING },
                { x: 1072, y: 526, lane: 'discharge', state: SLAG_STATES.MOLTEN },
            ];
            for (let i = 0; i < Math.min(initial, seeds.length); i += 1) {
                const s = seeds[i];
                this._spawnHazard(s.x, s.y, s.lane, s.state, game);
            }
        }
        this._syncState(game.state);
    }

    _setupZones() {
        this.dangerZones = [
            {
                id: 'danger-intake',
                laneId: 'intake',
                label: 'SLAG DRIP • INTAKE',
                x: 186,
                y: 506,
                w: 112,
                h: 44,
                dropX: 242,
                dropY: 528,
            },
            {
                id: 'danger-discharge',
                laneId: 'discharge',
                label: 'SLAG DRIP • EXIT',
                x: 982,
                y: 506,
                w: 112,
                h: 44,
                dropX: 1038,
                dropY: 528,
            },
        ];
    }

    _spawnHazard(x, y, laneId = null, initialState = SLAG_STATES.MOLTEN, game = null) {
        const cap = this._maxHazards ?? 6;
        if (this.hazards.length >= cap) return null;

        const hazard = {
            id: `slag-${this._nextId++}`,
            x,
            y,
            laneId,
            radius: 22,
            state: initialState,
            timer:
                initialState === SLAG_STATES.MOLTEN
                    ? 5.5
                    : initialState === SLAG_STATES.COOLING
                      ? 5.0
                      : 8.5,
            maxTimer:
                initialState === SLAG_STATES.MOLTEN
                    ? 5.5
                    : initialState === SLAG_STATES.COOLING
                      ? 5.0
                      : 8.5,
            seed: Math.random() * 100,
            flash: 0.4,
        };

        this.hazards.push(hazard);
        this._emitSparks(x, y, 8, initialState === SLAG_STATES.MOLTEN ? 'hot' : 'warm');
        game?.events?.emit('slag:spawned', { hazard });
        return hazard;
    }

    get counts() {
        let molten = 0;
        let cooling = 0;
        let solidified = 0;
        for (const h of this.hazards) {
            if (h.state === SLAG_STATES.MOLTEN) molten += 1;
            else if (h.state === SLAG_STATES.COOLING) cooling += 1;
            else solidified += 1;
        }
        return { active: this.hazards.length, molten, cooling, solidified };
    }

    update(dt, game) {
        if (dt <= 0 || this.enabled === false) return;
        this._time += dt;

        const player = game.playerSystem?.player;
        const input = game.input;

        // 1. Periodic molten slag drip spawn inside dangerous conveyor zones
        this._spawnTimer -= dt;
        if (this._spawnTimer <= 0) {
            const baseInterval = this._spawnInterval ?? 6.2;
            this._spawnTimer = baseInterval + Math.random() * 2.4;
            const zone = this.dangerZones[Math.floor(Math.random() * this.dangerZones.length)];
            if (zone) {
                const offsetX = (Math.random() - 0.5) * 44;
                this._spawnHazard(zone.dropX + offsetX, zone.dropY, zone.laneId, SLAG_STATES.MOLTEN, game);
            }
        }

        // 2. Update hazard state transitions, conveyor drift & player collisions
        this._nearbySolid = null;
        for (let i = this.hazards.length - 1; i >= 0; i -= 1) {
            const h = this.hazards[i];
            if (h.flash > 0) h.flash = Math.max(0, h.flash - dt);

            // Drift slightly along active conveyor lane while not solidified
            if (h.laneId && h.state !== SLAG_STATES.SOLIDIFIED) {
                const dir = game.conveyorSystem?.getDirection?.(h.laneId) ?? 0;
                h.x += dir * 18 * dt;
                const zone = this.dangerZones.find((z) => z.laneId === h.laneId);
                if (zone) {
                    h.x = clamp(h.x, zone.x - 40, zone.x + zone.w + 40);
                }
            }

            // State progression: MOLTEN -> COOLING -> SOLIDIFIED -> auto-crumble
            h.timer -= dt;
            if (h.timer <= 0) {
                if (h.state === SLAG_STATES.MOLTEN) {
                    h.state = SLAG_STATES.COOLING;
                    h.maxTimer = 5.0;
                    h.timer = 5.0;
                    h.flash = 0.35;
                    game.events?.emit('slag:stateChange', { hazard: h, to: h.state });
                } else if (h.state === SLAG_STATES.COOLING) {
                    h.state = SLAG_STATES.SOLIDIFIED;
                    h.maxTimer = 8.5;
                    h.timer = 8.5;
                    h.flash = 0.35;
                    game.events?.emit('slag:stateChange', { hazard: h, to: h.state });
                } else {
                    // Crumble away after duration so lanes don't stay permanently blocked
                    this._emitSparks(h.x, h.y, 6, 'dust');
                    this.hazards.splice(i, 1);
                    continue;
                }
            }

            // Ambient hot sparks off molten slag
            if (h.state === SLAG_STATES.MOLTEN && Math.random() < dt * 2.6 && this._sparks.length < 70) {
                this._emitSparks(h.x, h.y, 1, 'hot');
            }

            // Player collision check
            if (player) {
                const dx = player.x - h.x;
                const dy = player.y - h.y;
                const dist = Math.hypot(dx, dy);
                const minDist = player.radius + h.radius;

                // Track nearby solidified slag for manual clearing
                if (h.state === SLAG_STATES.SOLIDIFIED && dist <= minDist + 46) {
                    this._nearbySolid = h;
                }

                if (dist < minDist) {
                    const nx = dist > 0.0001 ? dx / dist : 0;
                    const ny = dist > 0.0001 ? dy / dist : -1;
                    const overlap = minDist - dist;

                    if (h.state === SLAG_STATES.SOLIDIFIED) {
                        // Solid physical obstacle pushout
                        player.x += nx * overlap;
                        player.y += ny * overlap;
                        const vn = player.vx * nx + player.vy * ny;
                        if (vn < 0) {
                            player.vx -= vn * nx;
                            player.vy -= vn * ny;
                        }
                    } else if (h.state === SLAG_STATES.MOLTEN) {
                        // Burn damage + strong knockback impulse + sparks
                        player.x += nx * overlap;
                        player.y += ny * overlap;
                        player.vx = nx * 260;
                        player.vy = ny * 260;
                        const hurt = game.playerSystem?.takeDamage?.(14, game);
                        this._emitSparks(player.x, player.y, 10, 'hot');
                        if (hurt) {
                            game.events?.emit('slag:hit', { hazard: h, damage: 14, state: h.state });
                        }
                    } else {
                        // COOLING slag: lighter burn + moderate pushback
                        player.x += nx * overlap;
                        player.y += ny * overlap;
                        player.vx = nx * 165;
                        player.vy = ny * 165;
                        const hurt = game.playerSystem?.takeDamage?.(6, game);
                        this._emitSparks(player.x, player.y, 5, 'warm');
                        if (hurt) {
                            game.events?.emit('slag:hit', { hazard: h, damage: 6, state: h.state });
                        }
                    }
                }
            }
        }

        // 3. Allow clearing nearby solidified slag with E/F or mouse click
        if (this._nearbySolid) {
            const target = this._nearbySolid;
            const clicked =
                input?.pointer?.justPressed &&
                Math.hypot(input.pointer.x - target.x, input.pointer.y - target.y) <=
                    target.radius + 18;
            const pressed = input?.wasPressed?.(['KeyE', 'KeyF']);
            if (clicked || pressed) {
                const idx = this.hazards.indexOf(target);
                if (idx !== -1) {
                    this.hazards.splice(idx, 1);
                    this._emitSparks(target.x, target.y, 12, 'dust');
                    game.state.score = (game.state.score ?? 0) + 50;
                    game.camera?.addShake(0.12);
                    game.events?.emit('slag:cleared', { hazard: target, score: game.state.score });
                    this._nearbySolid = null;
                }
            }
        }

        // 4. Update spark particles
        for (let i = this._sparks.length - 1; i >= 0; i -= 1) {
            const sp = this._sparks[i];
            sp.life += dt;
            if (sp.life >= sp.maxLife) {
                this._sparks.splice(i, 1);
                continue;
            }
            sp.vy += 220 * dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
        }

        this._syncState(game.state);
    }

    _syncState(state) {
        if (!state?.slag) return;
        const c = this.counts;
        state.slag.active = c.active;
        state.slag.molten = c.molten;
        state.slag.cooling = c.cooling;
        state.slag.solidified = c.solidified;
    }

    _emitSparks(x, y, count, kind) {
        for (let i = 0; i < count; i += 1) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 45 + Math.random() * 115;
            this._sparks.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 45,
                size: kind === 'dust' ? 2.4 : 1.7,
                kind,
                life: 0,
                maxLife: 0.35 + Math.random() * 0.3,
            });
        }
    }

    render(renderer, game) {
        if (game.state.mode === 'menu' || this.enabled === false) return;
        const ctx = renderer.ctx;
        const pulse = 0.5 + 0.5 * Math.sin(this._time * 6.0);

        ctx.save();

        // 1. Dangerous conveyor drip zone warning markings
        for (const zone of this.dangerZones) {
            ctx.save();
            ctx.fillStyle = `rgba(239, 68, 68, ${(0.08 + pulse * 0.08).toFixed(3)})`;
            ctx.strokeStyle = `rgba(245, 158, 11, ${(0.45 + pulse * 0.35).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 5]);
            ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
            ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
            ctx.setLineDash([]);

            ctx.font = '700 8px "JetBrains Mono", Consolas, monospace';
            ctx.fillStyle = `rgba(253, 224, 71, ${(0.65 + pulse * 0.3).toFixed(3)})`;
            ctx.textAlign = 'center';
            ctx.fillText(`⚠ ${zone.label}`, zone.x + zone.w / 2, zone.y - 6);
            ctx.restore();
        }

        // 2. Render each slag hazard blob according to its state
        for (const h of this.hazards) {
            ctx.save();
            ctx.translate(h.x, h.y);

            if (h.state === SLAG_STATES.MOLTEN) {
                // Radiant molten warning halo
                const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, h.radius + 14);
                glow.addColorStop(0, `rgba(255, 220, 90, ${(0.45 + pulse * 0.25).toFixed(3)})`);
                glow.addColorStop(0.55, 'rgba(239, 68, 68, 0.35)');
                glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(0, 0, h.radius + 14, 0, Math.PI * 2);
                ctx.fill();

                // Bright liquid molten core
                const core = ctx.createRadialGradient(-4, -3, 2, 0, 0, h.radius);
                core.addColorStop(0, '#fef9c3');
                core.addColorStop(0.42, '#f97316');
                core.addColorStop(0.85, '#b91c1c');
                core.addColorStop(1, '#450a0a');
                ctx.fillStyle = core;
                ctx.beginPath();
                ctx.ellipse(0, 0, h.radius, h.radius * 0.7, 0, 0, Math.PI * 2);
                ctx.fill();
            } else if (h.state === SLAG_STATES.COOLING) {
                // Cooling cracked crust with pulsing inner embers
                ctx.fillStyle = '#3b1d18';
                ctx.strokeStyle = `rgba(249, 115, 22, ${(0.55 + pulse * 0.35).toFixed(3)})`;
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.ellipse(0, 0, h.radius, h.radius * 0.72, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Glowing hairline cracks
                ctx.strokeStyle = `rgba(251, 146, 60, ${(0.5 + pulse * 0.45).toFixed(3)})`;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(-10, -4);
                ctx.lineTo(0, 2);
                ctx.lineTo(11, -3);
                ctx.moveTo(0, 2);
                ctx.lineTo(3, 10);
                ctx.stroke();
            } else {
                // Solidified jagged rock obstacle
                ctx.fillStyle = '#262b33';
                ctx.strokeStyle = '#64748b';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(-h.radius, 4);
                ctx.lineTo(-h.radius * 0.6, -h.radius * 0.65);
                ctx.lineTo(2, -h.radius * 0.8);
                ctx.lineTo(h.radius * 0.78, -h.radius * 0.45);
                ctx.lineTo(h.radius, 5);
                ctx.lineTo(h.radius * 0.45, h.radius * 0.65);
                ctx.lineTo(-h.radius * 0.5, h.radius * 0.6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            // State progress ring / tag below hazard
            const frac = clamp(h.timer / h.maxTimer, 0, 1);
            ctx.font = '700 8px "JetBrains Mono", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle =
                h.state === SLAG_STATES.MOLTEN
                    ? '#fef08a'
                    : h.state === SLAG_STATES.COOLING
                      ? '#fdba74'
                      : '#cbd5e1';
            ctx.fillText(h.state, 0, -h.radius - 6);

            ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
            ctx.fillRect(-16, h.radius * 0.82, 32, 3);
            ctx.fillStyle =
                h.state === SLAG_STATES.MOLTEN
                    ? '#ef4444'
                    : h.state === SLAG_STATES.COOLING
                      ? '#f59e0b'
                      : '#94a3b8';
            ctx.fillRect(-16, h.radius * 0.82, 32 * frac, 3);

            // Clear prompt on nearby solidified slag
            if (this._nearbySolid?.id === h.id) {
                ctx.font = '700 9px "JetBrains Mono", Consolas, monospace';
                ctx.fillStyle = '#38bdf8';
                ctx.fillText('[E / CLICK] CLEAR +50', 0, h.radius + 14);
            }

            ctx.restore();
        }

        // 3. Render collision & drip sparks
        for (const sp of this._sparks) {
            const alpha = (1 - clamp(sp.life / sp.maxLife, 0, 1)) * 0.9;
            ctx.fillStyle =
                sp.kind === 'hot'
                    ? `rgba(255, 230, 110, ${alpha.toFixed(3)})`
                    : sp.kind === 'warm'
                      ? `rgba(249, 115, 22, ${alpha.toFixed(3)})`
                      : `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }
}
