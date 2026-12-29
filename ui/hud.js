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
        this.elPressureBox = root.querySelector('[data-hud="pressure-box"]');
        this.elPressureZone = root.querySelector('[data-hud="pressure-zone"]');
        this.elPressureMarker = root.querySelector('[data-hud="pressure-marker"]');
        this.elPressureSafeZone = root.querySelector('[data-hud="pressure-safe-zone"]');
        this.elIntegrity = root.querySelector('[data-hud="integrity"]');
        this.elTrays = root.querySelector('[data-hud="trays"]');
        this.elTrayStatus = root.querySelector('[data-hud="tray-status"]');
        this.elTrayBar = root.querySelector('[data-hud="tray-bar"]');
        this.elScore = root.querySelector('[data-hud="score"]');
        this.elValveBox = root.querySelector('[data-hud="valve-box"]');
        this.elValveCount = root.querySelector('[data-hud="valve-count"]');
        this.elValvePips = root.querySelectorAll('[data-hud="valve-pip"]');
        this.elObjSafe = root.querySelector('[data-hud="obj-safe"]');
        this.elObjBatch = root.querySelector('[data-hud="obj-batch"]');
        this.elObjBatchNum = root.querySelector('[data-hud="obj-batch-num"]');
        this.elObjValves = root.querySelector('[data-hud="obj-valves"]');
        this.elLaneIntake = root.querySelector('[data-hud="lane-intake"]');
        this.elLaneChamber = root.querySelector('[data-hud="lane-chamber"]');
        this.elLaneDischarge = root.querySelector('[data-hud="lane-discharge"]');
        this.elHazMolten = root.querySelector('[data-hud="haz-molten"]');
        this.elHazCooling = root.querySelector('[data-hud="haz-cooling"]');
        this.elHazSolid = root.querySelector('[data-hud="haz-solid"]');
        this.elHazAlert = root.querySelector('[data-hud="haz-alert"]');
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
            const arrow =
                state.autoclave.pressureTrend === 'RISING'
                    ? ' ▲'
                    : state.autoclave.pressureTrend === 'FALLING'
                      ? ' ▼'
                      : '';
            this.elPressure.textContent = `${state.autoclave.pressure.toFixed(2)} atm${arrow}`;
        }
        if (this.elPressureBox && state.autoclave) {
            const { pressure, minPressure = 1, maxPressure = 12, safeMin = 3.5, safeMax = 8.5, pressureZone = 'SAFE', warningLevel = 0 } = state.autoclave;
            const span = Math.max(0.1, maxPressure - minPressure);
            const pct = Math.max(0, Math.min(100, ((pressure - minPressure) / span) * 100));
            const safeLeft = Math.max(0, Math.min(100, ((safeMin - minPressure) / span) * 100));
            const safeWidth = Math.max(0, Math.min(100 - safeLeft, ((safeMax - safeMin) / span) * 100));

            if (this.elPressureMarker) this.elPressureMarker.style.left = `${pct.toFixed(1)}%`;
            if (this.elPressureSafeZone) {
                this.elPressureSafeZone.style.left = `${safeLeft.toFixed(1)}%`;
                this.elPressureSafeZone.style.width = `${safeWidth.toFixed(1)}%`;
            }
            if (this.elPressureZone) {
                this.elPressureZone.textContent = pressureZone === 'CRITICAL' ? 'CRIT' : pressureZone;
            }
            this.elPressureBox.classList.toggle('is-warning', warningLevel === 1 && pressureZone !== 'LOW');
            this.elPressureBox.classList.toggle('is-low', pressureZone === 'LOW');
            this.elPressureBox.classList.toggle('is-critical', warningLevel >= 2 && pressureZone !== 'LOW');
        }
        if (this.elIntegrity) {
            this.elIntegrity.textContent = `${Math.round(state.autoclave.integrity)}%`;
        }
        if (this.elTrays && state.trays) {
            this.elTrays.textContent = `${state.trays.completed}/${state.trays.total}`;
            if (this.elTrayStatus) {
                this.elTrayStatus.textContent =
                    state.trays.status === 'STERILIZING'
                        ? `${Math.floor(state.trays.activeProgress ?? 0)}%`
                        : state.trays.status === 'PAUSED'
                          ? 'HOLD'
                          : state.trays.status === 'EXITING'
                            ? 'EXIT'
                            : state.trays.status === 'COMPLETE'
                              ? 'DONE'
                              : 'LOAD';
            }
            if (this.elTrayBar) {
                const pct = Math.max(0, Math.min(100, state.trays.activeProgress ?? 0));
                this.elTrayBar.style.width = `${pct.toFixed(1)}%`;
            }
        }
        if (this.elObjSafe && state.autoclave) {
            const safeMin = state.autoclave.safeMin ?? 3.5;
            const safeMax = state.autoclave.safeMax ?? 8.5;
            this.elObjSafe.classList.toggle('is-done', state.autoclave.pressureZone === 'SAFE');
            const dot = this.elObjSafe.querySelector('.obj-dot');
            if (dot && dot.nextSibling) {
                dot.nextSibling.textContent = `Keep pressure in safe band (${safeMin}–${safeMax})`;
            }
        }
        if (this.elObjBatch && state.trays) {
            if (this.elObjBatchNum) {
                this.elObjBatchNum.textContent = `${state.trays.completed}/${state.trays.total}`;
            }
            this.elObjBatch.classList.toggle('is-done', state.trays.completed >= state.trays.total);
        }
        if (this.elObjValves && state.valves) {
            this.elObjValves.classList.toggle('is-done', (state.valves.activations ?? 0) > 0);
        }
        if (state.conveyors) {
            updateLanePill(this.elLaneIntake, 'L1', state.conveyors.intake);
            updateLanePill(this.elLaneChamber, 'L2', state.conveyors.chamber);
            updateLanePill(this.elLaneDischarge, 'L3', state.conveyors.discharge);
        }
        if (state.slag) {
            if (this.elHazMolten) this.elHazMolten.textContent = `M: ${state.slag.molten}`;
            if (this.elHazCooling) this.elHazCooling.textContent = `C: ${state.slag.cooling}`;
            if (this.elHazSolid) this.elHazSolid.textContent = `S: ${state.slag.solidified}`;
        }
        if (this.elHazAlert) {
            const crit = (state.autoclave?.warningLevel ?? 0) >= 2;
            const rev = Boolean(state.valves?.reversalArmed);
            const revNow = (state.valves?.reversalFlash ?? 0) > 0;
            const label = revNow
                ? 'REVERSAL!'
                : crit
                  ? 'PRESSURE!'
                  : rev
                    ? 'REV 2/3'
                    : '';
            this.elHazAlert.textContent = label || 'OK';
            this.elHazAlert.classList.toggle('is-hidden', !label);
        }
        if (this.elScore) {
            this.elScore.textContent = String(state.score ?? 0);
        }
        if (this.elValveCount && state.valves) {
            const act = state.valves.activations ?? 0;
            const prog = state.valves.cycleProgress ?? 0;
            const armed = Boolean(state.valves.reversalArmed);
            const flash = (state.valves.reversalFlash ?? 0) > 0;
            this.elValveCount.textContent = flash ? 'REV!' : `${act} (${prog}/3)`;
            if (this.elValveBox) {
                this.elValveBox.classList.toggle('is-armed', armed && !flash);
                this.elValveBox.classList.toggle('is-reversing', flash);
            }
            if (this.elValvePips?.length) {
                this.elValvePips.forEach((pip, idx) => {
                    pip.classList.toggle('is-filled', flash || idx < prog);
                    pip.classList.toggle('is-warn', armed && !flash && idx < prog);
                    pip.classList.toggle('is-rev', flash);
                });
            }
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

function updateLanePill(el, tag, laneState) {
    if (!el) return;
    const isRev = laneState === 'REVERSE';
    const isStop = laneState === 'STOPPED';
    el.textContent = isRev ? `${tag} ◀ REV` : isStop ? `${tag} ■ STOP` : `${tag} ▶ FWD`;
    el.classList.toggle('is-fwd', !isRev && !isStop);
    el.classList.toggle('is-rev', isRev);
    el.classList.toggle('is-stop', isStop);
}

function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(whole / 60)).padStart(2, '0');
    const secs = String(whole % 60).padStart(2, '0');
    return `${mins}:${secs}`;
}
