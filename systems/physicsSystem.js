import { CONFIG } from '../engine/config.js';

/**
 * Physics simulation foundation: velocity integration and bounds clamping.
 * Collision solvers and chamber forces will be added in future phases.
 */
export class PhysicsSystem {
    constructor() {
        this.bounds = {
            width: CONFIG.CANVAS_WIDTH,
            height: CONFIG.CANVAS_HEIGHT,
        };
    }

    init(_game) {}

    reset(_game, _level) {}

    update(dt, game) {
        const entities = game.entitySystem.getAll();
        for (const entity of entities) {
            if (!entity.active || entity.static) continue;

            entity.x += (entity.vx ?? 0) * dt;
            entity.y += (entity.vy ?? 0) * dt;

            if (entity.clampToBounds) {
                const r = entity.radius ?? 0;
                entity.x = Math.max(r, Math.min(this.bounds.width - r, entity.x));
                entity.y = Math.max(r, Math.min(this.bounds.height - r, entity.y));
            }
        }
    }
}
