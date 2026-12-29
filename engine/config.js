/**
 * Global configuration and shared constants for Crucible Autoclave.
 */
export const CONFIG = Object.freeze({
    TITLE: 'Crucible Autoclave',
    VERSION: '0.20.0',
    PHASE: 'PHASE 20',

    // Virtual logical resolution (aspect ratio 16:9)
    CANVAS_WIDTH: 1280,
    CANVAS_HEIGHT: 720,

    // Fixed-timestep simulation settings
    TARGET_FPS: 60,
    FIXED_STEP_MS: 1000 / 60,
    MAX_FRAME_DELTA_MS: 100,
    MAX_FIXED_STEPS_PER_FRAME: 5,
    MAX_DPR: 2,

    // Visual & animation tuning
    AMBIENT_PARTICLE_COUNT: 42,
    DEBUG_HISTORY_SIZE: 60,

    // Visual palette (synced with style.css custom properties)
    COLORS: Object.freeze({
        bgDeep: '#090b0f',
        bgPanel: '#12161f',
        gridMinor: 'rgba(130, 152, 184, 0.06)',
        gridMajor: 'rgba(130, 152, 184, 0.14)',
        steel: '#3e4a5c',
        steelLight: '#7b8ca3',
        amber: '#f59e0b',
        ember: '#ef5b25',
        cyan: '#38bdf8',
        text: '#e6edf7',
        textMuted: '#8e9db3',
    }),

    // Default keyboard bindings
    KEYS: Object.freeze({
        PAUSE: ['Escape', 'KeyP'],
        CONFIRM: ['Enter', 'Space'],
        DEBUG_TOGGLE: ['Backquote', 'F3'],
        RESET: ['KeyR'],
        MOVE_UP: ['KeyW', 'ArrowUp'],
        MOVE_DOWN: ['KeyS', 'ArrowDown'],
        MOVE_LEFT: ['KeyA', 'ArrowLeft'],
        MOVE_RIGHT: ['KeyD', 'ArrowRight'],
        DASH: ['ShiftLeft', 'ShiftRight', 'Space'],
        INTERACT: ['KeyE', 'KeyF'],
    }),

    // Playable Foundry Operator tuning
    PLAYER: Object.freeze({
        SPAWN: Object.freeze({ x: 640, y: 516 }),
        RADIUS: 16,
        MOVE_SPEED: 255,
        DASH_SPEED: 620,
        DASH_DURATION: 0.16,
        DASH_COOLDOWN: 0.55,
        DASH_COST: 32,
        ACCEL: 14,
        FRICTION: 12,
        MAX_HEALTH: 100,
        MAX_STAMINA: 100,
        STAMINA_REGEN: 34,
        STAMINA_REGEN_DELAY: 0.35,
        INVULN_DURATION: 0.75,
        BOUNDS: Object.freeze({
            minX: 54,
            maxX: 1226,
            minY: 220,
            maxY: 662,
        }),
    }),
});

export const GAME_STATES = Object.freeze({
    BOOT: 'boot',
    MENU: 'menu',
    LEVEL_SELECT: 'level_select',
    SETTINGS: 'settings',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAMEOVER: 'gameover',
    VICTORY: 'victory',
});
