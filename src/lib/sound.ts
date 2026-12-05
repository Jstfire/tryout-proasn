// Procedural Web Audio API synthesizer for Kahoot/Quizizz BGM loops & tactile SFX (zero external assets)

export type BgmTrackId = 'quizizz_chill' | 'kahoot_groove' | 'blitz_arcade' | 'focus_lofi';

export interface BgmTrackMeta {
  id: BgmTrackId;
  title: string;
  subtitle: string;
  bpm: number;
}

export const BGM_TRACKS: BgmTrackMeta[] = [
  {
    id: 'quizizz_chill',
    title: 'Quizizz Synth Chill',
    subtitle: 'Beat santai fokus berpola arpeggio pentatonik (112 BPM)',
    bpm: 112,
  },
  {
    id: 'kahoot_groove',
    title: 'Kahoot Showtime Groove',
    subtitle: 'Bassline ceria ala lobi kuis interaktif (124 BPM)',
    bpm: 124,
  },
  {
    id: 'blitz_arcade',
    title: 'Turbo Blitz Arcade',
    subtitle: 'Ritme cepat berenergi tinggi untuk sprint & flash card (138 BPM)',
    bpm: 138,
  },
  {
    id: 'focus_lofi',
    title: 'Deep Focus Ambient',
    subtitle: 'Kord elektrik hangat berdurasi tenang untuk Simulasi 152 mnt (92 BPM)',
    bpm: 92,
  },
];

interface TrackPattern {
  bpm: number;
  bassOsc: OscillatorType;
  leadOsc: OscillatorType;
  bassVol: number;
  leadVol: number;
  bassNotes: Array<number | null>; // MIDI note numbers per 8th/16th step (16 steps)
  leadNotes: Array<number | null>;
  hiHat: number[]; // 0 or 1 per step
}

const PATTERNS: Record<BgmTrackId, TrackPattern> = {
  quizizz_chill: {
    bpm: 112,
    bassOsc: 'triangle',
    leadOsc: 'sine',
    bassVol: 0.065,
    leadVol: 0.045,
    // C major pentatonic warm groove (C4/A3/F3/G3 progression across 16 eighth-steps)
    bassNotes: [48, null, 48, 55, 45, null, 45, 52, 41, null, 41, 48, 43, null, 43, 50],
    leadNotes: [72, 76, 79, null, 72, 76, 81, 79, 69, 72, 76, null, 74, 72, 71, 67],
    hiHat: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1],
  },
  kahoot_groove: {
    bpm: 124,
    bassOsc: 'triangle',
    leadOsc: 'triangle',
    bassVol: 0.075,
    leadVol: 0.055,
    // Bouncy showtime octave groove
    bassNotes: [43, 55, 43, 55, 45, 57, 45, 57, 48, 60, 48, 60, 50, 62, 47, 50],
    leadNotes: [67, null, 71, 74, 69, null, 72, 76, 72, 76, 79, null, 74, 78, 81, 79],
    hiHat: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0],
  },
  blitz_arcade: {
    bpm: 138,
    bassOsc: 'sawtooth',
    leadOsc: 'square',
    bassVol: 0.036,
    leadVol: 0.028,
    // Energetic chiptune sprint
    bassNotes: [45, 45, 57, 45, 48, 48, 60, 48, 50, 50, 62, 50, 52, 52, 64, 55],
    leadNotes: [69, 72, 76, 81, 76, 79, 84, 79, 74, 77, 81, 77, 76, 79, 83, 88],
    hiHat: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  },
  focus_lofi: {
    bpm: 92,
    bassOsc: 'sine',
    leadOsc: 'sine',
    bassVol: 0.06,
    leadVol: 0.032,
    // Calm electric-piano feel
    bassNotes: [48, null, null, 48, 45, null, null, 45, 41, null, null, 41, 43, null, null, 43],
    leadNotes: [64, 67, 71, null, 64, 69, 72, null, 60, 65, 69, null, 62, 67, 71, null],
    hiHat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private bgmEnabled = false; // STRICT DEFAULT OFF as requested
  private bgmTrack: BgmTrackId = 'quizizz_chill';
  private volume = 0.65;
  private urgencyMode = false;
  private arenaActive = false;

  private loopTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  constructor() {
    try {
      this.sfxMuted = localStorage.getItem('proasn_sound_muted') === '1';
      // STRICT DEFAULT OFF: only active if user explicitly turned it on ('1')
      this.bgmEnabled = localStorage.getItem('proasn_bgm_enabled') === '1';
      const savedTrack = localStorage.getItem('proasn_bgm_track') as BgmTrackId | null;
      if (savedTrack && savedTrack in PATTERNS) {
        this.bgmTrack = savedTrack;
      }
      const rawVol = localStorage.getItem('proasn_master_vol');
      if (rawVol !== null && rawVol !== '') {
        const savedVol = Number(rawVol);
        if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
          this.volume = savedVol;
        }
      }
    } catch {
      this.sfxMuted = false;
      this.bgmEnabled = false;
    }
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getSfxCtx(): AudioContext | null {
    if (this.sfxMuted) return null;
    return this.ensureCtx();
  }

  isMuted(): boolean {
    return this.sfxMuted;
  }

  toggleMute(): boolean {
    this.sfxMuted = !this.sfxMuted;
    try {
      localStorage.setItem('proasn_sound_muted', this.sfxMuted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.sfxMuted;
  }

  setMuted(muted: boolean): boolean {
    this.sfxMuted = muted;
    try {
      localStorage.setItem('proasn_sound_muted', this.sfxMuted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.sfxMuted;
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  getBgmTrack(): BgmTrackId {
    return this.bgmTrack;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(vol: number): number {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('proasn_master_vol', String(this.volume));
    } catch {
      // ignore
    }
    return this.volume;
  }

  setBgmEnabled(on: boolean): boolean {
    this.bgmEnabled = on;
    try {
      localStorage.setItem('proasn_bgm_enabled', on ? '1' : '0');
    } catch {
      // ignore
    }
    if (on && this.arenaActive) {
      this.startScheduler();
    } else if (!on) {
      this.stopScheduler();
    }
    return this.bgmEnabled;
  }

  toggleBgm(): boolean {
    return this.setBgmEnabled(!this.bgmEnabled);
  }

  setBgmTrack(track: BgmTrackId, autoStart = true): void {
    if (!(track in PATTERNS)) return;
    this.bgmTrack = track;
    this.currentStep = 0;
    try {
      localStorage.setItem('proasn_bgm_track', track);
    } catch {
      // ignore
    }
    if (autoStart) {
      this.setBgmEnabled(true);
    }
  }

  setUrgencyMode(urgent: boolean): void {
    this.urgencyMode = urgent;
  }

  startArenaBgm(): void {
    this.arenaActive = true;
    if (this.bgmEnabled) {
      this.startScheduler();
    }
  }

  stopArenaBgm(): void {
    this.arenaActive = false;
    this.urgencyMode = false;
    this.stopScheduler();
  }

  private startScheduler(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (this.loopTimer !== null) return;

    this.nextStepTime = ctx.currentTime + 0.05;
    this.loopTimer = window.setInterval(() => {
      this.scheduleLookahead();
    }, 35);
  }

  private stopScheduler(): void {
    if (this.loopTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private scheduleLookahead(): void {
    if (!this.bgmEnabled || !this.arenaActive || !this.ctx) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      return;
    }

    const pat = PATTERNS[this.bgmTrack] || PATTERNS.quizizz_chill;
    const effectiveBpm = pat.bpm * (this.urgencyMode ? 1.28 : 1);
    const transpose = this.urgencyMode ? 2 : 0; // Mario Kart / Kahoot final-lap +2 semitone tension shift!
    const stepDurSec = 60 / effectiveBpm / 2; // eighth note steps

    while (this.nextStepTime < ctx.currentTime + 0.14) {
      this.playBgmStep(ctx, pat, this.currentStep % 16, this.nextStepTime, stepDurSec, transpose);
      this.nextStepTime += stepDurSec;
      this.currentStep = (this.currentStep + 1) % 16;
    }
  }

  private playBgmStep(
    ctx: AudioContext,
    pat: TrackPattern,
    step: number,
    when: number,
    stepDur: number,
    transpose = 0
  ): void {
    const master = Math.max(0.05, this.volume);
    const bassMidi = pat.bassNotes[step];
    if (bassMidi !== null) {
      this.scheduleNote(ctx, midiToHz(bassMidi + transpose), pat.bassOsc, when, stepDur * 0.85, pat.bassVol * master);
    }
    const leadMidi = pat.leadNotes[step];
    if (leadMidi !== null) {
      this.scheduleNote(ctx, midiToHz(leadMidi + transpose), pat.leadOsc, when, stepDur * 0.72, pat.leadVol * master);
    }
    if (pat.hiHat[step]) {
      this.scheduleHiHat(ctx, when, (this.urgencyMode ? 0.02 : 0.014) * master);
    }
  }

  private scheduleNote(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    when: number,
    durSec: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + Math.max(0.04, durSec));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + Math.max(0.05, durSec) + 0.01);
  }

  private scheduleHiHat(ctx: AudioContext, when: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(5200, when);
    osc.frequency.exponentialRampToValueAtTime(2200, when + 0.022);
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.0005, when + 0.025);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.03);
  }

  private tone(freq: number, durMs: number, type: OscillatorType = 'sine', delayMs = 0, baseVol = 0.08): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const vol = baseVol * Math.max(0.15, this.volume);
    const now = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durMs / 1000 + 0.01);
  }

  // Sub-bass pitch-envelope thump for visceral heartbeat ("Lub-Dub") and time-up drop
  private thump(startFreq: number, endFreq: number, durMs: number, delayMs = 0, baseVol = 0.16): void {
    const ctx = this.getSfxCtx();
    if (!ctx) return;
    const vol = baseVol * Math.max(0.15, this.volume);
    const now = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durMs / 1000);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durMs / 1000 + 0.02);
  }

  playCorrect(streak = 1): void {
    const boost = Math.min(streak, 6) * 26;
    this.tone(523.25 + boost, 95, 'triangle', 0, 0.12);
    this.tone(659.25 + boost, 140, 'triangle', 72, 0.12);
    this.tone(783.99 + boost, 165, 'sine', 140, 0.09);
  }

  playStreakMilestone(streak: number): void {
    if (streak < 3) return;
    this.tone(587.33, 90, 'triangle', 0, 0.11);
    this.tone(783.99, 90, 'triangle', 75, 0.11);
    this.tone(987.77, 110, 'triangle', 150, 0.12);
    this.tone(1174.66, 210, 'sine', 235, 0.12);
  }

  playWrong(): void {
    this.tone(240, 125, 'sawtooth', 0, 0.06);
    this.tone(180, 195, 'sawtooth', 95, 0.06);
  }

  playClick(): void {
    this.tone(440, 40, 'sine', 0, 0.05);
  }

  playBookmark(): void {
    this.tone(660, 60, 'sine', 0, 0.07);
    this.tone(880, 90, 'sine', 55, 0.07);
  }

  // Suspenseful heartbeat ("Lub-Dub") + accelerating chromatic clockwork + minor-2nd tension swell
  playCountdownTick(secondsLeft: number, isCritical = false): void {
    const clamped = Math.max(1, Math.min(10, secondsLeft));
    const step = 10 - clamped;

    // Layer 1: Visceral Sub-Bass Heartbeat ("Lub-Dub")
    this.thump(78 + step * 2, 36, 115, 0, isCritical ? 0.22 : 0.14);
    this.thump(66 + step * 2, 32, 130, isCritical ? 145 : 185, isCritical ? 0.18 : 0.11);

    // Layer 2: Rising Chromatic Metallic Clockwork Ticks
    const tickFreq = 920 + step * 75;
    this.tone(tickFreq, isCritical ? 75 : 55, 'triangle', 0, isCritical ? 0.13 : 0.09);
    this.tone(tickFreq * 1.5, 40, 'sine', 18, 0.05);

    if (clamped <= 2) {
      // Quadruple-time panic ticks on final 2 seconds
      this.tone(tickFreq * 1.12, 55, 'square', 180, 0.045);
      this.tone(tickFreq * 1.25, 55, 'triangle', 360, 0.11);
      this.tone(tickFreq * 1.4, 65, 'square', 540, 0.055);
    } else if (clamped <= 5 || isCritical) {
      // Double-time ticks on final 5 seconds
      this.tone(tickFreq * 1.18, 60, 'triangle', 260, 0.1);
    }

    // Layer 3: Suspenseful minor-second dissonant swell on last 5 seconds
    if (clamped <= 5) {
      const rootMidi = 64 + (5 - clamped); // E4 rising chromatically toward G#4/A4
      this.tone(midiToHz(rootMidi), 290, 'sawtooth', 40, 0.028);
      this.tone(midiToHz(rootMidi + 1), 290, 'triangle', 40, 0.042);
    }
  }

  // Dramatic warning stinger when timer hits 60s / 30s / 15s remaining
  playTimerWarning(stage: '60s' | '30s' | '15s' = '30s'): void {
    if (stage === '60s') {
      this.thump(82, 38, 150, 0, 0.16);
      this.tone(440, 130, 'triangle', 0, 0.11);
      this.tone(659.25, 190, 'triangle', 120, 0.12);
      return;
    }
    // 30s / 15s dramatic minor suspense stinger + double heartbeat
    this.thump(88, 36, 140, 0, 0.2);
    this.thump(76, 34, 160, 170, 0.18);
    this.tone(698.46, 120, 'sawtooth', 0, 0.045); // F5
    this.tone(659.25, 120, 'sawtooth', 125, 0.05); // E5
    this.tone(554.37, 260, 'triangle', 250, 0.12); // C#5
    this.tone(587.33, 260, 'sine', 250, 0.08); // minor tension rub
  }

  // Heavy cinematic sub-drop + dissonant game-show gong when timer expires at 00:00
  playTimeUp(): void {
    this.thump(145, 30, 520, 0, 0.25);
    this.tone(311.13, 260, 'sawtooth', 0, 0.06); // Eb4
    this.tone(220, 340, 'sawtooth', 110, 0.065); // A3 tritone drop
    this.tone(130.81, 480, 'triangle', 220, 0.13); // C3 gong
  }

  // Quick 2.2s demo of critical countdown -> time-up inside AudioControlPopover
  previewCriticalCountdown(): void {
    const savedMute = this.sfxMuted;
    if (savedMute) {
      this.setMuted(false);
    }
    this.playCountdownTick(3, true);
    window.setTimeout(() => this.playCountdownTick(2, true), 520);
    window.setTimeout(() => this.playCountdownTick(1, true), 1040);
    window.setTimeout(() => this.playTimeUp(), 1580);
  }

  playSubtestStart(): void {
    this.tone(440, 75, 'triangle', 0, 0.09);
    this.tone(554.37, 85, 'triangle', 80, 0.09);
    this.tone(659.25, 130, 'triangle', 165, 0.11);
  }

  playSubtestComplete(): void {
    this.tone(523.25, 95, 'triangle', 0, 0.1);
    this.tone(659.25, 95, 'triangle', 85, 0.1);
    this.tone(783.99, 100, 'triangle', 170, 0.11);
    this.tone(1046.5, 220, 'triangle', 260, 0.12);
  }

  playSubtestSwitch(): void {
    this.tone(587.33, 90, 'sine', 0, 0.1);
    this.tone(783.99, 140, 'sine', 85, 0.1);
  }

  playVictory(): void {
    this.tone(523.25, 110, 'triangle', 0, 0.11);
    this.tone(659.25, 110, 'triangle', 95, 0.11);
    this.tone(783.99, 110, 'triangle', 190, 0.11);
    this.tone(1046.5, 260, 'triangle', 290, 0.13);
    this.tone(1318.5, 300, 'sine', 360, 0.09);
  }
}

export const soundEngine = new GameSoundEngine();
