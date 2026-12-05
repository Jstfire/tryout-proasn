import React from 'react';

interface BrandMarkProps {
  className?: string;
  variant?: 'color' | 'mono' | 'reversed' | 'badge';
  decorative?: boolean;
}

const P_PATH =
  'M48 40 A12 12 0 0 1 60 28 H144 A64 64 0 0 1 144 156 H96 V216 A12 12 0 0 1 84 228 H60 A12 12 0 0 1 48 216 Z M144 60 L176 92 L144 124 L112 92 Z';
const DIAMOND_PATH = 'M168 176 L192 200 L168 224 L144 200 Z';

export const BrandMark: React.FC<BrandMarkProps> = ({
  className = 'w-8 h-8',
  variant = 'color',
  decorative = true,
}) => {
  const isBadge = variant === 'badge';
  const bodyFill =
    variant === 'reversed' || isBadge
      ? '#FFFFFF'
      : variant === 'mono'
      ? 'currentColor'
      : 'var(--brand-body)';
  const diamondFill =
    variant === 'reversed' || isBadge
      ? '#2DD4BF'
      : variant === 'mono'
      ? 'currentColor'
      : 'var(--brand-accent)';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      fill="none"
      className={`${className} shrink-0`}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
    >
      {!decorative && <title>ProASN Arena</title>}
      {isBadge && <rect x="0" y="0" width="256" height="256" rx="56" fill="#141923" />}
      <g transform={isBadge ? 'translate(36 36) scale(0.72)' : undefined}>
        <path fill={bodyFill} fillRule="evenodd" d={P_PATH} />
        <path fill={diamondFill} d={DIAMOND_PATH} />
      </g>
    </svg>
  );
};

interface BrandLockupProps {
  subtitle?: string;
  markClassName?: string;
  variant?: 'color' | 'reversed' | 'badge';
  compact?: boolean;
  hideSubtitleOnMobile?: boolean;
}

export const BrandLockup: React.FC<BrandLockupProps> = ({
  subtitle,
  markClassName = 'w-8 h-8',
  variant = 'color',
  compact = false,
  hideSubtitleOnMobile = false,
}) => {
  const isRev = variant === 'reversed';
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5 min-w-0">
      <BrandMark className={markClassName} variant={variant} decorative />
      {!compact && (
        <span className="leading-none text-left min-w-0">
          <span
            className={`block font-display font-bold tracking-tight text-[13px] min-[360px]:text-sm sm:text-[17px] truncate ${
              isRev ? 'text-white' : 'text-[var(--text-primary)]'
            }`}
          >
            ProASN&nbsp;Arena
          </span>
          {subtitle && (
            <span
              className={`${hideSubtitleOnMobile ? 'hidden sm:block' : 'block'} text-[11px] font-medium mt-0.5 ${
                isRev ? 'text-slate-300' : 'text-[var(--text-muted)]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
