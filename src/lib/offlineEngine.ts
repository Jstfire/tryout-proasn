import {
  generateRandomGuestName,
  resolveGuestDisplayName,
  sanitizeGuestName,
} from '../../worker/lib/guest';
import { computeMyAsnReport, type ScoredAnswerRow } from '../../worker/lib/scoring';
import {
  BLITZ_SPRINT_SUBTESTS,
  computeFlashcardSpeedBonus,
  computeQuestionsProportionalDurationSec,
  getFlashcardCardDurationSec,
} from '../../worker/lib/mode_timing';
import {
  FLASHCARD_IDLE_MS,
  FLASHCARD_MAX_MS,
  applyAbandonmentToAttempt,
  applyFinalizationToAttempt,
  computeEffectiveAttemptExpiry,
  computeInitialAttemptExpiry,
  computeLastActivityAt,
  getExpiryAction,
  isAttemptExpired,
  type AttemptFinishReason,
} from '../../worker/lib/attempt_lifecycle';
import {
  getApiSnapshot,
  getOfflineAttempt,
  getOfflineBank,
  getOfflineProgress,
  listOfflineAttempts,
  saveOfflineAttempt,
  saveOfflineProgress,
  type OfflineAttempt,
  type OfflineAttemptItem,
  type OfflineBankData,
  type OfflineQuestion,
  type OfflineSubtest,
} from './offlineStore';

const GRACE_MS = 2500;

interface ApiErr extends Error {
  status?: number;
  code?: string;
}

function makeErr(status: number, message: string, code?: string): ApiErr {
  const err = new Error(message) as ApiErr;
  err.status = status;
  if (code) err.code = code;
  return err;
}

function randomHex(bytes = 12): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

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

function buildSequentialOfflineFlashcardSubtests(
  bank: ReturnType<typeof indexBank>,
  filter: string,
  seenIds: Set<string>,
  desiredCount: number
): Array<{
  subtestId: string;
  sectionCode: string;
  title: string;
  isScorable: number;
  durationSec: number;
  questions: OfflineQuestion[];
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
    questions: OfflineQuestion[];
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

function syncOfflineFlashcardSubtestState(attempt: OfflineAttempt, now: number): boolean {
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

function buildOptionShuffle(q: OfflineQuestion): { optionMap: Record<string, string> } {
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
  q: OfflineQuestion,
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

function buildItemFeedback(q: OfflineQuestion, it: OfflineAttemptItem, streakCurrent: number) {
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

function serializeOfflineIntegrityEvents(events: OfflineAttempt['integrity_events'] | undefined) {
  return (events || []).slice(-50).map((ev) => ({
    id: ev.id,
    eventType: ev.event_type,
    detail: ev.detail ?? null,
    createdAt: ev.created_at,
  }));
}

function indexBank(bank: OfflineBankData) {
  const byId = new Map<string, OfflineQuestion>();
  const bySet = new Map<string, OfflineQuestion[]>();
  const bySubtest = new Map<string, OfflineQuestion[]>();
  const bySection = new Map<string, OfflineQuestion[]>();
  const scorablePool: OfflineQuestion[] = [];

  for (const q of bank.questions) {
    byId.set(q.id, q);

    let sList = bySet.get(q.set_id);
    if (!sList) {
      sList = [];
      bySet.set(q.set_id, sList);
    }
    sList.push(q);

    let stList = bySubtest.get(q.subtest_id);
    if (!stList) {
      stList = [];
      bySubtest.set(q.subtest_id, stList);
    }
    stList.push(q);

    let secList = bySection.get(q.section_code);
    if (!secList) {
      secList = [];
      bySection.set(q.section_code, secList);
    }
    secList.push(q);

    if (q.section_code === 'potensi' || q.section_code === 'mansoskul' || q.section_code === 'literasi_digital') {
      scorablePool.push(q);
    }
  }

  return { ...bank, byId, bySet, bySubtest, bySection, scorablePool };
}

type IndexedOfflineBank = ReturnType<typeof indexBank>;

async function requireOfflineBank(): Promise<IndexedOfflineBank> {
  const bank = await getOfflineBank();
  if (!bank || !bank.questions || bank.questions.length === 0) {
    throw makeErr(
      503,
      'Bank soal offline belum tersimpan di perangkat. Hubungkan internet sebentar lalu unduh paket offline.',
      'OFFLINE_BANK_MISSING'
    );
  }
  return indexBank(bank);
}

async function getCachedAuthUser(): Promise<{ id: string; name: string; username: string; jenjangTarget?: string } | null> {
  const snap = await getApiSnapshot<{ user?: { id: string; name: string; username: string; jenjangTarget?: string } | null }>('auth_me');
  return snap?.user ?? null;
}

async function finalizeOfflineAttempt(
  bank: IndexedOfflineBank,
  attempt: OfflineAttempt,
  options?: { finishedAt?: number; finishReason?: AttemptFinishReason }
): Promise<OfflineAttempt> {
  if (attempt.status === 'completed') return attempt;
  const now = Date.now();
  const cachedUser = await getCachedAuthUser();
  const jenjang = cachedUser?.jenjangTarget || 'Ahli Pertama';

  applyFinalizationToAttempt(attempt as any, bank.byId, jenjang, {
    now,
    finishedAt: options?.finishedAt ?? now,
    finishReason: options?.finishReason ?? 'manual',
  });

  await saveOfflineAttempt(attempt);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('proasn:offline-attempt-completed', { detail: { attemptId: attempt.id } }));
  }
  return attempt;
}

async function sweepOfflineAttempts(bank: IndexedOfflineBank): Promise<OfflineAttempt[]> {
  const attempts = await listOfflineAttempts();
  const now = Date.now();
  for (const att of attempts) {
    if (att.status !== 'active' || !isAttemptExpired(att as any, now)) continue;
    const finishedAt = Math.min(now, computeEffectiveAttemptExpiry(att as any));
    if (getExpiryAction(att as any) === 'finalize') {
      await finalizeOfflineAttempt(bank, att, { finishedAt, finishReason: 'auto_expired' });
    } else {
      applyAbandonmentToAttempt(att as any, finishedAt, 'auto_abandoned');
      await saveOfflineAttempt(att);
    }
  }
  return attempts;
}

function toActiveSummary(att: OfflineAttempt) {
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
    lastActivityAt: computeLastActivityAt(att as any),
    expiresAt: computeEffectiveAttemptExpiry(att as any),
  };
}

async function syncOfflineTimers(bank: IndexedOfflineBank, attempt: OfflineAttempt): Promise<OfflineAttempt> {
  if (attempt.status !== 'active') return attempt;

  const now = Date.now();
  if (isAttemptExpired(attempt as any, now)) {
    const finishedAt = Math.min(now, computeEffectiveAttemptExpiry(attempt as any));
    if (getExpiryAction(attempt as any) === 'finalize') {
      return finalizeOfflineAttempt(bank, attempt, {
        finishedAt,
        finishReason: 'auto_expired',
      });
    }
    applyAbandonmentToAttempt(attempt as any, finishedAt, 'auto_abandoned');
    await saveOfflineAttempt(attempt);
    return attempt;
  }

  if (
    attempt.mode !== 'simulasi_penuh' &&
    attempt.mode !== 'blitz_sprint' &&
    attempt.mode !== 'subtes_drill' &&
    attempt.mode !== 'review_salah'
  ) {
    return attempt;
  }

  const curSub = attempt.subtests[attempt.current_subtest_idx];
  if (!curSub) {
    return finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
  }

  if (curSub.status === 'active' && curSub.deadline_at && now > curSub.deadline_at + GRACE_MS) {
    curSub.status = 'expired';
    curSub.completed_at = curSub.deadline_at;

    const nextIdx = attempt.current_subtest_idx + 1;
    const nextSub = attempt.subtests[nextIdx];
    if (!nextSub) {
      attempt.current_subtest_idx = attempt.subtests.length;
      return finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
    }

    attempt.current_subtest_idx = nextIdx;
    if (attempt.mode === 'simulasi_penuh') {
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
    await saveOfflineAttempt(attempt);
  }

  return attempt;
}

async function loadOfflineAttempt(
  attemptId: string,
  options: RequestInit & { attemptNonce?: string },
  requireNonce: boolean
): Promise<OfflineAttempt> {
  const attempt = await getOfflineAttempt(attemptId);
  if (!attempt) {
    throw makeErr(404, 'Sesi tryout offline tidak ditemukan.', 'NOT_FOUND');
  }
  if (requireNonce) {
    const hdrNonce =
      options.attemptNonce ||
      new Headers(options.headers || {}).get('x-attempt-nonce') ||
      '';
    if (!hdrNonce || hdrNonce !== attempt.session_nonce) {
      throw makeErr(409, 'Session nonce offline tidak valid', 'INVALID_NONCE');
    }
  }
  return attempt;
}

function parseJsonBody<T = any>(options?: RequestInit): T {
  if (!options?.body || typeof options.body !== 'string') return {} as T;
  try {
    return JSON.parse(options.body) as T;
  } catch {
    return {} as T;
  }
}

export async function handleOfflineApi<T = any>(
  rawPath: string,
  options: RequestInit & { attemptNonce?: string } = {}
): Promise<T> {
  const u = new URL(rawPath, 'https://tryout.buseldata.com');
  let pathname = u.pathname;
  if (pathname.startsWith('/AsesmenProASN/api/')) {
    pathname = pathname.replace(/^\/AsesmenProASN/, '');
  }
  const method = (options.method || 'GET').toUpperCase();

  // 1. Health
  if (method === 'GET' && pathname === '/api/health') {
    const bank = await getOfflineBank();
    return {
      ok: true,
      service: 'tryout-proasn-offline',
      questionsLoaded: bank?.questions.length ?? 0,
      offline: true,
      timestamp: Date.now(),
    } as T;
  }

  // 2. Auth endpoints offline handling
  if (pathname === '/api/auth/me' && method === 'GET') {
    const snap = await getApiSnapshot<{ user: any; googleOAuthConfigured?: boolean }>('auth_me');
    return {
      ok: true,
      user: snap?.user ?? null,
      googleOAuthConfigured: Boolean(snap?.googleOAuthConfigured),
      offlineCached: Boolean(snap),
    } as T;
  }

  if (pathname.startsWith('/api/auth/') || pathname.startsWith('/api/avatars/')) {
    throw makeErr(
      503,
      'Fitur akun dan sinkronisasi cloud memerlukan koneksi internet. Anda tetap dapat mengerjakan latihan penuh di Mode Offline.'
    );
  }

  // 3. Sets catalog
  if (method === 'GET' && pathname === '/api/sets') {
    const bank = await requireOfflineBank();
    const [attempts, progress] = await Promise.all([sweepOfflineAttempts(bank), getOfflineProgress()]);
    const userSetStats: Record<string, { attempts: number; bestScore: number | null }> = {};
    for (const a of attempts) {
      if (a.mode !== 'simulasi_penuh' || a.status !== 'completed' || !a.set_id) continue;
      const cur = userSetStats[a.set_id] || { attempts: 0, bestScore: null };
      cur.attempts += 1;
      if (a.score_overall !== null) {
        cur.bestScore = cur.bestScore === null ? a.score_overall : Math.max(cur.bestScore, a.score_overall);
      }
      userSetStats[a.set_id] = cur;
    }
    const weakSet = new Set<string>();
    for (const [qid, entry] of Object.entries(progress)) {
      if (entry.wrong > 0 || entry.bm === 1) weakSet.add(qid);
    }
    for (const a of attempts) {
      if (a.status === 'completed') {
        for (const it of a.items || []) {
          if (it.answered_at !== null && it.is_correct === 0) weakSet.add(it.question_id);
        }
      }
    }
    const weakSpotCount = weakSet.size;
    const activeAttempts = attempts
      .filter((a) => a.status === 'active')
      .sort((a, b) => (b.started_at || 0) - (a.started_at || 0))
      .map(toActiveSummary);
    return {
      ok: true,
      sets: bank.sets,
      subtests: bank.subtests,
      userSetStats,
      weakSpotCount,
      activeAttempts,
      offline: true,
    } as T;
  }

  // 4. Pembahasan Study Mode
  const pembMatch = pathname.match(/^\/api\/sets\/([^/]+)\/pembahasan$/);
  if (method === 'GET' && pembMatch) {
    const setId = pembMatch[1];
    if (!/^set_[1-5]$/.test(setId)) {
      throw makeErr(404, 'Paket soal tidak ditemukan');
    }
    const bank = await requireOfflineBank();
    const attempts = await sweepOfflineAttempts(bank);
    const activeSim = attempts.find(
      (a) => a.mode === 'simulasi_penuh' && a.set_id === setId && a.status === 'active'
    );
    if (activeSim) {
      throw makeErr(
        403,
        'Pembahasan Langsung dikunci sementara karena Anda sedang mengerjakan Simulasi Penuh offline paket ini.',
        'ACTIVE_EXAM_BLOCK'
      );
    }
    const examSet = bank.sets.find((s) => s.id === setId);
    if (!examSet) throw makeErr(404, 'Paket soal tidak ditemukan');
    const requestedSub = u.searchParams.get('subtestId') || bank.subtests[0]?.id || 'pot_tes1_matriks';
    const activeSub = bank.subtests.find((s) => s.id === requestedSub) || bank.subtests[0];
    const qList = (bank.bySet.get(setId) || []).filter((q) => q.subtest_id === activeSub.id);
    return {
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
      offline: true,
    } as T;
  }

  // 5. Start offline attempt
  if (method === 'POST' && pathname === '/api/attempts/start') {
    const body = parseJsonBody<{
      mode?: string;
      setId?: string;
      sectionOrSubtest?: string;
      questionCount?: number;
      guestName?: string;
    }>(options);
    const mode = body.mode || 'simulasi_penuh';
    if (!['simulasi_penuh', 'flashcard', 'subtes_drill', 'blitz_sprint', 'review_salah'].includes(mode)) {
      throw makeErr(400, 'Mode latihan tidak valid');
    }

    const bank = await requireOfflineBank();
    const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
    const cachedUser = await getCachedAuthUser();
    const now = Date.now();
    const attemptId = `off_att_${randomHex(8)}`;
    const sessionNonce = randomHex(12);

    const selectedSubtests: Array<{
      subtestId: string;
      sectionCode: string;
      title: string;
      isScorable: number;
      durationSec: number;
      questions: OfflineQuestion[];
    }> = [];

    if (mode === 'simulasi_penuh') {
      const chosenSet = body.setId && /^set_[1-5]$/.test(body.setId) ? body.setId : 'set_1';
      const setQuestions = bank.bySet.get(chosenSet) || [];
      const bySub = new Map<string, OfflineQuestion[]>();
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
      const filter = body.sectionOrSubtest || 'all';
      const defaultCount = filter === 'all' ? 621 : filter === 'scorable' ? 363 : 621;
      const desiredCount = Math.min(621, Math.max(5, body.questionCount ?? defaultCount));
      const allAttempts = await listOfflineAttempts();
      const seenIds = new Set<string>();
      for (const att of allAttempts) {
        if (att.mode !== 'flashcard') continue;
        for (const it of att.items) {
          if (it.served_at !== null) seenIds.add(it.question_id);
        }
      }
      selectedSubtests.push(...buildSequentialOfflineFlashcardSubtests(bank, filter, seenIds, desiredCount));
    } else if (mode === 'subtes_drill') {
      const target = body.sectionOrSubtest || 'pot_tes1_matriks';
      const stMeta = bank.subtests.find((s) => s.id === target);
      const isSec = ['potensi', 'mansoskul', 'literasi_digital', 'tripatha', 'talent_dna'].includes(target);
      const desiredCount = body.questionCount ?? (stMeta ? stMeta.question_count : 20);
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
      const [progress, pastAttempts] = await Promise.all([getOfflineProgress(), listOfflineAttempts()]);
      const weakMap = new Map<string, { wrong: number; bm: number; updatedAt: number }>();
      for (const [qid, v] of Object.entries(progress)) {
        if (v.wrong > 0 || v.bm === 1) weakMap.set(qid, { wrong: v.wrong, bm: v.bm, updatedAt: v.updatedAt });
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
      const weakEntries = Array.from(weakMap.entries())
        .sort((a, b) => b[1].wrong - a[1].wrong || b[1].updatedAt - a[1].updatedAt)
        .slice(0, 40);
      const weakQuestions: OfflineQuestion[] = [];
      for (const [qid] of weakEntries) {
        const q = bank.byId.get(qid);
        if (q) weakQuestions.push(q);
      }
      if (weakQuestions.length === 0) {
        throw makeErr(
          400,
          'Belum ada soal salah atau bookmark tersimpan di Mode Offline. Kerjakan latihan dulu untuk mengisi review!'
        );
      }
      selectedSubtests.push({
        subtestId: 'review_salah',
        sectionCode: 'mixed',
        title: 'Review Soal Salah & Bookmark (Offline)',
        isScorable: 1,
        durationSec: computeQuestionsProportionalDurationSec(weakQuestions, subtestById, 15),
        questions: weakQuestions,
      });
    }

    const totalQuestions = selectedSubtests.reduce((acc, s) => acc + s.questions.length, 0);
    if (totalQuestions === 0) {
      throw makeErr(400, 'Soal tidak tersedia untuk konfigurasi tersebut');
    }

    const subtests: OfflineSubtest[] = [];
    const items: OfflineAttemptItem[] = [];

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
          id: `off_it_${randomHex(6)}`,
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

    const resolvedGuestName = cachedUser
      ? null
      : sanitizeGuestName(body.guestName) || generateRandomGuestName();
    const totalDurationSec = subtests.reduce((acc, s) => acc + (s.duration_sec || 0), 0);
    const initialExpiry = computeInitialAttemptExpiry(mode, now, totalDurationSec);
    const stored: OfflineAttempt = {
      id: attemptId,
      user_id: cachedUser?.id ?? null,
      guest_name: resolvedGuestName,
      mode,
      set_id: body.setId || null,
      subtest_filter: body.sectionOrSubtest || null,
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

    await saveOfflineAttempt(stored);
    return {
      ok: true,
      attemptId,
      sessionNonce,
      mode,
      totalQuestions,
      expiresAt: initialExpiry,
      isGuest: !cachedUser,
      isOffline: true,
      ...(cachedUser ? {} : { guestName: resolvedGuestName ?? undefined }),
    } as T;
  }

  if (method === 'GET' && pathname === '/api/attempts/active') {
    const bank = await requireOfflineBank();
    const attempts = await sweepOfflineAttempts(bank);
    return {
      ok: true,
      activeAttempts: attempts
        .filter((a) => a.status === 'active')
        .sort((a, b) => (b.started_at || 0) - (a.started_at || 0))
        .map(toActiveSummary),
      offline: true,
    } as T;
  }

  // 6. Attempt action endpoints
  const attMatch = pathname.match(/^\/api\/attempts\/([^/]+)\/([a-z-]+)$/);
  if (attMatch) {
    const [, attemptId, action] = attMatch;
    const bank = await requireOfflineBank();

    if (method === 'POST' && action === 'resume') {
      let attempt = await loadOfflineAttempt(attemptId, options, false);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status === 'abandoned') {
        throw makeErr(409, 'Sesi latihan kosong ini melewati batas waktu dan telah diarsipkan otomatis.', 'ATTEMPT_ABANDONED');
      }
      if (attempt.status === 'completed') {
        return {
          ok: true,
          status: 'completed',
          attemptId: attempt.id,
          finishReason: attempt.finish_reason ?? null,
        } as T;
      }
      return {
        ok: true,
        status: 'active',
        attemptId: attempt.id,
        sessionNonce: attempt.session_nonce,
        mode: attempt.mode,
        setId: attempt.set_id ?? null,
        startedAt: attempt.started_at,
        expiresAt: computeEffectiveAttemptExpiry(attempt as any),
        isOffline: true,
      } as T;
    }

    if (method === 'GET' && action === 'state') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status === 'abandoned') {
        throw makeErr(409, 'Sesi latihan kosong ini melewati batas waktu dan telah diarsipkan otomatis.', 'ATTEMPT_ABANDONED');
      }
      if (attempt.status === 'completed') {
        return { ok: true, status: 'completed', attemptId: attempt.id, finishReason: attempt.finish_reason ?? null } as T;
      }

      const now = Date.now();
      const activeSub = attempt.subtests[attempt.current_subtest_idx];
      if (!activeSub) {
        const done = await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
        return { ok: true, status: 'completed', attemptId: done.id, finishReason: done.finish_reason ?? null } as T;
      }
      const progressMap = await getOfflineProgress();

      if (attempt.mode === 'flashcard') {
        let changed = false;
        while (attempt.current_item_idx < attempt.items.length) {
          const cand = attempt.items[attempt.current_item_idx];
          if (!cand.answered_at && cand.expires_at && now > cand.expires_at + GRACE_MS) {
            attempt.current_item_idx += 1;
            attempt.streak_current = 0;
            changed = true;
          } else {
            break;
          }
        }
        const item = attempt.items[attempt.current_item_idx];
        if (!item) {
          const done = await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
          return { ok: true, status: 'completed', attemptId: done.id } as T;
        }
        const q = bank.byId.get(item.question_id);
        if (!q) {
          const done = await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
          return { ok: true, status: 'completed', attemptId: done.id } as T;
        }
        const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
        const defaultCardSec = getFlashcardCardDurationSec(subtestById.get(q.subtest_id));
        if (!item.served_at) {
          item.served_at = now;
          item.expires_at = now + defaultCardSec * 1000;
          attempt.last_activity_at = now;
          attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
          changed = true;
        }
        if (syncOfflineFlashcardSubtestState(attempt, now)) {
          changed = true;
        }
        if (changed) await saveOfflineAttempt(attempt);

        const cardDurationSec =
          item.served_at && item.expires_at
            ? Math.max(1, Math.round((item.expires_at - item.served_at) / 1000))
            : defaultCardSec;
        const flashActiveSub = attempt.subtests[attempt.current_subtest_idx] ?? activeSub;
        return {
          ok: true,
          status: 'active',
          mode: attempt.mode,
          viewPhase: 'ujian',
          serverNow: now,
          startedAt: attempt.started_at,
          attemptExpiresAt: computeEffectiveAttemptExpiry(attempt as any),
          answeredCount: attempt.answered_count,
          correctCount: attempt.correct_count,
          streakCurrent: attempt.streak_current,
          streakBest: attempt.streak_best,
          pointsTotal: attempt.points_total,
          totalQuestions: attempt.total_questions,
          currentItemIdx: attempt.current_item_idx,
          violationCount: attempt.violation_count,
          integrityStatus: attempt.integrity_status,
          integrityEvents: serializeOfflineIntegrityEvents(attempt.integrity_events),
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
            options: reconstructDisplayOptions(q, item.option_map_json),
            selectedDisplayKey: item.selected_display_key,
            earnedScore: item.earned_score ?? null,
            answered: Boolean(item.answered_at),
            servedAt: item.served_at,
            expiresAt: item.expires_at,
            cardDurationSec,
            isBookmarked: progressMap[item.question_id]?.bm === 1,
            feedback: buildItemFeedback(q, item, attempt.streak_current),
          },
          isOffline: true,
        } as T;
      }

      const currentItems = attempt.items.filter((i) => i.subtest_idx === attempt.current_subtest_idx);
      const questions =
        attempt.mode === 'simulasi_penuh' && attempt.view_phase !== 'ujian'
          ? []
          : currentItems
              .map((it) => {
                const q = bank.byId.get(it.question_id);
                if (!q) return null;
                return {
                  itemId: it.id,
                  questionId: it.question_id,
                  itemOrder: it.item_order,
                  sectionCode: q.section_code,
                  subCategory: q.sub_category,
                  questionType: q.question_type,
                  stem: q.stem,
                  svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
                  options: reconstructDisplayOptions(q, it.option_map_json),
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

      return {
        ok: true,
        status: 'active',
        mode: attempt.mode,
        setId: attempt.set_id,
        viewPhase: attempt.view_phase,
        serverNow: now,
        startedAt: attempt.started_at,
        attemptExpiresAt: computeEffectiveAttemptExpiry(attempt as any),
        answeredCount: attempt.answered_count,
        streakCurrent: attempt.streak_current,
        streakBest: attempt.streak_best,
        pointsTotal: attempt.points_total,
        totalQuestions: attempt.total_questions,
        violationCount: attempt.violation_count,
        integrityStatus: attempt.integrity_status,
        integrityEvents: serializeOfflineIntegrityEvents(attempt.integrity_events),
        activeSubtest: activeSub,
        subtests: attempt.subtests,
        questions,
        isOffline: true,
      } as T;
    }

    if (method === 'POST' && action === 'open-instruksi') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status !== 'active') return { ok: true, completed: true } as T;
      if (attempt.mode !== 'simulasi_penuh') throw makeErr(400, 'Hanya tersedia pada Simulasi Penuh');

      const body = parseJsonBody<{ subtestIdx?: number }>(options);
      if (typeof body.subtestIdx === 'number' && body.subtestIdx !== attempt.current_subtest_idx) {
        throw makeErr(
          403,
          'Subtes harus dikerjakan secara berurutan (dilarang melompati subtes pada standar BKN).',
          'SUBTEST_LOCKED'
        );
      }
      const curSub = attempt.subtests[attempt.current_subtest_idx];
      if (!curSub) {
        await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
        return { ok: true, completed: true } as T;
      }
      attempt.view_phase = curSub.status === 'active' ? 'ujian' : 'instruksi';
      attempt.last_activity_at = Date.now();
      await saveOfflineAttempt(attempt);
      return { ok: true, viewPhase: attempt.view_phase, currentSubtestIdx: attempt.current_subtest_idx } as T;
    }

    if (method === 'POST' && action === 'start-subtest') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status !== 'active') return { ok: true, completed: true } as T;
      if (attempt.mode !== 'simulasi_penuh') throw makeErr(400, 'Hanya tersedia pada Simulasi Penuh');

      const curSub = attempt.subtests[attempt.current_subtest_idx];
      if (!curSub) {
        await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
        return { ok: true, completed: true } as T;
      }
      const now = Date.now();
      if (curSub.status === 'pending_intro') {
        curSub.status = 'active';
        curSub.started_at = now;
        curSub.deadline_at = now + curSub.duration_sec * 1000;
      }
      attempt.view_phase = 'ujian';
      attempt.last_activity_at = now;
      await saveOfflineAttempt(attempt);
      return {
        ok: true,
        viewPhase: 'ujian',
        currentSubtestIdx: attempt.current_subtest_idx,
        deadlineAt: curSub.deadline_at,
      } as T;
    }

    if (method === 'POST' && action === 'answer') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status !== 'active') throw makeErr(409, 'Sesi sudah berakhir', 'ATTEMPT_CLOSED');

      const body = parseJsonBody<{
        itemId?: string;
        selectedDisplayKey?: string;
        sliderValue?: number;
        responseMs?: number;
      }>(options);
      const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
      const selectedDisplayKey =
        typeof body.selectedDisplayKey === 'string' ? body.selectedDisplayKey.trim().toUpperCase() : '';
      const cleanSliderValue =
        typeof body.sliderValue === 'number' && Number.isFinite(body.sliderValue)
          ? Math.min(100, Math.max(0, Math.round(body.sliderValue)))
          : undefined;
      const cleanResponseMs =
        typeof body.responseMs === 'number' && Number.isFinite(body.responseMs)
          ? Math.min(3_600_000, Math.max(0, Math.round(body.responseMs)))
          : undefined;
      if (!itemId || !['A', 'B', 'C', 'D', 'E', 'F'].includes(selectedDisplayKey)) {
        throw makeErr(400, 'Pilihan jawaban tidak valid');
      }

      const now = Date.now();
      const item = attempt.items.find((i) => i.id === itemId);
      if (!item) throw makeErr(404, 'Butir soal tidak ditemukan');
      if (item.subtest_idx !== attempt.current_subtest_idx) {
        throw makeErr(409, 'Subtes soal ini sudah terkunci atau belum aktif', 'SUBTEST_LOCKED');
      }
      const q = bank.byId.get(item.question_id);
      if (!q) throw makeErr(404, 'Data soal tidak ditemukan');

      const subtestById = new Map(bank.subtests.map((s) => [s.id, s]));
      const cardDurationSec =
        item.served_at && item.expires_at
          ? Math.max(1, Math.round((item.expires_at - item.served_at) / 1000))
          : getFlashcardCardDurationSec(subtestById.get(q.subtest_id));

      if (attempt.mode === 'flashcard') {
        if (item.answered_at) throw makeErr(409, 'Soal Flash Card sudah dijawab', 'ALREADY_ANSWERED');
        if (item.expires_at && now > item.expires_at + GRACE_MS) {
          throw makeErr(409, `Waktu ${cardDurationSec} detik soal ini telah habis`, 'QUESTION_EXPIRED');
        }
      } else {
        const sub = attempt.subtests[attempt.current_subtest_idx];
        if (!sub || sub.status !== 'active' || (sub.deadline_at && now > sub.deadline_at + GRACE_MS)) {
          throw makeErr(409, 'Waktu subtes telah habis', 'SUBTEST_EXPIRED');
        }
        if (
          attempt.mode !== 'simulasi_penuh' &&
          item.answered_at &&
          q.question_type !== 'likert_dna' &&
          q.question_type !== 'riasec_pair'
        ) {
          throw makeErr(409, 'Jawaban sudah dikunci karena pembahasan telah ditampilkan.', 'ALREADY_ANSWERED');
        }
      }

      const optionMap = JSON.parse(item.option_map_json) as Record<string, string>;
      const canonicalKey = optionMap[selectedDisplayKey];
      if (!canonicalKey) throw makeErr(400, 'Opsi tidak tersedia pada soal ini');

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
        earnedScore = cleanSliderValue !== undefined ? cleanSliderValue : (weights[canonicalKey] ?? 50);
        earnedPoints = 15;
      } else if (q.question_type === 'riasec_pair') {
        isCorrect = null;
        earnedScore = 0;
        earnedPoints = 15;
      } else {
        isCorrect = canonicalKey === q.correct_option ? 1 : 0;
        earnedScore = isCorrect;
        if (isCorrect === 1) {
          const elapsed = item.served_at
            ? Math.max(0, now - item.served_at)
            : cleanResponseMs ?? Math.round((cardDurationSec * 1000) / 2);
          const speedBonus =
            attempt.mode === 'flashcard' ? computeFlashcardSpeedBonus(elapsed, cardDurationSec) : 20;
          earnedPoints = 100 + speedBonus;
        }
      }

      const wasAnswered = Boolean(item.answered_at);
      item.selected_display_key = selectedDisplayKey;
      item.selected_canonical_key = canonicalKey;
      item.is_correct = isCorrect;
      item.earned_score = earnedScore;
      item.earned_points = earnedPoints;
      item.response_ms = cleanResponseMs ?? null;
      item.answered_at = now;

      if (!wasAnswered) {
        attempt.answered_count += 1;
        attempt.correct_count += isCorrect === 1 ? 1 : 0;
        attempt.points_total += earnedPoints;
        const nextStreak = isCorrect === 1 ? attempt.streak_current + 1 : isCorrect === 0 ? 0 : attempt.streak_current;
        attempt.streak_current = nextStreak;
        attempt.streak_best = Math.max(attempt.streak_best, nextStreak);
      } else if (attempt.mode === 'simulasi_penuh') {
        attempt.correct_count = attempt.items.filter((i) => i.is_correct === 1).length;
        attempt.points_total = attempt.items.reduce((acc, i) => acc + (i.earned_points || 0), 0);
      }

      attempt.last_activity_at = now;
      if (attempt.mode === 'flashcard') {
        attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
      }

      await saveOfflineAttempt(attempt);

      if (isCorrect !== null && !wasAnswered) {
        const prog = await getOfflineProgress();
        const prev = prog[q.id] || { seen: 0, corr: 0, wrong: 0, lastOk: null, bm: 0, updatedAt: now };
        prog[q.id] = {
          seen: prev.seen + 1,
          corr: prev.corr + (isCorrect === 1 ? 1 : 0),
          wrong: prev.wrong + (isCorrect === 0 ? 1 : 0),
          lastOk: isCorrect,
          bm: prev.bm,
          updatedAt: now,
        };
        await saveOfflineProgress(prog);
      }

      if (attempt.mode === 'simulasi_penuh') {
        return { ok: true, saved: true, itemId: item.id, selectedDisplayKey } as T;
      }

      const feedback = buildItemFeedback(q, item, attempt.streak_current)!;
      return {
        ok: true,
        saved: true,
        itemId: item.id,
        stem: q.stem,
        svgSpec: q.svg_spec_json ? JSON.parse(q.svg_spec_json) : null,
        ...feedback,
      } as T;
    }

    if (method === 'POST' && action === 'next-card') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.mode !== 'flashcard' || attempt.status !== 'active') {
        if (attempt.status === 'completed') return { ok: true, completed: true } as T;
        throw makeErr(400, 'Aksi tidak tersedia untuk mode ini');
      }
      const now = Date.now();
      const nextIdx = attempt.current_item_idx + 1;
      if (nextIdx >= attempt.items.length) {
        await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
        return { ok: true, completed: true } as T;
      }
      attempt.current_item_idx = nextIdx;
      attempt.last_activity_at = now;
      attempt.expires_at = Math.min(attempt.started_at + FLASHCARD_MAX_MS, now + FLASHCARD_IDLE_MS);
      syncOfflineFlashcardSubtestState(attempt, now);
      await saveOfflineAttempt(attempt);
      return { ok: true, completed: false, currentItemIdx: nextIdx } as T;
    }

    if (method === 'POST' && action === 'next-subtest') {
      let attempt = await loadOfflineAttempt(attemptId, options, true);
      attempt = await syncOfflineTimers(bank, attempt);
      if (attempt.status !== 'active') return { ok: true, completed: true } as T;

      const now = Date.now();
      const curSub = attempt.subtests[attempt.current_subtest_idx];
      if (curSub) {
        if (attempt.mode === 'simulasi_penuh') {
          const subItems = attempt.items.filter((i) => i.subtest_idx === attempt.current_subtest_idx);
          const unanswered = subItems.filter((i) => i.answered_at === null).length;
          const timerExpired = Boolean(curSub.deadline_at && now > curSub.deadline_at);
          if (unanswered > 0 && !timerExpired) {
            throw makeErr(
              400,
              `Masih ada ${unanswered} soal belum dijawab pada subtes ini. Jawab semua soal atau tunggu waktu berakhir sesuai aturan resmi CAT BKN.`,
              'SUBTEST_INCOMPLETE'
            );
          }
        }
        curSub.status = 'completed';
        curSub.completed_at = now;
      }

      const nextIdx = attempt.current_subtest_idx + 1;
      const nextSub = attempt.subtests[nextIdx];
      if (!nextSub) {
        await finalizeOfflineAttempt(bank, attempt, { finishReason: 'subtest_complete' });
        return { ok: true, completed: true } as T;
      }

      attempt.current_subtest_idx = nextIdx;
      attempt.last_activity_at = now;
      if (attempt.mode === 'simulasi_penuh') {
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
      await saveOfflineAttempt(attempt);
      return { ok: true, completed: false, viewPhase: attempt.view_phase, currentSubtestIdx: nextIdx } as T;
    }

    if (method === 'POST' && action === 'bookmark') {
      await loadOfflineAttempt(attemptId, options, false);
      const body = parseJsonBody<{ questionId?: string }>(options);
      if (!body.questionId) throw makeErr(400, 'ID soal tidak valid');
      const now = Date.now();
      const prog = await getOfflineProgress();
      const prev = prog[body.questionId] || { seen: 0, corr: 0, wrong: 0, lastOk: null, bm: 0, updatedAt: now };
      const nextBm = prev.bm === 1 ? 0 : 1;
      prog[body.questionId] = { ...prev, bm: nextBm, updatedAt: now };
      await saveOfflineProgress(prog);
      return { ok: true, isBookmarked: nextBm === 1 } as T;
    }

    if (method === 'POST' && action === 'integrity-event') {
      const attempt = await loadOfflineAttempt(attemptId, options, true);
      if (attempt.status !== 'active') return { ok: true, integrityStatus: attempt.integrity_status } as T;
      const body = parseJsonBody<{ eventType?: string; detail?: string }>(options);
      const eventType = body.eventType || 'tab_switch';
      if (eventType === 'tab_switch' || eventType === 'window_blur') {
        const curItem = attempt.mode === 'flashcard' ? attempt.items[attempt.current_item_idx] : null;
        const flashAnswered = attempt.mode === 'flashcard' && Boolean(curItem && curItem.answered_at !== null);
        const simulasiBreak = attempt.mode === 'simulasi_penuh' && attempt.view_phase !== 'ujian';
        if (flashAnswered || simulasiBreak) {
          return {
            ok: true,
            ignored: true,
            violationCount: attempt.violation_count,
            integrityStatus: attempt.integrity_status,
            integrityEvents: serializeOfflineIntegrityEvents(attempt.integrity_events),
          } as T;
        }
      }
      const now = Date.now();
      attempt.integrity_events.push({
        id: randomHex(4),
        event_type: body.eventType || 'tab_switch',
        detail: body.detail || null,
        created_at: now,
      });
      attempt.violation_count += 1;
      if (attempt.mode === 'simulasi_penuh') {
        if (attempt.violation_count >= 3) attempt.integrity_status = 'flagged';
        else if (attempt.violation_count >= 1 && attempt.integrity_status === 'clean') attempt.integrity_status = 'warning';
      } else if (attempt.violation_count >= 5) {
        attempt.integrity_status = 'warning';
      }
      await saveOfflineAttempt(attempt);
      return {
        ok: true,
        violationCount: attempt.violation_count,
        integrityStatus: attempt.integrity_status,
        integrityEvents: serializeOfflineIntegrityEvents(attempt.integrity_events),
      } as T;
    }

    if (method === 'POST' && action === 'finish') {
      const attempt = await loadOfflineAttempt(attemptId, options, true);
      const finalized = await finalizeOfflineAttempt(bank, attempt, { finishReason: 'manual' });
      return { ok: true, attemptId: finalized.id, status: finalized.status, finishReason: finalized.finish_reason ?? null } as T;
    }

    if (method === 'GET' && action === 'result') {
      let attempt = await loadOfflineAttempt(attemptId, options, false);
      if (attempt.status === 'active') {
        const now = Date.now();
        if (isAttemptExpired(attempt as any, now)) {
          const finishedAt = Math.min(now, computeEffectiveAttemptExpiry(attempt as any));
          if (getExpiryAction(attempt as any) === 'finalize') {
            attempt = await finalizeOfflineAttempt(bank, attempt, {
              finishedAt,
              finishReason: 'auto_expired',
            });
          } else {
            applyAbandonmentToAttempt(attempt as any, finishedAt, 'auto_abandoned');
            await saveOfflineAttempt(attempt);
          }
        }
      }
      if (attempt.status === 'active') {
        if (attempt.mode === 'simulasi_penuh') {
          throw makeErr(
            409,
            'Pembahasan Simulasi Penuh hanya tersedia setelah seluruh soal selesai dikerjakan.',
            'ATTEMPT_NOT_FINISHED'
          );
        }
        attempt = await finalizeOfflineAttempt(bank, attempt, { finishReason: 'manual' });
      }

      const isArchived = attempt.status === 'abandoned';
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

      if (isArchived) {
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
        const snapAuth = await getApiSnapshot<{ user?: { jenjangTarget?: string } }>('auth_me');
        const archivedReport = computeMyAsnReport(scoredRows, snapAuth?.user?.jenjangTarget || 'Ahli Pertama');
        viewScoreOverall = archivedReport.scoreOverall;
        viewScorePotensi = archivedReport.scorePotensi;
        viewScoreMansoskul = archivedReport.scoreMansoskul;
        viewScoreLiterasi = archivedReport.scoreLiterasi;
        viewJpmPercent = archivedReport.jpmPercent;
        viewJpmCategory = archivedReport.jpmCategory;
        viewNineBoxPos = archivedReport.nineBoxPos;
        viewRiasec = archivedReport.riasec;
        viewTalentDna = archivedReport.talentDna;
        viewDetail = archivedReport.detail;
      }

      const includeReview = u.searchParams.get('review') === '1';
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

      const guestName = attempt.user_id ? null : resolveGuestDisplayName(attempt.guest_name, attempt.id);
      return {
        ok: true,
        isGuest: !attempt.user_id,
        isArchived,
        guestName,
        isOffline: true,
        syncedAt: attempt.synced_at ?? null,
        attempt: {
          id: attempt.id,
          status: attempt.status,
          guestName,
          mode: attempt.mode,
          setId: attempt.set_id,
          totalQuestions: attempt.total_questions,
          answeredCount: attempt.answered_count,
          correctCount: attempt.correct_count,
          streakBest: attempt.streak_best,
          pointsTotal: attempt.points_total,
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
          integrityEvents: serializeOfflineIntegrityEvents(attempt.integrity_events),
          finishReason: attempt.finish_reason ?? null,
          expiresAt: attempt.expires_at ?? computeEffectiveAttemptExpiry(attempt as any),
          startedAt: attempt.started_at,
          finishedAt: attempt.finished_at,
        },
        reviewItems,
      } as T;
    }
  }

  // 7. Profile /me offline support (local offline attempts first, snapshot fallback)
  if (method === 'GET' && pathname === '/api/profile/me') {
    const tab = u.searchParams.get('tab') || 'akumulasi';
    const attemptIdParam = u.searchParams.get('attemptId') || undefined;
    const snapAuth = await getApiSnapshot<{ user?: any }>('auth_me');
    const snapProf = await getApiSnapshot<any>(`profile_me:${tab}`);
    const bank = await getOfflineBank();
    const indexed = bank ? indexBank(bank) : null;
    const rawOfflineList = indexed ? await sweepOfflineAttempts(indexed) : await listOfflineAttempts();
    const offlineAtts = rawOfflineList.filter((a) => a.status === 'completed');

    if (offlineAtts.length === 0 && snapProf) {
      return { ...snapProf, offlineCached: true } as T;
    }
    if (!snapAuth?.user) {
      throw makeErr(401, 'Silakan login saat online untuk membuka halaman Profil MyASN.');
    }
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
    if (bank) {
      for (const s of bank.subtests) subtestTitles[s.id] = s.title;
    }

    const TAB_TO_MODE: Record<string, string> = {
      simulasi: 'simulasi_penuh',
      flashcard: 'flashcard',
      blitz: 'blitz_sprint',
      drill: 'subtes_drill',
      review: 'review_salah',
    };

    const calcMode = (list: OfflineAttempt[]) => {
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
    };

    const allCompleted = offlineAtts.sort((a, b) => (b.finished_at || 0) - (a.finished_at || 0));
    const simList = allCompleted.filter((a) => a.mode === 'simulasi_penuh');
    const fcList = allCompleted.filter((a) => a.mode === 'flashcard');
    const bzList = allCompleted.filter((a) => a.mode === 'blitz_sprint');
    const drList = allCompleted.filter((a) => a.mode === 'subtes_drill');
    const rvList = allCompleted.filter((a) => a.mode === 'review_salah');

    const simStats = calcMode(simList);
    const fcStats = calcMode(fcList);
    const bzStats = calcMode(bzList);
    const drStats = calcMode(drList);
    const rvStats = calcMode(rvList);

    const activeMode = tab === 'akumulasi' ? null : TAB_TO_MODE[tab] || null;
    const modeAtts = (activeMode ? allCompleted.filter((a) => a.mode === activeMode) : allCompleted).slice(0, 30);

    const toSlim = (a: OfflineAttempt) => ({
      id: a.id,
      status: a.status,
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
          ? serializeOfflineIntegrityEvents(a.integrity_events)
          : [],
      started_at: a.started_at,
      finished_at: a.finished_at,
      finish_reason: a.finish_reason ?? null,
    });
    const archivedForTab = rawOfflineList.filter(
      (a) => a.status === 'abandoned' && (!activeMode || a.mode === activeMode)
    );
    const offlineRecentCombined = [...modeAtts, ...archivedForTab]
      .sort((a, b) => (b.finished_at || b.started_at || 0) - (a.finished_at || a.started_at || 0))
      .slice(0, 25);

    let report: any = null;
    let selectedMeta: OfflineAttempt | null = null;
    if (tab === 'simulasi') {
      const targetId = attemptIdParam || simList[0]?.id;
      selectedMeta = targetId ? simList.find((a) => a.id === targetId) || null : null;
    } else if (tab !== 'akumulasi' && attemptIdParam) {
      selectedMeta = modeAtts.find((a) => a.id === attemptIdParam) || null;
    }

    if (selectedMeta) {
      report = {
        scoreOverall: selectedMeta.score_overall,
        scorePotensi: selectedMeta.score_potensi,
        scoreMansoskul: selectedMeta.score_mansoskul,
        scoreLiterasi: selectedMeta.score_literasi,
        jpmPercent: selectedMeta.jpm_percent,
        jpmCategory: selectedMeta.jpm_category,
        nineBoxPos: selectedMeta.nine_box_pos,
        riasec: selectedMeta.riasec,
        talentDna: selectedMeta.talentDna,
        detail: selectedMeta.detail,
      };
    } else if (tab !== 'simulasi' && indexed) {
      const rows: ScoredAnswerRow[] = [];
      for (const att of modeAtts) {
        if (att.integrity_status === 'flagged') continue;
        for (const it of att.items) {
          if (att.mode === 'flashcard' && it.answered_at === null && it.served_at === null) continue;
          const q = indexed.byId.get(it.question_id);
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
      if (rows.length > 0) {
        report = computeMyAsnReport(rows, snapAuth.user.jenjangTarget || 'Ahli Pertama');
      }
    }

    const offlineProgress = await getOfflineProgress();
    const offlineWeakSet = new Set<string>();
    for (const [qid, entry] of Object.entries(offlineProgress)) {
      if (entry.wrong > 0 || entry.bm === 1) offlineWeakSet.add(qid);
    }
    for (const a of allCompleted) {
      for (const it of a.items || []) {
        if (it.answered_at !== null && it.is_correct === 0) offlineWeakSet.add(it.question_id);
      }
    }

    return {
      ok: true,
      tab,
      user: snapAuth.user,
      rankTier: 'Mode Offline',
      summary: {
        totalSessions: allCompleted.length,
        totalAnswered: allCompleted.reduce((acc, a) => acc + (a.answered_count || 0), 0),
        totalCorrect: allCompleted.reduce((acc, a) => acc + (a.correct_count || 0), 0),
        totalPoints: allCompleted.reduce((acc, a) => acc + (a.points_total || 0), 0),
        simulasiCount: simList.length,
        flashcard: {
          sessions: fcStats.sessions,
          totalCards: fcStats.totalAnswered,
          totalCorrect: fcStats.totalCorrect,
          totalPoints: fcStats.totalPoints,
          bestStreak: fcStats.bestStreak,
        },
        byMode: {
          simulasi_penuh: simStats,
          flashcard: fcStats,
          blitz_sprint: bzStats,
          subtes_drill: drStats,
          review_salah: rvStats,
        },
      },
      simulasiAttempts: simList.slice(0, 30).map(toSlim),
      modeAttempts: modeAtts.map(toSlim),
      recentAttempts: offlineRecentCombined.map(toSlim),
      subtestTitles,
      selectedAttemptId: selectedMeta?.id ?? null,
      weakSpotCount: offlineWeakSet.size,
      activeAttempts: rawOfflineList
        .filter((a) => a.status === 'active')
        .sort((a, b) => (b.started_at || 0) - (a.started_at || 0))
        .map(toActiveSummary),
      report,
      offlineLocal: true,
    } as T;
  }

  // 8. Leaderboard offline snapshot fallback
  if (method === 'GET' && pathname === '/api/leaderboard') {
    const tab = u.searchParams.get('tab') || 'akumulasi';
    const participant = u.searchParams.get('participant') || 'user';
    const setId = u.searchParams.get('setId') || 'all';
    const view = u.searchParams.get('view') || 'best';
    const subtest = u.searchParams.get('subtest') || 'all';
    const exactSnap = await getApiSnapshot<any>(`leaderboard:${tab}:${participant}:${setId}:${view}:${subtest}`);
    if (exactSnap) return { ...exactSnap, offlineCached: true } as T;
    const baseSnap = await getApiSnapshot<any>(`leaderboard:${tab}:${participant}:all:best:all`);
    if (baseSnap) return { ...baseSnap, offlineCached: true } as T;
    return { ok: true, tab, participant, entries: [], offlineCached: true } as T;
  }

  throw makeErr(503, 'Koneksi internet tidak tersedia untuk permintaan ini.', 'OFFLINE_UNAVAILABLE');
}
