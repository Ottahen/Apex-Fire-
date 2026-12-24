import { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playShot(weaponId: WeaponId, volumeScale = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || volumeScale <= 0.02) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, volumeScale);
    const jitter = 0.94 + Math.random() * 0.12;

    // Noise crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const nGain = ctx.createGain();

    // Punch body oscillator
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();

    if (weaponId === 'k9_pistol') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 * jitter, now);
      filter.Q.value = 0.9;
      nGain.gain.setValueAtTime(0.18 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.06);
      oGain.gain.setValueAtTime(0.18 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    } else if (weaponId === 'vektor_smg') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100 * jitter, now);
      filter.Q.value = 1.1;
      nGain.gain.setValueAtTime(0.14 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(290 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.045);
      oGain.gain.setValueAtTime(0.11 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    } else if (weaponId === 'striker_shotgun') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1300 * jitter, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.24);
      nGain.gain.setValueAtTime(0.36 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
      oGain.gain.setValueAtTime(0.34 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (weaponId === 'falcon_ar') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 * jitter, now);
      filter.Q.value = 0.7;
      nGain.gain.setValueAtTime(0.22 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.075);
      oGain.gain.setValueAtTime(0.17 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (weaponId === 'ember_lmg') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1850 * jitter, now);
      nGain.gain.setValueAtTime(0.24 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      oGain.gain.setValueAtTime(0.2 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    } else {
      // raptor_dmr
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800 * jitter, now);
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.22);
      nGain.gain.setValueAtTime(0.32 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      oGain.gain.setValueAtTime(0.26 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    }

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.28);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHitmarker(crit = false, shieldHit = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shieldHit ? 'sine' : 'triangle';
    const base = crit ? 1480 : shieldHit ? 1120 : 880;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.045);
    gain.gain.setValueAtTime(crit ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playShieldBreak(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2400, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.2);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    oGain.gain.setValueAtTime(0.12, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playElimination(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  playReload(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 520].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.09;
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, t + 0.03);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    });
  }

  playExplosion(volumeScale = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, volumeScale);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.65);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.45 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.75);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    oGain.gain.setValueAtTime(0.42 * vol, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playDash(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.13);
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.19);
  }

  playPickup(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  playHealComplete(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playPlayerHurt(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playAirDropHorn(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    osc.frequency.setValueAtTime(146.8, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.9);
  }

  playVictory(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.095;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }
}
