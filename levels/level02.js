/**
 * Level 2 — Reversal Protocol (Phase 16)
 * Split-lane challenge with two active conveyor lanes (intake & discharge),
 * two sealed tray targets, the 3rd-activation conveyor reversal mechanic,
 * and elevated molten/cooling slag hazards.
 */
export const level02 = {
    id: 'level-02',
    index: 2,
    name: 'Level 2 — Reversal Protocol',
    description: 'Split-lane challenge: 2 tray targets, 3rd-activation conveyor reversal, and elevated slag hazards.',
    activeLanes: ['intake', 'discharge'],
    reversalEnabled: true,
    reversalInterval: 3,
    slagEnabled: true,
    slagSpawnInterval: 4.8,
    slagMaxHazards: 6,
    initialHazards: 3,
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 2,
    trayDuration: 6.8,
    autoclave: {
        temperature: 145,
        targetTemp: 210,
        pressure: 5.8,
        minPressure: 1.0,
        safeMin: 3.8,
        safeMax: 8.2,
        warningMin: 2.5,
        warningMax: 9.5,
        maxPressure: 12.0,
        pressureZone: 'SAFE',
        pressureTrend: 'STABLE',
        warningLevel: 0,
        surgeActive: false,
        integrity: 100,
        cyclePhase: 'HOLD',
    },
    tutorialSteps: [
        {
            id: 'l2-split',
            text: 'REVERSAL PROTOCOL: Split lanes (INTAKE & EXIT) are active — dodge slag hazards!',
        },
        {
            id: 'l2-rev',
            text: 'Every 3rd valve activation REVERSES adjacent conveyor lanes. Watch the 0/3 pips!',
        },
        {
            id: 'l2-trays',
            text: 'Keep pressure in 3.8–8.2 atm and clear slag to sterilize both target trays.',
        },
    ],
    objectives: [
        { id: 'obj-safe', label: 'Hold pressure within 3.8–8.2 atm', completed: false },
        { id: 'obj-batch', label: 'Sterilize 2 sealed trays', completed: false },
        { id: 'obj-rev', label: 'Survive 3rd-activation lane reversals', completed: false },
    ],
    entities: [],
};
