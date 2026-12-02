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
        return <path d="M28 14 H44 V68 H70 V86 H28 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'flag':
        return (
          <g>
            <rect x="24" y="14" width="10" height="72" rx="2" fill={strokeVal} />
            <polygon points="34,16 80,34 34,50" fill={fillVal} stroke={strokeVal} strokeWidth="3.2" strokeLinejoin="round" />
          </g>
        );
      case 'hook':
        return <path d="M26 16 H68 V36 H46 V66 H78 V84 H26 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'step':
        return <path d="M22 64 H42 V38 H60 V14 H78 V84 H22 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'key':
        return <path d="M20 26 H60 V40 H82 V56 H64 V74 H48 V56 H20 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'prong':
        return <path d="M22 16 H40 V56 H56 V28 H76 V82 H22 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'wedge':
        return <polygon points="22,16 82,36 46,84 22,60" fill={fillVal} stroke={strokeVal} strokeWidth="3.5" strokeLinejoin="round" />;
      case 'arrow':
      default:
        return <path d="M22 42 H54 V24 L82 50 L54 76 V58 H22 Z" fill={fillVal} stroke={strokeVal} strokeWidth="3.2" strokeLinejoin="round" />;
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
