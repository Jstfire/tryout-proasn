import { Hono } from 'hono';
import type { AppVariables, AttemptRow, Env, UserRow } from '../types';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';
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

async function aggregateUserItems(db: D1Database, userId: string, modeFilter: 'all' | 'simulasi_penuh' | 'flashcard', attemptId?: string) {
  let sql = `
    SELECT ai.question_id, q.section_code, q.sub_category, q.competency_tag, q.question_type,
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

  const res = await db.prepare(sql).bind(...binds).all<ScoredAnswerRow>();
  return res.results;
}

profileMeRoutes.get('/me', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Silakan login untuk melihat profil MyASN pribadi' }, 401);

  const tab = (c.req.query('tab') || 'akumulasi') as 'akumulasi' | 'simulasi' | 'flashcard';
  const attemptId = c.req.query('attemptId') || undefined;
  const user = auth.user;

  const simAttempts = await c.env.DB.prepare(
    `SELECT id, set_id, score_overall, score_potensi, score_mansoskul, score_literasi, jpm_percent, jpm_category, nine_box_pos,
            answered_count, correct_count, total_questions, points_total, integrity_status, violation_count, started_at, finished_at
     FROM attempts WHERE user_id = ? AND mode = 'simulasi_penuh' AND status = 'completed'
     ORDER BY finished_at DESC LIMIT 30`
  )
    .bind(user.id)
    .all();

  const flashStats = await c.env.DB.prepare(
    `SELECT COUNT(*) as sessions, COALESCE(SUM(answered_count), 0) as totalCards, COALESCE(SUM(correct_count), 0) as totalCorrect,
            COALESCE(SUM(points_total), 0) as totalPoints, MAX(streak_best) as bestStreak
     FROM attempts WHERE user_id = ? AND mode = 'flashcard' AND status = 'completed'`
  )
    .bind(user.id)
    .first<{ sessions: number; totalCards: number; totalCorrect: number; totalPoints: number; bestStreak: number | null }>();

  const totalStats = await c.env.DB.prepare(
    `SELECT COUNT(*) as totalSessions, COALESCE(SUM(answered_count), 0) as totalAnswered,
            COALESCE(SUM(correct_count), 0) as totalCorrect, COALESCE(SUM(points_total), 0) as totalPoints
     FROM attempts WHERE user_id = ? AND status = 'completed'`
  )
    .bind(user.id)
    .first<{ totalSessions: number; totalAnswered: number; totalCorrect: number; totalPoints: number }>();

  let report = null;
  let selectedAttemptMeta: AttemptRow | null = null;

  if (tab === 'simulasi') {
    const targetAttId = attemptId || (simAttempts.results[0]?.id as string | undefined);
    if (targetAttId) {
      selectedAttemptMeta = await c.env.DB.prepare('SELECT * FROM attempts WHERE id = ? AND user_id = ?')
        .bind(targetAttId, user.id)
        .first<AttemptRow>();
      if (selectedAttemptMeta) {
        report = {
          scoreOverall: selectedAttemptMeta.score_overall,
          scorePotensi: selectedAttemptMeta.score_potensi,
          scoreMansoskul: selectedAttemptMeta.score_mansoskul,
          scoreLiterasi: selectedAttemptMeta.score_literasi,
          jpmPercent: selectedAttemptMeta.jpm_percent,
          jpmCategory: selectedAttemptMeta.jpm_category,
          nineBoxPos: selectedAttemptMeta.nine_box_pos,
          riasec: selectedAttemptMeta.riasec_json ? JSON.parse(selectedAttemptMeta.riasec_json) : null,
          talentDna: selectedAttemptMeta.talent_dna_json ? JSON.parse(selectedAttemptMeta.talent_dna_json) : null,
          detail: selectedAttemptMeta.detail_report_json ? JSON.parse(selectedAttemptMeta.detail_report_json) : null,
        };
      }
    }
  } else if (tab === 'flashcard') {
    const rows = await aggregateUserItems(c.env.DB, user.id, 'flashcard');
    if (rows.length > 0) report = computeMyAsnReport(rows, user.jenjang_target);
  } else {
    // akumulasi: merge all scorable + profiling items across all completed non-flagged attempts
    const rows = await aggregateUserItems(c.env.DB, user.id, 'all');
    if (rows.length > 0) {
      report = computeMyAsnReport(rows, user.jenjang_target);
    } else if (simAttempts.results[0]?.id) {
      const latestSim = await c.env.DB.prepare('SELECT * FROM attempts WHERE id = ? AND user_id = ?')
        .bind(simAttempts.results[0].id as string, user.id)
        .first<AttemptRow>();
      if (latestSim) {
        report = {
          scoreOverall: latestSim.score_overall,
          scorePotensi: latestSim.score_potensi,
          scoreMansoskul: latestSim.score_mansoskul,
          scoreLiterasi: latestSim.score_literasi,
          jpmPercent: latestSim.jpm_percent,
          jpmCategory: latestSim.jpm_category,
          nineBoxPos: latestSim.nine_box_pos,
          riasec: latestSim.riasec_json ? JSON.parse(latestSim.riasec_json) : null,
          talentDna: latestSim.talent_dna_json ? JSON.parse(latestSim.talent_dna_json) : null,
          detail: latestSim.detail_report_json ? JSON.parse(latestSim.detail_report_json) : null,
        };
      }
    }
  }

  return c.json({
    ok: true,
    tab,
    user: sanitizeUser(user),
    rankTier: rankTierForScore(report?.scoreOverall ?? null, user.xp),
    summary: {
      totalSessions: totalStats?.totalSessions ?? 0,
      totalAnswered: totalStats?.totalAnswered ?? 0,
      totalCorrect: totalStats?.totalCorrect ?? 0,
      totalPoints: totalStats?.totalPoints ?? 0,
      simulasiCount: simAttempts.results.length,
      flashcard: flashStats,
    },
    simulasiAttempts: simAttempts.results,
    selectedAttemptId: selectedAttemptMeta?.id ?? null,
    report,
  });
});

// STRICT PRIVACY ENDPOINT:
// When another user views /:username, return ONLY public identity + Tripatha RIASEC!
// NEVER return numeric scores (score_overall, score_potensi, score_mansoskul, score_literasi, jpm, 9-box, attempts)!
publicProfileRoutes.get('/:username', async (c) => {
  const uname = c.req.param('username').trim();
  const target = await c.env.DB.prepare('SELECT * FROM users WHERE lower(username) = ? LIMIT 1')
    .bind(uname.toLowerCase())
    .first<UserRow>();

  if (!target) {
    return c.json({ ok: false, error: 'Profil peserta tidak ditemukan' }, 404);
  }

  const auth = c.get('auth');
  const isOwnProfile = Boolean(auth.user && auth.user.id === target.id);

  // Aggregate ONLY Tripatha RIASEC items for public profile display
  const tripathaRows = await c.env.DB.prepare(
    `SELECT ai.question_id, q.section_code, q.sub_category, q.competency_tag, q.question_type,
            ai.selected_canonical_key, q.option_weights_json, ai.is_correct, ai.earned_score, ai.max_score, ai.response_ms
     FROM attempt_items ai
     JOIN attempts a ON a.id = ai.attempt_id
     JOIN questions q ON q.id = ai.question_id
     WHERE a.user_id = ? AND a.status = 'completed' AND q.section_code = 'tripatha'`
  )
    .bind(target.id)
    .all<ScoredAnswerRow>();

  const tripathaComputed = tripathaRows.results.length > 0 ? computeMyAsnReport(tripathaRows.results, target.jenjang_target) : null;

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

// 3-Tab Leaderboard (Scorable subtests ONLY! Tripatha & Talent DNA excluded from ranking)
leaderboardRoutes.get('/', async (c) => {
  const tab = (c.req.query('tab') || 'akumulasi') as 'akumulasi' | 'simulasi' | 'flashcard';
  const setId = c.req.query('setId') || 'all';
  const view = c.req.query('view') || 'best'; // 'best' | 'attempts'

  if (tab === 'simulasi') {
    const hasSet = setId !== 'all' && /^set_[1-5]$/.test(setId);
    if (view === 'attempts') {
      const sql = `
        SELECT a.id as attempt_id, a.set_id, a.score_overall, a.score_potensi, a.score_mansoskul, a.score_literasi,
               a.jpm_percent, a.jpm_category, a.points_total, a.integrity_status, a.finished_at,
               u.id as user_id, u.name, u.username, u.avatar_type, u.avatar_value, u.instansi
        FROM attempts a
        JOIN users u ON u.id = a.user_id
        WHERE a.mode = 'simulasi_penuh' AND a.status = 'completed' AND a.integrity_status != 'flagged'
          AND a.score_overall IS NOT NULL
          ${hasSet ? 'AND a.set_id = ?' : ''}
        ORDER BY a.score_overall DESC, a.points_total DESC, a.finished_at ASC
        LIMIT 50
      `;
      const res = hasSet
        ? await c.env.DB.prepare(sql).bind(setId).all<any>()
        : await c.env.DB.prepare(sql).all<any>();

      return c.json({
        ok: true,
        tab,
        setId,
        view,
        entries: res.results.map((r, i) => ({
          rank: i + 1,
          attemptId: r.attempt_id,
          setId: r.set_id,
          userId: r.user_id,
          name: r.name,
          username: r.username,
          avatarType: r.avatar_type,
          avatarValue: r.avatar_value,
          instansi: r.instansi,
          score: Math.round((r.score_overall ?? 0) * 10) / 10,
          jpmPercent: r.jpm_percent,
          jpmCategory: r.jpm_category,
          points: r.points_total,
          integrityStatus: r.integrity_status,
          finishedAt: r.finished_at,
        })),
      });
    }

    // Best per user in Simulasi Penuh
    const sql = `
      SELECT u.id as user_id, u.name, u.username, u.avatar_type, u.avatar_value, u.instansi,
             MAX(a.score_overall) as best_score, MAX(a.jpm_percent) as best_jpm,
             COUNT(a.id) as attempt_count, MAX(a.points_total) as best_points, MAX(a.finished_at) as last_at
      FROM attempts a
      JOIN users u ON u.id = a.user_id
      WHERE a.mode = 'simulasi_penuh' AND a.status = 'completed' AND a.integrity_status != 'flagged'
        AND a.score_overall IS NOT NULL
        ${hasSet ? 'AND a.set_id = ?' : ''}
      GROUP BY u.id
      ORDER BY best_score DESC, best_points DESC
      LIMIT 50
    `;
    const res = hasSet
      ? await c.env.DB.prepare(sql).bind(setId).all<any>()
      : await c.env.DB.prepare(sql).all<any>();

    return c.json({
      ok: true,
      tab,
      setId,
      view: 'best',
      entries: res.results.map((r, i) => ({
        rank: i + 1,
        userId: r.user_id,
        name: r.name,
        username: r.username,
        avatarType: r.avatar_type,
        avatarValue: r.avatar_value,
        instansi: r.instansi,
        score: Math.round((r.best_score ?? 0) * 10) / 10,
        jpmPercent: r.best_jpm ? Math.round(r.best_jpm * 10) / 10 : null,
        attemptCount: r.attempt_count,
        points: r.best_points,
        finishedAt: r.last_at,
      })),
    });
  }

  if (tab === 'flashcard') {
    const res = await c.env.DB.prepare(
      `SELECT u.id as user_id, u.name, u.username, u.avatar_type, u.avatar_value, u.instansi,
              SUM(a.points_total) as total_points,
              SUM(a.answered_count) as total_cards,
              SUM(a.correct_count) as total_correct,
              MAX(a.streak_best) as best_streak,
              COUNT(a.id) as session_count
       FROM attempts a
       JOIN users u ON u.id = a.user_id
       WHERE a.mode = 'flashcard' AND a.status = 'completed' AND a.integrity_status != 'flagged'
         AND a.score_overall IS NOT NULL
       GROUP BY u.id
       ORDER BY total_points DESC, total_correct DESC
       LIMIT 50`
    ).all<any>();

    return c.json({
      ok: true,
      tab,
      entries: res.results.map((r, i) => {
        const cards = Math.max(1, r.total_cards ?? 0);
        const acc = Math.round(((r.total_correct ?? 0) / cards) * 1000) / 10;
        return {
          rank: i + 1,
          userId: r.user_id,
          name: r.name,
          username: r.username,
          avatarType: r.avatar_type,
          avatarValue: r.avatar_value,
          instansi: r.instansi,
          score: acc,
          points: r.total_points ?? 0,
          totalCards: r.total_cards ?? 0,
          bestStreak: r.best_streak ?? 0,
          attemptCount: r.session_count ?? 0,
        };
      }),
    });
  }

  // Tab 1: akumulasi (Simulasi Penuh + Flash Card scorable attempts combined)
  const res = await c.env.DB.prepare(
    `SELECT u.id as user_id, u.name, u.username, u.avatar_type, u.avatar_value, u.instansi,
            SUM(a.points_total) as total_points,
            AVG(a.score_overall) as avg_score,
            SUM(a.answered_count) as total_answered,
            SUM(a.correct_count) as total_correct,
            COUNT(a.id) as session_count
     FROM attempts a
     JOIN users u ON u.id = a.user_id
     WHERE a.mode IN ('simulasi_penuh', 'flashcard') AND a.status = 'completed' AND a.integrity_status != 'flagged'
       AND a.score_overall IS NOT NULL
     GROUP BY u.id
     ORDER BY total_points DESC, avg_score DESC
     LIMIT 50`
  ).all<any>();

  return c.json({
    ok: true,
    tab: 'akumulasi',
    entries: res.results.map((r, i) => ({
      rank: i + 1,
      userId: r.user_id,
      name: r.name,
      username: r.username,
      avatarType: r.avatar_type,
      avatarValue: r.avatar_value,
      instansi: r.instansi,
      score: Math.round((r.avg_score ?? 0) * 10) / 10,
      points: r.total_points ?? 0,
      totalAnswered: r.total_answered ?? 0,
      attemptCount: r.session_count ?? 0,
    })),
  });
});
