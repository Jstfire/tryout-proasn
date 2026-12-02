// Zero-asset Web Audio API synthesizer for Kahoot/Quizizz tactile audio feedback
class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('proasn_sound_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('proasn_sound_muted', this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, durMs: number, type: OscillatorType = 'sine', delayMs = 0, vol = 0.08): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durMs / 1000);
  }

  playCorrect(streak = 1): void {
    const boost = Math.min(streak, 6) * 24;
    this.tone(523.25 + boost, 90, 'triangle', 0, 0.09);
    this.tone(659.25 + boost, 140, 'triangle', 70, 0.09);
  }

  playWrong(): void {
    this.tone(240, 120, 'sawtooth', 0, 0.05);
    this.tone(185, 180, 'sawtooth', 90, 0.05);
  }

  playClick(): void {
    this.tone(420, 45, 'sine', 0, 0.04);
  }

  playSubtestSwitch(): void {
    this.tone(587.33, 90, 'sine', 0, 0.08);
    this.tone(783.99, 130, 'sine', 85, 0.08);
  }

  playVictory(): void {
    this.tone(523.25, 110, 'triangle', 0, 0.09);
    this.tone(659.25, 110, 'triangle', 100, 0.09);
    this.tone(783.99, 110, 'triangle', 200, 0.09);
    this.tone(1046.5, 240, 'triangle', 310, 0.1);
  }
}

export const soundEngine = new GameSoundEngine();
