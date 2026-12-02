/**
 * Procedural Web Audio API futuristic laboratory ambient pad + subtle UI chime.
 * Starts OFF by default and requires explicit user click to toggle ON.
 * Zero external audio file dependencies.
 */

export class AmbientLabSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private enabled = false;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    if (this.enabled) {
      this.stop();
    } else {
      this.start();
    }
    return this.enabled;
  }

  start(): void {
    if (this.enabled) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 1.2);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(460, ctx.currentTime);
    filter.Q.setValueAtTime(1.8, ctx.currentTime);

    filter.connect(master);
    master.connect(ctx.destination);

    // Subtle cosmic fifth + ninth drone (D2, A2, E3, F#3)
    const freqs = [73.42, 110.0, 164.81, 185.0];
    const oscs: OscillatorNode[] = [];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.detune.setValueAtTime((idx - 1.5) * 4.5, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx < 2 ? 0.34 : 0.14, ctx.currentTime);

      osc.connect(g);
      g.connect(filter);
      osc.start();
      oscs.push(osc);
    });

    // Gentle breathing filter modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    lfoGain.gain.setValueAtTime(160, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.oscillators = oscs;
    this.lfo = lfo;
    this.enabled = true;
  }

  stop(): void {
    if (!this.enabled) return;
    this.enabled = false;
    const ctx = this.ctx;
    const master = this.masterGain;
    const oscs = this.oscillators;
    const lfo = this.lfo;

    this.ctx = null;
    this.masterGain = null;
    this.oscillators = [];
    this.lfo = null;

    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      window.setTimeout(() => {
        oscs.forEach((o) => {
          try {
            o.stop();
          } catch {
            // ignore
          }
        });
        try {
          lfo?.stop();
        } catch {
          // ignore
        }
        ctx.close().catch(() => {});
      }, 420);
    }
  }

  playSlideChime(slideIndex: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
    const freq = notes[(slideIndex - 1) % notes.length];

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.18, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }
}
