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
            activations: 0,
            cycleProgress: 0,
            reversalInterval: 3,
            reversalArmed: false,
            reversalFlash: 0,
            reversalCount: 0,
        },
        collision: {
            contacts: 0,
        },
        slag: {
            active: 0,
            molten: 0,
            cooling: 0,
            solidified: 0,
        },
        conveyors: {
            intake: 'FORWARD',
            chamber: 'FORWARD',
            discharge: 'FORWARD',
        },
        trays: {
            batch: 1,
            completed: 0,
            total: 3,
            totalCompleted: 0,
            activeProgress: 0,
            activeElapsed: 0,
            activeDuration: 6.5,
            activeRemaining: 6.5,
            status: 'ENTERING',
        },
        autoclave: {
            temperature: 22,    // °C
            targetTemp: 180,    // °C
            pressure: 4.6,      // atm (starts inside safe operating band)
            minPressure: 1.0,   // atm absolute floor
            safeMin: 3.5,       // atm lower safe threshold
            safeMax: 8.5,       // atm upper safe threshold
            warningMin: 2.2,    // atm low-pressure warning threshold
            warningMax: 9.8,    // atm high-pressure warning threshold
            maxPressure: 12.0,  // atm critical ceiling
            pressureZone: 'SAFE',   // LOW | SAFE | HIGH | CRITICAL
            pressureTrend: 'STABLE', // RISING | FALLING | STABLE
            warningLevel: 0,    // 0 safe | 1 warning | 2 critical
            surgeActive: false,
            integrity: 100,     // %
            cyclePhase: 'HOLD', // IDLE | HEATING | HOLD | VENTING | CRITICAL
        },
    };
}
