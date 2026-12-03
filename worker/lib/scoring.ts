// Server-side MyASN Profiling Engine:
// Computes Potensi Psychogram, 9 Mansoskul Competencies + Level 1-5 + Gap Analysis,
// 4 Literasi Digital Pillars, JPM %, 9-Box Talent Matrix, Tripatha RIASEC + Career Tracks,
// and 45-Talent DNA (Drive / Network / Action + Top 10 Dominan & Bottom 5 Area Rentan).

export interface ScoredAnswerRow {
  question_id: string;
  section_code: string;
  sub_category: string;
  competency_tag: string;
  question_type: string;
  selected_canonical_key: string | null;
  option_weights_json: string | null;
  is_correct: number | null;
  earned_score: number;
  max_score: number;
  response_ms: number | null;
}

export const MANSOSKUL_META: Record<string, { label: string; group: 'Manajerial' | 'Sosial Kultural' }> = {
  integritas: { label: 'Integritas', group: 'Manajerial' },
  kerjasama: { label: 'Kerjasama', group: 'Manajerial' },
  komunikasi: { label: 'Komunikasi', group: 'Manajerial' },
  mengelola_perubahan: { label: 'Mengelola Perubahan', group: 'Manajerial' },
  orientasi_hasil: { label: 'Orientasi pada Hasil', group: 'Manajerial' },
  pelayanan_publik: { label: 'Pelayanan Publik', group: 'Manajerial' },
  pengambilan_keputusan: { label: 'Pengambilan Keputusan', group: 'Manajerial' },
  pengembangan_diri: { label: 'Pengembangan Diri & Orla', group: 'Manajerial' },
  perekat_bangsa: { label: 'Perekat Bangsa', group: 'Sosial Kultural' },
};

export const LITDIG_META: Record<string, string> = {
  digital_skills: 'Kecakapan Digital (Digital Skills)',
  digital_culture: 'Budaya Digital (Digital Culture)',
  digital_ethics: 'Etika Digital (Digital Ethics)',
  digital_safety: 'Keamanan Digital (Digital Safety)',
};

export const RIASEC_META: Record<
  string,
  { name: string; englishName: string; title: string; summary: string; officialDesc: string }
> = {
  R: {
    name: 'Realistic (Pelaksana Teknis)',
    englishName: 'Realistic',
    title: 'Praktis, Terstruktur & Lapangan',
    summary: 'Menyukai aktivitas teknis nyata, instrumen lapangan, pemetaan, dan pengoperasian perangkat.',
    officialDesc:
      'Aktivitas yang melibatkan pekerjaan teknis praktis, pengolahan objek nyata, perangkat kerja, dan pemetaan lapangan secara sistematis. Suka pekerjaan terstruktur dengan hasil konkret, pengoperasian peralatan, serta ketelitian operasional di lapangan maupun laboratorium. Teknik, lapangan, operasional, survei.',
  },
  I: {
    name: 'Investigative (Analis & Peneliti)',
    englishName: 'Investigative',
    title: 'Analitis, Kritis & Berbasis Data',
    summary: 'Menyukai riset, penelusuran anomali data, metode statistik, dan pemecahan masalah kompleks.',
    officialDesc:
      'Aktivitas yang melibatkan pengamatan, penelitian, analisis data, dan pemecahan masalah berbasis bukti secara kritis dan mendalam. Suka mengolah metode ilmiah, statistik, penelusuran anomali, serta merumuskan kajian kebijakan berbasis data. Riset, analisis data, statistik, teknologi.',
  },
  A: {
    name: 'Artistic (Kreator & Desainer)',
    englishName: 'Artistic',
    title: 'Kreatif, Visual & Inovatif',
    summary: 'Menyukai desain informasi, visualisasi data, komunikasi kreatif, dan pendekatan non-konvensional.',
    officialDesc:
      'Aktivitas yang melibatkan ekspresi kreatif, perancangan visual, penyusunan narasi informasi, dan pendekatan inovatif di luar pola rutin. Suka merancang materi komunikasi publik, visualisasi data, desain layanan, dan gagasan pembaruan kreatif. Desain, komunikasi visual, publikasi, inovasi.',
  },
  S: {
    name: 'Social (Pembina & Pelayan)',
    englishName: 'Social',
    title: 'Empatik, Edukatif & Kolaboratif',
    summary: 'Menyukai pendampingan, pelatihan, konsultasi layanan publik, dan menjaga keharmonisan tim.',
    officialDesc:
      'Aktivitas yang bersifat sosial atau memerlukan keterampilan berkomunikasi dengan orang lain. Suka mengajar, melatih dan memberi informasi, membantu, mengobati, menyembuhkan dan melayani dan menyapa, peduli dengan kesejahteraan diri dan kesejahteraan orang lain. Pelayanan publik, pendidikan, kesehatan, sosial.',
  },
  E: {
    name: 'Enterprising (Penggerak & Pemimpin)',
    englishName: 'Enterprising',
    title: 'Persuasif, Strategis & Memimpin',
    summary: 'Menyukai koordinasi lintas instansi, pengambilan keputusan strategis, advokasi, dan manajemen proyek.',
    officialDesc:
      'Aktivitas yang melibatkan kegiatan pengelolaan/ manajerial untuk pencapaian tujuan organisasi. Suka bertemu orang, memimpin, berbicara dan mempengaruhi orang lain dalam rangka mencapai tujuan organisasi, mendorong orang lain, memberikan nilai tambah bagi pelayanan publik. Manajemen, kepemimpinan, politik, ekonomi.',
  },
  C: {
    name: 'Conventional (Tata Kelola & Kepatuhan)',
    englishName: 'Conventional',
    title: 'Tertib, Presisi & Prosedural',
    summary: 'Menyukai kerapian administrasi, audit kelengkapan dokumen, SOP baku, dan akuntabilitas keuangan.',
    officialDesc:
      'Aktivitas yang memerlukan manipulasi data yang eksplisit, kegiatan administrasi, rutin dan klerikal. Suka bekerja di dalam ruangan dan pada tugas-tugas yang melibatkan pengorganisasian dan akurasi, mengikuti prosedur, bekerja dengan data atau angka, pekerjaan perencanaan dan acara. Administrasi, birokrasi, data, keuangan.',
  },
};

export const POTENSI_ASPECTS_8: Array<{
  key: string;
  label: string;
  tileLabel: string;
}> = [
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

export const NINE_BOX_RECOMMENDATIONS: Record<number, { title: string; performance: string; potential: string; action: string }> = {
  1: { title: 'Kotak 1 - Tidak Sesuai', performance: 'Di Bawah Ekspektasi', potential: 'Rendah', action: 'Evaluasi penempatan tugas, pembinaan intensif disiplin kerja, dan bimbingan teknis dasar.' },
  2: { title: 'Kotak 2 - Kurang Sesuai', performance: 'Di Bawah Ekspektasi', potential: 'Menengah', action: 'Konseling kinerja untuk mengatasi hambatan kerja sekaligus pelatihan kompetensi terarah.' },
  3: { title: 'Kotak 3 - Kurang Sesuai', performance: 'Sesuai Ekspektasi', potential: 'Rendah', action: 'Pertahankan kontribusi rutin dengan bimbingan kinerja dan penguatan SOP kerja.' },
  4: { title: 'Kotak 4 - Kurang Sesuai', performance: 'Di Bawah Ekspektasi', potential: 'Tinggi', action: 'Coaching intensif dan penugasan proyek menantang agar potensial tinggi terkonversi menjadi kinerja nyata.' },
  5: { title: 'Kotak 5 - Cukup Potensial', performance: 'Di Atas Ekspektasi', potential: 'Rendah', action: 'Berikan apresiasi kinerja tinggi dan pertimbangkan pengayaan tugas operasional spesifik.' },
  6: { title: 'Kotak 6 - Cukup Potensial', performance: 'Sesuai Ekspektasi', potential: 'Menengah', action: 'Pilar operasional: penempatan sesuai kompetensi saat ini disertai program pengembangan terstruktur menuju level berikutnya.' },
  7: { title: 'Kotak 7 - Potensial', performance: 'Di Atas Ekspektasi', potential: 'Menengah', action: 'Libatkan sebagai mentor rekan sejawat serta siapkan rencana pengayaan peran (job enrichment).' },
  8: { title: 'Kotak 8 - Potensial', performance: 'Sesuai Ekspektasi', potential: 'Tinggi', action: 'Masukkan dalam kandidat pengembangan kepemimpinan strategis dan proyek lintas instansi.' },
  9: { title: 'Kotak 9 - Unggul (Talent Pool Utama)', performance: 'Di Atas Ekspektasi', potential: 'Tinggi', action: 'Kandidat utama Kelompok Rencana Suksesi: prioritas promosi, penghargaan, dan peran strategis.' },
};

export function targetLevelForJenjang(jenjang: string): number {
  const j = jenjang.toLowerCase();
  if (j.includes('utama')) return 5;
  if (j.includes('madya') || j.includes('jpt')) return 4;
  if (j.includes('muda') || j.includes('administrator')) return 3;
  if (j.includes('pertama') || j.includes('pengawas')) return 2;
  return 2;
}

export function pctToLevel(pct: number): number {
  if (pct >= 88) return 5;
  if (pct >= 74) return 4;
  if (pct >= 58) return 3;
  if (pct >= 40) return 2;
  return 1;
}

export function jpmCategory(jpm: number): string {
  if (jpm >= 90) return 'Optimal';
  if (jpm >= 70) return 'Cukup Optimal';
  return 'Kurang Optimal';
}

export function litdigCategory(pct: number): string {
  if (pct >= 85) return 'Unggul';
  if (pct >= 70) return 'Mahir';
  if (pct >= 50) return 'Menengah';
  return 'Dasar';
}

export function computeMyAsnReport(rows: ScoredAnswerRow[], jenjangTarget = 'Ahli Pertama') {
  const targetLvl = targetLevelForJenjang(jenjangTarget);

  // Accumulators for scorable sections
  const secBuckets: Record<string, { earned: number; max: number; count: number; correct: number }> = {
    potensi: { earned: 0, max: 0, count: 0, correct: 0 },
    mansoskul: { earned: 0, max: 0, count: 0, correct: 0 },
    literasi_digital: { earned: 0, max: 0, count: 0, correct: 0 },
  };

  const potFacets: Record<string, { earned: number; max: number; count: number }> = {
    figural_matriks: { earned: 0, max: 0, count: 0 },
    numerik: { earned: 0, max: 0, count: 0 },
    komparasi_angka: { earned: 0, max: 0, count: 0 },
    figural_rotasi: { earned: 0, max: 0, count: 0 },
    figural_pola: { earned: 0, max: 0, count: 0 },
    verbal: { earned: 0, max: 0, count: 0 },
  };

  const mansoskulComp: Record<string, { earned: number; max: number; count: number }> = {};
  for (const k of Object.keys(MANSOSKUL_META)) {
    mansoskulComp[k] = { earned: 0, max: 0, count: 0 };
  }

  const litdigPillars: Record<string, { earned: number; max: number; count: number }> = {};
  for (const k of Object.keys(LITDIG_META)) {
    litdigPillars[k] = { earned: 0, max: 0, count: 0 };
  }

  // Non-scorable profiling accumulators
  let tripathaAnsweredCount = 0;
  const riasecCounts: Record<string, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  const riasecTotalShown: Record<string, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  const jalurCounts: Record<string, number> = { struktural: 0, fungsional: 0, strategis: 0 };
  const talentMap: Record<string, { code: string; label: string; cluster: string; sum: number; count: number }> = {};

  for (const r of rows) {
    if (r.section_code === 'potensi' || r.section_code === 'mansoskul' || r.section_code === 'literasi_digital') {
      const b = secBuckets[r.section_code];
      b.earned += r.earned_score;
      b.max += r.max_score;
      b.count += 1;
      if (r.is_correct === 1) b.correct += 1;

      if (r.section_code === 'potensi') {
        const sub = potFacets[r.sub_category]
          ? r.sub_category
          : r.sub_category === 'penalaran'
          ? 'verbal'
          : 'numerik';
        potFacets[sub].earned += r.earned_score;
        potFacets[sub].max += r.max_score;
        potFacets[sub].count += 1;
      } else if (r.section_code === 'mansoskul') {
        const comp = mansoskulComp[r.competency_tag] ? r.competency_tag : 'integritas';
        mansoskulComp[comp].earned += r.earned_score;
        mansoskulComp[comp].max += r.max_score;
        mansoskulComp[comp].count += 1;
      } else if (r.section_code === 'literasi_digital') {
        const pil = litdigPillars[r.sub_category] ? r.sub_category : 'digital_skills';
        litdigPillars[pil].earned += r.earned_score;
        litdigPillars[pil].max += r.max_score;
        litdigPillars[pil].count += 1;
      }
    } else if (r.section_code === 'tripatha' && r.option_weights_json) {
      try {
        const weights = JSON.parse(r.option_weights_json) as Record<string, string>;
        if (r.sub_category.startsWith('riasec')) {
          for (const dim of Object.values(weights)) {
            if (dim && riasecTotalShown[dim] !== undefined) riasecTotalShown[dim] += 1;
          }
          if (r.selected_canonical_key) {
            tripathaAnsweredCount += 1;
            const chosen = weights[r.selected_canonical_key];
            if (chosen && riasecCounts[chosen] !== undefined) riasecCounts[chosen] += 1;
            if (r.selected_canonical_key === 'A' && r.competency_tag.includes(':')) {
              const [, track] = r.competency_tag.split(':');
              if (track && jalurCounts[track] !== undefined) jalurCounts[track] += 1;
            }
          }
        } else if (r.sub_category === 'jalur_karier' && r.selected_canonical_key) {
          tripathaAnsweredCount += 1;
          const chosen = weights[r.selected_canonical_key];
          if (chosen && jalurCounts[chosen] !== undefined) jalurCounts[chosen] += 1;
        }
      } catch {
        // ignore malformed weights
      }
    } else if (r.section_code === 'talent_dna' && r.option_weights_json && r.selected_canonical_key) {
      try {
        const weights = JSON.parse(r.option_weights_json) as Record<string, number>;
        const val = r.max_score === 100 ? r.earned_score : weights[r.selected_canonical_key];
        if (typeof val === 'number') {
          const [cluster = 'drive', code = r.competency_tag, label = r.competency_tag] = r.competency_tag.split(':');
          if (!talentMap[code]) {
            talentMap[code] = { code, label, cluster, sum: 0, count: 0 };
          }
          talentMap[code].sum += val;
          talentMap[code].count += 1;
        }
      } catch {
        // ignore
      }
    }
  }

  const pctOrNull = (b: { earned: number; max: number }) =>
    b.max > 0 ? Math.round((b.earned / b.max) * 1000) / 10 : null;

  const scorePotensi = pctOrNull(secBuckets.potensi);
  const scoreMansoskul = pctOrNull(secBuckets.mansoskul);
  const scoreLiterasi = pctOrNull(secBuckets.literasi_digital);

  // Weighted overall scorable ProASN Score (Potensi 40%, Mansoskul 40%, Literasi Digital 20%, normalized to available sections)
  const weightCfg: Array<[number | null, number]> = [
    [scorePotensi, 0.4],
    [scoreMansoskul, 0.4],
    [scoreLiterasi, 0.2],
  ];
  let wSum = 0;
  let wTotal = 0;
  for (const [val, w] of weightCfg) {
    if (val !== null) {
      wSum += val * w;
      wTotal += w;
    }
  }
  const scoreOverall = wTotal > 0 ? Math.round((wSum / wTotal) * 10) / 10 : null;

  // JPM (Job-Person Match): calibrated percentage against target level
  const jpmPercent = scoreOverall !== null ? Math.min(100, Math.round((scoreOverall * 0.92 + 12) * 10) / 10) : null;
  const jpmCat = jpmPercent !== null ? jpmCategory(jpmPercent) : null;

  // Sumbu X Potensial Profil Talenta BKN:
  // Kompetensi (Mansoskul) 40% + Potensi 25% (= 65% porsi ProASN),
  // ditambah Kualifikasi 20% + Integritas & Moralitas 15% dari Profil Talenta MyASN.
  let xSum = 0;
  let xWeight = 0;
  if (scoreMansoskul !== null) {
    xSum += scoreMansoskul * 40;
    xWeight += 40;
  }
  if (scorePotensi !== null) {
    xSum += scorePotensi * 25;
    xWeight += 25;
  }
  const proasnPotensialPct =
    xWeight > 0 ? Math.round((xSum / xWeight) * 10) / 10 : scoreOverall;

  const kompetensiContrib =
    scoreMansoskul !== null ? Math.round((scoreMansoskul / 100) * 40 * 10) / 10 : null;
  const potensiContrib =
    scorePotensi !== null ? Math.round((scorePotensi / 100) * 25 * 10) / 10 : null;
  const proasnContribTotal =
    kompetensiContrib !== null || potensiContrib !== null
      ? Math.round(((kompetensiContrib ?? 0) + (potensiContrib ?? 0)) * 10) / 10
      : null;

  const talentAxisX = {
    kompetensiWeight: 40,
    potensiWeight: 25,
    kualifikasiWeight: 20,
    integritasWeight: 15,
    proasnShareWeight: 65,
    kompetensiPct: scoreMansoskul,
    potensiPct: scorePotensi,
    kompetensiContrib,
    potensiContrib,
    proasnContribTotal,
    proasnPotensialPct,
  };

  // 9-Box Talent Matrix calculation:
  // Sumbu X (Potensial) = proasnPotensialPct (Kompetensi 40% + Potensi 25% terukur dari ProASN).
  // Sumbu Y (Kinerja = Utama 60% + Penguat 40%) berasal dari Penilaian ASN di luar ProASN,
  // sehingga baseline server menggunakan predikat netral "Sesuai Ekspektasi" (perfTier = 1).
  let nineBoxPos: number | null = null;
  if (proasnPotensialPct !== null) {
    const potTier = proasnPotensialPct >= 75 ? 2 : proasnPotensialPct >= 55 ? 1 : 0; // 0=Rendah,1=Menengah,2=Tinggi
    const perfTier = 1; // Sesuai Ekspektasi (Penilaian Kinerja ASN di luar tes ProASN)
    const matrix: number[][] = [
      [1, 2, 4],
      [3, 6, 8],
      [5, 7, 9],
    ];
    nineBoxPos = matrix[perfTier][potTier];
  }

  // Potensi Psychogram facets (scale 1..5)
  const potensiPsychogram = Object.entries(potFacets).map(([key, f]) => {
    const pct = f.max > 0 ? Math.round((f.earned / f.max) * 1000) / 10 : null;
    const scale5 = pct !== null ? Math.round((1 + (pct / 100) * 4) * 10) / 10 : null;
    return { key, pct, scale5, count: f.count };
  });

  // 9 Mansoskul Competencies + Scale 1..4 (0.25 step) + Target Level Scale (MyASN /targetLevel)
  const maxTargetScale = Math.min(5, targetLvl * 1.05);
  const mansoskulDetails = Object.entries(MANSOSKUL_META).map(([key, meta]) => {
    const c = mansoskulComp[key];
    const pct = c.max > 0 ? Math.round((c.earned / c.max) * 1000) / 10 : null;
    const scale4 = pct !== null ? Math.round(((pct / 100) * 4) * 4) / 4 : null;
    const scaleTarget =
      pct !== null ? Math.min(5, Math.round(((pct / 100) * maxTargetScale) * 20) / 20) : null;
    const achievedLevel = pct !== null ? pctToLevel(pct) : null;
    const gap = achievedLevel !== null ? achievedLevel - targetLvl : null;
    return {
      key,
      label: meta.label,
      group: meta.group,
      pct,
      scale4,
      scaleTarget,
      achievedLevel,
      targetLevel: targetLvl,
      gap,
      count: c.count,
    };
  });

  const nonNullScale4 = mansoskulDetails.filter((m) => m.scale4 !== null);
  const answeredCompetencies = nonNullScale4.length;
  const nilaiKuantitatif =
    answeredCompetencies > 0
      ? Math.round(nonNullScale4.reduce((sum, m) => sum + (m.scale4 ?? 0), 0) * 100) / 100
      : null;
  const nonNullTarget = mansoskulDetails.filter((m) => m.scaleTarget !== null);
  const mansoskulNilaiCapaian =
    nonNullTarget.length > 0
      ? Math.round(nonNullTarget.reduce((sum, m) => sum + (m.scaleTarget ?? 0), 0) * 100) / 100
      : null;
  const mansoskulStandarTotal = answeredCompetencies * targetLvl;
  const mansoskulJpmPct =
    mansoskulNilaiCapaian !== null && mansoskulStandarTotal > 0
      ? Math.round((mansoskulNilaiCapaian / mansoskulStandarTotal) * 100)
      : null;
  const mansoskulSummary = {
    levelKompetensi:
      nilaiKuantitatif !== null && answeredCompetencies > 0
        ? Math.max(1, Math.min(4, Math.round(nilaiKuantitatif / answeredCompetencies)))
        : null,
    nilaiKuantitatif,
    maxKuantitatif: 36,
    answeredCompetencies,
    standarLevel: targetLvl,
    nilaiCapaian: mansoskulNilaiCapaian,
    standarTotal: mansoskulStandarTotal,
    jpmPercent: mansoskulJpmPct,
    jpmCategory: mansoskulJpmPct !== null ? jpmCategory(mansoskulJpmPct) : null,
  };

  // 8 Potensi Aspects Resmi BKN (scale 1..5 integer, total / 40)
  const facetPctMap = new Map(potensiPsychogram.map((p) => [p.key, p.pct]));
  const mansoPctMap = new Map(mansoskulDetails.map((m) => [m.key, m.pct]));
  const avgAvailable = (vals: Array<number | null | undefined>, fallback: number | null): number | null => {
    const nums = vals.filter((v): v is number => v !== null && v !== undefined);
    if (nums.length > 0) {
      return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
    }
    return fallback;
  };
  const pctToPotScale5 = (pct: number): number => {
    if (pct >= 88) return 5;
    if (pct >= 70) return 4;
    if (pct >= 52) return 3;
    if (pct >= 34) return 2;
    return 1;
  };
  const potensiAspectSources: Record<string, Array<number | null | undefined>> = {
    kemampuan_intelektual: [facetPctMap.get('figural_matriks'), facetPctMap.get('numerik'), facetPctMap.get('verbal')],
    kecerdasan_emosional: [facetPctMap.get('komparasi_angka'), mansoPctMap.get('integritas')],
    kesadaran_diri: [facetPctMap.get('verbal'), mansoPctMap.get('pengembangan_diri')],
    kemampuan_interpersonal: [facetPctMap.get('verbal'), mansoPctMap.get('komunikasi'), mansoPctMap.get('kerjasama')],
    motivasi_komitmen: [facetPctMap.get('komparasi_angka'), mansoPctMap.get('orientasi_hasil')],
    belajar_cepat: [facetPctMap.get('figural_pola'), facetPctMap.get('figural_rotasi')],
    menyelesaikan_permasalahan: [facetPctMap.get('numerik'), facetPctMap.get('figural_matriks')],
    berpikir_kritis_strategis: [facetPctMap.get('figural_matriks'), facetPctMap.get('figural_pola'), facetPctMap.get('verbal')],
  };

  const hasPotensiMeasured = secBuckets.potensi.count > 0 && scorePotensi !== null;
  const potensiAspects8 = POTENSI_ASPECTS_8.map((asp) => {
    if (!hasPotensiMeasured) {
      return { ...asp, score5: null, pct: null, measured: false };
    }
    const aspPct = avgAvailable(potensiAspectSources[asp.key] || [], scorePotensi);
    const score5 = aspPct !== null ? pctToPotScale5(aspPct) : null;
    return { ...asp, score5, pct: aspPct, measured: score5 !== null };
  });

  const potNilaiCapaian = hasPotensiMeasured
    ? potensiAspects8.reduce((sum, asp) => sum + (asp.score5 ?? 0), 0)
    : null;
  const potPersonJobFit =
    potNilaiCapaian !== null ? Math.round((potNilaiCapaian / 40) * 100) : null;
  const potensiSummary = {
    nilaiCapaian: potNilaiCapaian,
    maxCapaian: 40,
    personJobFit: potPersonJobFit,
    category:
      potNilaiCapaian === null ? null : potNilaiCapaian >= 32 ? 'Tinggi' : potNilaiCapaian >= 24 ? 'Menengah' : 'Rendah',
  };

  // 4 Literasi Digital Pillars (with official 0..5 integer scale & standar 3/aspek = 12)
  const literasiDetails = Object.entries(LITDIG_META).map(([key, label]) => {
    const p = litdigPillars[key];
    const pct = p.max > 0 ? Math.round((p.earned / p.max) * 1000) / 10 : null;
    const scale5 = pct !== null ? Math.round((pct / 100) * 5) : 0;
    return {
      key,
      label,
      pct,
      scale5,
      level: pct !== null ? litdigCategory(pct) : null,
      count: p.count,
    };
  });

  const hasLitdigMeasured = secBuckets.literasi_digital.count > 0;
  const litdigCapaian = hasLitdigMeasured
    ? literasiDetails.reduce((sum, l) => sum + l.scale5, 0)
    : null;
  const litdigJpmPct =
    litdigCapaian !== null ? Math.round((litdigCapaian / 12) * 100) : null;
  const literasiSummary = {
    nilaiCapaian: litdigCapaian,
    maxCapaian: 20,
    standarPerAspek: 3,
    standarTotal: 12,
    jpmPercent: litdigJpmPct,
    jpmCategory: litdigJpmPct !== null ? jpmCategory(litdigJpmPct) : null,
  };

  // Tripatha RIASEC + Jalur Karier
  const riasecTotalAnswers = Object.values(riasecCounts).reduce((a, b) => a + b, 0);
  const riasecProfile = tripathaAnsweredCount > 0 || riasecTotalAnswers > 0
    ? (() => {
        const dims = (['R', 'I', 'A', 'S', 'E', 'C'] as const).map((code) => {
          const chosen = riasecCounts[code];
          const shown = Math.max(1, riasecTotalShown[code]);
          const pct = Math.round((chosen / shown) * 1000) / 10;
          return { code, ...RIASEC_META[code], count: chosen, shown, pct };
        });
        const sorted = [...dims].sort((a, b) => b.pct - a.pct || b.count - a.count);
        const hollandCode = sorted.slice(0, 3).map((d) => d.code).join('');
        const jSum = Object.values(jalurCounts).reduce((a, b) => a + b, 0);
        const careerTracks = (['fungsional', 'struktural', 'strategis'] as const).map((tr) => ({
          track: tr,
          label: tr === 'fungsional' ? 'Jalur Fungsional (Spesialis)' : tr === 'struktural' ? 'Jalur Struktural (Manajerial)' : 'Jalur Strategis (Inovasi & Kebijakan)',
          count: jalurCounts[tr],
          pct: jSum > 0 ? Math.round((jalurCounts[tr] / jSum) * 1000) / 10 : 0,
        }));
        return {
          hollandCode,
          totalAnswered: Math.max(tripathaAnsweredCount, riasecTotalAnswers),
          dimensions: dims,
          topDimensions: sorted.slice(0, 3),
          careerTracks,
        };
      })()
    : null;

  // Talent DNA (Drive / Network / Action + Top 10 + Bottom 5)
  const talentEntries = Object.values(talentMap).map((t) => ({
    code: t.code,
    label: t.label,
    cluster: t.cluster,
    score: Math.round((t.sum / Math.max(1, t.count)) * 10) / 10,
    count: t.count,
  }));
  const talentDnaProfile = talentEntries.length > 0
    ? (() => {
        const sorted = [...talentEntries].sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
        const clusterAvg = (cl: string) => {
          const items = talentEntries.filter((x) => x.cluster === cl);
          if (!items.length) return 0;
          return Math.round((items.reduce((s, x) => s + x.score, 0) / items.length) * 10) / 10;
        };
        return {
          totalTalentsMeasured: talentEntries.length,
          clusters: {
            drive: clusterAvg('drive'),
            network: clusterAvg('network'),
            action: clusterAvg('action'),
          },
          top10: sorted.slice(0, 10),
          bottom5: [...sorted].reverse().slice(0, 5),
        };
      })()
    : null;

  // IDP Recommendations (gaps < 0 in Mansoskul or lowest Literasi/Potensi)
  const idpRecommendations: string[] = [];
  for (const m of mansoskulDetails) {
    if (m.gap !== null && m.gap < 0) {
      idpRecommendations.push(`Tingkatkan kompetensi ${m.label} (Level ${m.achievedLevel} -> target Level ${m.targetLevel}) melalui coaching kasus dan praktik delegasi terstruktur.`);
    }
  }
  for (const l of literasiDetails) {
    if (l.pct !== null && l.pct < 70) {
      idpRecommendations.push(`Ikuti penguatan ${l.label} (capaian ${l.pct}%) terutama penerapan SPBE dan pelindungan data pribadi.`);
    }
  }
  const hasMansoskulOrLitdig =
    mansoskulDetails.some((m) => m.count > 0) || literasiDetails.some((l) => l.count > 0);
  if (idpRecommendations.length === 0 && scoreOverall !== null) {
    if (hasMansoskulOrLitdig) {
      idpRecommendations.push('Seluruh indikator kompetensi telah memenuhi atau melampaui standar target; pertahankan melalui penugasan proyek lintas unit.');
    } else {
      idpRecommendations.push('Kerjakan subtes Mansoskul dan Literasi Digital untuk memetakan gap kompetensi dan rekomendasi IDP secara utuh.');
    }
  }

  const bknSummary = {
    potensiScale40:
      potensiSummary.nilaiCapaian !== null
        ? potensiSummary.nilaiCapaian
        : scorePotensi !== null
        ? Math.round((scorePotensi / 100) * 40 * 10) / 10
        : null,
    potensiCategory:
      potensiSummary.category ??
      (scorePotensi === null ? null : scorePotensi >= 75 ? 'Tinggi' : scorePotensi >= 58 ? 'Menengah' : 'Rendah'),
    mansoskulScale36: mansoskulSummary.nilaiKuantitatif,
    mansoskulCategory:
      scoreMansoskul === null
        ? null
        : scoreMansoskul >= 90
        ? 'Optimal'
        : scoreMansoskul >= 70
        ? 'Cukup Optimal'
        : 'Kurang Optimal',
    litdigScale12: scoreLiterasi !== null ? Math.round((scoreLiterasi / 100) * 12 * 10) / 10 : null,
    litdigCategory:
      scoreLiterasi === null
        ? null
        : scoreLiterasi >= 85
        ? 'Optimal'
        : scoreLiterasi >= 70
        ? 'Cukup Optimal'
        : 'Kurang Optimal',
  };

  return {
    scoreOverall,
    scorePotensi,
    scoreMansoskul,
    scoreLiterasi,
    jpmPercent,
    jpmCategory: jpmCat,
    nineBoxPos,
    nineBoxInfo: nineBoxPos ? NINE_BOX_RECOMMENDATIONS[nineBoxPos] : null,
    riasec: riasecProfile,
    talentDna: talentDnaProfile,
    detail: {
      targetLevel: targetLvl,
      jenjangTarget,
      scorableCounts: {
        potensi: secBuckets.potensi.count,
        mansoskul: secBuckets.mansoskul.count,
        literasi_digital: secBuckets.literasi_digital.count,
      },
      bknSummary,
      potensiPsychogram,
      potensiAspects8,
      potensiSummary,
      mansoskul: mansoskulDetails,
      mansoskulSummary,
      literasiDigital: literasiDetails,
      literasiSummary,
      talentAxisX,
      idpRecommendations,
    },
  };
}
