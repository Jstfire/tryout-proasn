import React, { useMemo, useState } from 'react';
import type { LiterasiDigitalItem, MansoskulDetailItem, MyAsnDetailReport } from '../lib/types';
import {
  KompetensiDigitalRadarChart,
  MansoskulRadarChart,
  TeknologiInfrastrukturRadarChart,
} from './MyAsnCharts';

interface Props {
  detail: MyAsnDetailReport;
  activityTitle: string;
  yearLabel?: string;
  jpmPercent?: number | null;
}

const CANONICAL_MANSOSKUL: Array<{
  key: string;
  label: string;
  tileLabel: string;
  palette: 'blue' | 'green' | 'amber' | 'rose' | 'cyan' | 'indigo' | 'magenta';
  fullSpan?: boolean;
}> = [
  { key: 'integritas', label: 'Integritas', tileLabel: 'INTEGRITAS', palette: 'blue' },
  { key: 'kerjasama', label: 'Kerjasama', tileLabel: 'KERJASAMA', palette: 'green' },
  { key: 'komunikasi', label: 'Komunikasi', tileLabel: 'KOMUNIKASI', palette: 'blue' },
  { key: 'mengelola_perubahan', label: 'Mengelola Perubahan', tileLabel: 'MENGELOLA PERUBAHAN', palette: 'amber' },
  { key: 'orientasi_hasil', label: 'Orientasi pada Hasil', tileLabel: 'ORIENTASI PADA HASIL', palette: 'rose' },
  { key: 'pelayanan_publik', label: 'Pelayanan Publik', tileLabel: 'PELAYANAN PUBLIK', palette: 'cyan' },
  { key: 'pengambilan_keputusan', label: 'Pengambilan Keputusan', tileLabel: 'PENGAMBILAN KEPUTUSAN', palette: 'indigo' },
  { key: 'pengembangan_diri', label: 'Pengembangan Diri & Orla', tileLabel: 'PENGEMBANGAN DIRI & ORLA', palette: 'magenta' },
  { key: 'perekat_bangsa', label: 'Perekat Bangsa', tileLabel: 'PEREKAT BANGSA', palette: 'green', fullSpan: true },
];

const TI_SUB_PILLARS = [
  'Tata Kelola & Tata Laksana TI',
  'Infrastruktur Teknologi Informasi',
  'Sistem Informasi & Multimedia',
];

const KOMPETENSI_DIGITAL_ORDER: Array<{ key: string; shortLabel: string }> = [
  { key: 'digital_culture', shortLabel: 'Digital Culture' },
  { key: 'digital_ethics', shortLabel: 'Digital Ethic' },
  { key: 'digital_safety', shortLabel: 'Digital Safety' },
  { key: 'digital_skills', shortLabel: 'Digital Skill' },
];

function formatScale4(val: number | null): string {
  if (val === null) return '-';
  return Number(val.toFixed(2)).toString();
}

function formatFourDecimals(val: number | null): string {
  if (val === null) return '-';
  return val.toFixed(4);
}

export const MyAsnDetailKompetensi: React.FC<Props> = ({
  detail,
  activityTitle,
  yearLabel = '2026',
  jpmPercent = null,
}) => {
  const hasMansoskul = detail.mansoskul.some((m) => m.count > 0);
  const hasLiterasi = detail.literasiDigital.some((l) => l.count > 0);

  const [activeTab, setActiveTab] = useState<'mansoskul' | 'literasi' | 'emerging'>(
    !hasMansoskul && hasLiterasi ? 'literasi' : 'mansoskul'
  );
  const [showSimta, setShowSimta] = useState(false);

  const normalizedMansoskul = useMemo(() => {
    const byKey = new Map(detail.mansoskul.map((m) => [m.key, m]));
    return CANONICAL_MANSOSKUL.map((cfg) => {
      const existing = byKey.get(cfg.key);
      const scale4 =
        existing && typeof existing.scale4 === 'number'
          ? existing.scale4
          : existing && typeof existing.pct === 'number'
          ? Math.round(((existing.pct / 100) * 4) * 4) / 4
          : null;
      const item: MansoskulDetailItem = existing
        ? { ...existing, label: cfg.label, scale4 }
        : {
            key: cfg.key,
            label: cfg.label,
            group: cfg.key === 'perekat_bangsa' ? 'Sosial Kultural' : 'Manajerial',
            pct: null,
            scale4: null,
            achievedLevel: null,
            targetLevel: detail.targetLevel,
            gap: null,
            count: 0,
          };
      return { cfg, item, scale4 };
    });
  }, [detail]);

  const summary = useMemo(() => {
    if (detail.mansoskulSummary) return detail.mansoskulSummary;
    const valid = normalizedMansoskul.filter((x) => x.scale4 !== null);
    const count = valid.length;
    const nilaiKuantitatif =
      count > 0 ? Math.round(valid.reduce((acc, x) => acc + (x.scale4 ?? 0), 0) * 100) / 100 : null;
    return {
      answeredCompetencies: count,
      nilaiKuantitatif,
      maxKuantitatif: 36,
      levelKompetensi:
        nilaiKuantitatif !== null && count > 0 ? Math.max(1, Math.min(4, Math.round(nilaiKuantitatif / count))) : null,
    };
  }, [detail.mansoskulSummary, normalizedMansoskul]);

  const normalizedLiterasi = useMemo(() => {
    const byKey = new Map(detail.literasiDigital.map((l) => [l.key, l]));
    return KOMPETENSI_DIGITAL_ORDER.map((cfg) => {
      const existing = byKey.get(cfg.key);
      const scale5 =
        existing && typeof existing.scale5 === 'number'
          ? existing.scale5
          : existing && typeof existing.pct === 'number'
          ? Math.round((existing.pct / 100) * 5)
          : 0;
      const item: LiterasiDigitalItem = existing
        ? { ...existing, scale5 }
        : { key: cfg.key, label: cfg.shortLabel, pct: null, scale5: 0, level: null, count: 0 };
      return { ...cfg, item, scale5 };
    });
  }, [detail.literasiDigital]);

  const mansoskulRadarItems = useMemo(() => normalizedMansoskul.map((n) => n.item), [normalizedMansoskul]);
  const literasiRadarItems = useMemo(() => normalizedLiterasi.map((n) => n.item), [normalizedLiterasi]);

  const simtaMap = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const row of normalizedMansoskul) {
      m.set(row.cfg.key, row.scale4);
    }
    return m;
  }, [normalizedMansoskul]);

  const emergingIndicators = useMemo(() => {
    const kognitif =
      detail.potensiPsychogram.find((p) => p.key === 'numerik' && p.pct !== null) ||
      detail.potensiPsychogram.find((p) => p.key === 'figural_matriks' && p.pct !== null) ||
      detail.potensiPsychogram.find((p) => p.key === 'figural_pola' && p.pct !== null) ||
      detail.potensiPsychogram.find((p) => p.key === 'verbal' && p.pct !== null) ||
      detail.potensiPsychogram.find((p) => p.key === 'penalaran' && p.pct !== null) ||
      detail.potensiPsychogram.find((p) => p.pct !== null);
    const kogLabel =
      kognitif?.key === 'figural_matriks'
        ? 'Potensi Matriks Figural 3x3'
        : kognitif?.key === 'figural_pola'
        ? 'Potensi Penalaran Visual'
        : kognitif?.key === 'verbal'
        ? 'Potensi Verbal & Logika'
        : kognitif?.key === 'penalaran'
        ? 'Potensi Penalaran'
        : 'Potensi Numerik & Pola Angka';
    const perubahan = normalizedMansoskul.find((m) => m.cfg.key === 'mengelola_perubahan');
    const skill = normalizedLiterasi.find((l) => l.key === 'digital_skills');
    return [
      {
        label: 'Analisis Data & Penalaran Kritis',
        source: kogLabel,
        value: kognitif && kognitif.pct !== null ? `${kognitif.pct}%` : '-',
        ratio: kognitif && kognitif.pct !== null ? kognitif.pct : 0,
      },
      {
        label: 'Adaptasi Perubahan & Inovasi Kerja',
        source: 'Mansoskul Mengelola Perubahan',
        value: perubahan && perubahan.scale4 !== null ? `${formatScale4(perubahan.scale4)} /4` : '-',
        ratio: perubahan && perubahan.scale4 !== null ? (perubahan.scale4 / 4) * 100 : 0,
      },
      {
        label: 'Kecakapan Teknologi Digital',
        source: 'Literasi Digital Skill',
        value: skill && skill.item.count > 0 ? `${skill.scale5}/5` : '-',
        ratio: skill && skill.item.count > 0 ? (skill.scale5 / 5) * 100 : 0,
      },
    ];
  }, [detail.potensiPsychogram, normalizedMansoskul, normalizedLiterasi]);

  return (
    <section
      aria-label="Detail Kompetensi MyASN"
      className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-sm)] overflow-hidden"
    >
      {/* Official MyASN Cerulean Blue Header Bar */}
      <div className="bg-[var(--myasn-blue)] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm sm:text-base font-bold truncate">
            Detail Kompetensi - {activityTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowSimta((prev) => !prev)}
          aria-expanded={showSimta}
          className="shrink-0 px-3 py-1.5 rounded-[var(--radius-xs)] bg-black/15 hover:bg-black/25 text-white text-xs font-semibold border border-white/25 transition-colors duration-150"
        >
          {showSimta ? 'Tutup Riwayat SIMTA' : 'Riwayat SIMTA'}
        </button>
      </div>

      {/* 3 Equal-Width Official Tabs */}
      <div
        role="tablist"
        aria-label="Kategori Detail Kompetensi MyASN"
        className="grid grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mansoskul'}
          onClick={() => setActiveTab('mansoskul')}
          style={{
            borderBottomColor: activeTab === 'mansoskul' ? 'var(--myasn-pink)' : 'transparent',
            color: activeTab === 'mansoskul' ? 'var(--myasn-pink)' : 'var(--text-secondary)',
          }}
          className="py-3 px-2 text-center text-xs sm:text-sm font-semibold border-b-2 transition-colors duration-150 truncate"
        >
          Manajerial & Sosiokultural
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'literasi'}
          onClick={() => setActiveTab('literasi')}
          style={{
            borderBottomColor: activeTab === 'literasi' ? 'var(--myasn-blue)' : 'transparent',
            color: activeTab === 'literasi' ? 'var(--myasn-blue-text)' : 'var(--text-secondary)',
          }}
          className="py-3 px-2 text-center text-xs sm:text-sm font-semibold border-b-2 transition-colors duration-150 truncate"
        >
          Literasi Digital
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'emerging'}
          onClick={() => setActiveTab('emerging')}
          style={{
            borderBottomColor: activeTab === 'emerging' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'emerging' ? 'var(--accent-text)' : 'var(--text-secondary)',
          }}
          className="py-3 px-2 text-center text-xs sm:text-sm font-semibold border-b-2 transition-colors duration-150 truncate"
        >
          Emerging Skills
        </button>
      </div>

      {/* Collapsible SIMTA Table Overlay / Drawer (YouTube 4:10 parity) */}
      {showSimta && (
        <div className="p-4 sm:p-5 bg-[var(--surface-page)] border-b border-[var(--border-subtle)] space-y-3 enter-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
              Riwayat Manajerial, Sosial, Kultural (Tampilan SIMTA 4 Desimal)
            </h3>
            <span className="text-xs text-[var(--text-muted)]">Format rekap admin SIMTA</span>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2.5 px-3 font-bold">NO</th>
                  <th className="py-2.5 px-3 font-bold">INTEGRITAS</th>
                  <th className="py-2.5 px-3 font-bold">KERJASAMA</th>
                  <th className="py-2.5 px-3 font-bold">KOMUNIKASI</th>
                  <th className="py-2.5 px-3 font-bold">ORIENTASI PADA HASIL</th>
                  <th className="py-2.5 px-3 font-bold">PELAYANAN PUBLIK</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[var(--border-subtle)] font-mono-num text-[var(--text-primary)]">
                  <td className="py-2.5 px-3 font-bold">1</td>
                  <td className="py-2.5 px-3">{formatFourDecimals(simtaMap.get('integritas') ?? null)}</td>
                  <td className="py-2.5 px-3">{formatFourDecimals(simtaMap.get('kerjasama') ?? null)}</td>
                  <td className="py-2.5 px-3">{formatFourDecimals(simtaMap.get('komunikasi') ?? null)}</td>
                  <td className="py-2.5 px-3">{formatFourDecimals(simtaMap.get('orientasi_hasil') ?? null)}</td>
                  <td className="py-2.5 px-3">{formatFourDecimals(simtaMap.get('pelayanan_publik') ?? null)}</td>
                </tr>
              </tbody>
            </table>

            <div className="divide-y divide-[var(--border-subtle)] text-xs px-3 sm:px-4">
              {[
                { k: 'Pengembangan Diri Dan Orla', v: formatFourDecimals(simtaMap.get('pengembangan_diri') ?? null) },
                { k: 'Mengelola Perubahan', v: formatFourDecimals(simtaMap.get('mengelola_perubahan') ?? null) },
                { k: 'Pengambilan Keputusan', v: formatFourDecimals(simtaMap.get('pengambilan_keputusan') ?? null) },
                { k: 'Perekat Bangsa', v: formatFourDecimals(simtaMap.get('perekat_bangsa') ?? null) },
                {
                  k: 'Jumlah Kuantitatif',
                  v: summary.nilaiKuantitatif !== null ? summary.nilaiKuantitatif.toFixed(4) : '-',
                },
                { k: 'Jenis Kegiatan', v: activityTitle },
                { k: 'Tahun', v: yearLabel },
                { k: 'JPM', v: jpmPercent !== null ? `${jpmPercent.toFixed(2)}%` : '-' },
              ].map((row) => (
                <div key={row.k} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{row.k}</span>
                  <span className="font-mono-num text-[var(--text-secondary)]">{row.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab Body */}
      <div className="p-4 sm:p-5 bg-[var(--surface-page)] space-y-4">
        {activeTab === 'mansoskul' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 50%: Official 9-Axis Radar Card */}
              <div className="lg:col-span-6 surface-panel p-4 flex items-center justify-center">
                {hasMansoskul ? (
                  <MansoskulRadarChart items={mansoskulRadarItems} />
                ) : (
                  <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                    Belum ada butir Manajerial & Sosiokultural yang dijawab pada kategori ini.
                  </div>
                )}
              </div>

              {/* Right 50%: 9 Pastel Metric Cards + Blue Summary Footer */}
              <div className="lg:col-span-6 surface-panel p-4 flex flex-col justify-between gap-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  {normalizedMansoskul.map(({ cfg, scale4 }, tileIdx) => {
                    const bgVar = `var(--myasn-t-${cfg.palette}-bg)`;
                    const textVar = `var(--myasn-t-${cfg.palette}-text)`;
                    const borderVar = `var(--myasn-t-${cfg.palette}-border)`;
                    return (
                      <div
                        key={cfg.key}
                        style={{
                          backgroundColor: bgVar,
                          borderColor: borderVar,
                          '--stagger-i': tileIdx,
                        } as React.CSSProperties}
                        className={`rounded-[var(--radius-sm)] border px-3 py-3 text-center flex flex-col justify-center card-lift stagger-item ${
                          cfg.fullSpan ? 'col-span-2' : ''
                        }`}
                      >
                        <div
                          style={{ color: textVar }}
                          className="text-[10px] sm:text-[11px] font-bold tracking-wide leading-tight"
                        >
                          {cfg.tileLabel}
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-center gap-1">
                          <span
                            style={{ color: textVar }}
                            className="text-xl sm:text-2xl font-extrabold font-mono-num leading-none"
                          >
                            {formatScale4(scale4)}
                          </span>
                          <span className="text-[11px] font-medium font-mono-num text-[var(--text-muted)]">/4</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Official MyASN Summary Strip */}
                <div className="rounded-[var(--radius-sm)] bg-[var(--myasn-blue-soft)] border border-[var(--border-subtle)] px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-[var(--text-primary)]">Level Kompetensi</span>
                    <span className="min-w-[2.25rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                      {summary.levelKompetensi ?? '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Nilai Kuantitatif
                      {summary.answeredCompetencies > 0 && summary.answeredCompetencies < 9 && (
                        <span className="text-[11px] font-normal text-[var(--text-muted)] ml-1">
                          ({summary.answeredCompetencies}/9 terukur)
                        </span>
                      )}
                    </span>
                    <span className="min-w-[3rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                      {summary.nilaiKuantitatif !== null ? formatScale4(summary.nilaiKuantitatif) : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {detail.idpRecommendations.length > 0 && (
              <div className="surface-panel p-4 space-y-1.5">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Rekomendasi Pengembangan (IDP) - Target Level {detail.targetLevel} ({detail.jenjangTarget})
                </div>
                {detail.idpRecommendations.map((rec, i) => (
                  <p key={i} className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    - {rec}
                  </p>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'literasi' && (
          <div className="space-y-4">
            {/* Top Row: Dual Radar Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="surface-panel p-4 flex flex-col items-center">
                <h3 className="text-sm font-bold text-[var(--myasn-blue-text)] mb-1">Teknologi & Infrastruktur</h3>
                <TeknologiInfrastrukturRadarChart values={[0, 0, 0]} />
              </div>
              <div className="surface-panel p-4 flex flex-col items-center">
                <h3 className="text-sm font-bold text-[var(--myasn-blue-text)] mb-1">Kompetensi Digital</h3>
                <KompetensiDigitalRadarChart items={literasiRadarItems} />
              </div>
            </div>

            {/* Bottom Row: Dual Progress Track Cards */}
            <div className="surface-panel p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Left: Teknologi & Infrastruktur */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--myasn-blue-text)]">Teknologi & Infrastruktur</h3>
                  <span className="text-[11px] text-[var(--text-muted)]">Rumpun TI (ProASN umum = 0/5)</span>
                </div>
                <div className="space-y-2.5">
                  {TI_SUB_PILLARS.map((label) => (
                    <div
                      key={label}
                      style={{ backgroundColor: 'var(--myasn-blue-soft)' }}
                      className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--myasn-blue-text)]">{label}</span>
                        <span className="font-mono-num font-bold text-[var(--myasn-blue-text)] shrink-0">0/5</span>
                      </div>
                      <div
                        style={{ backgroundColor: 'var(--myasn-blue-track)' }}
                        className="w-full h-2 rounded-full overflow-hidden"
                      >
                        <div className="h-full rounded-full" style={{ width: '0%', backgroundColor: 'var(--myasn-blue)' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Kompetensi Digital (4 Pillars) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--myasn-pink)]">Kompetensi Digital</h3>
                  <span className="text-[11px] text-[var(--text-muted)]">Skala 0 - 5</span>
                </div>
                <div className="space-y-2.5">
                  {normalizedLiterasi.map((pil) => {
                    const widthPct = Math.min(100, Math.max(0, (pil.scale5 / 5) * 100));
                    return (
                      <div
                        key={pil.key}
                        style={{ backgroundColor: 'var(--myasn-pink-soft)' }}
                        className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--myasn-pink)]">{pil.shortLabel}</span>
                          <span className="font-mono-num font-bold text-[var(--myasn-pink)] shrink-0">
                            {pil.item.count > 0 ? `${pil.scale5}/5` : '-/5'}
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--myasn-pink-track)' }}
                          className="w-full h-2 rounded-full overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bar-grow-x"
                            style={{ width: `${pil.item.count > 0 ? widthPct : 0}%`, backgroundColor: 'var(--myasn-pink)' }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'emerging' && (
          <div className="surface-panel p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Emerging Skills (Tab Resmi ke-3 Kompetensi ASN MyASN)
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Pada portal MyASN BKN, tab Emerging Skills disediakan untuk pencatatan kecakapan masa depan dan belum memiliki skor baku pada asesmen ProASN umum. Indikator di bawah ini dirangkum secara transparan dari butir yang telah Anda kerjakan pada sesi ini.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {emergingIndicators.map((ind) => (
                <div key={ind.label} className="surface-subtle p-3.5 space-y-2">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">{ind.source}</div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">{ind.label}</div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-mono-num font-extrabold text-[var(--accent-text)]">{ind.value}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-card)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)]"
                      style={{ width: `${Math.min(100, Math.max(0, ind.ratio))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
