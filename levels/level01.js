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
        temperature: 24,
        targetTemp: 180,
        pressure: 1.0,
        maxPressure: 12.0,
        integrity: 100,
        cyclePhase: 'IDLE',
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
