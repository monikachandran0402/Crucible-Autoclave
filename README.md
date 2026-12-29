# Crucible Autoclave

**An industrial 2D foundry & pressure-management game built with vanilla HTML5 Canvas, CSS3, and ES Module JavaScript.**

Control a foundry operator inside a roaring smelting hall: balance live autoclave pressure using rotating steam valves, manage multi-lane conveyors (watching out for the 3rd-activation reversal rule!), clear molten and solidified slag hazards, and sterilize sealed trays across four progressively challenging chambers.

---

## Key Features

- **Responsive HTML5 Canvas Engine:** Fixed-timestep game loop with clamped delta time, spiral-of-death guard, `ResizeObserver` + DPR-aware `1280×720` scaling, offscreen backdrop caching, easing/spring animations, and damped camera parallax + screen shake.
- **2D Industrial Foundry Environment:** Pre-baked masonry, steel trusses, twin smelting furnaces, pouring molten-metal troughs, pressurized steam headers, gauges, sight-glasses, overhead crane, pneumatic press, rotating gears, cooling fans, steam plumes, and rising embers.
- **Playable Foundry Operator:** Smooth damped 8-way movement, stamina-powered steam dash with ghost trail, directional headlamp, proximity rings, and keyboard/mouse interactions.
- **Interactive Steam Valves & Reversal Mechanic:** Four rotating 6-spoke handwheel valves with cooldown rings, directional steam jets, pressure/temperature relief, and an automatic **3rd-activation conveyor reversal** rule with live `X/3` pip counters and warnings.
- **Dynamic Pressure Systems:** Multi-harmonic pressure fluctuations, periodic furnace surges, explicit safe/warning/critical operating bands, integrity strain & recovery, and pulsing edge warning overlays.
- **Sealed Tray Sterilization:** Moving trays follow `QUEUED → ENTERING → STERILIZING ⇄ PAUSED → EXITING → COMPLETE` and **only** progress while vessel pressure remains inside the safe band.
- **Multi-Lane Conveyor System:** Independent `intake`, `chamber`, and `discharge` lanes supporting `FORWARD`, `STOPPED`, and `REVERSE` states directly driving tray transport.
- **Slag Hazards:** Dynamic `MOLTEN` → `COOLING` → `SOLIDIFIED` slag inside dangerous conveyor drip zones with burn damage, knockback, solid pushouts, and interactive clearing (`+50` score).
- **Unified Multi-Pass Collision System:** Non-tunneling solver across player, trays, furnaces, autoclave vessel, valve hubs, conveyors, and solidified slag.
- **Industrial HUD & Polished Menus:** Top telemetry bar, bottom tactical dock (objectives, lane directions, hazard warnings), Main Menu, 2×2 **4-card Level Select** grid with difficulty badges, Settings panel (mute, volume slider, fullscreen, debug telemetry), Pause, Game Over, and Victory screens.
- **Local Progression Saving:** Automatic `localStorage` persistence for unlocked levels, cleared chambers, and best scores (with safe in-memory fallback).
- **Procedural Audio & VFX:** Zero-dependency Web Audio API synthesis (furnace rumble ambience, valve clicks, steam hiss, reversal siren, pressure warnings, slag burn, sterilization chimes) paired with molten-metal shimmer bubbles, halo rings, floating popups, spark bursts, and warning flashes.

---

## Progressive Campaign (4 Chambers)

| Chamber | Tier | Safe Pressure Band | Build Rate | Conveyor Speed | Slag (Init / Max / Interval) | Trays | Processing Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Level 1 — Foundry Initiation** | `EASY` | `3.0–9.0 atm` | `0.18 atm/s` | `0.90×` | Disabled (`0 / 0`) | `2` | `5.0s` |
| **Level 2 — Reversal Protocol** | `NORMAL` | `3.8–8.2 atm` | `0.25 atm/s` | `1.10×` | `2 / 5 / 5.2s` | `3` | `6.0s` |
| **Level 3 — Slag Containment** | `MEDIUM` | `4.2–7.8 atm` | `0.31 atm/s` | `1.28×` | `3 / 7 / 4.0s` | `4` | `7.0s` |
| **Level 4 — Final Smelting Hall** | `HARD` | `4.6–7.4 atm` | `0.38 atm/s` | `1.48×` | `4 / 9 / 3.0s` | `5` | `8.0s` |

---

## Controls

| Input | Action |
| --- | --- |
| `WASD` / `Arrow Keys` | Move Foundry Operator |
| `Shift` / `Space` | Steam-boost dash (uses stamina) |
| `E` / `F` | Interact with nearby steam valve, fixture, or solidified slag |
| `Left Click` | Interact with hovered nearby valve/slag or toggle conveyor lane switch |
| `1` / `2` / `3` | Cycle conveyor lanes (`L1` Intake, `L2` Chamber, `L3` Discharge) |
| `C` | Cycle nearby conveyor lane switch |
| `P` / `Esc` | Pause / Resume |
| `R` | Instant level restart (works from Playing, Pause, Game Over & Victory) |
| `Enter` | Start from Menu / Retry on Game Over / Next Chamber on Victory |
| `F3` / `` ` `` | Toggle developer telemetry, FPS sparkline & collider wireframes |

---

## Technologies Used

- **HTML5** (semantic markup & Canvas 2D API)
- **CSS3** (custom properties, responsive Flexbox/Grid layout, backdrop filters, `100dvh`)
- **JavaScript (ES2022+ Native ES Modules)** — zero build tools or external runtime dependencies
- **Web Audio API** — procedural sound synthesis & looping furnace ambience
- **Web Storage API (`localStorage`)** — client-side progression saving
- **Fullscreen API & ResizeObserver** — responsive viewport management

---

## Project Structure

```text
Crucible Autoclave/
├── index.html                  # App shell, canvas viewport, HUD, and all menu overlays
├── style.css                   # Industrial dark theme tokens, HUD dock, menus & responsive styles
├── script.js                   # ES module bootstrap entry point
├── README.md                   # Project documentation
├── engine/                     # Core reusable game engine
│   ├── config.js               # Global constants, resolution, palette, bindings, GAME_STATES
│   ├── events.js               # Decoupled pub/sub EventBus
│   ├── loop.js                 # Fixed-timestep loop, delta time clamping & FPS ring buffer
│   ├── animation.js            # Easing curves, damp/lerp, AnimationManager & Spring
│   ├── camera.js               # Damped parallax, smooth zoom & trauma screen shake
│   ├── environment.js          # Layered 2D foundry (furnaces, molten metal, pipes, machinery)
│   ├── renderer.js             # DPR-aware Canvas 2D renderer & warning overlays
│   ├── input.js                # Unified keyboard & pointer input manager
│   ├── assets.js               # Image, audio, and JSON manifest preloader
│   ├── state.js                # Runtime session & telemetry state factory
│   ├── storage.js              # localStorage progression saving with safe fallback
│   └── game.js                 # Main Game orchestrator & state machine
├── levels/                     # Campaign blueprints & balancing
│   ├── difficultyConfig.js     # Centralized progressive difficulty table
│   ├── level01.js              # Level 1 — Foundry Initiation (Tutorial)
│   ├── level02.js              # Level 2 — Reversal Protocol (Split-lane)
│   ├── level03.js              # Level 3 — Slag Containment (Multi-autoclave)
│   ├── level04.js              # Level 4 — Final Smelting Hall (Dual-autoclave climax)
│   ├── levelRegistry.js        # Ordered level registry & lookup helpers
│   └── levelLoader.js          # Safe cloning, normalization & balancing loader
├── systems/                    # Modular gameplay systems
│   ├── systemManager.js        # System registration, lifecycle, update & render order
│   ├── entitySystem.js         # Runtime entity container
│   ├── physicsSystem.js        # Velocity integration & bounds clamping
│   ├── playerSystem.js         # Operator movement, dash, collisions & proximity prompts
│   ├── valveSystem.js          # Rotating steam valves, cooldowns & 3rd-activation reversal
│   ├── conveyorSystem.js       # Multi-lane conveyors (FORWARD / STOPPED / REVERSE)
│   ├── autoclaveSystem.js      # Dynamic pressure bands, surges & auxiliary autoclaves
│   ├── traySystem.js           # Moving tray sterilization gated by safe pressure
│   ├── slagSystem.js           # Molten / cooling / solidified slag hazards & danger zones
│   ├── collisionSystem.js      # Unified multi-pass non-tunneling collision solver
│   ├── effectsSystem.js        # Molten shimmer, halo rings, popups, bursts & flashes
│   └── audioSystem.js          # Procedural Web Audio ambience & SFX controller
├── ui/                         # Decoupled DOM UI layer
│   ├── uiManager.js            # EventBus bridge for HUD, menus & toasts
│   ├── hud.js                  # Live telemetry bar, objectives, conveyors & hazard dock
│   └── menus.js                # Main Menu, 4-card Level Select, Settings & End screens
└── assets/                     # Static media folders (images, sprites, audio, data)
```

---

## Installation & Local Setup

No build step or package installation is required.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/monikachandran0402/Crucible-Autoclave.git
   cd "Crucible Autoclave"
   ```
2. **Serve over HTTP** (required for native ES modules — do not double-click `index.html`):
   - **VS Code Live Server:** Right-click `index.html` → **Open with Live Server**
   - **Python:**
     ```bash
     python -m http.server 8000
     ```
     Then open `http://localhost:8000`
   - **Node.js:**
     ```bash
     npx serve .
     ```

---

## Testing & Verification

1. **Module & Import Integrity (Node.js):** Verify all 35 ES modules parse with zero syntax or import/export errors using `node --input-type=module --check`.
2. **HTTP Asset Smoke Test:** Start a local static server and verify `index.html`, `style.css`, `script.js`, and all modules under `engine/`, `levels/`, `systems/`, and `ui/` return `200 OK`.
3. **Interactive Gameplay Checklist:**
   - **Level 1 (Tutorial):** Single `intake` lane, no slag, wide `3.0–9.0 atm` safe band, 2 trays sterilize cleanly.
   - **Level 2 (Reversal Protocol):** Split lanes (`intake` + `discharge`), `0/3` reversal warning at `2/3`, adjacent lane reverses on `3rd` valve activation.
   - **Level 3 (Slag Containment):** `MAIN`, `UNIT A`, and `UNIT B` vessels track distinct pressure bands with 4 trays and elevated slag hazards.
   - **Level 4 (Final Smelting Hall):** Dual autoclaves, faster `1.48×` conveyors with reversed starting `chamber` lane, 5 trays, and peak slag pressure.
   - **Controls & Collisions:** Press `F3` to inspect collider wireframes; verify player & trays cannot clip through furnaces, vessel core, valve hubs, or solidified slag.
   - **Win / Lose & Saving:** Verify Game Over on `0%` integrity or `0 HP`, Victory on completing all trays, instant `R` restart, audio/fullscreen settings, and saved unlocks across page reloads.

---

## License

Built as part of the **Crucible Autoclave** multi-phase development roadmap (`v1.0.0`).
