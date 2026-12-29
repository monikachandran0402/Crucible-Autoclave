# Crucible Autoclave

**Phase 21 — Audio & Effects**

Procedural Web Audio API sound effects (furnace rumble ambience, valve clicks, steam hiss, reversal siren, pressure warning alarms, slag burns, and sterilization chimes) paired with molten-metal shimmer animations, halo rings, floating popups, spark bursts, and warning flashes.

## Folder Structure

```text
Crucible Autoclave/
├── index.html                 # Root HTML shell, canvas viewport, and UI overlay mount points
├── style.css                  # Industrial dark theme tokens, HUD, menu, and responsive layout
├── script.js                  # Application bootstrap entry point
├── engine/                    # Core reusable game engine
│   ├── config.js              # Global constants, resolution, palette, key bindings, states
│   ├── events.js              # Pub/sub EventBus for decoupled communication
│   ├── loop.js                # Fixed-timestep loop, delta time, spiral-of-death guard, FPS graph
│   ├── animation.js           # Easing curves, damp/lerp helpers, AnimationManager & Spring
│   ├── camera.js              # Damped pointer parallax, smooth zoom & trauma screen shake
│   ├── environment.js         # 2D foundry architecture, furnaces, molten flow, pipes & machinery
│   ├── renderer.js            # ResizeObserver + DPR-aware layered Canvas 2D renderer
│   ├── input.js               # Unified keyboard & pointer input manager
│   ├── assets.js              # Image, audio, and JSON asset preloader/cache
│   ├── state.js               # Runtime session, visual animation & autoclave telemetry state
│   └── game.js                # Main Game orchestrator
├── assets/                    # Static media & data assets
│   ├── images/                # Backgrounds, UI artwork, decals
│   ├── sprites/               # Sprite sheets & frame atlases
│   ├── audio/                 # Sound effects & ambience
│   └── data/                  # External JSON definitions / tuning tables
├── levels/                    # Level blueprints and loader
│   ├── difficultyConfig.js    # Centralized progressive difficulty balancing table
│   ├── level01.js             # Starter chamber calibration blueprint
│   ├── levelRegistry.js       # Central level registry & lookup helpers
│   └── levelLoader.js         # Safe cloning & normalization loader
├── systems/                   # Modular gameplay & simulation systems
│   ├── systemManager.js       # System registration, ordering, and lifecycle hooks
│   ├── entitySystem.js        # Runtime entity storage & update/render dispatch
│   ├── physicsSystem.js       # Velocity integration & bounds clamping foundation
│   ├── playerSystem.js        # Operator movement, collisions, dash & proximity prompts
│   ├── valveSystem.js         # Rotatable steam valves, pressure relief & cooldowns
│   ├── conveyorSystem.js      # Multi-lane conveyors (forward / stopped / reverse)
│   ├── autoclaveSystem.js     # Chamber thermodynamics & pressure simulation
│   ├── traySystem.js          # Moving tray sterilization, duration timers & safe gating
│   ├── slagSystem.js          # Molten / cooling / solidified slag hazards & danger zones
│   ├── collisionSystem.js     # Multi-pass solver for player, trays, machinery & slag
│   └── audioSystem.js         # SFX playback, mute & master volume controller
└── ui/                        # DOM-based HUD and overlay screens
    ├── uiManager.js           # Coordinates UI state transitions via EventBus
    ├── hud.js                 # Live telemetry HUD readouts
    └── menus.js               # Title & pause menu controllers
```

## Running Locally

Because the project uses native ES modules (`<script type="module">`), open it through a local HTTP server instead of double-clicking `index.html`:

- **VS Code Live Server:** Right-click `index.html` → **Open with Live Server**
- **Python:** `python -m http.server 8000` (then visit `http://localhost:8000`)
- **Node:** `npx serve .`

## Controls (Phase 01)

| Key | Action |
| --- | --- |
| `Enter` / `Space` | Enter Chamber from main menu |
| `P` / `Esc` | Pause / Resume |
| `R` | Reset current chamber |
| `F3` / `` ` `` | Toggle debug telemetry overlay |
