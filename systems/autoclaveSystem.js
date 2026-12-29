import { clamp } from '../engine/animation.js';

/**
 * Dynamic Crucible Autoclave thermodynamics & pressure control simulation.
 * - Safe minimum / maximum operating band (safeMin..safeMax)
 * - Continuous pressure fluctuations & periodic furnace pressure surges
 * - Real-time warning levels (0=safe, 1=warning, 2=critical) and zone alerts
 * - Vessel integrity strain under overpressure / recovery when stabilized
 */
export class AutoclaveSystem {
    constructor() {
        this._clock = 0;
        this._pressureBuildRate = 0.28; // baseline atm / sec climb
        this._heatBuildRate = 4.6;      // baseline °C / sec climb
        this._nextSurgeIn = 8.0;
        this._surgeRemaining = 0;
        this._surgeStrength = 0;
        this._lastZone = 'SAFE';
        this._tremorTimer = 0;
    }

    init(game) {
        this._resetTimers(game?.state?.autoclave);
    }

    reset(_game, level) {
        this._resetTimers(level?.autoclave);
    }

    _resetTimers(vessel) {
        this._clock = 0;
        this._nextSurgeIn = 8.0;
        this._surgeRemaining = 0;
        this._surgeStrength = 0;
        this._tremorTimer = 0;
        this._lastZone = vessel?.pressureZone ?? 'SAFE';
    }

    /**
     * Classifies a pressure reading into its operational safety zone.
     */
    evaluateZone(vessel) {
        const p = vessel.pressure;
        const safeMin = vessel.safeMin ?? 3.5;
        const safeMax = vessel.safeMax ?? 8.5;
        const warnMax = vessel.warningMax ?? 9.8;
        const warnMin = vessel.warningMin ?? 2.2;

        if (p >= warnMax) {
            return { zone: 'CRITICAL', warningLevel: 2 };
        }
        if (p > safeMax) {
            return { zone: 'HIGH', warningLevel: 1 };
        }
        if (p < warnMin) {
            return { zone: 'LOW', warningLevel: 2 };
        }
        if (p < safeMin) {
            return { zone: 'LOW', warningLevel: 1 };
        }
        return { zone: 'SAFE', warningLevel: 0 };
    }

    update(dt, game) {
        if (dt <= 0) return;
        this._clock += dt;

        const vessel = game.state.autoclave;
        const isVenting = Boolean(game.state.valves?.venting);
        const prevPressure = vessel.pressure;

        // 1. Periodic furnace pressure surge events
        if (this._surgeRemaining > 0) {
            this._surgeRemaining = Math.max(0, this._surgeRemaining - dt);
            vessel.surgeActive = true;
            if (this._surgeRemaining <= 0) {
                this._surgeStrength = 0;
                vessel.surgeActive = false;
                this._nextSurgeIn = 9.0 + Math.random() * 5.0;
            }
        } else {
            this._nextSurgeIn -= dt;
            vessel.surgeActive = false;
            if (this._nextSurgeIn <= 0) {
                this._surgeRemaining = 2.6 + Math.random() * 1.4;
                this._surgeStrength = 0.55 + Math.random() * 0.45; // extra atm/s
                vessel.surgeActive = true;
                game.events?.emit('pressure:surge', { strength: this._surgeStrength });
            }
        }

        // 2. Organic multi-harmonic pressure fluctuation (keeps readings alive)
        const fluctuation =
            Math.sin(this._clock * 0.85) * 0.22 +
            Math.sin(this._clock * 2.35 + 1.1) * 0.14;

        const buildFactor = isVenting ? 0.12 : 1.0;
        const deltaP =
            (this._pressureBuildRate * buildFactor + fluctuation + this._surgeStrength * 0.85) * dt;

        vessel.pressure = clamp(
            vessel.pressure + deltaP,
            vessel.minPressure ?? 1.0,
            vessel.maxPressure ?? 12.0
        );

        vessel.temperature = clamp(
            vessel.temperature + (this._heatBuildRate * buildFactor + fluctuation * 4) * dt,
            24,
            (vessel.targetTemp ?? 180) * 1.4
        );

        // 3. Trend indicator (RISING / FALLING / STABLE)
        const rate = (vessel.pressure - prevPressure) / dt;
        if (rate > 0.16) {
            vessel.pressureTrend = 'RISING';
        } else if (rate < -0.16) {
            vessel.pressureTrend = 'FALLING';
        } else {
            vessel.pressureTrend = 'STABLE';
        }

        // 4. Safety zone classification & transition events
        const { zone, warningLevel } = this.evaluateZone(vessel);
        vessel.pressureZone = zone;
        vessel.warningLevel = warningLevel;

        if (zone !== this._lastZone) {
            const from = this._lastZone;
            this._lastZone = zone;
            game.events?.emit('pressure:zoneChange', {
                from,
                to: zone,
                warningLevel,
                pressure: vessel.pressure,
            });
        }

        // 5. Cycle phase & vessel integrity impact
        if (isVenting) {
            vessel.cyclePhase = 'VENTING';
        } else if (zone === 'CRITICAL') {
            vessel.cyclePhase = 'CRITICAL';
            vessel.integrity = clamp(vessel.integrity - 3.2 * dt, 0, 100);
        } else if (zone === 'HIGH') {
            vessel.cyclePhase = 'HIGH';
            vessel.integrity = clamp(vessel.integrity - 0.85 * dt, 0, 100);
        } else if (zone === 'LOW') {
            vessel.cyclePhase = 'LOW STALL';
        } else {
            vessel.cyclePhase = 'HOLD';
            // Slow stabilization recovery when held safely inside limits
            if (vessel.integrity < 100) {
                vessel.integrity = clamp(vessel.integrity + 0.55 * dt, 0, 100);
            }
        }

        // 6. Visual warning pulse & micro-tremor during critical pressure
        if (warningLevel >= 2 && game.state.visuals) {
            game.state.visuals.corePulse = Math.max(
                game.state.visuals.corePulse,
                0.35 + Math.sin(this._clock * 10) * 0.2
            );
            this._tremorTimer += dt;
            if (this._tremorTimer >= 0.42) {
                this._tremorTimer = 0;
                game.camera?.addShake(0.08);
            }
        } else if (warningLevel === 1 && game.state.visuals) {
            game.state.visuals.corePulse = Math.max(
                game.state.visuals.corePulse,
                0.15 + Math.sin(this._clock * 5) * 0.08
            );
        }

        // Breach hook ready for future Game Over flow
        if (vessel.integrity <= 0) {
            game.events?.emit('autoclave:breach', { pressure: vessel.pressure });
        }
    }
}
