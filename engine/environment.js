import { CONFIG } from './config.js';
import { clamp } from './animation.js';

/**
 * Rich, layered 2D industrial foundry environment for Crucible Autoclave.
 * Pre-bakes static architecture (masonry, steel trusses, riveted housings,
 * floor plates, pipe bodies) into an offscreen canvas for high refresh rates,
 * and animates live furnaces, molten metal flow, pouring ladle, conveyors,
 * overhead crane, gears, pistons, pressure gauges, steam plumes, and embers.
 */
export class FoundryEnvironment {
    constructor() {
        this.width = CONFIG.CANVAS_WIDTH;
        this.height = CONFIG.CANVAS_HEIGHT;
        this.time = 0;

        this._staticCanvas = null;
        this._buildStaticBackdrop();

        // Live animated particle & detail pools
        this._steamPuffs = [];
        this._embers = [];
        this._moltenSparks = [];
        this._slagIslands = [];
        this._steamValveTimer = 0;
        this._pourCycle = 0;
        this._sparkTimer = 0;

        // Conveyor belts (left & right feeding inward toward the autoclave)
        this._conveyors = [
            { x: 34, y: 518, w: 388, h: 30, dir: 1, speed: 54 },
            { x: 858, y: 518, w: 388, h: 30, dir: -1, speed: 54 },
        ];
        this._beltItems = this._createInitialBeltItems();

        // Steam relief valve vent nozzles
        this._steamVents = [
            { x: 256, y: 126, vx: 18, vy: -42, phase: 0.0, rate: 2.3 },
            { x: 1024, y: 126, vx: -18, vy: -40, phase: 1.1, rate: 2.7 },
            { x: 392, y: 204, vx: 0, vy: -48, phase: 0.5, rate: 3.1 },
            { x: 892, y: 204, vx: 0, vy: -46, phase: 1.9, rate: 2.5 },
        ];

        // Seed initial embers & cooled slag islands on molten trenches
        for (let i = 0; i < 52; i += 1) {
            this._embers.push(this._spawnEmber(true));
        }
        for (let i = 0; i < 16; i += 1) {
            this._slagIslands.push({
                side: i % 2 === 0 ? -1 : 1,
                t: Math.random(),
                speed: 0.06 + Math.random() * 0.05,
                w: 14 + Math.random() * 18,
                h: 5 + Math.random() * 4,
                yOffset: (Math.random() - 0.5) * 10,
            });
        }
        // Pre-seed a few steam puffs so scene feels alive on frame 1
        for (let i = 0; i < 12; i += 1) {
            const v = this._steamVents[i % this._steamVents.length];
            this._steamPuffs.push({
                x: v.x + (Math.random() - 0.5) * 14,
                y: v.y - Math.random() * 55,
                vx: v.vx + (Math.random() - 0.5) * 14,
                vy: v.vy - Math.random() * 18,
                r: 8 + Math.random() * 10,
                grow: 16 + Math.random() * 10,
                life: Math.random() * 1.4,
                maxLife: 1.6 + Math.random() * 1.0,
            });
        }
    }

    /**
     * Advances all foundry animations using clamped delta time (seconds).
     */
    update(dt, state) {
        if (dt <= 0) return;
        this.time += dt;

        // Pouring ladle cycle (repeats every 9 seconds, pours for ~3.4s)
        this._pourCycle = (this._pourCycle + dt) % 9.0;
        const isPouring = this._pourCycle > 1.2 && this._pourCycle < 4.8;

        // Advance conveyor cargo smoothly
        for (const item of this._beltItems) {
            const belt = this._conveyors[item.beltIndex];
            item.pos += belt.speed * dt;
            if (item.pos > belt.w + 36) {
                item.pos = -36;
                item.type = this._pickCargoType();
            }
        }

        // Advance cooled slag crusts floating on molten troughs
        for (const s of this._slagIslands) {
            s.t += s.speed * dt;
            if (s.t > 1.08) {
                s.t = -0.06;
                s.w = 12 + Math.random() * 18;
                s.yOffset = (Math.random() - 0.5) * 10;
            }
        }

        // Emit periodic pressurized steam puffs
        this._steamValveTimer += dt;
        if (this._steamValveTimer >= 0.08) {
            this._steamValveTimer = 0;
            for (const vent of this._steamVents) {
                const wave = Math.sin(this.time * vent.rate + vent.phase);
                if (wave > 0.25 && this._steamPuffs.length < 72) {
                    this._steamPuffs.push({
                        x: vent.x + (Math.random() - 0.5) * 6,
                        y: vent.y,
                        vx: vent.vx + (Math.random() - 0.5) * 12,
                        vy: vent.vy - Math.random() * 14,
                        r: 5 + Math.random() * 4,
                        grow: 18 + Math.random() * 12,
                        life: 0,
                        maxLife: 1.5 + Math.random() * 1.1,
                    });
                }
            }
        }

        // Update steam puffs
        for (let i = this._steamPuffs.length - 1; i >= 0; i -= 1) {
            const p = this._steamPuffs[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                this._steamPuffs.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt + Math.sin(this.time * 1.7 + i) * 8 * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.4, dt);
            p.r += p.grow * dt;
        }

        // Update rising embers from furnaces & molten channels
        const heatBoost = clamp(1 + (state?.visuals?.corePulse ?? 0) * 1.4, 1, 2.4);
        for (let i = 0; i < this._embers.length; i += 1) {
            const e = this._embers[i];
            e.life += dt;
            e.x += (e.vx + Math.sin(this.time * 2.1 + e.seed) * 16) * dt;
            e.y += e.vy * heatBoost * dt;
            if (e.life >= e.maxLife || e.y < -20) {
                this._embers[i] = this._spawnEmber(false);
            }
        }

        // Molten splash & pouring sparks
        this._sparkTimer += dt;
        if (this._sparkTimer >= 0.05) {
            this._sparkTimer = 0;
            if (isPouring && this._moltenSparks.length < 60) {
                for (let k = 0; k < 2; k += 1) {
                    this._moltenSparks.push(this._spawnSpark(262, 588));
                    this._moltenSparks.push(this._spawnSpark(1018, 588));
                }
            } else if (Math.random() < 0.35 && this._moltenSparks.length < 60) {
                const sx = Math.random() < 0.5 ? 110 + Math.random() * 290 : 880 + Math.random() * 290;
                this._moltenSparks.push(this._spawnSpark(sx, 608 + (Math.random() - 0.5) * 14));
            }
        }

        for (let i = this._moltenSparks.length - 1; i >= 0; i -= 1) {
            const sp = this._moltenSparks[i];
            sp.life += dt;
            if (sp.life >= sp.maxLife) {
                this._moltenSparks.splice(i, 1);
                continue;
            }
            sp.vy += 260 * dt; // gravity
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
        }
    }

    /**
     * Renders the background foundry shell, furnaces, machinery, pipes,
     * molten trenches, pouring stream, and animated conveyors.
     * Drawn BEHIND the central Crucible Autoclave vessel.
     */
    renderBackground(ctx, state) {
        if (this._staticCanvas) {
            ctx.drawImage(this._staticCanvas, 0, 0);
        }

        const pulse = clamp(state?.visuals?.corePulse ?? 0, 0, 1);

        // Background exhaust fans spinning behind louver vents
        this._drawCoolingFan(ctx, 412, 166, 36, this.time * 1.4);
        this._drawCoolingFan(ctx, 868, 166, 36, -this.time * 1.25);

        // Right-wall rotating gear assembly & flywheel
        this._drawGearSystem(ctx, this.time);

        // Left-wall reciprocating pneumatic stamping press
        this._drawPneumaticPress(ctx, this.time);

        // Overhead moving bridge crane & hanging crucible hook
        this._drawOverheadCrane(ctx, this.time);

        // Twin roaring smelting furnaces (left & right)
        this._drawFurnaceFire(ctx, 152, 344, 1, this.time, pulse);
        this._drawFurnaceFire(ctx, 1128, 344, -1, this.time, pulse);

        // Animated pressure gauges on the main steam headers
        this._drawPressureGauge(ctx, 256, 150, 16, 0.52 + Math.sin(this.time * 3.1) * 0.08 + pulse * 0.28);
        this._drawPressureGauge(ctx, 640, 118, 18, 0.44 + Math.sin(this.time * 2.2 + 1) * 0.06 + pulse * 0.34);
        this._drawPressureGauge(ctx, 1024, 150, 16, 0.55 + Math.cos(this.time * 2.8) * 0.07 + pulse * 0.25);

        // Subtle animated steam flow chevron rings inside transparent sight-glass pipes
        this._drawSightGlass(ctx, 470, 96, 86, 18, 1, this.time);
        this._drawSightGlass(ctx, 724, 96, 86, 18, -1, this.time);

        // Flowing molten metal troughs running across the lower foundry floor
        this._drawMoltenChannels(ctx, this.time, pulse);

        // Overhead tilting ladle pouring shimmering molten stream into troughs
        this._drawMoltenPour(ctx, this.time);

        // Dual industrial conveyor belts & moving ore/ingot cargo
        this._drawConveyors(ctx, this.time);

        // Soft pulsing overhead pendant light cones
        this._drawLightCones(ctx, this.time, pulse);
    }

    /**
     * Renders foreground atmospheric elements: steam plumes, embers,
     * sparks, heat haze, and corner steel catwalk silhouettes.
     * Drawn IN FRONT of the central Crucible Autoclave vessel.
     */
    renderForeground(ctx) {
        // Pressurized billowing steam plumes
        ctx.save();
        for (const p of this._steamPuffs) {
            const ratio = clamp(p.life / p.maxLife, 0, 1);
            const alpha = Math.sin(ratio * Math.PI) * 0.22;
            if (alpha <= 0.005) continue;
            const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);
            grad.addColorStop(0, `rgba(210, 232, 250, ${alpha.toFixed(3)})`);
            grad.addColorStop(0.6, `rgba(140, 184, 218, ${(alpha * 0.45).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(140, 184, 218, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Rising furnace embers
        ctx.save();
        for (const e of this._embers) {
            const ratio = clamp(e.life / e.maxLife, 0, 1);
            const alpha = Math.sin(ratio * Math.PI) * e.alpha;
            if (alpha <= 0.01) continue;
            ctx.fillStyle = e.hot
                ? `rgba(255, 224, 130, ${alpha.toFixed(3)})`
                : `rgba(245, 130, 32, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Bright arcing molten sparks with tiny velocity trails
        ctx.save();
        ctx.lineCap = 'round';
        for (const sp of this._moltenSparks) {
            const ratio = clamp(sp.life / sp.maxLife, 0, 1);
            const alpha = (1 - ratio) * 0.95;
            ctx.strokeStyle = `rgba(255, 210, 90, ${alpha.toFixed(3)})`;
            ctx.lineWidth = sp.size;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
            ctx.stroke();
        }
        ctx.restore();

        // Subtle warm lower-floor atmospheric bounce haze
        const floorHaze = ctx.createLinearGradient(0, 520, 0, this.height);
        floorHaze.addColorStop(0, 'rgba(245, 110, 20, 0)');
        floorHaze.addColorStop(1, 'rgba(239, 91, 37, 0.14)');
        ctx.fillStyle = floorHaze;
        ctx.fillRect(0, 520, this.width, this.height - 520);

        // Foreground framing steel catwalk railing silhouettes for depth
        this._drawForegroundFrame(ctx);
    }

    // =========================================================================
    // Static Offscreen Foundry Architecture Bake
    // =========================================================================

    _buildStaticBackdrop() {
        if (typeof document === 'undefined') return;
        const canvas = document.createElement('canvas');
        canvas.width = this.width;
        canvas.height = this.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // 1. Deep smoky foundry wall gradient
        const wallGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        wallGrad.addColorStop(0, '#090c12');
        wallGrad.addColorStop(0.28, '#141923');
        wallGrad.addColorStop(0.66, '#1a1e28');
        wallGrad.addColorStop(0.75, '#13161d');
        wallGrad.addColorStop(1, '#0b0d12');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(0, 0, this.width, this.height);

        // 2. Subtle dark foundry masonry bricks across back wall
        this._bakeBrickWall(ctx);

        // 3. Recessed vertical steel I-beam columns
        const columnXs = [0, 286, 488, 792, 994, 1262];
        for (const cx of columnXs) {
            this._bakeSteelColumn(ctx, cx, 0, 20, 560);
        }

        // 4. Overhead roof truss & gantry crane rail
        this._bakeCeilingTrusses(ctx);

        // 5. Recessed vent louver frames for cooling fans
        this._bakeVentHousing(ctx, 412, 166, 42);
        this._bakeVentHousing(ctx, 868, 166, 42);

        // 6. Central heavy blast-wall arch backing behind the Crucible Autoclave
        const archGrad = ctx.createRadialGradient(640, 360, 120, 640, 360, 290);
        archGrad.addColorStop(0, '#232a36');
        archGrad.addColorStop(0.72, '#141821');
        archGrad.addColorStop(1, '#0b0e14');
        ctx.fillStyle = archGrad;
        ctx.beginPath();
        ctx.arc(640, 360, 252, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2d3748';
        ctx.lineWidth = 8;
        ctx.stroke();

        // Heavy radial support ribs behind central chamber
        ctx.save();
        ctx.translate(640, 360);
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
        ctx.lineWidth = 6;
        for (let i = 0; i < 8; i += 1) {
            const angle = (Math.PI / 4) * i;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * 195, Math.sin(angle) * 195);
            ctx.lineTo(Math.cos(angle) * 248, Math.sin(angle) * 248);
            ctx.stroke();
        }
        ctx.restore();

        // 7. Heavy industrial floor decking (y: 545..720)
        this._bakeFloorDecking(ctx);

        // 8. Molten metal stone trough channels (recessed beds)
        this._bakeMoltenBeds(ctx);

        // 9. Twin cast-iron smelting furnace housings (left & right)
        this._bakeFurnaceHousing(ctx, 152, 344, 1);
        this._bakeFurnaceHousing(ctx, 1128, 344, -1);

        // 10. Network of riveted overhead & vertical steam pipes
        this._bakeSteamPipes(ctx);

        // 11. Left & right conveyor steel support stanchions
        this._bakeConveyorSupports(ctx);

        // 12. Overhead industrial pendant lamp fixtures
        const lampXs = [320, 640, 960];
        for (const lx of lampXs) {
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(lx, 0);
            ctx.lineTo(lx, 46);
            ctx.stroke();

            ctx.fillStyle = '#263041';
            ctx.beginPath();
            ctx.moveTo(lx - 26, 62);
            ctx.lineTo(lx - 10, 44);
            ctx.lineTo(lx + 10, 44);
            ctx.lineTo(lx + 26, 62);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.fillStyle = '#fde68a';
            ctx.fillRect(lx - 10, 60, 20, 4);
        }

        // 13. Central floor pedestal mounting plate beneath the Crucible Autoclave
        const pedGrad = ctx.createLinearGradient(440, 540, 840, 650);
        pedGrad.addColorStop(0, '#27303f');
        pedGrad.addColorStop(0.5, '#354154');
        pedGrad.addColorStop(1, '#1e2532');
        ctx.fillStyle = pedGrad;
        ctx.beginPath();
        ctx.moveTo(476, 546);
        ctx.lineTo(804, 546);
        ctx.lineTo(842, 652);
        ctx.lineTo(438, 652);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Hazard stripe apron along pedestal lip
        this._drawHazardStripe(ctx, 456, 636, 368, 12);

        this._staticCanvas = canvas;
    }

    _bakeBrickWall(ctx) {
        const brickW = 46;
        const brickH = 22;
        ctx.save();
        for (let row = 0; row < 25; row += 1) {
            const y = row * brickH;
            const offset = (row % 2) * (brickW * 0.5);
            for (let x = -brickW; x < this.width + brickW; x += brickW) {
                const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
                const shade = Math.floor(19 + hash * 12);
                ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 11})`;
                ctx.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
            }
        }
        ctx.restore();
    }

    _bakeSteelColumn(ctx, x, y, w, h) {
        const grad = ctx.createLinearGradient(x, y, x + w, y);
        grad.addColorStop(0, '#10151f');
        grad.addColorStop(0.45, '#2b3444');
        grad.addColorStop(0.75, '#1d2431');
        grad.addColorStop(1, '#0d1118');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Rivets down the column face
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        for (let ry = 26; ry < h - 16; ry += 42) {
            ctx.beginPath();
            ctx.arc(x + w * 0.5, ry, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    _bakeCeilingTrusses(ctx) {
        // Upper steel girder band
        ctx.fillStyle = '#0f141d';
        ctx.fillRect(0, 0, this.width, 40);

        ctx.strokeStyle = '#252f3f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x < this.width; x += 64) {
            ctx.moveTo(x, 40);
            ctx.lineTo(x + 32, 4);
            ctx.lineTo(x + 64, 40);
        }
        ctx.stroke();

        // Heavy crane gantry rail bar
        const railGrad = ctx.createLinearGradient(0, 36, 0, 52);
        railGrad.addColorStop(0, '#3a4658');
        railGrad.addColorStop(0.5, '#1f2735');
        railGrad.addColorStop(1, '#10151d');
        ctx.fillStyle = railGrad;
        ctx.fillRect(0, 36, this.width, 14);
        ctx.strokeStyle = '#4f5f76';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 38.5);
        ctx.lineTo(this.width, 38.5);
        ctx.stroke();
    }

    _bakeVentHousing(ctx, cx, cy, r) {
        ctx.fillStyle = '#090c11';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#364152';
        ctx.lineWidth = 6;
        ctx.stroke();
    }

    _bakeFloorDecking(ctx) {
        const floorY = 548;
        const grad = ctx.createLinearGradient(0, floorY, 0, this.height);
        grad.addColorStop(0, '#222834');
        grad.addColorStop(0.18, '#171c25');
        grad.addColorStop(1, '#0b0e14');
        ctx.fillStyle = grad;
        ctx.fillRect(0, floorY, this.width, this.height - floorY);

        // Floor steel plate seam lines (subtle perspective)
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, floorY + 0.5);
        ctx.lineTo(this.width, floorY + 0.5);
        ctx.moveTo(0, floorY + 42);
        ctx.lineTo(this.width, floorY + 42);
        ctx.moveTo(0, floorY + 98);
        ctx.lineTo(this.width, floorY + 98);
        for (let x = 80; x < this.width; x += 120) {
            ctx.moveTo(x, floorY);
            ctx.lineTo(x + (x - 640) * 0.16, this.height);
        }
        ctx.stroke();

        // Top hazard curb strip
        this._drawHazardStripe(ctx, 0, floorY - 6, 440, 8);
        this._drawHazardStripe(ctx, 840, floorY - 6, 440, 8);
    }

    _bakeMoltenBeds(ctx) {
        // Recessed stone/iron troughs carrying molten metal from furnaces toward center
        const drawBed = (x, y, w, h) => {
            ctx.fillStyle = '#0e0a09';
            ctx.fillRect(x, y, w, h);
            ctx.strokeStyle = '#3b3332';
            ctx.lineWidth = 4;
            ctx.strokeRect(x, y, w, h);
        };
        // Left & right main horizontal channels
        drawBed(22, 594, 424, 34);
        drawBed(834, 594, 424, 34);
        // Subtle inner sump grates
        drawBed(482, 658, 316, 26);
    }

    _bakeFurnaceHousing(ctx, cx, cy, side) {
        // Outer cast-iron cupola shell
        const bodyW = 196;
        const bodyH = 340;
        const x = cx - bodyW / 2;
        const y = cy - bodyH / 2 + 24;

        // Exhaust chimney flue rising into the ceiling
        const flueGrad = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
        flueGrad.addColorStop(0, '#141922');
        flueGrad.addColorStop(0.45, '#303b4d');
        flueGrad.addColorStop(1, '#11161e');
        ctx.fillStyle = flueGrad;
        ctx.fillRect(cx - 44, 0, 88, y + 20);

        // Main cylindrical furnace body
        const bodyGrad = ctx.createLinearGradient(x, y, x + bodyW, y);
        bodyGrad.addColorStop(0, '#1a1f29');
        bodyGrad.addColorStop(0.32, '#353e4e');
        bodyGrad.addColorStop(0.68, '#28303e');
        bodyGrad.addColorStop(1, '#12161e');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(x, y, bodyW, bodyH, [36, 36, 8, 8]);
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Heavy forged iron reinforcing bands & copper rivets
        for (const by of [y + 42, y + 98, y + 286, y + 322]) {
            ctx.fillStyle = '#1e2531';
            ctx.fillRect(x - 6, by, bodyW + 12, 16);
            ctx.strokeStyle = '#526077';
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 6, by, bodyW + 12, 16);

            ctx.fillStyle = '#a47044';
            for (let rx = x + 12; rx < x + bodyW - 6; rx += 22) {
                ctx.beginPath();
                ctx.arc(rx, by + 8, 2.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Brick-lined furnace arch opening
        const archW = 122;
        const archH = 148;
        const archX = cx - archW / 2;
        const archY = y + 126;

        ctx.fillStyle = '#1a0c08';
        ctx.beginPath();
        ctx.moveTo(archX, archY + archH);
        ctx.lineTo(archX, archY + 54);
        ctx.arc(cx, archY + 54, archW / 2, Math.PI, 0);
        ctx.lineTo(archX + archW, archY + archH);
        ctx.closePath();
        ctx.fill();

        // Refractory brick ring framing the mouth
        ctx.strokeStyle = '#6c422c';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(archX - 6, archY + archH);
        ctx.lineTo(archX - 6, archY + 54);
        ctx.arc(cx, archY + 54, archW / 2 + 6, Math.PI, 0);
        ctx.lineTo(archX + archW + 6, archY + archH);
        ctx.stroke();

        // Side pouring spout lip protruding toward molten trench
        const spoutX = side === 1 ? cx + 66 : cx - 96;
        ctx.fillStyle = '#2d3748';
        ctx.fillRect(spoutX, archY + archH + 14, 30, 18);
        ctx.strokeStyle = '#526077';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(spoutX, archY + archH + 14, 30, 18);

        // Side steel nameplate plaque
        ctx.fillStyle = '#b87333';
        ctx.fillRect(cx - 32, y + 66, 64, 18);
        ctx.fillStyle = '#1a120a';
        ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(side === 1 ? 'FURNACE A' : 'FURNACE B', cx, y + 75);
    }

    _bakeSteamPipes(ctx) {
        const drawPipe = (x1, y1, x2, y2, thickness, colorTop = '#64748b', colorBot = '#1e293b') => {
            const isHoriz = Math.abs(y2 - y1) < 2;
            const grad = isHoriz
                ? ctx.createLinearGradient(0, y1 - thickness / 2, 0, y1 + thickness / 2)
                : ctx.createLinearGradient(x1 - thickness / 2, 0, x1 + thickness / 2, 0);
            grad.addColorStop(0, colorBot);
            grad.addColorStop(0.32, colorTop);
            grad.addColorStop(0.65, '#364152');
            grad.addColorStop(1, '#0e131b');

            ctx.save();
            ctx.strokeStyle = grad;
            ctx.lineWidth = thickness;
            ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Bolted flange collars every ~140px
            const len = Math.hypot(x2 - x1, y2 - y1);
            const count = Math.max(1, Math.floor(len / 140));
            ctx.fillStyle = '#475569';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            for (let i = 1; i < count; i += 1) {
                const t = i / count;
                const fx = x1 + (x2 - x1) * t;
                const fy = y1 + (y2 - y1) * t;
                if (isHoriz) {
                    ctx.fillRect(fx - 5, fy - thickness * 0.62, 10, thickness * 1.24);
                    ctx.strokeRect(fx - 5, fy - thickness * 0.62, 10, thickness * 1.24);
                } else {
                    ctx.fillRect(fx - thickness * 0.62, fy - 5, thickness * 1.24, 10);
                    ctx.strokeRect(fx - thickness * 0.62, fy - 5, thickness * 1.24, 10);
                }
            }
            ctx.restore();
        };

        // Main overhead copper-brass steam header spanning full foundry
        drawPipe(0, 105, 1280, 105, 22, '#c88d55', '#52341b');

        // Secondary steel pressurized return line
        drawPipe(0, 146, 1280, 146, 14, '#7d92ad', '#1d2735');

        // Vertical drop risers into furnaces & autoclave manifold
        drawPipe(256, 105, 256, 250, 16, '#c88d55', '#52341b');
        drawPipe(1024, 105, 1024, 250, 16, '#c88d55', '#52341b');
        drawPipe(392, 146, 392, 232, 14, '#7d92ad', '#1d2735');
        drawPipe(892, 146, 892, 232, 14, '#7d92ad', '#1d2735');
        drawPipe(540, 105, 540, 180, 14, '#7d92ad', '#1d2735');
        drawPipe(740, 105, 740, 180, 14, '#7d92ad', '#1d2735');

        // Overhead curved manifold elbows into central autoclave crown
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(540, 178);
        ctx.lineTo(576, 210);
        ctx.moveTo(740, 178);
        ctx.lineTo(704, 210);
        ctx.stroke();

        // Red manual shutoff handwheels at key junctions
        for (const [vx, vy] of [
            [256, 198],
            [1024, 198],
            [392, 224],
            [892, 224],
        ]) {
            this._drawValveWheel(ctx, vx, vy, 12);
        }
    }

    _drawValveWheel(ctx, x, y, r) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = '#c2410c';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.moveTo(0, -r);
        ctx.lineTo(0, r);
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    _bakeConveyorSupports(ctx) {
        for (const belt of this._conveyors) {
            ctx.fillStyle = '#1f2633';
            ctx.strokeStyle = '#3b4658';
            ctx.lineWidth = 1.5;
            for (const frac of [0.14, 0.5, 0.86]) {
                const lx = belt.x + belt.w * frac;
                ctx.fillRect(lx - 6, belt.y + belt.h, 12, 46);
                ctx.strokeRect(lx - 6, belt.y + belt.h, 12, 46);
            }
        }
    }

    _drawHazardStripe(ctx, x, y, w, h) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();

        ctx.fillStyle = '#d97706';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#111419';
        const step = 18;
        for (let sx = x - h; sx < x + w + h; sx += step) {
            ctx.beginPath();
            ctx.moveTo(sx, y + h);
            ctx.lineTo(sx + 8, y + h);
            ctx.lineTo(sx + 8 + h, y);
            ctx.lineTo(sx + h, y);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    // =========================================================================
    // Live Delta-Time Animated Elements
    // =========================================================================

    _drawFurnaceFire(ctx, cx, cy, side, time, pulse) {
        const archW = 122;
        const archH = 148;
        const archX = cx - archW / 2;
        const archY = cy - 170 + 24 + 126;
        const flicker =
            0.88 +
            Math.sin(time * 7.3 + side) * 0.07 +
            Math.sin(time * 13.7 + side * 2) * 0.05 +
            pulse * 0.25;

        ctx.save();
        // Clip roaring flames inside brick furnace mouth
        ctx.beginPath();
        ctx.moveTo(archX, archY + archH);
        ctx.lineTo(archX, archY + 54);
        ctx.arc(cx, archY + 54, archW / 2, Math.PI, 0);
        ctx.lineTo(archX + archW, archY + archH);
        ctx.closePath();
        ctx.clip();

        // Deep glowing furnace interior gradient
        const fireBg = ctx.createLinearGradient(cx, archY + archH, cx, archY);
        fireBg.addColorStop(0, '#fff4b8');
        fireBg.addColorStop(0.28, '#f59e0b');
        fireBg.addColorStop(0.68, '#b82a05');
        fireBg.addColorStop(1, '#240804');
        ctx.fillStyle = fireBg;
        ctx.fillRect(archX, archY, archW, archH);

        // Animated layered flame tongues
        for (let i = 0; i < 5; i += 1) {
            const fx = archX + 16 + i * 22;
            const fh = (52 + Math.sin(time * 6.5 + i * 1.4 + side) * 18) * flicker;
            const fw = 22 + Math.cos(time * 5.2 + i) * 4;
            const flameGrad = ctx.createRadialGradient(fx, archY + archH - 12, 4, fx, archY + archH - fh * 0.5, fh);
            flameGrad.addColorStop(0, 'rgba(255, 248, 200, 0.92)');
            flameGrad.addColorStop(0.45, 'rgba(255, 152, 24, 0.72)');
            flameGrad.addColorStop(1, 'rgba(217, 56, 0, 0)');
            ctx.fillStyle = flameGrad;
            ctx.beginPath();
            ctx.ellipse(fx, archY + archH - fh * 0.35, fw * 0.75, fh * 0.72, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Heavy silhouetted cast-iron grate bars across furnace mouth
        ctx.strokeStyle = 'rgba(20, 14, 12, 0.78)';
        ctx.lineWidth = 4;
        for (let bx = archX + 24; bx <= archX + archW - 24; bx += 24) {
            ctx.beginPath();
            ctx.moveTo(bx, archY + 8);
            ctx.lineTo(bx, archY + archH);
            ctx.stroke();
        }
        ctx.restore();

        // Warm radiant spill light cast onto the surrounding wall & floor
        const spill = ctx.createRadialGradient(cx, archY + archH - 10, 20, cx, archY + archH - 10, 210);
        spill.addColorStop(0, `rgba(255, 145, 30, ${(0.28 * flicker).toFixed(3)})`);
        spill.addColorStop(0.5, `rgba(239, 91, 37, ${(0.1 * flicker).toFixed(3)})`);
        spill.addColorStop(1, 'rgba(239, 91, 37, 0)');
        ctx.fillStyle = spill;
        ctx.beginPath();
        ctx.arc(cx, archY + archH - 10, 210, 0, Math.PI * 2);
        ctx.fill();
    }

    _drawMoltenChannels(ctx, time, pulse) {
        const channels = [
            { x: 24, y: 596, w: 420, h: 30, dir: 1 },
            { x: 836, y: 596, w: 420, h: 30, dir: -1 },
            { x: 484, y: 660, w: 312, h: 22, dir: 1 },
        ];

        for (const ch of channels) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(ch.x, ch.y, ch.w, ch.h);
            ctx.clip();

            // Glowing molten gradient core
            const lava = ctx.createLinearGradient(ch.x, ch.y, ch.x, ch.y + ch.h);
            lava.addColorStop(0, '#c23400');
            lava.addColorStop(0.35, '#ff8c1a');
            lava.addColorStop(0.52, '#fff0a0');
            lava.addColorStop(0.75, '#f05a10');
            lava.addColorStop(1, '#7a1a00');
            ctx.fillStyle = lava;
            ctx.fillRect(ch.x, ch.y, ch.w, ch.h);

            // Animated flowing heat ripples
            const waveStep = 56;
            const offset = ((time * 36 * ch.dir) % waveStep + waveStep) % waveStep;
            ctx.fillStyle = `rgba(255, 245, 190, ${(0.28 + pulse * 0.2).toFixed(3)})`;
            for (let wx = ch.x - waveStep + offset; wx < ch.x + ch.w + waveStep; wx += waveStep) {
                ctx.beginPath();
                ctx.ellipse(wx, ch.y + ch.h * 0.5, 18, ch.h * 0.22, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Drifting cooled slag crust islands
            const isSide = ch.y < 640;
            if (isSide) {
                ctx.fillStyle = 'rgba(42, 22, 16, 0.72)';
                for (const s of this._slagIslands) {
                    if ((s.side === -1 && ch.dir === 1) || (s.side === 1 && ch.dir === -1)) {
                        const sx = ch.dir === 1 ? ch.x + s.t * ch.w : ch.x + (1 - s.t) * ch.w;
                        const sy = ch.y + ch.h * 0.5 + s.yOffset;
                        ctx.beginPath();
                        ctx.ellipse(sx, sy, s.w * 0.5, s.h * 0.5, 0, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
            ctx.restore();

            // Soft molten upward glow cast across floor apron
            const glow = ctx.createLinearGradient(0, ch.y - 26, 0, ch.y + ch.h + 18);
            glow.addColorStop(0, 'rgba(255, 120, 20, 0)');
            glow.addColorStop(0.5, `rgba(255, 130, 24, ${(0.18 + pulse * 0.1).toFixed(3)})`);
            glow.addColorStop(1, 'rgba(255, 90, 10, 0)');
            ctx.fillStyle = glow;
            ctx.fillRect(ch.x - 10, ch.y - 26, ch.w + 20, ch.h + 44);
        }
    }

    _drawMoltenPour(ctx, _time) {
        // Periodic pouring stream from both furnace side spouts into the molten troughs
        let intensity = 0;
        if (this._pourCycle > 1.2 && this._pourCycle < 4.8) {
            const p = (this._pourCycle - 1.2) / 3.6;
            intensity = Math.sin(p * Math.PI);
        }
        if (intensity <= 0.04) return;

        const pourSpouts = [
            { x: 242, y: 492 },
            { x: 1038, y: 492 },
        ];

        ctx.save();
        for (const sp of pourSpouts) {
            const streamW = 4 + intensity * 6;
            const grad = ctx.createLinearGradient(sp.x - streamW, 0, sp.x + streamW, 0);
            grad.addColorStop(0, `rgba(239, 91, 37, ${(0.4 * intensity).toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(255, 246, 180, ${(0.95 * intensity).toFixed(3)})`);
            grad.addColorStop(1, `rgba(239, 91, 37, ${(0.4 * intensity).toFixed(3)})`);
            ctx.fillStyle = grad;
            ctx.fillRect(sp.x - streamW * 0.5, sp.y, streamW, 114);

            // White-hot splash bloom where molten stream strikes the trench
            const splash = ctx.createRadialGradient(sp.x, 604, 2, sp.x, 604, 28 * intensity + 6);
            splash.addColorStop(0, `rgba(255, 250, 200, ${(0.85 * intensity).toFixed(3)})`);
            splash.addColorStop(0.5, `rgba(245, 158, 11, ${(0.45 * intensity).toFixed(3)})`);
            splash.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = splash;
            ctx.beginPath();
            ctx.arc(sp.x, 604, 28 * intensity + 6, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    _drawConveyors(ctx, time) {
        for (let bIdx = 0; bIdx < this._conveyors.length; bIdx += 1) {
            const belt = this._conveyors[bIdx];
            ctx.save();

            // Moving cargo items sitting on top of the belt
            ctx.save();
            ctx.beginPath();
            ctx.rect(belt.x - 4, belt.y - 46, belt.w + 8, 52);
            ctx.clip();
            for (const item of this._beltItems) {
                if (item.beltIndex !== bIdx) continue;
                const ix =
                    belt.dir === 1
                        ? belt.x + item.pos
                        : belt.x + belt.w - item.pos;
                this._drawCargoItem(ctx, ix, belt.y, item.type);
            }
            ctx.restore();

            // Belt rubber body
            const beltGrad = ctx.createLinearGradient(0, belt.y, 0, belt.y + belt.h);
            beltGrad.addColorStop(0, '#333b48');
            beltGrad.addColorStop(0.5, '#1d222b');
            beltGrad.addColorStop(1, '#11151b');
            ctx.fillStyle = beltGrad;
            ctx.beginPath();
            ctx.roundRect(belt.x, belt.y, belt.w, belt.h, 14);
            ctx.fill();

            // Animated tread cleats scrolling in belt direction
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(belt.x + 12, belt.y + 1, belt.w - 24, 8, 4);
            ctx.clip();
            const cleatSpacing = 24;
            const shift = ((time * belt.speed * belt.dir) % cleatSpacing + cleatSpacing) % cleatSpacing;
            ctx.fillStyle = '#526077';
            for (let cx = belt.x - cleatSpacing + shift; cx < belt.x + belt.w + cleatSpacing; cx += cleatSpacing) {
                ctx.fillRect(cx, belt.y + 1, 7, 6);
            }
            ctx.restore();

            // Metallic side rail frame
            ctx.strokeStyle = '#5b6b82';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.roundRect(belt.x, belt.y, belt.w, belt.h, 14);
            ctx.stroke();

            // Spinning end roller drums
            for (const rx of [belt.x + 16, belt.x + belt.w - 16]) {
                const ry = belt.y + belt.h * 0.5;
                ctx.fillStyle = '#2a3342';
                ctx.beginPath();
                ctx.arc(rx, ry, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 1.5;
                ctx.save();
                ctx.translate(rx, ry);
                ctx.rotate((time * belt.speed * belt.dir) / 14);
                ctx.beginPath();
                ctx.moveTo(-7, 0);
                ctx.lineTo(7, 0);
                ctx.moveTo(0, -7);
                ctx.lineTo(0, 7);
                ctx.stroke();
                ctx.restore();
            }

            // Small yellow indicator rail trim
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(belt.x + 28, belt.y + 14, belt.w - 56, 3);
            ctx.restore();
        }
    }

    _drawCargoItem(ctx, x, beltTopY, type) {
        if (type === 'ingot') {
            // Glowing hot cast steel ingot
            const g = ctx.createLinearGradient(x, beltTopY - 18, x, beltTopY);
            g.addColorStop(0, '#fde047');
            g.addColorStop(0.55, '#f97316');
            g.addColorStop(1, '#7c2d12');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(x - 16, beltTopY);
            ctx.lineTo(x - 11, beltTopY - 15);
            ctx.lineTo(x + 11, beltTopY - 15);
            ctx.lineTo(x + 16, beltTopY);
            ctx.closePath();
            ctx.fill();
            // Warm glow halo
            ctx.fillStyle = 'rgba(255, 160, 40, 0.2)';
            ctx.beginPath();
            ctx.arc(x, beltTopY - 8, 22, 0, Math.PI * 2);
            ctx.fill();
        } else if (type === 'crucible') {
            // Sealed industrial ceramic crucible canister
            ctx.fillStyle = '#475569';
            ctx.fillRect(x - 11, beltTopY - 26, 22, 26);
            ctx.fillStyle = '#d97706';
            ctx.fillRect(x - 12, beltTopY - 18, 24, 5);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x - 4, beltTopY - 10, 8, 3);
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 11, beltTopY - 26, 22, 26);
        } else {
            // Raw iron ore crate
            ctx.fillStyle = '#2d3748';
            ctx.fillRect(x - 14, beltTopY - 20, 28, 20);
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x - 14, beltTopY - 20, 28, 20);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(x - 10, beltTopY - 15, 20, 10);
        }
    }

    _drawOverheadCrane(ctx, time) {
        // Bridge trolley smoothly patrolling left-right along upper gantry rail
        const tx = 640 + Math.sin(time * 0.24) * 320;
        const ty = 44;
        const cableLen = 58 + Math.sin(time * 0.45) * 14;

        ctx.save();
        // Trolley carriage
        ctx.fillStyle = '#d97706';
        ctx.fillRect(tx - 32, ty - 6, 64, 18);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx - 32, ty - 6, 64, 18);

        // Twin hoist wheels
        for (const wx of [tx - 18, tx + 18]) {
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.arc(wx, ty - 4, 6, 0, Math.PI * 2);
            ctx.fill();
        }

        // Steel hoist cables with gentle sway
        const sway = Math.cos(time * 0.24) * 6;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx - 8, ty + 12);
        ctx.lineTo(tx - 8 + sway, ty + cableLen);
        ctx.moveTo(tx + 8, ty + 12);
        ctx.lineTo(tx + 8 + sway, ty + cableLen);
        ctx.stroke();

        // Hook pulley block
        const bx = tx + sway;
        const by = ty + cableLen;
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 12, by, 24, 14);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, by + 20, 7, -Math.PI * 0.5, Math.PI * 1.05);
        ctx.stroke();
        ctx.restore();
    }

    _drawCoolingFan(ctx, cx, cy, r, angle) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = '#364152';
        for (let i = 0; i < 6; i += 1) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(0, -4);
            ctx.lineTo(r - 4, -8);
            ctx.lineTo(r - 4, 6);
            ctx.lineTo(0, 4);
            ctx.closePath();
            ctx.fill();
        }
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    _drawGearSystem(ctx, time) {
        // Massive interlocking cast-iron gears on the right upper foundry wall
        this._drawGear(ctx, 946, 304, 52, 12, time * 0.45, '#303a4b');
        this._drawGear(ctx, 886, 366, 34, 8, -time * 0.675 + 0.2, '#414f64');
        this._drawGear(ctx, 956, 396, 26, 7, time * 0.9, '#b87333');
    }

    _drawGear(ctx, cx, cy, r, teeth, angle, color) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#141922';
        ctx.lineWidth = 2;

        ctx.beginPath();
        for (let i = 0; i < teeth; i += 1) {
            const a0 = (Math.PI * 2 * i) / teeth;
            const a1 = a0 + (Math.PI * 2) / (teeth * 4);
            const a2 = a0 + (Math.PI * 2) / (teeth * 2);
            const a3 = a0 + (Math.PI * 2 * 3) / (teeth * 4);
            const inner = r - 8;
            const outer = r + 5;
            if (i === 0) ctx.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
            ctx.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
            ctx.lineTo(Math.cos(a2) * outer, Math.sin(a2) * outer);
            ctx.lineTo(Math.cos(a3) * inner, Math.sin(a3) * inner);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cutout hub ring
        ctx.fillStyle = '#10141c';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    _drawPneumaticPress(ctx, time) {
        // Reciprocating stamping piston on the left wall between furnace & autoclave
        const x = 330;
        const topY = 236;
        const cycle = 0.5 - 0.5 * Math.cos(time * 1.8);
        const drop = Math.pow(cycle, 2.2) * 78;

        ctx.save();
        // Press cylinder housing
        ctx.fillStyle = '#263041';
        ctx.fillRect(x - 24, topY, 48, 72);
        ctx.strokeStyle = '#526077';
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 24, topY, 48, 72);

        // Chrome piston rod
        const rodGrad = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
        rodGrad.addColorStop(0, '#475569');
        rodGrad.addColorStop(0.45, '#e2e8f0');
        rodGrad.addColorStop(1, '#334155');
        ctx.fillStyle = rodGrad;
        ctx.fillRect(x - 8, topY + 72, 16, 46 + drop);

        // Heavy striker hammer head
        const headY = topY + 114 + drop;
        ctx.fillStyle = '#334155';
        ctx.fillRect(x - 28, headY, 56, 22);
        this._drawHazardStripe(ctx, x - 28, headY + 16, 56, 6);

        // Stationary anvil base
        ctx.fillStyle = '#1e2531';
        ctx.fillRect(x - 34, topY + 216, 68, 22);
        ctx.strokeStyle = '#475569';
        ctx.strokeRect(x - 34, topY + 216, 68, 22);
        ctx.restore();
    }

    _drawPressureGauge(ctx, cx, cy, r, value) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b87333';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Red danger zone arc
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r - 5, -0.3, Math.PI * 0.25);
        ctx.stroke();

        // Needle
        const angle = -Math.PI * 1.2 + clamp(value, 0, 1) * Math.PI * 1.45;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * (r - 5), Math.sin(angle) * (r - 5));
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    _drawSightGlass(ctx, x, y, w, h, dir, time) {
        ctx.save();
        ctx.fillStyle = 'rgba(14, 30, 44, 0.9)';
        ctx.fillRect(x, y, w, h);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        const spacing = 18;
        const offset = ((time * 52 * dir) % spacing + spacing) % spacing;
        for (let bx = x - spacing + offset; bx < x + w + spacing; bx += spacing) {
            ctx.beginPath();
            ctx.ellipse(bx, y + h * 0.5, 5, 3, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    }

    _drawLightCones(ctx, time, pulse) {
        const lamps = [320, 640, 960];
        const flicker = 0.96 + Math.sin(time * 4.5) * 0.04 + pulse * 0.08;
        ctx.save();
        for (const lx of lamps) {
            const cone = ctx.createLinearGradient(lx, 62, lx, 440);
            cone.addColorStop(0, `rgba(253, 224, 130, ${(0.14 * flicker).toFixed(3)})`);
            cone.addColorStop(0.55, `rgba(245, 158, 11, ${(0.05 * flicker).toFixed(3)})`);
            cone.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = cone;
            ctx.beginPath();
            ctx.moveTo(lx - 18, 62);
            ctx.lineTo(lx + 18, 62);
            ctx.lineTo(lx + 165, 440);
            ctx.lineTo(lx - 165, 440);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    _drawForegroundFrame(ctx) {
        // Dark foreground catwalk corners grounding the viewport frame
        ctx.save();
        ctx.fillStyle = 'rgba(7, 9, 14, 0.85)';
        ctx.fillRect(0, this.height - 20, this.width, 20);
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, this.height - 20);
        ctx.lineTo(this.width, this.height - 20);
        ctx.stroke();

        // Corner riveted bracket silhouettes
        ctx.fillStyle = '#090c12';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(76, 0);
        ctx.lineTo(0, 76);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(this.width, 0);
        ctx.lineTo(this.width - 76, 0);
        ctx.lineTo(this.width, 76);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    _createInitialBeltItems() {
        const items = [];
        for (let b = 0; b < this._conveyors.length; b += 1) {
            for (let i = 0; i < 4; i += 1) {
                items.push({
                    beltIndex: b,
                    pos: i * 112 + 24,
                    type: this._pickCargoType(),
                });
            }
        }
        return items;
    }

    _pickCargoType() {
        const r = Math.random();
        if (r < 0.42) return 'ingot';
        if (r < 0.72) return 'crucible';
        return 'ore';
    }

    _spawnEmber(randomY) {
        const fromLeft = Math.random() < 0.5;
        const baseX = fromLeft ? 70 + Math.random() * 260 : 950 + Math.random() * 260;
        const x = Math.random() < 0.28 ? 380 + Math.random() * 520 : baseX;
        const maxLife = 2.8 + Math.random() * 4.2;
        return {
            x,
            y: randomY ? 80 + Math.random() * 560 : 480 + Math.random() * 140,
            vx: (Math.random() - 0.5) * 18,
            vy: -(24 + Math.random() * 42),
            size: 1.1 + Math.random() * 2.1,
            alpha: 0.45 + Math.random() * 0.45,
            hot: Math.random() < 0.35,
            seed: Math.random() * 20,
            life: randomY ? Math.random() * maxLife : 0,
            maxLife,
        };
    }

    _spawnSpark(x, y) {
        const angle = -Math.PI * (0.2 + Math.random() * 0.6);
        const speed = 75 + Math.random() * 150;
        return {
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 1.2 + Math.random() * 1.4,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.45,
        };
    }
}
