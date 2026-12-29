/**
 * Level 1 — Foundry Initiation (Phase 15)
 * Easy tutorial chamber featuring one autoclave, one active conveyor lane,
 * wide safe pressure limits, no slag hazards, and step-by-step guidance.
 */
export const level01 = {
    id: 'level-01',
    index: 1,
    name: 'Level 1 — Foundry Initiation',
    description: 'Tutorial: one autoclave, one conveyor. Learn pressure control and tray sterilization.',
    isTutorial: true,
    activeLanes: ['intake'],
    slagEnabled: false,
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 2,
    trayDuration: 5.0,
    autoclave: {
        temperature: 110,
        targetTemp: 180,
        pressure: 5.2,
        minPressure: 1.0,
        safeMin: 3.0,
        safeMax: 9.0,
        warningMin: 2.0,
        warningMax: 10.2,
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
            id: 'tut-move',
            text: 'STEP 1/3: Walk to a red or blue Steam Valve using WASD / Arrow Keys.',
        },
        {
            id: 'tut-valve',
            text: 'STEP 2/3: Press E (or Click) a valve to vent steam & control pressure.',
        },
        {
            id: 'tut-tray',
            text: 'STEP 3/3: Keep pressure inside the green SAFE band (3.0–9.0 atm) to sterilize 2 trays!',
        },
    ],
    objectives: [
        {
            id: 'obj-safe',
            label: 'Hold pressure within 3.0–9.0 atm',
            completed: false,
        },
        {
            id: 'obj-batch',
            label: 'Sterilize 2 sealed trays',
            completed: false,
        },
    ],
    entities: [],
};
