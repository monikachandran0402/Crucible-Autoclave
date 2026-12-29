/**
 * Chamber 02 — High Thermal (Phase 14)
 * Tighter safe pressure window and slightly longer sterilization cycle.
 */
export const level02 = {
    id: 'level-02',
    index: 2,
    name: 'Chamber 02 — High Thermal',
    description: 'Elevated thermal load with narrower safe operating pressure limits.',
    chamber: {
        radius: 190,
        wallThickness: 12,
    },
    spawn: {
        x: 640,
        y: 516,
    },
    trayCount: 3,
    trayDuration: 7.5,
    autoclave: {
        temperature: 145,
        targetTemp: 210,
        pressure: 5.8,
        minPressure: 1.0,
        safeMin: 4.0,
        safeMax: 8.2,
        warningMin: 2.6,
        warningMax: 9.4,
        maxPressure: 12.0,
        pressureZone: 'SAFE',
        pressureTrend: 'STABLE',
        warningLevel: 0,
        surgeActive: false,
        integrity: 100,
        cyclePhase: 'HOLD',
    },
    objectives: [
        { id: 'obj-safe', label: 'Hold pressure within 4.0–8.2 atm', completed: false },
        { id: 'obj-batch', label: 'Sterilize 3 sealed trays', completed: false },
    ],
    entities: [],
};
