// Procedural Web Audio API synthesizer for crisp, cozy snow-plowing sound effects

const PENTATONIC_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
];

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;

  private driftSource: AudioBufferSourceNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private lastChimeTime = 0;
  private chimeStep = 0;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);

    this.setupContinuousLoops();
    this.unlocked = true;
  }

  private createNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-tinted noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    }
    return buffer;
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // 1. Cozy engine purr (triangle + sub sine through warm lowpass)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'triangle';
    this.engineOsc.frequency.value = 54;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'sawtooth';
    this.engineSubOsc.frequency.value = 27;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.28;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();

    // 2. Crisp snow-scrape loop
    const noiseBuffer = this.createNoiseBuffer(2.0);
    if (noiseBuffer) {
      this.scrapeSource = this.ctx.createBufferSource();
      this.scrapeSource.buffer = noiseBuffer;
      this.scrapeSource.loop = true;

      this.scrapeFilter = this.ctx.createBiquadFilter();
      this.scrapeFilter.type = 'bandpass';
      this.scrapeFilter.frequency.value = 950;
      this.scrapeFilter.Q.value = 0.9;

      this.scrapeGain = this.ctx.createGain();
      this.scrapeGain.gain.value = 0.0;

      this.scrapeSource.connect(this.scrapeFilter);
      this.scrapeFilter.connect(this.scrapeGain);
      this.scrapeGain.connect(this.masterGain);
      this.scrapeSource.start();

      // 3. Drift tire slide hiss
      this.driftSource = this.ctx.createBufferSource();
      this.driftSource.buffer = noiseBuffer;
      this.driftSource.loop = true;

      this.driftFilter = this.ctx.createBiquadFilter();
      this.driftFilter.type = 'highpass';
      this.driftFilter.frequency.value = 1800;
      this.driftFilter.Q.value = 2.2;

      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0.0;

      this.driftSource.connect(this.driftFilter);
      this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
      this.driftSource.start();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    active: boolean,
    speedNorm: number,
    clearingIntensity: number,
    driftIntensity: number
  ): void {
    if (!this.ctx || !this.unlocked) return;
    const t = this.ctx.currentTime;

    if (!active) {
      this.engineGain?.gain.setTargetAtTime(0, t, 0.08);
      this.scrapeGain?.gain.setTargetAtTime(0, t, 0.06);
      this.driftGain?.gain.setTargetAtTime(0, t, 0.06);
      return;
    }

    const clampedSpeed = Math.min(1.4, Math.max(0, speedNorm));
    const clampedClear = Math.min(1, Math.max(0, clearingIntensity));
    const clampedDrift = Math.min(1, Math.max(0, driftIntensity));

    if (this.engineOsc && this.engineSubOsc && this.engineFilter && this.engineGain) {
      this.engineOsc.frequency.setTargetAtTime(52 + clampedSpeed * 44, t, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(26 + clampedSpeed * 22, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(160 + clampedSpeed * 260, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.055 + clampedSpeed * 0.055, t, 0.08);
    }

    if (this.scrapeFilter && this.scrapeGain) {
      this.scrapeFilter.frequency.setTargetAtTime(750 + clampedClear * 1200 + clampedSpeed * 350, t, 0.04);
      this.scrapeGain.gain.setTargetAtTime(clampedClear * 0.24 * Math.min(1, clampedSpeed + 0.2), t, 0.04);
    }

    if (this.driftFilter && this.driftGain) {
      this.driftFilter.frequency.setTargetAtTime(1600 + clampedDrift * 1400, t, 0.04);
      this.driftGain.gain.setTargetAtTime(clampedDrift * 0.16, t, 0.04);
    }
  }

  public playSnowChime(comboMultiplier: number): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastChimeTime < 105) return;
    this.lastChimeTime = nowMs;

    const t = this.ctx.currentTime;
    const comboIndex = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.floor((comboMultiplier - 1) * 2.2) + (this.chimeStep % 3)
    );
    this.chimeStep = (this.chimeStep + 1) % 6;

    const freq = PENTATONIC_FREQS[comboIndex];

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, t);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.095, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    overtone.start(t);
    osc.stop(t + 0.26);
    overtone.stop(t + 0.26);
  }

  public playDriftTierUp(multiplier: number): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const baseIdx = Math.min(5, Math.floor((multiplier - 1) * 1.5));
    const notes = [
      PENTATONIC_FREQS[baseIdx],
      PENTATONIC_FREQS[Math.min(PENTATONIC_FREQS.length - 1, baseIdx + 2)],
    ];

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playMoundBust(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;

    // Warm thump
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    subGain.gain.setValueAtTime(0.24, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.2);

    // Sparkle chord
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.04;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playBump(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.14);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  public playUpgrade(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  public playTick(urgent: boolean): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 880 : 660, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.08, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playRoundStart(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    [392.0, 523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playRoundComplete(isPerfect: boolean): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const notes = isPerfect
      ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51]
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playRoundFail(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    [392.0, 349.23, 293.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }
}

export const synthAudio = new SynthAudioEngine();
