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
        renderTime: 0,
        score: 0,
        currentLevelId: null,
        muted: false,
        visuals: {
            chamberReveal: 0,   // 0..1 eased entrance animation
            corePulse: 0,       // 0..1 reactive energy impulse
            scanAngle: 0,       // radians
            ambientHeat: 0.25,  // smoothed glow intensity
        },
        player: {
            x: 640,
            y: 516,
            health: 100,
            maxHealth: 100,
            stamina: 100,
            maxStamina: 100,
            dashing: false,
            speed: 0,
            nearbyFixture: null,
        },
        valves: {
            ready: 4,
            total: 4,
            venting: false,
        },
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
