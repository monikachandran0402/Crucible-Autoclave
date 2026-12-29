/**
 * Level 3 — Slag Containment (Phase 17)
 * Medium-difficulty chamber with multiple autoclaves running distinct
 * pressure bands, all 3 conveyor lanes active, 4 sealed trays, and
 * increased molten/cooling slag hazards.
 */
export const level03 = {
    id: 'level-03',
    index: 3,
    name: 'Level 3 — Slag Containment',
    description: 'Multiple autoclaves with distinct pressure bands, 4 trays, and increased slag hazards.',
    activeLanes: ['intake', 'chamber', 'discharge'],
    reversalEnabled: true,
    reversalInterval: 3,
    slagEnabled: true,
    slagSpawnInterval: 3.8,
    slagMaxHazards: 8,
    initialHazards: 4,
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 4,
    trayDuration: 7.6,
    autoclave: {
        temperature: 160,
        targetTemp: 230,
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
    auxAutoclaves: [
        {
            id: 'aux-unit-a',
            label: 'UNIT A',
            x: 332,
            y: 288,
            pressure: 4.8,
            minPressure: 1.0,
            safeMin: 3.2,
            safeMax: 6.8,
            warningMin: 2.0,
            warningMax: 8.2,
            maxPressure: 12.0,
            buildRate: 0.22,
            phaseOffset: 0.7,
        },
        {
            id: 'aux-unit-b',
            label: 'UNIT B',
            x: 948,
            y: 288,
            pressure: 7.1,
            minPressure: 1.0,
            safeMin: 5.4,
            safeMax: 8.8,
            warningMin: 3.8,
            warningMax: 10.0,
            maxPressure: 12.0,
            buildRate: 0.26,
            phaseOffset: 2.1,
        },
    ],
    tutorialSteps: [
        {
            id: 'l3-intro',
            text: 'SLAG CONTAINMENT: Monitor MAIN (4.2–7.8), UNIT A (3.2–6.8) & UNIT B (5.4–8.8 atm)!',
        },
        {
            id: 'l3-slag',
            text: 'Increased slag hazards active — clear solidified slabs (E / Click) to keep lanes open.',
        },
    ],
    objectives: [
        { id: 'obj-safe', label: 'Hold pressure within 4.2–7.8 atm', completed: false },
        { id: 'obj-batch', label: 'Sterilize 4 sealed trays', completed: false },
        { id: 'obj-aux', label: 'Balance auxiliary units A & B', completed: false },
    ],
    entities: [],
};
