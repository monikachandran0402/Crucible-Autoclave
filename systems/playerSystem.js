import { CONFIG } from '../engine/config.js';
import { clamp, damp } from '../engine/animation.js';

/**
 * Playable Foundry Operator controller.
 * - Damped 8-way keyboard movement (WASD / Arrows) + steam-boost dash (Shift / Space)
 * - Solid circle-vs-AABB and circle-vs-circle collision boundaries
 * - Keyboard (E / F) and mouse (hover highlight + click) interactions
 * - Proximity-based diegetic interaction rings and floating prompts
 */
export class PlayerSystem {
    constructor() {
        this.player = null;
        this._trail = [];
        this._steamPuffs = [];
        this._fixtures = [];
        this._boxColliders = [];
        this._circleColliders = [];
        this._walkPhase = 0;
        this._dashCooldown = 0;
        this._dashTimer = 0;
        this._staminaDelay = 0;
        this._interactFlash = 0;
        this._puffTimer = 0;
        this._nearbyFixture = null;
        this._hoveredFixture = null;
    }

    init(game) {
        this._events = game.events;

        // Interactive foundry stations with proximity radii & click hit radii
        this._fixtures = [
            {
                id: 'furnace-a',
                label: 'FURNACE A',
                action: 'STOKER CHECK',
                x: 152,
                y: 472,
                radius: 122,
                clickRadius: 96,
                color: 'amber',
            },
            {
                id: 'furnace-b',
                label: 'FURNACE B',
                action: 'STOKER CHECK',
                x: 1128,
                y: 472,
                radius: 122,
                clickRadius: 96,
                color: 'amber',
            },
            {
                id: 'autoclave-core',
                label: 'AUTOCLAVE CORE',
                action: 'CALIBRATE',
                x: 640,
                y: 500,
                radius: 118,
                clickRadius: 115,
                color: 'cyan',
            },
            {
                id: 'conveyor-l',
                label: 'LEFT CONVEYOR',
                action: 'INSPECT BELT',
                x: 332,
                y: 534,
                radius: 88,
                clickRadius: 68,
                color: 'amber',
            },
            {
                id: 'conveyor-r',
                label: 'RIGHT CONVEYOR',
                action: 'INSPECT BELT',
                x: 948,
                y: 534,
                radius: 88,
                clickRadius: 68,
                color: 'amber',
            },
        ];

        // Solid obstacle collision boundaries matching the foundry architecture
        this._boxColliders = [
            // Twin cast-iron smelting furnace housings
            { id: 'furnace-left', x: 54, y: 198, w: 196, h: 256 },
            { id: 'furnace-right', x: 1030, y: 198, w: 196, h: 256 },
            // Lower molten metal troughs (flanking left & right trenches)
            { id: 'trough-left', x: 22, y: 594, w: 424, h: 68 },
            { id: 'trough-right', x: 834, y: 594, w: 424, h: 68 },
        ];

        // Central Crucible Autoclave circular vessel collider
        this._circleColliders = [
            { id: 'autoclave-vessel', x: 640, y: 360, radius: 132 },
        ];

        this._spawn(game, game.currentLevel);
    }

    reset(game, level) {
        this._trail = [];
        this._steamPuffs = [];
        this._walkPhase = 0;
        this._dashCooldown = 0;
        this._dashTimer = 0;
        this._staminaDelay = 0;
        this._interactFlash = 0;
        this._puffTimer = 0;
        this._nearbyFixture = null;
        this._hoveredFixture = null;
        this._spawn(game, level);
        this._syncState(game.state);
    }

    _spawn(game, level) {
        const spawn = level?.spawn ?? CONFIG.PLAYER.SPAWN;
        this.player = {
            id: 'player',
            type: 'player',
            active: true,
            static: true, // PlayerSystem integrates its own damped physics & colliders
            clampToBounds: false,
            x: spawn.x,
            y: spawn.y,
            vx: 0,
            vy: 0,
            radius: CONFIG.PLAYER.RADIUS,
            facingAngle: -Math.PI / 2,
            facingDir: 1,
            health: CONFIG.PLAYER.MAX_HEALTH,
            maxHealth: CONFIG.PLAYER.MAX_HEALTH,
            stamina: CONFIG.PLAYER.MAX_STAMINA,
            maxStamina: CONFIG.PLAYER.MAX_STAMINA,
            invulnTimer: 0,
            nearbyFixture: null,
        };

        this._resolveCollisions(this.player);

        if (game.entitySystem) {
            game.entitySystem.remove('player');
            game.entitySystem.add(this.player);
        }
    }

    get position() {
        return this.player
            ? { x: this.player.x, y: this.player.y }
            : { x: CONFIG.CANVAS_WIDTH / 2, y: 500 };
    }

    get isDashing() {
        return this._dashTimer > 0;
    }

    takeDamage(amount, game) {
        const p = this.player;
        if (!p || p.invulnTimer > 0 || amount <= 0) return false;
        p.health = clamp(p.health - amount, 0, p.maxHealth);
        p.invulnTimer = CONFIG.PLAYER.INVULN_DURATION;
        game?.camera?.addShake(0.32);
        game?.events?.emit('player:damaged', { amount, health: p.health });
        return true;
    }

    heal(amount, game) {
        const p = this.player;
        if (!p || amount <= 0) return;
        p.health = clamp(p.health + amount, 0, p.maxHealth);
        game?.events?.emit('player:healed', { amount, health: p.health });
    }

    /**
     * Resolves outer deck bounds plus solid AABB and circular foundry colliders.
     * Mutates `entity.x` / `entity.y` and zeroes velocity along blocked normals.
     */
    _resolveCollisions(entity) {
        const bounds = CONFIG.PLAYER.BOUNDS;
        const r = entity.radius;

        // 1. Outer playable foundry deck boundaries
        if (entity.x - r < bounds.minX) {
            entity.x = bounds.minX + r;
            if (entity.vx < 0) entity.vx = 0;
        } else if (entity.x + r > bounds.maxX) {
            entity.x = bounds.maxX - r;
            if (entity.vx > 0) entity.vx = 0;
        }

        if (entity.y - r < bounds.minY) {
            entity.y = bounds.minY + r;
            if (entity.vy < 0) entity.vy = 0;
        } else if (entity.y + r > bounds.maxY) {
            entity.y = bounds.maxY - r;
            if (entity.vy > 0) entity.vy = 0;
        }

        // 2. Circle-vs-AABB resolution (furnace housings & molten trenches)
        for (const box of this._boxColliders) {
            const nearestX = clamp(entity.x, box.x, box.x + box.w);
            const nearestY = clamp(entity.y, box.y, box.y + box.h);
            const dx = entity.x - nearestX;
            const dy = entity.y - nearestY;
            const distSq = dx * dx + dy * dy;

            if (distSq < r * r) {
                const dist = Math.sqrt(distSq);
                if (dist > 0.0001) {
                    const overlap = r - dist;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    entity.x += nx * overlap;
                    entity.y += ny * overlap;
                    const vn = entity.vx * nx + entity.vy * ny;
                    if (vn < 0) {
                        entity.vx -= vn * nx;
                        entity.vy -= vn * ny;
                    }
                } else {
                    // Fallback when center is inside AABB: push out toward top face
                    entity.y = box.y - r;
                    if (entity.vy > 0) entity.vy = 0;
                }
            }
        }

        // 3. Circle-vs-Circle resolution (central Crucible Autoclave vessel)
        for (const circ of this._circleColliders) {
            const dx = entity.x - circ.x;
            const dy = entity.y - circ.y;
            const minDist = r + circ.radius;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq);
                const nx = dist > 0.0001 ? dx / dist : 0;
                const ny = dist > 0.0001 ? dy / dist : 1;
                const overlap = minDist - dist;
                entity.x += nx * overlap;
                entity.y += ny * overlap;
                const vn = entity.vx * nx + entity.vy * ny;
                if (vn < 0) {
                    entity.vx -= vn * nx;
                    entity.vy -= vn * ny;
                }
            }
        }
    }

    _triggerInteraction(fixture, game, source = 'keyboard') {
        this._interactFlash = 0.55;
        game.triggerPulse?.(fixture.x, fixture.y, fixture.color);
        game.events?.emit('player:interact', {
            fixture,
            player: this.player,
            source,
        });
    }

    update(dt, game) {
        const p = this.player;
        if (!p || !p.active) return;

        const cfg = CONFIG.PLAYER;
        const input = game.input;

        // Tick timers
        if (this._dashCooldown > 0) this._dashCooldown = Math.max(0, this._dashCooldown - dt);
        if (this._staminaDelay > 0) this._staminaDelay = Math.max(0, this._staminaDelay - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
        if (this._interactFlash > 0) this._interactFlash = Math.max(0, this._interactFlash - dt);

        const move = input.getMoveVector();
        const hasMove = Math.hypot(move.x, move.y) > 0.05;

        // Steam-boost dash trigger
        const dashPressed = input.wasPressed(CONFIG.KEYS.DASH);
        if (
            dashPressed &&
            this._dashCooldown <= 0 &&
            this._dashTimer <= 0 &&
            p.stamina >= cfg.DASH_COST
        ) {
            const dx = hasMove ? move.x : Math.cos(p.facingAngle);
            const dy = hasMove ? move.y : Math.sin(p.facingAngle);
            const len = Math.hypot(dx, dy) || 1;
            p.vx = (dx / len) * cfg.DASH_SPEED;
            p.vy = (dy / len) * cfg.DASH_SPEED;
            p.stamina = Math.max(0, p.stamina - cfg.DASH_COST);
            this._dashTimer = cfg.DASH_DURATION;
            this._dashCooldown = cfg.DASH_COOLDOWN;
            this._staminaDelay = cfg.STAMINA_REGEN_DELAY;

            game.camera?.addShake(0.14);
            this._emitDashBurst(p.x, p.y, -dx / len, -dy / len);
            game.events?.emit('player:dash', { x: p.x, y: p.y });
        }

        // Velocity integration (damped acceleration vs dash glide)
        if (this._dashTimer > 0) {
            this._dashTimer = Math.max(0, this._dashTimer - dt);
            this._trail.push({
                x: p.x,
                y: p.y,
                alpha: 0.42,
                facingDir: p.facingDir,
            });
            if (this._trail.length > 10) this._trail.shift();
        } else {
            const targetVx = move.x * cfg.MOVE_SPEED;
            const targetVy = move.y * cfg.MOVE_SPEED;
            const accel = hasMove ? cfg.ACCEL : cfg.FRICTION;
            p.vx = damp(p.vx, targetVx, accel, dt);
            p.vy = damp(p.vy, targetVy, accel, dt);
        }

        // Move & resolve foundry collision boundaries
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        this._resolveCollisions(p);

        // Facing angle (movement direction when walking, smooth cursor look when idle)
        const speed = Math.hypot(p.vx, p.vy);
        if (hasMove) {
            p.facingAngle = Math.atan2(move.y, move.x);
            if (Math.abs(move.x) > 0.1) p.facingDir = move.x >= 0 ? 1 : -1;
        } else if (input.pointer?.inside) {
            p.facingAngle = Math.atan2(input.pointer.y - p.y, input.pointer.x - p.x);
            p.facingDir = input.pointer.x >= p.x ? 1 : -1;
        }

        // Walk cycle phase scaled smoothly by actual movement speed
        if (speed > 18) {
            this._walkPhase += (speed / cfg.MOVE_SPEED) * dt * 11.5;
        } else {
            this._walkPhase = damp(this._walkPhase, 0, 6, dt);
        }

        // Regenerate stamina smoothly after short delay
        if (this._staminaDelay <= 0 && this._dashTimer <= 0 && p.stamina < p.maxStamina) {
            p.stamina = Math.min(p.maxStamina, p.stamina + cfg.STAMINA_REGEN * dt);
        }

        // Ambient backpack steam wisp puffs
        this._puffTimer += dt;
        const puffInterval = this._dashTimer > 0 ? 0.025 : speed > 40 ? 0.12 : 0.28;
        if (this._puffTimer >= puffInterval && this._steamPuffs.length < 36) {
            this._puffTimer = 0;
            this._steamPuffs.push({
                x: p.x - p.facingDir * 10 + (Math.random() - 0.5) * 4,
                y: p.y - 26,
                vx: -p.vx * 0.12 + (Math.random() - 0.5) * 14,
                vy: -22 - Math.random() * 18,
                r: this._dashTimer > 0 ? 5.5 : 3.2,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.35,
                tint: this._dashTimer > 0 ? 'cyan' : 'white',
            });
        }

        // Fade ghost trail & update steam puffs
        for (let i = this._trail.length - 1; i >= 0; i -= 1) {
            this._trail[i].alpha -= dt * 2.1;
            if (this._trail[i].alpha <= 0) this._trail.splice(i, 1);
        }
        for (let i = this._steamPuffs.length - 1; i >= 0; i -= 1) {
            const puff = this._steamPuffs[i];
            puff.life += dt;
            if (puff.life >= puff.maxLife) {
                this._steamPuffs.splice(i, 1);
                continue;
            }
            puff.x += puff.vx * dt;
            puff.y += puff.vy * dt;
            puff.r += dt * 12;
        }

        // 1. Proximity detection relative to the player
        let closest = null;
        let closestDist = Infinity;
        for (const f of this._fixtures) {
            const d = Math.hypot(p.x - f.x, p.y - f.y);
            if (d <= f.radius && d < closestDist) {
                closest = f;
                closestDist = d;
            }
        }
        this._nearbyFixture = closest;
        p.nearbyFixture = closest ? closest.id : null;

        // 2. Mouse hover detection over interactive fixtures
        let hovered = null;
        if (input.pointer?.inside) {
            for (const f of this._fixtures) {
                const d = Math.hypot(input.pointer.x - f.x, input.pointer.y - f.y);
                if (d <= f.clickRadius) {
                    hovered = f;
                    break;
                }
            }
        }
        this._hoveredFixture = hovered;

        // 3. Keyboard interaction (E / F) when in proximity
        if (closest && input.wasPressed(CONFIG.KEYS.INTERACT)) {
            this._triggerInteraction(closest, game, 'keyboard');
        }

        // 4. Mouse click interaction when clicking a fixture (nearby)
        if (hovered && input.pointer.justPressed) {
            if (closest && hovered.id === closest.id) {
                this._triggerInteraction(hovered, game, 'mouse');
            } else {
                // Outside proximity: emit soft guidance hint via event
                game.events?.emit('player:outOfRange', { fixture: hovered });
            }
        }

        this._syncState(game.state);
    }

    _syncState(state) {
        const p = this.player;
        if (!state?.player || !p) return;
        state.player.x = p.x;
        state.player.y = p.y;
        state.player.health = p.health;
        state.player.maxHealth = p.maxHealth;
        state.player.stamina = p.stamina;
        state.player.maxStamina = p.maxStamina;
        state.player.dashing = this._dashTimer > 0;
        state.player.speed = Math.hypot(p.vx, p.vy);
        state.player.nearbyFixture = p.nearbyFixture;
    }

    _emitDashBurst(x, y, dirX, dirY) {
        for (let i = 0; i < 8; i += 1) {
            const spread = (Math.random() - 0.5) * 0.9;
            const speed = 55 + Math.random() * 85;
            const baseAngle = Math.atan2(dirY, dirX) + spread;
            this._steamPuffs.push({
                x: x + dirX * 8,
                y: y - 16,
                vx: Math.cos(baseAngle) * speed,
                vy: Math.sin(baseAngle) * speed - 12,
                r: 4 + Math.random() * 3,
                life: 0,
                maxLife: 0.35 + Math.random() * 0.25,
                tint: 'cyan',
            });
        }
    }

    render(renderer, game) {
        const p = this.player;
        if (!p || !p.active) return;
        const ctx = renderer.ctx;
        const onMenu = game.state.mode === 'menu';
        const time = game.state.renderTime;

        ctx.save();
        if (onMenu) ctx.globalAlpha = 0.72;

        // 0. Diegetic proximity / hover rings around interactive foundry stations
        if (!onMenu) {
            this._renderFixtureHighlights(ctx, time);
        }

        // 0b. Optional debug collision boundary wireframe (visible when F3 / ` enabled)
        if (game.state.debug) {
            this._renderDebugColliders(ctx);
        }

        // 1. Backpack & dash steam puffs
        for (const puff of this._steamPuffs) {
            const ratio = clamp(puff.life / puff.maxLife, 0, 1);
            const alpha = (1 - ratio) * (puff.tint === 'cyan' ? 0.42 : 0.25);
            ctx.fillStyle =
                puff.tint === 'cyan'
                    ? `rgba(125, 211, 252, ${alpha.toFixed(3)})`
                    : `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // 2. Dash afterimage silhouettes
        for (const ghost of this._trail) {
            ctx.save();
            ctx.globalAlpha *= ghost.alpha;
            ctx.translate(ghost.x, ghost.y);
            ctx.scale(ghost.facingDir, 1);
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.roundRect(-11, -38, 22, 34, 8);
            ctx.fill();
            ctx.restore();
        }

        // 3. Soft directional headlamp beam on foundry floor
        if (!onMenu) {
            ctx.save();
            ctx.translate(p.x, p.y - 26);
            ctx.rotate(p.facingAngle);
            const beam = ctx.createLinearGradient(0, 0, 118, 0);
            beam.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
            beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = beam;
            ctx.beginPath();
            ctx.moveTo(8, -5);
            ctx.lineTo(118, -32);
            ctx.lineTo(118, 32);
            ctx.lineTo(8, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // 4. Grounded elliptical contact shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 4, 17, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 5. Diegetic stamina arc beneath feet (visible while draining/recharging)
        if (!onMenu && p.stamina < p.maxStamina - 0.5) {
            const ratio = clamp(p.stamina / p.maxStamina, 0, 1);
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y + 4, 24, 9.5, 0, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = ratio > 0.25 ? '#38bdf8' : '#f59e0b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.ellipse(
                p.x,
                p.y + 4,
                24,
                9.5,
                0,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * ratio
            );
            ctx.stroke();
        }

        // 6. Procedural Foundry Operator sprite
        const speed = Math.hypot(p.vx, p.vy);
        const bob =
            speed > 18
                ? Math.abs(Math.sin(this._walkPhase)) * 3.5
                : Math.sin(time * 2.6) * 1.1;
        const swing = speed > 18 ? Math.sin(this._walkPhase) * 6.5 : 0;
        const hitBlink = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;

        ctx.save();
        ctx.translate(p.x, p.y - bob);
        ctx.scale(p.facingDir, 1);
        if (hitBlink) ctx.globalAlpha *= 0.45;

        // Steam-pack dual pressurized canisters on back
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-16, -34, 9, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-15, -36, 7, 4);

        // Armored boots (animated walk stride)
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-8 - swing * 0.65, -8, 8, 9, 2);
        ctx.roundRect(1 + swing * 0.65, -8, 8, 9, 2);
        ctx.fill();

        // Heavy thermal torso jacket
        const torsoGrad = ctx.createLinearGradient(-11, -30, 11, -8);
        torsoGrad.addColorStop(0, '#475569');
        torsoGrad.addColorStop(0.55, '#2b3648');
        torsoGrad.addColorStop(1, '#18202c');
        ctx.fillStyle = torsoGrad;
        ctx.beginPath();
        ctx.roundRect(-10, -28, 20, 22, 6);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // High-vis amber chest harness stripe
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-9, -20, 18, 4);

        // Brass shoulder pauldron
        ctx.fillStyle = '#b87333';
        ctx.beginPath();
        ctx.arc(0, -24, 5.5, Math.PI, 0);
        ctx.fill();

        // Welding / autoclave helmet dome
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, -37, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Glowing cyan visor slit
        ctx.fillStyle = this._dashTimer > 0 ? '#fde047' : '#38bdf8';
        ctx.beginPath();
        ctx.roundRect(1, -41, 9.5, 6.5, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.fillRect(4, -39.5, 4, 2);

        // Orange headlamp indicator
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(-5, -45, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // 7. Floating proximity interaction prompt above the player
        if (!onMenu && this._nearbyFixture) {
            const f = this._nearbyFixture;
            const floatY = p.y - 64 + Math.sin(time * 4.2) * 2.5;
            const text = `[E / CLICK] ${f.action}: ${f.label}`;
            ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
            const tw = ctx.measureText(text).width + 20;
            const flash = this._interactFlash > 0;
            ctx.fillStyle = flash
                ? 'rgba(245, 158, 11, 0.94)'
                : 'rgba(10, 14, 22, 0.9)';
            ctx.strokeStyle = flash
                ? '#fef08a'
                : f.color === 'cyan'
                  ? 'rgba(56, 189, 248, 0.85)'
                  : 'rgba(245, 158, 11, 0.85)';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.roundRect(p.x - tw / 2, floatY - 12, tw, 24, 5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = flash ? '#090b0f' : '#e6edf7';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, p.x, floatY);
        }

        ctx.restore();
    }

    _renderFixtureHighlights(ctx, time) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.8);
        for (const f of this._fixtures) {
            const isNear = this._nearbyFixture?.id === f.id;
            const isHover = this._hoveredFixture?.id === f.id;
            if (!isNear && !isHover) continue;

            const ringColor =
                f.color === 'cyan'
                    ? `rgba(56, 189, 248, ${(isNear ? 0.5 + pulse * 0.25 : 0.35).toFixed(3)})`
                    : `rgba(245, 158, 11, ${(isNear ? 0.5 + pulse * 0.25 : 0.35).toFixed(3)})`;

            ctx.save();
            ctx.strokeStyle = ringColor;
            ctx.lineWidth = isNear ? 2.2 : 1.5;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.ellipse(f.x, f.y, 44 + pulse * 5, 18 + pulse * 2.5, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Subtle out-of-range label when hovering far away
            if (isHover && !isNear) {
                ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
                ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
                ctx.textAlign = 'center';
                ctx.fillText(`MOVE CLOSER: ${f.label}`, f.x, f.y - 26);
            }
            ctx.restore();
        }
    }

    _renderDebugColliders(ctx) {
        const b = CONFIG.PLAYER.BOUNDS;
        ctx.save();
        // Outer walkable deck boundary
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
        ctx.setLineDash([]);

        // Solid AABB obstacle colliders
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.7)';
        ctx.fillStyle = 'rgba(248, 113, 113, 0.08)';
        for (const box of this._boxColliders) {
            ctx.fillRect(box.x, box.y, box.w, box.h);
            ctx.strokeRect(box.x, box.y, box.w, box.h);
        }

        // Solid circular vessel collider
        for (const circ of this._circleColliders) {
            ctx.beginPath();
            ctx.arc(circ.x, circ.y, circ.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // Player collider circle
        if (this.player) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.beginPath();
            ctx.arc(this.player.x, this.player.y, this.player.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}
