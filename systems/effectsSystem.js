import { CONFIG } from '../engine/config.js';
import { clamp } from '../engine/animation.js';

/**
 * Visual Juice & Effects System (Phase 21).
 * Adds ambient molten-metal shimmer animations, expanding valve &
 * sterilization halo rings, floating score/damage popups, radial spark
 * bursts, and brief warning screen flash overlays.
 */
export class EffectsSystem {
    constructor() {
        this.popups = [];
        this.bursts = [];
        this.moltenBubbles = [];
        this.rings = [];
        this._moltenTimer = 0;
        this.flashAlpha = 0;
        this.flashColor = 'rgba(245, 158, 11, 1)';
        this._unsubscribers = [];
    }

    init(game) {
        this.reset(game);
        this._bindEvents(game?.events, game);
    }

    reset(_game) {
        this.popups = [];
        this.bursts = [];
        this.moltenBubbles = [];
        this.rings = [];
        this._moltenTimer = 0;
        this.flashAlpha = 0;
    }

    destroy() {
        for (const unsub of this._unsubscribers) unsub();
        this._unsubscribers = [];
    }

    spawnPopup(x, y, text, color = '#e6edf7', duration = 1.1) {
        if (this.popups.length >= 24) this.popups.shift();
        this.popups.push({
            x,
            y,
            vy: -42,
            text,
            color,
            life: 0,
            maxLife: duration,
        });
    }

    spawnBurst(x, y, color = '#f59e0b', count = 14) {
        for (let i = 0; i < count; i += 1) {
            if (this.bursts.length >= 120) this.bursts.shift();
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
            const speed = 70 + Math.random() * 140;
            this.bursts.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 1.8 + Math.random() * 2.2,
                color,
                life: 0,
                maxLife: 0.35 + Math.random() * 0.3,
            });
        }
    }

    spawnRing(x, y, maxRadius = 64, color = '#38bdf8', duration = 0.55) {
        if (this.rings.length >= 16) this.rings.shift();
        this.rings.push({
            x,
            y,
            radius: 10,
            maxRadius,
            color,
            life: 0,
            maxLife: duration,
        });
    }

    triggerFlash(color, alpha = 0.24) {
        this.flashColor = color;
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
    }

    _bindEvents(events, game) {
        if (!events || this._unsubscribers.length > 0) return;
        this._unsubscribers.push(
            events.on('valve:activated', ({ valve, pressureRelief }) => {
                this.spawnPopup(
                    valve.x,
                    valve.y - 34,
                    `-${pressureRelief.toFixed(1)} atm`,
                    valve.color === 'cyan' ? '#7dd3fc' : '#fde047',
                    1.0
                );
                this.spawnBurst(
                    valve.x,
                    valve.y,
                    valve.color === 'cyan' ? '#38bdf8' : '#f59e0b',
                    12
                );
                this.spawnRing(
                    valve.x,
                    valve.y,
                    58,
                    valve.color === 'cyan' ? '#38bdf8' : '#f59e0b',
                    0.48
                );
            }),
            events.on('reversal:triggered', () => {
                this.triggerFlash('rgba(239, 68, 68, 1)', 0.22);
                this.spawnPopup(640, 210, 'CONVEYOR REVERSAL!', '#fca5a5', 1.45);
            }),
            events.on('tray:complete', ({ tray }) => {
                this.triggerFlash('rgba(34, 197, 94, 1)', 0.14);
                this.spawnPopup(tray.x, tray.y - 24, '+250 STERILE!', '#4ade80', 1.25);
                this.spawnBurst(tray.x, tray.y, '#4ade80', 16);
                this.spawnRing(tray.x, tray.y, 76, '#4ade80', 0.65);
            }),
            events.on('slag:hit', ({ damage }) => {
                const p = game?.playerSystem?.player;
                this.triggerFlash('rgba(239, 68, 68, 1)', 0.26);
                if (p) {
                    this.spawnPopup(p.x, p.y - 42, `-${damage} HP`, '#f87171', 0.95);
                    this.spawnBurst(p.x, p.y, '#fb923c', 12);
                }
            }),
            events.on('slag:cleared', ({ hazard }) => {
                this.spawnPopup(hazard.x, hazard.y - 22, '+50 CLEARED', '#7dd3fc', 1.0);
                this.spawnBurst(hazard.x, hazard.y, '#94a3b8', 10);
            }),
            events.on('pressure:surge', () => {
                this.triggerFlash('rgba(245, 158, 11, 1)', 0.15);
            })
        );
    }

    update(dt) {
        if (dt <= 0) return;

        if (this.flashAlpha > 0) {
            this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.72);
        }

        // Ambient molten-metal shimmer droplets rising from lower foundry troughs
        this._moltenTimer += dt;
        if (this._moltenTimer >= 0.18 && this.moltenBubbles.length < 28) {
            this._moltenTimer = 0;
            const leftSide = Math.random() < 0.5;
            this.moltenBubbles.push({
                x: leftSide ? 40 + Math.random() * 380 : 860 + Math.random() * 380,
                y: 604 + Math.random() * 14,
                vy: -(16 + Math.random() * 20),
                size: 2.2 + Math.random() * 2.8,
                life: 0,
                maxLife: 0.75 + Math.random() * 0.65,
            });
        }
        for (let i = this.moltenBubbles.length - 1; i >= 0; i -= 1) {
            const mb = this.moltenBubbles[i];
            mb.life += dt;
            if (mb.life >= mb.maxLife) {
                this.moltenBubbles.splice(i, 1);
                continue;
            }
            mb.y += mb.vy * dt;
        }

        // Expanding valve & sterilization halo rings
        for (let i = this.rings.length - 1; i >= 0; i -= 1) {
            const r = this.rings[i];
            r.life += dt;
            if (r.life >= r.maxLife) {
                this.rings.splice(i, 1);
                continue;
            }
            const t = clamp(r.life / r.maxLife, 0, 1);
            r.radius = 10 + (r.maxRadius - 10) * (1 - Math.pow(1 - t, 3));
        }

        for (let i = this.popups.length - 1; i >= 0; i -= 1) {
            const p = this.popups[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                this.popups.splice(i, 1);
                continue;
            }
            p.y += p.vy * dt;
            p.vy *= Math.pow(0.45, dt);
        }

        for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
            const b = this.bursts[i];
            b.life += dt;
            if (b.life >= b.maxLife) {
                this.bursts.splice(i, 1);
                continue;
            }
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vx *= Math.pow(0.25, dt);
            b.vy *= Math.pow(0.25, dt);
        }
    }

    render(renderer) {
        const ctx = renderer.ctx;

        ctx.save();
        // 0. Animated molten-metal shimmer droplets
        for (const mb of this.moltenBubbles) {
            const ratio = clamp(mb.life / mb.maxLife, 0, 1);
            const alpha = Math.sin(ratio * Math.PI) * 0.75;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = ratio < 0.4 ? '#fef08a' : '#f97316';
            ctx.beginPath();
            ctx.arc(mb.x, mb.y, mb.size * (1 - ratio * 0.35), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 0b. Expanding valve & sterilization halo rings
        for (const r of this.rings) {
            const alpha = 1 - clamp(r.life / r.maxLife, 0, 1);
            ctx.globalAlpha = alpha * 0.75;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2.5 * alpha + 0.5;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 1. Radial impact / celebration spark bursts
        for (const b of this.bursts) {
            const alpha = 1 - clamp(b.life / b.maxLife, 0, 1);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.size * (0.6 + alpha * 0.4), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 2. Floating score & status popups
        ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const p of this.popups) {
            const ratio = clamp(p.life / p.maxLife, 0, 1);
            const alpha = ratio < 0.7 ? 1 : (1 - ratio) / 0.3;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillText(p.text, p.x + 1, p.y + 1);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.x, p.y);
        }
        ctx.globalAlpha = 1;

        // 3. Subtle brief screen flash overlay
        if (this.flashAlpha > 0.01) {
            ctx.globalAlpha = this.flashAlpha;
            ctx.fillStyle = this.flashColor;
            ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
            ctx.globalAlpha = 1;
        }
        ctx.restore();
    }
}

