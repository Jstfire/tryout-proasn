// Shared attempt expiration, auto-finalize, and abandonment lifecycle rules.
// Pure TS (zero Node/Cloudflare-only APIs) so Worker routes, Durable Object,
// and browser OfflineEngine share identical timing and completion behavior.

import { computeMyAsnReport, type ScoredAnswerRow } from './scoring';

export type AttemptFinishReason =
  | 'manual'
  | 'subtest_complete'
  | 'auto_expired'
  | 'auto_abandoned'
  | 'admin_assigned'
  | 'offline_sync';

export const SIMULASI_SPARE_MS = 3 * 60 * 60 * 1000; // 3 hours spare from memilih Paket/mulai (152m active exam timer intact)
export const FLASHCARD_IDLE_MS = 30 * 60 * 1000; // 30 minutes idle since last activity
export const FLASHCARD_MAX_MS = 6 * 60 * 60 * 1000; // 6 hours hard cap from start
export const BLITZ_SPARE_MS = 30 * 60 * 1000; // 30 minutes hard spare from start (~11.5m active)
export const DRILL_MIN_SPARE_MS = 45 * 60 * 1000;
export const DRILL_EXTRA_SPARE_MS = 30 * 60 * 1000;
export const DRILL_MAX_SPARE_MS = 2 * 60 * 60 * 1000;
export const REVIEW_MIN_SPARE_MS = 45 * 60 * 1000;
export const REVIEW_EXTRA_SPARE_MS = 30 * 60 * 1000;
export const REVIEW_MAX_SPARE_MS = 2 * 60 * 60 * 1000;

export interface LifecycleQuestionLike {
  id: string;
  section_code: string;
  sub_category: string;
  competency_tag: string;
  question_type: string;
  option_weights_json: string | null;
}

export interface LifecycleSubtestLike {
  duration_sec: number;
  status: string;
  started_at: number | null;
  deadline_at?: number | null;
  completed_at: number | null;
}

export interface LifecycleItemLike {
  question_id: string;
  selected_canonical_key: string | null;
  is_correct: number | null;
  earned_score: number;
  max_score: number;
  earned_points: number;
  response_ms: number | null;
  served_at: number | null;
  expires_at: number | null;
  answered_at: number | null;
}

export interface LifecycleAttemptLike<
  S extends LifecycleSubtestLike = LifecycleSubtestLike,
  I extends LifecycleItemLike = LifecycleItemLike
> {
  id: string;
  user_id: string | null;
  mode: string;
  status: string;
  answered_count: number;
  correct_count: number;
  streak_best: number;
  points_total: number;
  score_overall: number | null;
  score_potensi: number | null;
  score_mansoskul: number | null;
  score_literasi: number | null;
  jpm_percent: number | null;
  jpm_category: string | null;
  nine_box_pos: number | null;
  riasec: ReturnType<typeof computeMyAsnReport>['riasec'] | null;
  talentDna: ReturnType<typeof computeMyAsnReport>['talentDna'] | null;
  detail: ReturnType<typeof computeMyAsnReport>['detail'] | null;
  integrity_status: string;
  xp_credited_at?: number | null;
  started_at: number;
  last_activity_at?: number | null;
  expires_at: number | null;
  finished_at: number | null;
  finish_reason?: AttemptFinishReason | null;
  subtests: S[];
  items: I[];
}

export function computeInitialAttemptExpiry(mode: string, startedAt: number, totalDurationSec: number): number {
  if (mode === 'simulasi_penuh') return startedAt + SIMULASI_SPARE_MS;
  if (mode === 'flashcard') return startedAt + FLASHCARD_IDLE_MS;
  if (mode === 'blitz_sprint') return startedAt + BLITZ_SPARE_MS;
  const rawDurMs = Math.max(0, totalDurationSec) * 1000;
  if (mode === 'subtes_drill') {
    return startedAt + Math.min(DRILL_MAX_SPARE_MS, Math.max(DRILL_MIN_SPARE_MS, rawDurMs + DRILL_EXTRA_SPARE_MS));
  }
  return startedAt + Math.min(REVIEW_MAX_SPARE_MS, Math.max(REVIEW_MIN_SPARE_MS, rawDurMs + REVIEW_EXTRA_SPARE_MS));
}

export function computeLastActivityAt(
  attempt: Pick<LifecycleAttemptLike, 'started_at' | 'last_activity_at' | 'subtests' | 'items'>
): number {
  let latest = attempt.started_at || 0;
  if (typeof attempt.last_activity_at === 'number' && attempt.last_activity_at > latest) {
    latest = attempt.last_activity_at;
  }
  for (const s of attempt.subtests || []) {
    if (typeof s.started_at === 'number' && s.started_at > latest) latest = s.started_at;
    if (typeof s.completed_at === 'number' && s.completed_at > latest) latest = s.completed_at;
  }
  for (const it of attempt.items || []) {
    if (typeof it.served_at === 'number' && it.served_at > latest) latest = it.served_at;
    if (typeof it.answered_at === 'number' && it.answered_at > latest) latest = it.answered_at;
  }
  return latest;
}

export function computeEffectiveAttemptExpiry(
  attempt: Pick<LifecycleAttemptLike, 'mode' | 'started_at' | 'last_activity_at' | 'expires_at' | 'subtests' | 'items'>
): number {
  if (attempt.mode === 'simulasi_penuh') {
    return attempt.expires_at ?? attempt.started_at + SIMULASI_SPARE_MS;
  }
  if (attempt.mode === 'flashcard') {
    const idleDeadline = computeLastActivityAt(attempt) + FLASHCARD_IDLE_MS;
    const hardCap = attempt.started_at + FLASHCARD_MAX_MS;
    return Math.min(hardCap, idleDeadline);
  }
  if (attempt.mode === 'blitz_sprint') {
    return attempt.expires_at ?? attempt.started_at + BLITZ_SPARE_MS;
  }
  if (typeof attempt.expires_at === 'number' && Number.isFinite(attempt.expires_at)) {
    return attempt.expires_at;
  }
  const totalDurSec = (attempt.subtests || []).reduce((acc, s) => acc + (s.duration_sec || 0), 0);
  return computeInitialAttemptExpiry(attempt.mode, attempt.started_at, totalDurSec);
}

export function isAttemptExpired(
  attempt: Pick<
    LifecycleAttemptLike,
    'status' | 'mode' | 'started_at' | 'last_activity_at' | 'expires_at' | 'subtests' | 'items'
  >,
  now = Date.now()
): boolean {
  if (attempt.status !== 'active') return false;
  return now >= computeEffectiveAttemptExpiry(attempt);
}

export function getExpiryAction(attempt: Pick<LifecycleAttemptLike, 'mode' | 'answered_count'>): 'finalize' | 'abandon' {
  if (attempt.mode === 'simulasi_penuh') return 'finalize';
  return (attempt.answered_count || 0) > 0 ? 'finalize' : 'abandon';
}

export function applyFinalizationToAttempt<
  Q extends LifecycleQuestionLike,
  A extends LifecycleAttemptLike
>(
  attempt: A,
  questionById: Map<string, Q>,
  jenjangTarget = 'Ahli Pertama',
  options?: {
    now?: number;
    finishedAt?: number;
    finishReason?: AttemptFinishReason;
  }
): { shouldCreditXp: boolean; xpGain: number; streakBest: number } {
  const now = options?.now ?? Date.now();
  const finishedAt = options?.finishedAt ?? now;
  const finishReason: AttemptFinishReason = options?.finishReason ?? 'manual';

  if (attempt.status === 'completed') {
    return { shouldCreditXp: false, xpGain: 0, streakBest: attempt.streak_best || 0 };
  }

  const isFlash = attempt.mode === 'flashcard';
  const effectiveNow = Math.max(now, finishedAt);
  const scoredRows: ScoredAnswerRow[] = [];

  for (const it of attempt.items) {
    if (
      isFlash &&
      !(it.answered_at !== null || (it.served_at !== null && it.expires_at !== null && it.expires_at < effectiveNow))
    ) {
      continue;
    }
    const q = questionById.get(it.question_id);
    if (!q) continue;
    scoredRows.push({
      question_id: q.id,
      section_code: q.section_code,
      sub_category: q.sub_category,
      competency_tag: q.competency_tag,
      question_type: q.question_type,
      selected_canonical_key: it.selected_canonical_key,
      option_weights_json: q.option_weights_json,
      is_correct: it.is_correct,
      earned_score: it.earned_score,
      max_score: it.max_score,
      response_ms: it.response_ms,
    });
  }

  const report = computeMyAsnReport(scoredRows, jenjangTarget);
  const ansCount = attempt.items.filter((i) => i.answered_at !== null).length;
  const corrCount = attempt.items.filter((i) => i.is_correct === 1).length;
  const ptsTotal = attempt.items.reduce((acc, i) => acc + (i.earned_points || 0), 0);

  for (const s of attempt.subtests) {
    if (finishReason === 'auto_expired') {
      if (s.status === 'active' || s.status === 'pending_intro' || s.status === 'locked') {
        s.status = 'expired';
        s.completed_at = s.completed_at ?? finishedAt;
      }
    } else if (s.status === 'active') {
      s.status = 'completed';
      s.completed_at = s.completed_at ?? finishedAt;
    }
  }

  attempt.status = 'completed';
  attempt.finish_reason = finishReason;
  attempt.answered_count = ansCount;
  attempt.correct_count = corrCount;
  attempt.points_total = ptsTotal;
  attempt.score_overall = report.scoreOverall;
  attempt.score_potensi = report.scorePotensi;
  attempt.score_mansoskul = report.scoreMansoskul;
  attempt.score_literasi = report.scoreLiterasi;
  attempt.jpm_percent = report.jpmPercent;
  attempt.jpm_category = report.jpmCategory;
  attempt.nine_box_pos = report.nineBoxPos;
  attempt.riasec = report.riasec;
  attempt.talentDna = report.talentDna;
  attempt.detail = report.detail;
  attempt.finished_at = finishedAt;

  const shouldCreditXp = Boolean(
    attempt.user_id && attempt.integrity_status !== 'flagged' && !attempt.xp_credited_at && ansCount > 0
  );
  const xpGain = shouldCreditXp ? Math.max(10, ptsTotal) : 0;
  if (shouldCreditXp) {
    attempt.xp_credited_at = now;
  }

  return {
    shouldCreditXp,
    xpGain,
    streakBest: attempt.streak_best || 0,
  };
}

export function applyAbandonmentToAttempt<A extends LifecycleAttemptLike>(
  attempt: A,
  finishedAt = Date.now(),
  finishReason: AttemptFinishReason = 'auto_abandoned'
): void {
  if (attempt.status !== 'active') return;
  attempt.status = 'abandoned';
  attempt.finish_reason = finishReason;
  attempt.finished_at = finishedAt;
  for (const s of attempt.subtests) {
    if (s.status === 'active' || s.status === 'pending_intro') {
      s.status = 'expired';
      s.completed_at = s.completed_at ?? finishedAt;
    }
  }
}
