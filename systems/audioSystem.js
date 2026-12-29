/**
 * Industrial Audio System (Phase 21).
 * Synthesizes furnace ambience, steam hiss, valve clicks, warning alarms,
 * molten slag impacts, and sterilization feedback chimes via Web Audio API
 * with graceful fallback when running headless.
 */
export class AudioSystem {
    /**
     * @param {import('../engine/assets.js').AssetManager} assets
     */
    constructor(assets) {
        this._assets = assets;
        this.muted = false;
        this.masterVolume = 0.7;
        this._ctx = null;
        this._noiseBuffer = null;
        this._ambience = null;
        this._unsubscribers = [];
    }

    init(game) {
        this._bindEvents(game?.events);
    }

    reset(_game, _level) { }

    destroy() {
        this.stopAmbience();
        for (const unsub of this._unsubscribers) unsub();
        this._unsubscribers = [];
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
        this._updateAmbienceGain();
    }

    setVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, Number(volume) || 0));
        this._updateAmbienceGain();
    }

    _ensureContext() {
        if (this.muted || this.masterVolume <= 0) return null;
        if (typeof window === 'undefined') return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;

        if (!this._ctx) {
            try {
                this._ctx = new AudioCtx();
            } catch {
                return null;
            }
        }
        if (this._ctx.state === 'suspended') {
            this._ctx.resume().catch(() => {});
        }
        return this._ctx;
    }

    _getNoiseBuffer(ctx) {
        if (this._noiseBuffer) return this._noiseBuffer;
        const len = Math.floor(ctx.sampleRate * 0.6);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
            data[i] = Math.random() * 2 - 1;
        }
        this._noiseBuffer = buf;
        return buf;
    }

    /**
     * Starts a subtle looping low-frequency furnace rumble ambience.
     */
    startAmbience() {
        if (this._ambience) {
            this._updateAmbienceGain();
            return;
        }
        const ctx = this._ensureContext();
        if (!ctx) return;

        try {
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(48, ctx.currentTime);

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(140, ctx.currentTime);

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(
                this.muted ? 0 : this.masterVolume * 0.045,
                ctx.currentTime
            );

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            osc.start();

            this._ambience = { osc, filter, gain };
        } catch {
            this._ambience = null;
        }
    }

    stopAmbience() {
        if (!this._ambience) return;
        try {
            this._ambience.osc.stop();
            this._ambience.osc.disconnect();
            this._ambience.filter.disconnect();
            this._ambience.gain.disconnect();
        } catch {
            // Already stopped
        }
        this._ambience = null;
    }

    _updateAmbienceGain() {
        if (!this._ambience || !this._ctx) return;
        const target = this.muted ? 0 : this.masterVolume * 0.045;
        try {
            this._ambience.gain.gain.setTargetAtTime(target, this._ctx.currentTime, 0.12);
        } catch {
            // Ignore scheduling errors
        }
    }

    _playTone(freqStart, freqEnd, duration, type = 'sine', gainScale = 0.2, delay = 0) {
        const ctx = this._ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

        const peak = this.masterVolume * gainScale;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    _playNoise(duration = 0.35, filterFreq = 1400, gainScale = 0.16) {
        const ctx = this._ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = this._getNoiseBuffer(ctx);

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(filterFreq, now);
        filter.Q.setValueAtTime(1.1, now);

        const gain = ctx.createGain();
        const peak = this.masterVolume * gainScale;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + duration + 0.02);
    }

    // Named procedural SFX triggers
    playValveClick() {
        this._playTone(260, 140, 0.06, 'square', 0.09);
    }

    playSteamHiss(duration = 0.42) {
        this.playValveClick();
        this._playNoise(duration, 1900, 0.18);
    }

    playDash() {
        this._playNoise(0.18, 2400, 0.12);
        this._playTone(220, 420, 0.14, 'triangle', 0.08);
    }

    playUiClick() {
        this._playTone(520, 380, 0.055, 'square', 0.06);
    }

    playReversalAlarm() {
        this._playTone(620, 310, 0.22, 'sawtooth', 0.14, 0);
        this._playTone(520, 260, 0.28, 'sawtooth', 0.14, 0.18);
    }

    playPressureWarning() {
        this._playTone(440, 410, 0.14, 'triangle', 0.12, 0);
        this._playTone(440, 410, 0.14, 'triangle', 0.12, 0.18);
    }

    playSlagHit() {
        this._playNoise(0.24, 900, 0.22);
        this._playTone(150, 58, 0.22, 'sawtooth', 0.16);
    }

    playSlagClear() {
        this._playTone(320, 620, 0.12, 'triangle', 0.12);
    }

    playSterilizePulse() {
        this._playTone(440, 587.33, 0.12, 'sine', 0.09);
    }

    playTrayComplete() {
        this._playTone(523.25, 523.25, 0.16, 'sine', 0.16, 0);
        this._playTone(659.25, 659.25, 0.2, 'sine', 0.16, 0.1);
        this._playTone(783.99, 783.99, 0.28, 'sine', 0.18, 0.2);
    }

    playVictory() {
        this._playTone(523.25, 523.25, 0.22, 'triangle', 0.16, 0);
        this._playTone(659.25, 659.25, 0.22, 'triangle', 0.16, 0.12);
        this._playTone(783.99, 783.99, 0.26, 'triangle', 0.18, 0.24);
        this._playTone(1046.5, 1046.5, 0.45, 'sine', 0.2, 0.36);
    }

    playGameOver() {
        this._playTone(280, 180, 0.28, 'sawtooth', 0.15, 0);
        this._playTone(200, 95, 0.45, 'sawtooth', 0.16, 0.24);
    }

    playSfx(key, volumeScale = 1) {
        if (this.muted) return;
        const source = this._assets?.getAudio?.(key);
        if (!source) return;

        const instance = source.cloneNode();
        instance.volume = this.masterVolume * volumeScale;
        instance.play().catch(() => {});
    }

    _bindEvents(events) {
        if (!events || this._unsubscribers.length > 0) return;
        this._unsubscribers.push(
            events.on('state:change', ({ to }) => {
                if (to === 'playing') this.startAmbience();
                else this.stopAmbience();
            }),
            events.on('valve:activated', () => this.playSteamHiss(0.45)),
            events.on('valve:ready', () => this.playUiClick()),
            events.on('player:dash', () => this.playDash()),
            events.on('conveyor:changed', () => this.playUiClick()),
            events.on('reversal:triggered', () => this.playReversalAlarm()),
            events.on('pressure:surge', () => this.playPressureWarning()),
            events.on('pressure:zoneChange', ({ to }) => {
                if (to === 'CRITICAL' || to === 'LOW') this.playPressureWarning();
            }),
            events.on('slag:hit', () => this.playSlagHit()),
            events.on('slag:cleared', () => this.playSlagClear()),
            events.on('tray:entered', () => this.playSterilizePulse()),
            events.on('tray:complete', () => this.playTrayComplete()),
            events.on('game:victory', () => this.playVictory()),
            events.on('game:gameover', () => this.playGameOver())
        );
    }
}
