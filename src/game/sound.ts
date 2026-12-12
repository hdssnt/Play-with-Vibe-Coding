class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playMeow(pitchScale = 1, volume = 0.14): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.34;

    const mainOsc = ctx.createOscillator();
    const harmonicOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const harmonicGain = ctx.createGain();

    mainOsc.type = 'triangle';
    harmonicOsc.type = 'sine';

    const base = 540 * pitchScale;
    const peak = 820 * pitchScale;
    const tail = 470 * pitchScale;

    mainOsc.frequency.setValueAtTime(base, now);
    mainOsc.frequency.exponentialRampToValueAtTime(peak, now + 0.1);
    mainOsc.frequency.exponentialRampToValueAtTime(tail, now + duration);

    harmonicOsc.frequency.setValueAtTime(base * 2, now);
    harmonicOsc.frequency.exponentialRampToValueAtTime(peak * 2, now + 0.1);
    harmonicOsc.frequency.exponentialRampToValueAtTime(tail * 2, now + duration);

    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.11);
    filter.frequency.exponentialRampToValueAtTime(800, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(volume * 0.72, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    harmonicGain.gain.value = 0.25;

    mainOsc.connect(filter);
    harmonicOsc.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    mainOsc.start(now);
    harmonicOsc.start(now);
    mainOsc.stop(now + duration + 0.02);
    harmonicOsc.stop(now + duration + 0.02);
  }

  public playCatchMeow(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.playMeow(1.18, 0.16);
    window.setTimeout(() => {
      if (!this.muted) {
        this.playMeow(1.32, 0.12);
      }
    }, 150);
  }

  public playStartChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.075;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }
}

export const soundEngine = new SoundEngine();
