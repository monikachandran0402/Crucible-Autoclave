import { CONFIG, GAME_STATES } from './config.js';
import { EventBus } from './events.js';
import { GameLoop } from './loop.js';
import { Renderer } from './renderer.js';
import { InputManager } from './input.js';
import { AssetManager } from './assets.js';
import { AnimationManager, Easing, damp } from './animation.js';
import { Camera } from './camera.js';
import { FoundryEnvironment } from './environment.js';
import { createInitialState } from './state.js';
import { ProgressStorage } from './storage.js';
import { LevelLoader } from '../levels/levelLoader.js';
import { getDifficultyProfile } from '../levels/difficultyConfig.js';
import { getAllLevelDefinitions, getNextLevelDefinition } from '../levels/levelRegistry.js';
import { SystemManager } from '../systems/systemManager.js';
import { EntitySystem } from '../systems/entitySystem.js';
import { PhysicsSystem } from '../systems/physicsSystem.js';
import { AutoclaveSystem } from '../systems/autoclaveSystem.js';
import { AudioSystem } from '../systems/audioSystem.js';
import { PlayerSystem } from '../systems/playerSystem.js';
import { ValveSystem } from '../systems/valveSystem.js';
import { ConveyorSystem } from '../systems/conveyorSystem.js';
import { TraySystem } from '../systems/traySystem.js';
import { SlagSystem } from '../systems/slagSystem.js';
import { CollisionSystem } from '../systems/collisionSystem.js';
import { EffectsSystem } from '../systems/effectsSystem.js';
import { UIManager } from '../ui/uiManager.js';

/**
 * Core game orchestrator connecting engine subsystems, camera,
 * smooth delta-time animations, levels, gameplay systems, and UI.
 */
export class Game {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {HTMLElement} uiRoot
     */
    constructor(canvas, uiRoot) {
        this.events = new EventBus();
        this.storage = new ProgressStorage();
        this.assets = new AssetManager();
        this.renderer = new Renderer(canvas);
        this.input = new InputManager(canvas, this.renderer);
        this.animations = new AnimationManager();
        this.camera = new Camera(CONFIG.CANVAS_WIDTH / 2, CONFIG.CANVAS_HEIGHT / 2);
        this.environment = new FoundryEnvironment();
        this.levelLoader = new LevelLoader();
        this.systems = new SystemManager();
        this.state = createInitialState();

        this.currentLevel = null;

        // Lightweight delta-time ambient particles & interactive impulse ripples
        this._particles = [];
        this._ripples = [];
        this._initAmbientParticles();

        // Register core gameplay systems in update order
        this.entitySystem = new EntitySystem();
        this.physicsSystem = new PhysicsSystem();
        this.playerSystem = new PlayerSystem();
        this.valveSystem = new ValveSystem();
        this.conveyorSystem = new ConveyorSystem();
        this.autoclaveSystem = new AutoclaveSystem();
        this.traySystem = new TraySystem();
        this.slagSystem = new SlagSystem();
        this.collisionSystem = new CollisionSystem();
        this.effectsSystem = new EffectsSystem();
        this.audioSystem = new AudioSystem(this.assets);

        this.systems
            .register('entities', this.entitySystem)
            .register('physics', this.physicsSystem)
            .register('player', this.playerSystem)
            .register('valves', this.valveSystem)
            .register('conveyors', this.conveyorSystem)
            .register('autoclave', this.autoclaveSystem)
            .register('trays', this.traySystem)
            .register('slag', this.slagSystem)
            .register('collision', this.collisionSystem)
            .register('effects', this.effectsSystem)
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

        // Preload asset manifest (ready for future phases)
        await this.assets.loadManifest({});

        // Initialize all registered gameplay systems
        this.systems.init(this);

        // Load starter chamber level in standby mode
        this.loadLevel('level-01');

        // Smooth chamber reveal entrance animation
        this._playChamberReveal();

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
        this.animations.clear();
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

    startGame(levelId = null) {
        const targetId = levelId ?? this.storage.data.lastPlayedLevelId ?? 'level-01';
        this.storage.recordLevelStart(targetId);
        this.loadLevel(targetId);
        this.state.score = 0;
        this.state.gameOverReason = null;
        this.state.lastVictory = null;
        this._playChamberReveal();
        this.triggerPulse(CONFIG.CANVAS_WIDTH / 2, CONFIG.CANVAS_HEIGHT / 2, 'amber');
        this.setState(GAME_STATES.PLAYING);
    }

    openLevelSelect() {
        this.setState(GAME_STATES.LEVEL_SELECT);
    }

    openSettings() {
        this.setState(GAME_STATES.SETTINGS);
    }

    setVolume(volume) {
        const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
        this.audioSystem.setVolume(clamped);
        this.state.volume = clamped;
        this.events.emit('audio:volume', { volume: clamped });
    }

    toggleFullscreen() {
        try {
            if (typeof document === 'undefined') return;
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.().catch(() => { });
            } else {
                document.exitFullscreen?.().catch(() => { });
            }
        } catch {
            // Fullscreen API unsupported or blocked
        }
    }

    startNextLevel() {
        const next = this.currentLevel ? getNextLevelDefinition(this.currentLevel.id) : null;
        if (next) {
            this.startGame(next.id);
        } else {
            this.openLevelSelect();
        }
    }

    triggerGameOver(reason = 'Autoclave breach detected') {
        if (this.state.mode !== GAME_STATES.PLAYING) return;
        this.state.gameOverReason = reason;
        this.camera.addShake(0.45);
        this.setState(GAME_STATES.GAMEOVER);
        this.events.emit('game:gameover', {
            reason,
            score: this.state.score,
            levelId: this.currentLevel?.id ?? null,
        });
    }

    triggerVictory() {
        if (this.state.mode !== GAME_STATES.PLAYING) return;
        const levelId = this.currentLevel?.id ?? 'level-01';
        const nextLevel = getNextLevelDefinition(levelId);
        const result = this.storage.recordVictory(
            levelId,
            this.state.score,
            nextLevel?.id ?? null
        );
        this.state.lastVictory = {
            levelId,
            levelName: this.currentLevel?.name ?? levelId,
            score: this.state.score,
            elapsedTime: this.state.elapsedTime,
            traysCompleted: this.state.trays?.completed ?? 0,
            traysTotal: this.state.trays?.total ?? 0,
            nextLevelId: nextLevel?.id ?? null,
            nextLevelName: nextLevel?.name ?? null,
            ...result,
        };
        this.setState(GAME_STATES.VICTORY);
        this.events.emit('game:victory', this.state.lastVictory);
    }

    getLevelSelectData() {
        return getAllLevelDefinitions().map((lvl) => {
            const prof = getDifficultyProfile(lvl.id);
            return {
                id: lvl.id,
                index: lvl.index,
                name: lvl.name,
                description: lvl.description,
                difficulty: prof?.tier ?? 'NORMAL',
                trayCount: prof?.trayCount ?? lvl.trayCount ?? 3,
                safeMin: prof?.safeMin ?? lvl.autoclave.safeMin,
                safeMax: prof?.safeMax ?? lvl.autoclave.safeMax,
                unlocked: this.storage.isUnlocked(lvl.id),
                completed: this.storage.isCompleted(lvl.id),
                bestScore: this.storage.getBestScore(lvl.id),
            };
        });
    }

    resetProgress() {
        this.storage.reset();
        this.events.emit('progress:reset');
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
        this.state.score = 0;
        this.state.elapsedTime = 0;
        this.state.gameOverReason = null;
        this.state.lastVictory = null;
        this._playChamberReveal();
        this.camera.addShake(0.22);
        this.triggerPulse(CONFIG.CANVAS_WIDTH / 2, CONFIG.CANVAS_HEIGHT / 2, 'cyan');
        this.setState(GAME_STATES.PLAYING);
        this.events.emit('level:restarted', { levelId: this.currentLevel.id });
    }

    returnToMenu() {
        this.loadLevel('level-01');
        this._playChamberReveal();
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

    /**
     * Triggers a smooth shockwave ripple and subtle camera shake impulse.
     */
    triggerPulse(x, y, color = 'amber') {
        this.animations.tween({
            from: 1,
            to: 0,
            duration: 0.55,
            easing: Easing.easeOutCubic,
            onUpdate: (value) => {
                this.state.visuals.corePulse = Math.max(this.state.visuals.corePulse, value);
            },
        });

        const ripple = { x, y, radius: 14, progress: 0, color };
        this._ripples.push(ripple);

        this.animations.tween({
            from: 0,
            to: 1,
            duration: 0.85,
            easing: Easing.easeOutCubic,
            onUpdate: (value) => {
                ripple.progress = value;
                ripple.radius = 14 + value * 240;
            },
            onComplete: () => {
                const idx = this._ripples.indexOf(ripple);
                if (idx !== -1) this._ripples.splice(idx, 1);
            },
        });

        this.camera.addShake(0.18);
    }

    /**
     * Fixed-timestep simulation update (deterministic dt).
     */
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
        // Instant level restart (R) from active play, pause, game over, or victory
        if (
            [GAME_STATES.PLAYING, GAME_STATES.PAUSED, GAME_STATES.GAMEOVER, GAME_STATES.VICTORY].includes(
                this.state.mode
            ) &&
            this.input.wasPressed(CONFIG.KEYS.RESET)
        ) {
            this.restartLevel();
        }
        // Quick retry / advance with Enter on end screens
        if (
            this.state.mode === GAME_STATES.GAMEOVER &&
            this.input.wasPressed(CONFIG.KEYS.CONFIRM)
        ) {
            this.restartLevel();
        } else if (
            this.state.mode === GAME_STATES.VICTORY &&
            this.input.wasPressed(CONFIG.KEYS.CONFIRM)
        ) {
            this.startNextLevel();
        }

        // Handle general floor click pulse (skip if player already clicked a fixture)
        if (this.state.mode === GAME_STATES.PLAYING && this.input.pointer.justPressed) {
            const { x, y } = this.input.pointer;
            const distFromCenter = Math.hypot(
                x - CONFIG.CANVAS_WIDTH / 2,
                y - CONFIG.CANVAS_HEIGHT / 2
            );
            this.triggerPulse(x, y, distFromCenter < 190 ? 'amber' : 'cyan');
        }

        // Subtle frame-rate-independent parallax blending pointer + player position
        const normX = (this.input.pointer.x / CONFIG.CANVAS_WIDTH - 0.5) * 2;
        const normY = (this.input.pointer.y / CONFIG.CANVAS_HEIGHT - 0.5) * 2;
        const pPos = this.playerSystem.position;
        const pNormX = (pPos.x / CONFIG.CANVAS_WIDTH - 0.5) * 2;
        const pNormY = (pPos.y / CONFIG.CANVAS_HEIGHT - 0.5) * 2;
        const parallaxScale = this.state.mode === GAME_STATES.PLAYING ? 12 : 8;
        this.camera.setTarget(
            normX * parallaxScale + pNormX * 8,
            normY * parallaxScale + pNormY * 5
        );
        this.camera.update(dt);

        // Advance active tweens & smoothly decay core pulse
        this.state.visuals.corePulse = damp(this.state.visuals.corePulse, 0, 6, dt);
        this.animations.update(dt);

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

    /**
     * Per-frame variable-rate render pass driven by real frame delta time.
     * @param {number} alpha - Interpolation factor between fixed ticks (0..1)
     * @param {number} dt - Clamped frame delta time in seconds
     */
    render(alpha, dt) {
        const isPaused = this.state.mode === GAME_STATES.PAUSED;
        const visualDt = isPaused ? 0 : dt;

        // Smooth continuous visual clocks driven by frame delta time
        this.state.renderTime += visualDt;
        this.state.visuals.scanAngle = (this.state.visuals.scanAngle + visualDt * 0.85) % (Math.PI * 2);
        this.environment.update(visualDt, this.state);
        this._updateAmbientParticles(visualDt);

        this.renderer.beginFrame();

        // World/foundry layer transformed by camera parallax + shake
        this.renderer.beginCamera(this.camera);
        this.environment.renderBackground(this.renderer.ctx, this.state);
        this.renderer.drawChamberPreview(
            this.state,
            this.state.renderTime,
            this.currentLevel,
            this._ripples
        );
        this.renderer.drawAmbientParticles(this._particles);
        this.systems.render(this.renderer, this);
        this.environment.renderForeground(this.renderer.ctx);
        this.renderer.endCamera();

        // Screen-space reticle, pressure warning overlay & vignette post pass
        if (this.state.mode === GAME_STATES.PLAYING) {
            this.renderer.drawPointerReticle(this.input.pointer);
            this.renderer.drawPressureWarning(
                this.state.autoclave,
                this.state.renderTime
            );
        }
        this.renderer.drawVignette();

        // Live timing & engine diagnostics overlay
        if (this.state.debug) {
            this.renderer.drawDebugOverlay({
                fps: this.loop.fps,
                frameTimeMs: this.loop.frameTimeMs,
                deltaMs: this.loop.deltaTime * 1000,
                alpha,
                droppedSteps: this.loop.droppedSteps,
                mode: this.state.mode,
                pointer: this.input.pointer,
                entityCount: this.entitySystem.count,
                tweenCount: this.animations.activeCount,
                levelId: this.currentLevel?.id ?? null,
                frameHistory: this.loop.getFrameHistory(),
            });
        }

        this.renderer.endFrame();
    }

    _playChamberReveal() {
        this.state.visuals.chamberReveal = 0;
        this.animations.tween({
            from: 0,
            to: 1,
            duration: 0.75,
            easing: Easing.easeOutExpo,
            onUpdate: (value) => {
                this.state.visuals.chamberReveal = value;
            },
        });
    }

    _initAmbientParticles() {
        this._particles = [];
        for (let i = 0; i < CONFIG.AMBIENT_PARTICLE_COUNT; i += 1) {
            this._particles.push(this._spawnParticle(true));
        }
    }

    _spawnParticle(randomizeLife = false) {
        const cx = CONFIG.CANVAS_WIDTH * 0.5;
        const cy = CONFIG.CANVAS_HEIGHT * 0.5;
        const isSteam = Math.random() < 0.38;
        const angle = Math.random() * Math.PI * 2;
        const dist = isSteam ? 120 + Math.random() * 140 : 24 + Math.random() * 165;
        const maxLife = 3.5 + Math.random() * 4.5;

        return {
            kind: isSteam ? 'steam' : 'ember',
            x: cx + Math.cos(angle) * dist,
            y: cy + Math.sin(angle) * dist,
            vx: (Math.random() - 0.5) * (isSteam ? 16 : 22),
            vy: -(12 + Math.random() * (isSteam ? 18 : 26)),
            size: isSteam ? 2.4 + Math.random() * 2.8 : 1.3 + Math.random() * 2.0,
            maxAlpha: isSteam ? 0.16 + Math.random() * 0.12 : 0.32 + Math.random() * 0.34,
            life: randomizeLife ? Math.random() * maxLife : 0,
            maxLife,
        };
    }

    _updateAmbientParticles(dt) {
        if (dt <= 0) return;
        for (let i = 0; i < this._particles.length; i += 1) {
            const p = this._particles[i];
            p.life += dt;
            p.x += p.vx * dt + Math.sin(this.state.renderTime * 1.1 + i) * 6 * dt;
            p.y += p.vy * dt;

            if (p.life >= p.maxLife) {
                this._particles[i] = this._spawnParticle(false);
            }
        }
    }

    _registerEventHandlers() {
        this.events.on('ui:start', (payload) => this.startGame(payload?.levelId ?? null));
        this.events.on('ui:levelSelect', () => this.openLevelSelect());
        this.events.on('ui:settings', () => this.openSettings());
        this.events.on('ui:volume', ({ volume }) => this.setVolume(volume));
        this.events.on('ui:fullscreen', () => this.toggleFullscreen());
        this.events.on('ui:nextLevel', () => this.startNextLevel());
        this.events.on('ui:resetProgress', () => this.resetProgress());
        this.events.on('ui:resume', () => this.togglePause());
        this.events.on('ui:pause', () => this.togglePause());
        this.events.on('ui:restart', () => this.restartLevel());
        this.events.on('ui:menu', () => this.returnToMenu());
        this.events.on('ui:mute', () => this.toggleMute());
        this.events.on('ui:debug', () => this.toggleDebug());

        // End-state hooks
        this.events.on('autoclave:breach', () => {
            this.triggerGameOver('Vessel integrity lost — critical overpressure breach!');
        });
        this.events.on('player:damaged', ({ health }) => {
            if (health <= 0) {
                this.triggerGameOver('Operator incapacitated by molten slag burns.');
            }
        });
        this.events.on('batch:complete', () => {
            this.triggerVictory();
        });
    }
}
