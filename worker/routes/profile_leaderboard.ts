import { Hono } from 'hono';
import type { AppVariables, AttemptRow, Env, UserRow } from '../types';
import { getQuestionBank } from '../lib/question_cache';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';
import { storeRpc, type StoredAttempt } from '../store_do';
import { sanitizeUser } from './auth';

export const profileMeRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
export const publicProfileRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
export const leaderboardRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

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
    mode: a.mode,
    set_id: a.set_id,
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
    started_at: a.started_at,
    finished_at: a.finished_at,
    riasec: a.riasec,
    talentDna: a.talentDna,
    detail: a.detail,
  };
}

async function aggregateUserItems(
  env: Env,
  userId: string,
  modeFilter: 'all' | 'simulasi_penuh' | 'flashcard',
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
    } else if (modeFilter === 'simulasi_penuh') {
      sql += " AND a.mode = 'simulasi_penuh'";
    } else if (modeFilter === 'flashcard') {
      sql += " AND a.mode = 'flashcard'";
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

  const tab = (c.req.query('tab') || 'akumulasi') as 'akumulasi' | 'simulasi' | 'flashcard';
  const attemptId = c.req.query('attemptId') || undefined;
  const user = auth.user;

  const doRes = await storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listUserAttempts', { userId: user.id });
  const completedDo = doRes.attempts.filter((a) => a.status === 'completed');
  const seenAttIds = new Set(completedDo.map((a) => a.id));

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

  const allCompleted = [
    ...completedDo.map(toLegacyAttemptSummary),
    ...d1Attempts.map((a) => ({
      id: a.id,
      user_id: a.user_id,
      mode: a.mode,
      set_id: a.set_id,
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
      started_at: a.started_at,
      finished_at: a.finished_at,
      riasec: a.riasec_json ? JSON.parse(a.riasec_json) : null,
      talentDna: a.talent_dna_json ? JSON.parse(a.talent_dna_json) : null,
      detail: a.detail_report_json ? JSON.parse(a.detail_report_json) : null,
    })),
  ].sort((a, b) => (b.finished_at || 0) - (a.finished_at || 0));

  const simAttempts = allCompleted.filter((a) => a.mode === 'simulasi_penuh').slice(0, 30);
  const flashList = allCompleted.filter((a) => a.mode === 'flashcard');
  const flashStats = {
    sessions: flashList.length,
    totalCards: flashList.reduce((acc, a) => acc + (a.answered_count || 0), 0),
    totalCorrect: flashList.reduce((acc, a) => acc + (a.correct_count || 0), 0),
    totalPoints: flashList.reduce((acc, a) => acc + (a.points_total || 0), 0),
    bestStreak: flashList.reduce((mx, a) => Math.max(mx, a.streak_best || 0), 0),
  };

  let report = null;
  let selectedAttemptMeta: (typeof simAttempts)[number] | null = null;

  if (tab === 'simulasi') {
    const targetAttId = attemptId || simAttempts[0]?.id;
    if (targetAttId) {
      selectedAttemptMeta = simAttempts.find((a) => a.id === targetAttId) || null;
      if (selectedAttemptMeta) {
        report = {
          scoreOverall: selectedAttemptMeta.score_overall,
          scorePotensi: selectedAttemptMeta.score_potensi,
          scoreMansoskul: selectedAttemptMeta.score_mansoskul,
          scoreLiterasi: selectedAttemptMeta.score_literasi,
          jpmPercent: selectedAttemptMeta.jpm_percent,
          jpmCategory: selectedAttemptMeta.jpm_category,
          nineBoxPos: selectedAttemptMeta.nine_box_pos,
          riasec: selectedAttemptMeta.riasec,
          talentDna: selectedAttemptMeta.talentDna,
          detail: selectedAttemptMeta.detail,
        };
      }
    }
  } else if (tab === 'flashcard') {
    const rows = await aggregateUserItems(c.env, user.id, 'flashcard');
    if (rows.length > 0) report = computeMyAsnReport(rows, user.jenjang_target);
  } else {
    const rows = await aggregateUserItems(c.env, user.id, 'all');
    if (rows.length > 0) {
      report = computeMyAsnReport(rows, user.jenjang_target);
    } else if (simAttempts[0]) {
      const latestSim = simAttempts[0];
      report = {
        scoreOverall: latestSim.score_overall,
        scorePotensi: latestSim.score_potensi,
        scoreMansoskul: latestSim.score_mansoskul,
        scoreLiterasi: latestSim.score_literasi,
        jpmPercent: latestSim.jpm_percent,
        jpmCategory: latestSim.jpm_category,
        nineBoxPos: latestSim.nine_box_pos,
        riasec: latestSim.riasec,
        talentDna: latestSim.talentDna,
        detail: latestSim.detail,
      };
    }
  }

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
    },
    simulasiAttempts: simAttempts,
    selectedAttemptId: selectedAttemptMeta?.id ?? null,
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

// 3-Tab Leaderboard (Scorable subtests ONLY! Excludes flagged & zero-answer empty sessions)
leaderboardRoutes.get('/', async (c) => {
  const tab = (c.req.query('tab') || 'akumulasi') as 'akumulasi' | 'simulasi' | 'flashcard';
  const setId = c.req.query('setId') || 'all';
  const view = c.req.query('view') || 'best';

  const [{ users: doUsers }, { attempts: doAttempts }] = await Promise.all([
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
    user_id: string;
    mode: string;
    set_id: string | null;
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
    if (!a.user_id || a.status !== 'completed' || a.integrity_status === 'flagged') continue;
    attMap.set(a.id, {
      id: a.id,
      user_id: a.user_id,
      mode: a.mode,
      set_id: a.set_id,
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
      `SELECT id, user_id, mode, set_id, score_overall, jpm_percent, jpm_category,
              points_total, answered_count, correct_count, streak_best, integrity_status, finished_at
       FROM attempts
       WHERE user_id IS NOT NULL AND status = 'completed' AND integrity_status != 'flagged'
         AND score_overall IS NOT NULL AND answered_count > 0
       ORDER BY finished_at DESC LIMIT 300`
    ).all<LbAtt>();
    for (const a of d1Atts.results) {
      if (!attMap.has(a.id)) attMap.set(a.id, a);
    }
  } catch {
    // ignore D1 error
  }

  const cleanAtts = Array.from(attMap.values()).filter(
    (a) =>
      a.score_overall !== null &&
      a.answered_count > 0 &&
      userMap.has(a.user_id)
  );

  if (tab === 'simulasi') {
    const hasSet = setId !== 'all' && /^set_[1-5]$/.test(setId);
    const simAtts = cleanAtts.filter((a) => a.mode === 'simulasi_penuh' && (!hasSet || a.set_id === setId));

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
        setId,
        view,
        entries: simAtts.slice(0, 50).map((r, i) => {
          const u = userMap.get(r.user_id)!;
          return {
            rank: i + 1,
            attemptId: r.id,
            setId: r.set_id,
            userId: u.id,
            name: u.name,
            username: u.username,
            avatarType: u.avatar_type,
            avatarValue: u.avatar_value,
            instansi: u.instansi,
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
      const prev = bestByUser.get(a.user_id);
      const sc = a.score_overall ?? 0;
      if (!prev) {
        bestByUser.set(a.user_id, {
          bestScore: sc,
          bestJpm: a.jpm_percent,
          count: 1,
          bestPoints: a.points_total,
          lastAt: a.finished_at ?? 0,
        });
      } else {
        bestByUser.set(a.user_id, {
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
      setId,
      view: 'best',
      entries: sortedBest.slice(0, 50).map(([uid, agg], i) => {
        const u = userMap.get(uid)!;
        return {
          rank: i + 1,
          userId: uid,
          name: u.name,
          username: u.username,
          avatarType: u.avatar_type,
          avatarValue: u.avatar_value,
          instansi: u.instansi,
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
    const fcAtts = cleanAtts.filter((a) => a.mode === 'flashcard');
    const byUser = new Map<
      string,
      { totalPoints: number; totalCards: number; totalCorrect: number; bestStreak: number; count: number }
    >();
    for (const a of fcAtts) {
      const prev = byUser.get(a.user_id) || { totalPoints: 0, totalCards: 0, totalCorrect: 0, bestStreak: 0, count: 0 };
      byUser.set(a.user_id, {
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
      entries: sorted.slice(0, 50).map(([uid, agg], i) => {
        const u = userMap.get(uid)!;
        const cards = Math.max(1, agg.totalCards);
        return {
          rank: i + 1,
          userId: uid,
          name: u.name,
          username: u.username,
          avatarType: u.avatar_type,
          avatarValue: u.avatar_value,
          instansi: u.instansi,
          score: Math.round((agg.totalCorrect / cards) * 1000) / 10,
          points: agg.totalPoints,
          totalCards: agg.totalCards,
          bestStreak: agg.bestStreak,
          attemptCount: agg.count,
        };
      }),
    });
  }

  // Akumulasi (Simulasi Penuh + Flash Card)
  const akAtts = cleanAtts.filter((a) => a.mode === 'simulasi_penuh' || a.mode === 'flashcard');
  const akByUser = new Map<
    string,
    { totalPoints: number; scoreSum: number; totalAnswered: number; count: number }
  >();
  for (const a of akAtts) {
    const prev = akByUser.get(a.user_id) || { totalPoints: 0, scoreSum: 0, totalAnswered: 0, count: 0 };
    akByUser.set(a.user_id, {
      totalPoints: prev.totalPoints + a.points_total,
      scoreSum: prev.scoreSum + (a.score_overall ?? 0),
      totalAnswered: prev.totalAnswered + a.answered_count,
      count: prev.count + 1,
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
    entries: akSorted.slice(0, 50).map(([uid, agg], i) => {
      const u = userMap.get(uid)!;
      return {
        rank: i + 1,
        userId: uid,
        name: u.name,
        username: u.username,
        avatarType: u.avatar_type,
        avatarValue: u.avatar_value,
        instansi: u.instansi,
        score: Math.round((agg.scoreSum / Math.max(1, agg.count)) * 10) / 10,
        points: agg.totalPoints,
        totalAnswered: agg.totalAnswered,
        attemptCount: agg.count,
      };
    }),
  });
});
