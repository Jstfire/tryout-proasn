import type { DisplayOption, FiguralSpec } from './types';

export interface ReviewItem {
  questionId: string;
  itemOrder: number;
  subtestIdx?: number;
  subtestId?: string;
  subtestTitle?: string;
  subtestSortOrder?: number;
  sectionCode: string;
  subCategory: string;
  competencyTag?: string | null;
  questionType: string;
  stem: string;
  svgSpec: FiguralSpec | null;
  options: DisplayOption[];
  selectedDisplayKey: string | null;
  correctDisplayKey: string | null;
  answered?: boolean;
  isCorrect: boolean;
  earnedScore: number;
  maxScore: number;
  displayOptionWeights?: Record<string, number | string> | null;
  explanation: string;
}

export type ReviewStatusFilter = 'all' | 'wrong' | 'unanswered' | 'wrong_or_unanswered' | 'correct';

export type ReviewItemStatus = 'unanswered' | 'wrong' | 'correct' | 'profile';

const MANSOSKUL_LABELS: Record<string, string> = {
  integritas: 'Integritas',
  kerjasama: 'Kerjasama',
  komunikasi: 'Komunikasi',
  orientasi_hasil: 'Orientasi pada Hasil',
  pelayanan_publik: 'Pelayanan Publik',
  pengembangan_diri: 'Pengembangan Diri & Orla',
  mengelola_perubahan: 'Mengelola Perubahan',
  pengambilan_keputusan: 'Pengambilan Keputusan',
  perekat_bangsa: 'Perekat Bangsa',
};

const POTENSI_LABELS: Record<string, string> = {
  figural_matriks: 'Matriks Figural 3x3',
  numerik: 'Pola Angka & Numerik',
  komparasi_angka: 'Komparasi Angka Cepat',
  figural_rotasi: 'Figural Rotasi',
  figural_pola: 'Pola Visual',
  verbal: 'Verbal & Logika',
  penalaran: 'Penalaran',
};

const LITDIG_LABELS: Record<string, string> = {
  digital_skills: 'Digital Skills (Kecakapan)',
  digital_culture: 'Digital Culture (Budaya)',
  digital_ethics: 'Digital Ethics (Etika)',
  digital_safety: 'Digital Safety (Keamanan)',
};

const RIASEC_DIM_LABELS: Record<string, string> = {
  R: 'R - Realistic',
  I: 'I - Investigative',
  A: 'A - Artistic',
  S: 'S - Social',
  E: 'E - Enterprising',
  C: 'C - Conventional',
};

const JALUR_LABELS: Record<string, string> = {
  fungsional: 'Jalur Fungsional',
  struktural: 'Jalur Struktural',
  strategis: 'Jalur Strategis',
};

const TALENT_CLUSTER_LABELS: Record<string, string> = {
  talent_drive: 'Klaster Drive',
  talent_network: 'Klaster Network',
  talent_action: 'Klaster Action',
};

function toTitleFallback(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function classifyReviewStatus(item: {
  answered?: boolean;
  selectedDisplayKey?: string | null;
  questionType?: string;
  isCorrect?: boolean;
}): ReviewItemStatus {
  const isAnswered =
    typeof item.answered === 'boolean'
      ? item.answered
      : item.selectedDisplayKey !== null && item.selectedDisplayKey !== undefined;
  if (!isAnswered) return 'unanswered';
  if (item.questionType === 'riasec_pair' || item.questionType === 'likert_dna') return 'profile';
  return item.isCorrect ? 'correct' : 'wrong';
}

export function matchesStatusFilter(status: ReviewItemStatus, filter: ReviewStatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'wrong') return status === 'wrong';
  if (filter === 'unanswered') return status === 'unanswered';
  if (filter === 'wrong_or_unanswered') return status === 'wrong' || status === 'unanswered';
  return status === 'correct';
}

export function resolveCompetencyGroup(item: {
  sectionCode?: string;
  subCategory: string;
  competencyTag?: string | null;
}): { key: string; label: string; detailBadge?: string } {
  const subCat = item.subCategory || '';
  const tag = item.competencyTag || '';
  const sec = item.sectionCode || '';

  if (MANSOSKUL_LABELS[subCat]) {
    return { key: subCat, label: MANSOSKUL_LABELS[subCat] };
  }
  if (POTENSI_LABELS[subCat]) {
    return { key: subCat, label: POTENSI_LABELS[subCat] };
  }
  if (LITDIG_LABELS[subCat]) {
    return { key: subCat, label: LITDIG_LABELS[subCat] };
  }

  if (sec === 'tripatha' || subCat.startsWith('riasec_')) {
    const parts = tag.split(':');
    const dim = (parts[0] || '').toUpperCase();
    const track = (parts[1] || '').toLowerCase();
    if (RIASEC_DIM_LABELS[dim]) {
      return {
        key: `riasec_${dim}`,
        label: RIASEC_DIM_LABELS[dim],
        ...(JALUR_LABELS[track] ? { detailBadge: JALUR_LABELS[track] } : {}),
      };
    }
    return {
      key: subCat || 'tripatha',
      label: subCat ? toTitleFallback(subCat) : 'Tripatha Karier',
    };
  }

  if (sec === 'talent_dna' || subCat.startsWith('talent_')) {
    const parts = tag.split(':');
    const talentName = parts[2]?.trim();
    const clusterLabel = TALENT_CLUSTER_LABELS[subCat] || 'Talent DNA';
    return {
      key: subCat || 'talent_dna',
      label: clusterLabel,
      ...(talentName ? { detailBadge: talentName } : {}),
    };
  }

  const key = subCat || tag || 'umum';
  return {
    key,
    label: toTitleFallback(key),
  };
}

export function shortSubtestLabel(title: string, subtestId: string): string {
  const src = title || subtestId;
  const idx = src.indexOf(':');
  return idx > 0 ? src.slice(0, idx).trim() : src;
}
