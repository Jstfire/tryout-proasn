import React, { useState } from 'react';
import type {
  LiterasiDigitalItem,
  MansoskulDetailItem,
  PotensiAspectItem,
  RiasecProfile,
  TalentDnaProfile,
} from '../lib/types';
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
  1: 'Tidak Sesuai',
  2: 'Kurang Sesuai',
  3: 'Kurang Sesuai',
  4: 'Kurang Sesuai',
  5: 'Cukup Potensial',
  6: 'Cukup Potensial',
  7: 'Potensial',
  8: 'Potensial',
  9: 'Unggul',
};

const BOX_DETAILS: Record<number, { title: string; rec: string }> = {
  1: {
    title: 'Kotak 1 - Tidak Sesuai',
    rec: 'Evaluasi penempatan tugas, pembinaan intensif disiplin kerja, dan penguatan dasar.',
  },
  2: {
    title: 'Kotak 2 - Kurang Sesuai',
    rec: 'Konseling kinerja untuk mengatasi hambatan kerja sekaligus pelatihan kompetensi terarah.',
  },
  3: {
    title: 'Kotak 3 - Kurang Sesuai',
    rec: 'Pertahankan kontribusi kinerja rutin dengan bimbingan teknis dan penguatan SOP.',
  },
  4: {
    title: 'Kotak 4 - Kurang Sesuai',
    rec: 'Coaching intensif agar potensial ProASN yang tinggi terkonversi menjadi capaian kinerja SKP.',
  },
  5: {
    title: 'Kotak 5 - Cukup Potensial',
    rec: 'Berikan apresiasi kinerja tinggi dan pertimbangkan pengayaan tugas operasional spesifik.',
  },
  6: {
    title: 'Kotak 6 - Cukup Potensial',
    rec: 'Pilar operasional: penempatan selaras standar saat ini disertai program pengembangan terstruktur.',
  },
  7: {
    title: 'Kotak 7 - Potensial',
    rec: 'Libatkan sebagai mentor rekan sejawat serta siapkan rencana pengayaan peran (job enrichment).',
  },
  8: {
    title: 'Kotak 8 - Potensial',
    rec: 'Kandidat pengembangan kepemimpinan strategis dan penugasan proyek lintas instansi.',
  },
  9: {
    title: 'Kotak 9 - Unggul (Talent Pool Utama)',
    rec: 'Kandidat utama Kelompok Rencana Suksesi: prioritas promosi, penghargaan, dan peran strategis.',
  },
};

export interface NineBoxTalentMatrixProps {
  activeBox: number | null;
  scorePotensi?: number | null;
  scoreMansoskul?: number | null;
  scoreOverall?: number | null;
}

export const NineBoxTalentMatrix: React.FC<NineBoxTalentMatrixProps> = ({
  activeBox,
  scorePotensi = null,
  scoreMansoskul = null,
  scoreOverall = null,
}) => {
  const [perfTier, setPerfTier] = useState<0 | 1 | 2>(1);

  const rows = [
    [5, 7, 9],
    [3, 6, 8],
    [1, 2, 4],
  ];
  const matrix: number[][] = [
    [1, 2, 4],
    [3, 6, 8],
    [5, 7, 9],
  ];

  // Sumbu X Potensial resmi BKN: Kompetensi (Mansoskul) 40% + Potensi 25% (= 65% porsi ProASN)
  let xWeighted = 0;
  let xWeightAvail = 0;
  if (scoreMansoskul !== null && scoreMansoskul !== undefined) {
    xWeighted += scoreMansoskul * 40;
    xWeightAvail += 40;
  }
  if (scorePotensi !== null && scorePotensi !== undefined) {
    xWeighted += scorePotensi * 25;
    xWeightAvail += 25;
  }
  const proasnPotensialPct =
    xWeightAvail > 0
      ? Math.round((xWeighted / xWeightAvail) * 10) / 10
      : scoreOverall !== null && scoreOverall !== undefined
      ? scoreOverall
      : null;

  const boxToPotTier = (b: number | null): 0 | 1 | 2 => {
    if (b === 1 || b === 3 || b === 5) return 0;
    if (b === 4 || b === 8 || b === 9) return 2;
    return 1;
  };

  const potTier: 0 | 1 | 2 =
    proasnPotensialPct !== null
      ? proasnPotensialPct >= 75
        ? 2
        : proasnPotensialPct >= 55
        ? 1
        : 0
      : boxToPotTier(activeBox);

  const projectedBox =
    activeBox !== null || proasnPotensialPct !== null ? matrix[perfTier][potTier] : null;
  const activeDetail = projectedBox ? BOX_DETAILS[projectedBox] : null;

  const compContrib =
    scoreMansoskul !== null && scoreMansoskul !== undefined
      ? Math.round((scoreMansoskul / 100) * 40 * 10) / 10
      : null;
  const potContrib =
    scorePotensi !== null && scorePotensi !== undefined
      ? Math.round((scorePotensi / 100) * 25 * 10) / 10
      : null;
  const proasnShareTotal =
    compContrib !== null || potContrib !== null
      ? Math.round(((compContrib ?? 0) + (potContrib ?? 0)) * 10) / 10
      : null;

  const perfOptions: Array<{
    tier: 0 | 1 | 2;
    label: string;
    shortLabel: string;
    axisLabel: string;
    rowPos: string;
  }> = [
    { tier: 0, label: 'Di Bawah Ekspektasi', shortLabel: 'Di Bawah', axisLabel: 'Rendah', rowPos: 'Bawah' },
    { tier: 1, label: 'Sesuai Ekspektasi', shortLabel: 'Sesuai', axisLabel: 'Sedang', rowPos: 'Tengah' },
    { tier: 2, label: 'Di Atas Ekspektasi', shortLabel: 'Di Atas', axisLabel: 'Tinggi', rowPos: 'Atas' },
  ];

  const rowTiers: Array<{ tier: 2 | 1 | 0; title: string; sub: string; boxes: number[] }> = [
    { tier: 2, title: 'Tinggi', sub: 'Di Atas', boxes: rows[0] },
    { tier: 1, title: 'Sedang', sub: 'Sesuai', boxes: rows[1] },
    { tier: 0, title: 'Rendah', sub: 'Di Bawah', boxes: rows[2] },
  ];

  const colLabels: Array<{ tier: 0 | 1 | 2; label: string; posLabel: string }> = [
    { tier: 0, label: 'Rendah', posLabel: 'Kiri' },
    { tier: 1, label: 'Sedang', posLabel: 'Tengah' },
    { tier: 2, label: 'Tinggi', posLabel: 'Kanan' },
  ];

  const perfMeta = perfOptions.find((p) => p.tier === perfTier) || perfOptions[1];
  const potMeta = colLabels.find((c) => c.tier === potTier) || colLabels[1];

  const detailToneCls =
    projectedBox && [7, 8, 9].includes(projectedBox)
      ? 'border-[var(--status-success-border)] bg-[var(--status-success-soft)]'
      : projectedBox && [5, 6].includes(projectedBox)
      ? 'border-[var(--status-info-border)] bg-[var(--status-info-soft)]'
      : projectedBox === 1
      ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-soft)]'
      : 'border-[var(--status-warning-border)] bg-[var(--status-warning-soft)]';

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-medium text-[var(--text-muted)]">
        <span>Sumbu Y: Kinerja (Utama 60% + Penguat 40%)</span>
        <span>Sumbu X: Potensial Profil Talenta</span>
      </div>

      {/* Simulasi Sumbu Y Penilaian ASN (karena Kinerja/SKP berada di luar tes ProASN) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[var(--text-secondary)]">
            Simulasi Sumbu Y: Pilih Predikat Kinerja SKP Anda
          </span>
          <span className="text-[var(--text-muted)]">Menggeser Baris Atas / Tengah / Bawah</span>
        </div>
        <div role="radiogroup" aria-label="Simulasi predikat kinerja Sumbu Y" className="segmented-track w-full grid grid-cols-3">
          {perfOptions.map((opt) => (
            <button
              key={opt.tier}
              type="button"
              role="radio"
              aria-checked={perfTier === opt.tier}
              aria-selected={perfTier === opt.tier}
              onClick={() => setPerfTier(opt.tier)}
              className="segmented-tab text-[11px] sm:text-xs px-1.5 sm:px-2 text-center"
            >
              <span className="sm:hidden">{opt.shortLabel}</span>
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Labeled 2-Axis 9-Box Matrix (Y Kinerja on left, X Potensial below) */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
          <div className="w-[60px] sm:w-[84px] text-center shrink-0">Kinerja (Y)</div>
          <div className="flex-1 h-px bg-[var(--border-subtle)]" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          {rowTiers.map((row) => {
            const isActiveRow = perfTier === row.tier;
            return (
              <div key={row.tier} className="flex items-stretch gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setPerfTier(row.tier)}
                  aria-pressed={isActiveRow}
                  title={`Pilih kinerja ${row.title} (${row.sub} Ekspektasi)`}
                  className={`w-[60px] sm:w-[84px] shrink-0 rounded-[var(--radius-sm)] border px-1 py-1.5 flex flex-col items-center justify-center text-center transition-colors duration-150 ${
                    isActiveRow
                      ? 'bg-[var(--myasn-blue-soft)] border-[var(--myasn-blue)] text-[var(--myasn-blue-text)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight">{row.title}</span>
                  <span className="text-[9.5px] sm:text-[10px] opacity-85 leading-tight mt-0.5">{row.sub}</span>
                </button>

                <div className="flex-1 min-w-0 grid grid-cols-3 gap-1.5">
                  {row.boxes.map((boxNum) => {
                    const isActive = projectedBox === boxNum;
                    const isTopTier = boxNum === 9 || boxNum === 8 || boxNum === 7;

                    return (
                      <div
                        key={boxNum}
                        className={`min-w-0 rounded-[var(--radius-sm)] border px-1.5 py-2 sm:p-2.5 text-center transition-colors duration-150 ${
                          isActive
                            ? 'bg-[var(--surface-ink)] border-[var(--surface-ink)] text-[var(--text-on-ink)] nine-box-pulse'
                            : isTopTier
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                            : 'bg-[var(--surface-page)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <div className="text-[11px] sm:text-xs font-extrabold font-mono-num">Kotak {boxNum}</div>
                        <div
                          className={`text-[10px] sm:text-[11px] font-medium mt-0.5 leading-tight ${
                            isActive ? 'text-[var(--accent-primary)]' : ''
                          }`}
                        >
                          {BOX_LABELS[boxNum]}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom X-axis Potensial Labels aligned directly under the 3 columns */}
        <div className="flex items-start gap-1.5 sm:gap-2 pt-0.5">
          <div className="w-[60px] sm:w-[84px] shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-0 grid grid-cols-3 gap-1.5 text-center">
            {colLabels.map((col) => {
              const isColActive = projectedBox !== null && potTier === col.tier;
              return (
                <div
                  key={col.tier}
                  className={`rounded-[var(--radius-xs)] px-1 py-1 text-[10px] sm:text-[11px] font-semibold ${
                    isColActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {col.label}
                  {isColActive ? ' (Anda)' : ''}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
          <div className="w-[60px] sm:w-[84px] shrink-0" aria-hidden="true" />
          <div className="flex-1 text-center">Sumbu X: Potensial ProASN (Kiri ke Kanan)</div>
        </div>
      </div>

      {activeDetail && (
        <div className={`rounded-[var(--radius-sm)] border px-3 py-2.5 space-y-1 ${detailToneCls}`}>
          <div className="text-xs font-bold text-[var(--text-primary)]">{activeDetail.title}</div>
          <p className="text-[11px] font-medium text-[var(--text-primary)]">
            Posisi saat ini: Kinerja {perfMeta.axisLabel} (Baris {perfMeta.rowPos}) + Potensial {potMeta.label} (Kolom {potMeta.posLabel}).
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{activeDetail.rec}</p>
        </div>
      )}

      {/* Penjelasan Sederhana Cara Baca 9-Box */}
      <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-3.5 h-3.5 text-[var(--myasn-blue-text)] shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4" />
            <path d="M12 8h.01" />
          </svg>
          <span>Cara Mudah Membaca 9 Kotak (PermenPANRB No. 20/2025)</span>
        </div>
        <ul className="space-y-1 pl-4 list-disc">
          <li>
            <span className="font-semibold text-[var(--text-primary)]">Kiri ke Kanan (Sumbu X - Potensial):</span>{' '}
            Menunjukkan hasil tes ProASN Anda (Rendah di kiri, Sedang di tengah, Tinggi di kanan). Semakin ke kanan, nilai potensial Anda semakin tinggi.
          </li>
          <li>
            <span className="font-semibold text-[var(--text-primary)]">Bawah ke Atas (Sumbu Y - Kinerja SKP):</span>{' '}
            Nilai kinerja kantor di luar tes ProASN. Klik tombol simulasi atau label di sisi kiri untuk menggeser baris bawah/tengah/atas.
          </li>
          <li>
            <span className="font-semibold text-[var(--text-primary)]">Arti Warna Kotak:</span>{' '}
            Kotak <span className="font-semibold text-[var(--text-primary)]">tersorot (kontras penuh)</span> adalah posisi Anda saat ini;{' '}
            <span className="font-semibold text-[var(--accent-text)]">Hijau (Kotak 7, 8, 9)</span> adalah zona Talent Pool (prioritas promosi/rencana suksesi); Kotak 5-6 Cukup Potensial; Kotak 1-4 perlu pembinaan/coaching.
          </li>
        </ul>
      </div>

      {/* Breakdown Resmi Komponen Sumbu X Profil Talenta BKN */}
      <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-[var(--text-primary)]">
            Komposisi Sumbu X (Profil Talenta BKN)
          </span>
          <span className="font-mono-num font-bold text-[var(--accent-text)]">
            Porsi ProASN: {proasnShareTotal !== null ? `${proasnShareTotal} / 65` : '- / 65'} (65%)
          </span>
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-2 space-y-0.5">
            <div className="flex items-start justify-between gap-1.5">
              <span className="font-semibold text-[var(--text-primary)] leading-tight">Kompetensi (40%)</span>
              <span className="font-mono-num font-bold text-[var(--accent-text)] shrink-0">
                {compContrib !== null ? `${compContrib}/40` : '-/40'}
              </span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Input ProASN: Mansoskul</div>
          </div>

          <div className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-2 space-y-0.5">
            <div className="flex items-start justify-between gap-1.5">
              <span className="font-semibold text-[var(--text-primary)] leading-tight">Potensi (25%)</span>
              <span className="font-mono-num font-bold text-[var(--accent-text)] shrink-0">
                {potContrib !== null ? `${potContrib}/25` : '-/25'}
              </span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Input ProASN: Potensi ASN</div>
          </div>

          <div className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-page)] px-2.5 py-2 space-y-0.5">
            <div className="flex items-start justify-between gap-1.5">
              <span className="font-semibold text-[var(--text-secondary)] leading-tight">Kualifikasi (20%)</span>
              <span className="font-mono-num text-[var(--text-muted)] shrink-0">MyASN</span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Data Profil Talenta (non-tes)</div>
          </div>

          <div className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-page)] px-2.5 py-2 space-y-0.5">
            <div className="flex items-start justify-between gap-1.5">
              <span className="font-semibold text-[var(--text-secondary)] leading-tight">Integritas &amp; Moral (15%)</span>
              <span className="font-mono-num text-[var(--text-muted)] shrink-0">MyASN</span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Data Profil Talenta (non-tes)</div>
          </div>
        </div>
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

function resolveTargetScale(item: MansoskulDetailItem | undefined, targetLevel: number): number | null {
  if (!item) return null;
  if (typeof item.scaleTarget === 'number') return item.scaleTarget;
  if (typeof item.pct === 'number') {
    const maxScale = Math.min(5, targetLevel * 1.05);
    return Math.min(5, Math.round(((item.pct / 100) * maxScale) * 20) / 20);
  }
  if (typeof item.scale4 === 'number') {
    const maxScale = Math.min(5, targetLevel * 1.05);
    return Math.min(5, Math.round(((item.scale4 / 4) * maxScale) * 20) / 20);
  }
  return null;
}

export const MansoskulRadarChart: React.FC<{
  items: MansoskulDetailItem[];
  targetLevel?: number;
  useTargetScale?: boolean;
}> = ({ items, targetLevel = 2, useTargetScale = true }) => {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const n = MANSOSKUL_RADAR_ORDER.length;
  const cx = 220;
  const cy = 162;
  const maxR = 86;
  const maxRing = useTargetScale ? Math.min(5, Math.max(3, targetLevel + 1)) : 4;

  const pt = (idx: number, ratio: number) => {
    const angle = (-90 + (idx * 360) / n) * (Math.PI / 180);
    return { x: cx + Math.cos(angle) * maxR * ratio, y: cy + Math.sin(angle) * maxR * ratio };
  };

  const pointsWithVal = MANSOSKUL_RADAR_ORDER.map((cfg, i) => {
    const item = byKey.get(cfg.key);
    const val = useTargetScale ? resolveTargetScale(item, targetLevel) : resolveScale4(item);
    const ratio = val !== null ? Math.min(1, Math.max(0.08, val / maxRing)) : 0.08;
    return { cfg, val, item, point: pt(i, ratio), idx: i };
  });

  const hasAnyValue = pointsWithVal.some((p) => p.val !== null);
  const polygonPts = pointsWithVal.map((p) => `${p.point.x.toFixed(1)},${p.point.y.toFixed(1)}`).join(' ');
  const ticks = Array.from({ length: maxRing }, (_, idx) => idx + 1);

  return (
    <div className="flex flex-col items-center w-full">
      <svg
        viewBox="0 0 440 320"
        className="w-full max-w-[440px] mx-auto"
        role="img"
        aria-label={`Grafik radar 9 kompetensi manajerial dan sosiokultural skala 1 sampai ${maxRing}`}
      >
        {ticks.map((ring) => {
          const r = ring / maxRing;
          const pts = MANSOSKUL_RADAR_ORDER.map((_, i) => `${pt(i, r).x.toFixed(1)},${pt(i, r).y.toFixed(1)}`).join(' ');
          return <polygon key={ring} points={pts} fill="none" stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {MANSOSKUL_RADAR_ORDER.map((_, i) => {
          const outer = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {ticks.map((tick) => {
          const tp = pt(0, tick / maxRing);
          return (
            <text
              key={tick}
              x={tp.x}
              y={tp.y + 3}
              textAnchor="middle"
              fill="var(--text-muted)"
              className="text-[9.5px] font-semibold font-mono-num"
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
                r="4"
                fill="var(--myasn-pink)"
                stroke="var(--surface-card)"
                strokeWidth="1.2"
              >
                <title>
                  {p.cfg.fullLabel}: {p.val !== null ? `${p.val} / ${useTargetScale ? targetLevel : 4}` : '-'}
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
          const yOffset = i === 0 ? -6 : cfg.lines.length > 1 ? -4 : 3;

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
      </svg>
    </div>
  );
};

const POTENSI_RADAR_AXIS_LINES: Record<string, string[]> = {
  kemampuan_intelektual: ['Kemampuan', 'Intelektual'],
  kecerdasan_emosional: ['Kecerdasan', 'Emosional'],
  kesadaran_diri: ['Kesadaran Diri'],
  kemampuan_interpersonal: ['Kemampuan', 'Interpersonal'],
  motivasi_komitmen: ['Motivasi dan', 'Komitmen'],
  belajar_cepat: ['Kemampuan Belajar', 'Cepat dan', 'Mengembangkan Diri'],
  menyelesaikan_permasalahan: ['Kemampuan', 'Menyelesaikan', 'Permasalahan'],
  berpikir_kritis_strategis: ['Kemampuan Berpikir', 'Kritis dan', 'Strategis'],
};

const POTENSI_AXIS_ORDER = [
  'kemampuan_intelektual',
  'kecerdasan_emosional',
  'kesadaran_diri',
  'kemampuan_interpersonal',
  'motivasi_komitmen',
  'belajar_cepat',
  'menyelesaikan_permasalahan',
  'berpikir_kritis_strategis',
];

export const PotensiRadarChart: React.FC<{ aspects: PotensiAspectItem[] }> = ({ aspects }) => {
  const byKey = new Map(aspects.map((a) => [a.key, a]));
  const n = POTENSI_AXIS_ORDER.length;
  const cx = 230;
  const cy = 175;
  const maxR = 86;

  const pt = (idx: number, ratio: number) => {
    const angle = (-90 + (idx * 360) / n) * (Math.PI / 180);
    return { x: cx + Math.cos(angle) * maxR * ratio, y: cy + Math.sin(angle) * maxR * ratio };
  };

  const pointsWithVal = POTENSI_AXIS_ORDER.map((key, i) => {
    const asp = byKey.get(key);
    const val = asp?.score5 ?? null;
    const ratio = val !== null ? Math.min(1, Math.max(0.1, val / 5)) : 0.1;
    return { key, label: asp?.label || key, val, point: pt(i, ratio), idx: i };
  });

  const hasAnyValue = pointsWithVal.some((p) => p.val !== null);
  const polygonPts = pointsWithVal.map((p) => `${p.point.x.toFixed(1)},${p.point.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col items-center w-full">
      <svg
        viewBox="0 0 460 350"
        className="w-full max-w-[460px] mx-auto"
        role="img"
        aria-label="Grafik radar 8 aspek potensi skala 1 sampai 5"
      >
        {[1, 2, 3, 4, 5].map((ring) => {
          const r = ring / 5;
          const pts = POTENSI_AXIS_ORDER.map((_, i) => `${pt(i, r).x.toFixed(1)},${pt(i, r).y.toFixed(1)}`).join(' ');
          return <polygon key={ring} points={pts} fill="none" stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {POTENSI_AXIS_ORDER.map((_, i) => {
          const outer = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border-subtle)" strokeWidth="1" />;
        })}

        {[1, 2, 3, 4].map((tick) => {
          const tp = pt(0, tick / 5);
          return (
            <text
              key={tick}
              x={tp.x}
              y={tp.y + 3}
              textAnchor="middle"
              fill="var(--text-muted)"
              className="text-[9.5px] font-semibold font-mono-num"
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
                key={p.key}
                cx={p.point.x}
                cy={p.point.y}
                r="4"
                fill="var(--myasn-pink)"
                stroke="var(--surface-card)"
                strokeWidth="1.2"
              >
                <title>
                  {p.label}: {p.val !== null ? `${p.val} / 5` : '-'}
                </title>
              </circle>
            ))}
          </g>
        )}

        {POTENSI_AXIS_ORDER.map((key, i) => {
          const lines = POTENSI_RADAR_AXIS_LINES[key] || [key];
          const lp = pt(i, 1.18);
          const angleDeg = -90 + (i * 360) / n;
          const rad = angleDeg * (Math.PI / 180);
          const cos = Math.cos(rad);
          const anchor: 'middle' | 'start' | 'end' = Math.abs(cos) < 0.15 ? 'middle' : cos > 0 ? 'start' : 'end';
          const yOffset = i === 0 ? -16 : i === 4 ? 8 : lines.length === 3 ? -8 : lines.length === 2 ? -2 : 3;

          return (
            <text
              key={key}
              x={lp.x}
              y={lp.y + yOffset}
              textAnchor={anchor}
              fill="var(--text-secondary)"
              className="text-[10px] font-medium"
            >
              {lines.map((line, lineIdx) => (
                <tspan key={lineIdx} x={lp.x} dy={lineIdx === 0 ? 0 : 12}>
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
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

  // Official clockwise 4-axis diamond order matching MyASN Dec 2026 screenshot:
  // Top: Digital Skill, Right: Digital Culture, Bottom: Digital Ethic, Left: Digital Safety
  const axes = [
    { key: 'digital_skills', label: 'Digital Skill', val: getVal('digital_skills') },
    { key: 'digital_culture', label: 'Digital Culture', val: getVal('digital_culture') },
    { key: 'digital_ethics', label: 'Digital Ethic', val: getVal('digital_ethics') },
    { key: 'digital_safety', label: 'Digital Safety', val: getVal('digital_safety') },
  ];

  const cx = 180;
  const cy = 118;
  const maxR = 72;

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
  const standardPts = axes
    .map((_, i) => {
      const p = pt(i, 3 / 5);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 360 256" className="w-full max-w-[360px] mx-auto" role="img" aria-label="Grafik radar Kompetensi Digital Capaian vs Standar skala 1 sampai 5">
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
            className="text-[9.5px] font-semibold font-mono-num"
          >
            {tick}
          </text>
        );
      })}

      {/* Standar Reference Polygon (Level 3) */}
      <polygon points={standardPts} fill="none" stroke="var(--myasn-blue)" strokeWidth="1.6" />

      {hasNonZero && (
        <g className="radar-bloom">
          <polygon points={polygonPts} fill="var(--myasn-pink-fill)" stroke="var(--myasn-pink)" strokeWidth="2" />
          {axes.map((ax, i) => {
            const p = pt(i, Math.min(5, Math.max(0.2, ax.val)) / 5);
            return (
              <circle key={ax.key} cx={p.x} cy={p.y} r="4" fill="var(--myasn-pink)" stroke="var(--surface-card)" strokeWidth="1.2">
                <title>
                  {ax.label}: {ax.val}/5 (Standar: 3/5)
                </title>
              </circle>
            );
          })}
        </g>
      )}

      <text x={cx} y={cy - maxR - 14} textAnchor="middle" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Skill
      </text>
      <text x={cx + maxR + 10} y={cy + 3} textAnchor="start" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Culture
      </text>
      <text x={cx} y={cy + maxR + 18} textAnchor="middle" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Ethic
      </text>
      <text x={cx - maxR - 10} y={cy + 3} textAnchor="end" fill="var(--text-secondary)" className="text-[10.5px] font-medium">
        Digital Safety
      </text>

      <g transform="translate(180, 236)">
        <polygon points="-66,-9 -60,-3 -66,3 -72,-3" fill="var(--myasn-pink)" />
        <text x="-54" y="0" fill="var(--text-secondary)" className="text-[11px] font-medium">
          Capaian
        </text>
        <polygon points="16,-9 22,-3 16,3 10,-3" fill="var(--myasn-blue)" />
        <text x="28" y="0" fill="var(--text-secondary)" className="text-[11px] font-medium">
          Standar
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
