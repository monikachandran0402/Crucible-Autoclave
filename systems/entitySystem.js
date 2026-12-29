/**
 * Manages active runtime entities inside the chamber.
 * Ready for crucibles, valves, hazards, and interactive fixtures in later phases.
 */
export class EntitySystem {
    constructor() {
        /** @type {Map<string, Object>} */
        this._entities = new Map();
        this._nextId = 1;
    }

    init(_game) {
        this.clear();
    }

    reset(_game, level) {
        this.clear();
        for (const blueprint of level?.entities ?? []) {
            this.add(blueprint);
        }
    }

    add(entity) {
        const id = entity.id ?? `ent-${this._nextId++}`;
        const record = {
            active: true,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            ...entity,
            id,
        };
        this._entities.set(id, record);
        return record;
    }

    get(id) {
        return this._entities.get(id) ?? null;
    }

    remove(id) {
        return this._entities.delete(id);
    }

    getAll() {
        return [...this._entities.values()];
    }

    get count() {
        return this._entities.size;
    }

    clear() {
        this._entities.clear();
        this._nextId = 1;
    }

    update(dt, game) {
        for (const entity of this._entities.values()) {
            if (!entity.active) continue;
            entity.update?.(dt, game);
        }
    }

    render(renderer, game) {
        for (const entity of this._entities.values()) {
            if (!entity.active) continue;
            entity.render?.(renderer.ctx, game);
        }
    }
}
