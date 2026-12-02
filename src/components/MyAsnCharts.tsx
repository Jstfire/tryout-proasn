import React from 'react';
import type { LiterasiDigitalItem, MansoskulDetailItem, RiasecProfile, TalentDnaProfile } from '../lib/types';
import { AnimatedNumber } from './MotionEffects';

export const JpmGauge: React.FC<{ percent: number | null; category: string | null }> = ({ percent, category }) => {
  const val = Math.min(100, Math.max(0, percent ?? 0));
  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ - (val / 100) * circ;
  const color = val >= 90 ? 'var(--status-success)' : val >= 70 ? 'var(--status-warning)' : 'var(--status-danger)';

  return (
    <div className="flex items-center gap-5">
      <div className="relative w-28 h-28 shrink-0">
        <svg viewBox="0 0 112 112" className="w-full h-full gauge-arc-draw">
          <circle cx="56" cy="56" r={r} fill="none" stroke="var(--surface-subtle)" strokeWidth="10" />
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 600ms var(--ease-out)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold font-mono-num text-[var(--text-primary)]">
            {percent !== null ? <AnimatedNumber value={Math.round(val)} suffix="%" durationMs={650} /> : '-'}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">JPM</span>
        </div>
      </div>
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Job-Person Match</div>
        <div className="font-display text-lg font-bold text-[var(--text-primary)] mt-0.5">
          {category || 'Belum Tersedia'}
        </div>
        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
          {val >= 90
            ? 'Sangat selaras dengan standar kompetensi jabatan target (>= 90%).'
            : val >= 70
            ? 'Memenuhi mayoritas indikator jabatan dengan beberapa area penguatan (70%-89%).'
            : 'Perlu peningkatan terarah pada kompetensi kunci (< 70%).'}
        </p>
      </div>
    </div>
  );
};

const BOX_LABELS: Record<number, string> = {
  1: 'Pembenahan',
  2: 'Pelaksana',
  3: 'Berkembang',
  4: 'Kontributor',
  5: 'Pilar Inti',
  6: 'Akselerasi',
  7: 'Spesialis',
  8: 'Kandidat Kunci',
  9: 'Rising Star',
};

export const NineBoxTalentMatrix: React.FC<{ activeBox: number | null }> = ({ activeBox }) => {
  const rows = [
    [4, 7, 9],
    [2, 5, 8],
    [1, 3, 6],
  ];

  return (
    <div>
      <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)] mb-2">
        <span>Sumbu Y: Kinerja / Kompetensi</span>
        <span>Sumbu X: Potensi Kognitif</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {rows.flat().map((boxNum) => {
          const isActive = activeBox === boxNum;
          const isTopTier = boxNum === 9 || boxNum === 8 || boxNum === 6;

          return (
            <div
              key={boxNum}
              className={`rounded-[var(--radius-sm)] border p-2.5 text-center transition-colors duration-150 ${
                isActive
                  ? 'bg-[var(--surface-ink)] border-[var(--surface-ink)] text-[var(--text-on-ink)] nine-box-pulse'
                  : isTopTier
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface-page)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <div className="text-xs font-extrabold font-mono-num">Kotak {boxNum}</div>
              <div className={`text-[11px] font-medium mt-0.5 ${isActive ? 'text-[var(--accent-primary)]' : ''}`}>
                {BOX_LABELS[boxNum]}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const RiasecHexagonChart: React.FC<{ riasec: RiasecProfile }> = ({ riasec }) => {
  const order = ['R', 'I', 'A', 'S', 'E', 'C'];
  const byCode = new Map(riasec.dimensions.map((d) => [d.code, d]));
  const cx = 130;
  const cy = 120;
  const maxR = 82;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (-90 + idx * 60) * (Math.PI / 180);
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const polygonPts = order
    .map((code, i) => {
      const pct = Math.max(12, byCode.get(code)?.pct ?? 0) / 100;
      const p = pointAt(i, pct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 260 245" className="w-full max-w-[260px]">
        {[0.25, 0.5, 0.75, 1].map((ring) => {
          const pts = order
            .map((_, i) => {
              const p = pointAt(i, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return <polygon key={ring} points={pts} fill="none" stroke="var(--border-strong)" strokeWidth="1" />;
        })}
        {order.map((_, i) => {
          const p = pointAt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="var(--border-subtle)" strokeWidth="1" />;
        })}
        <polygon points={polygonPts} fill="var(--chart-fill)" stroke="var(--accent-primary)" strokeWidth="2.5" className="radar-bloom" />
        {order.map((code, i) => {
          const dim = byCode.get(code);
          const pt = pointAt(i, Math.max(12, dim?.pct ?? 0) / 100);
          const lblPt = pointAt(i, 1.22);
          return (
            <g key={code}>
              <circle cx={pt.x} cy={pt.y} r="4" fill="var(--text-primary)" stroke="var(--surface-card)" strokeWidth="1.5" />
              <text
                x={lblPt.x}
                y={lblPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="var(--text-primary)"
                className="text-[11px] font-bold"
              >
                {code} ({dim?.pct ?? 0}%)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const MANSOSKUL_RADAR_ORDER: Array<{ key: string; lines: string[]; fullLabel: string }> = [
  { key: 'integritas', lines: ['Integritas'], fullLabel: 'Integritas' },
  { key: 'kerjasama', lines: ['Kerjasama'], fullLabel: 'Kerjasama' },
  { key: 'komunikasi', lines: ['Komunikasi'], fullLabel: 'Komunikasi' },
  { key: 'mengelola_perubahan', lines: ['Mengelola Perubahan'], fullLabel: 'Mengelola Perubahan' },
  { key: 'orientasi_hasil', lines: ['Orientasi pada Hasil'], fullLabel: 'Orientasi pada Hasil' },
  { key: 'pelayanan_publik', lines: ['Pelayanan Publik'], fullLabel: 'Pelayanan Publik' },
  { key: 'pengambilan_keputusan', lines: ['Pengambilan', 'Keputusan'], fullLabel: 'Pengambilan Keputusan' },
  { key: 'pengembangan_diri', lines: ['Pengembangan', 'Diri & Orla'], fullLabel: 'Pengembangan Diri & Orla' },
  { key: 'perekat_bangsa', lines: ['Perekat Bangsa'], fullLabel: 'Perekat Bangsa' },
];

function resolveScale4(item?: MansoskulDetailItem): number | null {
  if (!item) return null;
  if (typeof item.scale4 === 'number') return item.scale4;
  if (typeof item.pct === 'number') return Math.round(((item.pct / 100) * 4) * 4) / 4;
  return null;
}

export const MansoskulRadarChart: React.FC<{ items: MansoskulDetailItem[] }> = ({ items }) => {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const n = MANSOSKUL_RADAR_ORDER.length;
  const cx = 215;
  const cy = 152;
  const maxR = 82;

  const pt = (idx: number, ratio: number) => {
    const angle = (-90 + (idx * 360) / n) * (Math.PI / 180);
    return { x: cx + Math.cos(angle) * maxR * ratio, y: cy + Math.sin(angle) * maxR * ratio };
  };

  const pointsWithVal = MANSOSKUL_RADAR_ORDER.map((cfg, i) => {
    const item = byKey.get(cfg.key);
    const val = resolveScale4(item);
    const ratio = val !== null ? Math.min(1, Math.max(0.08, val / 4)) : 0.08;
    return { cfg, val, item, point: pt(i, ratio), idx: i };
  });

  const hasAnyValue = pointsWithVal.some((p) => p.val !== null);
  const polygonPts = pointsWithVal.map((p) => `${p.point.x.toFixed(1)},${p.point.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col items-center w-full">
      <svg viewBox="0 0 430 330" className="w-full max-w-[430px] mx-auto" role="img" aria-label="Grafik radar 9 kompetensi manajerial dan sosiokultural skala 1 sampai 4">
        {[1, 2, 3, 4].map((ring) => {
          const r = ring / 4;
          const pts = MANSOSKUL_RADAR_ORDER.map((_, i) => `${pt(i, r).x.toFixed(1)},${pt(i, r).y.toFixed(1)}`).join(' ');
          return <polygon key={ring} points={pts} fill="none" stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {MANSOSKUL_RADAR_ORDER.map((_, i) => {
          const outer = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {[1, 2, 3, 4].map((tick) => {
          const tp = pt(0, tick / 4);
          return (
            <text
              key={tick}
              x={tp.x}
              y={tp.y + 3}
              textAnchor="middle"
              fill="var(--text-muted)"
              className="text-[9px] font-semibold font-mono-num"
            >
              {tick}
            </text>
          );
        })}

        {hasAnyValue && (
          <g className="radar-bloom">
            <polygon points={polygonPts} fill="var(--myasn-pink-fill)" stroke="var(--myasn-pink)" strokeWidth="2" />
            {pointsWithVal.map((p) => (
              <circle
                key={p.cfg.key}
                cx={p.point.x}
                cy={p.point.y}
                r="3.8"
                fill="var(--myasn-pink)"
                stroke="var(--surface-card)"
                strokeWidth="1.2"
              >
                <title>
                  {p.cfg.fullLabel}: {p.val !== null ? `${p.val} / 4` : '-'}
                </title>
              </circle>
            ))}
          </g>
        )}

        {MANSOSKUL_RADAR_ORDER.map((cfg, i) => {
          const lp = pt(i, 1.18);
          const angleDeg = -90 + (i * 360) / n;
          const rad = angleDeg * (Math.PI / 180);
          const cos = Math.cos(rad);
          const anchor: 'middle' | 'start' | 'end' = Math.abs(cos) < 0.15 ? 'middle' : cos > 0 ? 'start' : 'end';
          const yOffset = i === 0 ? -4 : cfg.lines.length > 1 ? -4 : 3;

          return (
            <text
              key={cfg.key}
              x={lp.x}
              y={lp.y + yOffset}
              textAnchor={anchor}
              fill="var(--text-secondary)"
              className="text-[10.5px] font-medium"
            >
              {cfg.lines.map((line, lineIdx) => (
                <tspan key={lineIdx} x={lp.x} dy={lineIdx === 0 ? 0 : 12}>
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}

        <g transform="translate(215, 306)">
          <circle cx="-78" cy="-3.5" r="5" fill="var(--myasn-pink)" />
          <text x="-67" y="0" fill="var(--text-secondary)" className="text-[11px] font-medium">
            Manajerial dan Sosiokultural
          </text>
        </g>
      </svg>
    </div>
  );
};

export const TeknologiInfrastrukturRadarChart: React.FC<{ values?: [number, number, number] }> = ({
  values = [0, 0, 0],
}) => {
  const cx = 160;
  const cy = 122;
  const maxR = 72;
  const axes = [
    { key: 'TK-TL-TI', label: 'TK-TL-TI', val: values[0] },
    { key: 'ITI', label: 'ITI', val: values[1] },
    { key: 'SIM', label: 'SIM', val: values[2] },
  ];

  const pt = (idx: number, ratio: number) => {
    const angle = (-90 + idx * 120) * (Math.PI / 180);
    return { x: cx + Math.cos(angle) * maxR * ratio, y: cy + Math.sin(angle) * maxR * ratio };
  };

  const hasNonZero = values.some((v) => v > 0);
  const polygonPts = axes
    .map((ax, i) => {
      const p = pt(i, Math.min(5, Math.max(0, ax.val)) / 5);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 320 250" className="w-full max-w-[320px] mx-auto" role="img" aria-label="Grafik radar Teknologi dan Infrastruktur skala 1 sampai 5">
      {[1, 2, 3, 4, 5].map((ring) => {
        const r = ring / 5;
        const pts = axes.map((_, i) => `${pt(i, r).x.toFixed(1)},${pt(i, r).y.toFixed(1)}`).join(' ');
        return <polygon key={ring} points={pts} fill="none" stroke="var(--border-subtle)" strokeWidth="1" />;
      })}
      {axes.map((_, i) => {
        const outer = pt(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border-subtle)" strokeWidth="1" />;
      })}
      {[1, 2, 3, 4, 5].map((tick) => {
        const tp = pt(0, tick / 5);
        return (
          <text
            key={tick}
            x={tp.x}
            y={tp.y - 3}
            textAnchor="middle"
            fill="var(--text-muted)"
            className="text-[9px] font-semibold font-mono-num"
          >
            {tick}
          </text>
        );
      })}

      {hasNonZero ? (
        <g className="radar-bloom">
          <polygon points={polygonPts} fill="var(--myasn-blue-fill)" stroke="var(--myasn-blue)" strokeWidth="2" />
          {axes.map((ax, i) => {
            const p = pt(i, Math.min(5, Math.max(0, ax.val)) / 5);
            return <circle key={ax.key} cx={p.x} cy={p.y} r="3.8" fill="var(--myasn-blue)" stroke="var(--surface-card)" strokeWidth="1.2" />;
          })}
        </g>
      ) : (
        <circle cx={cx} cy={cy} r="4.5" fill="var(--myasn-blue)">
          <title>Teknologi & Infrastruktur: 0 / 5</title>
        </circle>
      )}

      <text x={cx} y={cy - maxR - 18} textAnchor="middle" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        TK-TL-TI
      </text>
      <text x={pt(1, 1).x + 12} y={pt(1, 1).y + 8} textAnchor="start" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        ITI
      </text>
      <text x={pt(2, 1).x - 12} y={pt(2, 1).y + 8} textAnchor="end" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        SIM
      </text>

      <g transform="translate(160, 226)">
        <circle cx="-68" cy="-3.5" r="5" fill="var(--myasn-blue)" />
        <text x="-58" y="0" fill="var(--text-secondary)" className="text-[11px] font-medium">
          Teknologi & Infrastruktur
        </text>
      </g>
    </svg>
  );
};

export const KompetensiDigitalRadarChart: React.FC<{ items: LiterasiDigitalItem[] }> = ({ items }) => {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const getVal = (k: string) => {
    const it = byKey.get(k);
    if (!it) return 0;
    if (typeof it.scale5 === 'number') return it.scale5;
    if (typeof it.pct === 'number') return Math.round((it.pct / 100) * 5);
    return 0;
  };

  // Official clockwise 4-axis diamond order in MyASN screenshot:
  // Top: Digital Culture, Right: Digital Ethic, Bottom: Digital Safety, Left: Digital Skill
  const axes = [
    { key: 'digital_culture', label: 'Digital Culture', val: getVal('digital_culture') },
    { key: 'digital_ethics', label: 'Digital Ethic', val: getVal('digital_ethics') },
    { key: 'digital_safety', label: 'Digital Safety', val: getVal('digital_safety') },
    { key: 'digital_skills', label: 'Digital Skill', val: getVal('digital_skills') },
  ];

  const cx = 170;
  const cy = 114;
  const maxR = 70;

  const pt = (idx: number, ratio: number) => {
    const angle = (-90 + idx * 90) * (Math.PI / 180);
    return { x: cx + Math.cos(angle) * maxR * ratio, y: cy + Math.sin(angle) * maxR * ratio };
  };

  const hasNonZero = axes.some((a) => a.val > 0);
  const polygonPts = axes
    .map((ax, i) => {
      const p = pt(i, Math.min(5, Math.max(0.2, ax.val)) / 5);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 340 250" className="w-full max-w-[340px] mx-auto" role="img" aria-label="Grafik radar Kompetensi Digital skala 1 sampai 5">
      {[1, 2, 3, 4, 5].map((ring) => {
        const r = ring / 5;
        const pts = axes.map((_, i) => `${pt(i, r).x.toFixed(1)},${pt(i, r).y.toFixed(1)}`).join(' ');
        return <polygon key={ring} points={pts} fill="none" stroke="var(--border-subtle)" strokeWidth="1" />;
      })}
      {axes.map((_, i) => {
        const outer = pt(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border-subtle)" strokeWidth="1" />;
      })}
      {[1, 2, 3, 4, 5].map((tick) => {
        const tp = pt(0, tick / 5);
        return (
          <text
            key={tick}
            x={tp.x}
            y={tp.y + 3}
            textAnchor="middle"
            fill="var(--text-muted)"
            className="text-[9px] font-semibold font-mono-num"
          >
            {tick}
          </text>
        );
      })}

      {hasNonZero && (
        <g className="radar-bloom">
          <polygon points={polygonPts} fill="var(--myasn-pink-fill)" stroke="var(--myasn-pink)" strokeWidth="2" />
          {axes.map((ax, i) => {
            const p = pt(i, Math.min(5, Math.max(0.2, ax.val)) / 5);
            return (
              <circle key={ax.key} cx={p.x} cy={p.y} r="3.8" fill="var(--myasn-pink)" stroke="var(--surface-card)" strokeWidth="1.2">
                <title>
                  {ax.label}: {ax.val}/5
                </title>
              </circle>
            );
          })}
        </g>
      )}

      <text x={cx} y={cy - maxR - 14} textAnchor="middle" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Culture
      </text>
      <text x={cx + maxR + 10} y={cy + 3} textAnchor="start" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Ethic
      </text>
      <text x={cx} y={cy + maxR + 18} textAnchor="middle" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Safety
      </text>
      <text x={cx - maxR - 10} y={cy + 3} textAnchor="end" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Skill
      </text>

      <g transform="translate(170, 226)">
        <circle cx="-54" cy="-3.5" r="5" fill="var(--myasn-pink)" />
        <text x="-44" y="0" fill="var(--text-secondary)" className="text-[11px] font-medium">
          Kompetensi Digital
        </text>
      </g>
    </svg>
  );
};

export const TalentDnaClusterBars: React.FC<{ talentDna: TalentDnaProfile }> = ({ talentDna }) => {
  const clusters = [
    { key: 'drive', label: 'Drive (Dorongan)', val: talentDna.clusters.drive, color: 'var(--chart-bar-1)' },
    { key: 'network', label: 'Network (Relasi)', val: talentDna.clusters.network, color: 'var(--chart-bar-2)' },
    { key: 'action', label: 'Action (Eksekusi)', val: talentDna.clusters.action, color: 'var(--chart-target)' },
  ];
  return (
    <div className="space-y-3">
      {clusters.map((c) => (
        <div key={c.key}>
          <div className="flex justify-between text-xs font-semibold text-[var(--text-primary)] mb-1.5">
            <span>{c.label}</span>
            <span className="font-mono-num">{c.val}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div className="h-full rounded-full bar-grow-x" style={{ width: `${Math.min(100, c.val)}%`, backgroundColor: c.color }} />
          </div>
        </div>
      ))}
    </div>
  );
};
