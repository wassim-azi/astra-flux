/**
 * Procedural Web Audio API synthesizer for ASTRAFLUX.
 * Zero external audio assets required — instant low-latency playback on mobile Chrome.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private boostNoise: AudioBufferSourceNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boostGain: GainNode | null = null;

  private muted = false;
  private initialized = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Lazily initialize or resume AudioContext upon first user gesture.
   */
  unlock(): void {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.setupContinuousChannels();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Gracefully ignore audio errors on restricted devices
    }
  }

  private setupContinuousChannels(): void {
    if (!this.ctx || this.initialized) return;
    this.initialized = true;

    const now = this.ctx.currentTime;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.42, now);
    this.masterGain.connect(this.ctx.destination);

    // Continuous sci-fi electric turbine engine
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(220, now);
    this.engineFilter.Q.setValueAtTime(2.4, now);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0, now);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(55, now);

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.setValueAtTime(27.5, now);

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start(now);
    this.engineSubOsc.start(now);

    // Continuous filtered white noise for rocket booster roar
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.boostNoise = this.ctx.createBufferSource();
    this.boostNoise.buffer = noiseBuffer;
    this.boostNoise.loop = true;

    this.boostFilter = this.ctx.createBiquadFilter();
    this.boostFilter.type = 'bandpass';
    this.boostFilter.frequency.setValueAtTime(540, now);
    this.boostFilter.Q.setValueAtTime(0.85, now);

    this.boostGain = this.ctx.createGain();
    this.boostGain.gain.setValueAtTime(0, now);

    this.boostNoise.connect(this.boostFilter);
    this.boostFilter.connect(this.boostGain);
    this.boostGain.connect(this.masterGain);
    this.boostNoise.start(now);
  }

  /**
   * Modulate continuous engine and booster channels each frame.
   */
  updateContinuous(active: boolean, speedRatio: number, boosting: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.boostGain || !this.boostFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.6, speedRatio));

    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const baseFreq = 58 + clampedSpeed * 135 + (boosting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(240 + clampedSpeed * 950 + (boosting ? 600 : 0), now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.08 + Math.min(0.1, clampedSpeed * 0.08), now, 0.06);

    this.boostGain.gain.setTargetAtTime(boosting ? 0.28 : 0, now, 0.05);
    this.boostFilter.frequency.setTargetAtTime(boosting ? 680 + clampedSpeed * 320 : 420, now, 0.06);
  }

  playCountdownTick(finalLaunch = false): void {
    this.playTone(finalLaunch ? 880 : 440, finalLaunch ? 1180 : 440, finalLaunch ? 0.24 : 0.11, 'triangle', 0.18);
  }

  playSlingshotLaunch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Sub punch + rising synth sweep
    this.playTone(130, 42, 0.34, 'sine', 0.42);
    this.playTone(220, 740, 0.38, 'sawtooth', 0.14);
    this.playNoiseBurst(0.28, 700, 0.22, now);
  }

  playCoin(combo = 1): void {
    const pitchBoost = Math.min(12, combo - 1) * 38;
    this.playTone(760 + pitchBoost, 1140 + pitchBoost, 0.11, 'sine', 0.15);
  }

  playEnergyOrb(): void {
    this.playTone(520, 1040, 0.22, 'triangle', 0.22);
    setTimeout(() => this.playTone(780, 1480, 0.2, 'sine', 0.16), 55);
  }

  playSpeedGate(): void {
    this.playTone(340, 1120, 0.28, 'sawtooth', 0.13);
    this.playTone(680, 1360, 0.24, 'sine', 0.14);
  }

  playRampLaunch(): void {
    this.playTone(240, 640, 0.3, 'triangle', 0.2);
  }

  playLanding(intensity = 0.6): void {
    const clamped = Math.max(0.2, Math.min(1, intensity));
    this.playTone(125, 38, 0.22, 'sine', 0.35 * clamped);
    if (this.ctx) {
      this.playNoiseBurst(0.14, 340, 0.18 * clamped, this.ctx.currentTime);
    }
  }

  playObstacleHit(): void {
    this.playTone(160, 42, 0.28, 'sawtooth', 0.28);
    if (this.ctx) {
      this.playNoiseBurst(0.24, 520, 0.32, this.ctx.currentTime);
    }
  }

  playUpgrade(): void {
    this.playTone(523.25, 523.25, 0.1, 'triangle', 0.18);
    setTimeout(() => this.playTone(659.25, 659.25, 0.11, 'triangle', 0.18), 65);
    setTimeout(() => this.playTone(783.99, 1046.5, 0.22, 'sine', 0.22), 130);
  }

  playFinishVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, freq * 1.01, 0.36, 'triangle', 0.2), idx * 95);
    });
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, freq: number, volume: number, startTime: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const length = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
  }

  dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.boostNoise?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
