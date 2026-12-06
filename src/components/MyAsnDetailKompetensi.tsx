import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  LiterasiDigitalItem,
  MansoskulDetailItem,
  MyAsnDetailReport,
  PotensiAspectItem,
  RiasecProfile,
} from '../lib/types';
import {
  KompetensiDigitalRadarChart,
  MansoskulRadarChart,
  PotensiRadarChart,
} from './MyAsnCharts';

interface Props {
  detail: MyAsnDetailReport;
  riasec?: RiasecProfile | null;
  activityTitle: string;
  yearLabel?: string;
  jpmPercent?: number | null;
}

const CANONICAL_MANSOSKUL: Array<{
  key: string;
  tileLabel: string;
  label: string;
  fullSpan?: boolean;
}> = [
  { key: 'integritas', tileLabel: 'INTEGRITAS', label: 'Integritas' },
  { key: 'kerjasama', tileLabel: 'KERJASAMA', label: 'Kerjasama' },
  { key: 'komunikasi', tileLabel: 'KOMUNIKASI', label: 'Komunikasi' },
  { key: 'mengelola_perubahan', tileLabel: 'MENGELOLA PERUBAHAN', label: 'Mengelola Perubahan' },
  { key: 'orientasi_hasil', tileLabel: 'ORIENTASI PADA HASIL', label: 'Orientasi pada Hasil' },
  { key: 'pelayanan_publik', tileLabel: 'PELAYANAN PUBLIK', label: 'Pelayanan Publik' },
  { key: 'pengambilan_keputusan', tileLabel: 'PENGAMBILAN KEPUTUSAN', label: 'Pengambilan Keputusan' },
  { key: 'pengembangan_diri', tileLabel: 'PENGEMBANGAN DIRI & ORLA', label: 'Pengembangan Diri & Orla' },
  { key: 'perekat_bangsa', tileLabel: 'PEREKAT BANGSA', label: 'Perekat Bangsa', fullSpan: true },
];

const CANONICAL_POTENSI_8: Array<{ key: string; label: string; tileLabel: string }> = [
  { key: 'kemampuan_intelektual', label: 'Kemampuan Intelektual', tileLabel: 'KEMAMPUAN INTELEKTUAL' },
  { key: 'kecerdasan_emosional', label: 'Kecerdasan Emosional', tileLabel: 'KECERDASAN EMOSIONAL' },
  { key: 'kesadaran_diri', label: 'Kesadaran Diri', tileLabel: 'KESADARAN DIRI' },
  { key: 'kemampuan_interpersonal', label: 'Kemampuan Interpersonal', tileLabel: 'KEMAMPUAN INTERPERSONAL' },
  { key: 'motivasi_komitmen', label: 'Motivasi dan Komitmen', tileLabel: 'MOTIVASI DAN KOMITMEN' },
  {
    key: 'belajar_cepat',
    label: 'Kemampuan Belajar Cepat dan Mengembangkan Diri',
    tileLabel: 'BELAJAR CEPAT & KEMBANGKAN DIRI',
  },
  {
    key: 'menyelesaikan_permasalahan',
    label: 'Kemampuan Menyelesaikan Permasalahan',
    tileLabel: 'MENYELESAIKAN PERMASALAHAN',
  },
  {
    key: 'berpikir_kritis_strategis',
    label: 'Kemampuan Berpikir Kritis dan Strategis',
    tileLabel: 'BERPIKIR KRITIS & STRATEGIS',
  },
];

const KOMPETENSI_DIGITAL_ORDER: Array<{ key: string; shortLabel: string }> = [
  { key: 'digital_skills', shortLabel: 'Digital Skill' },
  { key: 'digital_culture', shortLabel: 'Digital Culture' },
  { key: 'digital_ethics', shortLabel: 'Digital Ethic' },
  { key: 'digital_safety', shortLabel: 'Digital Safety' },
];

const RIASEC_OFFICIAL_META: Record<string, { englishName: string; officialDesc: string }> = {
  R: {
    englishName: 'Realistic',
    officialDesc:
      'Aktivitas yang melibatkan pekerjaan teknis praktis, pengolahan objek nyata, perangkat kerja, dan pemetaan lapangan secara sistematis. Suka pekerjaan terstruktur dengan hasil konkret, pengoperasian peralatan, serta ketelitian operasional di lapangan maupun laboratorium. Teknik, lapangan, operasional, survei.',
  },
  I: {
    englishName: 'Investigative',
    officialDesc:
      'Aktivitas yang melibatkan pengamatan, penelitian, analisis data, dan pemecahan masalah berbasis bukti secara kritis dan mendalam. Suka mengolah metode ilmiah, statistik, penelusuran anomali, serta merumuskan kajian kebijakan berbasis data. Riset, analisis data, statistik, teknologi.',
  },
  A: {
    englishName: 'Artistic',
    officialDesc:
      'Aktivitas yang melibatkan ekspresi kreatif, perancangan visual, penyusunan narasi informasi, dan pendekatan inovatif di luar pola rutin. Suka merancang materi komunikasi publik, visualisasi data, desain layanan, dan gagasan pembaruan kreatif. Desain, komunikasi visual, publikasi, inovasi.',
  },
  S: {
    englishName: 'Social',
    officialDesc:
      'Aktivitas yang bersifat sosial atau memerlukan keterampilan berkomunikasi dengan orang lain. Suka mengajar, melatih dan memberi informasi, membantu, mengobati, menyembuhkan dan melayani dan menyapa, peduli dengan kesejahteraan diri dan kesejahteraan orang lain. Pelayanan publik, pendidikan, kesehatan, sosial.',
  },
  E: {
    englishName: 'Enterprising',
    officialDesc:
      'Aktivitas yang melibatkan kegiatan pengelolaan/ manajerial untuk pencapaian tujuan organisasi. Suka bertemu orang, memimpin, berbicara dan mempengaruhi orang lain dalam rangka mencapai tujuan organisasi, mendorong orang lain, memberikan nilai tambah bagi pelayanan publik. Manajemen, kepemimpinan, politik, ekonomi.',
  },
  C: {
    englishName: 'Conventional',
    officialDesc:
      'Aktivitas yang memerlukan manipulasi data yang eksplisit, kegiatan administrasi, rutin dan klerikal. Suka bekerja di dalam ruangan dan pada tugas-tugas yang melibatkan pengorganisasian dan akurasi, mengikuti prosedur, bekerja dengan data atau angka, pekerjaan perencanaan dan acara. Administrasi, birokrasi, data, keuangan.',
  },
};

const PERMENPANRB_38_LEVELS: Array<{
  level: number;
  title: string;
  jenjang: string;
  desc: string;
}> = [
  {
    level: 1,
    title: 'Paham / Dalam Pengembangan',
    jenjang: 'Pelaksana, JF Pemula & Terampil',
    desc: 'Memahami konsep dasar dan menerapkan nilai/aturan secara pribadi dengan bimbingan.',
  },
  {
    level: 2,
    title: 'Dasar',
    jenjang: 'Pengawas (Eselon IV), JF Ahli Pertama, Mahir & Penyelia',
    desc: 'Mampu menerapkan, membimbing, dan mengingatkan norma di lingkungan kerja/tim kecil.',
  },
  {
    level: 3,
    title: 'Menengah',
    jenjang: 'Administrator (Eselon III), JF Ahli Muda',
    desc: 'Mampu memimpin unit kerja, memastikan kepatuhan sistem, dan menyelesaikan masalah kompleks.',
  },
  {
    level: 4,
    title: 'Mumpuni',
    jenjang: 'JPT Pratama (Eselon II), JF Ahli Madya',
    desc: 'Mampu memimpin perubahan strategis lintas unit/instansi dan membangun jejaring luas.',
  },
  {
    level: 5,
    title: 'Ahli (Batas Maksimal)',
    jenjang: 'JPT Madya & Utama (Eselon I), JF Ahli Utama',
    desc: 'Batas level tertinggi nasional: perumus kebijakan strategis nasional dan role model transformasional.',
  },
];

function formatDecimalShort(val: number | null): string {
  if (val === null) return '-';
  return Number(val.toFixed(2)).toString();
}

function formatFourDecimals(val: number | null): string {
  if (val === null) return '-';
  return val.toFixed(4);
}

function jpmLabelFromPct(pct: number): string {
  if (pct >= 90) return 'Optimal';
  if (pct >= 70) return 'Cukup Optimal';
  return 'Kurang Optimal';
}

export const MyAsnDetailKompetensi: React.FC<Props> = ({
  detail,
  riasec = null,
  activityTitle,
  yearLabel = '2026',
  jpmPercent = null,
}) => {
  const hasMansoskul = detail.mansoskul.some((m) => m.count > 0);
  const hasPotensi =
    (detail.scorableCounts?.potensi ?? 0) > 0 ||
    detail.potensiPsychogram.some((p) => p.count > 0) ||
    Boolean(detail.potensiAspects8?.some((a) => a.measured));
  const hasLiterasi = detail.literasiDigital.some((l) => l.count > 0);
  const hasTripatha = Boolean(riasec && riasec.topDimensions && riasec.topDimensions.length > 0);

  const initialTab = hasMansoskul
    ? 'mansoskul'
    : hasPotensi
    ? 'potensi'
    : hasLiterasi
    ? 'literasi'
    : hasTripatha
    ? 'tripatha'
    : 'mansoskul';

  const [activeTab, setActiveTab] = useState<'mansoskul' | 'potensi' | 'literasi' | 'tripatha'>(initialTab);
  const [showSimta, setShowSimta] = useState(false);

  const targetLevel = detail.mansoskulSummary?.standarLevel ?? detail.targetLevel ?? 2;

  const normalizedMansoskul = useMemo(() => {
    const byKey = new Map(detail.mansoskul.map((m) => [m.key, m]));
    const maxTargetScale = Math.min(5, targetLevel * 1.05);
    return CANONICAL_MANSOSKUL.map((cfg) => {
      const existing = byKey.get(cfg.key);
      const scale4 =
        existing && typeof existing.scale4 === 'number'
          ? existing.scale4
          : existing && typeof existing.pct === 'number'
          ? Math.round(((existing.pct / 100) * 4) * 4) / 4
          : null;
      const scaleTarget =
        existing && typeof existing.scaleTarget === 'number'
          ? existing.scaleTarget
          : existing && typeof existing.pct === 'number'
          ? Math.min(5, Math.round(((existing.pct / 100) * maxTargetScale) * 20) / 20)
          : scale4 !== null
          ? Math.min(5, Math.round(((scale4 / 4) * maxTargetScale) * 20) / 20)
          : null;
      const item: MansoskulDetailItem = existing
        ? { ...existing, label: cfg.label, scale4, scaleTarget }
        : {
            key: cfg.key,
            label: cfg.label,
            group: cfg.key === 'perekat_bangsa' ? 'Sosial Kultural' : 'Manajerial',
            pct: null,
            scale4: null,
            scaleTarget: null,
            achievedLevel: null,
            targetLevel,
            gap: null,
            count: 0,
          };
      return { cfg, item, scale4, scaleTarget };
    });
  }, [detail.mansoskul, targetLevel]);

  const mansoskulSummary = useMemo(() => {
    const validTarget = normalizedMansoskul.filter((x) => x.scaleTarget !== null);
    const validScale4 = normalizedMansoskul.filter((x) => x.scale4 !== null);
    const answeredCount = detail.mansoskulSummary?.answeredCompetencies ?? validTarget.length;
    const nilaiKuantitatif =
      detail.mansoskulSummary?.nilaiKuantitatif ??
      (validScale4.length > 0
        ? Math.round(validScale4.reduce((acc, x) => acc + (x.scale4 ?? 0), 0) * 100) / 100
        : null);
    const nilaiCapaian =
      detail.mansoskulSummary?.nilaiCapaian !== undefined
        ? detail.mansoskulSummary.nilaiCapaian
        : validTarget.length > 0
        ? Math.round(validTarget.reduce((acc, x) => acc + (x.scaleTarget ?? 0), 0) * 100) / 100
        : null;
    const standarTotal = detail.mansoskulSummary?.standarTotal ?? answeredCount * targetLevel;
    const mansoskulJpm =
      detail.mansoskulSummary?.jpmPercent !== undefined
        ? detail.mansoskulSummary.jpmPercent
        : nilaiCapaian !== null && standarTotal > 0
        ? Math.round((nilaiCapaian / standarTotal) * 100)
        : null;
    const mansoskulCat =
      detail.mansoskulSummary?.jpmCategory ??
      (mansoskulJpm !== null ? jpmLabelFromPct(mansoskulJpm) : null);

    return {
      standarLevel: targetLevel,
      nilaiKuantitatif,
      nilaiCapaian,
      answeredCount,
      jpmPercent: mansoskulJpm,
      jpmCategory: mansoskulCat,
    };
  }, [detail.mansoskulSummary, normalizedMansoskul, targetLevel]);

  const mansoskulAboveExample = formatDecimalShort(
    Math.min(5, Math.round(mansoskulSummary.standarLevel * 1.05 * 20) / 20)
  );

  const potensiData = useMemo(() => {
    if (detail.potensiAspects8 && detail.potensiAspects8.length === 8) {
      const sum = detail.potensiAspects8.reduce((s, a) => s + (a.score5 ?? 0), 0);
      const anyMeasured = detail.potensiAspects8.some((a) => a.measured);
      const summary = detail.potensiSummary ?? {
        nilaiCapaian: anyMeasured ? sum : null,
        maxCapaian: 40,
        personJobFit: anyMeasured ? Math.round((sum / 40) * 100) : null,
        category: anyMeasured ? (sum >= 32 ? 'Tinggi' : sum >= 24 ? 'Menengah' : 'Rendah') : null,
      };
      return { aspects: detail.potensiAspects8, summary };
    }

    // Legacy fallback calculation from potensiPsychogram + mansoskul for older attempts
    const validFacets = detail.potensiPsychogram.filter((p) => p.pct !== null);
    if (validFacets.length === 0) {
      return {
        aspects: CANONICAL_POTENSI_8.map((a) => ({ ...a, score5: null, pct: null, measured: false })) as PotensiAspectItem[],
        summary: { nilaiCapaian: null, maxCapaian: 40, personJobFit: null, category: null },
      };
    }

    const overallPotPct =
      validFacets.reduce((acc, p) => acc + (p.pct ?? 0), 0) / Math.max(1, validFacets.length);
    const facetMap = new Map(detail.potensiPsychogram.map((p) => [p.key, p.pct]));
    const mansoMap = new Map(normalizedMansoskul.map((m) => [m.cfg.key, m.item.pct]));
    const avgVals = (vals: Array<number | null | undefined>): number => {
      const nums = vals.filter((v): v is number => v !== null && v !== undefined);
      if (nums.length > 0) return nums.reduce((a, b) => a + b, 0) / nums.length;
      return overallPotPct;
    };
    const toScore5 = (pct: number): number => {
      if (pct >= 88) return 5;
      if (pct >= 70) return 4;
      if (pct >= 52) return 3;
      if (pct >= 34) return 2;
      return 1;
    };
    const srcMap: Record<string, Array<number | null | undefined>> = {
      kemampuan_intelektual: [facetMap.get('figural_matriks'), facetMap.get('numerik'), facetMap.get('verbal')],
      kecerdasan_emosional: [facetMap.get('komparasi_angka'), mansoMap.get('integritas')],
      kesadaran_diri: [facetMap.get('verbal'), mansoMap.get('pengembangan_diri')],
      kemampuan_interpersonal: [facetMap.get('verbal'), mansoMap.get('komunikasi'), mansoMap.get('kerjasama')],
      motivasi_komitmen: [facetMap.get('komparasi_angka'), mansoMap.get('orientasi_hasil')],
      belajar_cepat: [facetMap.get('figural_pola'), facetMap.get('figural_rotasi')],
      menyelesaikan_permasalahan: [facetMap.get('numerik'), facetMap.get('figural_matriks')],
      berpikir_kritis_strategis: [facetMap.get('figural_matriks'), facetMap.get('figural_pola'), facetMap.get('verbal')],
    };

    const aspects: PotensiAspectItem[] = CANONICAL_POTENSI_8.map((cfg) => {
      const pct = Math.round(avgVals(srcMap[cfg.key] || []) * 10) / 10;
      const score5 = toScore5(pct);
      return { ...cfg, score5, pct, measured: true };
    });
    const nilaiCapaian = aspects.reduce((s, a) => s + (a.score5 ?? 0), 0);
    return {
      aspects,
      summary: {
        nilaiCapaian,
        maxCapaian: 40,
        personJobFit: Math.round((nilaiCapaian / 40) * 100),
        category: nilaiCapaian >= 32 ? 'Tinggi' : nilaiCapaian >= 24 ? 'Menengah' : 'Rendah',
      },
    };
  }, [detail.potensiAspects8, detail.potensiSummary, detail.potensiPsychogram, normalizedMansoskul]);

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

  const literasiSummary = useMemo(() => {
    if (detail.literasiSummary && detail.literasiSummary.nilaiCapaian !== null) {
      return detail.literasiSummary;
    }
    if (!hasLiterasi) {
      return {
        nilaiCapaian: null,
        maxCapaian: 20,
        standarPerAspek: 3,
        standarTotal: 12,
        jpmPercent: null,
        jpmCategory: null,
      };
    }
    const nilaiCapaian = normalizedLiterasi.reduce((s, l) => s + l.scale5, 0);
    const jpm = Math.round((nilaiCapaian / 12) * 100);
    return {
      nilaiCapaian,
      maxCapaian: 20,
      standarPerAspek: 3,
      standarTotal: 12,
      jpmPercent: jpm,
      jpmCategory: jpmLabelFromPct(jpm),
    };
  }, [detail.literasiSummary, hasLiterasi, normalizedLiterasi]);

  const mansoskulRadarItems = useMemo(() => normalizedMansoskul.map((n) => n.item), [normalizedMansoskul]);
  const literasiRadarItems = useMemo(() => normalizedLiterasi.map((n) => n.item), [normalizedLiterasi]);

  const simtaMap = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const row of normalizedMansoskul) {
      m.set(row.cfg.key, row.scale4);
    }
    return m;
  }, [normalizedMansoskul]);

  const tabItems: Array<{ id: 'mansoskul' | 'potensi' | 'literasi' | 'tripatha'; label: string; shortLabel: string }> = [
    { id: 'mansoskul', label: 'Manajerial & Sosiokultural', shortLabel: 'Mansoskul' },
    { id: 'potensi', label: 'Potensi', shortLabel: 'Potensi' },
    { id: 'literasi', label: 'Literasi Digital', shortLabel: 'Literasi Digital' },
    { id: 'tripatha', label: 'Tripatha Karier', shortLabel: 'Tripatha Karier' },
  ];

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

      {/* 4 Official MyASN Tabs (Pink Underline Active Indicator) */}
      <div
        role="tablist"
        aria-label="Kategori Detail Kompetensi MyASN"
        className="grid grid-cols-2 sm:grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]"
      >
        {tabItems.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(t.id)}
              style={{
                borderBottomColor: isActive ? 'var(--myasn-pink)' : 'transparent',
                color: isActive ? 'var(--myasn-pink)' : 'var(--text-secondary)',
              }}
              className="py-2.5 sm:py-3 px-2 text-center text-xs sm:text-sm font-semibold border-b-2 transition-colors duration-150"
            >
              <span className="md:hidden">{t.shortLabel}</span>
              <span className="hidden md:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Collapsible SIMTA Table Drawer */}
      {showSimta && (
        <div className="p-4 sm:p-5 bg-[var(--surface-page)] border-b border-[var(--border-subtle)] space-y-3 enter-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
              Riwayat Manajerial, Sosial, Kultural (Tampilan SIMTA 4 Desimal)
            </h3>
            <span className="text-xs text-[var(--text-muted)]">Format rekap admin SIMTA</span>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
            <div className="md:hidden divide-y divide-[var(--border-subtle)] text-xs px-3">
              {[
                { k: 'Integritas', v: formatFourDecimals(simtaMap.get('integritas') ?? null) },
                { k: 'Kerjasama', v: formatFourDecimals(simtaMap.get('kerjasama') ?? null) },
                { k: 'Komunikasi', v: formatFourDecimals(simtaMap.get('komunikasi') ?? null) },
                { k: 'Orientasi pada Hasil', v: formatFourDecimals(simtaMap.get('orientasi_hasil') ?? null) },
                { k: 'Pelayanan Publik', v: formatFourDecimals(simtaMap.get('pelayanan_publik') ?? null) },
              ].map((row) => (
                <div key={row.k} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{row.k}</span>
                  <span className="font-mono-num text-[var(--text-secondary)]">{row.v}</span>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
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
            </div>

            <div className="divide-y divide-[var(--border-subtle)] text-xs px-3 sm:px-4 border-t border-[var(--border-subtle)] md:border-t-0">
              {[
                { k: 'Pengembangan Diri Dan Orla', v: formatFourDecimals(simtaMap.get('pengembangan_diri') ?? null) },
                { k: 'Mengelola Perubahan', v: formatFourDecimals(simtaMap.get('mengelola_perubahan') ?? null) },
                { k: 'Pengambilan Keputusan', v: formatFourDecimals(simtaMap.get('pengambilan_keputusan') ?? null) },
                { k: 'Perekat Bangsa', v: formatFourDecimals(simtaMap.get('perekat_bangsa') ?? null) },
                {
                  k: 'Jumlah Kuantitatif (Skala /4)',
                  v: mansoskulSummary.nilaiKuantitatif !== null ? mansoskulSummary.nilaiKuantitatif.toFixed(4) : '-',
                },
                {
                  k: `Nilai Capaian (Standar Level ${mansoskulSummary.standarLevel})`,
                  v: mansoskulSummary.nilaiCapaian !== null ? mansoskulSummary.nilaiCapaian.toFixed(2) : '-',
                },
                { k: 'Jenis Kegiatan', v: activityTitle },
                { k: 'Tahun', v: yearLabel },
                {
                  k: 'JPM',
                  v:
                    mansoskulSummary.jpmPercent !== null
                      ? `${mansoskulSummary.jpmPercent}%`
                      : jpmPercent !== null
                      ? `${jpmPercent.toFixed(2)}%`
                      : '-',
                },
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
                  <MansoskulRadarChart items={mansoskulRadarItems} targetLevel={mansoskulSummary.standarLevel} />
                ) : (
                  <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                    Belum ada butir Manajerial &amp; Sosiokultural yang dijawab pada kategori ini.
                  </div>
                )}
              </div>

              {/* Right 50%: 3x3 Metric Grid + 4-Row MyASN Summary Box */}
              <div className="lg:col-span-6 surface-panel p-4 flex flex-col justify-between gap-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {normalizedMansoskul.map(({ cfg, scaleTarget }, tileIdx) => (
                    <div
                      key={cfg.key}
                      style={{
                        backgroundColor: 'var(--myasn-blue-soft)',
                        '--stagger-i': tileIdx,
                      } as React.CSSProperties}
                      className={`rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-3 text-center flex flex-col justify-center card-lift stagger-item ${
                        cfg.fullSpan ? 'col-span-2 sm:col-span-1' : ''
                      }`}
                    >
                      <div className="text-[10px] font-bold tracking-wide leading-tight text-[var(--myasn-blue-text)] min-h-[24px] flex items-center justify-center">
                        {cfg.tileLabel}
                      </div>
                      <div className="mt-1 flex items-baseline justify-center gap-1">
                        <span className="text-lg sm:text-xl font-extrabold font-mono-num leading-none text-[var(--myasn-blue-text)]">
                          {formatDecimalShort(scaleTarget)}
                        </span>
                        <span
                          className="text-[11px] font-medium font-mono-num text-[var(--text-muted)]"
                          title={`Standar Level Jabatan: Level ${mansoskulSummary.standarLevel} (skala nasional 1-5)`}
                        >
                          /{mansoskulSummary.standarLevel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 flex items-start gap-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-3.5 h-3.5 text-[var(--myasn-blue-text)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                  <p className="min-w-0">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Cara baca skor /{mansoskulSummary.standarLevel}:
                    </span>{' '}
                    Angka{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      /{mansoskulSummary.standarLevel}
                    </span>{' '}
                    adalah <span className="font-semibold text-[var(--text-primary)]">Standar Level Jabatan</span>{' '}
                    (skala nasional 1-5 sesuai MyASN BKN), bukan batas nilai maksimal.{' '}
                    {mansoskulSummary.standarLevel < 5 && (
                      <>
                        Capaian yang melampaui standar jabatan dapat melebihi {mansoskulSummary.standarLevel} (mis.{' '}
                        <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                          {mansoskulAboveExample}/{mansoskulSummary.standarLevel}
                        </span>
                        ) dan JPM bisa melebihi 100%.{' '}
                      </>
                    )}
                    Tanda <span className="font-mono-num font-semibold text-[var(--text-primary)]">-</span> berarti belum ada soal kompetensi tersebut yang dijawab.
                  </p>
                </div>

                {/* Official MyASN 4-Row Summary Box */}
                <div className="rounded-[var(--radius-sm)] bg-[var(--myasn-blue-soft)] border border-[var(--border-subtle)] px-3.5 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-medium text-[var(--text-primary)]">Standar Level</span>
                    <span className="min-w-[2.5rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                      {mansoskulSummary.standarLevel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-medium text-[var(--text-primary)]">
                      Nilai Capaian
                      {mansoskulSummary.answeredCount > 0 && mansoskulSummary.answeredCount < 9 && (
                        <span className="text-[11px] font-normal text-[var(--text-muted)] ml-1">
                          ({mansoskulSummary.answeredCount}/9 terukur)
                        </span>
                      )}
                    </span>
                    <span className="min-w-[3.25rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                      {mansoskulSummary.nilaiCapaian !== null ? formatDecimalShort(mansoskulSummary.nilaiCapaian) : '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-medium text-[var(--text-primary)]">Job Person Match (JPM)</span>
                    <span className="min-w-[3.25rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                      {mansoskulSummary.jpmPercent !== null ? `${mansoskulSummary.jpmPercent} %` : '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-medium text-[var(--text-primary)]">Kategori JPM</span>
                    <span className="min-w-[4.5rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-bold">
                      {mansoskulSummary.jpmCategory ?? '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="surface-panel p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4 text-[var(--myasn-blue-text)] shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                  </svg>
                  <h3 className="font-display text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                    Panduan Level Maksimal &amp; Dasar Hukum (UU, PermenPANRB, Peraturan BKN)
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue-soft)] border border-[var(--border-subtle)] text-[11px] font-mono-num font-bold text-[var(--myasn-blue-text)] shrink-0">
                  Skala Maksimal: Level 5
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[var(--myasn-blue-text)]">
                    Manajerial &amp; Sosiokultural (Maks Level 5)
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    PermenPANRB No. 38 Tahun 2017 menetapkan 5 level (1-5). Penyebut{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      /{mansoskulSummary.standarLevel}
                    </span>{' '}
                    adalah Standar Level Jabatan (bukan nilai maksimal), sehingga capaian di atas standar tampil mis.{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {mansoskulAboveExample}/{mansoskulSummary.standarLevel}
                    </span>{' '}
                    dan JPM dapat melebihi 100%.
                  </p>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[var(--myasn-blue-text)]">
                    Potensi ASN (Maks 5 / Aspek, Total 40)
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Mengacu PermenPANRB No. 3 Tahun 2020 jo. PermenPANRB No. 20 Tahun 2025 serta Peraturan BKN No. 4 Tahun 2024 (CACT BKN) atas 8 aspek potensi (Tinggi &gt;= 32, Menengah 24-31, Rendah &lt; 24).
                  </p>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[var(--myasn-pink)]">
                    Literasi Digital (Maks 5 / Pilar, Total 20)
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    4 pilar Komdigi sesuai Peraturan BKN No. 4 Tahun 2024 dengan standar jabatan Level 3 per pilar (total standar 12), sehingga capaian 13-20 menghasilkan JPM &gt; 100% (hingga 167%).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {PERMENPANRB_38_LEVELS.map((lvl) => {
                  const isCurrentTarget = lvl.level === mansoskulSummary.standarLevel;
                  const isNationalMax = lvl.level === 5;
                  return (
                    <div
                      key={lvl.level}
                      className={`rounded-[var(--radius-sm)] border p-2.5 space-y-1.5 ${
                        isCurrentTarget
                          ? 'bg-[var(--myasn-blue-soft)] border-[var(--myasn-blue)]'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-xs font-mono-num font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                          Level {lvl.level}
                        </span>
                        {isCurrentTarget ? (
                          <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                            Standar Anda
                          </span>
                        ) : isNationalMax ? (
                          <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[10px] font-bold whitespace-nowrap shrink-0">
                            Maks Nasional
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] font-bold text-[var(--myasn-blue-text)] leading-tight">
                        {lvl.title}
                      </div>
                      <div className="text-[10.5px] font-semibold text-[var(--text-primary)] leading-snug">
                        {lvl.jenjang}
                      </div>
                      <p className="text-[10.5px] text-[var(--text-secondary)] leading-relaxed">
                        {lvl.desc}
                      </p>
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Dasar hukum: UU No. 20 Tahun 2023 tentang ASN, PermenPANRB No. 38 Tahun 2017, PermenPANRB No. 3 Tahun 2020 jo. No. 20 Tahun 2025, Peraturan BKN No. 26 Tahun 2019 jo. No. 4 Tahun 2024, dan SE Kepala BKN No. 6 Tahun 2026. Kategori JPM: Optimal &gt;= 90%, Cukup Optimal 70%-89%, Kurang Optimal &lt; 70%.
              </p>
            </div>

            {detail.idpRecommendations.length > 0 && (
              <div className="surface-panel p-4 space-y-1.5">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Rekomendasi Pengembangan (IDP) - Target Level {mansoskulSummary.standarLevel} ({detail.jenjangTarget})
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

        {activeTab === 'potensi' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left 50%: 8-Axis Potensi Radar */}
            <div className="lg:col-span-6 surface-panel p-4 flex items-center justify-center">
              {hasPotensi ? (
                <PotensiRadarChart aspects={potensiData.aspects} />
              ) : (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Belum ada butir Potensi Kognitif yang dijawab pada kategori ini.
                </div>
              )}
            </div>

            {/* Right 50%: 2x4 Aspect Tiles + 3-Row Summary Box */}
            <div className="lg:col-span-6 surface-panel p-4 flex flex-col justify-between gap-3.5">
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {potensiData.aspects.map((asp, idx) => (
                  <div
                    key={asp.key}
                    style={{
                      backgroundColor: 'var(--myasn-blue-soft)',
                      '--stagger-i': idx,
                    } as React.CSSProperties}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2 sm:px-3 py-2.5 sm:py-3 text-center flex flex-col justify-center card-lift stagger-item"
                  >
                    <div className="text-[10px] sm:text-[10.5px] font-bold tracking-wide leading-tight text-[var(--myasn-blue-text)] min-h-[26px] flex items-center justify-center">
                      {asp.tileLabel}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-center gap-1">
                      <span className="text-xl font-extrabold font-mono-num leading-none text-[var(--myasn-blue-text)]">
                        {asp.score5 !== null ? asp.score5 : '-'}
                      </span>
                      <span className="text-[11px] font-medium font-mono-num text-[var(--text-muted)]">/5</span>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-center text-[11px] font-medium text-[var(--myasn-blue-text)] leading-relaxed">
                *Skala maksimal per aspek adalah 5 (8 aspek x 5 = maks 40) mengacu PermenPANRB No. 3/2020 jo. No. 20/2025 dan Peraturan BKN No. 4/2024.
              </p>

              <div className="rounded-[var(--radius-sm)] bg-[var(--myasn-blue-soft)] border border-[var(--border-subtle)] px-3.5 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Nilai Capaian</span>
                  <span className="min-w-[2.75rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                    {potensiData.summary.nilaiCapaian !== null ? potensiData.summary.nilaiCapaian : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Person-Job Fit</span>
                  <span className="min-w-[2.75rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                    {potensiData.summary.personJobFit !== null ? `${potensiData.summary.personJobFit} %` : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Kategori</span>
                  <span className="min-w-[4rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-bold">
                    {potensiData.summary.category ?? '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'literasi' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left 50%: Official Capaian vs Standar Diamond Radar */}
            <div className="lg:col-span-6 surface-panel p-4 flex flex-col items-center justify-center">
              <KompetensiDigitalRadarChart items={literasiRadarItems} />
            </div>

            {/* Right 50%: Kompetensi Digital Pink Progress Bars + Summary Box */}
            <div className="lg:col-span-6 surface-panel p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-[var(--myasn-pink)]">Kompetensi Digital</h3>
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
                <p className="text-center text-[11px] font-medium text-[var(--myasn-pink)] pt-0.5 leading-relaxed">
                  *Nilai Capaian Maksimal per aspek adalah 5 (4 pilar Komdigi x 5 = maks 20; Peraturan BKN No. 4/2024). Standar jabatan level 3 per aspek (total standar 12), sehingga JPM dapat melebihi 100% (maks 167%).
                </p>
              </div>

              <div className="rounded-[var(--radius-sm)] bg-[var(--myasn-blue-soft)] border border-[var(--border-subtle)] px-3.5 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Nilai Capaian</span>
                  <span className="min-w-[2.75rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                    {literasiSummary.nilaiCapaian !== null ? literasiSummary.nilaiCapaian : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Job Person Match (JPM)</span>
                  <span className="min-w-[3.25rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-extrabold font-mono-num">
                    {literasiSummary.jpmPercent !== null ? `${literasiSummary.jpmPercent} %` : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[var(--text-primary)]">Kategori JPM</span>
                  <span className="min-w-[4.5rem] px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue)] text-white text-center text-xs font-bold">
                    {literasiSummary.jpmCategory ?? '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tripatha' && (
          <div className="space-y-3">
            {hasTripatha && riasec ? (
              riasec.topDimensions.slice(0, 3).map((dim, idx) => {
                const meta = RIASEC_OFFICIAL_META[dim.code] || {
                  englishName: dim.code,
                  officialDesc: dim.summary,
                };
                const engLabel = dim.englishName || meta.englishName;
                const desc = dim.officialDesc || meta.officialDesc || dim.summary;
                return (
                  <div
                    key={dim.code}
                    style={{ '--stagger-i': idx } as React.CSSProperties}
                    className="surface-panel p-4 sm:p-5 flex items-start sm:items-center gap-4 card-lift stagger-item"
                  >
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[var(--radius-md)] bg-[var(--myasn-blue)] text-white flex flex-col items-center justify-center shrink-0">
                      <span className="font-display text-2xl sm:text-3xl font-extrabold leading-none">
                        {dim.code}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-semibold mt-1">{engLabel}</span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{desc}</p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="surface-panel p-6 sm:p-8 text-center space-y-3">
                <div className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  Belum Ada Data Tripatha Karier (RIASEC)
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                  Selesaikan Simulasi Penuh atau isi instrumen Tripatha Karier untuk memunculkan 3 tipe minat Holland dominan beserta deskripsinya di tab ini.
                </p>
                <div className="pt-1">
                  <Link to="/AsesmenProASN/subtes" className="btn btn-primary btn-sm">
                    Isi Tripatha Karier
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
