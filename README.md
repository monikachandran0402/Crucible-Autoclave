# Crucible Autoclave

**Phase 01 — Project Setup**

Modular HTML5, CSS, and vanilla JavaScript (ES Modules) foundation for **Crucible Autoclave**.

## Folder Structure

```text
Crucible Autoclave/
├── index.html                 # Root HTML shell, canvas viewport, and UI overlay mount points
├── style.css                  # Industrial dark theme tokens, HUD, menu, and responsive layout
├── script.js                  # Application bootstrap entry point
├── engine/                    # Core reusable game engine
│   ├── config.js              # Global constants, resolution, palette, key bindings, states
│   ├── events.js              # Pub/sub EventBus for decoupled communication
│   ├── loop.js                # Fixed-timestep requestAnimationFrame loop + FPS counter
│   ├── renderer.js            # DPR-aware Canvas 2D renderer with virtual 1280x720 scaling
│   ├── input.js               # Unified keyboard & pointer input manager
│   ├── assets.js              # Image, audio, and JSON asset preloader/cache
│   ├── state.js               # Runtime session & autoclave telemetry state factory
│   └── game.js                # Main Game orchestrator
├── assets/                    # Static media & data assets
│   ├── images/                # Backgrounds, UI artwork, decals
│   ├── sprites/               # Sprite sheets & frame atlases
│   ├── audio/                 # Sound effects & ambience
│   └── data/                  # External JSON definitions / tuning tables
├── levels/                    # Level blueprints and loader
│   ├── level01.js             # Starter chamber calibration blueprint
│   ├── levelRegistry.js       # Central level registry & lookup helpers
│   └── levelLoader.js         # Safe cloning & normalization loader
├── systems/                   # Modular gameplay & simulation systems
│   ├── systemManager.js       # System registration, ordering, and lifecycle hooks
│   ├── entitySystem.js        # Runtime entity storage & update/render dispatch
│   ├── physicsSystem.js       # Velocity integration & bounds clamping foundation
│   ├── autoclaveSystem.js     # Chamber thermodynamics & pressure simulation stub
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
