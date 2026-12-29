import { CONFIG, GAME_STATES } from './config.js';
import { EventBus } from './events.js';
import { GameLoop } from './loop.js';
import { Renderer } from './renderer.js';
import { InputManager } from './input.js';
import { AssetManager } from './assets.js';
import { createInitialState } from './state.js';
import { LevelLoader } from '../levels/levelLoader.js';
import { SystemManager } from '../systems/systemManager.js';
import { EntitySystem } from '../systems/entitySystem.js';
import { PhysicsSystem } from '../systems/physicsSystem.js';
import { AutoclaveSystem } from '../systems/autoclaveSystem.js';
import { AudioSystem } from '../systems/audioSystem.js';
import { UIManager } from '../ui/uiManager.js';

/**
 * Core game orchestrator connecting engine subsystems, levels,
 * gameplay systems, and UI.
 */
export class Game {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {HTMLElement} uiRoot
     */
    constructor(canvas, uiRoot) {
        this.events = new EventBus();
        this.assets = new AssetManager();
        this.renderer = new Renderer(canvas);
        this.input = new InputManager(canvas, this.renderer);
        this.levelLoader = new LevelLoader();
        this.systems = new SystemManager();
        this.state = createInitialState();

        this.currentLevel = null;

        // Register core gameplay systems in update order
        this.entitySystem = new EntitySystem();
        this.physicsSystem = new PhysicsSystem();
        this.autoclaveSystem = new AutoclaveSystem();
        this.audioSystem = new AudioSystem(this.assets);

        this.systems
            .register('entities', this.entitySystem)
            .register('physics', this.physicsSystem)
            .register('autoclave', this.autoclaveSystem)
            .register('audio', this.audioSystem);

        this.ui = new UIManager(uiRoot, this.events, this);

        this.loop = new GameLoop({
            onFixedUpdate: (dt) => this.update(dt),
            onRender: (alpha, dt) => this.render(alpha, dt),
        });

        this._registerEventHandlers();
    }

    async init() {
        this.input.attach();
        this.ui.init();

        // Preload asset manifest (empty in Phase 01, ready for Phase 02+)
        await this.assets.loadManifest({});

        // Initialize all registered gameplay systems
        this.systems.init(this);

        // Load starter chamber level in standby mode
        this.loadLevel('level-01');

        // Transition to title menu and begin loop
        this.setState(GAME_STATES.MENU);
        this.loop.start();

        this.events.emit('engine:ready', { version: CONFIG.VERSION });
    }

    destroy() {
        this.loop.stop();
        this.input.detach();
        this.renderer.destroy();
        this.ui.destroy();
        this.events.clear();
    }

    setState(nextMode) {
        const previousMode = this.state.mode;
        if (previousMode === nextMode) return;
        this.state.mode = nextMode;
        this.events.emit('state:change', { from: previousMode, to: nextMode });
    }

    loadLevel(levelId) {
        const level = this.levelLoader.load(levelId);
        this.currentLevel = level;
        this.state.currentLevelId = level.id;
        this.state.elapsedTime = 0;

        // Reset chamber telemetry to level defaults
        Object.assign(this.state.autoclave, level.autoclave);
        this.systems.reset(this, level);

        this.events.emit('level:loaded', { level });
        return level;
    }

    startGame(levelId = 'level-01') {
        this.loadLevel(levelId);
        this.state.sessionTime = 0;
        this.state.score = 0;
        this.setState(GAME_STATES.PLAYING);
    }

    togglePause() {
        if (this.state.mode === GAME_STATES.PLAYING) {
            this.setState(GAME_STATES.PAUSED);
        } else if (this.state.mode === GAME_STATES.PAUSED) {
            this.setState(GAME_STATES.PLAYING);
        }
    }

    restartLevel() {
        if (!this.currentLevel) return;
        this.loadLevel(this.currentLevel.id);
        this.setState(GAME_STATES.PLAYING);
    }

    returnToMenu() {
        this.loadLevel('level-01');
        this.setState(GAME_STATES.MENU);
    }

    toggleMute() {
        this.state.muted = !this.state.muted;
        this.audioSystem.setMuted(this.state.muted);
        this.events.emit('audio:mute', { muted: this.state.muted });
    }

    toggleDebug() {
        this.state.debug = !this.state.debug;
        this.events.emit('debug:toggle', { enabled: this.state.debug });
    }

    update(dt) {
        this.state.sessionTime += dt;

        // Global shortcuts
        if (this.input.wasPressed(CONFIG.KEYS.DEBUG_TOGGLE)) {
            this.toggleDebug();
        }
        if (this.input.wasPressed(CONFIG.KEYS.PAUSE)) {
            this.togglePause();
        }
        if (
            this.state.mode === GAME_STATES.MENU &&
            this.input.wasPressed(CONFIG.KEYS.CONFIRM)
        ) {
            this.startGame();
        }
        if (
            this.state.mode === GAME_STATES.PLAYING &&
            this.input.wasPressed(CONFIG.KEYS.RESET)
        ) {
            this.restartLevel();
        }

        // Simulation systems tick only while actively playing
        if (this.state.mode === GAME_STATES.PLAYING) {
            this.state.elapsedTime += dt;
            this.systems.update(dt, this);
        }

        // Push live snapshot to UI
        this.ui.update(dt, this.state);

        // Clear one-frame input edge flags
        this.input.endFrame();
    }

    render(_alpha, _dt) {
        this.renderer.beginFrame();
        this.renderer.drawBlueprintGrid();
        this.renderer.drawChamberPreview(
            this.state,
            this.state.sessionTime,
            this.currentLevel
        );

        // Allow systems (e.g. entities, particles) to render into the chamber layer
        this.systems.render(this.renderer, this);

        if (this.state.debug) {
            this.renderer.drawDebugOverlay({
                fps: this.loop.fps,
                mode: this.state.mode,
                pointer: this.input.pointer,
                entityCount: this.entitySystem.count,
                levelId: this.currentLevel?.id ?? null,
            });
        }

        this.renderer.endFrame();
    }

    _registerEventHandlers() {
        this.events.on('ui:start', () => this.startGame());
        this.events.on('ui:resume', () => this.togglePause());
        this.events.on('ui:pause', () => this.togglePause());
        this.events.on('ui:restart', () => this.restartLevel());
        this.events.on('ui:menu', () => this.returnToMenu());
        this.events.on('ui:mute', () => this.toggleMute());
        this.events.on('ui:debug', () => this.toggleDebug());
    }
}
