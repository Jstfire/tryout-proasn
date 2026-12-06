import { Hono } from 'hono';
import type { AppVariables, AttemptRow, Env, UserRow } from '../types';
import { getQuestionBank } from '../lib/question_cache';
import {
  GUEST_AVATAR_VALUE,
  opaqueGuestPublicId,
  resolveGuestDisplayName,
  sanitizeGuestName,
} from '../lib/guest';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';
import { storeRpc, type StoredAttempt, type UserProgressMap } from '../store_do';
import { sanitizeUser } from './auth';

export const profileMeRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
export const publicProfileRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
export const leaderboardRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

let lastLeaderboardSweepAt = 0;

export type TrainingMode =
  | 'simulasi_penuh'
  | 'flashcard'
  | 'blitz_sprint'
  | 'subtes_drill'
  | 'review_salah';

export type ProfileTab = 'akumulasi' | 'simulasi' | 'flashcard' | 'blitz' | 'drill' | 'review';
export type LeaderboardTab = ProfileTab;

const TAB_TO_MODE: Record<Exclude<ProfileTab, 'akumulasi'>, TrainingMode> = {
  simulasi: 'simulasi_penuh',
  flashcard: 'flashcard',
  blitz: 'blitz_sprint',
  drill: 'subtes_drill',
  review: 'review_salah',
};

const VALID_TABS = new Set<ProfileTab>(['akumulasi', 'simulasi', 'flashcard', 'blitz', 'drill', 'review']);

function parseTab(raw: string | undefined): ProfileTab {
  return raw && VALID_TABS.has(raw as ProfileTab) ? (raw as ProfileTab) : 'akumulasi';
}

function rankTierForScore(score: number | null, xp: number): string {
  if (score !== null && score >= 88) return 'Talenta Utama (Kotak 9)';
  if (score !== null && score >= 75) return 'Kandidat Unggul';
  if (xp >= 2000) return 'Pejuang ProASN Aktif';
  return 'Peserta ProASN';
}

function toLegacyAttemptSummary(a: StoredAttempt) {
  return {
    id: a.id,
    user_id: a.user_id,
    status: a.status || 'completed',
    mode: a.mode,
    set_id: a.set_id,
    subtest_filter: a.subtest_filter,
    score_overall: a.score_overall,
    score_potensi: a.score_potensi,
    score_mansoskul: a.score_mansoskul,
    score_literasi: a.score_literasi,
    jpm_percent: a.jpm_percent,
    jpm_category: a.jpm_category,
    nine_box_pos: a.nine_box_pos,
    answered_count: a.answered_count,
    correct_count: a.correct_count,
    total_questions: a.total_questions,
    points_total: a.points_total,
    streak_best: a.streak_best,
    integrity_status: a.integrity_status,
    violation_count: a.violation_count,
    integrity_events: a.integrity_events || [],
    started_at: a.started_at,
    finished_at: a.finished_at,
    finish_reason: a.finish_reason ?? null,
    riasec: a.riasec,
    talentDna: a.talentDna,
    detail: a.detail,
  };
}

type AttemptSummary = ReturnType<typeof toLegacyAttemptSummary>;

function toSlimAttempt(a: AttemptSummary) {
  return {
    id: a.id,
    status: a.status || 'completed',
    mode: a.mode,
    set_id: a.set_id,
    subtest_filter: a.subtest_filter,
    score_overall: a.score_overall,
    jpm_category: a.jpm_category,
    answered_count: a.answered_count,
    correct_count: a.correct_count,
    total_questions: a.total_questions,
    points_total: a.points_total,
    streak_best: a.streak_best,
    integrity_status: a.integrity_status,
    violation_count: a.violation_count || 0,
    integrity_events:
      a.integrity_status === 'flagged' || (a.violation_count || 0) > 0
        ? (a.integrity_events || []).slice(-50).map((ev) => ({
            id: ev.id,
            eventType: ev.event_type,
            detail: ev.detail ?? null,
            createdAt: ev.created_at,
          }))
        : [],
    finished_at: a.finished_at,
    started_at: a.started_at,
    finish_reason: a.finish_reason ?? null,
  };
}

function toReportPayload(a: AttemptSummary) {
  return {
    scoreOverall: a.score_overall,
    scorePotensi: a.score_potensi,
    scoreMansoskul: a.score_mansoskul,
    scoreLiterasi: a.score_literasi,
    jpmPercent: a.jpm_percent,
    jpmCategory: a.jpm_category,
    nineBoxPos: a.nine_box_pos,
    riasec: a.riasec,
    talentDna: a.talentDna,
    detail: a.detail,
  };
}

function calcModeStats(list: AttemptSummary[]) {
  let bestScore: number | null = null;
  let totalAnswered = 0;
  let totalCorrect = 0;
  let totalPoints = 0;
  let bestStreak = 0;
  for (const a of list) {
    totalAnswered += a.answered_count || 0;
    totalCorrect += a.correct_count || 0;
    totalPoints += a.points_total || 0;
    if ((a.streak_best || 0) > bestStreak) bestStreak = a.streak_best || 0;
    if (a.score_overall !== null && a.score_overall !== undefined) {
      bestScore = bestScore === null ? a.score_overall : Math.max(bestScore, a.score_overall);
    }
  }
  return {
    sessions: list.length,
    totalAnswered,
    totalCorrect,
    totalPoints,
    bestScore: bestScore !== null ? Math.round(bestScore * 10) / 10 : null,
    bestStreak,
  };
}

async function aggregateUserItems(
  env: Env,
  userId: string,
  modeFilter: 'all' | TrainingMode,
  attemptId?: string
): Promise<ScoredAnswerRow[]> {
  const bank = await getQuestionBank(env.DB);
  const doRes = await storeRpc<{ attempts: StoredAttempt[] }>(env, 'listUserAttempts', { userId });
  const rows: ScoredAnswerRow[] = [];
  const coveredAttemptIds = new Set<string>();

  for (const att of doRes.attempts) {
    if (att.status !== 'completed' || att.integrity_status === 'flagged') continue;
    coveredAttemptIds.add(att.id);
    if (attemptId && att.id !== attemptId) continue;
    if (!attemptId && modeFilter !== 'all' && att.mode !== modeFilter) continue;

    for (const it of att.items) {
      if (att.mode === 'flashcard' && it.answered_at === null && it.served_at === null) continue;
      const q = bank.byId.get(it.question_id);
      if (!q) continue;
      rows.push({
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
  }

  // Merge any historical D1 attempts not yet in DO
  try {
    let sql = `
      SELECT a.id as att_id, ai.question_id, q.section_code, q.sub_category, q.competency_tag, q.question_type,
             ai.selected_canonical_key, q.option_weights_json, ai.is_correct, ai.earned_score, ai.max_score, ai.response_ms
      FROM attempt_items ai
      JOIN attempts a ON a.id = ai.attempt_id
      JOIN questions q ON q.id = ai.question_id
      WHERE a.user_id = ? AND a.status = 'completed' AND a.integrity_status != 'flagged'
        AND (a.mode != 'flashcard' OR ai.answered_at IS NOT NULL OR ai.served_at IS NOT NULL)
    `;
    const binds: any[] = [userId];
    if (attemptId) {
      sql += ' AND a.id = ?';
      binds.push(attemptId);
    } else if (modeFilter !== 'all') {
      sql += ' AND a.mode = ?';
      binds.push(modeFilter);
    }
    const d1Res = await env.DB.prepare(sql).bind(...binds).all<ScoredAnswerRow & { att_id: string }>();
    for (const r of d1Res.results) {
      if (!coveredAttemptIds.has(r.att_id)) {
        rows.push(r);
      }
    }
  } catch {
    // D1 optional fallback
  }

  return rows;
}

profileMeRoutes.get('/me', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Silakan login untuk melihat profil MyASN pribadi' }, 401);

  const tab = parseTab(c.req.query('tab'));
  const attemptId = c.req.query('attemptId') || undefined;
  const user = auth.user;

  await storeRpc(c.env, 'sweepExpiredAttempts', { userId: user.id }).catch(() => {});

  const [bank, doRes, progressRes, activeRes] = await Promise.all([
    getQuestionBank(c.env.DB),
    storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listUserAttempts', { userId: user.id }),
    storeRpc<{ progress: UserProgressMap }>(c.env, 'getUserProgress', { userId: user.id }),
    storeRpc<{ attempts?: any[] }>(c.env, 'listActiveAttemptsForOwner', {
      userId: user.id,
      guestTokenHash: null,
    }).catch(() => ({ attempts: [] })),
  ]);

  const subtestTitles: Record<string, string> = {
    potensi: 'Potensi Kognitif',
    mansoskul: 'Kompetensi Manajerial & Sosial Kultural',
    literasi_digital: 'Literasi Digital ASN',
    tripatha: 'Tripatha Karier (RIASEC)',
    talent_dna: 'Talent DNA (45 Bakat Alami)',
    scorable: 'Semua Subtes Bernilai',
    all: 'Semua Subtes',
    mixed: 'Review Soal Salah & Bookmark',
  };
  for (const s of bank.subtests) {
    subtestTitles[s.id] = s.title;
  }

  const completedDo = doRes.attempts.filter((a) => a.status === 'completed');
  const seenAttIds = new Set(completedDo.map((a) => a.id));

  const weakIds = new Set<string>();
  for (const [qid, entry] of Object.entries(progressRes.progress || {})) {
    if (entry.wrong > 0 || entry.bm === 1) weakIds.add(qid);
  }
  for (const a of completedDo) {
    for (const it of a.items || []) {
      if (it.answered_at !== null && it.is_correct === 0) {
        weakIds.add(it.question_id);
      }
    }
  }

  let d1Attempts: AttemptRow[] = [];
  try {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attempts WHERE user_id = ? AND status = 'completed' ORDER BY finished_at DESC LIMIT 50`
    )
      .bind(user.id)
      .all<AttemptRow>();
    d1Attempts = res.results.filter((a) => !seenAttIds.has(a.id));
  } catch {
    d1Attempts = [];
  }

  const allCompleted: AttemptSummary[] = [
    ...completedDo.map(toLegacyAttemptSummary),
    ...d1Attempts.map((a) => ({
      id: a.id,
      user_id: a.user_id,
      status: a.status || 'completed',
      mode: a.mode,
      set_id: a.set_id,
      subtest_filter: a.subtest_filter,
      score_overall: a.score_overall,
      score_potensi: a.score_potensi,
      score_mansoskul: a.score_mansoskul,
      score_literasi: a.score_literasi,
      jpm_percent: a.jpm_percent,
      jpm_category: a.jpm_category,
      nine_box_pos: a.nine_box_pos,
      answered_count: a.answered_count,
      correct_count: a.correct_count,
      total_questions: a.total_questions,
      points_total: a.points_total,
      streak_best: a.streak_best,
      integrity_status: a.integrity_status,
      violation_count: a.violation_count,
      integrity_events: [] as StoredAttempt['integrity_events'],
      started_at: a.started_at,
      finished_at: a.finished_at,
      finish_reason: null,
      riasec: a.riasec_json ? JSON.parse(a.riasec_json) : null,
      talentDna: a.talent_dna_json ? JSON.parse(a.talent_dna_json) : null,
      detail: a.detail_report_json ? JSON.parse(a.detail_report_json) : null,
    })),
  ].sort((a, b) => (b.finished_at || 0) - (a.finished_at || 0));

  const simList = allCompleted.filter((a) => a.mode === 'simulasi_penuh');
  const flashList = allCompleted.filter((a) => a.mode === 'flashcard');
  const blitzList = allCompleted.filter((a) => a.mode === 'blitz_sprint');
  const drillList = allCompleted.filter((a) => a.mode === 'subtes_drill');
  const reviewList = allCompleted.filter((a) => a.mode === 'review_salah');

  const simStats = calcModeStats(simList);
  const fcStats = calcModeStats(flashList);
  const blitzStats = calcModeStats(blitzList);
  const drillStats = calcModeStats(drillList);
  const reviewStats = calcModeStats(reviewList);

  const flashStats = {
    sessions: fcStats.sessions,
    totalCards: fcStats.totalAnswered,
    totalCorrect: fcStats.totalCorrect,
    totalPoints: fcStats.totalPoints,
    bestStreak: fcStats.bestStreak,
  };

  const simAttempts = simList.slice(0, 30);
  const activeMode = tab === 'akumulasi' ? null : TAB_TO_MODE[tab];
  const modeAttemptsFull = (activeMode ? allCompleted.filter((a) => a.mode === activeMode) : allCompleted).slice(0, 30);

  let report = null;
  let selectedAttemptMeta: AttemptSummary | null = null;

  if (tab === 'simulasi') {
    const targetAttId = attemptId || simAttempts[0]?.id;
    if (targetAttId) {
      selectedAttemptMeta = simAttempts.find((a) => a.id === targetAttId) || null;
      if (selectedAttemptMeta) {
        report = toReportPayload(selectedAttemptMeta);
      }
    }
  } else if (tab !== 'akumulasi' && attemptId) {
    selectedAttemptMeta = modeAttemptsFull.find((a) => a.id === attemptId) || null;
    if (selectedAttemptMeta) {
      report = toReportPayload(selectedAttemptMeta);
    }
  }

  if (!report && tab !== 'simulasi') {
    const rows = await aggregateUserItems(c.env, user.id, activeMode ?? 'all');
    if (rows.length > 0) {
      report = computeMyAsnReport(rows, user.jenjang_target);
    } else if (modeAttemptsFull[0]) {
      report = toReportPayload(modeAttemptsFull[0]);
    }
  }

  const slimModeAttempts = modeAttemptsFull.map(toSlimAttempt);
  const archivedDo = doRes.attempts
    .filter((a) => a.status === 'abandoned')
    .map(toLegacyAttemptSummary);
  const archivedForTab = activeMode ? archivedDo.filter((a) => a.mode === activeMode) : archivedDo;
  const recentCombined = [...modeAttemptsFull, ...archivedForTab]
    .sort((a, b) => (b.finished_at || b.started_at || 0) - (a.finished_at || a.started_at || 0))
    .slice(0, 25)
    .map(toSlimAttempt);

  return c.json({
    ok: true,
    tab,
    user: sanitizeUser(user),
    rankTier: rankTierForScore(report?.scoreOverall ?? null, user.xp),
    summary: {
      totalSessions: allCompleted.length,
      totalAnswered: allCompleted.reduce((acc, a) => acc + (a.answered_count || 0), 0),
      totalCorrect: allCompleted.reduce((acc, a) => acc + (a.correct_count || 0), 0),
      totalPoints: allCompleted.reduce((acc, a) => acc + (a.points_total || 0), 0),
      simulasiCount: simAttempts.length,
      flashcard: flashStats,
      byMode: {
        simulasi_penuh: simStats,
        flashcard: fcStats,
        blitz_sprint: blitzStats,
        subtes_drill: drillStats,
        review_salah: reviewStats,
      },
    },
    simulasiAttempts: simAttempts.map(toSlimAttempt),
    modeAttempts: slimModeAttempts,
    recentAttempts: recentCombined,
    subtestTitles,
    selectedAttemptId: selectedAttemptMeta?.id ?? null,
    weakSpotCount: weakIds.size,
    activeAttempts: activeRes.attempts || [],
    report,
  });
});

// STRICT PRIVACY ENDPOINT:
// When viewing /:username, return ONLY public identity + Tripatha RIASEC!
publicProfileRoutes.get('/:username', async (c) => {
  const uname = c.req.param('username').trim();
  const ident = uname.toLowerCase();
  let target = (await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByIdentifier', { identifier: ident })).user;
  if (!target) {
    try {
      target = await c.env.DB.prepare('SELECT * FROM users WHERE lower(username) = ? LIMIT 1')
        .bind(ident)
        .first<UserRow>();
    } catch {
      target = null;
    }
  }

  if (!target) {
    return c.json({ ok: false, error: 'Profil peserta tidak ditemukan' }, 404);
  }

  const auth = c.get('auth');
  const isOwnProfile = Boolean(auth.user && auth.user.id === target.id);

  await storeRpc(c.env, 'sweepExpiredAttempts', { userId: target.id }).catch(() => {});
  const allItems = await aggregateUserItems(c.env, target.id, 'all');
  const tripathaItems = allItems.filter((r) => r.section_code === 'tripatha');
  const tripathaComputed = tripathaItems.length > 0 ? computeMyAsnReport(tripathaItems, target.jenjang_target) : null;

  return c.json({
    ok: true,
    isOwnProfile,
    privacyMode: 'public_restricted',
    profile: {
      name: target.name,
      username: target.username,
      avatarType: target.avatar_type,
      avatarValue: target.avatar_value,
      instansi: target.instansi,
      jabatan: target.jabatan,
      jenjangTarget: target.jenjang_target,
      bio: target.bio,
      xp: target.xp,
      streakBest: target.streak_best,
      rankTier: rankTierForScore(null, target.xp),
      joinedAt: target.created_at,
    },
    tripatha: tripathaComputed?.riasec ?? null,
  });
});

// 6-Tab Leaderboard covering all 5 training modes + total accumulation
// (Scorable subtests ONLY! Excludes flagged & zero-answer empty sessions)
leaderboardRoutes.get('/', async (c) => {
  const tab = parseTab(c.req.query('tab'));
  const setId = c.req.query('setId') || 'all';
  const view = c.req.query('view') === 'attempts' ? 'attempts' : 'best';
  const subtest = c.req.query('subtest') || 'all';
  const rawParticipant = (c.req.query('participant') || 'user').toLowerCase();
  const participant: 'user' | 'guest' | 'all' =
    rawParticipant === 'guest' || rawParticipant === 'all' ? rawParticipant : 'user';

  const now = Date.now();
  if (now - lastLeaderboardSweepAt > 30_000) {
    lastLeaderboardSweepAt = now;
    await storeRpc(c.env, 'sweepExpiredAttempts', { limit: 25 }).catch(() => {});
  }

  const [bank, { users: doUsers }, { attempts: doAttempts }] = await Promise.all([
    getQuestionBank(c.env.DB),
    storeRpc<{ users: UserRow[] }>(c.env, 'listAllUsers'),
    storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listCompletedAttempts'),
  ]);

  const userMap = new Map<string, UserRow>();
  for (const u of doUsers) userMap.set(u.id, u);

  try {
    const d1Users = await c.env.DB.prepare('SELECT * FROM users').all<UserRow>();
    for (const u of d1Users.results) {
      if (!userMap.has(u.id)) userMap.set(u.id, u);
    }
  } catch {
    // ignore D1 error
  }

  interface LbAtt {
    id: string;
    user_id: string | null;
    guest_token_hash: string | null;
    guest_name: string | null;
    mode: string;
    set_id: string | null;
    subtest_filter: string | null;
    score_overall: number | null;
    jpm_percent: number | null;
    jpm_category: string | null;
    points_total: number;
    answered_count: number;
    correct_count: number;
    streak_best: number;
    integrity_status: string;
    finished_at: number | null;
  }

  const attMap = new Map<string, LbAtt>();
  for (const a of doAttempts) {
    if (a.status !== 'completed' || a.integrity_status === 'flagged') continue;
    attMap.set(a.id, {
      id: a.id,
      user_id: a.user_id,
      guest_token_hash: a.guest_token_hash ?? null,
      guest_name: a.guest_name ?? null,
      mode: a.mode,
      set_id: a.set_id,
      subtest_filter: a.subtest_filter,
      score_overall: a.score_overall,
      jpm_percent: a.jpm_percent,
      jpm_category: a.jpm_category,
      points_total: a.points_total,
      answered_count: a.answered_count,
      correct_count: a.correct_count,
      streak_best: a.streak_best,
      integrity_status: a.integrity_status,
      finished_at: a.finished_at,
    });
  }

  try {
    const d1Atts = await c.env.DB.prepare(
      `SELECT id, user_id, guest_token_hash, mode, set_id, subtest_filter, score_overall, jpm_percent, jpm_category,
              points_total, answered_count, correct_count, streak_best, integrity_status, finished_at
       FROM attempts
       WHERE status = 'completed' AND integrity_status != 'flagged'
         AND score_overall IS NOT NULL AND answered_count > 0
       ORDER BY finished_at DESC LIMIT 300`
    ).all<Omit<LbAtt, 'guest_name'>>();
    for (const a of d1Atts.results) {
      if (!attMap.has(a.id)) attMap.set(a.id, { ...a, guest_name: null });
    }
  } catch {
    // ignore D1 error
  }

  const cleanAtts = Array.from(attMap.values()).filter(
    (a) => a.score_overall !== null && a.answered_count > 0 && (a.user_id ? userMap.has(a.user_id) : true)
  );
  const scopedAtts =
    participant === 'user'
      ? cleanAtts.filter((a) => Boolean(a.user_id))
      : participant === 'guest'
      ? cleanAtts.filter((a) => !a.user_id)
      : cleanAtts;

  const ownerKeyOf = (a: LbAtt): string => {
    if (a.user_id) return a.user_id;
    return a.guest_token_hash ? `guest:${a.guest_token_hash}` : `guest_att:${a.id}`;
  };

  const guestLatestNameMap = new Map<string, { name: string; ts: number }>();
  const guestSampleMap = new Map<string, LbAtt>();
  for (const a of cleanAtts) {
    if (a.user_id) continue;
    const key = ownerKeyOf(a);
    const ts = a.finished_at ?? 0;
    const prevSample = guestSampleMap.get(key);
    if (!prevSample || ts >= (prevSample.finished_at ?? 0)) {
      guestSampleMap.set(key, a);
    }
    const cleanName = sanitizeGuestName(a.guest_name);
    if (cleanName) {
      const prev = guestLatestNameMap.get(key);
      if (!prev || ts >= prev.ts) {
        guestLatestNameMap.set(key, { name: cleanName, ts });
      }
    }
  }

  const resolveParticipant = (ownerKey: string, sampleAtt?: LbAtt) => {
    const u = userMap.get(ownerKey);
    if (u) {
      return {
        isGuest: false,
        userId: u.id,
        name: u.name,
        username: u.username,
        avatarType: u.avatar_type,
        avatarValue: u.avatar_value,
        instansi: u.instansi,
      };
    }
    const attRef = sampleAtt || guestSampleMap.get(ownerKey);
    const seed = attRef?.guest_token_hash || attRef?.id || ownerKey;
    const preferredName = attRef?.guest_name || guestLatestNameMap.get(ownerKey)?.name || null;
    return {
      isGuest: true,
      userId: opaqueGuestPublicId(ownerKey),
      name: resolveGuestDisplayName(preferredName, seed),
      username: '',
      avatarType: 'preset',
      avatarValue: GUEST_AVATAR_VALUE,
      instansi: 'Mode Guest',
    };
  };

  const sectionSubtestIds = new Map<string, Set<string>>();
  for (const s of bank.subtests) {
    if (s.is_scorable !== 1) continue;
    let set = sectionSubtestIds.get(s.section_code);
    if (!set) {
      set = new Set<string>();
      sectionSubtestIds.set(s.section_code, set);
    }
    set.add(s.id);
  }

  const subtestOptions = [
    { id: 'potensi', title: 'Semua Potensi Kognitif', sectionCode: 'potensi' },
    { id: 'mansoskul', title: 'Semua Mansoskul', sectionCode: 'mansoskul' },
    { id: 'literasi_digital', title: 'Semua Literasi Digital', sectionCode: 'literasi_digital' },
    ...bank.subtests
      .filter((s) => s.is_scorable === 1)
      .map((s) => ({ id: s.id, title: s.title, sectionCode: s.section_code })),
  ];

  if (tab === 'simulasi') {
    const hasSet = setId !== 'all' && /^set_[1-5]$/.test(setId);
    const simAtts = scopedAtts.filter((a) => a.mode === 'simulasi_penuh' && (!hasSet || a.set_id === setId));

    if (view === 'attempts') {
      simAtts.sort(
        (a, b) =>
          (b.score_overall ?? 0) - (a.score_overall ?? 0) ||
          b.points_total - a.points_total ||
          (a.finished_at ?? 0) - (b.finished_at ?? 0)
      );
      return c.json({
        ok: true,
        tab,
        participant,
        setId,
        view,
        entries: simAtts.slice(0, 50).map((r, i) => {
          const p = resolveParticipant(ownerKeyOf(r), r);
          return {
            rank: i + 1,
            attemptId: r.id,
            setId: r.set_id,
            isGuest: p.isGuest,
            userId: p.userId,
            name: p.name,
            username: p.username,
            avatarType: p.avatarType,
            avatarValue: p.avatarValue,
            instansi: p.instansi,
            score: Math.round((r.score_overall ?? 0) * 10) / 10,
            jpmPercent: r.jpm_percent,
            jpmCategory: r.jpm_category,
            points: r.points_total,
            integrityStatus: r.integrity_status,
            finishedAt: r.finished_at,
          };
        }),
      });
    }

    const bestByUser = new Map<
      string,
      { bestScore: number; bestJpm: number | null; count: number; bestPoints: number; lastAt: number }
    >();
    for (const a of simAtts) {
      const oKey = ownerKeyOf(a);
      const prev = bestByUser.get(oKey);
      const sc = a.score_overall ?? 0;
      if (!prev) {
        bestByUser.set(oKey, {
          bestScore: sc,
          bestJpm: a.jpm_percent,
          count: 1,
          bestPoints: a.points_total,
          lastAt: a.finished_at ?? 0,
        });
      } else {
        bestByUser.set(oKey, {
          bestScore: Math.max(prev.bestScore, sc),
          bestJpm: Math.max(prev.bestJpm ?? 0, a.jpm_percent ?? 0) || prev.bestJpm,
          count: prev.count + 1,
          bestPoints: Math.max(prev.bestPoints, a.points_total),
          lastAt: Math.max(prev.lastAt, a.finished_at ?? 0),
        });
      }
    }

    const sortedBest = Array.from(bestByUser.entries()).sort(
      (a, b) => b[1].bestScore - a[1].bestScore || b[1].bestPoints - a[1].bestPoints
    );
    return c.json({
      ok: true,
      tab,
      participant,
      setId,
      view: 'best',
      entries: sortedBest.slice(0, 50).map(([oKey, agg], i) => {
        const p = resolveParticipant(oKey);
        return {
          rank: i + 1,
          isGuest: p.isGuest,
          userId: p.userId,
          name: p.name,
          username: p.username,
          avatarType: p.avatarType,
          avatarValue: p.avatarValue,
          instansi: p.instansi,
          score: Math.round(agg.bestScore * 10) / 10,
          jpmPercent: agg.bestJpm ? Math.round(agg.bestJpm * 10) / 10 : null,
          attemptCount: agg.count,
          points: agg.bestPoints,
          finishedAt: agg.lastAt,
        };
      }),
    });
  }

  if (tab === 'flashcard') {
    const fcAtts = scopedAtts.filter((a) => a.mode === 'flashcard');
    const byUser = new Map<
      string,
      { totalPoints: number; totalCards: number; totalCorrect: number; bestStreak: number; count: number }
    >();
    for (const a of fcAtts) {
      const oKey = ownerKeyOf(a);
      const prev = byUser.get(oKey) || {
        totalPoints: 0,
        totalCards: 0,
        totalCorrect: 0,
        bestStreak: 0,
        count: 0,
      };
      byUser.set(oKey, {
        totalPoints: prev.totalPoints + a.points_total,
        totalCards: prev.totalCards + a.answered_count,
        totalCorrect: prev.totalCorrect + a.correct_count,
        bestStreak: Math.max(prev.bestStreak, a.streak_best),
        count: prev.count + 1,
      });
    }
    const sorted = Array.from(byUser.entries()).sort(
      (a, b) => b[1].totalPoints - a[1].totalPoints || b[1].totalCorrect - a[1].totalCorrect
    );
    return c.json({
      ok: true,
      tab,
      participant,
      entries: sorted.slice(0, 50).map(([oKey, agg], i) => {
        const p = resolveParticipant(oKey);
        const cards = Math.max(1, agg.totalCards);
        return {
          rank: i + 1,
          isGuest: p.isGuest,
          userId: p.userId,
          name: p.name,
          username: p.username,
          avatarType: p.avatarType,
          avatarValue: p.avatarValue,
          instansi: p.instansi,
          score: Math.round((agg.totalCorrect / cards) * 1000) / 10,
          points: agg.totalPoints,
          totalCards: agg.totalCards,
          bestStreak: agg.bestStreak,
          attemptCount: agg.count,
        };
      }),
    });
  }

  if (tab === 'blitz') {
    const bzAtts = scopedAtts.filter((a) => a.mode === 'blitz_sprint');

    if (view === 'attempts') {
      bzAtts.sort(
        (a, b) =>
          (b.score_overall ?? 0) - (a.score_overall ?? 0) ||
          b.points_total - a.points_total ||
          (a.finished_at ?? 0) - (b.finished_at ?? 0)
      );
      return c.json({
        ok: true,
        tab,
        participant,
        view,
        entries: bzAtts.slice(0, 50).map((r, i) => {
          const p = resolveParticipant(ownerKeyOf(r), r);
          return {
            rank: i + 1,
            attemptId: r.id,
            isGuest: p.isGuest,
            userId: p.userId,
            name: p.name,
            username: p.username,
            avatarType: p.avatarType,
            avatarValue: p.avatarValue,
            instansi: p.instansi,
            score: Math.round((r.score_overall ?? 0) * 10) / 10,
            points: r.points_total,
            answeredCount: r.answered_count,
            correctCount: r.correct_count,
            bestStreak: r.streak_best,
            finishedAt: r.finished_at,
          };
        }),
      });
    }

    const bestByUser = new Map<
      string,
      { bestScore: number; bestPoints: number; totalPoints: number; bestStreak: number; count: number; lastAt: number }
    >();
    for (const a of bzAtts) {
      const oKey = ownerKeyOf(a);
      const prev = bestByUser.get(oKey);
      const sc = a.score_overall ?? 0;
      if (!prev) {
        bestByUser.set(oKey, {
          bestScore: sc,
          bestPoints: a.points_total,
          totalPoints: a.points_total,
          bestStreak: a.streak_best,
          count: 1,
          lastAt: a.finished_at ?? 0,
        });
      } else {
        bestByUser.set(oKey, {
          bestScore: Math.max(prev.bestScore, sc),
          bestPoints: Math.max(prev.bestPoints, a.points_total),
          totalPoints: prev.totalPoints + a.points_total,
          bestStreak: Math.max(prev.bestStreak, a.streak_best),
          count: prev.count + 1,
          lastAt: Math.max(prev.lastAt, a.finished_at ?? 0),
        });
      }
    }

    const sortedBest = Array.from(bestByUser.entries()).sort(
      (a, b) => b[1].bestScore - a[1].bestScore || b[1].bestPoints - a[1].bestPoints
    );
    return c.json({
      ok: true,
      tab,
      participant,
      view: 'best',
      entries: sortedBest.slice(0, 50).map(([oKey, agg], i) => {
        const p = resolveParticipant(oKey);
        return {
          rank: i + 1,
          isGuest: p.isGuest,
          userId: p.userId,
          name: p.name,
          username: p.username,
          avatarType: p.avatarType,
          avatarValue: p.avatarValue,
          instansi: p.instansi,
          score: Math.round(agg.bestScore * 10) / 10,
          points: agg.bestPoints,
          totalPoints: agg.totalPoints,
          bestStreak: agg.bestStreak,
          attemptCount: agg.count,
          finishedAt: agg.lastAt,
        };
      }),
    });
  }

  if (tab === 'drill') {
    const allowedSecSubs = subtest !== 'all' ? sectionSubtestIds.get(subtest) : undefined;
    const drillAtts = scopedAtts.filter((a) => {
      if (a.mode !== 'subtes_drill') return false;
      if (subtest === 'all') return true;
      if (a.subtest_filter === subtest) return true;
      return Boolean(allowedSecSubs && a.subtest_filter && allowedSecSubs.has(a.subtest_filter));
    });

    const byUser = new Map<
      string,
      {
        totalPoints: number;
        scoreSum: number;
        totalAnswered: number;
        totalCorrect: number;
        bestStreak: number;
        count: number;
        subtests: Set<string>;
      }
    >();
    for (const a of drillAtts) {
      const oKey = ownerKeyOf(a);
      const prev = byUser.get(oKey) || {
        totalPoints: 0,
        scoreSum: 0,
        totalAnswered: 0,
        totalCorrect: 0,
        bestStreak: 0,
        count: 0,
        subtests: new Set<string>(),
      };
      if (a.subtest_filter) prev.subtests.add(a.subtest_filter);
      byUser.set(oKey, {
        totalPoints: prev.totalPoints + a.points_total,
        scoreSum: prev.scoreSum + (a.score_overall ?? 0),
        totalAnswered: prev.totalAnswered + a.answered_count,
        totalCorrect: prev.totalCorrect + a.correct_count,
        bestStreak: Math.max(prev.bestStreak, a.streak_best),
        count: prev.count + 1,
        subtests: prev.subtests,
      });
    }

    const sorted = Array.from(byUser.entries()).sort(
      (a, b) =>
        b[1].totalPoints - a[1].totalPoints ||
        b[1].scoreSum / Math.max(1, b[1].count) - a[1].scoreSum / Math.max(1, a[1].count)
    );
    return c.json({
      ok: true,
      tab,
      participant,
      subtest,
      subtestOptions,
      entries: sorted.slice(0, 50).map(([oKey, agg], i) => {
        const p = resolveParticipant(oKey);
        return {
          rank: i + 1,
          isGuest: p.isGuest,
          userId: p.userId,
          name: p.name,
          username: p.username,
          avatarType: p.avatarType,
          avatarValue: p.avatarValue,
          instansi: p.instansi,
          score: Math.round((agg.scoreSum / Math.max(1, agg.count)) * 10) / 10,
          points: agg.totalPoints,
          totalAnswered: agg.totalAnswered,
          totalCorrect: agg.totalCorrect,
          bestStreak: agg.bestStreak,
          attemptCount: agg.count,
          subtestCount: agg.subtests.size || 1,
        };
      }),
    });
  }

  if (tab === 'review') {
    const revAtts = scopedAtts.filter((a) => a.mode === 'review_salah');
    const byUser = new Map<
      string,
      { totalPoints: number; totalAnswered: number; totalCorrect: number; bestStreak: number; count: number }
    >();
    for (const a of revAtts) {
      const oKey = ownerKeyOf(a);
      const prev = byUser.get(oKey) || {
        totalPoints: 0,
        totalAnswered: 0,
        totalCorrect: 0,
        bestStreak: 0,
        count: 0,
      };
      byUser.set(oKey, {
        totalPoints: prev.totalPoints + a.points_total,
        totalAnswered: prev.totalAnswered + a.answered_count,
        totalCorrect: prev.totalCorrect + a.correct_count,
        bestStreak: Math.max(prev.bestStreak, a.streak_best),
        count: prev.count + 1,
      });
    }
    const sorted = Array.from(byUser.entries()).sort(
      (a, b) => b[1].totalPoints - a[1].totalPoints || b[1].totalCorrect - a[1].totalCorrect
    );
    return c.json({
      ok: true,
      tab,
      participant,
      entries: sorted.slice(0, 50).map(([oKey, agg], i) => {
        const p = resolveParticipant(oKey);
        const ans = Math.max(1, agg.totalAnswered);
        return {
          rank: i + 1,
          isGuest: p.isGuest,
          userId: p.userId,
          name: p.name,
          username: p.username,
          avatarType: p.avatarType,
          avatarValue: p.avatarValue,
          instansi: p.instansi,
          score: Math.round((agg.totalCorrect / ans) * 1000) / 10,
          points: agg.totalPoints,
          totalAnswered: agg.totalAnswered,
          totalCorrect: agg.totalCorrect,
          bestStreak: agg.bestStreak,
          attemptCount: agg.count,
        };
      }),
    });
  }

  // Akumulasi Total: mencakup seluruh 5 metode latihan (Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, Review Salah)
  const akByUser = new Map<
    string,
    {
      totalPoints: number;
      scoreSum: number;
      totalAnswered: number;
      bestStreak: number;
      count: number;
      modeCounts: Record<TrainingMode, number>;
    }
  >();
  for (const a of scopedAtts) {
    const oKey = ownerKeyOf(a);
    const prev = akByUser.get(oKey) || {
      totalPoints: 0,
      scoreSum: 0,
      totalAnswered: 0,
      bestStreak: 0,
      count: 0,
      modeCounts: {
        simulasi_penuh: 0,
        flashcard: 0,
        blitz_sprint: 0,
        subtes_drill: 0,
        review_salah: 0,
      },
    };
    if (a.mode in prev.modeCounts) {
      prev.modeCounts[a.mode as TrainingMode] += 1;
    }
    akByUser.set(oKey, {
      totalPoints: prev.totalPoints + a.points_total,
      scoreSum: prev.scoreSum + (a.score_overall ?? 0),
      totalAnswered: prev.totalAnswered + a.answered_count,
      bestStreak: Math.max(prev.bestStreak, a.streak_best),
      count: prev.count + 1,
      modeCounts: prev.modeCounts,
    });
  }
  const akSorted = Array.from(akByUser.entries()).sort(
    (a, b) =>
      b[1].totalPoints - a[1].totalPoints ||
      b[1].scoreSum / Math.max(1, b[1].count) - a[1].scoreSum / Math.max(1, a[1].count)
  );
  return c.json({
    ok: true,
    tab: 'akumulasi',
    participant,
    entries: akSorted.slice(0, 50).map(([oKey, agg], i) => {
      const p = resolveParticipant(oKey);
      return {
        rank: i + 1,
        isGuest: p.isGuest,
        userId: p.userId,
        name: p.name,
        username: p.username,
        avatarType: p.avatarType,
        avatarValue: p.avatarValue,
        instansi: p.instansi,
        score: Math.round((agg.scoreSum / Math.max(1, agg.count)) * 10) / 10,
        points: agg.totalPoints,
        totalAnswered: agg.totalAnswered,
        bestStreak: agg.bestStreak,
        attemptCount: agg.count,
        modeCounts: agg.modeCounts,
      };
    }),
  });
});
