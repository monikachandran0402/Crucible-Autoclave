/**
 * Centralized asset manager for preloading and caching images, audio, and JSON.
 */
export class AssetManager {
    constructor() {
        this.images = new Map();
        this.audio = new Map();
        this.json = new Map();
    }

    /**
     * Loads a manifest describing assets to preload.
     * @param {{ images?: Record<string, string>, audio?: Record<string, string>, json?: Record<string, string> }} manifest
     * @param {(progress: number, loaded: number, total: number) => void} [onProgress]
     */
    async loadManifest(manifest = {}, onProgress) {
        const tasks = [];

        for (const [key, src] of Object.entries(manifest.images ?? {})) {
            tasks.push(() => this.loadImage(key, src));
        }
        for (const [key, src] of Object.entries(manifest.audio ?? {})) {
            tasks.push(() => this.loadAudio(key, src));
        }
        for (const [key, src] of Object.entries(manifest.json ?? {})) {
            tasks.push(() => this.loadJSON(key, src));
        }

        const total = tasks.length;
        if (total === 0) {
            onProgress?.(1, 0, 0);
            return;
        }

        let loaded = 0;
        await Promise.all(
            tasks.map(async (runTask) => {
                try {
                    await runTask();
                } catch (err) {
                    console.warn('[AssetManager] Failed to load asset:', err);
                } finally {
                    loaded += 1;
                    onProgress?.(loaded / total, loaded, total);
                }
            })
        );
    }

    loadImage(key, src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                this.images.set(key, img);
                resolve(img);
            };
            img.onerror = () => reject(new Error(`Image load failed: ${src}`));
            img.src = src;
        });
    }

    loadAudio(key, src) {
        return new Promise((resolve, reject) => {
            const audio = new Audio();
            audio.preload = 'auto';
            const cleanup = () => {
                audio.removeEventListener('canplaythrough', onReady);
                audio.removeEventListener('error', onError);
            };
            const onReady = () => {
                cleanup();
                this.audio.set(key, audio);
                resolve(audio);
            };
            const onError = () => {
                cleanup();
                reject(new Error(`Audio load failed: ${src}`));
            };
            audio.addEventListener('canplaythrough', onReady);
            audio.addEventListener('error', onError);
            audio.src = src;
        });
    }

    async loadJSON(key, src) {
        const res = await fetch(src);
        if (!res.ok) {
            throw new Error(`JSON load failed (${res.status}): ${src}`);
        }
        const data = await res.json();
        this.json.set(key, data);
        return data;
    }

    getImage(key) {
        return this.images.get(key) ?? null;
    }

    getAudio(key) {
        return this.audio.get(key) ?? null;
    }

    getJSON(key) {
        return this.json.get(key) ?? null;
    }
}
