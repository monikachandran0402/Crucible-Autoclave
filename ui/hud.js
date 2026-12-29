/**
 * Controls the live in-game HUD telemetry readouts.
 */
export class HudView {
    /**
     * @param {HTMLElement} root
     * @param {import('../engine/events.js').EventBus} events
     */
    constructor(root, events) {
        this.root = root;
        this.events = events;

        this.elLevel = root.querySelector('[data-hud="level"]');
        this.elTimer = root.querySelector('[data-hud="timer"]');
        this.elTemp = root.querySelector('[data-hud="temperature"]');
        this.elPressure = root.querySelector('[data-hud="pressure"]');
        this.elIntegrity = root.querySelector('[data-hud="integrity"]');
        this.elPhase = root.querySelector('[data-hud="phase"]');
        this.btnPause = root.querySelector('[data-action="pause"]');
        this.btnMute = root.querySelector('[data-action="mute"]');

        this._onPause = () => this.events.emit('ui:pause');
        this._onMute = () => this.events.emit('ui:mute');
    }

    init() {
        this.btnPause?.addEventListener('click', this._onPause);
        this.btnMute?.addEventListener('click', this._onMute);
    }

    destroy() {
        this.btnPause?.removeEventListener('click', this._onPause);
        this.btnMute?.removeEventListener('click', this._onMute);
    }

    setVisible(visible) {
        this.root.classList.toggle('is-hidden', !visible);
    }

    setLevelName(name) {
        if (this.elLevel) {
            this.elLevel.textContent = name;
        }
    }

    setMuted(muted) {
        if (this.btnMute) {
            this.btnMute.textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
            this.btnMute.setAttribute('aria-pressed', String(muted));
        }
    }

    update(state) {
        if (this.elTimer) {
            this.elTimer.textContent = formatTime(state.elapsedTime);
        }
        if (this.elTemp) {
            this.elTemp.textContent = `${state.autoclave.temperature.toFixed(1)} °C`;
        }
        if (this.elPressure) {
            this.elPressure.textContent = `${state.autoclave.pressure.toFixed(2)} atm`;
        }
        if (this.elIntegrity) {
            this.elIntegrity.textContent = `${Math.round(state.autoclave.integrity)}%`;
        }
        if (this.elPhase) {
            this.elPhase.textContent = state.autoclave.cyclePhase;
        }
    }
}

function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(whole / 60)).padStart(2, '0');
    const secs = String(whole % 60).padStart(2, '0');
    return `${mins}:${secs}`;
}
