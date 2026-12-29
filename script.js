import { Game } from './engine/game.js';

/**
 * Application bootstrap entry point for Crucible Autoclave.
 */
async function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    const uiRoot = document.getElementById('ui-root');
    const errorBanner = document.getElementById('boot-error');

    if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) {
        throw new Error('Required DOM mount points (#game-canvas, #ui-root) are missing.');
    }

    const game = new Game(canvas, uiRoot);

    try {
        await game.init();
        // Exposed strictly for quick console inspection during development
        window.__CRUCIBLE_GAME__ = game;
    } catch (err) {
        console.error('[Crucible Autoclave] Failed to initialize:', err);
        if (errorBanner) {
            errorBanner.textContent = `Initialization failed: ${err.message}. Serve this project over HTTP (e.g. Live Server or "python -m http.server").`;
            errorBanner.classList.remove('is-hidden');
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
    bootstrap();
}
