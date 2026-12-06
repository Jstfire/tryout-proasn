import type { Env, UserRow } from './types';
import type { computeMyAsnReport } from './lib/scoring';
import { getQuestionBank } from './lib/question_cache';
import {
  applyAbandonmentToAttempt,
  applyFinalizationToAttempt,
  computeEffectiveAttemptExpiry,
  computeLastActivityAt,
  getExpiryAction,
  isAttemptExpired,
  type AttemptFinishReason,
} from './lib/attempt_lifecycle';
import { opaqueGuestPublicId, resolveGuestDisplayName, sanitizeGuestName } from './lib/guest';

type ComputedReport = ReturnType<typeof computeMyAsnReport>;

export interface StoredSubtest {
  subtest_idx: number;
  subtest_id: string;
  section_code: string;
  title: string;
  is_scorable: number;
  question_count: number;
  duration_sec: number;
  status: string; // 'pending_intro' | 'locked' | 'active' | 'completed' | 'expired'
  started_at: number | null;
  deadline_at: number | null;
  completed_at: number | null;
}

export interface StoredAttemptItem {
  id: string;
  subtest_idx: number;
  item_order: number;
  question_id: string;
  option_map_json: string;
  selected_display_key: string | null;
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

export interface StoredAttempt {
  id: string;
  user_id: string | null;
  guest_token_hash: string | null;
  guest_name?: string | null;
  mode: string;
  set_id: string | null;
  subtest_filter: string | null;
  status: string; // 'active' | 'completed' | 'abandoned'
  session_nonce: string;
  current_subtest_idx: number;
  current_item_idx: number;
  view_phase: 'daftar_tes' | 'instruksi' | 'ujian';
  total_questions: number;
  answered_count: number;
  correct_count: number;
  streak_current: number;
  streak_best: number;
  points_total: number;
  score_overall: number | null;
  score_potensi: number | null;
  score_mansoskul: number | null;
  score_literasi: number | null;
  jpm_percent: number | null;
  jpm_category: string | null;
  nine_box_pos: number | null;
  riasec: ComputedReport['riasec'] | null;
  talentDna: ComputedReport['talentDna'] | null;
  detail: ComputedReport['detail'] | null;
  violation_count: number;
  integrity_status: string;
  integrity_events: Array<{ id: string; event_type: string; detail: string | null; created_at: number }>;
  appeal_approved_at?: number | null;
  appeal_approved_by?: string | null;
  appeal_note?: string | null;
  previous_integrity_status?: string | null;
  xp_credited_at?: number | null;
  assigned_by_admin?: string | null;
  assigned_at?: number | null;
  started_at: number;
  last_activity_at?: number | null;
  expires_at: number | null;
  finished_at: number | null;
  finish_reason?: AttemptFinishReason | null;
  subtests: StoredSubtest[];
  items: StoredAttemptItem[];
}

export interface AdminAttemptSummary {
  id: string;
  user_id: string | null;
  guest_token_prefix: string | null;
  guest_public_id?: string | null;
  raw_guest_name?: string | null;
  guest_name: string | null;
  mode: string;
  set_id: string | null;
  subtest_filter: string | null;
  status: string;
  total_questions: number;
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
  violation_count: number;
  integrity_status: string;
  integrity_events: Array<{ id: string; event_type: string; detail: string | null; created_at: number }>;
  appeal_approved_at: number | null;
  appeal_approved_by: string | null;
  appeal_note: string | null;
  previous_integrity_status: string | null;
  assigned_by_admin: string | null;
  assigned_at: number | null;
  xp_credited_at: number | null;
  started_at: number;
  expires_at?: number | null;
  finished_at: number | null;
  finish_reason?: string | null;
}

function buildGuestSummaryFields(userId: string | null, rawGuestName: string | null | undefined, fullGuestTokenHash: string | null | undefined, attemptId: string) {
  if (userId) {
    return { guest_public_id: null, raw_guest_name: null, guest_name: null };
  }
  const ownerKey = fullGuestTokenHash ? `guest:${fullGuestTokenHash}` : `guest_att:${attemptId}`;
  const seed = fullGuestTokenHash || attemptId;
  return {
    guest_public_id: opaqueGuestPublicId(ownerKey),
    raw_guest_name: sanitizeGuestName(rawGuestName),
    guest_name: resolveGuestDisplayName(rawGuestName, seed),
  };
}

function toAdminAttemptSummary(att: StoredAttempt): AdminAttemptSummary {
  const includeEvents =
    (att.violation_count || 0) > 0 ||
    att.integrity_status !== 'clean' ||
    Boolean(att.appeal_approved_at);
  const gf = buildGuestSummaryFields(att.user_id, att.guest_name, att.guest_token_hash, att.id);
  return {
    id: att.id,
    user_id: att.user_id,
    guest_token_prefix: att.guest_token_hash ? att.guest_token_hash.slice(0, 8) : null,
    guest_public_id: gf.guest_public_id,
    raw_guest_name: gf.raw_guest_name,
    guest_name: gf.guest_name,
    mode: att.mode,
    set_id: att.set_id,
    subtest_filter: att.subtest_filter,
    status: att.status,
    total_questions: att.total_questions,
    answered_count: att.answered_count,
    correct_count: att.correct_count,
    streak_best: att.streak_best || 0,
    points_total: att.points_total || 0,
    score_overall: att.score_overall,
    score_potensi: att.score_potensi,
    score_mansoskul: att.score_mansoskul,
    score_literasi: att.score_literasi,
    jpm_percent: att.jpm_percent,
    jpm_category: att.jpm_category,
    nine_box_pos: att.nine_box_pos,
    violation_count: att.violation_count || 0,
    integrity_status: att.integrity_status || 'clean',
    integrity_events: includeEvents ? (att.integrity_events || []).slice(-50) : [],
    appeal_approved_at: att.appeal_approved_at ?? null,
    appeal_approved_by: att.appeal_approved_by ?? null,
    appeal_note: att.appeal_note ?? null,
    previous_integrity_status: att.previous_integrity_status ?? null,
    assigned_by_admin: att.assigned_by_admin ?? null,
    assigned_at: att.assigned_at ?? null,
    xp_credited_at: att.xp_credited_at ?? null,
    started_at: att.started_at,
    expires_at: att.expires_at ?? computeEffectiveAttemptExpiry(att),
    finished_at: att.finished_at,
    finish_reason: att.finish_reason ?? null,
  };
}

export interface UserProgressEntry {
  seen: number;
  corr: number;
  wrong: number;
  lastOk: number | null;
  bm: number;
  updatedAt: number;
}

export type UserProgressMap = Record<string, UserProgressEntry>;

export class ProAsnStoreDO implements DurableObject {
  private sql: SqlStorage;
  private state: DurableObjectState;
  private env: Env;
  private initialized = false;
  private scheduledAlarmAt: number | null = null;
  private rateLimits = new Map<string, { count: number; resetAt: number }>();

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
  }

  private ensureSchema(): void {
    if (this.initialized) return;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users_do (
        id TEXT PRIMARY KEY,
        username_lower TEXT NOT NULL UNIQUE,
        email_lower TEXT NOT NULL UNIQUE,
        google_sub TEXT,
        avatar_drive_id TEXT,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_do_users_gsub ON users_do(google_sub);
      CREATE INDEX IF NOT EXISTS idx_do_users_drive ON users_do(avatar_drive_id);

      CREATE TABLE IF NOT EXISTS sessions_do (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_do_sessions_uid ON sessions_do(user_id);

      CREATE TABLE IF NOT EXISTS attempts_do (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        guest_token_hash TEXT,
        mode TEXT NOT NULL,
        set_id TEXT,
        status TEXT NOT NULL,
        score_overall REAL,
        points_total INTEGER NOT NULL DEFAULT 0,
        answered_count INTEGER NOT NULL DEFAULT 0,
        correct_count INTEGER NOT NULL DEFAULT 0,
        streak_best INTEGER NOT NULL DEFAULT 0,
        integrity_status TEXT NOT NULL DEFAULT 'clean',
        started_at INTEGER NOT NULL,
        finished_at INTEGER,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_do_att_user ON attempts_do(user_id, mode, status);
      CREATE INDEX IF NOT EXISTS idx_do_att_guest ON attempts_do(guest_token_hash, mode, status);
      CREATE INDEX IF NOT EXISTS idx_do_att_status_started ON attempts_do(status, started_at);

      CREATE TABLE IF NOT EXISTS uqp_do (
        user_id TEXT PRIMARY KEY,
        progress_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS revoked_tokens_do (
        token_hash TEXT PRIMARY KEY,
        revoked_at INTEGER NOT NULL
      );

      DELETE FROM sessions_do WHERE user_id IN (SELECT id FROM users_do WHERE username_lower LIKE 'qa_live_%');
      DELETE FROM attempts_do WHERE user_id IN (SELECT id FROM users_do WHERE username_lower LIKE 'qa_live_%');
      DELETE FROM uqp_do WHERE user_id IN (SELECT id FROM users_do WHERE username_lower LIKE 'qa_live_%');
      DELETE FROM users_do WHERE username_lower LIKE 'qa_live_%';
    `);
    this.initialized = true;
  }

  private firstRow<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: any[]): T | null {
    const cur = this.sql.exec<T>(query, ...bindings);
    const next = cur.next();
    return next.done ? null : next.value;
  }

  private allRows<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: any[]): T[] {
    const out: T[] = [];
    const cur = this.sql.exec<T>(query, ...bindings);
    while (true) {
      const next = cur.next();
      if (next.done) break;
      out.push(next.value);
    }
    return out;
  }

  private queryAdminAttemptSummaries(limit = 2500): AdminAttemptSummary[] {
    const safeLimit = Math.max(1, Math.min(3000, Math.floor(limit)));
    try {
      const rows = this.allRows<{
        id: string;
        user_id: string | null;
        guest_token_hash: string | null;
        guest_name: string | null;
        mode: string;
        set_id: string | null;
        subtest_filter: string | null;
        status: string;
        total_questions: number | null;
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
        violation_count: number | null;
        integrity_status: string;
        integrity_events_json: string | null;
        appeal_approved_at: number | null;
        appeal_approved_by: string | null;
        appeal_note: string | null;
        previous_integrity_status: string | null;
        assigned_by_admin: string | null;
        assigned_at: number | null;
        xp_credited_at: number | null;
        started_at: number;
        expires_at: number | null;
        finished_at: number | null;
        finish_reason: string | null;
      }>(
        `SELECT
           id,
           user_id,
           guest_token_hash,
           json_extract(data_json, '$.guest_name') AS guest_name,
           mode,
           set_id,
           json_extract(data_json, '$.subtest_filter') AS subtest_filter,
           status,
           COALESCE(json_extract(data_json, '$.total_questions'), 0) AS total_questions,
           answered_count,
           correct_count,
           streak_best,
           points_total,
           score_overall,
           json_extract(data_json, '$.score_potensi') AS score_potensi,
           json_extract(data_json, '$.score_mansoskul') AS score_mansoskul,
           json_extract(data_json, '$.score_literasi') AS score_literasi,
           json_extract(data_json, '$.jpm_percent') AS jpm_percent,
           json_extract(data_json, '$.jpm_category') AS jpm_category,
           json_extract(data_json, '$.nine_box_pos') AS nine_box_pos,
           COALESCE(json_extract(data_json, '$.violation_count'), 0) AS violation_count,
           integrity_status,
           CASE
             WHEN integrity_status != 'clean'
               OR COALESCE(json_extract(data_json, '$.violation_count'), 0) > 0
               OR json_extract(data_json, '$.appeal_approved_at') IS NOT NULL
             THEN json_extract(data_json, '$.integrity_events')
             ELSE NULL
           END AS integrity_events_json,
           json_extract(data_json, '$.appeal_approved_at') AS appeal_approved_at,
           json_extract(data_json, '$.appeal_approved_by') AS appeal_approved_by,
           json_extract(data_json, '$.appeal_note') AS appeal_note,
           json_extract(data_json, '$.previous_integrity_status') AS previous_integrity_status,
           json_extract(data_json, '$.assigned_by_admin') AS assigned_by_admin,
           json_extract(data_json, '$.assigned_at') AS assigned_at,
           json_extract(data_json, '$.xp_credited_at') AS xp_credited_at,
           started_at,
           json_extract(data_json, '$.expires_at') AS expires_at,
           finished_at,
           json_extract(data_json, '$.finish_reason') AS finish_reason
         FROM attempts_do
         ORDER BY
           CASE WHEN status = 'completed' OR integrity_status != 'clean' OR answered_count > 0 THEN 0 ELSE 1 END ASC,
           started_at DESC
         LIMIT ?`,
        safeLimit
      );
      return rows
        .map((r) => {
          let parsedEvents: AdminAttemptSummary['integrity_events'] = [];
          if (typeof r.integrity_events_json === 'string' && r.integrity_events_json.startsWith('[')) {
            try {
              parsedEvents = (JSON.parse(r.integrity_events_json) as AdminAttemptSummary['integrity_events']).slice(-50);
            } catch {
              parsedEvents = [];
            }
          }
          const gf = buildGuestSummaryFields(r.user_id, r.guest_name, r.guest_token_hash, r.id);
          return {
            id: r.id,
            user_id: r.user_id,
            guest_token_prefix: r.guest_token_hash ? r.guest_token_hash.slice(0, 8) : null,
            guest_public_id: gf.guest_public_id,
            raw_guest_name: gf.raw_guest_name,
            guest_name: gf.guest_name,
            mode: r.mode,
            set_id: r.set_id ?? null,
            subtest_filter: r.subtest_filter ?? null,
            status: r.status,
            total_questions: Number(r.total_questions || 0),
            answered_count: Number(r.answered_count || 0),
            correct_count: Number(r.correct_count || 0),
            streak_best: Number(r.streak_best || 0),
            points_total: Number(r.points_total || 0),
            score_overall: r.score_overall !== null && r.score_overall !== undefined ? Number(r.score_overall) : null,
            score_potensi: r.score_potensi !== null && r.score_potensi !== undefined ? Number(r.score_potensi) : null,
            score_mansoskul: r.score_mansoskul !== null && r.score_mansoskul !== undefined ? Number(r.score_mansoskul) : null,
            score_literasi: r.score_literasi !== null && r.score_literasi !== undefined ? Number(r.score_literasi) : null,
            jpm_percent: r.jpm_percent !== null && r.jpm_percent !== undefined ? Number(r.jpm_percent) : null,
            jpm_category: r.jpm_category ?? null,
            nine_box_pos: r.nine_box_pos !== null && r.nine_box_pos !== undefined ? Number(r.nine_box_pos) : null,
            violation_count: Number(r.violation_count || 0),
            integrity_status: r.integrity_status || 'clean',
            integrity_events: parsedEvents,
            appeal_approved_at: r.appeal_approved_at !== null && r.appeal_approved_at !== undefined ? Number(r.appeal_approved_at) : null,
            appeal_approved_by: r.appeal_approved_by ?? null,
            appeal_note: r.appeal_note ?? null,
            previous_integrity_status: r.previous_integrity_status ?? null,
            assigned_by_admin: r.assigned_by_admin ?? null,
            assigned_at: r.assigned_at !== null && r.assigned_at !== undefined ? Number(r.assigned_at) : null,
            xp_credited_at: r.xp_credited_at !== null && r.xp_credited_at !== undefined ? Number(r.xp_credited_at) : null,
            started_at: Number(r.started_at || 0),
            expires_at: r.expires_at !== null && r.expires_at !== undefined ? Number(r.expires_at) : null,
            finished_at: r.finished_at !== null && r.finished_at !== undefined ? Number(r.finished_at) : null,
            finish_reason: r.finish_reason ?? null,
          };
        })
        .sort((a, b) => (b.started_at || 0) - (a.started_at || 0));
    } catch {
      const out: AdminAttemptSummary[] = [];
      const cur = this.sql.exec<{ data_json: string }>(
        `SELECT data_json FROM attempts_do
         ORDER BY
           CASE WHEN status = 'completed' OR integrity_status != 'clean' OR answered_count > 0 THEN 0 ELSE 1 END ASC,
           started_at DESC
         LIMIT ?`,
        Math.min(500, safeLimit)
      );
      while (true) {
        const next = cur.next();
        if (next.done) break;
        out.push(toAdminAttemptSummary(JSON.parse(next.value.data_json) as StoredAttempt));
      }
      return out.sort((a, b) => (b.started_at || 0) - (a.started_at || 0));
    }
  }

  private persistAttemptRow(att: StoredAttempt): void {
    this.sql.exec(
      `INSERT INTO attempts_do (
         id, user_id, guest_token_hash, mode, set_id, status, score_overall,
         points_total, answered_count, correct_count, streak_best, integrity_status,
         started_at, finished_at, data_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         user_id = excluded.user_id,
         guest_token_hash = excluded.guest_token_hash,
         status = excluded.status,
         score_overall = excluded.score_overall,
         points_total = excluded.points_total,
         answered_count = excluded.answered_count,
         correct_count = excluded.correct_count,
         streak_best = excluded.streak_best,
         integrity_status = excluded.integrity_status,
         finished_at = excluded.finished_at,
         data_json = excluded.data_json`,
      att.id,
      att.user_id,
      att.guest_token_hash,
      att.mode,
      att.set_id,
      att.status,
      att.score_overall,
      att.points_total,
      att.answered_count,
      att.correct_count,
      att.streak_best,
      att.integrity_status,
      att.started_at,
      att.finished_at,
      JSON.stringify(att)
    );
  }

  private async scheduleNextExpiryAlarm(): Promise<void> {
    try {
      const rows = this.allRows<{ data_json: string }>(
        "SELECT data_json FROM attempts_do WHERE status = 'active' ORDER BY started_at ASC LIMIT 100"
      );
      if (rows.length === 0) {
        this.scheduledAlarmAt = null;
        return;
      }
      let minExpiry = Number.POSITIVE_INFINITY;
      for (const r of rows) {
        const att = JSON.parse(r.data_json) as StoredAttempt;
        const exp = computeEffectiveAttemptExpiry(att);
        if (exp < minExpiry) minExpiry = exp;
      }
      if (!Number.isFinite(minExpiry)) return;
      const targetAt = Math.max(Date.now() + 2000, minExpiry);
      if (this.scheduledAlarmAt !== null && Math.abs(this.scheduledAlarmAt - targetAt) < 5000 && this.scheduledAlarmAt <= targetAt) {
        return;
      }
      this.scheduledAlarmAt = targetAt;
      await this.state.storage.setAlarm(targetAt);
    } catch {
      // ignore alarm scheduling errors in restricted runtimes
    }
  }

  private async sweepExpiredAttemptsInternal(opts?: {
    userId?: string | null;
    guestTokenHashes?: string[];
    attemptId?: string | null;
    now?: number;
    limit?: number;
  }): Promise<{ ok: boolean; sweptCount: number; finalizedIds: string[]; abandonedIds: string[] }> {
    const now = typeof opts?.now === 'number' ? opts.now : Date.now();
    const safeLimit = Math.max(1, Math.min(50, Math.floor(opts?.limit ?? 25)));
    const hashes = Array.isArray(opts?.guestTokenHashes)
      ? Array.from(new Set(opts.guestTokenHashes.filter((h): h is string => typeof h === 'string' && h.length > 0))).slice(0, 30)
      : [];

    let rows: Array<{ data_json: string }> = [];
    if (opts?.attemptId) {
      rows = this.allRows<{ data_json: string }>(
        "SELECT data_json FROM attempts_do WHERE id = ? AND status = 'active' LIMIT 1",
        opts.attemptId
      );
    } else if (opts?.userId) {
      rows = this.allRows<{ data_json: string }>(
        "SELECT data_json FROM attempts_do WHERE user_id = ? AND status = 'active' ORDER BY started_at ASC LIMIT 50",
        opts.userId
      );
    } else if (hashes.length > 0) {
      const ph = hashes.map(() => '?').join(',');
      rows = this.allRows<{ data_json: string }>(
        `SELECT data_json FROM attempts_do WHERE user_id IS NULL AND guest_token_hash IN (${ph}) AND status = 'active' ORDER BY started_at ASC LIMIT 50`,
        ...hashes
      );
    } else {
      rows = this.allRows<{ data_json: string }>(
        "SELECT data_json FROM attempts_do WHERE status = 'active' ORDER BY started_at ASC LIMIT 80"
      );
    }

    const expired: StoredAttempt[] = [];
    for (const r of rows) {
      const att = JSON.parse(r.data_json) as StoredAttempt;
      if (isAttemptExpired(att, now)) {
        expired.push(att);
        if (expired.length >= safeLimit) break;
      }
    }

    if (expired.length === 0) {
      return { ok: true, sweptCount: 0, finalizedIds: [], abandonedIds: [] };
    }

    const bank = await getQuestionBank(this.env.DB);
    const finalizedIds: string[] = [];
    const abandonedIds: string[] = [];

    for (const att of expired) {
      const effectiveExp = computeEffectiveAttemptExpiry(att);
      const finishedAt = Math.min(now, effectiveExp);
      const action = getExpiryAction(att);
      if (action === 'finalize') {
        let jenjang = 'Ahli Pertama';
        let ownerUser: UserRow | null = null;
        if (att.user_id) {
          const uRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', att.user_id);
          if (uRow) {
            ownerUser = JSON.parse(uRow.data_json) as UserRow;
            if (ownerUser.jenjang_target) jenjang = ownerUser.jenjang_target;
          }
        }
        const { shouldCreditXp, xpGain, streakBest } = applyFinalizationToAttempt(att, bank.byId, jenjang, {
          now,
          finishedAt,
          finishReason: 'auto_expired',
        });
        this.persistAttemptRow(att);
        if (shouldCreditXp && xpGain > 0 && ownerUser && att.user_id) {
          ownerUser.xp = (ownerUser.xp || 0) + xpGain;
          ownerUser.streak_best = Math.max(ownerUser.streak_best || 0, streakBest);
          ownerUser.updated_at = now;
          this.sql.exec(
            'UPDATE users_do SET data_json = ?, updated_at = ? WHERE id = ?',
            JSON.stringify(ownerUser),
            now,
            att.user_id
          );
        }
        finalizedIds.push(att.id);
      } else {
        applyAbandonmentToAttempt(att, finishedAt, 'auto_abandoned');
        this.persistAttemptRow(att);
        abandonedIds.push(att.id);
      }
    }

    await this.scheduleNextExpiryAlarm();

    return {
      ok: true,
      sweptCount: finalizedIds.length + abandonedIds.length,
      finalizedIds,
      abandonedIds,
    };
  }

  async alarm(): Promise<void> {
    this.ensureSchema();
    this.scheduledAlarmAt = null;
    try {
      await this.sweepExpiredAttemptsInternal({ limit: 40 });
    } catch {
      // swallow to avoid infinite immediate alarm loops on transient D1 error
    }
    await this.scheduleNextExpiryAlarm();
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureSchema();
    let payload: { action: string; data?: any };
    try {
      payload = (await request.json()) as { action: string; data?: any };
    } catch {
      return Response.json({ ok: false, error: 'Bad DO RPC payload' }, { status: 400 });
    }

    const { action, data } = payload;

    switch (action) {
      case 'checkRateLimit': {
        const { bucketKey, limit, windowMs } = data as { bucketKey: string; limit: number; windowMs: number };
        const now = Date.now();
        // Keep map bounded
        if (this.rateLimits.size > 4000) {
          for (const [k, v] of this.rateLimits) {
            if (v.resetAt <= now) this.rateLimits.delete(k);
          }
        }
        const cur = this.rateLimits.get(bucketKey);
        if (!cur || cur.resetAt <= now) {
          const resetAt = now + windowMs;
          this.rateLimits.set(bucketKey, { count: 1, resetAt });
          return Response.json({ ok: true, allowed: true, remaining: limit - 1, resetAt });
        }
        if (cur.count >= limit) {
          return Response.json({ ok: true, allowed: false, remaining: 0, resetAt: cur.resetAt });
        }
        cur.count += 1;
        return Response.json({ ok: true, allowed: true, remaining: limit - cur.count, resetAt: cur.resetAt });
      }

      case 'getUserById': {
        const row = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', data.id);
        return Response.json({ ok: true, user: row ? JSON.parse(row.data_json) : null });
      }

      case 'findUserByIdentifier': {
        const ident = String(data.identifier || '').toLowerCase();
        const row = this.firstRow<{ data_json: string }>(
          'SELECT data_json FROM users_do WHERE username_lower = ? OR email_lower = ?',
          ident,
          ident
        );
        return Response.json({ ok: true, user: row ? JSON.parse(row.data_json) : null });
      }

      case 'findUserByUsernameEmail': {
        const uLower = String(data.usernameLower || '').toLowerCase();
        const eLower = String(data.emailLower || '').toLowerCase();
        const row = this.firstRow<{ data_json: string }>(
          'SELECT data_json FROM users_do WHERE username_lower = ? OR email_lower = ?',
          uLower,
          eLower
        );
        return Response.json({ ok: true, user: row ? JSON.parse(row.data_json) : null });
      }

      case 'findUserByGoogleOrEmail': {
        const sub = String(data.googleSub || '');
        const eLower = String(data.emailLower || '').toLowerCase();
        const row = this.firstRow<{ data_json: string }>(
          'SELECT data_json FROM users_do WHERE google_sub = ? OR email_lower = ?',
          sub,
          eLower
        );
        return Response.json({ ok: true, user: row ? JSON.parse(row.data_json) : null });
      }

      case 'findUserByAvatarDriveId': {
        const row = this.firstRow<{ id: string }>(
          'SELECT id FROM users_do WHERE avatar_drive_id = ?',
          String(data.fileId || '')
        );
        return Response.json({ ok: true, found: Boolean(row) });
      }

      case 'upsertUser': {
        const u = data.user as UserRow;
        this.sql.exec(
          `INSERT INTO users_do (id, username_lower, email_lower, google_sub, avatar_drive_id, data_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             username_lower = excluded.username_lower,
             email_lower = excluded.email_lower,
             google_sub = excluded.google_sub,
             avatar_drive_id = excluded.avatar_drive_id,
             data_json = excluded.data_json,
             updated_at = excluded.updated_at`,
          u.id,
          u.username.toLowerCase(),
          u.email.toLowerCase(),
          u.google_sub,
          u.avatar_drive_id,
          JSON.stringify(u),
          u.updated_at
        );
        return Response.json({ ok: true, user: u });
      }

      case 'addUserXpAndStreak': {
        const { userId, xpGain, streakBest, updatedAt } = data as {
          userId: string;
          xpGain: number;
          streakBest: number;
          updatedAt: number;
        };
        const row = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', userId);
        if (!row) return Response.json({ ok: true, updated: false });
        const u = JSON.parse(row.data_json) as UserRow;
        u.xp = (u.xp || 0) + xpGain;
        u.streak_best = Math.max(u.streak_best || 0, streakBest || 0);
        u.updated_at = updatedAt;
        this.sql.exec('UPDATE users_do SET data_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(u), updatedAt, userId);
        return Response.json({ ok: true, updated: true, user: u });
      }

      case 'listAllUsers': {
        const rows = this.allRows<{ data_json: string }>('SELECT data_json FROM users_do');
        return Response.json({ ok: true, users: rows.map((r) => JSON.parse(r.data_json) as UserRow) });
      }

      case 'deleteSelfAccount': {
        const userId = String(data.userId || '');
        this.sql.exec('DELETE FROM sessions_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM attempts_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM uqp_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM users_do WHERE id = ?', userId);
        return Response.json({ ok: true });
      }

      case 'createSession': {
        const { tokenHash, userId, expiresAt } = data as { tokenHash: string; userId: string; expiresAt?: number };
        const exp = typeof expiresAt === 'number' ? expiresAt : 0;
        this.sql.exec(
          'INSERT OR REPLACE INTO sessions_do (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
          tokenHash,
          userId,
          exp
        );
        return Response.json({ ok: true });
      }

      case 'getSession': {
        const tokenHash = String(data.tokenHash || '');
        const sess = this.firstRow<{ user_id: string; expires_at: number }>(
          'SELECT user_id, expires_at FROM sessions_do WHERE token_hash = ?',
          tokenHash
        );
        const now = Date.now();
        if (!sess || (sess.expires_at > 0 && sess.expires_at <= now)) {
          return Response.json({ ok: true, userId: null, user: null, renewed: false });
        }
        let renewed = false;
        // Upgrade any legacy timestamped session to permanent (expires_at = 0) until explicit logout
        if (sess.expires_at !== 0) {
          this.sql.exec('UPDATE sessions_do SET expires_at = 0 WHERE token_hash = ?', tokenHash);
          renewed = true;
        }
        const uRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', sess.user_id);
        return Response.json({
          ok: true,
          userId: sess.user_id,
          expiresAt: 0,
          renewed,
          user: uRow ? (JSON.parse(uRow.data_json) as UserRow) : null,
        });
      }

      case 'deleteSession': {
        const tokenHash = String(data.tokenHash || '');
        if (tokenHash) {
          this.sql.exec('DELETE FROM sessions_do WHERE token_hash = ?', tokenHash);
          this.sql.exec(
            'INSERT OR REPLACE INTO revoked_tokens_do (token_hash, revoked_at) VALUES (?, ?)',
            tokenHash,
            Date.now()
          );
        }
        return Response.json({ ok: true });
      }

      case 'isTokenRevoked': {
        const tokenHash = String(data.tokenHash || '');
        if (!tokenHash) return Response.json({ ok: true, revoked: false });
        const row = this.firstRow<{ token_hash: string }>(
          'SELECT token_hash FROM revoked_tokens_do WHERE token_hash = ?',
          tokenHash
        );
        return Response.json({ ok: true, revoked: Boolean(row) });
      }

      case 'saveAttempt': {
        const att = data.attempt as StoredAttempt;
        this.persistAttemptRow(att);
        if (att.status === 'active') {
          void this.scheduleNextExpiryAlarm();
        }
        return Response.json({ ok: true });
      }

      case 'sweepExpiredAttempts': {
        const res = await this.sweepExpiredAttemptsInternal({
          userId: typeof data?.userId === 'string' ? data.userId : null,
          guestTokenHashes: Array.isArray(data?.guestTokenHashes) ? data.guestTokenHashes : undefined,
          attemptId: typeof data?.attemptId === 'string' ? data.attemptId : null,
          now: typeof data?.now === 'number' ? data.now : undefined,
          limit: typeof data?.limit === 'number' ? data.limit : undefined,
        });
        return Response.json(res);
      }

      case 'listActiveAttemptsForOwner': {
        const { userId, guestTokenHash } = data as { userId: string | null; guestTokenHash: string | null };
        const rows = userId
          ? this.allRows<{ data_json: string }>(
              "SELECT data_json FROM attempts_do WHERE user_id = ? AND status = 'active' ORDER BY started_at DESC LIMIT 10",
              userId
            )
          : guestTokenHash
          ? this.allRows<{ data_json: string }>(
              "SELECT data_json FROM attempts_do WHERE user_id IS NULL AND guest_token_hash = ? AND status = 'active' ORDER BY started_at DESC LIMIT 10",
              guestTokenHash
            )
          : [];
        const attempts = rows.map((r) => {
          const att = JSON.parse(r.data_json) as StoredAttempt;
          const curSub = att.subtests?.[att.current_subtest_idx] || null;
          return {
            id: att.id,
            mode: att.mode,
            setId: att.set_id ?? null,
            subtestFilter: att.subtest_filter ?? null,
            viewPhase: att.view_phase || 'ujian',
            currentSubtestIdx: att.current_subtest_idx || 0,
            activeSubtestTitle: curSub?.title ?? null,
            answeredCount: att.answered_count || 0,
            totalQuestions: att.total_questions || 0,
            startedAt: att.started_at,
            lastActivityAt: computeLastActivityAt(att),
            expiresAt: computeEffectiveAttemptExpiry(att),
          };
        });
        return Response.json({ ok: true, attempts });
      }

      case 'getAttempt': {
        const row = this.firstRow<{ data_json: string }>('SELECT data_json FROM attempts_do WHERE id = ?', String(data.id || ''));
        return Response.json({ ok: true, attempt: row ? (JSON.parse(row.data_json) as StoredAttempt) : null });
      }

      case 'findActiveAttempt': {
        const { userId, guestTokenHash, mode, setId } = data as {
          userId: string | null;
          guestTokenHash: string | null;
          mode: string;
          setId?: string | null;
        };
        const row = userId
          ? setId
            ? this.firstRow<{ id: string }>(
                "SELECT id FROM attempts_do WHERE mode = ? AND set_id = ? AND status = 'active' AND user_id = ? LIMIT 1",
                mode,
                setId,
                userId
              )
            : this.firstRow<{ id: string }>(
                "SELECT id FROM attempts_do WHERE mode = ? AND status = 'active' AND user_id = ? LIMIT 1",
                mode,
                userId
              )
          : guestTokenHash
          ? setId
            ? this.firstRow<{ id: string }>(
                "SELECT id FROM attempts_do WHERE mode = ? AND set_id = ? AND status = 'active' AND guest_token_hash = ? LIMIT 1",
                mode,
                setId,
                guestTokenHash
              )
            : this.firstRow<{ id: string }>(
                "SELECT id FROM attempts_do WHERE mode = ? AND status = 'active' AND guest_token_hash = ? LIMIT 1",
                mode,
                guestTokenHash
              )
          : null;
        return Response.json({ ok: true, activeAttemptId: row?.id ?? null });
      }

      case 'listUserFlashSeen': {
        const { userId, guestTokenHash } = data as { userId: string | null; guestTokenHash: string | null };
        const rows = userId
          ? this.allRows<{ data_json: string }>(
              "SELECT data_json FROM attempts_do WHERE user_id = ? AND mode = 'flashcard'",
              userId
            )
          : guestTokenHash
          ? this.allRows<{ data_json: string }>(
              "SELECT data_json FROM attempts_do WHERE guest_token_hash = ? AND mode = 'flashcard'",
              guestTokenHash
            )
          : [];
        const seen: string[] = [];
        for (const r of rows) {
          const att = JSON.parse(r.data_json) as StoredAttempt;
          for (const it of att.items) {
            if (it.served_at !== null) seen.push(it.question_id);
          }
        }
        return Response.json({ ok: true, seenIds: seen });
      }

      case 'listUserAttempts': {
        const userId = String(data.userId || '');
        const rows = this.allRows<{ data_json: string }>(
          'SELECT data_json FROM attempts_do WHERE user_id = ? ORDER BY started_at DESC LIMIT 80',
          userId
        );
        return Response.json({ ok: true, attempts: rows.map((r) => JSON.parse(r.data_json) as StoredAttempt) });
      }

      case 'listCompletedAttempts': {
        const rows = this.allRows<{ data_json: string }>(
          "SELECT data_json FROM attempts_do WHERE status = 'completed' AND integrity_status != 'flagged' AND score_overall IS NOT NULL AND answered_count > 0 ORDER BY finished_at DESC LIMIT 1000"
        );
        return Response.json({ ok: true, attempts: rows.map((r) => JSON.parse(r.data_json) as StoredAttempt) });
      }

      case 'listGuestAttemptsByHashes': {
        const rawHashes = Array.isArray(data?.guestTokenHashes) ? data.guestTokenHashes : [];
        const hashes = Array.from(
          new Set(rawHashes.map((h: unknown) => (typeof h === 'string' ? h.trim() : '')).filter(Boolean))
        ).slice(0, 30);
        if (hashes.length === 0) {
          return Response.json({ ok: true, attempts: [] });
        }
        const placeholders = hashes.map(() => '?').join(',');
        const rows = this.allRows<{ data_json: string }>(
          `SELECT data_json FROM attempts_do WHERE user_id IS NULL AND guest_token_hash IN (${placeholders}) ORDER BY started_at DESC LIMIT 100`,
          ...hashes
        );
        let attempts = rows.map((r) => JSON.parse(r.data_json) as StoredAttempt);
        const rawIds = Array.isArray(data?.attemptIds) ? data.attemptIds : [];
        const idFilter = rawIds.filter((x: unknown): x is string => typeof x === 'string' && x.length > 0);
        if (idFilter.length > 0) {
          const idSet = new Set(idFilter);
          attempts = attempts.filter((a) => idSet.has(a.id));
        }
        return Response.json({ ok: true, attempts });
      }

      case 'claimGuestAttempts': {
        const { userId, attemptIds, allowedGuestTokenHashes, recomputedReports, now } = data as {
          userId: string;
          attemptIds: string[];
          allowedGuestTokenHashes: string[];
          recomputedReports?: Record<string, ComputedReport>;
          now: number;
        };
        const uRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', userId);
        if (!uRow) {
          return Response.json({ ok: false, error: 'Akun tidak ditemukan' });
        }
        const u = JSON.parse(uRow.data_json) as UserRow;
        const allowedSet = new Set(
          (Array.isArray(allowedGuestTokenHashes) ? allowedGuestTokenHashes : []).filter(
            (h): h is string => typeof h === 'string' && h.length > 0
          )
        );
        const uniqueIds = Array.from(
          new Set((Array.isArray(attemptIds) ? attemptIds : []).filter((x): x is string => typeof x === 'string' && x.length > 0))
        ).slice(0, 50);

        const progRow = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        const progressMap: UserProgressMap = progRow ? JSON.parse(progRow.progress_json) : {};

        const claimedIds: string[] = [];
        const skippedIds: string[] = [];
        let xpGain = 0;
        let maxStreak = 0;
        let progressTouched = false;

        for (const aid of uniqueIds) {
          const aRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM attempts_do WHERE id = ?', aid);
          if (!aRow) {
            skippedIds.push(aid);
            continue;
          }
          const att = JSON.parse(aRow.data_json) as StoredAttempt;
          if (
            att.user_id !== null ||
            !att.guest_token_hash ||
            !allowedSet.has(att.guest_token_hash) ||
            att.status !== 'completed'
          ) {
            skippedIds.push(aid);
            continue;
          }

          att.user_id = userId;
          att.guest_token_hash = null;
          const rep = recomputedReports?.[att.id];
          if (rep) {
            att.score_overall = rep.scoreOverall;
            att.score_potensi = rep.scorePotensi;
            att.score_mansoskul = rep.scoreMansoskul;
            att.score_literasi = rep.scoreLiterasi;
            att.jpm_percent = rep.jpmPercent;
            att.jpm_category = rep.jpmCategory;
            att.nine_box_pos = rep.nineBoxPos;
            att.riasec = rep.riasec;
            att.talentDna = rep.talentDna;
            att.detail = rep.detail;
          }

          if (att.integrity_status !== 'flagged' && !att.xp_credited_at && (att.answered_count || 0) > 0) {
            xpGain += Math.max(10, att.points_total || 0);
            maxStreak = Math.max(maxStreak, att.streak_best || 0);
            att.xp_credited_at = now;
          }

          this.sql.exec(
            'UPDATE attempts_do SET user_id = ?, guest_token_hash = NULL, score_overall = ?, data_json = ? WHERE id = ?',
            userId,
            att.score_overall,
            JSON.stringify(att),
            att.id
          );

          for (const it of att.items || []) {
            if (it.answered_at !== null && it.is_correct !== null) {
              const prev = progressMap[it.question_id] || {
                seen: 0,
                corr: 0,
                wrong: 0,
                lastOk: null,
                bm: 0,
                updatedAt: now,
              };
              progressMap[it.question_id] = {
                seen: prev.seen + 1,
                corr: prev.corr + (it.is_correct === 1 ? 1 : 0),
                wrong: prev.wrong + (it.is_correct === 0 ? 1 : 0),
                lastOk: it.is_correct,
                bm: prev.bm,
                updatedAt: now,
              };
              progressTouched = true;
            }
          }

          claimedIds.push(att.id);
        }

        if (claimedIds.length > 0) {
          u.xp = (u.xp || 0) + xpGain;
          u.streak_best = Math.max(u.streak_best || 0, maxStreak);
          u.updated_at = now;
          this.sql.exec(
            'UPDATE users_do SET data_json = ?, updated_at = ? WHERE id = ?',
            JSON.stringify(u),
            now,
            userId
          );
          if (progressTouched) {
            this.sql.exec(
              `INSERT INTO uqp_do (user_id, progress_json, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET progress_json = excluded.progress_json, updated_at = excluded.updated_at`,
              userId,
              JSON.stringify(progressMap),
              now
            );
          }
        }

        return Response.json({ ok: true, claimedIds, skippedIds, xpAdded: xpGain, user: u });
      }

      case 'deleteGuestAttemptsByHashes': {
        const rawHashes = Array.isArray(data?.guestTokenHashes) ? data.guestTokenHashes : [];
        const hashes = Array.from(
          new Set(rawHashes.map((h: unknown) => (typeof h === 'string' ? h.trim() : '')).filter(Boolean))
        ).slice(0, 30);
        if (hashes.length === 0) {
          return Response.json({ ok: true, deleted: false });
        }
        const hPh = hashes.map(() => '?').join(',');
        const rawIds = Array.isArray(data?.attemptIds) ? data.attemptIds : [];
        const ids = Array.from(
          new Set(rawIds.filter((x: unknown): x is string => typeof x === 'string' && x.length > 0))
        ).slice(0, 50);
        if (ids.length > 0) {
          const idPh = ids.map(() => '?').join(',');
          this.sql.exec(
            `DELETE FROM attempts_do WHERE user_id IS NULL AND guest_token_hash IN (${hPh}) AND id IN (${idPh})`,
            ...hashes,
            ...ids
          );
        } else {
          this.sql.exec(`DELETE FROM attempts_do WHERE user_id IS NULL AND guest_token_hash IN (${hPh})`, ...hashes);
        }
        return Response.json({ ok: true, deleted: true });
      }

      case 'getUserProgress': {
        const userId = String(data.userId || '');
        const row = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        return Response.json({ ok: true, progress: row ? (JSON.parse(row.progress_json) as UserProgressMap) : {} });
      }

      case 'recordQuestionProgress': {
        const { userId, questionId, isCorrect, now } = data as {
          userId: string;
          questionId: string;
          isCorrect: number;
          now: number;
        };
        const row = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        const map: UserProgressMap = row ? JSON.parse(row.progress_json) : {};
        const prev = map[questionId] || { seen: 0, corr: 0, wrong: 0, lastOk: null, bm: 0, updatedAt: now };
        map[questionId] = {
          seen: prev.seen + 1,
          corr: prev.corr + (isCorrect === 1 ? 1 : 0),
          wrong: prev.wrong + (isCorrect === 0 ? 1 : 0),
          lastOk: isCorrect,
          bm: prev.bm,
          updatedAt: now,
        };
        this.sql.exec(
          `INSERT INTO uqp_do (user_id, progress_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET progress_json = excluded.progress_json, updated_at = excluded.updated_at`,
          userId,
          JSON.stringify(map),
          now
        );
        return Response.json({ ok: true });
      }
      case 'recordQuestionProgressBatch': {
        const { userId, entries, now } = data as {
          userId: string;
          entries: Array<{ questionId: string; isCorrect: number | null; bookmark?: boolean }>;
          now: number;
        };
        if (!Array.isArray(entries) || entries.length === 0) {
          return Response.json({ ok: true, updated: 0 });
        }
        const row = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        const map: UserProgressMap = row ? JSON.parse(row.progress_json) : {};
        for (const entry of entries) {
          if (!entry.questionId) continue;
          const prev = map[entry.questionId] || { seen: 0, corr: 0, wrong: 0, lastOk: null, bm: 0, updatedAt: now };
          const hasCorrect = typeof entry.isCorrect === 'number';
          map[entry.questionId] = {
            seen: prev.seen + (hasCorrect ? 1 : 0),
            corr: prev.corr + (entry.isCorrect === 1 ? 1 : 0),
            wrong: prev.wrong + (entry.isCorrect === 0 ? 1 : 0),
            lastOk: hasCorrect ? entry.isCorrect : prev.lastOk,
            bm: typeof entry.bookmark === 'boolean' ? (entry.bookmark ? 1 : 0) : prev.bm,
            updatedAt: now,
          };
        }
        this.sql.exec(
          `INSERT INTO uqp_do (user_id, progress_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET progress_json = excluded.progress_json, updated_at = excluded.updated_at`,
          userId,
          JSON.stringify(map),
          now
        );
        return Response.json({ ok: true, updated: entries.length });
      }

      case 'toggleBookmark': {
        const { userId, questionId, now } = data as { userId: string; questionId: string; now: number };
        const row = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        const map: UserProgressMap = row ? JSON.parse(row.progress_json) : {};
        const prev = map[questionId] || { seen: 0, corr: 0, wrong: 0, lastOk: null, bm: 0, updatedAt: now };
        const nextBm = prev.bm === 1 ? 0 : 1;
        map[questionId] = { ...prev, bm: nextBm, updatedAt: now };
        this.sql.exec(
          `INSERT INTO uqp_do (user_id, progress_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET progress_json = excluded.progress_json, updated_at = excluded.updated_at`,
          userId,
          JSON.stringify(map),
          now
        );
        return Response.json({ ok: true, isBookmarked: nextBm === 1 });
      }

      case 'adminListAttemptSummaries': {
        const limit = typeof data?.limit === 'number' ? data.limit : 2500;
        const attempts = this.queryAdminAttemptSummaries(limit);
        return Response.json({ ok: true, attempts });
      }

      case 'adminListOverview': {
        const userRows = this.allRows<{ data_json: string }>('SELECT data_json FROM users_do ORDER BY updated_at DESC');
        const users = userRows.map((r) => JSON.parse(r.data_json) as UserRow);
        const attempts = this.queryAdminAttemptSummaries(2500);
        return Response.json({ ok: true, users, attempts });
      }

      case 'adminDeleteAttempt': {
        const attemptId = String(data?.attemptId || '');
        if (!attemptId) {
          return Response.json({ ok: false, error: 'attemptId wajib diisi' }, { status: 400 });
        }
        this.sql.exec('DELETE FROM attempts_do WHERE id = ?', attemptId);
        return Response.json({ ok: true, deletedAttemptId: attemptId });
      }

      case 'adminSetAttemptIntegrity': {
        const { attemptId, nextStatus, adminUsername, note, now } = data as {
          attemptId: string;
          nextStatus: 'clean' | 'warning' | 'flagged';
          adminUsername: string;
          note?: string | null;
          now: number;
        };
        const aRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM attempts_do WHERE id = ?', attemptId);
        if (!aRow) {
          return Response.json({ ok: false, error: 'Sesi tidak ditemukan' });
        }
        const att = JSON.parse(aRow.data_json) as StoredAttempt;
        const prevStatus = att.integrity_status || 'clean';
        att.integrity_status = nextStatus;

        if (nextStatus === 'clean' && prevStatus !== 'clean') {
          att.previous_integrity_status = prevStatus;
          att.appeal_approved_at = now;
          att.appeal_approved_by = adminUsername;
          att.appeal_note = note ? String(note).slice(0, 300) : null;
        } else if (note !== undefined) {
          att.appeal_note = note ? String(note).slice(0, 300) : null;
        }

        let xpAdded = 0;
        if (nextStatus === 'clean' && prevStatus === 'flagged' && att.user_id && att.status === 'completed' && !att.xp_credited_at && (att.answered_count || 0) > 0) {
          const xpGain = Math.max(10, att.points_total || 0);
          att.xp_credited_at = now;
          const uRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', att.user_id);
          if (uRow) {
            const u = JSON.parse(uRow.data_json) as UserRow;
            u.xp = (u.xp || 0) + xpGain;
            u.streak_best = Math.max(u.streak_best || 0, att.streak_best || 0);
            u.updated_at = now;
            this.sql.exec(
              'UPDATE users_do SET data_json = ?, updated_at = ? WHERE id = ?',
              JSON.stringify(u),
              now,
              att.user_id
            );
            xpAdded = xpGain;
          }
        }

        this.sql.exec(
          'UPDATE attempts_do SET integrity_status = ?, data_json = ? WHERE id = ?',
          att.integrity_status,
          JSON.stringify(att),
          att.id
        );

        return Response.json({
          ok: true,
          attempt: toAdminAttemptSummary(att),
          xpAdded,
          previousStatus: prevStatus,
        });
      }

      case 'adminAssignGuestAttempts': {
        const { userId, attemptIds, adminUsername, recomputedReports, now } = data as {
          userId: string;
          attemptIds: string[];
          adminUsername: string;
          recomputedReports?: Record<string, ComputedReport>;
          now: number;
        };
        const uRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM users_do WHERE id = ?', userId);
        if (!uRow) {
          return Response.json({ ok: false, error: 'Akun tujuan tidak ditemukan' });
        }
        const u = JSON.parse(uRow.data_json) as UserRow;
        const uniqueIds = Array.from(
          new Set((Array.isArray(attemptIds) ? attemptIds : []).filter((x): x is string => typeof x === 'string' && x.length > 0))
        ).slice(0, 50);

        const progRow = this.firstRow<{ progress_json: string }>('SELECT progress_json FROM uqp_do WHERE user_id = ?', userId);
        const progressMap: UserProgressMap = progRow ? JSON.parse(progRow.progress_json) : {};

        const assignedIds: string[] = [];
        const skippedIds: string[] = [];
        let xpGain = 0;
        let maxStreak = 0;
        let progressTouched = false;

        for (const aid of uniqueIds) {
          const aRow = this.firstRow<{ data_json: string }>('SELECT data_json FROM attempts_do WHERE id = ?', aid);
          if (!aRow) {
            skippedIds.push(aid);
            continue;
          }
          const att = JSON.parse(aRow.data_json) as StoredAttempt;
          if (att.user_id !== null || att.status !== 'completed') {
            skippedIds.push(aid);
            continue;
          }

          att.user_id = userId;
          att.guest_token_hash = null;
          att.assigned_by_admin = adminUsername;
          att.assigned_at = now;
          const rep = recomputedReports?.[att.id];
          if (rep) {
            att.score_overall = rep.scoreOverall;
            att.score_potensi = rep.scorePotensi;
            att.score_mansoskul = rep.scoreMansoskul;
            att.score_literasi = rep.scoreLiterasi;
            att.jpm_percent = rep.jpmPercent;
            att.jpm_category = rep.jpmCategory;
            att.nine_box_pos = rep.nineBoxPos;
            att.riasec = rep.riasec;
            att.talentDna = rep.talentDna;
            att.detail = rep.detail;
          }

          if (att.integrity_status !== 'flagged' && !att.xp_credited_at && (att.answered_count || 0) > 0) {
            xpGain += Math.max(10, att.points_total || 0);
            maxStreak = Math.max(maxStreak, att.streak_best || 0);
            att.xp_credited_at = now;
          }

          this.sql.exec(
            'UPDATE attempts_do SET user_id = ?, guest_token_hash = NULL, score_overall = ?, data_json = ? WHERE id = ?',
            userId,
            att.score_overall,
            JSON.stringify(att),
            att.id
          );

          for (const it of att.items || []) {
            if (it.answered_at !== null && it.is_correct !== null) {
              const prev = progressMap[it.question_id] || {
                seen: 0,
                corr: 0,
                wrong: 0,
                lastOk: null,
                bm: 0,
                updatedAt: now,
              };
              progressMap[it.question_id] = {
                seen: prev.seen + 1,
                corr: prev.corr + (it.is_correct === 1 ? 1 : 0),
                wrong: prev.wrong + (it.is_correct === 0 ? 1 : 0),
                lastOk: it.is_correct,
                bm: prev.bm,
                updatedAt: now,
              };
              progressTouched = true;
            }
          }

          assignedIds.push(att.id);
        }

        if (assignedIds.length > 0) {
          u.xp = (u.xp || 0) + xpGain;
          u.streak_best = Math.max(u.streak_best || 0, maxStreak);
          u.updated_at = now;
          this.sql.exec(
            'UPDATE users_do SET data_json = ?, updated_at = ? WHERE id = ?',
            JSON.stringify(u),
            now,
            userId
          );
          if (progressTouched) {
            this.sql.exec(
              `INSERT INTO uqp_do (user_id, progress_json, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET progress_json = excluded.progress_json, updated_at = excluded.updated_at`,
              userId,
              JSON.stringify(progressMap),
              now
            );
          }
        }

        return Response.json({ ok: true, assignedIds, skippedIds, xpAdded: xpGain, user: u });
      }

      case 'adminDeleteSessionsForUser': {
        const userId = String(data.userId || '');
        const now = typeof data.now === 'number' ? data.now : Date.now();
        const rows = this.allRows<{ token_hash: string }>(
          'SELECT token_hash FROM sessions_do WHERE user_id = ?',
          userId
        );
        for (const r of rows) {
          this.sql.exec(
            'INSERT OR REPLACE INTO revoked_tokens_do (token_hash, revoked_at) VALUES (?, ?)',
            r.token_hash,
            now
          );
        }
        this.sql.exec('DELETE FROM sessions_do WHERE user_id = ?', userId);
        return Response.json({ ok: true, revokedCount: rows.length });
      }

      case 'adminDeleteUser': {
        const userId = String(data.userId || '');
        const now = typeof data.now === 'number' ? data.now : Date.now();
        const rows = this.allRows<{ token_hash: string }>(
          'SELECT token_hash FROM sessions_do WHERE user_id = ?',
          userId
        );
        for (const r of rows) {
          this.sql.exec(
            'INSERT OR REPLACE INTO revoked_tokens_do (token_hash, revoked_at) VALUES (?, ?)',
            r.token_hash,
            now
          );
        }
        this.sql.exec('DELETE FROM sessions_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM attempts_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM uqp_do WHERE user_id = ?', userId);
        this.sql.exec('DELETE FROM users_do WHERE id = ?', userId);
        return Response.json({ ok: true });
      }

      default:
        return Response.json({ ok: false, error: `Unknown DO action: ${action}` }, { status: 400 });
    }
  }
}

export async function storeRpc<T = any>(env: Env, action: string, data?: unknown): Promise<T> {
  const id = env.PROASN_STORE.idFromName('proasn-main-v1');
  const stub = env.PROASN_STORE.get(id);
  const res = await stub.fetch('https://proasn-store/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, data }),
  });
  return (await res.json()) as T;
}
