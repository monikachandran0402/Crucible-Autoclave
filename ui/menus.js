/**
 * Manages menu overlay screens (Title / Main Menu, Pause).
 */
export class MenuView {
    /**
     * @param {HTMLElement} root
     * @param {import('../engine/events.js').EventBus} events
     */
    constructor(root, events) {
        this.root = root;
        this.events = events;

        this.menuOverlay = root.querySelector('[data-screen="menu"]');
        this.pauseOverlay = root.querySelector('[data-screen="pause"]');

        this._boundClicks = [];
    }

    init() {
        const actions = {
            start: 'ui:start',
            resume: 'ui:resume',
            restart: 'ui:restart',
            menu: 'ui:menu',
            debug: 'ui:debug',
        };

        for (const [action, eventName] of Object.entries(actions)) {
            const buttons = this.root.querySelectorAll(`[data-action="${action}"]`);
            buttons.forEach((btn) => {
                const handler = () => this.events.emit(eventName);
                btn.addEventListener('click', handler);
                this._boundClicks.push({ btn, handler });
            });
        }
    }

    destroy() {
        for (const { btn, handler } of this._boundClicks) {
            btn.removeEventListener('click', handler);
        }
        this._boundClicks = [];
    }

    showScreen(name) {
        this.menuOverlay?.classList.toggle('is-hidden', name !== 'menu');
        this.pauseOverlay?.classList.toggle('is-hidden', name !== 'pause');
    }
}
