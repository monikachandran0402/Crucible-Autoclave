/**
 * Starter level definition for Crucible Autoclave (Phase 01).
 * Serves as the structural blueprint for future chambers/stages.
 */
export const level01 = {
    id: 'level-01',
    index: 1,
    name: 'Chamber 01 — Calibration',
    description: 'Initial containment vessel diagnostics and standby calibration.',
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    autoclave: {
        temperature: 120,
        targetTemp: 180,
        pressure: 4.8,
        minPressure: 1.0,
        safeMin: 3.5,
        safeMax: 8.5,
        warningMin: 2.2,
        warningMax: 9.8,
        maxPressure: 12.0,
        pressureZone: 'SAFE',
        pressureTrend: 'STABLE',
        warningLevel: 0,
        surgeActive: false,
        integrity: 100,
        cyclePhase: 'HOLD',
    },
    objectives: [
        {
            id: 'obj-warmup',
            label: 'System standby check complete',
            completed: false,
        },
    ],
    entities: [],
};
