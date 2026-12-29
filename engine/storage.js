/**
 * Local progression persistence manager for Crucible Autoclave.
 * Uses localStorage with a safe in-memory fallback when unavailable.
 */
const STORAGE_KEY = 'crucible_autoclave_progress_v1';

function createDefaultProgress() {
    return {
        unlockedLevelIds: ['level-01'],
        completedLevelIds: [],
        bestScores: {},
        totalCompletedBatches: 0,
        lastPlayedLevelId: 'level-01',
    };
}

export class ProgressStorage {
    constructor(storageKey = STORAGE_KEY) {
        this.storageKey = storageKey;
        this._memoryFallback = null;
        this.data = this.load();
    }

    _getBackend() {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage;
            }
        } catch {
            // Access blocked by privacy settings
        }
        return null;
    }

    load() {
        const defaults = createDefaultProgress();
        const backend = this._getBackend();
        try {
            const raw = backend ? backend.getItem(this.storageKey) : this._memoryFallback;
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            return {
                unlockedLevelIds: Array.isArray(parsed.unlockedLevelIds) && parsed.unlockedLevelIds.length > 0
                    ? [...new Set(['level-01', ...parsed.unlockedLevelIds])]
                    : defaults.unlockedLevelIds,
                completedLevelIds: Array.isArray(parsed.completedLevelIds)
                    ? [...new Set(parsed.completedLevelIds)]
                    : [],
                bestScores: parsed.bestScores && typeof parsed.bestScores === 'object'
                    ? { ...parsed.bestScores }
                    : {},
                totalCompletedBatches: Number(parsed.totalCompletedBatches) || 0,
                lastPlayedLevelId: parsed.lastPlayedLevelId || 'level-01',
            };
        } catch {
            return defaults;
        }
    }

    save() {
        const payload = JSON.stringify(this.data);
        const backend = this._getBackend();
        try {
            if (backend) {
                backend.setItem(this.storageKey, payload);
            } else {
                this._memoryFallback = payload;
            }
        } catch {
            this._memoryFallback = payload;
        }
    }

    isUnlocked(levelId) {
        return this.data.unlockedLevelIds.includes(levelId);
    }

    isCompleted(levelId) {
        return this.data.completedLevelIds.includes(levelId);
    }

    getBestScore(levelId) {
        return Number(this.data.bestScores[levelId]) || 0;
    }

    recordLevelStart(levelId) {
        this.data.lastPlayedLevelId = levelId;
        if (!this.data.unlockedLevelIds.includes(levelId)) {
            this.data.unlockedLevelIds.push(levelId);
        }
        this.save();
    }

    recordVictory(levelId, score, nextLevelId = null) {
        if (!this.data.completedLevelIds.includes(levelId)) {
            this.data.completedLevelIds.push(levelId);
        }
        const prevBest = this.getBestScore(levelId);
        const isNewBest = score > prevBest;
        if (isNewBest) {
            this.data.bestScores[levelId] = score;
        }
        if (nextLevelId && !this.data.unlockedLevelIds.includes(nextLevelId)) {
            this.data.unlockedLevelIds.push(nextLevelId);
        }
        this.data.totalCompletedBatches += 1;
        this.save();
        return { isNewBest, bestScore: this.getBestScore(levelId), unlockedNext: nextLevelId };
    }

    reset() {
        this.data = createDefaultProgress();
        this.save();
    }
}
