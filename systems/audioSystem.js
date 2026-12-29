/**
 * Audio playback controller wrapping cached audio assets and Web Audio unlock.
 */
export class AudioSystem {
    /**
     * @param {import('../engine/assets.js').AssetManager} assets
     */
    constructor(assets) {
        this._assets = assets;
        this.muted = false;
        this.masterVolume = 0.7;
    }

    init(_game) {}

    reset(_game, _level) {}

    setMuted(muted) {
        this.muted = Boolean(muted);
    }

    setVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, volume));
    }

    playSfx(key, volumeScale = 1) {
        if (this.muted) return;
        const source = this._assets.getAudio(key);
        if (!source) return;

        const instance = source.cloneNode();
        instance.volume = this.masterVolume * volumeScale;
        instance.play().catch(() => {
            // Autoplay restrictions are expected before first user gesture
        });
    }
}
