/**
 * Chamber 03 — Crucible Overdrive (Phase 14)
 * Final foundry chamber: 4 sealed trays and tight operating limits.
 */
export const level03 = {
    id: 'level-03',
    index: 3,
    name: 'Chamber 03 — Crucible Overdrive',
    description: 'Full-capacity 4-tray run under peak foundry pressure fluctuations.',
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 4,
    trayDuration: 8.0,
    autoclave: {
        temperature: 165,
        targetTemp: 240,
        pressure: 6.0,
        minPressure: 1.0,
        safeMin: 4.2,
        safeMax: 7.8,
        warningMin: 2.9,
        warningMax: 9.0,
        maxPressure: 12.0,
        pressureZone: 'SAFE',
        pressureTrend: 'STABLE',
        warningLevel: 0,
        surgeActive: false,
        integrity: 100,
        cyclePhase: 'HOLD',
    },
    objectives: [
        { id: 'obj-safe', label: 'Hold pressure within 4.2–7.8 atm', completed: false },
        { id: 'obj-batch', label: 'Sterilize 4 sealed trays', completed: false },
    ],
    entities: [],
};
