/**
 * Domain system stub for Crucible Autoclave vessel thermodynamics & pressure.
 * Tracks idle ambient oscillation in Phase 01 and exposes hooks for future
 * heating, curing, venting, and failure mechanics.
 */
export class AutoclaveSystem {
    constructor() {
        this._ambientTimer = 0;
    }

    init(_game) {
        this._ambientTimer = 0;
    }

    reset(_game, _level) {
        this._ambientTimer = 0;
    }

    update(dt, game) {
        this._ambientTimer += dt;
        const vessel = game.state.autoclave;

        // Gentle standby drift so live HUD telemetry visibly breathes while active
        const ripple = Math.sin(this._ambientTimer * 1.4);
        if (vessel.cyclePhase === 'IDLE') {
            vessel.temperature = 24 + (ripple * 0.5 + 0.5) * 0.8;
            vessel.pressure = 1.0 + (ripple * 0.5 + 0.5) * 0.04;
        }
    }
}
