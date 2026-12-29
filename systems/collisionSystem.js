import { CONFIG } from '../engine/config.js';
import { clamp } from '../engine/animation.js';

/**
 * Centralized Multi-Pass Collision System (Phase 12).
 * Enforces solid, non-tunneling collisions across:
 *   - Player ↔ deck bounds & static foundry machinery (furnaces, troughs, core, valve pedestals)
 *   - Player ↔ conveyor end bumpers & gentle belt drift
 *   - Player ↔ active moving sealed trays
 *   - Player ↔ solidified slag obstacles
 *   - Trays  ↔ solidified slag obstacles & minimum inter-tray spacing
 */
export class CollisionSystem {
    constructor() {
        this.boxObstacles = [];
        this.circleObstacles = [];
        this.lastContacts = 0;
        this._blockToastCooldown = 0;
        this._solverIterations = 2;
    }

    init(game) {
        this._buildStaticObstacles(game);
        this.lastContacts = 0;
        this._blockToastCooldown = 0;
    }

    reset(game, _level) {
        this._buildStaticObstacles(game);
        this.lastContacts = 0;
        this._blockToastCooldown = 0;
    }

    _buildStaticObstacles(game) {
        this.boxObstacles = [
            // Twin cast-iron smelting furnace housings
            { id: 'furnace-left', kind: 'machinery', x: 54, y: 198, w: 196, h: 256 },
            { id: 'furnace-right', kind: 'machinery', x: 1030, y: 198, w: 196, h: 256 },
            // Lower molten metal troughs
            { id: 'trough-left', kind: 'hazard-wall', x: 22, y: 594, w: 424, h: 68 },
            { id: 'trough-right', kind: 'hazard-wall', x: 834, y: 594, w: 424, h: 68 },
        ];

        this.circleObstacles = [
            // Central Crucible Autoclave vessel core
            { id: 'autoclave-vessel', kind: 'machinery', x: 640, y: 360, radius: 132 },
        ];

        // Add compact valve hub colliders so player slides cleanly around valve housings
        for (const v of game?.valveSystem?.valves ?? []) {
            this.circleObstacles.push({
                id: `valve-hub-${v.id}`,
                kind: 'valve',
                x: v.x,
                y: v.y,
                radius: 18,
            });
        }
    }

    /**
     * Resolves a circle entity against an AABB obstacle.
     * Returns true if a collision occurred.
     */
    resolveCircleAABB(entity, box) {
        const r = entity.radius ?? 16;
        const nearestX = clamp(entity.x, box.x, box.x + box.w);
        const nearestY = clamp(entity.y, box.y, box.y + box.h);
        const dx = entity.x - nearestX;
        const dy = entity.y - nearestY;
        const distSq = dx * dx + dy * dy;

        if (distSq >= r * r) return false;

        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = r - dist;
            entity.x += nx * overlap;
            entity.y += ny * overlap;
            const vn = (entity.vx ?? 0) * nx + (entity.vy ?? 0) * ny;
            if (vn < 0) {
                entity.vx -= vn * nx;
                entity.vy -= vn * ny;
            }
        } else {
            // Center inside AABB: push out along nearest edge
            const left = Math.abs(entity.x - box.x);
            const right = Math.abs(box.x + box.w - entity.x);
            const top = Math.abs(entity.y - box.y);
            const bottom = Math.abs(box.y + box.h - entity.y);
            const minEdge = Math.min(left, right, top, bottom);
            if (minEdge === top) {
                entity.y = box.y - r;
                if (entity.vy > 0) entity.vy = 0;
            } else if (minEdge === bottom) {
                entity.y = box.y + box.h + r;
                if (entity.vy < 0) entity.vy = 0;
            } else if (minEdge === left) {
                entity.x = box.x - r;
                if (entity.vx > 0) entity.vx = 0;
            } else {
                entity.x = box.x + box.w + r;
                if (entity.vx < 0) entity.vx = 0;
            }
        }
        return true;
    }

    /**
     * Resolves a circle entity against a static circular obstacle.
     * Returns true if a collision occurred.
     */
    resolveCircleCircle(entity, obstacle) {
        const r = entity.radius ?? 16;
        const dx = entity.x - obstacle.x;
        const dy = entity.y - obstacle.y;
        const minDist = r + obstacle.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq >= minDist * minDist) return false;

        const dist = Math.sqrt(distSq);
        const nx = dist > 0.0001 ? dx / dist : 0;
        const ny = dist > 0.0001 ? dy / dist : 1;
        const overlap = minDist - dist;
        entity.x += nx * overlap;
        entity.y += ny * overlap;

        const vn = (entity.vx ?? 0) * nx + (entity.vy ?? 0) * ny;
        if (vn < 0) {
            entity.vx -= vn * nx;
            entity.vy -= vn * ny;
        }
        return true;
    }

    update(dt, game) {
        if (this._blockToastCooldown > 0) {
            this._blockToastCooldown = Math.max(0, this._blockToastCooldown - dt);
        }

        let contacts = 0;
        const player = game.playerSystem?.player;
        const trays = game.traySystem?.trays ?? [];
        const hazards = game.slagSystem?.hazards ?? [];
        const lanes = game.conveyorSystem?.lanes ?? [];
        const bounds = CONFIG.PLAYER.BOUNDS;

        // 1. Player riding gentle conveyor drift when standing on a moving belt
        if (player && player.active) {
            for (const lane of lanes) {
                if (
                    lane.dir !== 0 &&
                    player.x >= lane.x &&
                    player.x <= lane.x + lane.w &&
                    player.y >= lane.y - 6 &&
                    player.y <= lane.y + lane.h + 6
                ) {
                    player.x += lane.dir * 28 * dt;
                }
            }
        }

        // 2. Multi-pass solid constraint solver (prevents tunneling & corner clipping)
        for (let iter = 0; iter < this._solverIterations; iter += 1) {
            if (player && player.active) {
                // Deck boundary clamp
                const r = player.radius;
                if (player.x - r < bounds.minX) {
                    player.x = bounds.minX + r;
                    if (player.vx < 0) player.vx = 0;
                    contacts += 1;
                } else if (player.x + r > bounds.maxX) {
                    player.x = bounds.maxX - r;
                    if (player.vx > 0) player.vx = 0;
                    contacts += 1;
                }
                if (player.y - r < bounds.minY) {
                    player.y = bounds.minY + r;
                    if (player.vy < 0) player.vy = 0;
                    contacts += 1;
                } else if (player.y + r > bounds.maxY) {
                    player.y = bounds.maxY - r;
                    if (player.vy > 0) player.vy = 0;
                    contacts += 1;
                }

                // Static machinery AABBs
                for (const box of this.boxObstacles) {
                    if (this.resolveCircleAABB(player, box)) contacts += 1;
                }

                // Static machinery & valve hub circles
                for (const circ of this.circleObstacles) {
                    if (this.resolveCircleCircle(player, circ)) contacts += 1;
                }

                // Solidified slag hazards
                for (const h of hazards) {
                    if (h.state === 'SOLIDIFIED') {
                        if (this.resolveCircleCircle(player, h)) contacts += 1;
                    }
                }

                // Active sealed trays inside chamber corridor
                for (const t of trays) {
                    if (t.status === 'COMPLETE' || t.status === 'QUEUED') continue;
                    const trayBox = { x: t.x - 38, y: t.y, w: 76, h: 32 };
                    if (this.resolveCircleAABB(player, trayBox)) contacts += 1;
                }
            }

            // 3. Tray ↔ Solidified slag blocking on conveyors
            for (const t of trays) {
                if (t.status !== 'ENTERING' && t.status !== 'EXITING') continue;
                for (const h of hazards) {
                    if (h.state !== 'SOLIDIFIED') continue;
                    const dx = t.x - h.x;
                    const dy = t.y + 16 - h.y;
                    const minSep = 38 + h.radius;
                    if (Math.abs(dy) < 42 && Math.abs(dx) < minSep) {
                        const pushDir = dx >= 0 ? 1 : -1;
                        t.x = h.x + pushDir * minSep;
                        contacts += 1;
                        if (this._blockToastCooldown <= 0) {
                            this._blockToastCooldown = 2.6;
                            game.events?.emit('collision:trayBlocked', { tray: t, hazard: h });
                        }
                    }
                }
            }

            // 4. Inter-tray spacing so moving trays never overlap on the same rail
            const activeTrays = trays
                .filter((t) => t.status !== 'COMPLETE')
                .sort((a, b) => a.x - b.x);
            const minTrayGap = 80;
            for (let i = 1; i < activeTrays.length; i += 1) {
                const prev = activeTrays[i - 1];
                const curr = activeTrays[i];
                const overlap = prev.x + minTrayGap - curr.x;
                if (overlap > 0) {
                    prev.x -= overlap * 0.5;
                    curr.x += overlap * 0.5;
                    contacts += 1;
                }
            }
        }

        this.lastContacts = contacts;
        if (game.state?.collision) {
            game.state.collision.contacts = contacts;
        }
    }

    render(renderer, game) {
        if (!game.state.debug) return;
        const ctx = renderer.ctx;
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
        ctx.lineWidth = 1;
        for (const circ of this.circleObstacles) {
            if (circ.kind !== 'valve') continue;
            ctx.beginPath();
            ctx.arc(circ.x, circ.y, circ.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}
