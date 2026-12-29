import { damp } from './animation.js';

/**
 * Lightweight 2D camera supporting damped pan/parallax, smooth zoom,
 * and decaying trauma-based screen shake.
 */
export class Camera {
    /**
     * @param {number} centerX
     * @param {number} centerY
     */
    constructor(centerX, centerY) {
        this.originX = centerX;
        this.originY = centerY;

        this.x = 0;
        this.y = 0;
        this.targetX = 0;
        this.targetY = 0;

        this.zoom = 1;
        this.targetZoom = 1;

        this.trauma = 0;
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeAngle = 0;
        this._time = 0;
    }

    setTarget(x, y) {
        this.targetX = x;
        this.targetY = y;
    }

    setZoom(zoom) {
        this.targetZoom = Math.max(0.5, Math.min(2.5, zoom));
    }

    /**
     * Adds camera shake trauma (0..1 range, clamped).
     * @param {number} amount
     */
    addShake(amount) {
        this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
    }

    reset() {
        this.x = 0;
        this.y = 0;
        this.targetX = 0;
        this.targetY = 0;
        this.zoom = 1;
        this.targetZoom = 1;
        this.trauma = 0;
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeAngle = 0;
    }

    update(dt) {
        this._time += dt;

        this.x = damp(this.x, this.targetX, 6.5, dt);
        this.y = damp(this.y, this.targetY, 6.5, dt);
        this.zoom = damp(this.zoom, this.targetZoom, 7.0, dt);

        if (this.trauma > 0) {
            this.trauma = Math.max(0, this.trauma - dt * 1.9);
            const intensity = this.trauma * this.trauma;
            this.shakeX = Math.sin(this._time * 53) * 14 * intensity;
            this.shakeY = Math.cos(this._time * 47) * 10 * intensity;
            this.shakeAngle = Math.sin(this._time * 41) * 0.012 * intensity;
        } else {
            this.shakeX = 0;
            this.shakeY = 0;
            this.shakeAngle = 0;
        }
    }

    /**
     * Applies camera translation, zoom, and shake around the logical center.
     * @param {CanvasRenderingContext2D} ctx
     */
    apply(ctx) {
        ctx.translate(this.originX + this.shakeX, this.originY + this.shakeY);
        if (this.shakeAngle !== 0) {
            ctx.rotate(this.shakeAngle);
        }
        ctx.scale(this.zoom, this.zoom);
        ctx.translate(-this.originX - this.x, -this.originY - this.y);
    }
}
