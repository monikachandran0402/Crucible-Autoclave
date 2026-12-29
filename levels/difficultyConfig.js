/**
 * Centralized Progressive Difficulty Balancing Table (Phase 19).
 *
 * Guarantees a smooth, strictly monotonic ramp across all 4 chambers:
 *   Metric             L1       L2       L3       L4
 *   Safe Band (atm)   3.0–9.0  3.8–8.2  4.2–7.8  4.6–7.4  (6.0 → 4.4 → 3.6 → 2.8)
 *   Pressure Build    0.18     0.25     0.31     0.38     (atm/s)
 *   Conveyor Speed    0.90x    1.10x    1.28x    1.48x
 *   Slag Hazards      OFF      2/5/5.2s 3/7/4.0s 4/9/3.0s (init/max/interval)
 *   Tray Count        2        3        4        5
 *   Processing Time   5.0s     6.0s     7.0s     8.0s
 */
export const DIFFICULTY_PROFILES = Object.freeze({
    'level-01': Object.freeze({
        tier: 'EASY',
        safeMin: 3.0,
        safeMax: 9.0,
        warningMin: 2.0,
        warningMax: 10.2,
        pressureBuildRate: 0.18,
        conveyorSpeedScale: 0.9,
        slagEnabled: false,
        initialHazards: 0,
        slagMaxHazards: 0,
        slagSpawnInterval: 99,
        trayCount: 2,
        trayDuration: 5.0,
    }),
    'level-02': Object.freeze({
        tier: 'NORMAL',
        safeMin: 3.8,
        safeMax: 8.2,
        warningMin: 2.6,
        warningMax: 9.5,
        pressureBuildRate: 0.25,
        conveyorSpeedScale: 1.1,
        slagEnabled: true,
        initialHazards: 2,
        slagMaxHazards: 5,
        slagSpawnInterval: 5.2,
        trayCount: 3,
        trayDuration: 6.0,
    }),
    'level-03': Object.freeze({
        tier: 'MEDIUM',
        safeMin: 4.2,
        safeMax: 7.8,
        warningMin: 3.0,
        warningMax: 9.0,
        pressureBuildRate: 0.31,
        conveyorSpeedScale: 1.28,
        slagEnabled: true,
        initialHazards: 3,
        slagMaxHazards: 7,
        slagSpawnInterval: 4.0,
        trayCount: 4,
        trayDuration: 7.0,
    }),
    'level-04': Object.freeze({
        tier: 'HARD',
        safeMin: 4.6,
        safeMax: 7.4,
        warningMin: 3.4,
        warningMax: 8.6,
        pressureBuildRate: 0.38,
        conveyorSpeedScale: 1.48,
        slagEnabled: true,
        initialHazards: 4,
        slagMaxHazards: 9,
        slagSpawnInterval: 3.0,
        trayCount: 5,
        trayDuration: 8.0,
    }),
});

/**
 * @param {string} levelId
 */
export function getDifficultyProfile(levelId) {
    return DIFFICULTY_PROFILES[levelId] ?? null;
}

/**
 * Applies the centralized difficulty profile to a cloned level object
 * without mutating the source blueprint.
 */
export function applyDifficultyBalance(level) {
    const profile = getDifficultyProfile(level?.id);
    if (!profile) return level;

    level.difficulty = profile.tier;
    level.conveyorSpeedScale = profile.conveyorSpeedScale;
    level.pressureBuildRate = profile.pressureBuildRate;
    level.slagEnabled = profile.slagEnabled;
    level.initialHazards = profile.initialHazards;
    level.slagMaxHazards = profile.slagMaxHazards;
    level.slagSpawnInterval = profile.slagSpawnInterval;
    level.trayCount = profile.trayCount;
    level.trayDuration = profile.trayDuration;

    if (level.autoclave) {
        level.autoclave.safeMin = profile.safeMin;
        level.autoclave.safeMax = profile.safeMax;
        level.autoclave.warningMin = profile.warningMin;
        level.autoclave.warningMax = profile.warningMax;
    }

    return level;
}
