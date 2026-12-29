import { getLevelDefinition, LEVEL_REGISTRY } from './levelRegistry.js';
import { applyDifficultyBalance } from './difficultyConfig.js';

/**
 * Loads and clones level definitions so runtime mutations never corrupt
 * the source level blueprints.
 */
export class LevelLoader {
    /**
     * @param {string} levelId
     */
    load(levelId) {
        const source = getLevelDefinition(levelId) ?? LEVEL_REGISTRY[0];
        if (!source) {
            throw new Error(`No level definitions registered for "${levelId}"`);
        }
        return applyDifficultyBalance(this._normalize(structuredClone(source)));
    }

    _normalize(data) {
        return {
            id: data.id,
            index: data.index ?? 1,
            name: data.name ?? data.id,
            description: data.description ?? '',
            isTutorial: Boolean(data.isTutorial),
            activeLanes: Array.isArray(data.activeLanes) ? data.activeLanes : null,
            conveyorSpeedScale: data.conveyorSpeedScale ?? 1.0,
            initialConveyorStates: data.initialConveyorStates ? { ...data.initialConveyorStates } : null,
            reversalEnabled: data.reversalEnabled !== false,
            reversalInterval: data.reversalInterval ?? 3,
            slagEnabled: data.slagEnabled !== false,
            slagSpawnInterval: data.slagSpawnInterval ?? 6.2,
            slagMaxHazards: data.slagMaxHazards ?? 6,
            initialHazards: data.initialHazards ?? 2,
            pressureBuildRate: data.pressureBuildRate ?? null,
            trayCount: data.trayCount ?? 3,
            trayDuration: data.trayDuration ?? 6.5,
            tutorialSteps: Array.isArray(data.tutorialSteps) ? data.tutorialSteps : null,
            spawn: data.spawn ? { ...data.spawn } : { x: 640, y: 516 },
            chamber: {
                radius: data.chamber?.radius ?? 190,
                wallThickness: data.chamber?.wallThickness ?? 12,
            },
            autoclave: {
                temperature: data.autoclave?.temperature ?? 120,
                targetTemp: data.autoclave?.targetTemp ?? 180,
                pressure: data.autoclave?.pressure ?? 4.8,
                minPressure: data.autoclave?.minPressure ?? 1.0,
                safeMin: data.autoclave?.safeMin ?? 3.5,
                safeMax: data.autoclave?.safeMax ?? 8.5,
                warningMin: data.autoclave?.warningMin ?? 2.2,
                warningMax: data.autoclave?.warningMax ?? 9.8,
                maxPressure: data.autoclave?.maxPressure ?? 12.0,
                pressureZone: data.autoclave?.pressureZone ?? 'SAFE',
                pressureTrend: data.autoclave?.pressureTrend ?? 'STABLE',
                warningLevel: data.autoclave?.warningLevel ?? 0,
                surgeActive: Boolean(data.autoclave?.surgeActive),
                integrity: data.autoclave?.integrity ?? 100,
                cyclePhase: data.autoclave?.cyclePhase ?? 'HOLD',
            },
            objectives: Array.isArray(data.objectives) ? data.objectives : [],
            entities: Array.isArray(data.entities) ? data.entities : [],
            auxAutoclaves: Array.isArray(data.auxAutoclaves) ? data.auxAutoclaves : [],
        };
    }
}
