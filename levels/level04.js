/**
 * Level 4 — Final Smelting Hall (Phase 18)
 * Hardest foundry chamber featuring dual pressurized autoclaves with tight
 * operating bands, faster complex conveyor lanes, aggressive slag hazards,
 * frequent reversals, and tighter sterilization timing.
 */
export const level04 = {
    id: 'level-04',
    index: 4,
    name: 'Level 4 — Final Smelting Hall',
    description: 'Hardest challenge: dual autoclaves, complex conveyors, peak hazards, and tight sterilization timing.',
    activeLanes: ['intake', 'chamber', 'discharge'],
    conveyorSpeedScale: 1.45,
    initialConveyorStates: {
        intake: 'FORWARD',
        chamber: 'REVERSE',
        discharge: 'FORWARD',
    },
    reversalEnabled: true,
    reversalInterval: 3,
    slagEnabled: true,
    slagSpawnInterval: 3.1,
    slagMaxHazards: 9,
    initialHazards: 4,
    pressureBuildRate: 0.36,
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 5,
    trayDuration: 5.4,
    autoclave: {
        temperature: 185,
        targetTemp: 260,
        pressure: 6.2,
        minPressure: 1.0,
        safeMin: 4.6,
        safeMax: 7.4,
        warningMin: 3.4,
        warningMax: 8.6,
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
            id: 'aux-smelt-east',
            label: 'HALL EAST',
            x: 948,
            y: 288,
            pressure: 6.4,
            minPressure: 1.0,
            safeMin: 5.0,
            safeMax: 7.8,
            warningMin: 3.8,
            warningMax: 9.0,
            maxPressure: 12.0,
            buildRate: 0.34,
            phaseOffset: 1.4,
        },
    ],
    tutorialSteps: [
        {
            id: 'l4-intro',
            text: 'FINAL SMELTING HALL: Fix reversed L2 chamber lane & watch dual autoclave limits!',
        },
        {
            id: 'l4-timing',
            text: '5 trays • tight 4.6–7.4 atm window • rapid slag drips. Stay sharp!',
        },
    ],
    objectives: [
        { id: 'obj-safe', label: 'Hold pressure within 4.6–7.4 atm', completed: false },
        { id: 'obj-batch', label: 'Sterilize 5 sealed trays', completed: false },
        { id: 'obj-hall', label: 'Survive Hall East & fast conveyors', completed: false },
    ],
    entities: [],
};
