class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private lastStepTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playFootstep(sprint = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastStepTime < (sprint ? 210 : 300)) return;
    this.lastStepTime = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprint ? 95 : 78, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.09);

    gain.gain.setValueAtTime(sprint ? 0.16 : 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playSwordSlash(heavy = false, positive = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const t = ctx.currentTime;
    const dur = heavy ? 0.34 : 0.2;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 620 : 1200, t);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 180 : 360, t + dur);
    filter.Q.value = heavy ? 2.4 : 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(heavy ? 0.38 : 0.24, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + dur + 0.02);

    // Metallic blade ring
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = positive ? 'sine' : 'sawtooth';
    ring.frequency.setValueAtTime(positive ? 980 : heavy ? 420 : 680, t);
    ring.frequency.exponentialRampToValueAtTime(positive ? 520 : 210, t + dur * 0.9);
    ringGain.gain.setValueAtTime(positive ? 0.14 : 0.06, t);
    ringGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    ring.connect(ringGain);
    ringGain.connect(this.masterGain);
    ring.start(t);
    ring.stop(t + dur);
  }

  public playHitImpact(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 140 : 190, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + (heavy ? 0.26 : 0.14));

    gain.gain.setValueAtTime(heavy ? 0.45 : 0.26, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.28 : 0.15));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (heavy ? 0.3 : 0.16));
  }

  public playDivineCleave() {
    this.playSwordSlash(true, true);
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(160, t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.48);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + 0.48);

    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    sub.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.52);
  }

  public playPositiveEnergy() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const freqs = [440, 659.25, 880, 1318.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.18);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1 / (idx + 1), t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  public playWheelTurn(complete = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    // Iconic heavy wooden/golden ratchet clack
    const clack = ctx.createOscillator();
    const clackGain = ctx.createGain();
    clack.type = 'square';
    clack.frequency.setValueAtTime(280, t);
    clack.frequency.exponentialRampToValueAtTime(85, t + 0.065);
    clackGain.gain.setValueAtTime(0.28, t);
    clackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    clack.connect(clackGain);
    clackGain.connect(this.masterGain);
    clack.start(t);
    clack.stop(t + 0.08);

    // Resonant golden temple chime
    const chimeFreqs = complete ? [523.25, 783.99, 1046.5] : [392.0, 587.33];
    chimeFreqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + 0.03);
      g.gain.setValueAtTime(0.001, t + 0.03);
      g.gain.linearRampToValueAtTime(complete ? 0.16 : 0.1, t + 0.06 + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + (complete ? 0.95 : 0.52));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + 0.03);
      osc.stop(t + (complete ? 1.0 : 0.55));
    });
  }

  public playUltimateActivation() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    // Rapid mechanical wheel clicks (6 clicks accelerating)
    for (let i = 0; i < 6; i++) {
      const offset = i * 0.14;
      const clack = ctx.createOscillator();
      const cg = ctx.createGain();
      clack.type = 'square';
      clack.frequency.setValueAtTime(240 + i * 40, t + offset);
      clack.frequency.exponentialRampToValueAtTime(75, t + offset + 0.06);
      cg.gain.setValueAtTime(0.22, t + offset);
      cg.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.07);
      clack.connect(cg);
      cg.connect(this.masterGain);
      clack.start(t + offset);
      clack.stop(t + offset + 0.08);
    }

    // Deep sub bass swell + arena shockwave burst at 0.95s
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(55, t);
    sub.frequency.linearRampToValueAtTime(110, t + 0.9);
    sub.frequency.exponentialRampToValueAtTime(32, t + 2.1);
    sg.gain.setValueAtTime(0.05, t);
    sg.gain.linearRampToValueAtTime(0.45, t + 0.95);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 2.25);

    // Golden harmonic chord at pulse
    [293.66, 440, 587.33, 880].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, t + 0.92);
      osc.frequency.setValueAtTime(freq, t + 0.92);
      g.gain.setValueAtTime(0.001, t + 0.92);
      g.gain.linearRampToValueAtTime(0.08, t + 1.0);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.3);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + 0.92);
      osc.stop(t + 2.35);
    });
  }

  public playElementalAttack(type: 'fire' | 'electric' | 'ice' | 'explosion' | 'energy' | 'gravity' | 'poison') {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    if (type === 'explosion') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      lp.frequency.exponentialRampToValueAtTime(60, t + 0.55);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      noise.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.62);
      return;
    }

    if (type === 'electric') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1450, t);
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.16);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
      return;
    }

    if (type === 'ice') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1850, t);
      osc.frequency.exponentialRampToValueAtTime(920, t + 0.18);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
      return;
    }

    if (type === 'gravity') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.45);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
      return;
    }

    // Fire / Energy / Poison whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(type === 'fire' ? 540 : type === 'poison' ? 1100 : 880, t);
    bp.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.27);
  }
}

export const soundEngine = new SoundEngine();
