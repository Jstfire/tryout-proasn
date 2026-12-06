import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppVariables, AttemptRow, Env, UserRow } from '../types';
import { getQuestionBank } from '../lib/question_cache';
import { opaqueGuestPublicId, resolveGuestDisplayName, sanitizeGuestName } from '../lib/guest';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';
import { deleteDriveFileQuietly } from '../lib/gdrive';
import { checkRateLimit, hashPassword, randomId } from '../lib/security';
import { isAccountDisabled, isRootSuperadminUsername, isSuperadmin, resolveUserRole } from '../lib/roles';
import { finalizeAttempt, serializeIntegrityEvents } from './exam';
import { sanitizeUser } from './auth';
import {
  storeRpc,
  type AdminAttemptSummary,
  type StoredAttempt,
  type UserProgressMap,
} from '../store_do';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

adminRoutes.use('*', async (c, next) => {
  const auth = c.get('auth');
  if (!auth.user) {
    return c.json({ ok: false, error: 'Login diperlukan untuk mengakses Panel Superadmin.' }, 401);
  }
  if (!isSuperadmin(auth.user)) {
    return c.json({ ok: false, error: 'Akses ditolak: fitur ini khusus Superadmin.' }, 403);
  }
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') {
    const rl = await checkRateLimit(c.env, `admin_mut:${auth.user.id}`, 120, 10 * 60 * 1000);
    if (!rl.allowed) {
      return c.json({ ok: false, error: 'Terlalu banyak aksi admin dalam waktu singkat. Coba sebentar lagi.' }, 429);
    }
  }
  await next();
  c.header('Cache-Control', 'no-store');
});

const JENJANG_VALUES = [
  'Pelaksana / Terampil',
  'Ahli Pertama',
  'Ahli Muda',
  'Ahli Madya',
  'JPT Pratama',
] as const;

const AppealSchema = z.object({
  note: z.string().trim().max(300).optional(),
});

const IntegrityUpdateSchema = z.object({
  status: z.enum(['clean', 'warning', 'flagged']),
  note: z.string().trim().max(300).optional(),
});

const AssignGuestSchema = z.object({
  userId: z.string().trim().min(3).max(80),
  attemptIds: z.array(z.string().trim().min(4).max(80)).min(1).max(50),
  finalizeActive: z.boolean().optional(),
});

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;
const RESERVED_USERNAMES = ['me', 'admin', 'guest', 'login', 'register', 'api', 'root', 'system'];

const CreateUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
  username: z
    .string()
    .trim()
    .regex(USERNAME_REGEX, 'Username hanya boleh huruf, angka, atau underscore (3-24 karakter)')
    .refine((v) => !RESERVED_USERNAMES.includes(v.toLowerCase()), 'Username tersebut dicadangkan oleh sistem'),
  email: z.string().trim().email('Format email tidak valid').max(120),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter').max(100),
  instansi: z.string().trim().min(2).max(100).optional(),
  jabatan: z.string().trim().min(2).max(100).optional(),
  jenjang_target: z.enum(JENJANG_VALUES).optional(),
  bio: z.string().trim().max(240).optional(),
  role: z.enum(['user', 'superadmin']).optional(),
});

const UpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .regex(USERNAME_REGEX, 'Username hanya boleh huruf, angka, atau underscore (3-24 karakter)')
    .refine((v) => !RESERVED_USERNAMES.includes(v.toLowerCase()), 'Username tersebut dicadangkan oleh sistem')
    .optional(),
  email: z.string().trim().email('Format email tidak valid').max(120).optional(),
  instansi: z.string().trim().min(2).max(100).optional(),
  jabatan: z.string().trim().min(2).max(100).optional(),
  jenjang_target: z.enum(JENJANG_VALUES).optional(),
  bio: z.string().trim().max(240).optional(),
  avatar_preset: z.string().regex(/^asn-(0[1-9]|1[0-6])$/, 'Preset avatar tidak valid').optional(),
  role: z.enum(['user', 'superadmin']).optional(),
  is_disabled: z.boolean().optional(),
  xp: z.number().int().min(0).max(10_000_000).optional(),
  streak_best: z.number().int().min(0).max(100_000).optional(),
  unlink_google: z.boolean().optional(),
  new_password: z.string().min(6, 'Kata sandi baru minimal 6 karakter').max(100).optional(),
});

const ResetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Kata sandi baru minimal 6 karakter').max(100),
  revokeSessions: z.boolean().optional().default(true),
});

async function loadUserDoOrD1(env: Env, userId: string): Promise<UserRow | null> {
  let user = (await storeRpc<{ user: UserRow | null }>(env, 'getUserById', { id: userId })).user;
  if (!user) {
    try {
      const d1User = await env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(userId).first<UserRow>();
      if (d1User) {
        user = d1User;
        await storeRpc(env, 'upsertUser', { user: d1User }).catch(() => {});
      }
    } catch {
      user = null;
    }
  }
  return user;
}

function formatAdminAttempt(
  a: AdminAttemptSummary,
  userMap: Map<string, UserRow>,
  guestLatestNameByPublicId?: Map<string, string>
) {
  const owner = a.user_id ? userMap.get(a.user_id) || null : null;
  const ownerType = a.user_id ? 'user' : 'guest';
  const resolvedGuestName = a.user_id
    ? null
    : (a.guest_public_id && guestLatestNameByPublicId?.get(a.guest_public_id)) ||
      a.guest_name ||
      resolveGuestDisplayName(null, a.id);
  const ownerName = a.user_id ? owner?.name || a.user_id : resolvedGuestName || 'Guest';

  return {
    id: a.id,
    userId: a.user_id,
    ownerType,
    ownerName,
    ownerUsername: owner?.username || null,
    ownerInstansi: owner?.instansi || null,
    guestName: resolvedGuestName,
    guestPublicId: a.user_id ? null : (a.guest_public_id ?? null),
    guestTokenPrefix: a.guest_token_prefix,
    mode: a.mode,
    setId: a.set_id,
    subtestFilter: a.subtest_filter,
    status: a.status,
    totalQuestions: a.total_questions,
    answeredCount: a.answered_count,
    correctCount: a.correct_count,
    streakBest: a.streak_best,
    pointsTotal: a.points_total,
    scoreOverall: a.score_overall,
    scorePotensi: a.score_potensi,
    scoreMansoskul: a.score_mansoskul,
    scoreLiterasi: a.score_literasi,
    jpmPercent: a.jpm_percent,
    jpmCategory: a.jpm_category,
    nineBoxPos: a.nine_box_pos,
    violationCount: a.violation_count,
    integrityStatus: a.integrity_status,
    integrityEvents: serializeIntegrityEvents(a.integrity_events),
    appealApprovedAt: a.appeal_approved_at,
    appealApprovedBy: a.appeal_approved_by,
    appealNote: a.appeal_note,
    previousIntegrityStatus: a.previous_integrity_status,
    assignedByAdmin: a.assigned_by_admin,
    assignedAt: a.assigned_at,
    xpCreditedAt: a.xp_credited_at,
    startedAt: a.started_at,
    expiresAt: a.expires_at ?? null,
    finishedAt: a.finished_at,
    finishReason: a.finish_reason ?? null,
  };
}

function d1AttemptToSummary(a: AttemptRow): AdminAttemptSummary {
  const isGuest = !a.user_id;
  const guestPublicId = isGuest
    ? opaqueGuestPublicId(a.guest_token_hash ? `guest:${a.guest_token_hash}` : `guest_att:${a.id}`)
    : null;
  const guestName = isGuest ? resolveGuestDisplayName(null, a.guest_token_hash || a.id) : null;
  return {
    id: a.id,
    user_id: a.user_id,
    guest_token_prefix: a.guest_token_hash ? a.guest_token_hash.slice(0, 8) : null,
    guest_public_id: guestPublicId,
    raw_guest_name: null,
    guest_name: guestName,
    mode: a.mode,
    set_id: a.set_id,
    subtest_filter: a.subtest_filter,
    status: a.status,
    total_questions: a.total_questions,
    answered_count: a.answered_count,
    correct_count: a.correct_count,
    streak_best: a.streak_best || 0,
    points_total: a.points_total || 0,
    score_overall: a.score_overall,
    score_potensi: a.score_potensi,
    score_mansoskul: a.score_mansoskul,
    score_literasi: a.score_literasi,
    jpm_percent: a.jpm_percent,
    jpm_category: a.jpm_category,
    nine_box_pos: a.nine_box_pos,
    violation_count: a.violation_count || 0,
    integrity_status: a.integrity_status || 'clean',
    integrity_events: [],
    appeal_approved_at: null,
    appeal_approved_by: null,
    appeal_note: null,
    previous_integrity_status: null,
    assigned_by_admin: null,
    assigned_at: null,
    xp_credited_at: null,
    started_at: a.started_at,
    expires_at: a.expires_at ?? null,
    finished_at: a.finished_at,
    finish_reason: null,
  };
}

adminRoutes.get('/overview', async (c) => {
  await storeRpc(c.env, 'sweepExpiredAttempts', { limit: 40 }).catch(() => {});

  const [doUsersRes, doAttsRes] = await Promise.all([
    storeRpc<{ ok?: boolean; users?: UserRow[]; error?: string }>(c.env, 'listAllUsers', {}),
    storeRpc<{ ok?: boolean; attempts?: AdminAttemptSummary[]; error?: string }>(
      c.env,
      'adminListAttemptSummaries',
      { limit: 2500 }
    ).catch(() => ({ ok: false, attempts: undefined })),
  ]);

  if (doUsersRes?.ok === false || !Array.isArray(doUsersRes?.users)) {
    return c.json(
      { ok: false, error: 'Gagal memuat daftar akun dari Durable Object. Silakan muat ulang.' },
      503
    );
  }

  let doAttemptsList: AdminAttemptSummary[] = [];
  if (doAttsRes?.ok !== false && Array.isArray(doAttsRes?.attempts)) {
    doAttemptsList = doAttsRes.attempts;
  } else {
    const completedFallback = await storeRpc<{ ok?: boolean; attempts?: StoredAttempt[] }>(
      c.env,
      'listCompletedAttempts',
      {}
    ).catch(() => ({ ok: false, attempts: [] as StoredAttempt[] }));
    doAttemptsList = (completedFallback.attempts || []).map((a) => {
      const isGuest = !a.user_id;
      const guestPublicId = isGuest
        ? opaqueGuestPublicId(a.guest_token_hash ? `guest:${a.guest_token_hash}` : `guest_att:${a.id}`)
        : null;
      return {
        id: a.id,
        user_id: a.user_id,
        guest_token_prefix: a.guest_token_hash ? a.guest_token_hash.slice(0, 8) : null,
        guest_public_id: guestPublicId,
        raw_guest_name: isGuest ? sanitizeGuestName(a.guest_name) : null,
        guest_name: isGuest ? resolveGuestDisplayName(a.guest_name, a.guest_token_hash || a.id) : null,
        mode: a.mode,
        set_id: a.set_id,
        subtest_filter: a.subtest_filter,
        status: a.status,
        total_questions: a.total_questions,
        answered_count: a.answered_count,
        correct_count: a.correct_count,
        streak_best: a.streak_best || 0,
        points_total: a.points_total || 0,
        score_overall: a.score_overall,
        score_potensi: a.score_potensi,
        score_mansoskul: a.score_mansoskul,
        score_literasi: a.score_literasi,
        jpm_percent: a.jpm_percent,
        jpm_category: a.jpm_category,
        nine_box_pos: a.nine_box_pos,
        violation_count: a.violation_count || 0,
        integrity_status: a.integrity_status || 'clean',
        integrity_events: a.integrity_events || [],
        appeal_approved_at: a.appeal_approved_at ?? null,
        appeal_approved_by: a.appeal_approved_by ?? null,
        appeal_note: a.appeal_note ?? null,
        previous_integrity_status: a.previous_integrity_status ?? null,
        assigned_by_admin: a.assigned_by_admin ?? null,
        assigned_at: a.assigned_at ?? null,
        xp_credited_at: a.xp_credited_at ?? null,
        started_at: a.started_at,
        expires_at: a.expires_at ?? null,
        finished_at: a.finished_at,
        finish_reason: a.finish_reason ?? null,
      };
    });
  }

  const userMap = new Map<string, UserRow>();
  for (const u of doUsersRes.users) {
    userMap.set(u.id, u);
  }
  const doUsersCount = doUsersRes.users.length;
  let d1UsersCount = 0;
  try {
    const d1Users = await c.env.DB.prepare('SELECT * FROM users').all<UserRow>();
    d1UsersCount = d1Users.results.length;
    for (const u of d1Users.results) {
      if (!userMap.has(u.id)) {
        userMap.set(u.id, u);
      }
    }
  } catch {
    // D1 fallback optional
  }

  const attemptMap = new Map<string, AdminAttemptSummary>();
  for (const a of doAttemptsList) {
    attemptMap.set(a.id, a);
  }
  const doAttemptsCount = doAttemptsList.length;
  let d1AttemptsCount = 0;
  try {
    const d1Atts = await c.env.DB.prepare('SELECT * FROM attempts ORDER BY started_at DESC LIMIT 500').all<AttemptRow>();
    d1AttemptsCount = d1Atts.results.length;
    for (const a of d1Atts.results) {
      if (!attemptMap.has(a.id)) {
        attemptMap.set(a.id, d1AttemptToSummary(a));
      }
    }
  } catch {
    // D1 fallback optional
  }

  const allSummaries = Array.from(attemptMap.values()).sort((a, b) => (b.started_at || 0) - (a.started_at || 0));

  const userStatsMap = new Map<
    string,
    {
      totalAttempts: number;
      completedAttempts: number;
      simulasiCount: number;
      bestSimScore: number | null;
      flaggedCount: number;
      lastActivityAt: number | null;
    }
  >();

  for (const a of allSummaries) {
    if (!a.user_id) continue;
    let st = userStatsMap.get(a.user_id);
    if (!st) {
      st = {
        totalAttempts: 0,
        completedAttempts: 0,
        simulasiCount: 0,
        bestSimScore: null,
        flaggedCount: 0,
        lastActivityAt: null,
      };
      userStatsMap.set(a.user_id, st);
    }
    st.totalAttempts += 1;
    if (a.status === 'completed') st.completedAttempts += 1;
    if (a.mode === 'simulasi_penuh' && a.status === 'completed') {
      st.simulasiCount += 1;
      if (a.score_overall !== null) {
        st.bestSimScore = st.bestSimScore === null ? a.score_overall : Math.max(st.bestSimScore, a.score_overall);
      }
    }
    if (a.integrity_status === 'flagged') st.flaggedCount += 1;
    const actTs = a.finished_at || a.started_at || 0;
    if (actTs > 0 && (st.lastActivityAt === null || actTs > st.lastActivityAt)) {
      st.lastActivityAt = actTs;
    }
  }

  const enrichedUsers = Array.from(userMap.values())
    .map((u) => {
      const st = userStatsMap.get(u.id) || {
        totalAttempts: 0,
        completedAttempts: 0,
        simulasiCount: 0,
        bestSimScore: null,
        flaggedCount: 0,
        lastActivityAt: null,
      };
      return {
        ...sanitizeUser(u),
        updatedAt: u.updated_at,
        isRootSuperadmin: isRootSuperadminUsername(u.username),
        hasPassword: Boolean(u.password_hash),
        hasGoogle: Boolean(u.google_sub),
        ...st,
      };
    })
    .sort((a, b) => {
      if (a.isRootSuperadmin !== b.isRootSuperadmin) return a.isRootSuperadmin ? -1 : 1;
      return (b.xp || 0) - (a.xp || 0);
    });

  const guestLatestCustom = new Map<string, { name: string; ts: number }>();
  for (const a of allSummaries) {
    if (a.user_id || !a.guest_public_id) continue;
    const clean = sanitizeGuestName(a.raw_guest_name);
    if (!clean) continue;
    const ts = a.finished_at || a.started_at || 0;
    const prev = guestLatestCustom.get(a.guest_public_id);
    if (!prev || ts >= prev.ts) {
      guestLatestCustom.set(a.guest_public_id, { name: clean, ts });
    }
  }
  const guestLatestNameByPublicId = new Map<string, string>();
  for (const [pubId, val] of guestLatestCustom) {
    guestLatestNameByPublicId.set(pubId, val.name);
  }

  const enrichedAttempts = allSummaries.map((a) => formatAdminAttempt(a, userMap, guestLatestNameByPublicId));

  const summary = {
    totalUsers: enrichedUsers.length,
    superadminCount: enrichedUsers.filter((u) => u.role === 'superadmin').length,
    disabledUsersCount: enrichedUsers.filter((u) => u.isDisabled).length,
    totalAttempts: enrichedAttempts.length,
    completedAttempts: enrichedAttempts.filter((a) => a.status === 'completed').length,
    flaggedCount: enrichedAttempts.filter((a) => a.integrityStatus === 'flagged').length,
    warningCount: enrichedAttempts.filter((a) => a.integrityStatus === 'warning').length,
    appealsApprovedCount: enrichedAttempts.filter((a) => Boolean(a.appealApprovedAt)).length,
    unclaimedGuestCount: enrichedAttempts.filter((a) => a.ownerType === 'guest').length,
    unclaimedGuestCompletedCount: enrichedAttempts.filter(
      (a) => a.ownerType === 'guest' && a.status === 'completed'
    ).length,
  };

  return c.json({
    ok: true,
    summary,
    dataSources: {
      doUsersCount,
      d1UsersCount,
      doAttemptsCount,
      d1AttemptsCount,
    },
    users: enrichedUsers,
    attempts: enrichedAttempts,
  });
});

adminRoutes.get('/users/:userId/detail', async (c) => {
  const userId = c.req.param('userId');
  const user = await loadUserDoOrD1(c.env, userId);
  if (!user) {
    return c.json({ ok: false, error: 'Akun peserta tidak ditemukan' }, 404);
  }

  await storeRpc(c.env, 'sweepExpiredAttempts', { userId: user.id, limit: 25 }).catch(() => {});

  const [{ attempts: doAttempts }, { progress }] = await Promise.all([
    storeRpc<{ attempts: StoredAttempt[] }>(c.env, 'listUserAttempts', { userId: user.id }),
    storeRpc<{ progress: UserProgressMap }>(c.env, 'getUserProgress', { userId: user.id }),
  ]);

  const userMap = new Map<string, UserRow>([[user.id, user]]);
  const attMap = new Map<string, AdminAttemptSummary>();
  for (const a of doAttempts || []) {
    attMap.set(a.id, {
      id: a.id,
      user_id: a.user_id,
      guest_token_prefix: a.guest_token_hash ? a.guest_token_hash.slice(0, 8) : null,
      guest_name: a.guest_name ?? null,
      mode: a.mode,
      set_id: a.set_id,
      subtest_filter: a.subtest_filter,
      status: a.status,
      total_questions: a.total_questions,
      answered_count: a.answered_count,
      correct_count: a.correct_count,
      streak_best: a.streak_best || 0,
      points_total: a.points_total || 0,
      score_overall: a.score_overall,
      score_potensi: a.score_potensi,
      score_mansoskul: a.score_mansoskul,
      score_literasi: a.score_literasi,
      jpm_percent: a.jpm_percent,
      jpm_category: a.jpm_category,
      nine_box_pos: a.nine_box_pos,
      violation_count: a.violation_count || 0,
      integrity_status: a.integrity_status || 'clean',
      integrity_events: a.integrity_events || [],
      appeal_approved_at: a.appeal_approved_at ?? null,
      appeal_approved_by: a.appeal_approved_by ?? null,
      appeal_note: a.appeal_note ?? null,
      previous_integrity_status: a.previous_integrity_status ?? null,
      assigned_by_admin: a.assigned_by_admin ?? null,
      assigned_at: a.assigned_at ?? null,
      xp_credited_at: a.xp_credited_at ?? null,
      started_at: a.started_at,
      expires_at: a.expires_at ?? null,
      finished_at: a.finished_at,
      finish_reason: a.finish_reason ?? null,
    });
  }

  try {
    const d1Atts = await c.env.DB.prepare('SELECT * FROM attempts WHERE user_id = ? ORDER BY started_at DESC LIMIT 80')
      .bind(user.id)
      .all<AttemptRow>();
    for (const a of d1Atts.results) {
      if (!attMap.has(a.id)) attMap.set(a.id, d1AttemptToSummary(a));
    }
  } catch {
    // ignore
  }

  const weakIds = new Set<string>();
  for (const [qid, entry] of Object.entries(progress || {})) {
    if (entry.wrong > 0 || entry.bm === 1) weakIds.add(qid);
  }
  for (const a of doAttempts || []) {
    if (a.status === 'completed') {
      for (const it of a.items || []) {
        if (it.answered_at !== null && it.is_correct === 0) weakIds.add(it.question_id);
      }
    }
  }

  const formattedAttempts = Array.from(attMap.values())
    .sort((a, b) => (b.started_at || 0) - (a.started_at || 0))
    .map((a) => formatAdminAttempt(a, userMap));

  return c.json({
    ok: true,
    user: {
      ...sanitizeUser(user),
      updatedAt: user.updated_at,
      isRootSuperadmin: isRootSuperadminUsername(user.username),
      hasPassword: Boolean(user.password_hash),
      hasGoogle: Boolean(user.google_sub),
    },
    weakSpotCount: weakIds.size,
    attempts: formattedAttempts,
  });
});

async function handleIntegrityChange(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  attemptId: string,
  nextStatus: 'clean' | 'warning' | 'flagged',
  note?: string
) {
  const auth = c.get('auth');
  const adminUsername = auth.user?.username || 'superadmin';
  const now = Date.now();
  const doRes = await storeRpc<{
    ok: boolean;
    error?: string;
    attempt?: AdminAttemptSummary;
    xpAdded?: number;
    previousStatus?: string;
  }>(c.env, 'adminSetAttemptIntegrity', {
    attemptId,
    nextStatus,
    adminUsername,
    note: note || null,
    now,
  });

  if (!doRes.ok || !doRes.attempt) {
    // Legacy D1 fallback if present only in D1
    try {
      const d1Att = await c.env.DB.prepare('SELECT * FROM attempts WHERE id = ? LIMIT 1')
        .bind(attemptId)
        .first<AttemptRow>();
      if (d1Att) {
        await c.env.DB.prepare('UPDATE attempts SET integrity_status = ? WHERE id = ?')
          .bind(nextStatus, attemptId)
          .run();
        const userMap = new Map<string, UserRow>();
        if (d1Att.user_id) {
          const u = await loadUserDoOrD1(c.env, d1Att.user_id);
          if (u) userMap.set(u.id, u);
        }
        return c.json({
          ok: true,
          attempt: formatAdminAttempt({ ...d1AttemptToSummary(d1Att), integrity_status: nextStatus }, userMap),
          xpAdded: 0,
          previousStatus: d1Att.integrity_status,
        });
      }
    } catch {
      // ignore
    }
    return c.json({ ok: false, error: doRes.error || 'Sesi tidak ditemukan' }, 404);
  }

  try {
    await c.env.DB.prepare('UPDATE attempts SET integrity_status = ? WHERE id = ?')
      .bind(nextStatus, attemptId)
      .run();
  } catch {
    // D1 mirror optional
  }

  const userMap = new Map<string, UserRow>();
  if (doRes.attempt.user_id) {
    const u = await loadUserDoOrD1(c.env, doRes.attempt.user_id);
    if (u) userMap.set(u.id, u);
  }

  return c.json({
    ok: true,
    attempt: formatAdminAttempt(doRes.attempt, userMap),
    xpAdded: doRes.xpAdded || 0,
    previousStatus: doRes.previousStatus || nextStatus,
  });
}

adminRoutes.post('/attempts/:id/approve-appeal', async (c) => {
  const attemptId = c.req.param('id');
  const rawBody = await c.req.json().catch(() => ({}));
  const parsed = AppealSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Catatan banding tidak valid (maks 300 karakter)' }, 400);
  }
  return handleIntegrityChange(c, attemptId, 'clean', parsed.data.note);
});

adminRoutes.post('/attempts/:id/integrity', async (c) => {
  const attemptId = c.req.param('id');
  const rawBody = await c.req.json().catch(() => null);
  const parsed = IntegrityUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Payload status integritas tidak valid' }, 400);
  }
  return handleIntegrityChange(c, attemptId, parsed.data.status, parsed.data.note);
});

adminRoutes.post('/attempts/assign-guest', async (c) => {
  const auth = c.get('auth');
  const rawBody = await c.req.json().catch(() => null);
  const parsed = AssignGuestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Payload penetapan sesi guest tidak valid' }, 400);
  }

  const { userId, attemptIds, finalizeActive } = parsed.data;
  const targetUser = await loadUserDoOrD1(c.env, userId);
  if (!targetUser) {
    return c.json({ ok: false, error: 'Akun peserta tujuan tidak ditemukan' }, 404);
  }

  const now = Date.now();
  const uniqueIds = Array.from(new Set(attemptIds)).slice(0, 50);
  const bank = await getQuestionBank(c.env.DB);

  const candidateAttempts: StoredAttempt[] = [];
  for (const aid of uniqueIds) {
    const { attempt } = await storeRpc<{ attempt: StoredAttempt | null }>(c.env, 'getAttempt', { id: aid });
    if (!attempt || attempt.user_id !== null) continue;
    let readyAttempt = attempt;
    if (readyAttempt.status !== 'completed') {
      if (finalizeActive && readyAttempt.answered_count > 0) {
        readyAttempt = await finalizeAttempt(c.env, bank, readyAttempt, { finishReason: 'admin_assigned' });
      } else {
        continue;
      }
    }
    candidateAttempts.push(readyAttempt);
  }

  if (candidateAttempts.length === 0) {
    return c.json(
      {
        ok: false,
        error: 'Tidak ada sesi guest yang memenuhi syarat untuk dipindahkan (pastikan sesi sudah selesai atau centang finalisasi sesi aktif).',
      },
      400
    );
  }

  const recomputedReports: Record<string, ReturnType<typeof computeMyAsnReport>> = {};
  if (targetUser.jenjang_target && targetUser.jenjang_target !== 'Ahli Pertama') {
    for (const att of candidateAttempts) {
      const isFlash = att.mode === 'flashcard';
      const scoredRows: ScoredAnswerRow[] = [];
      for (const it of att.items || []) {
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
        recomputedReports[att.id] = computeMyAsnReport(scoredRows, targetUser.jenjang_target);
      }
    }
  }

  const assignRes = await storeRpc<{
    ok: boolean;
    error?: string;
    assignedIds?: string[];
    skippedIds?: string[];
    xpAdded?: number;
    user?: UserRow;
  }>(c.env, 'adminAssignGuestAttempts', {
    userId: targetUser.id,
    attemptIds: candidateAttempts.map((a) => a.id),
    adminUsername: auth.user!.username,
    recomputedReports,
    now,
  });

  if (!assignRes.ok || !assignRes.user) {
    return c.json({ ok: false, error: assignRes.error || 'Gagal memindahkan sesi guest ke akun peserta' }, 400);
  }

  return c.json({
    ok: true,
    assignedIds: assignRes.assignedIds || [],
    skippedIds: assignRes.skippedIds || [],
    xpAdded: assignRes.xpAdded || 0,
    targetUser: sanitizeUser(assignRes.user),
  });
});

adminRoutes.post('/users', async (c) => {
  const rawBody = await c.req.json().catch(() => null);
  const parsed = CreateUserSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Data akun baru tidak valid' }, 400);
  }

  const d = parsed.data;
  const usernameLower = d.username.toLowerCase();
  const emailLower = d.email.toLowerCase();

  let existing: { id: string; username: string; email: string } | null = (
    await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByUsernameEmail', { usernameLower, emailLower })
  ).user;
  if (!existing) {
    try {
      existing = await c.env.DB.prepare(
        'SELECT id, username, email FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1'
      )
        .bind(usernameLower, emailLower)
        .first<{ id: string; username: string; email: string }>();
    } catch {
      existing = null;
    }
  }

  if (existing) {
    const field = existing.username.toLowerCase() === usernameLower ? 'Username' : 'Email';
    return c.json({ ok: false, error: `${field} sudah terdaftar dalam sistem.` }, 409);
  }

  const now = Date.now();
  const userId = `usr_${randomId(10)}`;
  const passwordHash = await hashPassword(d.password);
  const avatarNum = String((Math.floor(Math.random() * 16) % 16) + 1).padStart(2, '0');
  const assignedRole = isRootSuperadminUsername(d.username) ? 'superadmin' : d.role || 'user';

  const newUser: UserRow = {
    id: userId,
    name: d.name,
    username: d.username,
    email: emailLower,
    password_hash: passwordHash,
    google_sub: null,
    avatar_type: 'preset',
    avatar_value: `asn-${avatarNum}`,
    avatar_drive_id: null,
    instansi: d.instansi || 'Umum / Pemerintah Daerah',
    jabatan: d.jabatan || 'Calon / Peserta ProASN',
    jenjang_target: d.jenjang_target || 'Ahli Pertama',
    bio: d.bio || '',
    xp: 0,
    streak_best: 0,
    role: assignedRole,
    is_disabled: false,
    created_at: now,
    updated_at: now,
  };

  await storeRpc(c.env, 'upsertUser', { user: newUser });

  return c.json(
    {
      ok: true,
      user: {
        ...sanitizeUser(newUser),
        isRootSuperadmin: isRootSuperadminUsername(newUser.username),
        hasPassword: true,
        hasGoogle: false,
      },
    },
    201
  );
});

adminRoutes.patch('/users/:userId', async (c) => {
  const auth = c.get('auth');
  const userId = c.req.param('userId');
  const rawBody = await c.req.json().catch(() => null);
  const parsed = UpdateUserSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Perubahan data akun tidak valid' }, 400);
  }

  const target = await loadUserDoOrD1(c.env, userId);
  if (!target) {
    return c.json({ ok: false, error: 'Akun peserta tidak ditemukan' }, 404);
  }

  const d = parsed.data;
  const isTargetRoot = isRootSuperadminUsername(target.username);
  const isSelf = target.id === auth.user!.id;

  if (d.role === 'user' && (isTargetRoot || isSelf)) {
    return c.json(
      { ok: false, error: 'Tidak dapat menurunkan role Superadmin utama atau akun yang sedang digunakan.' },
      403
    );
  }
  if (d.is_disabled === true && (isTargetRoot || isSelf)) {
    return c.json(
      { ok: false, error: 'Tidak dapat menonaktifkan Superadmin utama atau akun yang sedang digunakan.' },
      403
    );
  }
  if (d.username !== undefined && d.username.toLowerCase() !== target.username.toLowerCase() && isTargetRoot) {
    return c.json({ ok: false, error: 'Username Superadmin utama tidak dapat diubah.' }, 403);
  }

  let nextUsername = target.username;
  if (d.username !== undefined && d.username.toLowerCase() !== target.username.toLowerCase()) {
    const uLower = d.username.toLowerCase();
    const doClash = (
      await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByUsernameEmail', {
        usernameLower: uLower,
        emailLower: '',
      })
    ).user;
    if (doClash && doClash.id !== target.id) {
      return c.json({ ok: false, error: `Username @${d.username} sudah digunakan akun lain.` }, 409);
    }
    try {
      const d1Clash = await c.env.DB.prepare('SELECT id FROM users WHERE lower(username) = ? AND id != ? LIMIT 1')
        .bind(uLower, target.id)
        .first<{ id: string }>();
      if (d1Clash) {
        return c.json({ ok: false, error: `Username @${d.username} sudah digunakan akun lain.` }, 409);
      }
    } catch {
      // ignore
    }
    nextUsername = d.username;
  }

  let nextEmail = target.email;
  if (d.email !== undefined && d.email.toLowerCase() !== target.email.toLowerCase()) {
    const eLower = d.email.toLowerCase();
    const doClash = (
      await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByUsernameEmail', {
        usernameLower: '',
        emailLower: eLower,
      })
    ).user;
    if (doClash && doClash.id !== target.id) {
      return c.json({ ok: false, error: `Email ${eLower} sudah digunakan akun lain.` }, 409);
    }
    try {
      const d1Clash = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = ? AND id != ? LIMIT 1')
        .bind(eLower, target.id)
        .first<{ id: string }>();
      if (d1Clash) {
        return c.json({ ok: false, error: `Email ${eLower} sudah digunakan akun lain.` }, 409);
      }
    } catch {
      // ignore
    }
    nextEmail = eLower;
  }

  const now = Date.now();
  const nextRole = isTargetRoot ? 'superadmin' : d.role ?? resolveUserRole(target);
  const nextDisabled = isTargetRoot ? false : d.is_disabled ?? isAccountDisabled(target);
  const nextPasswordHash = d.new_password ? await hashPassword(d.new_password) : target.password_hash;
  const nextGoogleSub = d.unlink_google ? null : target.google_sub;

  let nextAvType = target.avatar_type;
  let nextAvVal = target.avatar_value;
  let nextDriveId = target.avatar_drive_id;
  if (d.avatar_preset) {
    if (target.avatar_drive_id) {
      await deleteDriveFileQuietly(c.env, target.avatar_drive_id).catch(() => {});
    }
    nextAvType = 'preset';
    nextAvVal = d.avatar_preset;
    nextDriveId = null;
  }

  const updatedUser: UserRow = {
    ...target,
    name: d.name ?? target.name,
    username: nextUsername,
    email: nextEmail,
    password_hash: nextPasswordHash,
    google_sub: nextGoogleSub,
    avatar_type: nextAvType,
    avatar_value: nextAvVal,
    avatar_drive_id: nextDriveId,
    instansi: d.instansi ?? target.instansi,
    jabatan: d.jabatan ?? target.jabatan,
    jenjang_target: d.jenjang_target ?? target.jenjang_target,
    bio: d.bio ?? target.bio,
    xp: d.xp ?? target.xp,
    streak_best: d.streak_best ?? target.streak_best,
    role: nextRole,
    is_disabled: nextDisabled,
    updated_at: now,
  };

  await storeRpc(c.env, 'upsertUser', { user: updatedUser });

  try {
    await c.env.DB.prepare(
      `UPDATE users SET name = ?, username = ?, email = ?, password_hash = ?, google_sub = ?,
       avatar_type = ?, avatar_value = ?, avatar_drive_id = ?, instansi = ?, jabatan = ?,
       jenjang_target = ?, bio = ?, xp = ?, streak_best = ?, updated_at = ? WHERE id = ?`
    )
      .bind(
        updatedUser.name,
        updatedUser.username,
        updatedUser.email,
        updatedUser.password_hash,
        updatedUser.google_sub,
        updatedUser.avatar_type,
        updatedUser.avatar_value,
        updatedUser.avatar_drive_id,
        updatedUser.instansi,
        updatedUser.jabatan,
        updatedUser.jenjang_target,
        updatedUser.bio,
        updatedUser.xp,
        updatedUser.streak_best,
        updatedUser.updated_at,
        updatedUser.id
      )
      .run();
  } catch {
    // D1 mirror optional
  }

  if (nextDisabled || (Boolean(d.new_password) && !isSelf)) {
    await storeRpc(c.env, 'adminDeleteSessionsForUser', { userId: updatedUser.id, now }).catch(() => {});
    try {
      await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(updatedUser.id).run();
    } catch {
      // ignore
    }
  }

  return c.json({
    ok: true,
    user: {
      ...sanitizeUser(updatedUser),
      updatedAt: updatedUser.updated_at,
      isRootSuperadmin: isTargetRoot,
      hasPassword: Boolean(updatedUser.password_hash),
      hasGoogle: Boolean(updatedUser.google_sub),
    },
  });
});

adminRoutes.post('/users/:userId/reset-password', async (c) => {
  const auth = c.get('auth');
  const userId = c.req.param('userId');
  const rawBody = await c.req.json().catch(() => null);
  const parsed = ResetPasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Kata sandi baru tidak valid' }, 400);
  }

  const target = await loadUserDoOrD1(c.env, userId);
  if (!target) {
    return c.json({ ok: false, error: 'Akun peserta tidak ditemukan' }, 404);
  }

  const now = Date.now();
  const nextHash = await hashPassword(parsed.data.newPassword);
  const updatedUser: UserRow = {
    ...target,
    password_hash: nextHash,
    updated_at: now,
  };
  await storeRpc(c.env, 'upsertUser', { user: updatedUser });

  try {
    await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(nextHash, now, target.id)
      .run();
  } catch {
    // ignore
  }

  const shouldRevoke = Boolean(parsed.data.revokeSessions && target.id !== auth.user!.id);
  if (shouldRevoke) {
    await storeRpc(c.env, 'adminDeleteSessionsForUser', { userId: target.id, now }).catch(() => {});
    try {
      await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run();
    } catch {
      // ignore
    }
  }

  return c.json({
    ok: true,
    revokedSessions: shouldRevoke,
  });
});

adminRoutes.post('/users/:userId/revoke-sessions', async (c) => {
  const auth = c.get('auth');
  const userId = c.req.param('userId');
  const target = await loadUserDoOrD1(c.env, userId);
  if (!target) {
    return c.json({ ok: false, error: 'Akun peserta tidak ditemukan' }, 404);
  }
  if (target.id === auth.user!.id) {
    return c.json({ ok: false, error: 'Gunakan tombol Keluar untuk mencabut sesi Anda sendiri.' }, 400);
  }

  const now = Date.now();
  const res = await storeRpc<{ ok: boolean; revokedCount?: number }>(c.env, 'adminDeleteSessionsForUser', {
    userId: target.id,
    now,
  });
  try {
    await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run();
  } catch {
    // ignore
  }
  return c.json({
    ok: true,
    revokedCount: res.revokedCount || 0,
  });
});

adminRoutes.delete('/attempts/:attemptId', async (c) => {
  const attemptId = c.req.param('attemptId');
  if (!attemptId) {
    return c.json({ ok: false, error: 'ID sesi tidak valid' }, 400);
  }
  await storeRpc(c.env, 'adminDeleteAttempt', { attemptId });
  try {
    await c.env.DB.prepare('DELETE FROM attempts WHERE id = ?').bind(attemptId).run();
  } catch {
    // D1 cleanup optional
  }
  return c.json({ ok: true, deletedAttemptId: attemptId });
});

adminRoutes.delete('/users/:userId', async (c) => {
  const auth = c.get('auth');
  const userId = c.req.param('userId');
  const target = await loadUserDoOrD1(c.env, userId);
  if (!target) {
    return c.json({ ok: false, error: 'Akun peserta tidak ditemukan' }, 404);
  }

  if (isRootSuperadminUsername(target.username) || target.id === auth.user!.id) {
    return c.json(
      { ok: false, error: 'Tidak dapat menghapus Superadmin utama atau akun yang sedang login.' },
      403
    );
  }

  if (target.avatar_drive_id) {
    await deleteDriveFileQuietly(c.env, target.avatar_drive_id).catch(() => {});
  }

  const now = Date.now();
  await storeRpc(c.env, 'adminDeleteUser', { userId: target.id, now });

  try {
    await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run();
    await c.env.DB.prepare('DELETE FROM attempts WHERE user_id = ?').bind(target.id).run();
    await c.env.DB.prepare('DELETE FROM user_question_progress WHERE user_id = ?').bind(target.id).run();
    await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(target.id).run();
  } catch {
    // D1 cleanup optional
  }

  return c.json({
    ok: true,
    deletedUserId: target.id,
  });
});
