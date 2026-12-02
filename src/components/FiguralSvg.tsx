import React from 'react';
import type { FiguralSpec, MotifSpec } from '../lib/types';

function renderSingleMotif(m: MotifSpec, uid: string, boxSize = 100): React.ReactNode {
  const cx = boxSize / 2;
  const cy = boxSize / 2;
  const transform = [
    `translate(${cx}, ${cy})`,
    `scale(${m.flipX ? -1 : 1}, ${m.flipY ? -1 : 1})`,
    `rotate(${m.rot})`,
    `translate(${-cx}, ${-cy})`,
  ].join(' ');

  const patternId = `stripe_${uid}`;
  const fillVal =
    m.fill === 'solid' ? m.color : m.fill === 'striped' ? `url(#${patternId})` : '#FFFFFF';
  const strokeVal = m.color;

  const renderShape = () => {
    switch (m.shape) {
      case 'L':
        return <path d="M26 20 H44 V60 H74 V78 H26 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'flag':
        return (
          <g>
            <rect x="28" y="18" width="8" height="64" rx="2" fill={strokeVal} />
            <polygon points="36,20 76,34 36,48" fill={fillVal} stroke={strokeVal} strokeWidth="3.2" strokeLinejoin="round" />
          </g>
        );
      case 'hook':
        return <path d="M30 20 H66 V40 H48 V64 H72 V80 H30 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'step':
        return <path d="M22 64 H44 V42 H66 V22 H80 V78 H22 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'key':
        return <path d="M24 26 H60 V40 H78 V54 H64 V68 H50 V54 H24 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'prong':
        return <path d="M24 20 H42 V54 H58 V32 H74 V76 H24 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'wedge':
        return <polygon points="24,22 76,32 54,78 24,62" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'arrow':
      default:
        return <path d="M24 44 H54 V26 L80 50 L54 74 V56 H24 V36 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.2" strokeLinejoin="round" />;
    }
  };

  const renderAccent = () => {
    const accColor = m.fill === 'solid' ? '#F59E0B' : m.color;
    switch (m.accent) {
      case 'dot':
        return <circle cx="70" cy="24" r="7" fill={accColor} stroke="#FFFFFF" strokeWidth="1.5" />;
      case 'double_dot':
        return (
          <g>
            <circle cx="66" cy="22" r="5" fill={accColor} />
            <circle cx="78" cy="30" r="5" fill={accColor} />
          </g>
        );
      case 'bar':
        return <rect x="60" y="18" width="20" height="7" rx="2" fill={accColor} />;
      case 'ring':
        return <circle cx="70" cy="24" r="7" fill="#FFFFFF" stroke={m.color} strokeWidth="3.5" />;
      case 'cross':
        return (
          <g stroke={accColor} strokeWidth="3.5" strokeLinecap="round">
            <line x1="64" y1="18" x2="76" y2="30" />
            <line x1="76" y1="18" x2="64" y2="30" />
          </g>
        );
      case 'tri':
      default:
        return <polygon points="70,15 79,31 61,31" fill={accColor} />;
    }
  };

  const count = m.count ?? 1;
  return (
    <g>
      <defs>
        <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="#FFFFFF" />
          <line x1="0" y1="0" x2="0" y2="8" stroke={m.color} strokeWidth="3.5" />
        </pattern>
      </defs>
      <g transform={transform}>
        {renderShape()}
        {renderAccent()}
      </g>
      {count > 1 && (
        <g>
          {Array.from({ length: count }).map((_, i) => (
            <circle key={i} cx={16 + i * 12} cy={89} r={4} fill={m.color} />
          ))}
        </g>
      )}
    </g>
  );
}

export const FiguralSvg: React.FC<{ spec: FiguralSpec; className?: string }> = ({ spec, className = '' }) => {
  const uid = React.useId().replace(/:/g, '');

  if (spec.kind === 'motif') {
    return (
      <svg viewBox="0 0 100 100" className={`bg-[#F8FAFC] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] ${className}`}>
        <rect x="2" y="2" width="96" height="96" rx="10" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />
        {renderSingleMotif(spec, uid)}
      </svg>
    );
  }

  if (spec.kind === 'sequence') {
    return (
      <div className={`grid grid-cols-4 gap-2 sm:gap-3 bg-[var(--surface-subtle)] p-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] ${className}`}>
        {spec.frames.map((frame, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Langkah {i + 1}
            </span>
            <svg viewBox="0 0 100 100" className="w-full max-w-[92px] aspect-square bg-[#F8FAFC] rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
              {renderSingleMotif(frame, `${uid}_f${i}`)}
            </svg>
          </div>
        ))}
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)]">Langkah 4</span>
          <div className="w-full max-w-[92px] aspect-square bg-[var(--accent-soft)] rounded-[var(--radius-sm)] border-2 border-dashed border-[var(--accent-border)] flex items-center justify-center">
            <span className="text-2xl font-extrabold text-[var(--accent-text)]">?</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-3 gap-2 bg-[var(--surface-subtle)] p-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] max-w-[310px] mx-auto ${className}`}>
      {spec.cells.map((cell, i) => (
        <svg key={i} viewBox="0 0 100 100" className="w-full aspect-square bg-[#F8FAFC] rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
          {renderSingleMotif(cell, `${uid}_c${i}`)}
        </svg>
      ))}
      <div className="w-full aspect-square bg-[var(--accent-soft)] rounded-[var(--radius-sm)] border-2 border-dashed border-[var(--accent-border)] flex items-center justify-center">
        <span className="text-2xl font-extrabold text-[var(--accent-text)]">?</span>
      </div>
    </div>
  );
};
