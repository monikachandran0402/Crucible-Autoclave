import { CONFIG } from './config.js';

/**
 * Unified keyboard and pointer input manager.
 * Maps pointer coordinates into the virtual game resolution.
 */
export class InputManager {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {import('./renderer.js').Renderer} renderer
     */
    constructor(canvas, renderer) {
        this._canvas = canvas;
        this._renderer = renderer;

        /** @type {Set<string>} */
        this._keysDown = new Set();
        /** @type {Set<string>} */
        this._keysPressed = new Set();
        /** @type {Set<string>} */
        this._keysReleased = new Set();

        this.pointer = {
            x: CONFIG.CANVAS_WIDTH / 2,
            y: CONFIG.CANVAS_HEIGHT / 2,
            isDown: false,
            justPressed: false,
            inside: false,
        };

        this._onKeyDown = this._onKeyDown.bind(this);
        this._onKeyUp = this._onKeyUp.bind(this);
        this._onPointerMove = this._onPointerMove.bind(this);
        this._onPointerDown = this._onPointerDown.bind(this);
        this._onPointerUp = this._onPointerUp.bind(this);
        this._onPointerLeave = this._onPointerLeave.bind(this);
        this._onBlur = this._onBlur.bind(this);
    }

    attach() {
        window.addEventListener('keydown', this._onKeyDown, { passive: false });
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);

        this._canvas.addEventListener('pointermove', this._onPointerMove);
        this._canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointerup', this._onPointerUp);
        this._canvas.addEventListener('pointerleave', this._onPointerLeave);
    }

    detach() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);

        this._canvas.removeEventListener('pointermove', this._onPointerMove);
        this._canvas.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointerup', this._onPointerUp);
        this._canvas.removeEventListener('pointerleave', this._onPointerLeave);
    }

    /**
     * Call at the end of every fixed simulation step to clear one-frame edge states.
     */
    endFrame() {
        this._keysPressed.clear();
        this._keysReleased.clear();
        this.pointer.justPressed = false;
    }

    /** @param {string | string[]} codes */
    isDown(codes) {
        const list = Array.isArray(codes) ? codes : [codes];
        return list.some((code) => this._keysDown.has(code));
    }

    /** @param {string | string[]} codes */
    wasPressed(codes) {
        const list = Array.isArray(codes) ? codes : [codes];
        return list.some((code) => this._keysPressed.has(code));
    }

    /** @param {string | string[]} codes */
    wasReleased(codes) {
        const list = Array.isArray(codes) ? codes : [codes];
        return list.some((code) => this._keysReleased.has(code));
    }

    /**
     * Returns a normalized 2D movement vector from configured directional keys.
     */
    getMoveVector() {
        let x = 0;
        let y = 0;
        if (this.isDown(CONFIG.KEYS.MOVE_LEFT)) x -= 1;
        if (this.isDown(CONFIG.KEYS.MOVE_RIGHT)) x += 1;
        if (this.isDown(CONFIG.KEYS.MOVE_UP)) y -= 1;
        if (this.isDown(CONFIG.KEYS.MOVE_DOWN)) y += 1;

        const len = Math.hypot(x, y);
        if (len > 1) {
            x /= len;
            y /= len;
        }
        return { x, y };
    }

    _onKeyDown(event) {
        const code = event.code;
        if (
            ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
        ) {
            event.preventDefault();
        }
        if (!this._keysDown.has(code)) {
            this._keysPressed.add(code);
        }
        this._keysDown.add(code);
    }

    _onKeyUp(event) {
        const code = event.code;
        this._keysDown.delete(code);
        this._keysReleased.add(code);
    }

    _onPointerMove(event) {
        const coords = this._renderer.screenToWorld(event.clientX, event.clientY);
        this.pointer.x = coords.x;
        this.pointer.y = coords.y;
        this.pointer.inside = true;
    }

    _onPointerDown(event) {
        const coords = this._renderer.screenToWorld(event.clientX, event.clientY);
        this.pointer.x = coords.x;
        this.pointer.y = coords.y;
        this.pointer.isDown = true;
        this.pointer.justPressed = true;
        this.pointer.inside = true;
    }

    _onPointerUp() {
        this.pointer.isDown = false;
    }

    _onPointerLeave() {
        this.pointer.inside = false;
    }

    _onBlur() {
        this._keysDown.clear();
        this._keysPressed.clear();
        this._keysReleased.clear();
        this.pointer.isDown = false;
        this.pointer.justPressed = false;
    }
}
