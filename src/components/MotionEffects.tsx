import React, { useEffect, useRef, useState } from 'react';

interface ParticleSpec {
  id: number;
  dx: string;
  dy: string;
  rot: string;
  shape: 'diamond' | 'circle' | 'bar' | 'tri';
  color: string;
  delay: string;
}

const PARTICLES: ParticleSpec[] = [
  { id: 0, dx: '-94px', dy: '-58px', rot: '-160deg', shape: 'diamond', color: 'var(--accent-primary)', delay: '0ms' },
  { id: 1, dx: '-58px', dy: '-92px', rot: '140deg', shape: 'bar', color: 'var(--game-gold)', delay: '20ms' },
  { id: 2, dx: '-18px', dy: '-104px', rot: '-90deg', shape: 'circle', color: 'var(--myasn-blue)', delay: '15ms' },
  { id: 3, dx: '22px', dy: '-102px', rot: '175deg', shape: 'tri', color: 'var(--accent-primary)', delay: '0ms' },
  { id: 4, dx: '64px', dy: '-88px', rot: '-135deg', shape: 'diamond', color: 'var(--myasn-pink)', delay: '30ms' },
  { id: 5, dx: '96px', dy: '-52px', rot: '190deg', shape: 'bar', color: 'var(--game-gold)', delay: '10ms' },
  { id: 6, dx: '-106px', dy: '-12px', rot: '120deg', shape: 'tri', color: 'var(--myasn-blue)', delay: '25ms' },
  { id: 7, dx: '108px', dy: '-8px', rot: '-140deg', shape: 'circle', color: 'var(--accent-primary)', delay: '20ms' },
  { id: 8, dx: '-76px', dy: '38px', rot: '95deg', shape: 'bar', color: 'var(--myasn-pink)', delay: '35ms' },
  { id: 9, dx: '78px', dy: '40px', rot: '-110deg', shape: 'diamond', color: 'var(--myasn-blue)', delay: '30ms' },
  { id: 10, dx: '-40px', dy: '-48px', rot: '220deg', shape: 'circle', color: 'var(--game-gold)', delay: '0ms' },
  { id: 11, dx: '42px', dy: '-46px', rot: '-210deg', shape: 'tri', color: 'var(--game-gold)', delay: '10ms' },
  { id: 12, dx: '0px', dy: '-76px', rot: '160deg', shape: 'diamond', color: 'var(--status-success)', delay: '15ms' },
  { id: 13, dx: '-12px', dy: '48px', rot: '-120deg', shape: 'circle', color: 'var(--accent-primary)', delay: '25ms' },
];

export const BurstConfetti: React.FC<{
  triggerKey: number;
  variant?: 'correct' | 'victory';
}> = ({ triggerKey, variant = 'correct' }) => {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (triggerKey <= 0) return;
    setActive(true);
    const t = window.setTimeout(() => setActive(false), 860);
    return () => window.clearTimeout(t);
  }, [triggerKey]);

  if (!active || triggerKey <= 0) return null;

  const mult = variant === 'victory' ? 1.35 : 1;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-6 flex justify-center z-20 overflow-visible"
    >
      <div className="relative w-1 h-1">
        {PARTICLES.map((p) => {
          const dxNum = parseFloat(p.dx) * mult;
          const dyNum = parseFloat(p.dy) * mult;
          const style = {
            '--dx': `${dxNum}px`,
            '--dy': `${dyNum}px`,
            '--rot': p.rot,
            animationDelay: p.delay,
          } as React.CSSProperties;

          return (
            <svg
              key={p.id}
              viewBox="0 0 12 12"
              width="11"
              height="11"
              style={style}
              className="absolute -left-1.5 -top-1.5 confetti-particle"
            >
              {p.shape === 'diamond' && <polygon points="6,1 11,6 6,11 1,6" fill={p.color} />}
              {p.shape === 'circle' && <circle cx="6" cy="6" r="4.5" fill={p.color} />}
              {p.shape === 'bar' && <rect x="2" y="4" width="8" height="4" rx="2" fill={p.color} />}
              {p.shape === 'tri' && <polygon points="6,1 11,10 1,10" fill={p.color} />}
            </svg>
          );
        })}
      </div>
    </div>
  );
};

export const FloatingScorePop: React.FC<{
  triggerKey: number;
  points: number;
  streak: number;
  isProfile?: boolean;
}> = ({ triggerKey, points, streak, isProfile = false }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (triggerKey <= 0) return;
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 960);
    return () => window.clearTimeout(t);
  }, [triggerKey]);

  if (!visible || triggerKey <= 0) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute right-4 -top-2 z-20 flex items-center gap-1.5 float-score-up"
    >
      <span className="px-3 py-1 rounded-full bg-[var(--accent-primary)] text-[var(--text-on-accent)] text-xs font-mono-num font-extrabold shadow-[var(--shadow-md)]">
        {isProfile ? `+${points} pts` : `+${points} poin`}
      </span>
      {!isProfile && streak >= 2 && (
        <span className="px-2.5 py-1 rounded-full bg-[var(--game-gold-soft)] border border-[var(--game-gold)] text-[var(--status-warning-text)] text-xs font-mono-num font-extrabold shadow-[var(--shadow-sm)]">
          STREAK {streak}x
        </span>
      )}
    </div>
  );
};

export const AnimatedNumber: React.FC<{
  value: number;
  suffix?: string;
  durationMs?: number;
}> = ({ value, suffix = '', durationMs = 460 }) => {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = value;

    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(endVal);
      return;
    }

    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);
      setDisplay(next);
      if (t < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value, durationMs]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
};

export const TimerRing: React.FC<{
  seconds: number;
  maxSeconds: number;
  urgent: boolean;
}> = ({ seconds, maxSeconds, urgent }) => {
  const r = 8;
  const circ = 2 * Math.PI * r;
  const ratio = maxSeconds > 0 ? Math.max(0, Math.min(1, seconds / maxSeconds)) : 0;
  const offset = circ * (1 - ratio);

  return (
    <svg viewBox="0 0 22 22" className="w-4 h-4 -rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx="11"
        cy="11"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="2.5"
      />
      <circle
        cx="11"
        cy="11"
        r={r}
        fill="none"
        stroke={urgent ? 'var(--status-danger)' : 'var(--accent-primary)'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 450ms linear' }}
      />
    </svg>
  );
};

export const UrgentTimeVignette: React.FC<{
  active: boolean;
  seconds: number;
  label?: string;
}> = ({ active, seconds, label }) => {
  if (!active || seconds <= 0) return null;
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 urgent-vignette-pulse"
        style={{
          boxShadow: 'inset 0 0 65px 8px rgba(220, 38, 38, 0.24)',
        }}
      />
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-[5.5rem] sm:top-[6.25rem] right-3 sm:right-6 z-30 px-3 py-1.5 rounded-[var(--radius-md)] bg-[var(--status-danger)] text-white shadow-[var(--shadow-modal)] flex items-center gap-2 countdown-digit-pop"
        key={seconds}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider opacity-90">
          {label || 'Waktu Hampir Habis'}
        </span>
        <span className="font-mono-num font-extrabold text-base sm:text-lg leading-none">
          {seconds}s
        </span>
      </div>
    </>
  );
};

export const StreakComboBanner: React.FC<{
  streak: number;
  triggerKey: number;
}> = ({ streak, triggerKey }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (triggerKey <= 0 || streak < 3) return;
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 1800);
    return () => window.clearTimeout(t);
  }, [triggerKey, streak]);

  if (!visible || triggerKey <= 0 || streak < 3) return null;

  const headline =
    streak >= 10
      ? `COMBO ${streak}x! LUAR BIASA`
      : streak >= 5
      ? `STREAK ${streak}x! ON FIRE`
      : `COMBO ${streak}x! MANTAP`;

  return (
    <div
      key={triggerKey}
      aria-live="polite"
      className="pointer-events-none fixed top-20 inset-x-0 z-40 flex justify-center px-4 combo-banner-slam"
    >
      <div className="px-4 py-2 rounded-full bg-[var(--surface-ink)] text-[var(--text-on-ink)] border border-[var(--game-gold)] shadow-[var(--shadow-modal)] flex items-center gap-2 text-xs sm:text-sm font-display font-extrabold tracking-wide">
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-[var(--game-gold)] shrink-0" fill="currentColor" aria-hidden="true">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
        <span>{headline}</span>
      </div>
    </div>
  );
};

export const AnswerFlashOverlay: React.FC<{
  state: 'correct' | 'wrong' | null;
  triggerKey: number;
}> = ({ state, triggerKey }) => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (triggerKey <= 0 || !state) return;
    setShow(true);
    const t = window.setTimeout(() => setShow(false), 680);
    return () => window.clearTimeout(t);
  }, [triggerKey, state]);

  if (!show || !state || triggerKey <= 0) return null;

  const tint =
    state === 'correct'
      ? 'inset 0 0 0 3px var(--status-success), 0 0 28px rgba(16, 185, 129, 0.24)'
      : 'inset 0 0 0 3px var(--status-danger), 0 0 24px rgba(220, 38, 38, 0.22)';

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none fixed inset-2 sm:inset-4 rounded-[var(--radius-lg)] z-30 answer-flash-pulse"
      style={{ boxShadow: tint }}
    />
  );
};
