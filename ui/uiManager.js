import { GAME_STATES } from '../engine/config.js';
import { HudView } from './hud.js';
import { MenuView } from './menus.js';

/**
 * Coordinates all DOM-based UI overlays and HUD views.
 * Keeps UI fully decoupled from simulation logic via EventBus.
 */
export class UIManager {
    /**
     * @param {HTMLElement} root
     * @param {import('../engine/events.js').EventBus} events
     * @param {import('../engine/game.js').Game} game
     */
    constructor(root, events, game) {
        this.root = root;
        this.events = events;
        this.game = game;

        const hudEl = root.querySelector('[data-component="hud"]');
        this.hud = hudEl ? new HudView(hudEl, events) : null;
        this.menus = new MenuView(root, events);

        this._unsubscribers = [];
    }

    init() {
        this.hud?.init();
        this.menus.init();

        this._unsubscribers.push(
            this.events.on('state:change', ({ to }) => this._applyState(to)),
            this.events.on('level:loaded', ({ level }) => {
                this.hud?.setLevelName(level.name);
                this._tutorialStep = 0;
                this._activeTutorialSteps = Array.isArray(level.tutorialSteps)
                    ? level.tutorialSteps
                    : null;
                if (this._activeTutorialSteps?.length) {
                    this.hud?.showToast(this._activeTutorialSteps[0].text, 5.0);
                }
            }),
            this.events.on('audio:mute', ({ muted }) => {
                this.hud?.setMuted(muted);
                this.menus.updateAudioState({ muted });
            }),
            this.events.on('audio:volume', ({ volume }) => {
                this.menus.updateAudioState({ volume, muted: this.game.state.muted });
            }),
            this.events.on('player:interact', ({ fixture, source }) => {
                const via = source === 'mouse' ? 'CLICK' : 'KEY';
                this.hud?.showToast(`${fixture.action} — ${fixture.label} [${via}]`, 2.2);
            }),
            this.events.on('player:outOfRange', ({ fixture }) => {
                this.hud?.showToast(`Move closer to ${fixture.label} to interact`, 1.8);
            }),
            this.events.on('valve:activated', ({ valve, pressureRelief, tempRelief }) => {
                if (this._activeTutorialSteps && this._tutorialStep < 2) {
                    this._tutorialStep = 2;
                    this.hud?.showToast(this._activeTutorialSteps[2].text, 5.0);
                } else {
                    this.hud?.showToast(
                        `${valve.label} VENTING — -${pressureRelief.toFixed(1)} atm / -${tempRelief} °C`,
                        2.1
                    );
                }
            }),
            this.events.on('valve:cooldown', ({ valve }) => {
                this.hud?.showToast(
                    `${valve.label} cooling (${valve.cooldownTimer.toFixed(1)}s left)`,
                    1.5
                );
            }),
            this.events.on('pressure:zoneChange', ({ to }) => {
                if (to === 'CRITICAL') {
                    this.hud?.showToast('CRITICAL OVERPRESSURE — VENT VALVES NOW!', 2.6);
                } else if (to === 'HIGH') {
                    this.hud?.showToast('WARNING: Pressure above safe maximum', 2.0);
                } else if (to === 'LOW') {
                    this.hud?.showToast('WARNING: Low pressure stall detected', 2.0);
                } else if (to === 'SAFE') {
                    this.hud?.showToast('Pressure stabilized inside safe range', 1.8);
                }
            }),
            this.events.on('pressure:surge', () => {
                this.hud?.showToast('Furnace pressure surge incoming!', 1.8);
            }),
            this.events.on('tray:complete', ({ tray, completedInBatch, total, duration }) => {
                this.hud?.showToast(
                    `${tray.label} STERILIZED in ${duration.toFixed(1)}s (${completedInBatch}/${total}) +250`,
                    2.2
                );
            }),
            this.events.on('tray:paused', ({ tray }) => {
                this.hud?.showToast(`${tray.label} sterilization paused — unsafe pressure!`, 2.0);
            }),
            this.events.on('tray:resumed', ({ tray }) => {
                this.hud?.showToast(`${tray.label} sterilization resumed`, 1.6);
            }),
            this.events.on('batch:complete', ({ batch }) => {
                this.hud?.showToast(`BATCH 0${batch} COMPLETE! Rolling out next batch...`, 2.4);
            }),
            this.events.on('conveyor:changed', ({ lane, state }) => {
                this.hud?.showToast(`${lane.label}: ${state}`, 1.5);
            }),
            this.events.on('reversal:warning', () => {
                this.hud?.showToast('WARNING: Next valve activation reverses adjacent conveyors!', 2.5);
            }),
            this.events.on('reversal:triggered', ({ valve, reversedLanes }) => {
                const lanes = reversedLanes.map((l) => l.id.toUpperCase()).join(', ');
                this.hud?.showToast(`REVERSAL! ${valve.label} reversed: ${lanes}`, 2.6);
            }),
            this.events.on('slag:hit', ({ damage, state }) => {
                this.hud?.showToast(`OUCH! ${state} slag burn (-${damage} HP)`, 1.7);
            }),
            this.events.on('slag:cleared', () => {
                this.hud?.showToast('Solidified slag cleared! +50', 1.6);
            }),
            this.events.on('collision:trayBlocked', ({ tray }) => {
                this.hud?.showToast(`${tray.label} blocked by solidified slag — clear it!`, 2.0);
            }),
            this.events.on('progress:reset', () => {
                this.menus.renderLevelGrid(this.game.getLevelSelectData());
                this.menus.updateSaveSummary(this.game.getLevelSelectData());
            })
        );

        this._applyState(this.game.state.mode);
    }

    destroy() {
        this.hud?.destroy();
        this.menus.destroy();
        for (const unsub of this._unsubscribers) {
            unsub();
        }
        this._unsubscribers = [];
    }

    update(dt, state) {
        if (state.mode === GAME_STATES.PLAYING) {
            this.hud?.update(state, dt);
        }
    }

    _applyState(mode) {
        if (mode === GAME_STATES.MENU) {
            this.menus.updateSaveSummary(this.game.getLevelSelectData());
            this.menus.showScreen('menu');
            this.hud?.setVisible(false);
        } else if (mode === GAME_STATES.LEVEL_SELECT) {
            this.menus.renderLevelGrid(this.game.getLevelSelectData());
            this.menus.showScreen('level_select');
            this.hud?.setVisible(false);
        } else if (mode === GAME_STATES.SETTINGS) {
            this.menus.updateAudioState({
                muted: this.game.state.muted,
                volume: this.game.audioSystem?.masterVolume ?? 0.7,
            });
            this.menus.showScreen('settings');
            this.hud?.setVisible(false);
        } else if (mode === GAME_STATES.PLAYING) {
            this.menus.showScreen(null);
            this.hud?.setVisible(true);
        } else if (mode === GAME_STATES.PAUSED) {
            this.menus.showScreen('pause');
            this.hud?.setVisible(true);
        } else if (mode === GAME_STATES.GAMEOVER) {
            this.menus.renderGameOver({
                reason: this.game.state.gameOverReason,
                score: this.game.state.score,
                traysCompleted: this.game.state.trays?.completed ?? 0,
                traysTotal: this.game.state.trays?.total ?? 0,
            });
            this.menus.showScreen('gameover');
            this.hud?.setVisible(false);
        } else if (mode === GAME_STATES.VICTORY) {
            this.menus.renderVictory(this.game.state.lastVictory);
            this.menus.showScreen('victory');
            this.hud?.setVisible(false);
        } else {
            this.menus.showScreen(null);
            this.hud?.setVisible(false);
        }
    }
}
