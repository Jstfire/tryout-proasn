import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppVariables, AttemptRow, Env, QuestionRow, UserRow } from '../types';
import { getQuestionBank, type QuestionBankCache } from '../lib/question_cache';
import {
  GUEST_TOKEN_REGEX,
  generateRandomGuestName,
  resolveGuestDisplayName,
  sanitizeGuestName,
} from '../lib/guest';
import {
  SESSION_MAX_AGE_SEC,
  checkRateLimit,
  isHttpsRequest,
  parseCookies,
  randomId,
  serializeCookie,
  sha256Hex,
} from '../lib/security';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';
import {
  FLASHCARD_IDLE_MS,
  FLASHCARD_MAX_MS,
  applyAbandonmentToAttempt,
  applyFinalizationToAttempt,
  computeEffectiveAttemptExpiry,
  computeInitialAttemptExpiry,
  getExpiryAction,
  isAttemptExpired,
  type AttemptFinishReason,
} from '../lib/attempt_lifecycle';
import {
  BLITZ_SPRINT_SUBTESTS,
  computeFlashcardSpeedBonus,
  computeQuestionsProportionalDurationSec,
  getFlashcardCardDurationSec,
} from '../lib/mode_timing';
import { isSuperadmin } from '../lib/roles';
import { sanitizeUser } from './auth';
import {
  storeRpc,
  type StoredAttempt,
  type StoredAttemptItem,
  type StoredSubtest,
  type UserProgressMap,
} from '../store_do';

export const examRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const GRACE_MS = 2500;

const StartSchema = z.object({
  mode: z.enum(['simulasi_penuh', 'flashcard', 'subtes_drill', 'blitz_sprint', 'review_salah']),
  setId: z.enum(['set_1', 'set_2', 'set_3', 'set_4', 'set_5']).optional(),
  sectionOrSubtest: z.string().max(40).optional(),
  questionCount: z.number().int().min(5).max(621).optional(),
  guestName: z.string().max(60).optional(),
});

const AnswerSchema = z.object({
  itemId: z.string().trim().min(1).max(128),
  selectedDisplayKey: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['A', 'B', 'C', 'D', 'E', 'F'])),
  sliderValue: z.preprocess(
    (v) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return undefined;
      return Math.min(100, Math.max(0, Math.round(n)));
    },
    z.number().int().min(0).max(100).optional()
  ),
  responseMs: z.preprocess(
    (v) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return undefined;
      return Math.min(3_600_000, Math.max(0, Math.round(n)));
    },
    z.number().int().min(0).max(3_600_000).optional()
  ),
});

const IntegritySchema = z.object({
  eventType: z.enum(['tab_switch', 'window_blur', 'copy_attempt', 'devtools_shortcut', 'fullscreen_exit']),
  detail: z.string().max(200).optional(),
});

const BookmarkSchema = z.object({
  questionId: z.string().min(4).max(64),
});

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  if (copy.length <= 1) return copy;
  const rand = new Uint32Array(copy.length);
  crypto.getRandomValues(rand);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildSequentialFlashcardSubtests(
  bank: QuestionBankCache,
  filter: string,
  seenIds: Set<string>,
  desiredCount: number
): Array<{
  subtestId: string;
  sectionCode: string;
  title: string;
  isScorable: number;
  durationSec: number;
  questions: QuestionRow[];
}> {
  let targetSubtests = bank.subtests;
  if (filter === 'scorable') {
    targetSubtests = bank.subtests.filter((s) => s.is_scorable === 1);
  } else if (['potensi', 'mansoskul', 'literasi_digital', 'tripatha', 'talent_dna'].includes(filter)) {
    targetSubtests = bank.subtests.filter((s) => s.section_code === filter);
  } else if (filter !== 'all') {
    const single = bank.subtests.find((s) => s.id === filter);
    targetSubtests = single ? [single] : [];
  }

  const usedInSession = new Set<string>();
  let remaining = Math.max(0, desiredCount);
  const result: Array<{
    subtestId: string;
    sectionCode: string;
    title: string;
    isScorable: number;
    durationSec: number;
    questions: QuestionRow[];
  }> = [];

  for (const st of targetSubtests) {
    if (remaining <= 0) break;
    const rawPool = (bank.bySubtest.get(st.id) || []).filter((q) => !usedInSession.has(q.id));
    const shuffled = shuffleArray(rawPool);
    const unseen = shuffled.filter((q) => !seenIds.has(q.id));
    const seen = shuffled.filter((q) => seenIds.has(q.id));
    const ordered = [...unseen, ...seen];
    const takeLimit =
      targetSubtests.length === 1
        ? Math.min(remaining, ordered.length)
        : Math.min(st.question_count, remaining, ordered.length);
    const picked = ordered.slice(0, takeLimit);
    if (picked.length === 0) continue;
    for (const q of picked) usedInSession.add(q.id);
    remaining -= picked.length;
    result.push({
      subtestId: st.id,
      sectionCode: st.section_code,
      title: st.title,
      isScorable: st.is_scorable,
      durationSec: picked.length * getFlashcardCardDurationSec(st),
      questions: picked,
    });
  }

  return result;
}

function syncFlashcardSubtestState(attempt: StoredAttempt, now: number): boolean {
  const curItem = attempt.items[attempt.current_item_idx];
  if (!curItem) return false;
  if (attempt.current_subtest_idx === curItem.subtest_idx) return false;
  for (const s of attempt.subtests) {
    if (s.subtest_idx < curItem.subtest_idx && s.status !== 'completed') {
      s.status = 'completed';
      s.completed_at = s.completed_at ?? now;
    } else if (s.subtest_idx === curItem.subtest_idx) {
      s.status = 'active';
      s.started_at = s.started_at ?? now;
    }
  }
  attempt.current_subtest_idx = curItem.subtest_idx;
  return true;
}

function buildOptionShuffle(q: QuestionRow): { optionMap: Record<string, string> } {
  const rawOpts = JSON.parse(q.options_json) as Array<{ key: string; text: string; svgSpec?: unknown }>;
  if (q.question_type === 'riasec_pair' || q.question_type === 'likert_dna') {
    const map: Record<string, string> = {};
    for (const o of rawOpts) map[o.key] = o.key;
    return { optionMap: map };
  }
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const shuffled = shuffleArray(rawOpts);
  const map: Record<string, string> = {};
  shuffled.forEach((o, idx) => {
    map[letters[idx]] = o.key;
  });
  return { optionMap: map };
}

function reconstructDisplayOptions(
  q: QuestionRow,
  optionMapJson: string
): Array<{ key: string; text: string; svgSpec?: unknown }> {
  const rawOpts = JSON.parse(q.options_json) as Array<{ key: string; text: string; svgSpec?: unknown }>;
  const map = JSON.parse(optionMapJson) as Record<string, string>;
  const byCanon = new Map(rawOpts.map((o) => [o.key, o]));
  return Object.entries(map).map(([dispKey, canonKey]) => {
    const orig = byCanon.get(canonKey) ?? rawOpts[0];
    return {
      key: dispKey,
      text: orig.svgSpec ? `Gambar ${dispKey}` : orig.text,
      ...(orig.svgSpec ? { svgSpec: orig.svgSpec } : {}),
    };
  });
}

function buildItemFeedback(q: QuestionRow, it: StoredAttemptItem, streakCurrent: number) {
  if (!it.answered_at) return null;
  const optionMap = JSON.parse(it.option_map_json) as Record<string, string>;
  let correctDisplayKey: string | null = null;
  for (const [dk, ck] of Object.entries(optionMap)) {
    if (ck === q.correct_option) correctDisplayKey = dk;
  }
  const rawOpts = JSON.parse(q.options_json) as Array<{ key: string; text: string; svgSpec?: unknown }>;
  const byCanon = new Map(rawOpts.map((o) => [o.key, o]));
  const selectedText = it.selected_canonical_key
    ? byCanon.get(it.selected_canonical_key)?.text ?? it.selected_display_key
    : it.selected_display_key;
  const correctText = q.correct_option
    ? byCanon.get(q.correct_option)?.text ?? correctDisplayKey
    : null;

  let displayOptionWeights: Record<string, number | string> | null = null;
  if (q.option_weights_json) {
    const rawW = JSON.parse(q.option_weights_json) as Record<string, number | string>;
    displayOptionWeights = {};
    for (const [dk, ck] of Object.entries(optionMap)) {
      if (rawW[ck] !== undefined) displayOptionWeights[dk] = rawW[ck];
    }
  }

  return {
    isCorrect: it.is_correct === 1,
    isProfileItem: it.is_correct === null,
    selectedDisplayKey: it.selected_display_key || '-',
    selectedText,
    correctDisplayKey,
    correctText,
    earnedScore: it.earned_score,
    maxScore: it.max_score,
    displayOptionWeights,
    earnedPoints: it.earned_points,
    streakCurrent,
    explanation: q.explanation,
  };
}

export function serializeIntegrityEvents(events: StoredAttempt['integrity_events'] | undefined) {
  return (events || []).slice(-50).map((ev) => ({
    id: ev.id,
    eventType: ev.event_type,
    detail: ev.detail ?? null,
    createdAt: ev.created_at,
  }));
}

async function resolveOwnerCondition(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  createGuestIfMissing = false
): Promise<{ userId: string | null; guestTokenHash: string | null; rawGuestToken: string | null }> {
  const auth = c.get('auth');
  if (auth.user) return { userId: auth.user.id, guestTokenHash: null, rawGuestToken: null };
  if (auth.guestTokenHash && auth.rawGuestToken) {
    const cookies = parseCookies(c.req.header('cookie'));
    if (!cookies['tryout_guest']) {
      c.header(
        'Set-Cookie',
        serializeCookie('tryout_guest', auth.rawGuestToken, {
          maxAge: SESSION_MAX_AGE_SEC,
          httpOnly: true,
          secure: isHttpsRequest(c.req.raw),
          sameSite: 'Lax',
        }),
        { append: true }
      );
    }
    return { userId: null, guestTokenHash: auth.guestTokenHash, rawGuestToken: auth.rawGuestToken };
  }
  if (!createGuestIfMissing) return { userId: null, guestTokenHash: null, rawGuestToken: null };

  const rawGuest = `gst_${randomId(24)}`;
  const guestHash = await sha256Hex(rawGuest);
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_guest', rawGuest, {
      maxAge: SESSION_MAX_AGE_SEC,
      httpOnly: true,
      secure: isHttpsRequest(c.req.raw),
      sameSite: 'Lax',
    }),
    { append: true }
  );
  return { userId: null, guestTokenHash: guestHash, rawGuestToken: rawGuest };
}

async function collectGuestTokenHashes(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  rawTokens?: string[]
): Promise<string[]> {
  const auth = c.get('auth');
  const hashes = new Set<string>();
  if (auth.guestTokenHash) hashes.add(auth.guestTokenHash);
  const cookies = parseCookies(c.req.header('cookie'));
  if (cookies['tryout_guest']) {
    hashes.add(await sha256Hex(cookies['tryout_guest']));
  }
  for (const tok of (rawTokens || []).slice(0, 20)) {
    if (typeof tok === 'string' && GUEST_TOKEN_REGEX.test(tok.trim())) {
      hashes.add(await sha256Hex(tok.trim()));
    }
  }
  return Array.from(hashes).slice(0, 30);
}

function toGuestSummaryPayload(a: StoredAttempt) {
  return {
    id: a.id,
    mode: a.mode,
    setId: a.set_id,
    subtestFilter: a.subtest_filter,
    status: a.status,
    guestName: resolveGuestDisplayName(a.guest_name, a.guest_token_hash || a.id),
    scoreOverall: a.score_overall,
    pointsTotal: a.points_total,
    answeredCount: a.answered_count,
    correctCount: a.correct_count,
    totalQuestions: a.total_questions,
    integrityStatus: a.integrity_status,
    violationCount: a.violation_count || 0,
    finishReason: a.finish_reason ?? null,
    startedAt: a.started_at,
    expiresAt: a.expires_at ?? computeEffectiveAttemptExpiry(a),
    finishedAt: a.finished_at,
  };
}

async function loadD1AttemptFallback(env: Env, attemptId: string): Promise<StoredAttempt | null> {
  try {
    const row = await env.DB.prepare('SELECT * FROM attempts WHERE id = ? LIMIT 1')
      .bind(attemptId)
      .first<AttemptRow>();
    if (!row) return null;

    const [subRes, itemRes, evRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM attempt_subtests WHERE attempt_id = ? ORDER BY subtest_idx ASC')
        .bind(attemptId)
        .all<StoredSubtest>(),
      env.DB.prepare('SELECT * FROM attempt_items WHERE attempt_id = ? ORDER BY subtest_idx ASC, item_order ASC')
        .bind(attemptId)
        .all<StoredAttemptItem>(),
      env.DB.prepare('SELECT id, event_type, detail, created_at FROM integrity_events WHERE attempt_id = ? ORDER BY created_at ASC')
        .bind(attemptId)
        .all<{ id: string; event_type: string; detail: string | null; created_at: number }>(),
    ]);

    return {
      id: row.id,
      user_id: row.user_id,
      guest_token_hash: row.guest_token_hash,
      guest_name: null,
      mode: row.mode,
      set_id: row.set_id,
      subtest_filter: row.subtest_filter,
      status: row.status,
      session_nonce: row.session_nonce,
      current_subtest_idx: row.current_subtest_idx,
      current_item_idx: row.current_item_idx,
      view_phase: 'ujian',
      total_questions: row.total_questions,
      answered_count: row.answered_count,
      correct_count: row.correct_count,
      streak_current: row.streak_current,
      streak_best: row.streak_best,
      points_total: row.points_total,
      score_overall: row.score_overall,
      score_potensi: row.score_potensi,
      score_mansoskul: row.score_mansoskul,
      score_literasi: row.score_literasi,
      jpm_percent: row.jpm_percent,
      jpm_category: row.jpm_category,
      nine_box_pos: row.nine_box_pos,
      riasec: row.riasec_json ? JSON.parse(row.riasec_json) : null,
      talentDna: row.talent_dna_json ? JSON.parse(row.talent_dna_json) : null,
      detail: row.detail_report_json ? JSON.parse(row.detail_report_json) : null,
      violation_count: row.violation_count || 0,
      integrity_status: row.integrity_status || 'clean',
      integrity_events: evRes.results || [],
      started_at: row.started_at,
      expires_at: row.expires_at,
      finished_at: row.finished_at,
      subtests: subRes.results || [],
      items: itemRes.results || [],
    };
  } catch {
    return null;
  }
}

async function loadOwnedAttempt(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  attemptId: string,
  requireNonce = false,
  allowSuperadminRead = false
): Promise<StoredAttempt | Response> {
  const auth = c.get('auth');
  let { attempt } = await storeRpc<{ attempt: StoredAttempt | null }>(c.env, 'getAttempt', { id: attemptId });
  if (!attempt && !requireNonce) {
    attempt = await loadD1AttemptFallback(c.env, attemptId);
  }
  if (!attempt) return c.json({ ok: false, error: 'Sesi tryout tidak ditemukan atau sudah kadaluarsa.' }, 404);

  const isUserOwner = Boolean(auth.user && attempt.user_id && attempt.user_id === auth.user.id);
  const isGuestOwner = Boolean(
    !attempt.user_id && auth.guestTokenHash && attempt.guest_token_hash === auth.guestTokenHash
  );
  const isSuperadminReader = Boolean(allowSuperadminRead && isSuperadmin(auth.user));
  if (!isUserOwner && !isGuestOwner && !isSuperadminReader) {
    return c.json({ ok: false, error: 'Akses ditolak: sesi ini bukan milik Anda' }, 403);
  }

  if (requireNonce) {
    const nonce = c.req.header('x-attempt-nonce');
    if (!nonce || nonce !== attempt.session_nonce) {
      return c.json({ ok: false, error: 'Session nonce tidak valid atau kadaluarsa', code: 'INVALID_NONCE' }, 409);
    }
  }
  return attempt;
}

export async function finalizeAttempt(
  env: Env,
  bank: QuestionBankCache,
  attempt: StoredAttempt,
  options?: { finishedAt?: number; finishReason?: AttemptFinishReason }
): Promise<StoredAttempt> {
  if (attempt.status === 'completed') return attempt;
  const now = Date.now();
  let jenjang = 'Ahli Pertama';
  if (attempt.user_id) {
    const { user } = await storeRpc<{ user: { jenjang_target?: string } | null }>(env, 'getUserById', {
      id: attempt.user_id,
    });
    if (user?.jenjang_target) jenjang = user.jenjang_target;
  }

  const { shouldCreditXp, xpGain, streakBest } = applyFinalizationToAttempt(attempt, bank.byId, jenjang, {
    now,
    finishedAt: options?.finishedAt ?? now,
    finishReason: options?.finishReason ?? 'manual',
  });

  await storeRpc(env, 'saveAttempt', { attempt });

  if (shouldCreditXp && xpGain > 0 && attempt.user_id) {
    await storeRpc(env, 'addUserXpAndStreak', {
      userId: attempt.user_id,
      xpGain,
      streakBest,
      updatedAt: now,
    }).catch(() => {});
  }

  return attempt;
}

async function syncAttemptTimers(env: Env, bank: QuestionBankCache, attempt: StoredAttempt): Promise<StoredAttempt> {
  if (attempt.status !== 'active') return attempt;

  const now = Date.now();
  if (isAttemptExpired(attempt, now)) {
    const finishedAt = Math.min(now, computeEffectiveAttemptExpiry(attempt));
    if (getExpiryAction(attempt) === 'finalize') {
      return finalizeAttempt(env, bank, attempt, {
        finishedAt,
        finishReason: 'auto_expired',
      });
    }
    applyAbandonmentToAttempt(attempt, finishedAt, 'auto_abandoned');
    await storeRpc(env, 'saveAttempt', { attempt });
    return attempt;
  }

  if (attempt.mode !== 'simulasi_penuh' && attempt.mode !== 'blitz_sprint' && attempt.mode !== 'subtes_drill' && attempt.mode !== 'review_salah') {
    return attempt;
  }

  const curSub = attempt.subtests[attempt.current_subtest_idx];
  if (!curSub) {
    return finalizeAttempt(env, bank, attempt, { finishReason: 'subtest_complete' });
  }

  if (curSub.status === 'active' && curSub.deadline_at && now > curSub.deadline_at + GRACE_MS) {
    curSub.status = 'expired';
    curSub.completed_at = curSub.deadline_at;

    const nextIdx = attempt.current_subtest_idx + 1;
    const nextSub = attempt.subtests[nextIdx];
    if (!nextSub) {
      attempt.current_subtest_idx = attempt.subtests.length;
      return finalizeAttempt(env, bank, attempt, { finishReason: 'subtest_complete' });
    }

    attempt.current_subtest_idx = nextIdx;
    if (attempt.mode === 'simulasi_penuh') {
      // Official BKN flow: expired subtest returns user to Daftar Tes; next subtest stays pending_intro until clicked!
      nextSub.status = 'pending_intro';
      nextSub.started_at = null;
      nextSub.deadline_at = null;
      attempt.view_phase = 'daftar_tes';
    } else {
      nextSub.status = 'active';
      nextSub.started_at = now;
      nextSub.deadline_at = now + nextSub.duration_sec * 1000;
      attempt.view_phase = 'ujian';
    }
    await storeRpc(env, 'saveAttempt', { attempt });
  }

  return attempt;
}

examRoutes.get('/sets', async (c) => {
  const bank = await getQuestionBank(c.env.DB);
  const auth = c.get('auth');

  if (auth.user) {
    await storeRpc(c.env, 'sweepExpiredAttempts', { userId: auth.user.id }).catch(() => {});
  } else if (auth.guestTokenHash) {
    await storeRpc(c.env, 'sweepExpiredAttempts', { guestTokenHashes: [auth.guestTokenHash] }).catch(() => {});
  }

  const userSetStats: Record<string, { attempts: number; bestScore: number | null }> = {};
  let weakCount = 0;
  let activeAttempts: any[] = [];

  if (auth.user) {
    const [{ attempts }, { progress }] = await Promise.all([
      storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listUserAttempts', { userId: auth.user.id }),
      storeRpc<{ progress: UserProgressMap }>(c.env, 'getUserProgress', { userId: auth.user.id }),
    ]);
    const weakSet = new Set<string>();
    for (const [qid, entry] of Object.entries(progress)) {
      if (entry.wrong > 0 || entry.bm === 1) weakSet.add(qid);
    }
    for (const a of attempts) {
      if (a.mode === 'simulasi_penuh' && a.status === 'completed' && a.set_id) {
        const cur = userSetStats[a.set_id] || { attempts: 0, bestScore: null };
        cur.attempts += 1;
        if (a.score_overall !== null) {
          cur.bestScore = cur.bestScore === null ? a.score_overall : Math.max(cur.bestScore, a.score_overall);
        }
        userSetStats[a.set_id] = cur;
      }
      if (a.status === 'completed') {
        for (const it of a.items || []) {
          if (it.answered_at !== null && it.is_correct === 0) {
            weakSet.add(it.question_id);
          }
        }
      }
    }
    weakCount = weakSet.size;

    // Merge legacy D1 stats for pre-DO accounts if DO had none yet
    try {
      const st = await c.env.DB.prepare(
        `SELECT set_id, COUNT(*) as cnt, MAX(score_overall) as best
         FROM attempts WHERE user_id = ? AND mode = 'simulasi_penuh' AND status = 'completed'
         GROUP BY set_id`
      )
        .bind(auth.user.id)
        .all<{ set_id: string; cnt: number; best: number | null }>();
      for (const r of st.results) {
        const cur = userSetStats[r.set_id] || { attempts: 0, bestScore: null };
        cur.attempts = Math.max(cur.attempts, r.cnt);
        if (r.best !== null) {
          cur.bestScore = cur.bestScore === null ? r.best : Math.max(cur.bestScore, r.best);
        }
        userSetStats[r.set_id] = cur;
      }
    } catch {
      // ignore D1 error
    }
  } else if (auth.guestTokenHash) {
    const { attempts } = await storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listGuestAttemptsByHashes', {
      guestTokenHashes: [auth.guestTokenHash],
    });
    const weakSet = new Set<string>();
    for (const a of attempts) {
      if (a.mode === 'simulasi_penuh' && a.status === 'completed' && a.set_id) {
        const cur = userSetStats[a.set_id] || { attempts: 0, bestScore: null };
        cur.attempts += 1;
        if (a.score_overall !== null) {
          cur.bestScore = cur.bestScore === null ? a.score_overall : Math.max(cur.bestScore, a.score_overall);
        }
        userSetStats[a.set_id] = cur;
      }
      if (a.status === 'completed') {
        for (const it of a.items || []) {
          if (it.answered_at !== null && it.is_correct === 0) {
            weakSet.add(it.question_id);
          }
        }
      }
    }
    weakCount = weakSet.size;
  }

  if (auth.user || auth.guestTokenHash) {
    const activeListRes = await storeRpc<{ attempts?: any[] }>(c.env, 'listActiveAttemptsForOwner', {
      userId: auth.user?.id || null,
      guestTokenHash: auth.user ? null : auth.guestTokenHash,
    }).catch(() => ({ attempts: [] }));
    activeAttempts = activeListRes.attempts || [];
  }

  return c.json({
    ok: true,
    sets: bank.sets,
    subtests: bank.subtests,
    userSetStats,
    weakSpotCount: weakCount,
    activeAttempts,
  });
});

// Direct Pembahasan (Study Mode) - locked only while user has an active Simulasi Penuh on that Set
examRoutes.get('/sets/:setId/pembahasan', async (c) => {
  const setId = c.req.param('setId');
  if (!/^set_[1-5]$/.test(setId)) {
    return c.json({ ok: false, error: 'Paket soal tidak ditemukan' }, 404);
  }

  const auth = c.get('auth');
  if (auth.user) {
    await storeRpc(c.env, 'sweepExpiredAttempts', { userId: auth.user.id }).catch(() => {});
  } else if (auth.guestTokenHash) {
    await storeRpc(c.env, 'sweepExpiredAttempts', { guestTokenHashes: [auth.guestTokenHash] }).catch(() => {});
  }
  const activeRes = await storeRpc<{ activeAttemptId: string | null }>(c.env, 'findActiveAttempt', {
    userId: auth.user?.id || null,
    guestTokenHash: auth.user ? null : auth.guestTokenHash,
    mode: 'simulasi_penuh',
    setId,
  });
  if (activeRes.activeAttemptId) {
    return c.json(
      {
        ok: false,
        error: 'Pembahasan Langsung dikunci sementara karena Anda sedang mengerjakan Simulasi Penuh paket ini.',
        code: 'ACTIVE_EXAM_BLOCK',
        activeAttemptId: activeRes.activeAttemptId,
      },
      403
    );
  }

  const bank = await getQuestionBank(c.env.DB);
  const examSet = bank.sets.find((s) => s.id === setId);
  if (!examSet) return c.json({ ok: false, error: 'Paket soal tidak ditemukan' }, 404);

  const requestedSub = c.req.query('subtestId') || bank.subtests[0]?.id || 'pot_tes1_matriks';
  const activeSub = bank.subtests.find((s) => s.id === requestedSub) || bank.subtests[0];
  const qList = (bank.bySet.get(setId) || []).filter((q) => q.subtest_id === activeSub.id);

  return c.json({
    ok: true,
    set: examSet,
    subtests: bank.subtests,
    activeSubtest: activeSub,
    questions: qList.map((q) => ({
      id: q.id,
      orderInSubtest: q.order_in_subtest,
      subCategory: q.sub_category,
      competencyTag: q.competency_tag,
      questionType: q.question_type,
      stem: q.stem,
      svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
      options: JSON.parse(q.options_json),
      correctOption: q.correct_option,
      optionWeights: q.option_weights_json ? JSON.parse(q.option_weights_json) : null,
      explanation: q.explanation,
      sourceRef: q.source_ref,
    })),
  });
});

// Full offline bank bundle for PWA installation & offline play (anti-cheat blocked during active online Simulasi Penuh)
examRoutes.get('/offline-bank', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `offline_bank:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak permintaan sinkronisasi offline. Coba lagi sebentar.' }, 429);
  }

  const auth = c.get('auth');
  if (auth.user || auth.guestTokenHash) {
    await storeRpc(c.env, 'sweepExpiredAttempts', {
      userId: auth.user?.id || null,
      guestTokenHashes: !auth.user && auth.guestTokenHash ? [auth.guestTokenHash] : undefined,
    }).catch(() => {});
    const activeRes = await storeRpc<{ activeAttemptId: string | null }>(c.env, 'findActiveAttempt', {
      userId: auth.user?.id || null,
      guestTokenHash: auth.user ? null : auth.guestTokenHash,
      mode: 'simulasi_penuh',
      setId: null,
    });
    if (activeRes.activeAttemptId) {
      return c.json(
        {
          ok: false,
          error: 'Unduh paket offline dikunci sementara karena Anda sedang mengerjakan Simulasi Penuh online.',
          code: 'ACTIVE_EXAM_BLOCK',
          activeAttemptId: activeRes.activeAttemptId,
        },
        403
      );
    }
  }

  const bank = await getQuestionBank(c.env.DB);
  c.header('Cache-Control', 'public, max-age=3600');
  return c.json({
    ok: true,
    version: '2026-12-04-v1',
    totalQuestions: bank.questions.length,
    sets: bank.sets,
    subtests: bank.subtests,
    questions: bank.questions,
  });
});

examRoutes.post('/attempts/start', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `start:${ip}`, 60, 10 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak sesi dimulai. Coba lagi sebentar.' }, 429);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Payload tidak valid' }, 400);
  }

  const parsed = StartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Parameter tidak valid' }, 400);
  }

  const { mode, setId, sectionOrSubtest, questionCount, guestName } = parsed.data;
  const owner = await resolveOwnerCondition(c, true);
  const resolvedGuestName = owner.userId
    ? null
    : sanitizeGuestName(guestName) || generateRandomGuestName();
  const bank = await getQuestionBank(c.env.DB);
  const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
  const now = Date.now();
  const attemptId = `att_${randomId(10)}`;
  const sessionNonce = randomId(16);

  const selectedSubtests: Array<{
    subtestId: string;
    sectionCode: string;
    title: string;
    isScorable: number;
    durationSec: number;
    questions: QuestionRow[];
  }> = [];

  if (mode === 'simulasi_penuh') {
    const chosenSet = setId || 'set_1';
    const setQuestions = bank.bySet.get(chosenSet) || [];
    const bySub = new Map<string, QuestionRow[]>();
    for (const q of setQuestions) {
      let arr = bySub.get(q.subtest_id);
      if (!arr) {
        arr = [];
        bySub.set(q.subtest_id, arr);
      }
      arr.push(q);
    }
    for (const st of bank.subtests) {
      selectedSubtests.push({
        subtestId: st.id,
        sectionCode: st.section_code,
        title: st.title,
        isScorable: st.is_scorable,
        durationSec: st.duration_sec,
        questions: shuffleArray(bySub.get(st.id) ?? []),
      });
    }
  } else if (mode === 'flashcard') {
    const filter = sectionOrSubtest || 'all';
    const defaultCount = filter === 'all' ? 621 : filter === 'scorable' ? 363 : 621;
    const desiredCount = questionCount ?? defaultCount;

    const seenRes = await storeRpc<{ seenIds: string[] }>(c.env, 'listUserFlashSeen', {
      userId: owner.userId,
      guestTokenHash: owner.guestTokenHash,
    });
    const seenIds = new Set<string>(seenRes.seenIds);

    selectedSubtests.push(...buildSequentialFlashcardSubtests(bank, filter, seenIds, desiredCount));
  } else if (mode === 'subtes_drill') {
    const target = sectionOrSubtest || 'pot_tes1_matriks';
    const stMeta = bank.subtests.find((s) => s.id === target);
    const isSec = ['potensi', 'mansoskul', 'literasi_digital', 'tripatha', 'talent_dna'].includes(target);
    const desiredCount = questionCount ?? (stMeta ? stMeta.question_count : 20);
    const pool = isSec ? bank.bySection.get(target) || [] : bank.bySubtest.get(target) || [];
    const picked = shuffleArray(pool).slice(0, Math.min(desiredCount, pool.length));
    const isScorable =
      target === 'tripatha' || target === 'talent_dna' || (stMeta && stMeta.is_scorable === 0) ? 0 : 1;
    const durationSec = computeQuestionsProportionalDurationSec(picked, subtestById, 10);
    selectedSubtests.push({
      subtestId: target,
      sectionCode: stMeta?.section_code || target,
      title: stMeta?.title || `Latihan Fokus: ${target}`,
      isScorable,
      durationSec,
      questions: picked,
    });
  } else if (mode === 'blitz_sprint') {
    for (const cfg of BLITZ_SPRINT_SUBTESTS) {
      const stMeta = bank.subtests.find((s) => s.id === cfg.id);
      if (!stMeta) continue;
      const picked = shuffleArray(bank.bySubtest.get(cfg.id) || []).slice(0, cfg.count);
      const durationSec = computeQuestionsProportionalDurationSec(picked, subtestById, 15);
      selectedSubtests.push({
        subtestId: cfg.id,
        sectionCode: stMeta.section_code,
        title: `Blitz: ${stMeta.title}`,
        isScorable: 1,
        durationSec,
        questions: picked,
      });
    }
  } else {
    // review_salah (combines persistent user progress + wrong items from completed attempts, for registered users and guests)
    const weakMap = new Map<string, { wrong: number; bm: number; updatedAt: number }>();
    if (owner.userId) {
      const [{ progress }, { attempts: pastAttempts }] = await Promise.all([
        storeRpc<{ progress: UserProgressMap }>(c.env, 'getUserProgress', { userId: owner.userId }),
        storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listUserAttempts', { userId: owner.userId }),
      ]);
      for (const [qid, v] of Object.entries(progress)) {
        if (v.wrong > 0 || v.bm === 1) {
          weakMap.set(qid, { wrong: v.wrong, bm: v.bm, updatedAt: v.updatedAt });
        }
      }
      for (const a of pastAttempts) {
        if (a.status !== 'completed') continue;
        for (const it of a.items || []) {
          if (it.answered_at !== null && it.is_correct === 0) {
            const prev = weakMap.get(it.question_id);
            if (!prev || prev.wrong === 0) {
              weakMap.set(it.question_id, {
                wrong: Math.max(1, prev?.wrong ?? 0),
                bm: prev?.bm ?? 0,
                updatedAt: Math.max(prev?.updatedAt ?? 0, a.finished_at ?? a.started_at),
              });
            }
          }
        }
      }
    } else if (owner.guestTokenHash) {
      const { attempts: pastAttempts } = await storeRpc<{ attempts: StoredAttempt[] }>(
        c.env,
        'listGuestAttemptsByHashes',
        { guestTokenHashes: [owner.guestTokenHash] }
      );
      for (const a of pastAttempts) {
        if (a.status !== 'completed') continue;
        for (const it of a.items || []) {
          if (it.answered_at !== null && it.is_correct === 0) {
            const prev = weakMap.get(it.question_id);
            weakMap.set(it.question_id, {
              wrong: (prev?.wrong ?? 0) + 1,
              bm: 0,
              updatedAt: Math.max(prev?.updatedAt ?? 0, a.finished_at ?? a.started_at),
            });
          }
        }
      }
    }
    const weakEntries = Array.from(weakMap.entries())
      .sort((a, b) => b[1].wrong - a[1].wrong || b[1].updatedAt - a[1].updatedAt)
      .slice(0, 40);

    const weakQuestions: QuestionRow[] = [];
    for (const [qid] of weakEntries) {
      const q = bank.byId.get(qid);
      if (q) weakQuestions.push(q);
    }

    if (weakQuestions.length === 0) {
      return c.json(
        {
          ok: false,
          error: owner.userId
            ? 'Belum ada soal salah atau bookmark untuk direview. Coba mode latihan dulu!'
            : 'Belum ada soal salah untuk direview. Selesaikan sesi latihan terlebih dahulu!',
        },
        400
      );
    }
    selectedSubtests.push({
      subtestId: 'review_salah',
      sectionCode: 'mixed',
      title: 'Review Soal Salah & Bookmark',
      isScorable: 1,
      durationSec: computeQuestionsProportionalDurationSec(weakQuestions, subtestById, 15),
      questions: weakQuestions,
    });
  }

  const totalQuestions = selectedSubtests.reduce((acc, s) => acc + s.questions.length, 0);
  if (totalQuestions === 0) {
    return c.json({ ok: false, error: 'Soal tidak tersedia untuk konfigurasi tersebut' }, 400);
  }

  const subtests: StoredSubtest[] = [];
  const items: StoredAttemptItem[] = [];

  for (let sIdx = 0; sIdx < selectedSubtests.length; sIdx++) {
    const sub = selectedSubtests[sIdx];
    const isFirst = sIdx === 0;
    const isSimulasi = mode === 'simulasi_penuh';
    const isFlash = mode === 'flashcard';

    subtests.push({
      subtest_idx: sIdx,
      subtest_id: sub.subtestId,
      section_code: sub.sectionCode,
      title: sub.title,
      is_scorable: sub.isScorable,
      question_count: sub.questions.length,
      duration_sec: sub.durationSec,
      status: isSimulasi ? (isFirst ? 'pending_intro' : 'locked') : isFirst ? 'active' : 'locked',
      started_at: isSimulasi || !isFirst ? null : now,
      deadline_at: isSimulasi || isFlash || !isFirst ? null : now + sub.durationSec * 1000,
      completed_at: null,
    });

    for (let qIdx = 0; qIdx < sub.questions.length; qIdx++) {
      const q = sub.questions[qIdx];
      const { optionMap } = buildOptionShuffle(q);
      let maxScore = 1;
      if (q.question_type === 'sjt' && q.option_weights_json) {
        const w = JSON.parse(q.option_weights_json) as Record<string, number>;
        maxScore = Math.max(...Object.values(w));
      } else if (q.question_type === 'likert_dna') {
        maxScore = 100;
      } else if (q.question_type === 'riasec_pair') {
        maxScore = 0;
      }
      items.push({
        id: `it_${randomId(8)}`,
        subtest_idx: sIdx,
        item_order: qIdx,
        question_id: q.id,
        option_map_json: JSON.stringify(optionMap),
        selected_display_key: null,
        selected_canonical_key: null,
        is_correct: null,
        earned_score: 0,
        max_score: maxScore,
        earned_points: 0,
        response_ms: null,
        served_at: null,
        expires_at: null,
        answered_at: null,
      });
    }
  }

  const totalDurationSec = subtests.reduce((acc, s) => acc + (s.duration_sec || 0), 0);
  const initialExpiry = computeInitialAttemptExpiry(mode, now, totalDurationSec);

  const stored: StoredAttempt = {
    id: attemptId,
    user_id: owner.userId,
    guest_token_hash: owner.guestTokenHash,
    guest_name: resolvedGuestName,
    mode,
    set_id: setId || null,
    subtest_filter: sectionOrSubtest || null,
    status: 'active',
    session_nonce: sessionNonce,
    current_subtest_idx: 0,
    current_item_idx: 0,
    view_phase: mode === 'simulasi_penuh' ? 'daftar_tes' : 'ujian',
    total_questions: totalQuestions,
    answered_count: 0,
    correct_count: 0,
    streak_current: 0,
    streak_best: 0,
    points_total: 0,
    score_overall: null,
    score_potensi: null,
    score_mansoskul: null,
    score_literasi: null,
    jpm_percent: null,
    jpm_category: null,
    nine_box_pos: null,
    riasec: null,
    talentDna: null,
    detail: null,
    violation_count: 0,
    integrity_status: 'clean',
    integrity_events: [],
    started_at: now,
    last_activity_at: now,
    expires_at: initialExpiry,
    finished_at: null,
    finish_reason: null,
    subtests,
    items,
  };

  await storeRpc(c.env, 'saveAttempt', { attempt: stored });

  return c.json({
    ok: true,
    attemptId,
    sessionNonce,
    mode,
    totalQuestions,
    expiresAt: initialExpiry,
    isGuest: !owner.userId,
    ...(owner.userId ? {} : { guestToken: owner.rawGuestToken, guestName: resolvedGuestName }),
  });
});

examRoutes.get('/attempts/active', async (c) => {
  const auth = c.get('auth');
  if (!auth.user && !auth.guestTokenHash) {
    return c.json({ ok: true, activeAttempts: [] });
  }
  await storeRpc(c.env, 'sweepExpiredAttempts', {
    userId: auth.user?.id || null,
    guestTokenHashes: !auth.user && auth.guestTokenHash ? [auth.guestTokenHash] : undefined,
  }).catch(() => {});
  const res = await storeRpc<{ attempts?: any[] }>(c.env, 'listActiveAttemptsForOwner', {
    userId: auth.user?.id || null,
    guestTokenHash: auth.user ? null : auth.guestTokenHash,
  });
  return c.json({ ok: true, activeAttempts: res.attempts || [] });
});

examRoutes.post('/attempts/:id/resume', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), false);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status === 'abandoned') {
    return c.json(
      {
        ok: false,
        error: 'Sesi latihan kosong ini melewati batas waktu dan telah diarsipkan otomatis.',
        code: 'ATTEMPT_ABANDONED',
      },
      409
    );
  }
  if (attempt.status === 'completed') {
    return c.json({
      ok: true,
      status: 'completed',
      attemptId: attempt.id,
      finishReason: attempt.finish_reason ?? null,
    });
  }

  return c.json({
    ok: true,
    status: 'active',
    attemptId: attempt.id,
    sessionNonce: attempt.session_nonce,
    mode: attempt.mode,
    setId: attempt.set_id ?? null,
    startedAt: attempt.started_at,
    expiresAt: computeEffectiveAttemptExpiry(attempt),
  });
});

examRoutes.get('/attempts/:id/state', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  let attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status === 'abandoned') {
    return c.json(
      {
        ok: false,
        error: 'Sesi ini melewati batas waktu tanpa jawaban dan telah diarsipkan otomatis. Silakan mulai sesi baru.',
        code: 'ATTEMPT_ABANDONED',
      },
      409
    );
  }
  if (attempt.status === 'completed') {
    return c.json({ ok: true, status: 'completed', attemptId: attempt.id, finishReason: attempt.finish_reason ?? null });
  }

  const now = Date.now();
  const activeSub = attempt.subtests[attempt.current_subtest_idx];
  if (!activeSub) {
    const done = await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
    return c.json({ ok: true, status: 'completed', attemptId: done.id, finishReason: done.finish_reason ?? null });
  }

  let progressMap: UserProgressMap = {};
  if (attempt.user_id) {
    progressMap = (await storeRpc<{ progress: UserProgressMap }>(c.env, 'getUserProgress', { userId: attempt.user_id }))
      .progress;
  }

  if (attempt.mode === 'flashcard') {
    // Advance automatically past any unanswered card whose proportional subtest timer expired
    let advancedExpired = false;
    while (attempt.current_item_idx < attempt.items.length) {
      const cand = attempt.items[attempt.current_item_idx];
      if (!cand.answered_at && cand.expires_at && now > cand.expires_at + GRACE_MS) {
        attempt.current_item_idx += 1;
        attempt.streak_current = 0;
        advancedExpired = true;
      } else {
        break;
      }
    }

    const item = attempt.items[attempt.current_item_idx];
    if (!item) {
      const done = await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
      return c.json({ ok: true, status: 'completed', attemptId: done.id });
    }

    const q = bank.byId.get(item.question_id);
    if (!q) {
      const done = await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
      return c.json({ ok: true, status: 'completed', attemptId: done.id });
    }

    const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
    const defaultCardSec = getFlashcardCardDurationSec(subtestById.get(q.subtest_id));

    if (!item.served_at) {
      item.served_at = now;
      item.expires_at = now + defaultCardSec * 1000;
      attempt.last_activity_at = now;
      attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
      advancedExpired = true;
    }
    if (syncFlashcardSubtestState(attempt, now)) {
      advancedExpired = true;
    }
    if (advancedExpired) {
      await storeRpc(c.env, 'saveAttempt', { attempt });
    }

    const cardDurationSec =
      item.served_at && item.expires_at
        ? Math.max(1, Math.round((item.expires_at - item.served_at) / 1000))
        : defaultCardSec;
    const displayOptions = reconstructDisplayOptions(q, item.option_map_json);
    const isBookmarked = progressMap[item.question_id]?.bm === 1;
    const flashActiveSub = attempt.subtests[attempt.current_subtest_idx] ?? activeSub;

    return c.json({
      ok: true,
      status: 'active',
      mode: attempt.mode,
      viewPhase: 'ujian',
      serverNow: now,
      startedAt: attempt.started_at,
      attemptExpiresAt: computeEffectiveAttemptExpiry(attempt),
      answeredCount: attempt.answered_count,
      correctCount: attempt.correct_count,
      streakCurrent: attempt.streak_current,
      streakBest: attempt.streak_best,
      pointsTotal: attempt.points_total,
      totalQuestions: attempt.total_questions,
      currentItemIdx: attempt.current_item_idx,
      violationCount: attempt.violation_count,
      integrityStatus: attempt.integrity_status,
      integrityEvents: serializeIntegrityEvents(attempt.integrity_events),
      activeSubtest: flashActiveSub,
      subtests: attempt.subtests,
      currentCard: {
        itemId: item.id,
        questionId: item.question_id,
        itemOrder: item.item_order,
        sectionCode: q.section_code,
        subCategory: q.sub_category,
        questionType: q.question_type,
        stem: q.stem,
        svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
        options: displayOptions,
        selectedDisplayKey: item.selected_display_key,
        earnedScore: item.earned_score ?? null,
        answered: Boolean(item.answered_at),
        servedAt: item.served_at,
        expiresAt: item.expires_at,
        cardDurationSec,
        isBookmarked,
        feedback: buildItemFeedback(q, item, attempt.streak_current),
      },
    });
  }

  // Simulasi Penuh (daftar_tes / instruksi / ujian) vs Blitz / Drill / Review
  const currentItems = attempt.items.filter((i) => i.subtest_idx === attempt.current_subtest_idx);
  const questions =
    attempt.mode === 'simulasi_penuh' && attempt.view_phase !== 'ujian'
      ? []
      : currentItems
          .map((it) => {
            const q = bank.byId.get(it.question_id);
            if (!q) return null;
            const dispOpts = reconstructDisplayOptions(q, it.option_map_json);
            return {
              itemId: it.id,
              questionId: it.question_id,
              itemOrder: it.item_order,
              sectionCode: q.section_code,
              subCategory: q.sub_category,
              questionType: q.question_type,
              stem: q.stem,
              svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
              options: dispOpts,
              selectedDisplayKey: it.selected_display_key,
              earnedScore: it.earned_score ?? null,
              answered: Boolean(it.answered_at),
              isBookmarked: progressMap[it.question_id]?.bm === 1,
              ...(attempt.mode !== 'simulasi_penuh'
                ? { feedback: buildItemFeedback(q, it, attempt.streak_current) }
                : {}),
            };
          })
          .filter(Boolean);

  return c.json({
    ok: true,
    status: 'active',
    mode: attempt.mode,
    setId: attempt.set_id,
    viewPhase: attempt.view_phase,
    serverNow: now,
    startedAt: attempt.started_at,
    attemptExpiresAt: computeEffectiveAttemptExpiry(attempt),
    answeredCount: attempt.answered_count,
    streakCurrent: attempt.streak_current,
    streakBest: attempt.streak_best,
    pointsTotal: attempt.points_total,
    totalQuestions: attempt.total_questions,
    violationCount: attempt.violation_count,
    integrityStatus: attempt.integrity_status,
    integrityEvents: serializeIntegrityEvents(attempt.integrity_events),
    activeSubtest: activeSub,
    subtests: attempt.subtests,
    questions,
  });
});

// Authentic BKN Simulasi Penuh Step 1: Enter Instruksi & Contoh Soal for current sequential subtest ONLY
examRoutes.post('/attempts/:id/open-instruksi', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status !== 'active') return c.json({ ok: true, completed: true });
  if (attempt.mode !== 'simulasi_penuh') {
    return c.json({ ok: false, error: 'Hanya tersedia pada Simulasi Penuh' }, 400);
  }

  const body = (await c.req.json().catch(() => ({}))) as { subtestIdx?: number };
  if (typeof body.subtestIdx === 'number' && body.subtestIdx !== attempt.current_subtest_idx) {
    return c.json(
      {
        ok: false,
        error: 'Subtes harus dikerjakan secara berurutan (dilarang melompati subtes pada standar BKN).',
        code: 'SUBTEST_LOCKED',
      },
      403
    );
  }

  const curSub = attempt.subtests[attempt.current_subtest_idx];
  if (!curSub) {
    await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
    return c.json({ ok: true, completed: true });
  }

  if (curSub.status === 'active') {
    attempt.view_phase = 'ujian';
  } else {
    attempt.view_phase = 'instruksi';
  }
  attempt.last_activity_at = Date.now();
  await storeRpc(c.env, 'saveAttempt', { attempt });
  return c.json({ ok: true, viewPhase: attempt.view_phase, currentSubtestIdx: attempt.current_subtest_idx });
});

// Authentic BKN Simulasi Penuh Step 2: Click "Lanjutkan" -> Start server subtest clock & enter "ujian"
examRoutes.post('/attempts/:id/start-subtest', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status !== 'active') return c.json({ ok: true, completed: true });
  if (attempt.mode !== 'simulasi_penuh') {
    return c.json({ ok: false, error: 'Hanya tersedia pada Simulasi Penuh' }, 400);
  }

  const curSub = attempt.subtests[attempt.current_subtest_idx];
  if (!curSub) {
    await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
    return c.json({ ok: true, completed: true });
  }

  const now = Date.now();
  if (curSub.status === 'pending_intro') {
    curSub.status = 'active';
    curSub.started_at = now;
    curSub.deadline_at = now + curSub.duration_sec * 1000;
  }
  attempt.view_phase = 'ujian';
  attempt.last_activity_at = now;
  await storeRpc(c.env, 'saveAttempt', { attempt });
  return c.json({
    ok: true,
    viewPhase: 'ujian',
    currentSubtestIdx: attempt.current_subtest_idx,
    deadlineAt: curSub.deadline_at,
  });
});

examRoutes.post('/attempts/:id/answer', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status !== 'active') {
    return c.json({ ok: false, error: 'Sesi sudah berakhir', code: 'ATTEMPT_CLOSED' }, 409);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Payload tidak valid' }, 400);
  }
  const parsed = AnswerSchema.safeParse(body);
  if (!parsed.success) return c.json({ ok: false, error: 'Pilihan jawaban tidak valid' }, 400);

  const { itemId, selectedDisplayKey, sliderValue, responseMs } = parsed.data;
  const now = Date.now();

  const item = attempt.items.find((i) => i.id === itemId);
  if (!item) return c.json({ ok: false, error: 'Butir soal tidak ditemukan' }, 404);
  if (item.subtest_idx !== attempt.current_subtest_idx) {
    return c.json(
      { ok: false, error: 'Subtes soal ini sudah terkunci atau belum aktif', code: 'SUBTEST_LOCKED' },
      409
    );
  }

  const q = bank.byId.get(item.question_id);
  if (!q) return c.json({ ok: false, error: 'Data soal tidak ditemukan' }, 404);

  const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
  const cardDurationSec =
    item.served_at && item.expires_at
      ? Math.max(1, Math.round((item.expires_at - item.served_at) / 1000))
      : getFlashcardCardDurationSec(subtestById.get(q.subtest_id));

  // Enforce server timer and instant-feedback answer lock
  if (attempt.mode === 'flashcard') {
    if (item.answered_at) {
      return c.json({ ok: false, error: 'Soal Flash Card sudah dijawab', code: 'ALREADY_ANSWERED' }, 409);
    }
    if (item.expires_at && now > item.expires_at + GRACE_MS) {
      return c.json(
        { ok: false, error: `Waktu ${cardDurationSec} detik soal ini telah habis`, code: 'QUESTION_EXPIRED' },
        409
      );
    }
  } else {
    const sub = attempt.subtests[attempt.current_subtest_idx];
    if (!sub || sub.status !== 'active' || (sub.deadline_at && now > sub.deadline_at + GRACE_MS)) {
      return c.json({ ok: false, error: 'Waktu subtes telah habis', code: 'SUBTEST_EXPIRED' }, 409);
    }
    // Prevent re-answering scorable items in Blitz/Drill/Review after key is shown!
    if (
      attempt.mode !== 'simulasi_penuh' &&
      item.answered_at &&
      q.question_type !== 'likert_dna' &&
      q.question_type !== 'riasec_pair'
    ) {
      return c.json(
        { ok: false, error: 'Jawaban sudah dikunci karena pembahasan telah ditampilkan.', code: 'ALREADY_ANSWERED' },
        409
      );
    }
  }

  const optionMap = JSON.parse(item.option_map_json) as Record<string, string>;
  const canonicalKey = optionMap[selectedDisplayKey];
  if (!canonicalKey) {
    return c.json({ ok: false, error: 'Opsi tidak tersedia pada soal ini' }, 400);
  }

  let isCorrect: number | null = null;
  let earnedScore = 0;
  let earnedPoints = 0;

  if (q.question_type === 'sjt' && q.option_weights_json) {
    const weights = JSON.parse(q.option_weights_json) as Record<string, number>;
    earnedScore = weights[canonicalKey] ?? 0;
    const maxW = Math.max(...Object.values(weights));
    isCorrect = earnedScore >= maxW ? 1 : 0;
    earnedPoints = maxW > 0 ? Math.round((earnedScore / maxW) * 100) : 0;
  } else if (q.question_type === 'likert_dna') {
    const weights = q.option_weights_json ? (JSON.parse(q.option_weights_json) as Record<string, number>) : {};
    isCorrect = null;
    earnedScore = sliderValue !== undefined ? sliderValue : (weights[canonicalKey] ?? 50);
    earnedPoints = 15;
  } else if (q.question_type === 'riasec_pair') {
    isCorrect = null;
    earnedScore = 0;
    earnedPoints = 15;
  } else {
    isCorrect = canonicalKey === q.correct_option ? 1 : 0;
    earnedScore = isCorrect;
    if (isCorrect === 1) {
      const elapsed = item.served_at ? Math.max(0, now - item.served_at) : responseMs ?? Math.round((cardDurationSec * 1000) / 2);
      const speedBonus = attempt.mode === 'flashcard' ? computeFlashcardSpeedBonus(elapsed, cardDurationSec) : 20;
      earnedPoints = 100 + speedBonus;
    }
  }

  const wasAnswered = Boolean(item.answered_at);
  item.selected_display_key = selectedDisplayKey;
  item.selected_canonical_key = canonicalKey;
  item.is_correct = isCorrect;
  item.earned_score = earnedScore;
  item.earned_points = earnedPoints;
  item.response_ms = responseMs ?? null;
  item.answered_at = now;

  if (!wasAnswered) {
    attempt.answered_count += 1;
    attempt.correct_count += isCorrect === 1 ? 1 : 0;
    attempt.points_total += earnedPoints;
    const nextStreak = isCorrect === 1 ? attempt.streak_current + 1 : isCorrect === 0 ? 0 : attempt.streak_current;
    attempt.streak_current = nextStreak;
    attempt.streak_best = Math.max(attempt.streak_best, nextStreak);
  } else if (attempt.mode === 'simulasi_penuh') {
    // Recompute totals cleanly if user revised answer in Simulasi Penuh
    attempt.correct_count = attempt.items.filter((i) => i.is_correct === 1).length;
    attempt.points_total = attempt.items.reduce((acc, i) => acc + (i.earned_points || 0), 0);
  }

  attempt.last_activity_at = now;
  if (attempt.mode === 'flashcard') {
    attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
  }

  await storeRpc(c.env, 'saveAttempt', { attempt });

  if (attempt.user_id && isCorrect !== null && (!wasAnswered || (attempt.mode === 'simulasi_penuh' && isCorrect === 0))) {
    const progressTask = storeRpc(c.env, 'recordQuestionProgress', {
      userId: attempt.user_id,
      questionId: q.id,
      isCorrect,
      now,
    }).catch(() => {});
    try {
      c.executionCtx.waitUntil(progressTask);
    } catch {
      void progressTask;
    }
  }

  // In Simulasi Penuh, NEVER leak keys or explanations before completion
  if (attempt.mode === 'simulasi_penuh') {
    return c.json({ ok: true, saved: true, itemId: item.id, selectedDisplayKey });
  }

  const feedback = buildItemFeedback(q, item, attempt.streak_current)!;
  return c.json({
    ok: true,
    saved: true,
    itemId: item.id,
    stem: q.stem,
    svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
    ...feedback,
  });
});

examRoutes.post('/attempts/:id/next-card', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.mode !== 'flashcard' || attempt.status !== 'active') {
    if (attempt.status === 'completed') {
      return c.json({ ok: true, completed: true });
    }
    return c.json({ ok: false, error: 'Aksi tidak tersedia untuk mode ini' }, 400);
  }

  const now = Date.now();
  const nextIdx = attempt.current_item_idx + 1;
  if (nextIdx >= attempt.items.length) {
    await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
    return c.json({ ok: true, completed: true });
  }

  attempt.current_item_idx = nextIdx;
  attempt.last_activity_at = now;
  attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
  syncFlashcardSubtestState(attempt, now);
  await storeRpc(c.env, 'saveAttempt', { attempt });
  return c.json({ ok: true, completed: false, currentItemIdx: nextIdx });
});

examRoutes.post('/attempts/:id/next-subtest', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const attempt = await syncAttemptTimers(c.env, bank, attemptOrRes);
  if (attempt.status !== 'active') return c.json({ ok: true, completed: true });

  const now = Date.now();
  const curSub = attempt.subtests[attempt.current_subtest_idx];
  if (curSub) {
    if (attempt.mode === 'simulasi_penuh') {
      const subItems = attempt.items.filter((i) => i.subtest_idx === attempt.current_subtest_idx);
      const unanswered = subItems.filter((i) => i.answered_at === null).length;
      const timerExpired = Boolean(curSub.deadline_at && now > curSub.deadline_at);
      if (unanswered > 0 && !timerExpired) {
        return c.json(
          {
            ok: false,
            error: `Masih ada ${unanswered} soal belum dijawab pada subtes ini. Jawab semua soal atau tunggu waktu berakhir sesuai aturan resmi CAT BKN.`,
            code: 'SUBTEST_INCOMPLETE',
          },
          400
        );
      }
    }
    curSub.status = 'completed';
    curSub.completed_at = now;
  }

  const nextIdx = attempt.current_subtest_idx + 1;
  const nextSub = attempt.subtests[nextIdx];
  if (!nextSub) {
    await finalizeAttempt(c.env, bank, attempt, { finishReason: 'subtest_complete' });
    return c.json({ ok: true, completed: true });
  }

  attempt.current_subtest_idx = nextIdx;
  attempt.last_activity_at = now;
  if (attempt.mode === 'simulasi_penuh') {
    // Authentic BKN CAT: returns to Daftar Tes; next subtest becomes pending_intro (red clickable) without starting timer yet!
    nextSub.status = 'pending_intro';
    nextSub.started_at = null;
    nextSub.deadline_at = null;
    attempt.view_phase = 'daftar_tes';
  } else {
    nextSub.status = 'active';
    nextSub.started_at = now;
    nextSub.deadline_at = now + nextSub.duration_sec * 1000;
    attempt.view_phase = 'ujian';
  }

  await storeRpc(c.env, 'saveAttempt', { attempt });
  return c.json({
    ok: true,
    completed: false,
    viewPhase: attempt.view_phase,
    currentSubtestIdx: nextIdx,
  });
});

examRoutes.post('/attempts/:id/bookmark', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), false);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Login diperlukan untuk menyimpan bookmark' }, 401);

  const parsed = BookmarkSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, error: 'ID soal tidak valid' }, 400);

  const res = await storeRpc<{ isBookmarked: boolean }>(c.env, 'toggleBookmark', {
    userId: auth.user.id,
    questionId: parsed.data.questionId,
    now: Date.now(),
  });

  return c.json({ ok: true, isBookmarked: res.isBookmarked });
});

examRoutes.post('/attempts/:id/integrity-event', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const attempt = attemptOrRes;
  if (attempt.status !== 'active') return c.json({ ok: true, integrityStatus: attempt.integrity_status });

  const parsed = IntegritySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, error: 'Event integritas tidak valid' }, 400);

  const { eventType, detail } = parsed.data;
  if (eventType === 'tab_switch' || eventType === 'window_blur') {
    const curItem = attempt.mode === 'flashcard' ? attempt.items[attempt.current_item_idx] : null;
    const flashAnswered = attempt.mode === 'flashcard' && Boolean(curItem && curItem.answered_at !== null);
    const simulasiBreak = attempt.mode === 'simulasi_penuh' && attempt.view_phase !== 'ujian';
    if (flashAnswered || simulasiBreak) {
      return c.json({
        ok: true,
        ignored: true,
        violationCount: attempt.violation_count,
        integrityStatus: attempt.integrity_status,
        integrityEvents: serializeIntegrityEvents(attempt.integrity_events),
      });
    }
  }
  const now = Date.now();
  attempt.integrity_events.push({
    id: randomId(8),
    event_type: eventType,
    detail: detail || null,
    created_at: now,
  });
  attempt.violation_count += 1;

  if (attempt.mode === 'simulasi_penuh') {
    if (attempt.violation_count >= 3) attempt.integrity_status = 'flagged';
    else if (attempt.violation_count >= 1 && attempt.integrity_status === 'clean') attempt.integrity_status = 'warning';
  } else if (attempt.violation_count >= 5) {
    attempt.integrity_status = 'warning';
  }

  await storeRpc(c.env, 'saveAttempt', { attempt });
  return c.json({
    ok: true,
    violationCount: attempt.violation_count,
    integrityStatus: attempt.integrity_status,
    integrityEvents: serializeIntegrityEvents(attempt.integrity_events),
  });
});

examRoutes.post('/attempts/:id/finish', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const bank = await getQuestionBank(c.env.DB);
  const finalized = await finalizeAttempt(c.env, bank, attemptOrRes, { finishReason: 'manual' });
  return c.json({ ok: true, attemptId: finalized.id, status: finalized.status, finishReason: finalized.finish_reason ?? null });
});

examRoutes.get('/attempts/:id/result', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), false, true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const auth = c.get('auth');
  const bank = await getQuestionBank(c.env.DB);
  let attempt = attemptOrRes;

  const isOwner = Boolean(
    (auth.user && attempt.user_id && attempt.user_id === auth.user.id) ||
      (!attempt.user_id && auth.guestTokenHash && attempt.guest_token_hash === auth.guestTokenHash)
  );
  const isSuperadminCaller = isSuperadmin(auth.user);
  const adminRequested = c.req.query('admin') === '1';
  const isAdminView = Boolean(isSuperadminCaller && (!isOwner || adminRequested));

  if (attempt.status === 'active') {
    const now = Date.now();
    if (isAttemptExpired(attempt, now)) {
      const finishedAt = Math.min(now, computeEffectiveAttemptExpiry(attempt));
      if (getExpiryAction(attempt) === 'finalize') {
        attempt = await finalizeAttempt(c.env, bank, attempt, {
          finishedAt,
          finishReason: 'auto_expired',
        });
      } else {
        applyAbandonmentToAttempt(attempt, finishedAt, 'auto_abandoned');
        await storeRpc(c.env, 'saveAttempt', { attempt });
      }
    }
  }

  if (attempt.status === 'active' && !isAdminView) {
    if (attempt.mode === 'simulasi_penuh') {
      return c.json(
        {
          ok: false,
          error: 'Pembahasan Simulasi Penuh hanya tersedia setelah seluruh soal selesai dikerjakan.',
          code: 'ATTEMPT_NOT_FINISHED',
        },
        409
      );
    }
    attempt = await finalizeAttempt(c.env, bank, attempt, { finishReason: 'manual' });
  }

  const includeReview = c.req.query('review') === '1';
  let reviewItems: any[] = [];
  if (includeReview) {
    const subById = new Map(bank.subtests.map((s) => [s.id, s]));
    const filteredItems =
      attempt.mode === 'flashcard' && attempt.status === 'completed'
        ? attempt.items.filter((i) => i.answered_at !== null || i.served_at !== null)
        : attempt.items.slice(0, 621);

    reviewItems = filteredItems
      .map((it) => {
        const q = bank.byId.get(it.question_id);
        if (!q) return null;
        const map = JSON.parse(it.option_map_json) as Record<string, string>;
        let correctDisplayKey: string | null = null;
        for (const [dk, ck] of Object.entries(map)) {
          if (ck === q.correct_option) correctDisplayKey = dk;
        }
        let displayOptionWeights: Record<string, number | string> | null = null;
        if (q.option_weights_json) {
          const rawW = JSON.parse(q.option_weights_json) as Record<string, number | string>;
          displayOptionWeights = {};
          for (const [dk, ck] of Object.entries(map)) {
            if (rawW[ck] !== undefined) displayOptionWeights[dk] = rawW[ck];
          }
        }
        const stMeta = subById.get(q.subtest_id);
        return {
          questionId: q.id,
          itemOrder: it.item_order,
          subtestIdx: it.subtest_idx,
          subtestId: q.subtest_id,
          subtestTitle: stMeta?.title ?? q.subtest_id,
          subtestSortOrder: stMeta?.sort_order ?? it.subtest_idx,
          sectionCode: q.section_code,
          subCategory: q.sub_category,
          competencyTag: q.competency_tag,
          questionType: q.question_type,
          stem: q.stem,
          svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
          options: reconstructDisplayOptions(q, it.option_map_json),
          selectedDisplayKey: it.selected_display_key,
          correctDisplayKey,
          answered: it.answered_at !== null,
          isCorrect: it.is_correct === 1,
          earnedScore: it.earned_score,
          maxScore: it.max_score,
          displayOptionWeights,
          explanation: q.explanation,
        };
      })
      .filter(Boolean);
  }

  const guestName = attempt.user_id
    ? null
    : resolveGuestDisplayName(attempt.guest_name, attempt.guest_token_hash || attempt.id);

  let adminOwnerMeta: {
    isGuest: boolean;
    userId: string | null;
    name: string;
    username: string | null;
    email: string | null;
    instansi: string | null;
    jabatan: string | null;
    jenjangTarget: string;
    guestName: string | null;
    guestTokenPrefix: string | null;
  } | null = null;

  if (isAdminView) {
    if (attempt.user_id) {
      let ownerUser = (await storeRpc<{ user: UserRow | null }>(c.env, 'getUserById', { id: attempt.user_id })).user;
      if (!ownerUser) {
        try {
          ownerUser = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
            .bind(attempt.user_id)
            .first<UserRow>();
        } catch {
          ownerUser = null;
        }
      }
      adminOwnerMeta = {
        isGuest: false,
        userId: attempt.user_id,
        name: ownerUser?.name || attempt.user_id,
        username: ownerUser?.username || null,
        email: ownerUser?.email || null,
        instansi: ownerUser?.instansi || null,
        jabatan: ownerUser?.jabatan || null,
        jenjangTarget: ownerUser?.jenjang_target || 'Ahli Pertama',
        guestName: null,
        guestTokenPrefix: null,
      };
    } else {
      adminOwnerMeta = {
        isGuest: true,
        userId: null,
        name: guestName || 'Guest',
        username: null,
        email: null,
        instansi: null,
        jabatan: null,
        jenjangTarget: 'Ahli Pertama',
        guestName: guestName || 'Guest',
        guestTokenPrefix: attempt.guest_token_hash ? attempt.guest_token_hash.slice(0, 8) : null,
      };
    }
  }

  const isProvisional = Boolean(isAdminView && attempt.status === 'active');
  const isArchived = attempt.status === 'abandoned';
  let viewAnsweredCount = attempt.answered_count;
  let viewCorrectCount = attempt.correct_count;
  let viewPointsTotal = attempt.points_total;
  let viewScoreOverall = attempt.score_overall;
  let viewScorePotensi = attempt.score_potensi;
  let viewScoreMansoskul = attempt.score_mansoskul;
  let viewScoreLiterasi = attempt.score_literasi;
  let viewJpmPercent = attempt.jpm_percent;
  let viewJpmCategory = attempt.jpm_category;
  let viewNineBoxPos = attempt.nine_box_pos;
  let viewRiasec = attempt.riasec;
  let viewTalentDna = attempt.talentDna;
  let viewDetail = attempt.detail;

  // Read-only snapshot for provisional (Superadmin active preview) or archived (owner + Superadmin) reports.
  if (isProvisional || isArchived) {
    const snapNow = Date.now();
    const isFlash = attempt.mode === 'flashcard';
    const scoredRows: ScoredAnswerRow[] = [];
    for (const it of attempt.items) {
      if (
        isFlash &&
        !(it.answered_at !== null || (it.served_at !== null && it.expires_at !== null && it.expires_at < snapNow))
      ) {
        continue;
      }
      const q = bank.byId.get(it.question_id);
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
    const ownerJenjangTarget = adminOwnerMeta?.jenjangTarget || auth.user?.jenjang_target || 'Ahli Pertama';
    const provisionalReport = computeMyAsnReport(scoredRows, ownerJenjangTarget);
    viewAnsweredCount = attempt.items.filter((i) => i.answered_at !== null).length;
    viewCorrectCount = attempt.items.filter((i) => i.is_correct === 1).length;
    viewPointsTotal = attempt.items.reduce((acc, i) => acc + (i.earned_points || 0), 0);
    viewScoreOverall = provisionalReport.scoreOverall;
    viewScorePotensi = provisionalReport.scorePotensi;
    viewScoreMansoskul = provisionalReport.scoreMansoskul;
    viewScoreLiterasi = provisionalReport.scoreLiterasi;
    viewJpmPercent = provisionalReport.jpmPercent;
    viewJpmCategory = provisionalReport.jpmCategory;
    viewNineBoxPos = provisionalReport.nineBoxPos;
    viewRiasec = provisionalReport.riasec;
    viewTalentDna = provisionalReport.talentDna;
    viewDetail = provisionalReport.detail;
  }

  return c.json({
    ok: true,
    isGuest: !attempt.user_id,
    isOffline: attempt.id.startsWith('off_att_'),
    syncedAt: attempt.id.startsWith('off_att_') ? (attempt.finished_at ?? attempt.started_at) : null,
    isAdminView,
    isProvisional,
    isArchived,
    adminOwnerMeta,
    guestName,
    attempt: {
      id: attempt.id,
      status: attempt.status,
      guestName,
      mode: attempt.mode,
      setId: attempt.set_id,
      totalQuestions: attempt.total_questions,
      answeredCount: viewAnsweredCount,
      correctCount: viewCorrectCount,
      streakBest: attempt.streak_best,
      pointsTotal: viewPointsTotal,
      scoreOverall: viewScoreOverall,
      scorePotensi: viewScorePotensi,
      scoreMansoskul: viewScoreMansoskul,
      scoreLiterasi: viewScoreLiterasi,
      jpmPercent: viewJpmPercent,
      jpmCategory: viewJpmCategory,
      nineBoxPos: viewNineBoxPos,
      riasec: viewRiasec,
      talentDna: viewTalentDna,
      detail: viewDetail,
      violationCount: attempt.violation_count,
      integrityStatus: attempt.integrity_status,
      integrityEvents: serializeIntegrityEvents(attempt.integrity_events),
      appealApprovedAt: attempt.appeal_approved_at ?? null,
      appealApprovedBy: attempt.appeal_approved_by ?? null,
      appealNote: attempt.appeal_note ?? null,
      assignedByAdmin: attempt.assigned_by_admin ?? null,
      assignedAt: attempt.assigned_at ?? null,
      finishReason: attempt.finish_reason ?? null,
      expiresAt: attempt.expires_at ?? computeEffectiveAttemptExpiry(attempt),
      startedAt: attempt.started_at,
      finishedAt: attempt.finished_at,
    },
    reviewItems,
  });
});

const normalizeOptionalDisplayKey = (v: unknown): unknown => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return v;
  const trimmed = v.trim().toUpperCase();
  if (!trimmed) return null;
  return ['A', 'B', 'C', 'D', 'E', 'F'].includes(trimmed) ? trimmed : null;
};

const roundOptionalInt = (v: unknown): unknown => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  return v;
};

const SyncOfflineSchema = z.object({
  clientAttemptId: z.string().regex(/^off_att_[a-zA-Z0-9_-]{4,64}$/),
  asGuest: z.boolean().optional(),
  guestName: z.string().max(60).nullable().optional(),
  guestTokens: z.array(z.string().max(100)).max(20).optional(),
  finishReason: z.enum(['manual', 'subtest_complete', 'auto_expired', 'offline_sync']).optional(),
  mode: z.enum(['simulasi_penuh', 'flashcard', 'subtes_drill', 'blitz_sprint', 'review_salah']),
  setId: z.enum(['set_1', 'set_2', 'set_3', 'set_4', 'set_5']).nullable().optional(),
  subtestFilter: z.string().max(40).nullable().optional(),
  startedAt: z.preprocess(
    (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : v),
    z.number().int().min(1_600_000_000_000).max(4_100_000_000_000)
  ),
  finishedAt: z.preprocess(
    roundOptionalInt,
    z.number().int().min(1_600_000_000_000).max(4_100_000_000_000).nullable().optional()
  ),
  violationCount: z.preprocess(
    (v) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return undefined;
      return Math.min(1000, Math.max(0, Math.round(n)));
    },
    z.number().int().min(0).max(1000).optional()
  ),
  integrityEvents: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        event_type: z.string().max(40),
        detail: z.string().max(200).nullable().optional(),
        created_at: z.preprocess(
          (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : v),
          z.number().int()
        ),
      })
    )
    .max(50)
    .optional(),
  subtests: z
    .array(
      z.object({
        subtest_idx: z.number().int().min(0).max(32),
        subtest_id: z.string().max(64),
        section_code: z.string().max(24),
        title: z.string().max(120),
        is_scorable: z.number().int().min(0).max(1),
        question_count: z.number().int().min(0).max(1000),
        duration_sec: z.number().int().min(0).max(86400),
        status: z.string().max(24),
        started_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
        deadline_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
        completed_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
      })
    )
    .min(1)
    .max(32),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        subtest_idx: z.number().int().min(0).max(32),
        item_order: z.number().int().min(0).max(1000),
        question_id: z.string().min(1).max(64),
        option_map_json: z.string().max(500).optional(),
        selected_display_key: z.preprocess(
          normalizeOptionalDisplayKey,
          z.enum(['A', 'B', 'C', 'D', 'E', 'F']).nullable().optional()
        ),
        selected_canonical_key: z.preprocess(
          normalizeOptionalDisplayKey,
          z.enum(['A', 'B', 'C', 'D', 'E', 'F']).nullable().optional()
        ),
        slider_value: z.preprocess(
          (v) => {
            if (v === null || v === undefined || v === '') return null;
            const n = typeof v === 'number' ? v : Number(v);
            if (!Number.isFinite(n)) return null;
            return Math.min(100, Math.max(0, Math.round(n)));
          },
          z.number().int().min(0).max(100).nullable().optional()
        ),
        response_ms: z.preprocess(
          (v) => {
            if (v === null || v === undefined || v === '') return null;
            const n = typeof v === 'number' ? v : Number(v);
            if (!Number.isFinite(n)) return null;
            return Math.min(3_600_000, Math.max(0, Math.round(n)));
          },
          z.number().int().min(0).max(3_600_000).nullable().optional()
        ),
        served_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
        expires_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
        answered_at: z.preprocess(roundOptionalInt, z.number().int().nullable().optional()),
      })
    )
    .min(1)
    .max(650),
  bookmarks: z.array(z.string().max(64)).max(500).optional(),
});

examRoutes.post('/attempts/sync-offline', async (c) => {
  const auth = c.get('auth');
  const user = auth.user;
  const body = await c.req.json().catch(() => null);
  const wantsGuestSync = Boolean(
    !user && body && typeof body === 'object' && !Array.isArray(body) && (body as Record<string, unknown>).asGuest === true
  );
  if (!user && !wantsGuestSync) {
    return c.json({ ok: false, error: 'Login diperlukan untuk menyinkronkan hasil latihan offline' }, 401);
  }

  const rlKey = user ? `sync-offline:${user.id}` : `sync-offline-guest:${c.get('clientIp')}`;
  const rlMax = user ? 30 : 20;
  const rl = await checkRateLimit(c.env, rlKey, rlMax, 600_000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu sering sinkronisasi, coba beberapa menit lagi' }, 429);
  }

  const parsed = SyncOfflineSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Payload sinkronisasi offline tidak valid' }, 400);
  }

  const data = parsed.data;
  const guestOwner = user ? null : await resolveOwnerCondition(c, true);
  const { attempt: existing } = await storeRpc<{ attempt: StoredAttempt | null }>(c.env, 'getAttempt', {
    id: data.clientAttemptId,
  });

  if (existing) {
    if (user) {
      if (existing.user_id && existing.user_id !== user.id) {
        return c.json({ ok: false, error: 'Attempt ID sudah dimiliki akun lain' }, 403);
      }
      if (existing.user_id === user.id) {
        return c.json({
          ok: true,
          alreadySynced: true,
          isGuest: false,
          ownerUserId: user.id,
          attemptId: existing.id,
          syncedAt: existing.finished_at ?? Date.now(),
          scoreOverall: existing.score_overall,
          jpmPercent: existing.jpm_percent,
          jpmCategory: existing.jpm_category,
          pointsTotal: existing.points_total,
        });
      }
      // Transfer existing Guest-synced offline attempt into logged-in user atomically
      const hashes = await collectGuestTokenHashes(c, data.guestTokens);
      if (!existing.guest_token_hash || !hashes.includes(existing.guest_token_hash)) {
        return c.json({ ok: false, error: 'Token guest tidak cocok untuk memindahkan hasil ini ke akun Anda' }, 403);
      }
      const nowClaim = Date.now();
      const recomputedReports: Record<string, ReturnType<typeof computeMyAsnReport>> = {};
      if (user.jenjang_target && user.jenjang_target !== 'Ahli Pertama' && existing.status === 'completed') {
        const bank = await getQuestionBank(c.env.DB);
        const isFlash = existing.mode === 'flashcard';
        const scoredRows: ScoredAnswerRow[] = [];
        for (const it of existing.items) {
          if (
            isFlash &&
            !(it.answered_at !== null || (it.served_at !== null && it.expires_at !== null && it.expires_at < nowClaim))
          ) {
            continue;
          }
          const q = bank.byId.get(it.question_id);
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
        if (scoredRows.length > 0) {
          recomputedReports[existing.id] = computeMyAsnReport(scoredRows, user.jenjang_target);
        }
      }
      const claimRes = await storeRpc<{
        ok: boolean;
        error?: string;
        claimedIds?: string[];
        xpAdded?: number;
      }>(c.env, 'claimGuestAttempts', {
        userId: user.id,
        attemptIds: [existing.id],
        allowedGuestTokenHashes: hashes,
        recomputedReports,
        now: nowClaim,
      });
      if (!claimRes.ok || !(claimRes.claimedIds || []).includes(existing.id)) {
        return c.json({ ok: false, error: claimRes.error || 'Gagal memindahkan hasil Guest ke akun' }, 400);
      }
      const { attempt: updated } = await storeRpc<{ attempt: StoredAttempt | null }>(c.env, 'getAttempt', {
        id: existing.id,
      });
      const outAtt = updated || existing;
      return c.json({
        ok: true,
        alreadySynced: false,
        claimedFromGuest: true,
        isGuest: false,
        ownerUserId: user.id,
        attemptId: outAtt.id,
        syncedAt: outAtt.finished_at ?? nowClaim,
        scoreOverall: outAtt.score_overall,
        jpmPercent: outAtt.jpm_percent,
        jpmCategory: outAtt.jpm_category,
        pointsTotal: outAtt.points_total,
        xpAwarded: claimRes.xpAdded || 0,
      });
    }

    // Guest idempotent check
    if (existing.user_id !== null) {
      return c.json({ ok: false, error: 'Attempt ID sudah dimiliki akun terdaftar' }, 403);
    }
    const hashes = await collectGuestTokenHashes(c, data.guestTokens);
    const ownerMatch = Boolean(
      existing.guest_token_hash &&
        ((guestOwner?.guestTokenHash && existing.guest_token_hash === guestOwner.guestTokenHash) ||
          hashes.includes(existing.guest_token_hash))
    );
    if (!ownerMatch) {
      return c.json({ ok: false, error: 'Attempt ID sudah terdaftar untuk sesi Guest lain' }, 403);
    }
    const resolvedName = resolveGuestDisplayName(existing.guest_name, existing.guest_token_hash || existing.id);
    return c.json({
      ok: true,
      alreadySynced: true,
      isGuest: true,
      ownerUserId: null,
      attemptId: existing.id,
      syncedAt: existing.finished_at ?? Date.now(),
      guestToken: guestOwner?.rawGuestToken ?? undefined,
      guestName: resolvedName,
      scoreOverall: existing.score_overall,
      jpmPercent: existing.jpm_percent,
      jpmCategory: existing.jpm_category,
      pointsTotal: existing.points_total,
      xpAwarded: 0,
    });
  }

  const bank = await getQuestionBank(c.env.DB);
  const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
  const now = Date.now();
  const regradedItems: StoredAttemptItem[] = [];

  for (const rawItem of data.items) {
    const q = bank.byId.get(rawItem.question_id);
    if (!q) continue;

    let optionMap: Record<string, string> = { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F' };
    if (rawItem.option_map_json) {
      try {
        const parsedMap = JSON.parse(rawItem.option_map_json);
        if (parsedMap && typeof parsedMap === 'object') {
          optionMap = parsedMap;
        }
      } catch {
        // fallback identity option map
      }
    }

    const canonicalKey =
      (rawItem.selected_display_key && optionMap[rawItem.selected_display_key]) ||
      rawItem.selected_canonical_key ||
      null;
    const isAnswered = Boolean(canonicalKey && (rawItem.answered_at !== null || rawItem.selected_display_key || rawItem.selected_canonical_key));

    let maxScore = 1;
    let weights: Record<string, number> | null = null;
    if (q.question_type === 'sjt' && q.option_weights_json) {
      weights = JSON.parse(q.option_weights_json) as Record<string, number>;
      maxScore = Math.max(...Object.values(weights));
    } else if (q.question_type === 'likert_dna') {
      weights = q.option_weights_json ? (JSON.parse(q.option_weights_json) as Record<string, number>) : {};
      maxScore = 100;
    } else if (q.question_type === 'riasec_pair') {
      maxScore = 0;
    }

    let isCorrect: number | null = null;
    let earnedScore = 0;
    let earnedPoints = 0;

    if (isAnswered && canonicalKey) {
      if (q.question_type === 'sjt' && weights) {
        earnedScore = weights[canonicalKey] ?? 0;
        isCorrect = earnedScore >= maxScore ? 1 : 0;
        earnedPoints = maxScore > 0 ? Math.round((earnedScore / maxScore) * 100) : 0;
      } else if (q.question_type === 'likert_dna') {
        isCorrect = null;
        if (typeof rawItem.slider_value === 'number') {
          earnedScore = Math.max(0, Math.min(100, rawItem.slider_value));
        } else {
          earnedScore = (weights && weights[canonicalKey]) ?? 50;
        }
        earnedPoints = 15;
      } else if (q.question_type === 'riasec_pair') {
        isCorrect = null;
        earnedScore = 0;
        earnedPoints = 15;
      } else {
        isCorrect = canonicalKey === q.correct_option ? 1 : 0;
        earnedScore = isCorrect;
        if (isCorrect === 1) {
          const cardSec =
            rawItem.served_at && rawItem.expires_at
              ? Math.max(1, Math.round((rawItem.expires_at - rawItem.served_at) / 1000))
              : getFlashcardCardDurationSec(subtestById.get(q.subtest_id));
          const elapsed =
            rawItem.served_at && rawItem.answered_at
              ? Math.max(0, rawItem.answered_at - rawItem.served_at)
              : rawItem.response_ms ?? Math.round((cardSec * 1000) / 2);
          const speedBonus = data.mode === 'flashcard' ? computeFlashcardSpeedBonus(elapsed, cardSec) : 20;
          earnedPoints = 100 + speedBonus;
        }
      }
    }

    regradedItems.push({
      id: rawItem.id,
      subtest_idx: rawItem.subtest_idx,
      item_order: rawItem.item_order,
      question_id: q.id,
      option_map_json: JSON.stringify(optionMap),
      selected_display_key: isAnswered ? (rawItem.selected_display_key ?? canonicalKey) : null,
      selected_canonical_key: isAnswered ? canonicalKey : null,
      is_correct: isCorrect,
      earned_score: earnedScore,
      max_score: maxScore,
      earned_points: earnedPoints,
      response_ms: isAnswered ? (rawItem.response_ms ?? null) : null,
      served_at: rawItem.served_at ?? data.startedAt,
      expires_at: rawItem.expires_at ?? null,
      answered_at: isAnswered ? (rawItem.answered_at ?? data.finishedAt ?? now) : null,
    });
  }

  if (regradedItems.length === 0) {
    return c.json({ ok: false, error: 'Tidak ada butir soal valid pada data sinkronisasi' }, 400);
  }

  // Compute streaks strictly in chronological answer order
  let streakCurrent = 0;
  let streakBest = 0;
  const chronoAnswered = regradedItems
    .filter((it) => it.answered_at !== null)
    .slice()
    .sort((a, b) => (a.answered_at ?? 0) - (b.answered_at ?? 0) || a.subtest_idx - b.subtest_idx || a.item_order - b.item_order);
  for (const it of chronoAnswered) {
    if (it.is_correct === 1) {
      streakCurrent += 1;
      streakBest = Math.max(streakBest, streakCurrent);
    } else if (it.is_correct === 0) {
      streakCurrent = 0;
    }
  }

  const normalizedSubtests: StoredSubtest[] = data.subtests.map((s) => ({
    subtest_idx: s.subtest_idx,
    subtest_id: s.subtest_id,
    section_code: s.section_code,
    title: s.title,
    is_scorable: s.is_scorable,
    question_count: s.question_count,
    duration_sec: s.duration_sec,
    status: s.status === 'active' || s.status === 'pending_intro' || s.status === 'locked' ? 'completed' : s.status,
    started_at: s.started_at ?? data.startedAt,
    deadline_at: s.deadline_at ?? null,
    completed_at: s.completed_at ?? data.finishedAt ?? now,
  }));

  const vCount = data.violationCount ?? 0;
  const integrityStatus =
    data.mode === 'simulasi_penuh'
      ? vCount >= 3
        ? 'flagged'
        : vCount >= 1
        ? 'warning'
        : 'clean'
      : vCount >= 5
      ? 'warning'
      : 'clean';
  const resolvedGuestName = user ? null : sanitizeGuestName(data.guestName) || generateRandomGuestName();
  const draftAttempt: StoredAttempt = {
    id: data.clientAttemptId,
    user_id: user ? user.id : null,
    guest_token_hash: user ? null : guestOwner!.guestTokenHash,
    guest_name: resolvedGuestName,
    mode: data.mode,
    set_id: data.setId ?? null,
    subtest_filter: data.subtestFilter ?? null,
    status: 'active',
    session_nonce: `sync_${randomId(8)}`,
    current_subtest_idx: Math.max(0, normalizedSubtests.length - 1),
    current_item_idx: regradedItems.length,
    view_phase: 'ujian',
    total_questions: regradedItems.length,
    answered_count: 0,
    correct_count: 0,
    streak_current: streakCurrent,
    streak_best: streakBest,
    points_total: 0,
    score_overall: null,
    score_potensi: null,
    score_mansoskul: null,
    score_literasi: null,
    jpm_percent: null,
    jpm_category: null,
    nine_box_pos: null,
    riasec: null,
    talentDna: null,
    detail: null,
    violation_count: vCount,
    integrity_status: integrityStatus,
    integrity_events: (data.integrityEvents ?? []).map((ev, idx) => ({
      id: ev.id || `off_ev_${idx}_${now}`,
      event_type: ev.event_type,
      detail: ev.detail ?? null,
      created_at: ev.created_at,
    })),
    started_at: data.startedAt,
    expires_at: null,
    finished_at: data.finishedAt ?? now,
    subtests: normalizedSubtests,
    items: regradedItems,
  };

  const finalized = await finalizeAttempt(c.env, bank, draftAttempt, {
    finishedAt: data.finishedAt ?? now,
    finishReason: data.finishReason ?? 'offline_sync',
  });

  if (user) {
    const bookmarkSet = new Set(data.bookmarks ?? []);
    const progressEntries: Array<{ questionId: string; isCorrect: number | null; bookmark?: boolean }> = [];
    const seenQ = new Set<string>();
    for (const it of finalized.items) {
      if (it.answered_at !== null && it.is_correct !== null) {
        seenQ.add(it.question_id);
        progressEntries.push({
          questionId: it.question_id,
          isCorrect: it.is_correct,
          bookmark: bookmarkSet.has(it.question_id) ? true : undefined,
        });
      }
    }
    for (const bmQid of bookmarkSet) {
      if (!seenQ.has(bmQid) && bank.byId.has(bmQid)) {
        progressEntries.push({ questionId: bmQid, isCorrect: null, bookmark: true });
      }
    }
    if (progressEntries.length > 0) {
      await storeRpc(c.env, 'recordQuestionProgressBatch', {
        userId: user.id,
        entries: progressEntries,
        now,
      }).catch(() => {});
    }
  }

  return c.json({
    ok: true,
    alreadySynced: false,
    isGuest: !user,
    ownerUserId: user?.id ?? null,
    attemptId: finalized.id,
    syncedAt: finalized.finished_at ?? now,
    ...(user ? {} : { guestToken: guestOwner?.rawGuestToken ?? undefined, guestName: resolvedGuestName }),
    scoreOverall: finalized.score_overall,
    jpmPercent: finalized.jpm_percent,
    jpmCategory: finalized.jpm_category,
    pointsTotal: finalized.points_total,
    xpAwarded: user && finalized.answered_count > 0 && finalized.integrity_status !== 'flagged' ? Math.max(10, finalized.points_total) : 0,
  });
});

const GuestLookupSchema = z.object({
  guestTokens: z.array(z.string().max(100)).max(20).optional(),
  attemptIds: z.array(z.string().max(80)).max(50).optional(),
});

const GuestClaimSchema = z.object({
  attemptIds: z.array(z.string().min(4).max(80)).min(1).max(50),
  guestTokens: z.array(z.string().max(100)).max(20).optional(),
});

examRoutes.post('/attempts/guest-lookup', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `guest_lookup:${ip}`, 120, 10 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak permintaan pemeriksaan sesi guest.' }, 429);
  }

  const rawBody = await c.req.json().catch(() => ({}));
  const parsed = GuestLookupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Payload pemeriksaan sesi guest tidak valid' }, 400);
  }

  const hashes = await collectGuestTokenHashes(c, parsed.data.guestTokens);
  if (hashes.length === 0) {
    return c.json({ ok: true, attempts: [] });
  }

  await storeRpc(c.env, 'sweepExpiredAttempts', { guestTokenHashes: hashes }).catch(() => {});
  const { attempts } = await storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listGuestAttemptsByHashes', {
    guestTokenHashes: hashes,
    attemptIds: parsed.data.attemptIds,
  });
  return c.json({ ok: true, attempts: attempts.map(toGuestSummaryPayload) });
});

examRoutes.post('/attempts/guest-claim/preview', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) {
    return c.json({ ok: false, error: 'Login diperlukan untuk memeriksa hasil guest' }, 401);
  }

  const rawBody = await c.req.json().catch(() => ({}));
  const parsed = GuestLookupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Payload pratinjau klaim tidak valid' }, 400);
  }

  const hashes = await collectGuestTokenHashes(c, parsed.data.guestTokens);
  if (hashes.length === 0) {
    return c.json({ ok: true, attempts: [] });
  }

  await storeRpc(c.env, 'sweepExpiredAttempts', { guestTokenHashes: hashes }).catch(() => {});
  const { attempts } = await storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listGuestAttemptsByHashes', {
    guestTokenHashes: hashes,
    attemptIds: parsed.data.attemptIds,
  });
  const completed = attempts.filter((a) => a.status === 'completed' && a.answered_count > 0);
  return c.json({ ok: true, attempts: completed.map(toGuestSummaryPayload) });
});

examRoutes.post('/attempts/guest-claim', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) {
    return c.json({ ok: false, error: 'Login diperlukan untuk menyimpan hasil guest ke akun' }, 401);
  }

  const rl = await checkRateLimit(c.env, `guest_claim:${auth.user.id}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu sering memindahkan hasil guest. Coba sebentar lagi.' }, 429);
  }

  const rawBody = await c.req.json().catch(() => null);
  const parsed = GuestClaimSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Daftar sesi guest yang akan disimpan tidak valid' }, 400);
  }

  const hashes = await collectGuestTokenHashes(c, parsed.data.guestTokens);
  if (hashes.length === 0) {
    return c.json({ ok: false, error: 'Token guest perangkat tidak ditemukan.' }, 400);
  }

  await storeRpc(c.env, 'sweepExpiredAttempts', { guestTokenHashes: hashes }).catch(() => {});
  const { attempts: candidateAttempts } = await storeRpc<{ attempts: StoredAttempt[] }>(
    c.env,
    'listGuestAttemptsByHashes',
    {
      guestTokenHashes: hashes,
      attemptIds: parsed.data.attemptIds,
    }
  );

  const now = Date.now();
  const recomputedReports: Record<string, ReturnType<typeof computeMyAsnReport>> = {};
  if (auth.user.jenjang_target && auth.user.jenjang_target !== 'Ahli Pertama' && candidateAttempts.length > 0) {
    const bank = await getQuestionBank(c.env.DB);
    for (const att of candidateAttempts) {
      if (att.status !== 'completed') continue;
      const isFlash = att.mode === 'flashcard';
      const scoredRows: ScoredAnswerRow[] = [];
      for (const it of att.items) {
        if (isFlash && !(it.answered_at !== null || (it.served_at !== null && it.expires_at !== null && it.expires_at < now))) {
          continue;
        }
        const q = bank.byId.get(it.question_id);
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
      if (scoredRows.length > 0) {
        recomputedReports[att.id] = computeMyAsnReport(scoredRows, auth.user.jenjang_target);
      }
    }
  }

  const claimRes = await storeRpc<{
    ok: boolean;
    error?: string;
    claimedIds?: string[];
    skippedIds?: string[];
    xpAdded?: number;
    user?: UserRow;
  }>(c.env, 'claimGuestAttempts', {
    userId: auth.user.id,
    attemptIds: parsed.data.attemptIds,
    allowedGuestTokenHashes: hashes,
    recomputedReports,
    now,
  });

  if (!claimRes.ok || !claimRes.user) {
    return c.json({ ok: false, error: claimRes.error || 'Gagal menyimpan hasil guest ke akun' }, 400);
  }

  return c.json({
    ok: true,
    claimedIds: claimRes.claimedIds || [],
    skippedIds: claimRes.skippedIds || [],
    xpAdded: claimRes.xpAdded || 0,
    user: sanitizeUser(claimRes.user),
  });
});

examRoutes.delete('/attempts/guest-session', async (c) => {
  const rawBody = await c.req.json().catch(() => ({}));
  const parsed = GuestLookupSchema.safeParse(rawBody);
  const bodyTokens = parsed.success ? parsed.data.guestTokens : undefined;
  const bodyIds = parsed.success ? parsed.data.attemptIds : undefined;

  const hashes = await collectGuestTokenHashes(c, bodyTokens);
  if (hashes.length === 0) {
    return c.json({ ok: true, deleted: false });
  }

  await storeRpc(c.env, 'deleteGuestAttemptsByHashes', {
    guestTokenHashes: hashes,
    attemptIds: bodyIds,
  });

  if (!bodyIds || bodyIds.length === 0) {
    c.header(
      'Set-Cookie',
      serializeCookie('tryout_guest', '', {
        maxAge: 0,
        httpOnly: true,
        secure: isHttpsRequest(c.req.raw),
        sameSite: 'Lax',
      }),
      { append: true }
    );
  }

  return c.json({ ok: true, deleted: true });
});
