/**
 * Manages all menu overlay screens:
 * Main Menu, Level Select (4 cards), Settings, Pause, Game Over, and Victory.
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
        this.levelOverlay = root.querySelector('[data-screen="level_select"]');
        this.settingsOverlay = root.querySelector('[data-screen="settings"]');
        this.pauseOverlay = root.querySelector('[data-screen="pause"]');
        this.gameOverOverlay = root.querySelector('[data-screen="gameover"]');
        this.victoryOverlay = root.querySelector('[data-screen="victory"]');

        this.elLevelGrid = root.querySelector('[data-ui="level-grid"]');
        this.elSaveSummary = root.querySelector('[data-ui="save-summary"]');
        this.elVolumeSlider = root.querySelector('[data-ui="volume-slider"]');
        this.elVolumeValue = root.querySelector('[data-ui="volume-value"]');
        this.btnSoundToggle = root.querySelector('[data-ui="sound-toggle"]');
        this.btnFullscreen = root.querySelector('[data-ui="fullscreen-toggle"]');

        this.elGameOverReason = root.querySelector('[data-ui="gameover-reason"]');
        this.elGameOverScore = root.querySelector('[data-ui="gameover-score"]');
        this.elGameOverTrays = root.querySelector('[data-ui="gameover-trays"]');
        this.elVictoryLevel = root.querySelector('[data-ui="victory-level"]');
        this.elVictoryScore = root.querySelector('[data-ui="victory-score"]');
        this.elVictoryBest = root.querySelector('[data-ui="victory-best"]');
        this.elVictoryTime = root.querySelector('[data-ui="victory-time"]');
        this.btnNextLevel = root.querySelector('[data-action="next-level"]');

        this._boundClicks = [];
        this._onVolumeInput = this._onVolumeInput.bind(this);
        this._onFullscreenChange = this._onFullscreenChange.bind(this);
    }

    init() {
        const actions = {
            start: 'ui:start',
            'level-select': 'ui:levelSelect',
            settings: 'ui:settings',
            fullscreen: 'ui:fullscreen',
            'toggle-mute': 'ui:mute',
            'next-level': 'ui:nextLevel',
            'reset-progress': 'ui:resetProgress',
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

        this.elVolumeSlider?.addEventListener('input', this._onVolumeInput);
        document.addEventListener('fullscreenchange', this._onFullscreenChange);
        this._onFullscreenChange();
    }

    destroy() {
        for (const { btn, handler } of this._boundClicks) {
            btn.removeEventListener('click', handler);
        }
        this._boundClicks = [];
        this.elVolumeSlider?.removeEventListener('input', this._onVolumeInput);
        document.removeEventListener('fullscreenchange', this._onFullscreenChange);
    }

    _onVolumeInput(event) {
        const pct = Number(event.target.value) || 0;
        if (this.elVolumeValue) this.elVolumeValue.textContent = `${pct}%`;
        this.events.emit('ui:volume', { volume: pct / 100 });
    }

    _onFullscreenChange() {
        if (!this.btnFullscreen) return;
        const isFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
        this.btnFullscreen.textContent = isFs ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN';
    }

    updateAudioState({ muted, volume }) {
        if (this.btnSoundToggle) {
            this.btnSoundToggle.textContent = muted ? 'AUDIO: MUTED' : 'AUDIO: ON';
            this.btnSoundToggle.setAttribute('aria-pressed', String(Boolean(muted)));
        }
        if (typeof volume === 'number') {
            const pct = Math.round(volume * 100);
            if (this.elVolumeSlider) this.elVolumeSlider.value = String(pct);
            if (this.elVolumeValue) this.elVolumeValue.textContent = `${pct}%`;
        }
    }

    renderLevelGrid(levels) {
        if (!this.elLevelGrid) return;
        this.elLevelGrid.innerHTML = '';

        for (const lvl of levels) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `level-card${lvl.unlocked ? '' : ' is-locked'}${lvl.completed ? ' is-completed' : ''}`;
            card.disabled = !lvl.unlocked;
            const tier = lvl.difficulty ?? 'NORMAL';
            const statusText = lvl.completed ? 'CLEARED' : lvl.unlocked ? 'UNLOCKED' : 'LOCKED';
            card.innerHTML = `
                <div class="level-card-top">
                    <span class="level-num">CHAMBER 0${lvl.index}</span>
                    <div class="level-badges">
                        <span class="level-tier tier-${tier.toLowerCase()}">${tier}</span>
                        <span class="level-badge">${statusText}</span>
                    </div>
                </div>
                <div class="level-name">${lvl.name}</div>
                <div class="level-meta">${lvl.trayCount} trays &bull; ${lvl.safeMin}–${lvl.safeMax} atm &bull; Best: ${lvl.bestScore}</div>
            `;
            if (lvl.unlocked) {
                card.addEventListener('click', () => {
                    this.events.emit('ui:start', { levelId: lvl.id });
                });
            }
            this.elLevelGrid.appendChild(card);
        }
    }

    updateSaveSummary(levels) {
        if (!this.elSaveSummary) return;
        const cleared = levels.filter((l) => l.completed).length;
        this.elSaveSummary.textContent = `PROGRESS SAVED: ${cleared}/${levels.length} CHAMBERS CLEARED`;
    }

    renderGameOver({ reason, score, traysCompleted = 0, traysTotal = 0 }) {
        if (this.elGameOverReason) this.elGameOverReason.textContent = reason || 'Simulation failed.';
        if (this.elGameOverScore) this.elGameOverScore.textContent = String(score ?? 0);
        if (this.elGameOverTrays) this.elGameOverTrays.textContent = `${traysCompleted}/${traysTotal}`;
    }

    renderVictory(summary) {
        if (!summary) return;
        if (this.elVictoryLevel) this.elVictoryLevel.textContent = summary.levelName;
        if (this.elVictoryScore) this.elVictoryScore.textContent = String(summary.score ?? 0);
        if (this.elVictoryBest) {
            this.elVictoryBest.textContent = summary.isNewBest
                ? `${summary.bestScore} (NEW BEST!)`
                : String(summary.bestScore ?? 0);
        }
        if (this.elVictoryTime) {
            const whole = Math.max(0, Math.floor(summary.elapsedTime ?? 0));
            const m = String(Math.floor(whole / 60)).padStart(2, '0');
            const s = String(whole % 60).padStart(2, '0');
            this.elVictoryTime.textContent = `${m}:${s}`;
        }
        if (this.btnNextLevel) {
            this.btnNextLevel.classList.toggle('is-hidden', !summary.nextLevelId);
        }
    }

    showScreen(name) {
        this.menuOverlay?.classList.toggle('is-hidden', name !== 'menu');
        this.levelOverlay?.classList.toggle('is-hidden', name !== 'level_select');
        this.settingsOverlay?.classList.toggle('is-hidden', name !== 'settings');
        this.pauseOverlay?.classList.toggle('is-hidden', name !== 'pause');
        this.gameOverOverlay?.classList.toggle('is-hidden', name !== 'gameover');
        this.victoryOverlay?.classList.toggle('is-hidden', name !== 'victory');
    }
}
