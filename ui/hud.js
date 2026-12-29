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
        this.elHealthBar = root.querySelector('[data-hud="health-bar"]');
        this.elStaminaBar = root.querySelector('[data-hud="stamina-bar"]');
        this.elToast = root.querySelector('[data-hud="toast"]');
        this.btnPause = root.querySelector('[data-action="pause"]');
        this.btnMute = root.querySelector('[data-action="mute"]');

        this._toastTimer = 0;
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

    showToast(message, duration = 2.0) {
        if (!this.elToast) return;
        this.elToast.textContent = message;
        this.elToast.classList.remove('is-hidden');
        this._toastTimer = duration;
    }

    update(state, dt = 0) {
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
        if (this.elHealthBar && state.player) {
            const pct = Math.max(0, Math.min(100, (state.player.health / state.player.maxHealth) * 100));
            this.elHealthBar.style.width = `${pct.toFixed(1)}%`;
        }
        if (this.elStaminaBar && state.player) {
            const pct = Math.max(0, Math.min(100, (state.player.stamina / state.player.maxStamina) * 100));
            this.elStaminaBar.style.width = `${pct.toFixed(1)}%`;
        }
        if (this._toastTimer > 0) {
            this._toastTimer -= dt;
            if (this._toastTimer <= 0 && this.elToast) {
                this.elToast.classList.add('is-hidden');
            }
        }
    }
}

function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(whole / 60)).padStart(2, '0');
    const secs = String(whole % 60).padStart(2, '0');
    return `${mins}:${secs}`;
}
