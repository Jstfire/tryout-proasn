export interface SubtestTimingMeta {
  id: string;
  question_count: number;
  duration_sec: number;
}

export const DEFAULT_FLASHCARD_FALLBACK_SEC = 20;

export const BLITZ_SPRINT_SUBTESTS: ReadonlyArray<{ id: string; count: number }> = [
  { id: 'pot_tes1_matriks', count: 5 },
  { id: 'pot_tes3_komparasi', count: 5 },
  { id: 'pot_tes2_numerik', count: 5 },
  { id: 'mansoskul_manajerial', count: 5 },
  { id: 'litdig_safety', count: 5 },
];

export function getExactSubtestPerQuestionSec(st: SubtestTimingMeta | undefined): number {
  if (!st || st.question_count <= 0 || st.duration_sec <= 0) return DEFAULT_FLASHCARD_FALLBACK_SEC;
  return st.duration_sec / st.question_count;
}

export function getFlashcardCardDurationSec(st: SubtestTimingMeta | undefined): number {
  if (!st || st.question_count <= 0 || st.duration_sec <= 0) return DEFAULT_FLASHCARD_FALLBACK_SEC;
  return Math.max(5, Math.round(st.duration_sec / st.question_count));
}

export function computeQuestionsProportionalDurationSec(
  questions: ReadonlyArray<{ subtest_id: string }>,
  subtestById: ReadonlyMap<string, SubtestTimingMeta>,
  minSec = 10
): number {
  if (questions.length === 0) return minSec;
  let total = 0;
  for (const q of questions) {
    total += getExactSubtestPerQuestionSec(subtestById.get(q.subtest_id));
  }
  return Math.max(minSec, Math.round(total));
}

export function computeFlashcardSpeedBonus(elapsedMs: number, cardDurationSec: number): number {
  const budgetMs = Math.max(1000, cardDurationSec * 1000);
  const clamped = Math.min(Math.max(0, elapsedMs), budgetMs);
  return Math.max(0, Math.round(((budgetMs - clamped) / budgetMs) * 50));
}

export function getFlashcardUrgencyThresholds(cardDurationSec: number): {
  urgentSec: number;
  criticalSec: number;
} {
  if (cardDurationSec <= 6) return { urgentSec: 2, criticalSec: 1 };
  if (cardDurationSec <= 12) return { urgentSec: 3, criticalSec: 2 };
  if (cardDurationSec <= 20) return { urgentSec: 5, criticalSec: 3 };
  return { urgentSec: 7, criticalSec: 4 };
}
