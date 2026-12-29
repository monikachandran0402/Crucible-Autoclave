import { GAME_STATES } from './config.js';

/**
 * Creates a fresh mutable runtime state object for a session or level.
 */
export function createInitialState() {
    return {
        mode: GAME_STATES.BOOT,
        debug: false,
        elapsedTime: 0,
        sessionTime: 0,
        score: 0,
        currentLevelId: null,
        muted: false,
        autoclave: {
            temperature: 22,    // °C
            targetTemp: 180,    // °C
            pressure: 1.0,      // atm
            maxPressure: 12.0,  // atm
            integrity: 100,     // %
            cyclePhase: 'IDLE', // IDLE | HEATING | HOLD | VENTING | CRITICAL
        },
    };
}
