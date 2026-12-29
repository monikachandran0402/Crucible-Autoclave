import { getLevelDefinition, LEVEL_REGISTRY } from './levelRegistry.js';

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
        return this._normalize(structuredClone(source));
    }

    _normalize(data) {
        return {
            id: data.id,
            index: data.index ?? 1,
            name: data.name ?? data.id,
            description: data.description ?? '',
            chamber: {
                radius: data.chamber?.radius ?? 190,
                wallThickness: data.chamber?.wallThickness ?? 12,
            },
            autoclave: {
                temperature: data.autoclave?.temperature ?? 22,
                targetTemp: data.autoclave?.targetTemp ?? 180,
                pressure: data.autoclave?.pressure ?? 1.0,
                maxPressure: data.autoclave?.maxPressure ?? 12.0,
                integrity: data.autoclave?.integrity ?? 100,
                cyclePhase: data.autoclave?.cyclePhase ?? 'IDLE',
            },
            objectives: Array.isArray(data.objectives) ? data.objectives : [],
            entities: Array.isArray(data.entities) ? data.entities : [],
        };
    }
}
