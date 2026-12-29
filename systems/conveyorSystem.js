import { clamp } from '../engine/animation.js';

/**
 * Multi-lane Conveyor System (Phase 09).
 * Three independent moving lanes spanning the foundry deck:
 *   - intake    (Lane 1 — left feed into autoclave)
 *   - chamber   (Lane 2 — internal autoclave rail)
 *   - discharge (Lane 3 — right sterilized exit line)
 *
 * Each lane supports FORWARD (1), STOPPED (0), and REVERSE (-1) states.
 * Controls: click a lane switch, press E/F near it, or press keys 1 / 2 / 3.
 */
export const CONVEYOR_STATES = Object.freeze({
    FORWARD: 'FORWARD',
    STOPPED: 'STOPPED',
    REVERSE: 'REVERSE',
});

const STATE_ORDER = [
    CONVEYOR_STATES.FORWARD,
    CONVEYOR_STATES.STOPPED,
    CONVEYOR_STATES.REVERSE,
];

export class ConveyorSystem {
    constructor() {
        this.lanes = [];
        this._hoveredLane = null;
        this._nearbyLane = null;
        this._time = 0;
    }

    init(game) {
        this._createLanes(game.currentLevel);
        this._syncState(game.state);
    }

    reset(game, level) {
        this._createLanes(level);
        this._hoveredLane = null;
        this._nearbyLane = null;
        this._time = 0;
        this._syncState(game.state);
    }

    _createLanes(level = null) {
        const defs = [
            {
                id: 'intake',
                label: 'LANE 1 • INTAKE',
                shortLabel: 'L1',
                keyCode: 'Digit1',
                x: 60,
                y: 518,
                w: 416,
                h: 22,
                speed: 96,
                switchX: 432,
                switchY: 500,
                state: CONVEYOR_STATES.FORWARD,
            },
            {
                id: 'chamber',
                label: 'LANE 2 • CHAMBER',
                shortLabel: 'L2',
                keyCode: 'Digit2',
                x: 510,
                y: 486,
                w: 260,
                h: 14,
                speed: 78,
                switchX: 640,
                switchY: 506,
                state: CONVEYOR_STATES.FORWARD,
            },
            {
                id: 'discharge',
                label: 'LANE 3 • EXIT',
                shortLabel: 'L3',
                keyCode: 'Digit3',
                x: 804,
                y: 518,
                w: 416,
                h: 22,
                speed: 96,
                switchX: 848,
                switchY: 500,
                state: CONVEYOR_STATES.FORWARD,
            },
        ];

        const allowed = Array.isArray(level?.activeLanes) ? level.activeLanes : null;
        const speedScale = level?.conveyorSpeedScale ?? 1.0;
        const initialStates = level?.initialConveyorStates ?? null;
        this.lanes = defs
            .filter((d) => !allowed || allowed.includes(d.id))
            .map((d) => {
                const startState =
                    (initialStates && STATE_ORDER.includes(initialStates[d.id])
                        ? initialStates[d.id]
                        : d.state);
                const startDir =
                    startState === CONVEYOR_STATES.FORWARD
                        ? 1
                        : startState === CONVEYOR_STATES.REVERSE
                          ? -1
                          : 0;
                return {
                    ...d,
                    speed: Math.round(d.speed * speedScale),
                    state: startState,
                    scroll: 0,
                    dir: startDir,
                    flash: 0,
                    proximityRadius: 82,
                    clickRadius: 34,
                };
            });
    }

    getLane(id) {
        return this.lanes.find((l) => l.id === id) ?? null;
    }

    getDirection(id) {
        const lane = this.getLane(id);
        return lane ? lane.dir : 1;
    }

    getState(id) {
        const lane = this.getLane(id);
        return lane ? lane.state : CONVEYOR_STATES.FORWARD;
    }

    setLaneState(id, nextState, game, source = 'system') {
        const lane = this.getLane(id);
        if (!lane || !STATE_ORDER.includes(nextState)) return false;
        if (lane.state === nextState) return false;

        lane.state = nextState;
        lane.dir =
            nextState === CONVEYOR_STATES.FORWARD
                ? 1
                : nextState === CONVEYOR_STATES.REVERSE
                  ? -1
                  : 0;
        lane.flash = 0.45;

        this._syncState(game?.state);
        game?.events?.emit('conveyor:changed', {
            lane,
            state: lane.state,
            dir: lane.dir,
            source,
        });
        return true;
    }

    cycleLane(id, game, source = 'keyboard') {
        const lane = this.getLane(id);
        if (!lane) return null;
        const idx = STATE_ORDER.indexOf(lane.state);
        const next = STATE_ORDER[(idx + 1) % STATE_ORDER.length];
        this.setLaneState(id, next, game, source);
        return next;
    }

    update(dt, game) {
        if (dt <= 0) return;
        this._time += dt;

        const input = game.input;
        const player = game.playerSystem?.player;

        // 1. Scroll active conveyor treads smoothly
        for (const lane of this.lanes) {
            if (lane.flash > 0) lane.flash = Math.max(0, lane.flash - dt);
            lane.scroll = (lane.scroll + lane.speed * lane.dir * dt) % 24;
        }

        // 2. Quick-toggle hotkeys: 1 / 2 / 3
        for (const lane of this.lanes) {
            if (input?.wasPressed?.(lane.keyCode)) {
                this.cycleLane(lane.id, game, 'hotkey');
            }
        }

        // 3. Player proximity & pointer hover for lane control switches
        let closest = null;
        let closestDist = Infinity;
        if (player) {
            for (const lane of this.lanes) {
                const d = Math.hypot(player.x - lane.switchX, player.y - lane.switchY);
                if (d <= lane.proximityRadius && d < closestDist) {
                    closest = lane;
                    closestDist = d;
                }
            }
        }
        this._nearbyLane = closest;

        let hovered = null;
        if (input?.pointer?.inside) {
            for (const lane of this.lanes) {
                const d = Math.hypot(
                    input.pointer.x - lane.switchX,
                    input.pointer.y - lane.switchY
                );
                if (d <= lane.clickRadius) {
                    hovered = lane;
                    break;
                }
            }
        }
        this._hoveredLane = hovered;

        // 4. Interact with switch via keyboard (E/F) or click
        if (hovered && input.pointer.justPressed) {
            this.cycleLane(hovered.id, game, 'mouse');
        } else if (closest && input.wasPressed(['KeyC'])) {
            this.cycleLane(closest.id, game, 'keyboard');
        }

        this._syncState(game.state);
    }

    _syncState(state) {
        if (!state?.conveyors) return;
        for (const lane of this.lanes) {
            state.conveyors[lane.id] = lane.state;
        }
    }

    render(renderer, game) {
        if (game.state.mode === 'menu') return;
        const ctx = renderer.ctx;

        ctx.save();
        for (const lane of this.lanes) {
            const isActive = lane.dir !== 0;
            const accent =
                lane.state === CONVEYOR_STATES.FORWARD
                    ? '#22c55e'
                    : lane.state === CONVEYOR_STATES.REVERSE
                      ? '#38bdf8'
                      : '#ef4444';

            // 1. Directional tread overlay chevrons on top of each lane
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(lane.x + 8, lane.y + 1, lane.w - 16, lane.h - 2, 4);
            ctx.clip();

            const step = 24;
            const offset = ((lane.scroll % step) + step) % step;
            ctx.strokeStyle = isActive
                ? lane.dir > 0
                    ? 'rgba(74, 222, 128, 0.5)'
                    : 'rgba(56, 189, 248, 0.55)'
                : 'rgba(239, 68, 68, 0.32)';
            ctx.lineWidth = 2;

            for (let cx = lane.x - step + offset; cx < lane.x + lane.w + step; cx += step) {
                const midY = lane.y + lane.h * 0.5;
                if (lane.dir === 0) {
                    ctx.beginPath();
                    ctx.moveTo(cx, lane.y + 4);
                    ctx.lineTo(cx, lane.y + lane.h - 4);
                    ctx.stroke();
                } else {
                    const arrow = lane.dir * 5;
                    ctx.beginPath();
                    ctx.moveTo(cx - arrow, midY - 4);
                    ctx.lineTo(cx + arrow, midY);
                    ctx.lineTo(cx - arrow, midY + 4);
                    ctx.stroke();
                }
            }
            ctx.restore();

            // 2. Lane status border glow when recently toggled
            if (lane.flash > 0) {
                ctx.strokeStyle = accent;
                ctx.lineWidth = 2.5 * clamp(lane.flash / 0.45, 0, 1);
                ctx.beginPath();
                ctx.roundRect(lane.x, lane.y, lane.w, lane.h, 6);
                ctx.stroke();
            }

            // 3. Compact clickable lane control switch badge
            const isHover = this._hoveredLane?.id === lane.id;
            const isNear = this._nearbyLane?.id === lane.id;
            const sx = lane.switchX;
            const sy = lane.switchY;
            const tag =
                lane.state === CONVEYOR_STATES.FORWARD
                    ? 'FWD ▶'
                    : lane.state === CONVEYOR_STATES.REVERSE
                      ? '◀ REV'
                      : 'STOP ■';
            const pillText = `${lane.shortLabel}: ${tag}`;

            ctx.font = '700 9px "JetBrains Mono", Consolas, monospace';
            const tw = ctx.measureText(pillText).width + 16;

            ctx.fillStyle =
                isHover || isNear
                    ? 'rgba(18, 25, 38, 0.96)'
                    : 'rgba(10, 14, 22, 0.88)';
            ctx.strokeStyle = isHover || isNear ? accent : 'rgba(100, 116, 139, 0.55)';
            ctx.lineWidth = isHover || isNear ? 1.8 : 1.1;
            ctx.beginPath();
            ctx.roundRect(sx - tw / 2, sy - 10, tw, 20, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = accent;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pillText, sx, sy);
        }
        ctx.restore();
    }
}
