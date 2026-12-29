import { clamp } from '../engine/animation.js';

/**
 * Crucible Autoclave thermodynamics & pressure control simulation.
 * Gradually builds vessel pressure and temperature during active play so
 * interactive steam valves directly govern safety and cycle phase.
 */
export class AutoclaveSystem {
    constructor() {
        this._ambientTimer = 0;
        this._pressureBuildRate = 0.34; // atm / sec
        this._heatBuildRate = 6.2;      // °C / sec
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
        const isVenting = Boolean(game.state.valves?.venting);

        // Build pressure & temperature gently while furnaces are firing
        const buildFactor = isVenting ? 0.15 : 1.0;
        vessel.pressure = clamp(
            vessel.pressure + this._pressureBuildRate * buildFactor * dt,
            1.0,
            vessel.maxPressure
        );
        vessel.temperature = clamp(
            vessel.temperature + this._heatBuildRate * buildFactor * dt,
            24,
            vessel.targetTemp * 1.35
        );

        // Determine operational cycle phase from pressure ratio
        const ratio = vessel.pressure / (vessel.maxPressure || 12);
        if (isVenting) {
            vessel.cyclePhase = 'VENTING';
        } else if (ratio >= 0.85) {
            vessel.cyclePhase = 'CRITICAL';
            // Mild integrity strain while over-pressurized
            vessel.integrity = clamp(vessel.integrity - 2.6 * dt, 0, 100);
        } else if (ratio >= 0.5) {
            vessel.cyclePhase = 'HOLD';
        } else if (ratio >= 0.18) {
            vessel.cyclePhase = 'HEATING';
        } else {
            vessel.cyclePhase = 'IDLE';
        }

        // Subtle pulse boost in the renderer when pressure climbs into critical
        if (ratio >= 0.85 && game.state.visuals) {
            game.state.visuals.corePulse = Math.max(
                game.state.visuals.corePulse,
                0.28 + Math.sin(this._ambientTimer * 8) * 0.14
            );
        }
    }
}
