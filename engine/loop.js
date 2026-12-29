import { CONFIG } from './config.js';

/**
 * Fixed-timestep game loop powered by requestAnimationFrame.
 * Features clamped delta time, spiral-of-death protection, time scaling,
 * tab visibility recovery, and live frame-timing telemetry.
 */
export class GameLoop {
    /**
     * @param {Object} options
     * @param {(dt: number) => void} options.onFixedUpdate - Called with fixed delta in seconds.
     * @param {(alpha: number, dt: number) => void} options.onRender - Called once per animation frame.
     * @param {number} [options.fixedStepMs]
     * @param {number} [options.maxDeltaMs]
     * @param {number} [options.maxStepsPerFrame]
     */
    constructor({
        onFixedUpdate,
        onRender,
        fixedStepMs = CONFIG.FIXED_STEP_MS,
        maxDeltaMs = CONFIG.MAX_FRAME_DELTA_MS,
        maxStepsPerFrame = CONFIG.MAX_FIXED_STEPS_PER_FRAME,
    }) {
        this._onFixedUpdate = onFixedUpdate;
        this._onRender = onRender;
        this._fixedStepMs = fixedStepMs;
        this._maxDeltaMs = maxDeltaMs;
        this._maxStepsPerFrame = maxStepsPerFrame;

        this._rafId = null;
        this._running = false;
        this._lastTime = 0;
        this._accumulator = 0;

        this.timeScale = 1;
        this.totalTime = 0;
        this.deltaTime = fixedStepMs / 1000;
        this.rawDeltaMs = fixedStepMs;
        this.frameTimeMs = fixedStepMs;
        this.alpha = 0;
        this.stepsLastFrame = 0;
        this.droppedSteps = 0;

        // Lightweight FPS tracking & frame-time ring buffer
        this._frameCount = 0;
        this._fpsTimer = 0;
        this.fps = CONFIG.TARGET_FPS;
        this.frameHistory = new Float32Array(CONFIG.DEBUG_HISTORY_SIZE);
        this.frameHistory.fill(fixedStepMs);
        this._historyIndex = 0;

        this._tick = this._tick.bind(this);
        this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
    }

    start() {
        if (this._running) return;
        this._running = true;
        this._lastTime = performance.now();
        this._accumulator = 0;
        document.addEventListener('visibilitychange', this._handleVisibilityChange);
        this._rafId = requestAnimationFrame(this._tick);
    }

    stop() {
        if (!this._running) return;
        this._running = false;
        document.removeEventListener('visibilitychange', this._handleVisibilityChange);
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    get isRunning() {
        return this._running;
    }

    get fixedStepSec() {
        return this._fixedStepMs / 1000;
    }

    setTimeScale(scale) {
        this.timeScale = Math.max(0, Math.min(4, scale));
    }

    /**
     * Returns recent frame times in chronological order for debug graphing.
     * @returns {number[]}
     */
    getFrameHistory() {
        const size = this.frameHistory.length;
        const out = new Array(size);
        for (let i = 0; i < size; i += 1) {
            out[i] = this.frameHistory[(this._historyIndex + i) % size];
        }
        return out;
    }

    _handleVisibilityChange() {
        // Prevent huge delta spikes when returning from a background tab
        if (!document.hidden) {
            this._lastTime = performance.now();
            this._accumulator = 0;
        }
    }

    _tick(now) {
        if (!this._running) return;

        const rawDeltaMs = Math.max(0, now - this._lastTime);
        this._lastTime = now;

        const clampedDeltaMs = Math.min(rawDeltaMs, this._maxDeltaMs);
        const scaledDeltaMs = clampedDeltaMs * this.timeScale;

        this.rawDeltaMs = rawDeltaMs;
        this.deltaTime = scaledDeltaMs / 1000;
        this.totalTime += this.deltaTime;

        // Exponentially smoothed frame time for stable readouts
        this.frameTimeMs += (rawDeltaMs - this.frameTimeMs) * 0.12;
        this.frameHistory[this._historyIndex] = Math.min(rawDeltaMs, 50);
        this._historyIndex = (this._historyIndex + 1) % this.frameHistory.length;

        this._accumulator += scaledDeltaMs;
        const fixedStepSec = this._fixedStepMs / 1000;

        let steps = 0;
        while (this._accumulator >= this._fixedStepMs && steps < this._maxStepsPerFrame) {
            this._onFixedUpdate(fixedStepSec);
            this._accumulator -= this._fixedStepMs;
            steps += 1;
        }

        // Spiral-of-death safeguard: drop excess accumulated time
        if (steps >= this._maxStepsPerFrame && this._accumulator >= this._fixedStepMs) {
            const skipped = Math.floor(this._accumulator / this._fixedStepMs);
            this.droppedSteps += skipped;
            this._accumulator %= this._fixedStepMs;
        }

        this.stepsLastFrame = steps;
        this.alpha = this._fixedStepMs > 0 ? this._accumulator / this._fixedStepMs : 0;

        this._onRender(this.alpha, this.deltaTime);

        // Update FPS once per ~0.4s
        this._frameCount += 1;
        this._fpsTimer += rawDeltaMs;
        if (this._fpsTimer >= 400) {
            this.fps = Math.round((this._frameCount * 1000) / this._fpsTimer);
            this._frameCount = 0;
            this._fpsTimer = 0;
        }

        this._rafId = requestAnimationFrame(this._tick);
    }
}
