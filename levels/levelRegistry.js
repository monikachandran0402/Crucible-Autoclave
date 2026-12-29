import { level01 } from './level01.js';
import { level02 } from './level02.js';
import { level03 } from './level03.js';
import { level04 } from './level04.js';

/**
 * Central registry of all game levels.
 */
export const LEVEL_REGISTRY = [level01, level02, level03, level04];

/**
 * @param {string} id
 */
export function getLevelDefinition(id) {
    return LEVEL_REGISTRY.find((level) => level.id === id) ?? null;
}

export function getAllLevelDefinitions() {
    return [...LEVEL_REGISTRY];
}

/**
 * @param {string} currentId
 */
export function getNextLevelDefinition(currentId) {
    const idx = LEVEL_REGISTRY.findIndex((level) => level.id === currentId);
    if (idx === -1 || idx + 1 >= LEVEL_REGISTRY.length) {
        return null;
    }
    return LEVEL_REGISTRY[idx + 1];
}
