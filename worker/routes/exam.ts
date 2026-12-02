import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppVariables, AttemptRow, Env, QuestionRow } from '../types';
import {
  checkRateLimit,
  isHttpsRequest,
  randomId,
  serializeCookie,
  sha256Hex,
} from '../lib/security';
import { computeMyAsnReport, type ScoredAnswerRow } from '../lib/scoring';

export const examRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const FLASHCARD_PER_Q_SEC = 20; // 3 jam (10800s) / 531 soal = ~20.3s -> 20s per soal
const GRACE_MS = 2500;

const StartSchema = z.object({
  mode: z.enum(['simulasi_penuh', 'flashcard', 'subtes_drill', 'blitz_sprint', 'review_salah']),
  setId: z.enum(['set_1', 'set_2', 'set_3', 'set_4', 'set_5']).optional(),
  sectionOrSubtest: z.string().max(40).optional(),
  questionCount: z.number().int().min(5).max(621).optional(),
});

const AnswerSchema = z.object({
  itemId: z.string().min(4).max(64),
  selectedDisplayKey: z.enum(['A', 'B', 'C', 'D', 'E', 'F']),
  sliderValue: z.number().int().min(0).max(100).optional(),
  responseMs: z.number().int().min(0).max(3_600_000).optional(),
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
  const rand = new Uint32Array(copy.length);
  crypto.getRandomValues(rand);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOptionShuffle(q: QuestionRow): {
  displayOptions: Array<{ key: string; text: string; svgSpec?: unknown }>;
  optionMap: Record<string, string>;
} {
  const rawOpts = JSON.parse(q.options_json) as Array<{ key: string; text: string; svgSpec?: unknown }>;
  if (q.question_type === 'riasec_pair' || q.question_type === 'likert_dna') {
    const map: Record<string, string> = {};
    for (const o of rawOpts) map[o.key] = o.key;
    return { displayOptions: rawOpts, optionMap: map };
  }
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const shuffled = shuffleArray(rawOpts);
  const map: Record<string, string> = {};
  const displayOptions = shuffled.map((o, idx) => {
    const dispKey = letters[idx];
    map[dispKey] = o.key;
    return {
      key: dispKey,
      text: o.svgSpec ? `Gambar ${dispKey}` : o.text,
      ...(o.svgSpec ? { svgSpec: o.svgSpec } : {}),
    };
  });
  return { displayOptions, optionMap: map };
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

async function resolveOwnerCondition(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  createGuestIfMissing = false
): Promise<{ userId: string | null; guestTokenHash: string | null }> {
  const auth = c.get('auth');
  if (auth.user) return { userId: auth.user.id, guestTokenHash: null };
  if (auth.guestTokenHash) return { userId: null, guestTokenHash: auth.guestTokenHash };
  if (!createGuestIfMissing) return { userId: null, guestTokenHash: null };

  const rawGuest = `gst_${randomId(24)}`;
  const guestHash = await sha256Hex(rawGuest);
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_guest', rawGuest, {
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: true,
      secure: isHttpsRequest(c.req.raw),
      sameSite: 'Lax',
    }),
    { append: true }
  );
  return { userId: null, guestTokenHash: guestHash };
}

async function loadOwnedAttempt(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  attemptId: string,
  requireNonce = false
): Promise<AttemptRow | Response> {
  const auth = c.get('auth');
  const attempt = await c.env.DB.prepare('SELECT * FROM attempts WHERE id = ?').bind(attemptId).first<AttemptRow>();
  if (!attempt) return c.json({ ok: false, error: 'Sesi tryout tidak ditemukan' }, 404);

  const isUserOwner = Boolean(auth.user && attempt.user_id && attempt.user_id === auth.user.id);
  const isGuestOwner = Boolean(!attempt.user_id && auth.guestTokenHash && attempt.guest_token_hash === auth.guestTokenHash);
  if (!isUserOwner && !isGuestOwner) {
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

// Auto-advance expired subtests in simulasi_penuh / blitz_sprint
async function syncAttemptTimers(db: D1Database, attempt: AttemptRow): Promise<AttemptRow> {
  if (attempt.status !== 'active') return attempt;
  if (attempt.mode !== 'simulasi_penuh' && attempt.mode !== 'blitz_sprint') return attempt;

  const now = Date.now();
  const subtests = await db
    .prepare('SELECT * FROM attempt_subtests WHERE attempt_id = ? ORDER BY subtest_idx ASC')
    .bind(attempt.id)
    .all<{
      id: string;
      subtest_idx: number;
      duration_sec: number;
      status: string;
      deadline_at: number | null;
    }>();

  let currentIdx = attempt.current_subtest_idx;
  let changed = false;
  for (let i = currentIdx; i < subtests.results.length; i++) {
    const sub = subtests.results[i];
    if (sub.status === 'active' && sub.deadline_at && now > sub.deadline_at + GRACE_MS) {
      await db
        .prepare("UPDATE attempt_subtests SET status = 'expired', completed_at = ? WHERE id = ?")
        .bind(sub.deadline_at, sub.id)
        .run();
      changed = true;
      const next = subtests.results[i + 1];
      if (next) {
        const nextStart = sub.deadline_at;
        const nextDead = nextStart + next.duration_sec * 1000;
        await db
          .prepare("UPDATE attempt_subtests SET status = 'active', started_at = ?, deadline_at = ? WHERE id = ?")
          .bind(nextStart, nextDead, next.id)
          .run();
        currentIdx = next.subtest_idx;
      } else {
        currentIdx = subtests.results.length;
      }
    } else {
      break;
    }
  }

  if (changed) {
    await db
      .prepare('UPDATE attempts SET current_subtest_idx = ? WHERE id = ?')
      .bind(currentIdx, attempt.id)
      .run();
    return { ...attempt, current_subtest_idx: currentIdx };
  }
  return attempt;
}

async function finalizeAttempt(db: D1Database, attempt: AttemptRow): Promise<AttemptRow> {
  if (attempt.status === 'completed') return attempt;

  const now = Date.now();
  let jenjang = 'Ahli Pertama';
  if (attempt.user_id) {
    const u = await db.prepare('SELECT jenjang_target FROM users WHERE id = ?').bind(attempt.user_id).first<{ jenjang_target: string }>();
    if (u?.jenjang_target) jenjang = u.jenjang_target;
  }

  // For Flash Card, grade answered or expired cards seen so far (if user exits early on an open unanswered card, do not penalize!).
  // For Simulasi Penuh / Blitz / Drill, evaluate all assigned items (unanswered = 0).
  const isFlash = attempt.mode === 'flashcard';
  const query = isFlash
    ? `SELECT ai.question_id, q.section_code, q.sub_category, q.competency_tag, q.question_type,
              ai.selected_canonical_key, q.option_weights_json, ai.is_correct, ai.earned_score, ai.max_score, ai.response_ms
       FROM attempt_items ai
       JOIN questions q ON q.id = ai.question_id
       WHERE ai.attempt_id = ? AND (ai.answered_at IS NOT NULL OR (ai.served_at IS NOT NULL AND ai.expires_at < ?))`
    : `SELECT ai.question_id, q.section_code, q.sub_category, q.competency_tag, q.question_type,
              ai.selected_canonical_key, q.option_weights_json, ai.is_correct, ai.earned_score, ai.max_score, ai.response_ms
       FROM attempt_items ai
       JOIN questions q ON q.id = ai.question_id
       WHERE ai.attempt_id = ?`;

  const rowsRes = isFlash
    ? await db.prepare(query).bind(attempt.id, now).all<ScoredAnswerRow>()
    : await db.prepare(query).bind(attempt.id).all<ScoredAnswerRow>();
  const report = computeMyAsnReport(rowsRes.results, jenjang);

  const statsRow = await db
    .prepare(
      `SELECT COUNT(CASE WHEN answered_at IS NOT NULL THEN 1 END) as ans_cnt,
              COUNT(CASE WHEN is_correct = 1 THEN 1 END) as corr_cnt,
              COALESCE(SUM(earned_points), 0) as pts
       FROM attempt_items WHERE attempt_id = ?`
    )
    .bind(attempt.id)
    .first<{ ans_cnt: number; corr_cnt: number; pts: number }>();

  await db
    .prepare("UPDATE attempt_subtests SET status = CASE WHEN status = 'active' THEN 'completed' ELSE status END, completed_at = COALESCE(completed_at, ?) WHERE attempt_id = ?")
    .bind(now, attempt.id)
    .run();

  await db
    .prepare(
      `UPDATE attempts SET
         status = 'completed',
         answered_count = ?,
         correct_count = ?,
         points_total = ?,
         score_overall = ?,
         score_potensi = ?,
         score_mansoskul = ?,
         score_literasi = ?,
         jpm_percent = ?,
         jpm_category = ?,
         nine_box_pos = ?,
         riasec_json = ?,
         talent_dna_json = ?,
         detail_report_json = ?,
         finished_at = ?
       WHERE id = ?`
    )
    .bind(
      statsRow?.ans_cnt ?? 0,
      statsRow?.corr_cnt ?? 0,
      statsRow?.pts ?? 0,
      report.scoreOverall,
      report.scorePotensi,
      report.scoreMansoskul,
      report.scoreLiterasi,
      report.jpmPercent,
      report.jpmCategory,
      report.nineBoxPos,
      report.riasec ? JSON.stringify(report.riasec) : null,
      report.talentDna ? JSON.stringify(report.talentDna) : null,
      JSON.stringify(report.detail),
      now,
      attempt.id
    )
    .run();

  if (attempt.user_id && attempt.integrity_status !== 'flagged') {
    const xpGain = Math.max(10, statsRow?.pts ?? 0);
    await db
      .prepare('UPDATE users SET xp = xp + ?, streak_best = MAX(streak_best, ?), updated_at = ? WHERE id = ?')
      .bind(xpGain, attempt.streak_best, now, attempt.user_id)
      .run();
  }

  return (await db.prepare('SELECT * FROM attempts WHERE id = ?').bind(attempt.id).first<AttemptRow>())!;
}

examRoutes.get('/sets', async (c) => {
  const auth = c.get('auth');
  const sets = await c.env.DB.prepare('SELECT * FROM exam_sets ORDER BY sort_order ASC').all();
  const subtests = await c.env.DB.prepare('SELECT * FROM subtests ORDER BY sort_order ASC').all();

  let userSetStats: Record<string, { attempts: number; bestScore: number | null }> = {};
  let weakCount = 0;
  if (auth.user) {
    const st = await c.env.DB.prepare(
      `SELECT set_id, COUNT(*) as cnt, MAX(score_overall) as best
       FROM attempts WHERE user_id = ? AND mode = 'simulasi_penuh' AND status = 'completed'
       GROUP BY set_id`
    )
      .bind(auth.user.id)
      .all<{ set_id: string; cnt: number; best: number | null }>();
    for (const r of st.results) {
      userSetStats[r.set_id] = { attempts: r.cnt, bestScore: r.best };
    }
    const wc = await c.env.DB.prepare(
      'SELECT COUNT(*) as c FROM user_question_progress WHERE user_id = ? AND (times_wrong > 0 OR is_bookmarked = 1)'
    )
      .bind(auth.user.id)
      .first<{ c: number }>();
    weakCount = wc?.c ?? 0;
  }

  return c.json({
    ok: true,
    sets: sets.results,
    subtests: subtests.results,
    userSetStats,
    weakSpotCount: weakCount,
  });
});

// Direct Pembahasan (Study Mode) per Set & Subtest — strictly blocked while user has an active Simulasi Penuh on that Set!
examRoutes.get('/sets/:setId/pembahasan', async (c) => {
  const setId = c.req.param('setId');
  if (!/^set_[1-5]$/.test(setId)) {
    return c.json({ ok: false, error: 'Paket soal tidak ditemukan' }, 404);
  }

  const auth = c.get('auth');
  if (auth.user) {
    const activeExam = await c.env.DB.prepare(
      "SELECT id FROM attempts WHERE mode = 'simulasi_penuh' AND set_id = ? AND status = 'active' AND user_id = ? LIMIT 1"
    )
      .bind(setId, auth.user.id)
      .first<{ id: string }>();
    if (activeExam) {
      return c.json(
        {
          ok: false,
          error: 'Pembahasan Langsung dikunci sementara karena Anda sedang mengerjakan Simulasi Penuh paket ini.',
          code: 'ACTIVE_EXAM_BLOCK',
          activeAttemptId: activeExam.id,
        },
        403
      );
    }
  } else if (auth.guestTokenHash) {
    const activeExam = await c.env.DB.prepare(
      "SELECT id FROM attempts WHERE mode = 'simulasi_penuh' AND set_id = ? AND status = 'active' AND guest_token_hash = ? LIMIT 1"
    )
      .bind(setId, auth.guestTokenHash)
      .first<{ id: string }>();
    if (activeExam) {
      return c.json(
        {
          ok: false,
          error: 'Pembahasan Langsung dikunci sementara karena Anda sedang mengerjakan Simulasi Penuh paket ini.',
          code: 'ACTIVE_EXAM_BLOCK',
          activeAttemptId: activeExam.id,
        },
        403
      );
    }
  }

  const examSet = await c.env.DB.prepare('SELECT * FROM exam_sets WHERE id = ? LIMIT 1').bind(setId).first();
  if (!examSet) return c.json({ ok: false, error: 'Paket soal tidak ditemukan' }, 404);

  const subtests = await c.env.DB.prepare('SELECT * FROM subtests ORDER BY sort_order ASC').all<{
    id: string;
    section_code: string;
    section_title: string;
    title: string;
    description: string;
    question_count: number;
    duration_sec: number;
    is_scorable: number;
    sort_order: number;
  }>();

  const requestedSub = c.req.query('subtestId') || subtests.results[0]?.id || 'pot_tes1_matriks';
  const activeSub = subtests.results.find((s) => s.id === requestedSub) || subtests.results[0];

  const qRes = await c.env.DB.prepare(
    'SELECT * FROM questions WHERE set_id = ? AND subtest_id = ? ORDER BY order_in_subtest ASC'
  )
    .bind(setId, activeSub.id)
    .all<QuestionRow>();

  return c.json({
    ok: true,
    set: examSet,
    subtests: subtests.results,
    activeSubtest: activeSub,
    questions: qRes.results.map((q) => ({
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

examRoutes.post('/attempts/start', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env.DB, `start:${ip}`, 30, 10 * 60 * 1000);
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

  const { mode, setId, sectionOrSubtest, questionCount } = parsed.data;
  const auth = c.get('auth');
  if (mode === 'review_salah' && !auth.user) {
    return c.json({ ok: false, error: 'Mode Review Bank Salah memerlukan akun login.' }, 401);
  }

  const owner = await resolveOwnerCondition(c, true);
  const now = Date.now();
  const attemptId = `att_${randomId(10)}`;
  const sessionNonce = randomId(16);

  // Select subtests & questions per mode
  const subtestsMeta = await c.env.DB.prepare('SELECT * FROM subtests ORDER BY sort_order ASC').all<{
    id: string;
    section_code: string;
    title: string;
    question_count: number;
    duration_sec: number;
    is_scorable: number;
  }>();

  let selectedSubtests: Array<{
    subtestId: string;
    sectionCode: string;
    title: string;
    isScorable: number;
    durationSec: number;
    questions: QuestionRow[];
  }> = [];

  if (mode === 'simulasi_penuh') {
    const chosenSet = setId || 'set_1';
    const qRes = await c.env.DB.prepare('SELECT * FROM questions WHERE set_id = ? ORDER BY order_in_subtest ASC')
      .bind(chosenSet)
      .all<QuestionRow>();
    const bySub = new Map<string, QuestionRow[]>();
    for (const q of qRes.results) {
      if (!bySub.has(q.subtest_id)) bySub.set(q.subtest_id, []);
      bySub.get(q.subtest_id)!.push(q);
    }
    for (const st of subtestsMeta.results) {
      // Shuffle question order independently inside each subtest (while each subtest keeps its own server timer)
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
    const desiredCount = questionCount ?? 363;

    // Collect previously served question_ids for this user or guest across prior Flash Card sessions
    // so next Flash Card questions never repeat previous ones!
    const seenIds = new Set<string>();
    if (owner.userId) {
      const seenRes = await c.env.DB.prepare(
        `SELECT DISTINCT ai.question_id FROM attempt_items ai
         JOIN attempts a ON a.id = ai.attempt_id
         WHERE a.user_id = ? AND a.mode = 'flashcard' AND ai.served_at IS NOT NULL`
      )
        .bind(owner.userId)
        .all<{ question_id: string }>();
      for (const r of seenRes.results) seenIds.add(r.question_id);
    } else if (owner.guestTokenHash) {
      const seenRes = await c.env.DB.prepare(
        `SELECT DISTINCT ai.question_id FROM attempt_items ai
         JOIN attempts a ON a.id = ai.attempt_id
         WHERE a.guest_token_hash = ? AND a.mode = 'flashcard' AND ai.served_at IS NOT NULL`
      )
        .bind(owner.guestTokenHash)
        .all<{ question_id: string }>();
      for (const r of seenRes.results) seenIds.add(r.question_id);
    }

    let qRows: QuestionRow[];
    if (filter === 'all' || filter === 'scorable') {
      qRows = (
        await c.env.DB.prepare(
          "SELECT * FROM questions WHERE section_code IN ('potensi','mansoskul','literasi_digital') ORDER BY RANDOM()"
        ).all<QuestionRow>()
      ).results;
    } else if (['potensi', 'mansoskul', 'literasi_digital', 'tripatha', 'talent_dna'].includes(filter)) {
      qRows = (
        await c.env.DB.prepare('SELECT * FROM questions WHERE section_code = ? ORDER BY RANDOM()')
          .bind(filter)
          .all<QuestionRow>()
      ).results;
    } else {
      qRows = (
        await c.env.DB.prepare('SELECT * FROM questions WHERE subtest_id = ? ORDER BY RANDOM()')
          .bind(filter)
          .all<QuestionRow>()
      ).results;
    }

    const unseen = qRows.filter((q) => !seenIds.has(q.id));
    const seen = qRows.filter((q) => seenIds.has(q.id));
    const orderedPool = unseen.length >= desiredCount ? unseen : [...unseen, ...seen];
    const qSlice = orderedPool.slice(0, Math.min(desiredCount, orderedPool.length));

    selectedSubtests.push({
      subtestId: 'flashcard_deck',
      sectionCode: filter,
      title: 'Flash Card Kilat ProASN (20 dtk / Soal)',
      isScorable: filter === 'tripatha' || filter === 'talent_dna' ? 0 : 1,
      durationSec: qSlice.length * FLASHCARD_PER_Q_SEC,
      questions: qSlice,
    });
  } else if (mode === 'subtes_drill') {
    const target = sectionOrSubtest || 'pot_tes1_matriks';
    const stMeta = subtestsMeta.results.find((s) => s.id === target);
    const isSec = ['potensi', 'mansoskul', 'literasi_digital', 'tripatha', 'talent_dna'].includes(target);
    const desiredCount = questionCount ?? (stMeta ? stMeta.question_count : 20);
    const sql = isSec
      ? 'SELECT * FROM questions WHERE section_code = ? ORDER BY RANDOM() LIMIT ?'
      : 'SELECT * FROM questions WHERE subtest_id = ? ORDER BY RANDOM() LIMIT ?';
    const qRes = await c.env.DB.prepare(sql).bind(target, desiredCount).all<QuestionRow>();
    const isScorable =
      target === 'tripatha' || target === 'talent_dna' || (stMeta && stMeta.is_scorable === 0) ? 0 : 1;
    const durationSec = stMeta
      ? Math.max(30, Math.round((stMeta.duration_sec / Math.max(1, stMeta.question_count)) * qRes.results.length))
      : target === 'tripatha'
      ? Math.max(60, Math.round((1080 / 168) * qRes.results.length))
      : target === 'talent_dna'
      ? Math.max(60, Math.round((900 / 90) * qRes.results.length))
      : qRes.results.length * (target.startsWith('mansoskul') ? 52 : target.startsWith('litdig') ? 30 : 12);
    selectedSubtests.push({
      subtestId: target,
      sectionCode: stMeta?.section_code || target,
      title: stMeta?.title || `Latihan Fokus: ${target}`,
      isScorable,
      durationSec,
      questions: qRes.results,
    });
  } else if (mode === 'blitz_sprint') {
    // 5 micro-sprints x 5 questions = 25 rapid context switches
    const sprintConfigs: Array<{ id: string; sec: number }> = [
      { id: 'pot_tes1_matriks', sec: 90 },
      { id: 'pot_tes3_komparasi', sec: 40 },
      { id: 'pot_tes2_numerik', sec: 120 },
      { id: 'mansoskul_manajerial', sec: 240 },
      { id: 'litdig_safety', sec: 150 },
    ];
    for (const cfg of sprintConfigs) {
      const stMeta = subtestsMeta.results.find((s) => s.id === cfg.id);
      if (!stMeta) continue;
      const qRes = await c.env.DB.prepare('SELECT * FROM questions WHERE subtest_id = ? ORDER BY RANDOM() LIMIT 5')
        .bind(cfg.id)
        .all<QuestionRow>();
      selectedSubtests.push({
        subtestId: cfg.id,
        sectionCode: stMeta.section_code,
        title: `Blitz: ${stMeta.title}`,
        isScorable: 1,
        durationSec: cfg.sec,
        questions: qRes.results,
      });
    }
  } else {
    // review_salah
    const qRes = await c.env.DB.prepare(
      `SELECT q.* FROM user_question_progress uqp
       JOIN questions q ON q.id = uqp.question_id
       WHERE uqp.user_id = ? AND (uqp.times_wrong > 0 OR uqp.is_bookmarked = 1)
       ORDER BY uqp.times_wrong DESC, uqp.updated_at DESC LIMIT 40`
    )
      .bind(auth.user!.id)
      .all<QuestionRow>();
    if (qRes.results.length === 0) {
      return c.json({ ok: false, error: 'Belum ada soal salah atau bookmark untuk direview. Coba mode latihan dulu!' }, 400);
    }
    selectedSubtests.push({
      subtestId: 'review_salah',
      sectionCode: 'mixed',
      title: 'Review Soal Salah & Bookmark',
      isScorable: 1,
      durationSec: qRes.results.length * 45,
      questions: qRes.results,
    });
  }

  const totalQuestions = selectedSubtests.reduce((acc, s) => acc + s.questions.length, 0);
  if (totalQuestions === 0) {
    return c.json({ ok: false, error: 'Soal tidak tersedia untuk konfigurasi tersebut' }, 400);
  }

  await c.env.DB.prepare(
    `INSERT INTO attempts (id, user_id, guest_token_hash, mode, set_id, subtest_filter, status, session_nonce, current_subtest_idx, current_item_idx, total_questions, started_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0, 0, ?, ?)`
  )
    .bind(
      attemptId,
      owner.userId,
      owner.guestTokenHash,
      mode,
      setId || null,
      sectionOrSubtest || null,
      sessionNonce,
      totalQuestions,
      now
    )
    .run();

  // Batch insert attempt_subtests & attempt_items
  const stmts: D1PreparedStatement[] = [];
  for (let sIdx = 0; sIdx < selectedSubtests.length; sIdx++) {
    const sub = selectedSubtests[sIdx];
    const isActive = sIdx === 0;
    const deadlineAt = isActive && mode !== 'flashcard' ? now + sub.durationSec * 1000 : null;
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO attempt_subtests (id, attempt_id, subtest_idx, subtest_id, section_code, title, is_scorable, question_count, duration_sec, status, started_at, deadline_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        randomId(10),
        attemptId,
        sIdx,
        sub.subtestId,
        sub.sectionCode,
        sub.title,
        sub.isScorable,
        sub.questions.length,
        sub.durationSec,
        isActive ? 'active' : 'locked',
        isActive ? now : null,
        deadlineAt
      )
    );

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
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO attempt_items (id, attempt_id, subtest_idx, item_order, question_id, option_map_json, max_score)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(randomId(10), attemptId, sIdx, qIdx, q.id, JSON.stringify(optionMap), maxScore)
      );
    }
  }

  // Execute in D1 batches of 80 statements (D1 batch supports up to ~100 cleanly)
  for (let i = 0; i < stmts.length; i += 80) {
    await c.env.DB.batch(stmts.slice(i, i + 80));
  }

  return c.json({
    ok: true,
    attemptId,
    sessionNonce,
    mode,
    totalQuestions,
    isGuest: !owner.userId,
  });
});

examRoutes.get('/attempts/:id/state', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const attempt = await syncAttemptTimers(c.env.DB, attemptOrRes);
  if (attempt.status === 'abandoned') {
    return c.json(
      {
        ok: false,
        error: 'Sesi lama ini telah diarsipkan karena struktur soal diperbarui ke 16 subtes resmi ProASN 2026. Silakan mulai sesi baru.',
        code: 'ATTEMPT_ABANDONED',
      },
      409
    );
  }
  if (attempt.status === 'completed') {
    return c.json({ ok: true, status: 'completed', attemptId: attempt.id });
  }

  const now = Date.now();
  const subtestsRes = await c.env.DB.prepare(
    'SELECT subtest_idx, subtest_id, section_code, title, is_scorable, question_count, duration_sec, status, started_at, deadline_at FROM attempt_subtests WHERE attempt_id = ? ORDER BY subtest_idx ASC'
  )
    .bind(attempt.id)
    .all<{
      subtest_idx: number;
      subtest_id: string;
      section_code: string;
      title: string;
      is_scorable: number;
      question_count: number;
      duration_sec: number;
      status: string;
      started_at: number | null;
      deadline_at: number | null;
    }>();

  const activeSub = subtestsRes.results.find((s) => s.subtest_idx === attempt.current_subtest_idx);
  if (!activeSub) {
    const done = await finalizeAttempt(c.env.DB, attempt);
    return c.json({ ok: true, status: 'completed', attemptId: done.id });
  }

  if (attempt.mode === 'flashcard') {
    // Serve ONLY ONE current card at a time; stamp served_at & expires_at if not stamped
    const item = await c.env.DB.prepare(
      `SELECT ai.*, q.stem, q.svg_spec_json, q.options_json, q.question_type, q.sub_category, q.section_code, q.competency_tag
       FROM attempt_items ai
       JOIN questions q ON q.id = ai.question_id
       WHERE ai.attempt_id = ? AND ai.item_order = ? LIMIT 1`
    )
      .bind(attempt.id, attempt.current_item_idx)
      .first<any>();

    if (!item) {
      const done = await finalizeAttempt(c.env.DB, attempt);
      return c.json({ ok: true, status: 'completed', attemptId: done.id });
    }

    let servedAt = item.served_at as number | null;
    let expiresAt = item.expires_at as number | null;
    if (!servedAt) {
      servedAt = now;
      expiresAt = now + FLASHCARD_PER_Q_SEC * 1000;
      await c.env.DB.prepare('UPDATE attempt_items SET served_at = ?, expires_at = ? WHERE id = ?')
        .bind(servedAt, expiresAt, item.id)
        .run();
    }

    const qRow = {
      options_json: item.options_json,
      question_type: item.question_type,
    } as QuestionRow;
    const displayOptions = reconstructDisplayOptions(qRow, item.option_map_json);

    let isBookmarked = false;
    if (attempt.user_id) {
      const bm = await c.env.DB.prepare('SELECT is_bookmarked FROM user_question_progress WHERE user_id = ? AND question_id = ?')
        .bind(attempt.user_id, item.question_id)
        .first<{ is_bookmarked: number }>();
      isBookmarked = bm?.is_bookmarked === 1;
    }

    return c.json({
      ok: true,
      status: 'active',
      mode: attempt.mode,
      serverNow: now,
      answeredCount: attempt.answered_count,
      correctCount: attempt.correct_count,
      streakCurrent: attempt.streak_current,
      streakBest: attempt.streak_best,
      pointsTotal: attempt.points_total,
      totalQuestions: attempt.total_questions,
      violationCount: attempt.violation_count,
      integrityStatus: attempt.integrity_status,
      activeSubtest: activeSub,
      subtests: subtestsRes.results,
      currentCard: {
        itemId: item.id,
        questionId: item.question_id,
        itemOrder: item.item_order,
        sectionCode: item.section_code,
        subCategory: item.sub_category,
        questionType: item.question_type,
        stem: item.stem,
        svgSpec: item.svg_spec_json ? JSON.parse(item.svg_spec_json) : null,
        options: displayOptions,
        selectedDisplayKey: item.selected_display_key,
        earnedScore: item.earned_score ?? null,
        answered: Boolean(item.answered_at),
        servedAt,
        expiresAt,
        isBookmarked,
      },
    });
  }

  // Simulasi Penuh / Drill / Blitz / Review: return ONLY current active subtest's questions (no keys!)
  const itemsRes = await c.env.DB.prepare(
    `SELECT ai.id as item_id, ai.item_order, ai.question_id, ai.option_map_json, ai.selected_display_key, ai.answered_at,
            q.stem, q.svg_spec_json, q.options_json, q.question_type, q.sub_category, q.section_code
     FROM attempt_items ai
     JOIN questions q ON q.id = ai.question_id
     WHERE ai.attempt_id = ? AND ai.subtest_idx = ?
     ORDER BY ai.item_order ASC`
  )
    .bind(attempt.id, attempt.current_subtest_idx)
    .all<any>();

  const questions = itemsRes.results.map((r) => {
    const dispOpts = reconstructDisplayOptions(
      { options_json: r.options_json, question_type: r.question_type } as QuestionRow,
      r.option_map_json
    );
    return {
      itemId: r.item_id,
      questionId: r.question_id,
      itemOrder: r.item_order,
      sectionCode: r.section_code,
      subCategory: r.sub_category,
      questionType: r.question_type,
      stem: r.stem,
      svgSpec: r.svg_spec_json ? JSON.parse(r.svg_spec_json) : null,
      options: dispOpts,
      selectedDisplayKey: r.selected_display_key,
      earnedScore: r.earned_score ?? null,
      answered: Boolean(r.answered_at),
    };
  });

  return c.json({
    ok: true,
    status: 'active',
    mode: attempt.mode,
    setId: attempt.set_id,
    serverNow: now,
    answeredCount: attempt.answered_count,
    streakCurrent: attempt.streak_current,
    pointsTotal: attempt.points_total,
    totalQuestions: attempt.total_questions,
    violationCount: attempt.violation_count,
    integrityStatus: attempt.integrity_status,
    activeSubtest: activeSub,
    subtests: subtestsRes.results,
    questions,
  });
});

examRoutes.post('/attempts/:id/answer', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const attempt = await syncAttemptTimers(c.env.DB, attemptOrRes);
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

  const item = await c.env.DB.prepare(
    `SELECT ai.*, q.stem, q.svg_spec_json, q.options_json, q.correct_option, q.option_weights_json, q.explanation, q.question_type, q.section_code
     FROM attempt_items ai
     JOIN questions q ON q.id = ai.question_id
     WHERE ai.id = ? AND ai.attempt_id = ? LIMIT 1`
  )
    .bind(itemId, attempt.id)
    .first<any>();

  if (!item) return c.json({ ok: false, error: 'Butir soal tidak ditemukan' }, 404);
  if (item.subtest_idx !== attempt.current_subtest_idx) {
    return c.json({ ok: false, error: 'Subtes soal ini sudah terkunci atau belum aktif', code: 'SUBTEST_LOCKED' }, 409);
  }

  // Enforce server-side timer
  if (attempt.mode === 'flashcard') {
    if (item.answered_at) {
      return c.json({ ok: false, error: 'Soal Flash Card sudah dijawab', code: 'ALREADY_ANSWERED' }, 409);
    }
    if (item.expires_at && now > item.expires_at + GRACE_MS) {
      return c.json({ ok: false, error: 'Waktu 20 detik soal ini telah habis', code: 'QUESTION_EXPIRED' }, 409);
    }
  } else {
    const sub = await c.env.DB.prepare(
      'SELECT deadline_at, status FROM attempt_subtests WHERE attempt_id = ? AND subtest_idx = ?'
    )
      .bind(attempt.id, attempt.current_subtest_idx)
      .first<{ deadline_at: number | null; status: string }>();
    if (!sub || sub.status !== 'active' || (sub.deadline_at && now > sub.deadline_at + GRACE_MS)) {
      return c.json({ ok: false, error: 'Waktu subtes telah habis', code: 'SUBTEST_EXPIRED' }, 409);
    }
  }

  const optionMap = JSON.parse(item.option_map_json) as Record<string, string>;
  const canonicalKey = optionMap[selectedDisplayKey];
  if (!canonicalKey) {
    return c.json({ ok: false, error: 'Opsi tidak tersedia pada soal ini' }, 400);
  }

  // Compute server-side score & points
  let isCorrect: number | null = null;
  let earnedScore = 0;
  let earnedPoints = 0;
  let correctDisplayKey: string | null = null;

  for (const [dk, ck] of Object.entries(optionMap)) {
    if (ck === item.correct_option) correctDisplayKey = dk;
  }

  if (item.question_type === 'sjt' && item.option_weights_json) {
    const weights = JSON.parse(item.option_weights_json) as Record<string, number>;
    earnedScore = weights[canonicalKey] ?? 0;
    const maxW = Math.max(...Object.values(weights));
    isCorrect = earnedScore >= maxW ? 1 : 0;
    earnedPoints = maxW > 0 ? Math.round((earnedScore / maxW) * 100) : 0;
  } else if (item.question_type === 'likert_dna') {
    const weights = item.option_weights_json ? (JSON.parse(item.option_weights_json) as Record<string, number>) : {};
    isCorrect = null;
    earnedScore = sliderValue !== undefined ? sliderValue : (weights[canonicalKey] ?? 50);
    earnedPoints = 15;
  } else if (item.question_type === 'riasec_pair') {
    isCorrect = null;
    earnedScore = 0;
    earnedPoints = 15;
  } else {
    isCorrect = canonicalKey === item.correct_option ? 1 : 0;
    earnedScore = isCorrect;
    if (isCorrect === 1) {
      const elapsed = item.served_at ? Math.max(0, now - item.served_at) : responseMs ?? 10000;
      const speedBonus = attempt.mode === 'flashcard' ? Math.max(0, Math.round((20000 - Math.min(elapsed, 20000)) / 400)) : 20;
      earnedPoints = 100 + speedBonus;
    }
  }

  const wasAnswered = Boolean(item.answered_at);
  await c.env.DB.prepare(
    `UPDATE attempt_items SET
       selected_display_key = ?,
       selected_canonical_key = ?,
       is_correct = ?,
       earned_score = ?,
       earned_points = ?,
       response_ms = ?,
       answered_at = ?
     WHERE id = ?`
  )
    .bind(selectedDisplayKey, canonicalKey, isCorrect, earnedScore, earnedPoints, responseMs ?? null, now, item.id)
    .run();

  // Recompute aggregate counters on attempt
  const nextStreak = isCorrect === 1 ? attempt.streak_current + 1 : isCorrect === 0 ? 0 : attempt.streak_current;
  const nextBest = Math.max(attempt.streak_best, nextStreak);
  if (!wasAnswered) {
    await c.env.DB.prepare(
      `UPDATE attempts SET
         answered_count = answered_count + 1,
         correct_count = correct_count + ?,
         streak_current = ?,
         streak_best = ?,
         points_total = points_total + ?
       WHERE id = ?`
    )
      .bind(isCorrect === 1 ? 1 : 0, nextStreak, nextBest, earnedPoints, attempt.id)
      .run();
  }

  // Update user_question_progress for logged-in users on scorable items
  if (attempt.user_id && isCorrect !== null) {
    await c.env.DB.prepare(
      `INSERT INTO user_question_progress (user_id, question_id, times_seen, times_correct, times_wrong, last_is_correct, is_bookmarked, updated_at)
       VALUES (?, ?, 1, ?, ?, ?, 0, ?)
       ON CONFLICT(user_id, question_id) DO UPDATE SET
         times_seen = times_seen + 1,
         times_correct = times_correct + excluded.times_correct,
         times_wrong = times_wrong + excluded.times_wrong,
         last_is_correct = excluded.last_is_correct,
         updated_at = excluded.updated_at`
    )
      .bind(attempt.user_id, item.question_id, isCorrect === 1 ? 1 : 0, isCorrect === 0 ? 1 : 0, isCorrect, now)
      .run();
  }

  // In Simulasi Penuh, NEVER leak correct key or explanation before final finish!
  if (attempt.mode === 'simulasi_penuh') {
    return c.json({ ok: true, saved: true, itemId: item.id, selectedDisplayKey });
  }

  const rawOpts = JSON.parse(item.options_json) as Array<{ key: string; text: string; svgSpec?: unknown }>;
  const byCanon = new Map(rawOpts.map((o) => [o.key, o]));
  const selectedText = byCanon.get(canonicalKey)?.text ?? selectedDisplayKey;
  const correctText = item.correct_option ? (byCanon.get(item.correct_option)?.text ?? correctDisplayKey) : null;

  let displayOptionWeights: Record<string, number | string> | null = null;
  if (item.option_weights_json) {
    const rawW = JSON.parse(item.option_weights_json) as Record<string, number | string>;
    displayOptionWeights = {};
    for (const [dk, ck] of Object.entries(optionMap)) {
      if (rawW[ck] !== undefined) displayOptionWeights[dk] = rawW[ck];
    }
  }

  // In Flash Card / Drill / Blitz / Review: answer is now locked, so reveal Quizizz/Kahoot feedback
  return c.json({
    ok: true,
    saved: true,
    itemId: item.id,
    stem: item.stem,
    svgSpec: item.svg_spec_json ? JSON.parse(item.svg_spec_json) : null,
    selectedDisplayKey,
    selectedText,
    isCorrect: isCorrect === 1,
    isProfileItem: isCorrect === null,
    correctDisplayKey,
    correctText,
    earnedScore,
    maxScore: item.max_score,
    displayOptionWeights,
    earnedPoints,
    streakCurrent: nextStreak,
    explanation: item.explanation,
  });
});

examRoutes.post('/attempts/:id/next-card', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const attempt = attemptOrRes;
  if (attempt.mode !== 'flashcard' || attempt.status !== 'active') {
    return c.json({ ok: false, error: 'Aksi tidak tersedia untuk mode ini' }, 400);
  }

  const cur = await c.env.DB.prepare(
    'SELECT answered_at, expires_at FROM attempt_items WHERE attempt_id = ? AND item_order = ?'
  )
    .bind(attempt.id, attempt.current_item_idx)
    .first<{ answered_at: number | null; expires_at: number | null }>();

  const now = Date.now();
  if (cur && !cur.answered_at && cur.expires_at && now < cur.expires_at) {
    // Allow advancing only if answered or expired (or mark current skipped if user clicks Skip)
    await c.env.DB.prepare('UPDATE attempt_items SET answered_at = NULL WHERE attempt_id = ? AND item_order = ?')
      .bind(attempt.id, attempt.current_item_idx)
      .run();
  }

  const nextIdx = attempt.current_item_idx + 1;
  if (nextIdx >= attempt.total_questions) {
    await finalizeAttempt(c.env.DB, attempt);
    return c.json({ ok: true, completed: true });
  }

  await c.env.DB.prepare('UPDATE attempts SET current_item_idx = ? WHERE id = ?').bind(nextIdx, attempt.id).run();
  return c.json({ ok: true, completed: false, currentItemIdx: nextIdx });
});

examRoutes.post('/attempts/:id/next-subtest', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const attempt = await syncAttemptTimers(c.env.DB, attemptOrRes);
  if (attempt.status !== 'active') return c.json({ ok: true, completed: true });

  const now = Date.now();
  await c.env.DB.prepare("UPDATE attempt_subtests SET status = 'completed', completed_at = ? WHERE attempt_id = ? AND subtest_idx = ?")
    .bind(now, attempt.id, attempt.current_subtest_idx)
    .run();

  const nextIdx = attempt.current_subtest_idx + 1;
  const nextSub = await c.env.DB.prepare(
    'SELECT * FROM attempt_subtests WHERE attempt_id = ? AND subtest_idx = ?'
  )
    .bind(attempt.id, nextIdx)
    .first<{ id: string; duration_sec: number }>();

  if (!nextSub) {
    await finalizeAttempt(c.env.DB, attempt);
    return c.json({ ok: true, completed: true });
  }

  await c.env.DB.prepare("UPDATE attempt_subtests SET status = 'active', started_at = ?, deadline_at = ? WHERE id = ?")
    .bind(now, now + nextSub.duration_sec * 1000, nextSub.id)
    .run();
  await c.env.DB.prepare('UPDATE attempts SET current_subtest_idx = ? WHERE id = ?').bind(nextIdx, attempt.id).run();

  return c.json({ ok: true, completed: false, currentSubtestIdx: nextIdx });
});

examRoutes.post('/attempts/:id/bookmark', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), false);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Login diperlukan untuk menyimpan bookmark' }, 401);

  const parsed = BookmarkSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, error: 'ID soal tidak valid' }, 400);

  const now = Date.now();
  const existing = await c.env.DB.prepare(
    'SELECT is_bookmarked FROM user_question_progress WHERE user_id = ? AND question_id = ?'
  )
    .bind(auth.user.id, parsed.data.questionId)
    .first<{ is_bookmarked: number }>();

  const nextVal = existing?.is_bookmarked === 1 ? 0 : 1;
  await c.env.DB.prepare(
    `INSERT INTO user_question_progress (user_id, question_id, is_bookmarked, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, question_id) DO UPDATE SET is_bookmarked = excluded.is_bookmarked, updated_at = excluded.updated_at`
  )
    .bind(auth.user.id, parsed.data.questionId, nextVal, now)
    .run();

  return c.json({ ok: true, isBookmarked: nextVal === 1 });
});

examRoutes.post('/attempts/:id/integrity-event', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  const attempt = attemptOrRes;
  if (attempt.status !== 'active') return c.json({ ok: true, integrityStatus: attempt.integrity_status });

  const parsed = IntegritySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, error: 'Event integritas tidak valid' }, 400);

  const { eventType, detail } = parsed.data;
  const now = Date.now();
  await c.env.DB.prepare('INSERT INTO integrity_events (id, attempt_id, event_type, detail, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(randomId(10), attempt.id, eventType, detail || null, now)
    .run();

  const nextCount = attempt.violation_count + 1;
  let nextStatus = attempt.integrity_status;
  if (attempt.mode === 'simulasi_penuh') {
    if (nextCount >= 3) nextStatus = 'flagged';
    else if (nextCount >= 1 && nextStatus === 'clean') nextStatus = 'warning';
  } else if (nextCount >= 5) {
    nextStatus = 'warning';
  }

  await c.env.DB.prepare('UPDATE attempts SET violation_count = ?, integrity_status = ? WHERE id = ?')
    .bind(nextCount, nextStatus, attempt.id)
    .run();

  return c.json({ ok: true, violationCount: nextCount, integrityStatus: nextStatus });
});

examRoutes.post('/attempts/:id/finish', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), true);
  if (attemptOrRes instanceof Response) return attemptOrRes;

  const finalized = await finalizeAttempt(c.env.DB, attemptOrRes);
  return c.json({ ok: true, attemptId: finalized.id, status: finalized.status });
});

examRoutes.get('/attempts/:id/result', async (c) => {
  const attemptOrRes = await loadOwnedAttempt(c, c.req.param('id'), false);
  if (attemptOrRes instanceof Response) return attemptOrRes;
  let attempt = attemptOrRes;

  if (attempt.status !== 'completed') {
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
    attempt = await finalizeAttempt(c.env.DB, attempt);
  }

  const includeReview = c.req.query('review') === '1';
  let reviewItems: any[] = [];
  if (includeReview) {
    const revSql =
      attempt.mode === 'flashcard'
        ? `SELECT ai.item_order, ai.selected_display_key, ai.selected_canonical_key, ai.is_correct, ai.earned_score, ai.max_score, ai.option_map_json,
                  q.id as question_id, q.section_code, q.sub_category, q.question_type, q.stem, q.svg_spec_json, q.options_json, q.correct_option, q.explanation
           FROM attempt_items ai JOIN questions q ON q.id = ai.question_id
           WHERE ai.attempt_id = ? AND (ai.answered_at IS NOT NULL OR (ai.served_at IS NOT NULL AND ai.expires_at < ?))
           ORDER BY ai.item_order ASC`
        : `SELECT ai.item_order, ai.subtest_idx, ai.selected_display_key, ai.selected_canonical_key, ai.is_correct, ai.earned_score, ai.max_score, ai.option_map_json,
                  q.id as question_id, q.section_code, q.sub_category, q.question_type, q.stem, q.svg_spec_json, q.options_json, q.correct_option, q.explanation
           FROM attempt_items ai JOIN questions q ON q.id = ai.question_id
           WHERE ai.attempt_id = ?
           ORDER BY ai.subtest_idx ASC, ai.item_order ASC LIMIT 621`;

    const rRes =
      attempt.mode === 'flashcard'
        ? await c.env.DB.prepare(revSql).bind(attempt.id, attempt.finished_at ?? Date.now()).all<any>()
        : await c.env.DB.prepare(revSql).bind(attempt.id).all<any>();
    reviewItems = rRes.results.map((r) => {
      const map = JSON.parse(r.option_map_json) as Record<string, string>;
      let correctDisplayKey: string | null = null;
      for (const [dk, ck] of Object.entries(map)) {
        if (ck === r.correct_option) correctDisplayKey = dk;
      }
      const dispOpts = reconstructDisplayOptions(
        { options_json: r.options_json, question_type: r.question_type } as QuestionRow,
        r.option_map_json
      );
      return {
        questionId: r.question_id,
        itemOrder: r.item_order,
        sectionCode: r.section_code,
        subCategory: r.sub_category,
        questionType: r.question_type,
        stem: r.stem,
        svgSpec: r.svg_spec_json ? JSON.parse(r.svg_spec_json) : null,
        options: dispOpts,
        selectedDisplayKey: r.selected_display_key,
        correctDisplayKey,
        isCorrect: r.is_correct === 1,
        earnedScore: r.earned_score,
        maxScore: r.max_score,
        explanation: r.explanation,
      };
    });
  }

  return c.json({
    ok: true,
    isGuest: !attempt.user_id,
    attempt: {
      id: attempt.id,
      mode: attempt.mode,
      setId: attempt.set_id,
      totalQuestions: attempt.total_questions,
      answeredCount: attempt.answered_count,
      correctCount: attempt.correct_count,
      streakBest: attempt.streak_best,
      pointsTotal: attempt.points_total,
      scoreOverall: attempt.score_overall,
      scorePotensi: attempt.score_potensi,
      scoreMansoskul: attempt.score_mansoskul,
      scoreLiterasi: attempt.score_literasi,
      jpmPercent: attempt.jpm_percent,
      jpmCategory: attempt.jpm_category,
      nineBoxPos: attempt.nine_box_pos,
      riasec: attempt.riasec_json ? JSON.parse(attempt.riasec_json) : null,
      talentDna: attempt.talent_dna_json ? JSON.parse(attempt.talent_dna_json) : null,
      detail: attempt.detail_report_json ? JSON.parse(attempt.detail_report_json) : null,
      violationCount: attempt.violation_count,
      integrityStatus: attempt.integrity_status,
      startedAt: attempt.started_at,
      finishedAt: attempt.finished_at,
    },
    reviewItems,
  });
});
