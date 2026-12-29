import { CONFIG } from './config.js';

/**
 * Fixed-timestep game loop powered by requestAnimationFrame.
 * Separates deterministic simulation ticks from frame rendering.
 */
export class GameLoop {
    /**
     * @param {Object} options
     * @param {(dt: number) => void} options.onFixedUpdate - Called with fixed delta in seconds.
     * @param {(alpha: number, dt: number) => void} options.onRender - Called once per animation frame.
     * @param {number} [options.fixedStepMs]
     * @param {number} [options.maxDeltaMs]
     */
    constructor({
        onFixedUpdate,
        onRender,
        fixedStepMs = CONFIG.FIXED_STEP_MS,
        maxDeltaMs = CONFIG.MAX_FRAME_DELTA_MS,
    }) {
        this._onFixedUpdate = onFixedUpdate;
        this._onRender = onRender;
        this._fixedStepMs = fixedStepMs;
        this._maxDeltaMs = maxDeltaMs;

        this._rafId = null;
        this._running = false;
        this._lastTime = 0;
        this._accumulator = 0;

        // Lightweight FPS tracking
        this._frameCount = 0;
        this._fpsTimer = 0;
        this.fps = 60;

        this._tick = this._tick.bind(this);
    }

    start() {
        if (this._running) return;
        this._running = true;
        this._lastTime = performance.now();
        this._accumulator = 0;
        this._rafId = requestAnimationFrame(this._tick);
    }

    stop() {
        if (!this._running) return;
        this._running = false;
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    get isRunning() {
        return this._running;
    }

    _tick(now) {
        if (!this._running) return;

        const rawDeltaMs = now - this._lastTime;
        this._lastTime = now;
        const clampedDeltaMs = Math.min(Math.max(rawDeltaMs, 0), this._maxDeltaMs);

        this._accumulator += clampedDeltaMs;
        const fixedStepSec = this._fixedStepMs / 1000;

        while (this._accumulator >= this._fixedStepMs) {
            this._onFixedUpdate(fixedStepSec);
            this._accumulator -= this._fixedStepMs;
        }

        const alpha = this._accumulator / this._fixedStepMs;
        this._onRender(alpha, clampedDeltaMs / 1000);

        // Update FPS once per ~0.5s
        this._frameCount += 1;
        this._fpsTimer += rawDeltaMs;
        if (this._fpsTimer >= 500) {
            this.fps = Math.round((this._frameCount * 1000) / this._fpsTimer);
            this._frameCount = 0;
            this._fpsTimer = 0;
        }

        this._rafId = requestAnimationFrame(this._tick);
    }
}
