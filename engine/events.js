/**
 * Lightweight publish/subscribe event bus for decoupled communication
 * between the game engine, gameplay systems, levels, and UI.
 */
export class EventBus {
    constructor() {
        /** @type {Map<string, Set<Function>>} */
        this._listeners = new Map();
    }

    /**
     * Subscribe to an event. Returns an unsubscribe function.
     * @param {string} event
     * @param {Function} handler
     * @returns {() => void}
     */
    on(event, handler) {
        if (!this._listeners.has(event)) {
            this._listeners.set(event, new Set());
        }
        const handlers = this._listeners.get(event);
        handlers.add(handler);
        return () => this.off(event, handler);
    }

    /**
     * Subscribe to an event for a single invocation.
     * @param {string} event
     * @param {Function} handler
     * @returns {() => void}
     */
    once(event, handler) {
        const wrapper = (...args) => {
            this.off(event, wrapper);
            handler(...args);
        };
        return this.on(event, wrapper);
    }

    /**
     * Unsubscribe a previously registered listener.
     * @param {string} event
     * @param {Function} handler
     */
    off(event, handler) {
        const handlers = this._listeners.get(event);
        if (!handlers) return;
        handlers.delete(handler);
        if (handlers.size === 0) {
            this._listeners.delete(event);
        }
    }

    /**
     * Emit an event with optional payload.
     * @param {string} event
     * @param {*} payload
     */
    emit(event, payload) {
        const handlers = this._listeners.get(event);
        if (!handlers) return;
        for (const handler of [...handlers]) {
            handler(payload);
        }
    }

    /**
     * Remove all listeners (or all listeners for a specific event).
     * @param {string} [event]
     */
    clear(event) {
        if (event) {
            this._listeners.delete(event);
        } else {
            this._listeners.clear();
        }
    }
}
