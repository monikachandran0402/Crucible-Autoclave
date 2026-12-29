/**
 * Coordinates lifecycle, update ordering, and rendering for gameplay systems.
 */
export class SystemManager {
    constructor() {
        /** @type {Array<{ name: string, system: Object, enabled: boolean }>} */
        this._entries = [];
    }

    register(name, system, enabled = true) {
        if (this._entries.some((entry) => entry.name === name)) {
            throw new Error(`System "${name}" is already registered`);
        }
        this._entries.push({ name, system, enabled });
        return this;
    }

    get(name) {
        return this._entries.find((entry) => entry.name === name)?.system ?? null;
    }

    setEnabled(name, enabled) {
        const entry = this._entries.find((item) => item.name === name);
        if (entry) {
            entry.enabled = enabled;
        }
    }

    init(game) {
        for (const { system } of this._entries) {
            system.init?.(game);
        }
    }

    reset(game, level) {
        for (const { system } of this._entries) {
            system.reset?.(game, level);
        }
    }

    update(dt, game) {
        for (const { system, enabled } of this._entries) {
            if (enabled) {
                system.update?.(dt, game);
            }
        }
    }

    render(renderer, game) {
        for (const { system, enabled } of this._entries) {
            if (enabled) {
                system.render?.(renderer, game);
            }
        }
    }
}
