/**
 * Interpolation helpers, easing curves, tween scheduler, and spring solver
 * for smooth frame-rate-independent animations.
 */

export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export function lerp(start, end, t) {
    return start + (end - start) * t;
}

export function inverseLerp(start, end, value) {
    if (start === end) return 0;
    return clamp((value - start) / (end - start), 0, 1);
}

/**
 * Frame-rate-independent exponential smoothing.
 * Higher lambda yields snappier convergence.
 */
export function damp(current, target, lambda, dt) {
    return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export const Easing = Object.freeze({
    linear: (t) => t,
    easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
    easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
    easeInOutCubic: (t) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    easeOutBack: (t) => {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
});

/**
 * Manages lightweight one-shot and looping numeric tweens.
 */
export class AnimationManager {
    constructor() {
        /** @type {Set<Object>} */
        this._tweens = new Set();
    }

    /**
     * Animate a numeric value from `from` to `to` over `duration` seconds.
     * @param {Object} options
     * @param {number} [options.from=0]
     * @param {number} [options.to=1]
     * @param {number} [options.duration=0.4]
     * @param {number} [options.delay=0]
     * @param {(t: number) => number} [options.easing]
     * @param {boolean} [options.yoyo=false]
     * @param {number} [options.repeat=0]
     * @param {(value: number, progress: number) => void} options.onUpdate
     * @param {() => void} [options.onComplete]
     */
    tween({
        from = 0,
        to = 1,
        duration = 0.4,
        delay = 0,
        easing = Easing.easeOutCubic,
        yoyo = false,
        repeat = 0,
        onUpdate,
        onComplete,
    }) {
        const handle = {
            from,
            to,
            duration: Math.max(0.001, duration),
            delay: Math.max(0, delay),
            easing,
            yoyo,
            remainingRepeats: repeat,
            direction: 1,
            elapsed: 0,
            cancelled: false,
            onUpdate,
            onComplete,
            cancel() {
                this.cancelled = true;
            },
        };
        this._tweens.add(handle);
        return handle;
    }

    update(dt) {
        if (this._tweens.size === 0) return;

        for (const tween of [...this._tweens]) {
            if (tween.cancelled) {
                this._tweens.delete(tween);
                continue;
            }

            if (tween.delay > 0) {
                tween.delay -= dt;
                continue;
            }

            tween.elapsed += dt;
            const rawProgress = clamp(tween.elapsed / tween.duration, 0, 1);
            const directed = tween.direction === 1 ? rawProgress : 1 - rawProgress;
            const eased = tween.easing(directed);
            const value = lerp(tween.from, tween.to, eased);

            tween.onUpdate?.(value, directed);

            if (rawProgress >= 1) {
                if (tween.remainingRepeats > 0) {
                    tween.remainingRepeats -= 1;
                    tween.elapsed = 0;
                    if (tween.yoyo) {
                        tween.direction *= -1;
                    }
                } else {
                    this._tweens.delete(tween);
                    tween.onComplete?.();
                }
            }
        }
    }

    clear() {
        this._tweens.clear();
    }

    get activeCount() {
        return this._tweens.size;
    }
}

/**
 * 1D spring-damper helper for silky needles, gauges, and reactive motion.
 */
export class Spring {
    constructor(initial = 0, stiffness = 120, damping = 16) {
        this.value = initial;
        this.target = initial;
        this.velocity = 0;
        this.stiffness = stiffness;
        this.damping = damping;
    }

    impulse(force) {
        this.velocity += force;
    }

    snap(value) {
        this.value = value;
        this.target = value;
        this.velocity = 0;
    }

    update(dt) {
        const displacement = this.value - this.target;
        const accel = -this.stiffness * displacement - this.damping * this.velocity;
        this.velocity += accel * dt;
        this.value += this.velocity * dt;
        return this.value;
    }
}
