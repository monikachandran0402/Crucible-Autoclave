/**
 * Manages menu overlay screens: Main Menu, Level Select, Pause, Game Over, and Victory.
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
        this.pauseOverlay = root.querySelector('[data-screen="pause"]');
        this.gameOverOverlay = root.querySelector('[data-screen="gameover"]');
        this.victoryOverlay = root.querySelector('[data-screen="victory"]');

        this.elLevelGrid = root.querySelector('[data-ui="level-grid"]');
        this.elSaveSummary = root.querySelector('[data-ui="save-summary"]');
        this.elGameOverReason = root.querySelector('[data-ui="gameover-reason"]');
        this.elGameOverScore = root.querySelector('[data-ui="gameover-score"]');
        this.elVictoryLevel = root.querySelector('[data-ui="victory-level"]');
        this.elVictoryScore = root.querySelector('[data-ui="victory-score"]');
        this.elVictoryBest = root.querySelector('[data-ui="victory-best"]');
        this.btnNextLevel = root.querySelector('[data-action="next-level"]');

        this._boundClicks = [];
    }

    init() {
        const actions = {
            start: 'ui:start',
            'level-select': 'ui:levelSelect',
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
    }

    destroy() {
        for (const { btn, handler } of this._boundClicks) {
            btn.removeEventListener('click', handler);
        }
        this._boundClicks = [];
    }

    renderLevelGrid(levels) {
        if (!this.elLevelGrid) return;
        this.elLevelGrid.innerHTML = '';

        for (const lvl of levels) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `level-card${lvl.unlocked ? '' : ' is-locked'}${lvl.completed ? ' is-completed' : ''}`;
            card.disabled = !lvl.unlocked;
            card.innerHTML = `
                <div class="level-card-top">
                    <span class="level-num">0${lvl.index}</span>
                    <span class="level-badge">${lvl.completed ? 'CLEARED' : lvl.unlocked ? 'READY' : 'LOCKED'}</span>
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

    renderGameOver({ reason, score }) {
        if (this.elGameOverReason) this.elGameOverReason.textContent = reason || 'Simulation failed.';
        if (this.elGameOverScore) this.elGameOverScore.textContent = String(score ?? 0);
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
        if (this.btnNextLevel) {
            this.btnNextLevel.classList.toggle('is-hidden', !summary.nextLevelId);
        }
    }

    showScreen(name) {
        this.menuOverlay?.classList.toggle('is-hidden', name !== 'menu');
        this.levelOverlay?.classList.toggle('is-hidden', name !== 'level_select');
        this.pauseOverlay?.classList.toggle('is-hidden', name !== 'pause');
        this.gameOverOverlay?.classList.toggle('is-hidden', name !== 'gameover');
        this.victoryOverlay?.classList.toggle('is-hidden', name !== 'victory');
    }
}
