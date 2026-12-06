import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch, formatDurationClock, formatMinutesLabel, getStoredNonce, saveAttemptNonce } from '../lib/api';
import { getFlashcardUrgencyThresholds } from '../../worker/lib/mode_timing';
import { updateLocalGuestAttempt } from '../lib/guestPersistence';
import { soundEngine } from '../lib/sound';
import { useExamIntegrity } from '../lib/anticheat';
import type { ActiveQuestion, IntegrityEventItem, QuestionFeedback } from '../lib/types';
import { IntegrityFlagNotice } from '../components/IntegrityNotice';
import { FiguralSvg } from '../components/FiguralSvg';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { AudioControlPopover } from '../components/AudioControlPopover';
import {
  AnimatedNumber,
  AnswerFlashOverlay,
  BurstConfetti,
  FloatingScorePop,
  StreakComboBanner,
  TimerRing,
  UrgentTimeVignette,
} from '../components/MotionEffects';
import {
  AlertTriangleIcon,
  BookmarkIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  ListChecksIcon,
  LockIcon,
  OptionShapeBadge,
  PlayIcon,
  XCircleIcon,
} from '../components/Icons';

interface SubtestState {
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
}

const SECTION_GROUP_TITLES: Record<string, string> = {
  potensi: '01. Tes Potensi (5 Subtes - 270 Soal)',
  mansoskul: '02. Tes Kompetensi Mansoskul (2 Subtes - 45 Soal)',
  literasi_digital: '03. Tes Literasi Digital (4 Subtes - 48 Soal)',
  tripatha: '04. Tes Tripatha Karir (4 Subtes - 168 Butir)',
  talent_dna: '05. Talent DNA ESQ Handoff (90 Pernyataan)',
};

const SECTION_SHORT_LABELS: Record<string, string> = {
  potensi: 'Potensi',
  mansoskul: 'Mansoskul',
  literasi_digital: 'Literasi Digital',
  tripatha: 'Tripatha RIASEC',
  talent_dna: 'Talent DNA',
};

export const ExamArenaPage: React.FC = () => {
  const { attemptId = '' } = useParams();
  const nav = useNavigate();
  const [attemptNonce, setAttemptNonce] = useState<string>(() => getStoredNonce(attemptId));
  const attemptNonceRef = useRef<string>(attemptNonce);

  useEffect(() => {
    const stored = getStoredNonce(attemptId);
    attemptNonceRef.current = stored;
    setAttemptNonce(stored);
  }, [attemptId]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<string>('simulasi_penuh');
  const [viewPhase, setViewPhase] = useState<'daftar_tes' | 'instruksi' | 'ujian'>('ujian');
  const [subtests, setSubtests] = useState<SubtestState[]>([]);
  const [activeSubtest, setActiveSubtest] = useState<SubtestState | null>(null);
  const [questions, setQuestions] = useState<ActiveQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [currentItemIdx, setCurrentItemIdx] = useState(0);
  const [currentCard, setCurrentCard] = useState<ActiveQuestion | null>(null);
  const [flashFeedback, setFlashFeedback] = useState<QuestionFeedback | null>(null);

  const [answeredCount, setAnsweredCount] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [streak, setStreak] = useState(0);
  const [points, setPoints] = useState(0);
  const [integrityStatus, setIntegrityStatus] = useState('clean');
  const [violationCount, setViolationCount] = useState(0);
  const [integrityEvents, setIntegrityEvents] = useState<IntegrityEventItem[]>([]);
  const [integrityBanner, setIntegrityBanner] = useState('');
  const [showFlaggedModal, setShowFlaggedModal] = useState(false);

  const [remainingSec, setRemainingSec] = useState(0);
  const [attemptExpiresAt, setAttemptExpiresAt] = useState<number | null>(null);
  const [spareRemainingSec, setSpareRemainingSec] = useState<number | null>(null);
  const [serverSkewMs, setServerSkewMs] = useState(0);
  const [pendingChoices, setPendingChoices] = useState<Record<string, string>>({});
  const [inFlightItemIds, setInFlightItemIds] = useState<string[]>([]);
  const [syncingCount, setSyncingCount] = useState(0);
  const [queueOfflinePaused, setQueueOfflinePaused] = useState(false);
  const [advancingCard, setAdvancingCard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [dnaSliderVal, setDnaSliderVal] = useState(50);
  const [dnaRepeatWarn, setDnaRepeatWarn] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [showSubtestDonePrompt, setShowSubtestDonePrompt] = useState(false);
  const [showSubtestFinalConfirm, setShowSubtestFinalConfirm] = useState(false);
  const [transitionMsg, setTransitionMsg] = useState('');
  const [timeWarnBanner, setTimeWarnBanner] = useState('');

  const [burstKey, setBurstKey] = useState(0);
  const [streakMilestoneKey, setStreakMilestoneKey] = useState(0);
  const [flashOverlay, setFlashOverlay] = useState<{ state: 'correct' | 'wrong' | null; key: number }>({
    state: null,
    key: 0,
  });
  const [scorePop, setScorePop] = useState<{ key: number; points: number; streak: number; isProfile: boolean }>({
    key: 0,
    points: 0,
    streak: 0,
    isProfile: false,
  });

  const lastSubIdxRef = useRef<number | null>(null);
  const flaggedModalShownRef = useRef(false);
  const cardStartMsRef = useRef<number>(Date.now());
  const autoAdvanceLockRef = useRef(false);
  const advancingCardRef = useRef(false);
  const activeItemIdRef = useRef<string | null>(null);
  const inFlightItemsRef = useRef<Set<string>>(new Set());
  const advanceTimerRef = useRef<number | null>(null);
  const questionsRef = useRef<ActiveQuestion[]>([]);
  const queueVersionRef = useRef(0);
  const answerQueueRef = useRef<
    Array<{ itemId: string; displayKey: string; sliderValue?: number; responseMs: number; version: number }>
  >([]);
  const flushPromiseRef = useRef<Promise<boolean> | null>(null);
  const recentDnaValsRef = useRef<number[]>([]);
  const lastTickKeyRef = useRef<string>('');
  const warnedMilestonesRef = useRef<Set<string>>(new Set());

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    };
  }, []);

  // Manage Backsound lifecycle cleanly (only plays if user explicitly turned BGM ON)
  useEffect(() => {
    soundEngine.startArenaBgm();
    return () => {
      soundEngine.stopArenaBgm();
    };
  }, []);

  const recoverAttemptNonce = useCallback(async (): Promise<{ completed?: boolean; nonce?: string }> => {
    const resRec = await apiFetch<{ status: string; sessionNonce?: string }>(
      `/api/attempts/${attemptId}/resume`,
      { method: 'POST' }
    );
    if (resRec.status === 'completed') {
      updateLocalGuestAttempt(attemptId, { status: 'completed', finishedAt: Date.now() });
      soundEngine.stopArenaBgm();
      nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
      return { completed: true };
    }
    if (resRec.sessionNonce) {
      saveAttemptNonce(attemptId, resRec.sessionNonce);
      attemptNonceRef.current = resRec.sessionNonce;
      setAttemptNonce(resRec.sessionNonce);
      return { nonce: resRec.sessionNonce };
    }
    return {};
  }, [attemptId, nav]);

  const loadState = useCallback(async () => {
    if (!attemptId) return;
    try {
      let activeNonce = attemptNonceRef.current || attemptNonce;
      if (!activeNonce) {
        const rec = await recoverAttemptNonce();
        if (rec.completed) return;
        if (rec.nonce) activeNonce = rec.nonce;
      }

      let res: any;
      try {
        res = await apiFetch<any>(`/api/attempts/${attemptId}/state`, {
          attemptNonce: activeNonce,
        });
      } catch (innerErr: any) {
        if (innerErr?.code === 'INVALID_NONCE') {
          const rec = await recoverAttemptNonce();
          if (rec.completed) return;
          if (rec.nonce) {
            activeNonce = rec.nonce;
            res = await apiFetch<any>(`/api/attempts/${attemptId}/state`, {
              attemptNonce: activeNonce,
            });
          } else {
            throw innerErr;
          }
        } else {
          throw innerErr;
        }
      }

      if (res.status === 'completed') {
        updateLocalGuestAttempt(attemptId, { status: 'completed', finishedAt: Date.now() });
        soundEngine.stopArenaBgm();
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }

      setMode(res.mode);
      setViewPhase(res.viewPhase || 'ujian');
      setSubtests(res.subtests || []);
      setActiveSubtest(res.activeSubtest || null);
      setTotalQuestions(res.totalQuestions || 0);
      setStreak(res.streakCurrent || 0);
      setPoints(res.pointsTotal || 0);
      setIntegrityStatus(res.integrityStatus || 'clean');
      setViolationCount(res.violationCount || 0);
      setIntegrityEvents(Array.isArray(res.integrityEvents) ? res.integrityEvents : []);
      if (res.mode === 'simulasi_penuh' && res.integrityStatus === 'flagged') {
        flaggedModalShownRef.current = true;
      }

      const skew = (res.serverNow || Date.now()) - Date.now();
      setServerSkewMs(skew);
      const estNow = Date.now() + skew;
      if (typeof res.attemptExpiresAt === 'number' && Number.isFinite(res.attemptExpiresAt)) {
        setAttemptExpiresAt(res.attemptExpiresAt);
        setSpareRemainingSec(Math.max(0, Math.ceil((res.attemptExpiresAt - estNow) / 1000)));
      } else {
        setAttemptExpiresAt(null);
        setSpareRemainingSec(null);
      }
      if (res.mode === 'flashcard' && res.currentCard?.expiresAt) {
        setRemainingSec(Math.max(0, Math.ceil((res.currentCard.expiresAt - estNow) / 1000)));
      } else if (res.activeSubtest?.deadline_at) {
        setRemainingSec(Math.max(0, Math.ceil((res.activeSubtest.deadline_at - estNow) / 1000)));
      } else if (res.activeSubtest?.duration_sec) {
        setRemainingSec(res.activeSubtest.duration_sec);
      }

      if (res.activeSubtest && lastSubIdxRef.current !== null && lastSubIdxRef.current !== res.activeSubtest.subtest_idx) {
        soundEngine.playSubtestSwitch();
        warnedMilestonesRef.current.clear();
        setShowSubtestDonePrompt(false);
        setShowSubtestFinalConfirm(false);
        setShowNavGrid(false);
        setShowInstructions(false);
        setTransitionMsg(`Subtes ${res.activeSubtest.subtest_idx + 1} siap: ${res.activeSubtest.title}`);
        setCurrentIdx(0);
        setTimeout(() => setTransitionMsg(''), 4200);
      }
      if (res.activeSubtest) {
        lastSubIdxRef.current = res.activeSubtest.subtest_idx;
      }

      if (res.mode === 'flashcard') {
        setAnsweredCount(res.answeredCount || 0);
        setCurrentItemIdx(
          typeof res.currentItemIdx === 'number' ? res.currentItemIdx : res.currentCard?.itemOrder ?? 0
        );
        setCurrentCard(res.currentCard || null);
        setFlashFeedback(res.currentCard?.feedback || null);
        cardStartMsRef.current = Date.now();
      } else {
        const loadedQs: ActiveQuestion[] = res.questions || [];
        const pendingQueueMap = new Map(answerQueueRef.current.map((j) => [j.itemId, j]));
        let extraQueuedUnanswered = 0;
        const mergedQs = loadedQs.map((q) => {
          const pending = pendingQueueMap.get(q.itemId);
          if (!pending) return q;
          if (!q.answered) extraQueuedUnanswered += 1;
          return {
            ...q,
            selectedDisplayKey: pending.displayKey,
            earnedScore: pending.sliderValue ?? q.earnedScore,
            answered: true,
          };
        });
        setAnsweredCount((res.answeredCount || 0) + extraQueuedUnanswered);
        questionsRef.current = mergedQs;
        setQuestions(mergedQs);
        setCurrentIdx((prev) => {
          const safeIdx = Math.min(prev, Math.max(0, mergedQs.length - 1));
          const q = mergedQs[safeIdx];
          setFlashFeedback(q?.feedback || null);
          return safeIdx;
        });
      }
      autoAdvanceLockRef.current = false;
      setError('');
    } catch (e: any) {
      setError(e.message || 'Gagal memuat ruang tryout');
    } finally {
      setLoading(false);
    }
  }, [attemptId, attemptNonce, nav, recoverAttemptNonce]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleViolation = useCallback(
    (cnt: number, status: string, msg: string, events?: IntegrityEventItem[]) => {
      setViolationCount(cnt);
      setIntegrityStatus(status);
      if (Array.isArray(events)) {
        setIntegrityEvents(events);
      }
      if (mode === 'simulasi_penuh') {
        if (status === 'flagged') {
          if (!flaggedModalShownRef.current) {
            flaggedModalShownRef.current = true;
            setShowFlaggedModal(true);
          }
          setIntegrityBanner(
            `${msg} (Pelanggaran #${cnt} - sesi berstatus Flagged, hasil tidak masuk Papan Peringkat)`
          );
          setTimeout(() => setIntegrityBanner(''), 6000);
        } else {
          const remChance = Math.max(0, 3 - cnt);
          setIntegrityBanner(
            `${msg} (Peringatan #${cnt}/3 - ${remChance} kesempatan lagi sebelum sesi berstatus Flagged dan hasil tidak masuk Papan Peringkat)`
          );
          setTimeout(() => setIntegrityBanner(''), 7000);
        }
        return;
      }
      setIntegrityBanner(`${msg} (Peringatan #${cnt})`);
      setTimeout(() => setIntegrityBanner(''), 5000);
    },
    [mode]
  );

  const isFlashPaused = mode === 'flashcard' && Boolean(flashFeedback || currentCard?.answered);
  const isSimulasiBreak = mode === 'simulasi_penuh' && viewPhase !== 'ujian';

  useExamIntegrity({
    attemptId,
    attemptNonce,
    enabled: !loading && !finishing,
    allowAppSwitch: isFlashPaused || isSimulasiBreak,
    contextLabel: activeSubtest?.title,
    onViolation: handleViolation,
  });

  const handleNextCard = useCallback(async () => {
    if (advancingCardRef.current) return;
    advancingCardRef.current = true;
    setAdvancingCard(true);
    try {
      let res: { completed: boolean };
      try {
        res = await apiFetch<{ completed: boolean }>(`/api/attempts/${attemptId}/next-card`, {
          method: 'POST',
          attemptNonce: attemptNonceRef.current || attemptNonce,
        });
      } catch (e: any) {
        if (e?.code === 'INVALID_NONCE') {
          const rec = await recoverAttemptNonce();
          if (rec.completed) return;
          res = await apiFetch<{ completed: boolean }>(`/api/attempts/${attemptId}/next-card`, {
            method: 'POST',
            attemptNonce: rec.nonce || attemptNonceRef.current || attemptNonce,
          });
        } else {
          throw e;
        }
      }
      if (res.completed) {
        updateLocalGuestAttempt(attemptId, { status: 'completed', finishedAt: Date.now() });
        soundEngine.stopArenaBgm();
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal memuat kartu berikutnya');
      autoAdvanceLockRef.current = false;
    } finally {
      advancingCardRef.current = false;
      setAdvancingCard(false);
    }
  }, [attemptId, attemptNonce, nav, loadState, recoverAttemptNonce]);

  // Countdown tick, server timer sync & urgent SFX/VFX trigger
  useEffect(() => {
    const timer = setInterval(() => {
      const estServerNow = Date.now() + serverSkewMs;

      if (attemptExpiresAt) {
        const spareRem = Math.max(0, Math.ceil((attemptExpiresAt - estServerNow) / 1000));
        setSpareRemainingSec(spareRem);
        if (spareRem <= 0 && !autoAdvanceLockRef.current) {
          autoAdvanceLockRef.current = true;
          clearAdvanceTimer();
          if (answerQueueRef.current.length > 0 || flushPromiseRef.current) {
            void (flushPromiseRef.current || Promise.resolve(true)).finally(() => loadState());
          } else {
            loadState();
          }
          return;
        }
      }

      if (mode === 'flashcard') {
        if (!currentCard?.expiresAt || flashFeedback) {
          soundEngine.setUrgencyMode(false);
          return;
        }
        const rem = Math.max(0, Math.ceil((currentCard.expiresAt - estServerNow) / 1000));
        setRemainingSec(rem);

        const cardSec = currentCard.cardDurationSec ?? 20;
        const { urgentSec, criticalSec } = getFlashcardUrgencyThresholds(cardSec);
        const urgent = rem <= urgentSec;
        soundEngine.setUrgencyMode(urgent);

        const tickKey = `fc:${currentCard.itemId}:${rem}`;
        if (tickKey !== lastTickKeyRef.current) {
          lastTickKeyRef.current = tickKey;
          if (rem >= 1 && rem <= urgentSec) {
            soundEngine.playCountdownTick(rem, rem <= criticalSec);
          } else if (rem === 0) {
            soundEngine.playTimeUp();
          }
        }

        if (rem <= 0 && !autoAdvanceLockRef.current) {
          autoAdvanceLockRef.current = true;
          handleNextCard();
        }
        return;
      }

      if (mode === 'simulasi_penuh' && viewPhase !== 'ujian') {
        soundEngine.setUrgencyMode(false);
        return;
      }

      if (activeSubtest?.deadline_at && activeSubtest.status === 'active') {
        const rem = Math.max(0, Math.ceil((activeSubtest.deadline_at - estServerNow) / 1000));
        setRemainingSec(rem);

        const urgentThreshold =
          activeSubtest.duration_sec <= 30
            ? Math.max(5, Math.round(activeSubtest.duration_sec * 0.25))
            : activeSubtest.duration_sec <= 90
            ? 15
            : 45;
        const finalSoundLimit = activeSubtest.duration_sec <= 30 ? 5 : 10;
        const isSubUrgent = rem <= urgentThreshold;
        soundEngine.setUrgencyMode(rem <= 15);

        const subKeyBase = `sub:${activeSubtest.subtest_idx}`;
        const tickKey = `${subKeyBase}:${rem}`;
        if (tickKey !== lastTickKeyRef.current) {
          lastTickKeyRef.current = tickKey;

          if (rem === 60 && activeSubtest.duration_sec >= 180 && !warnedMilestonesRef.current.has(`${subKeyBase}:60`)) {
            warnedMilestonesRef.current.add(`${subKeyBase}:60`);
            soundEngine.playTimerWarning('60s');
            setTimeWarnBanner('Perhatian: Sisa waktu subtes 1 menit lagi.');
            setTimeout(() => setTimeWarnBanner(''), 4500);
          } else if (rem === 30 && activeSubtest.duration_sec >= 60 && !warnedMilestonesRef.current.has(`${subKeyBase}:30`)) {
            warnedMilestonesRef.current.add(`${subKeyBase}:30`);
            soundEngine.playTimerWarning('30s');
            setTimeWarnBanner('Perhatian: Sisa waktu subtes 30 detik lagi!');
            setTimeout(() => setTimeWarnBanner(''), 4500);
          } else if (rem === 15 && activeSubtest.duration_sec >= 40 && !warnedMilestonesRef.current.has(`${subKeyBase}:15`)) {
            warnedMilestonesRef.current.add(`${subKeyBase}:15`);
            soundEngine.playTimerWarning('15s');
            setTimeWarnBanner('WAKTU KRITIS: 15 detik tersisa!');
            setTimeout(() => setTimeWarnBanner(''), 4500);
          } else if (rem >= 1 && rem <= finalSoundLimit) {
            soundEngine.playCountdownTick(rem, rem <= 5);
          } else if (rem === 0) {
            soundEngine.playTimeUp();
          }
        }

        if (rem <= 0 && !autoAdvanceLockRef.current) {
          autoAdvanceLockRef.current = true;
          clearAdvanceTimer();
          if (answerQueueRef.current.length > 0 || flushPromiseRef.current) {
            void (flushPromiseRef.current || Promise.resolve(true)).finally(() => loadState());
          } else {
            loadState();
          }
        } else if (!isSubUrgent && timeWarnBanner) {
          setTimeWarnBanner('');
        }
      }
    }, 250);

    return () => clearInterval(timer);
  }, [
    mode,
    viewPhase,
    currentCard?.expiresAt,
    currentCard?.itemId,
    activeSubtest?.deadline_at,
    activeSubtest?.status,
    activeSubtest?.subtest_idx,
    activeSubtest?.duration_sec,
    currentCard?.cardDurationSec,
    attemptExpiresAt,
    serverSkewMs,
    flashFeedback,
    loadState,
    handleNextCard,
    timeWarnBanner,
  ]);

  const activeQuestion: ActiveQuestion | null =
    mode === 'flashcard' ? currentCard : viewPhase === 'ujian' ? questions[currentIdx] ?? null : null;

  useEffect(() => {
    activeItemIdRef.current = activeQuestion?.itemId ?? null;
  }, [activeQuestion?.itemId]);

  // Reset per-question timer baseline across ALL exam modes (fixes >1h responseMs error)
  useEffect(() => {
    cardStartMsRef.current = Date.now();
  }, [activeQuestion?.itemId, viewPhase]);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  // Keep flashFeedback synced when navigating Prev/Next in non-simulasi modes
  useEffect(() => {
    if (mode !== 'flashcard') {
      setFlashFeedback(questions[currentIdx]?.feedback || null);
    }
  }, [mode, currentIdx, questions]);

  useEffect(() => {
    if (activeQuestion?.questionType === 'likert_dna') {
      const saved =
        activeQuestion.answered && typeof activeQuestion.earnedScore === 'number'
          ? activeQuestion.earnedScore
          : 50;
      setDnaSliderVal(Math.max(0, Math.min(100, Math.round(saved))));
    }
  }, [activeQuestion?.itemId, activeQuestion?.questionType, activeQuestion?.answered, activeQuestion?.earnedScore]);

  const dnaToBucketKey = (pct: number): 'A' | 'B' | 'C' | 'D' | 'E' => {
    if (pct < 20) return 'A';
    if (pct < 40) return 'B';
    if (pct < 60) return 'C';
    if (pct < 80) return 'D';
    return 'E';
  };

  const getSubtestInstructionBullets = (subId: string, sectionCode: string): string[] => {
    if (subId === 'pot_tes1_matriks') {
      return [
        'Anda akan dihadapkan pada sejumlah matriks gambar 3x3 yang memiliki satu bagian hilang di pojok kanan bawah.',
        'Pilihlah satu di antara enam (6) pilihan potongan gambar (A-F) yang paling tepat melengkapi pola baris dan kolom.',
        'Jawaban akan tersimpan otomatis dan Anda dapat mengubah jawaban sebelum waktu habis atau menekan Selesai.',
      ];
    }
    if (subId === 'pot_tes3_komparasi') {
      return [
        'Subtes kecepatan ini berisi 150 pasang nilai (kolom A vs kolom B).',
        'Pilih secara cepat nilai mana yang lebih besar tanpa menggunakan kalkulator.',
        'Gunakan tombol Lewatkan atau Navigasi Soal jika perlu meninjau kembali dalam subtes aktif.',
      ];
    }
    if (subId === 'pot_tes2_numerik') {
      return [
        'Amati pola deret bilangan atau operasi hitung cepat yang ditampilkan.',
        'Pilih satu jawaban yang paling tepat di antara opsi yang tersedia.',
      ];
    }
    if (subId === 'pot_tes4_rotasi') {
      return [
        'Bandingkan gambar acuan dengan pilihan gambar hasil perputaran (rotasi) atau pencerminan.',
        'Perhatikan detail sudut asimetris untuk membedakan rotasi murni dengan gambar yang dicerminkan.',
      ];
    }
    if (subId === 'pot_tes5_pola') {
      return [
        'Subtes ini memadukan deret pola gambar, klasifikasi bentuk, sinonim/antonim, analogi kata, dan silogisme logis.',
        'Kerjakan dengan cermat namun tetap menjaga kecepatan rata-rata subtes.',
      ];
    }
    if (sectionCode === 'potensi') {
      return [
        'Soal Potensi menguji penalaran figural matriks/rotasi, pola bilangan, komparasi cepat A vs B, dan logika verbal.',
        'Jawab dengan cepat dan cermat sesuai batas waktu aktif.',
      ];
    }
    if (sectionCode === 'mansoskul') {
      return [
        'Anda akan dihadapkan pada studi kasus situasional di lingkungan kerja instansi pemerintah.',
        'Pilih satu dari tiga (3) opsi solusi yang mencerminkan integritas, kerja sama, pelayanan publik, atau perekat bangsa (berbobot 1-3).',
      ];
    }
    if (sectionCode === 'literasi_digital') {
      return [
        'Jawab setiap kasus penerapan 4 pilar Literasi Digital Komdigi: Kecakapan, Budaya, Etika, dan Keamanan Digital (UU PDP).',
        'Pilih satu tindakan paling aman, etis, dan sesuai tata kelola SPBE.',
      ];
    }
    if (sectionCode === 'tripatha') {
      return [
        'Pilih pernyataan aktivitas, keterampilan, bidang pekerjaan, dan karakteristik diri sesuai preferensi Anda yang sebenarnya.',
        'Instrumen ini memetakan kecenderungan karier Holland (R/I/A/S/E/C) dan tidak menilai benar/salah.',
      ];
    }
    if (sectionCode === 'talent_dna') {
      return [
        '90 pernyataan terbagi ke 3 tahap (30 pernyataan per tahap). Geser slider dari Sangat Tidak Setuju (0%) hingga Sangat Setuju (100%), lalu klik Simpan.',
        'Variasikan persentase jawaban sesuai kondisi nyata diri Anda; sistem memberi peringatan jika terdeteksi 5 jawaban identik berturut-turut.',
      ];
    }
    return [
      'Baca instruksi dan setiap pertanyaan dengan saksama.',
      'Pastikan seluruh soal terjawab sebelum menekan Selesai Subtes.',
    ];
  };

  const getSubtestInstructionText = (q: ActiveQuestion | null): string => {
    if (!q) return '';
    return getSubtestInstructionBullets(activeSubtest?.subtest_id || '', q.sectionCode).join(' ');
  };

  const openCurrentSubtestInstruksi = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    soundEngine.playClick();
    try {
      await apiFetch(`/api/attempts/${attemptId}/open-instruksi`, {
        method: 'POST',
        attemptNonce,
        body: JSON.stringify({ subtestIdx: activeSubtest?.subtest_idx }),
      });
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal membuka instruksi subtes');
    } finally {
      setSubmitting(false);
    }
  };

  const startCurrentSubtest = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    soundEngine.playSubtestStart();
    try {
      await apiFetch(`/api/attempts/${attemptId}/start-subtest`, {
        method: 'POST',
        attemptNonce,
      });
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal memulai subtes');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerAnswerEffects = useCallback((isCorrect: boolean, isProfile: boolean, pts: number, nextStreak: number) => {
    if (isProfile) {
      soundEngine.playBookmark();
      setScorePop((prev) => ({ key: prev.key + 1, points: pts, streak: nextStreak, isProfile: true }));
      return;
    }
    if (isCorrect) {
      soundEngine.playCorrect(nextStreak);
      setBurstKey((k) => k + 1);
      setFlashOverlay((prev) => ({ state: 'correct', key: prev.key + 1 }));
      setScorePop((prev) => ({ key: prev.key + 1, points: pts, streak: nextStreak, isProfile: false }));
      if (nextStreak === 3 || nextStreak === 5 || (nextStreak >= 10 && nextStreak % 5 === 0)) {
        soundEngine.playStreakMilestone(nextStreak);
        setStreakMilestoneKey((k) => k + 1);
      }
    } else {
      soundEngine.playWrong();
      setFlashOverlay((prev) => ({ state: 'wrong', key: prev.key + 1 }));
    }
  }, []);

  const flushAnswerQueue = useCallback(async (): Promise<boolean> => {
    if (flushPromiseRef.current) {
      return flushPromiseRef.current;
    }

    const runner = (async () => {
      let okAll = true;
      while (answerQueueRef.current.length > 0) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setQueueOfflinePaused(true);
          okAll = false;
          break;
        }

        const head = answerQueueRef.current[0];
        if (!head) break;
        const snap = { ...head };
        let delivered = false;
        let lastErr: any = null;
        let recoveredNonceThisJob = false;

        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await apiFetch<any>(`/api/attempts/${attemptId}/answer`, {
              method: 'POST',
              attemptNonce: attemptNonceRef.current || attemptNonce,
              body: JSON.stringify({
                itemId: snap.itemId,
                selectedDisplayKey: snap.displayKey,
                ...(snap.sliderValue !== undefined ? { sliderValue: snap.sliderValue } : {}),
                responseMs: snap.responseMs,
              }),
            });
            delivered = true;
            break;
          } catch (e: any) {
            lastErr = e;
            if (e?.code === 'INVALID_NONCE' && !recoveredNonceThisJob) {
              recoveredNonceThisJob = true;
              try {
                const rec = await recoverAttemptNonce();
                if (rec.completed) {
                  answerQueueRef.current = [];
                  setSyncingCount(0);
                  setQueueOfflinePaused(false);
                  return true;
                }
                if (rec.nonce) {
                  attempt -= 1;
                  continue;
                }
              } catch {
                // fall through
              }
            }
            const isTransient =
              !e?.status || e.status === 0 || e.status >= 500 || e?.code === 'NETWORK_OFFLINE';
            if (attempt === 0 && isTransient && (typeof navigator === 'undefined' || navigator.onLine)) {
              await new Promise((r) => window.setTimeout(r, 250));
              continue;
            }
            break;
          }
        }

        if (delivered) {
          if (
            answerQueueRef.current[0]?.itemId === snap.itemId &&
            answerQueueRef.current[0]?.version === snap.version
          ) {
            answerQueueRef.current.shift();
          }
          setQueueOfflinePaused(false);
          setSyncingCount(answerQueueRef.current.length);
        } else if (
          lastErr?.code === 'SUBTEST_EXPIRED' ||
          lastErr?.code === 'QUESTION_EXPIRED' ||
          lastErr?.code === 'ATTEMPT_CLOSED' ||
          lastErr?.code === 'SUBTEST_LOCKED'
        ) {
          answerQueueRef.current = [];
          setSyncingCount(0);
          setQueueOfflinePaused(false);
          okAll = false;
          await loadState();
          break;
        } else if (
          !lastErr?.status ||
          lastErr.status === 0 ||
          lastErr.status >= 500 ||
          lastErr?.code === 'NETWORK_OFFLINE'
        ) {
          // Keep item queued so it flushes cleanly as soon as connectivity returns
          setQueueOfflinePaused(true);
          okAll = false;
          break;
        } else {
          if (
            answerQueueRef.current[0]?.itemId === snap.itemId &&
            answerQueueRef.current[0]?.version === snap.version
          ) {
            answerQueueRef.current.shift();
          }
          setSyncingCount(answerQueueRef.current.length);
          okAll = false;
          setError(lastErr?.message || 'Gagal mengirim jawaban');
        }
      }
      return okAll;
    })();

    flushPromiseRef.current = runner;
    try {
      return await runner;
    } finally {
      flushPromiseRef.current = null;
      setSyncingCount(answerQueueRef.current.length);
    }
  }, [attemptId, attemptNonce, loadState, recoverAttemptNonce]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const retryQueue = () => {
      if (navigator.onLine && answerQueueRef.current.length > 0 && !flushPromiseRef.current) {
        void flushAnswerQueue();
      }
    };
    window.addEventListener('online', retryQueue);
    const interval = window.setInterval(retryQueue, 4000);
    return () => {
      window.removeEventListener('online', retryQueue);
      window.clearInterval(interval);
    };
  }, [flushAnswerQueue]);

  const submitAnswer = useCallback(
    async (displayKey: string, sliderValue?: number) => {
      if (!activeQuestion || finishing) return;
      const targetItemId = activeQuestion.itemId;
      const targetQuestionType = activeQuestion.questionType;
      const targetSubCategory = activeQuestion.subCategory;
      const isProfileQ = targetQuestionType === 'likert_dna' || targetQuestionType === 'riasec_pair';
      if (mode === 'flashcard' && flashFeedback) return;
      if (mode !== 'simulasi_penuh' && !isProfileQ && activeQuestion.answered) return;

      const cleanSlider =
        sliderValue !== undefined && Number.isFinite(sliderValue)
          ? Math.min(100, Math.max(0, Math.round(sliderValue)))
          : undefined;
      const responseMs = Math.min(3_600_000, Math.max(0, Math.round(Date.now() - cardStartMsRef.current)));

      // Simulasi Penuh: zero-delay optimistic update + versioned FIFO background sync
      if (mode === 'simulasi_penuh') {
        if (viewPhase !== 'ujian') return;
        clearAdvanceTimer();
        setError('');
        soundEngine.playClick();

        if (targetQuestionType === 'likert_dna' && cleanSlider !== undefined) {
          const hist = [...recentDnaValsRef.current, cleanSlider].slice(-5);
          recentDnaValsRef.current = hist;
          setDnaRepeatWarn(hist.length >= 5 && hist.every((v) => v === cleanSlider));
        }

        const baseQs = questionsRef.current.length > 0 ? questionsRef.current : questions;
        const wasPreviouslyAnswered = Boolean(baseQs.find((q) => q.itemId === targetItemId)?.answered);
        const nextQs = baseQs.map((q) =>
          q.itemId === targetItemId
            ? {
                ...q,
                selectedDisplayKey: displayKey,
                earnedScore: cleanSlider ?? q.earnedScore,
                answered: true,
              }
            : q
        );
        questionsRef.current = nextQs;
        setQuestions(nextQs);
        if (!wasPreviouslyAnswered) {
          setAnsweredCount((c) => c + 1);
        }

        queueVersionRef.current += 1;
        const nextVersion = queueVersionRef.current;
        const existingQueued = answerQueueRef.current.find((j) => j.itemId === targetItemId);
        if (existingQueued) {
          existingQueued.displayKey = displayKey;
          existingQueued.sliderValue = cleanSlider;
          existingQueued.responseMs = responseMs;
          existingQueued.version = nextVersion;
        } else {
          answerQueueRef.current.push({
            itemId: targetItemId,
            displayKey,
            sliderValue: cleanSlider,
            responseMs,
            version: nextVersion,
          });
        }
        setQueueOfflinePaused(false);
        setSyncingCount(answerQueueRef.current.length);
        void flushAnswerQueue();

        const allNowAnswered = nextQs.length > 0 && nextQs.every((q) => q.answered);
        if (allNowAnswered) {
          soundEngine.playSubtestComplete();
          setShowSubtestDonePrompt(true);
        } else {
          const nextUnansweredIdx = nextQs.findIndex((q, idx) => idx > currentIdx && !q.answered);
          const fallbackUnansweredIdx = nextQs.findIndex((q) => !q.answered);
          const targetIdx =
            nextUnansweredIdx !== -1
              ? nextUnansweredIdx
              : currentIdx < nextQs.length - 1
              ? currentIdx + 1
              : fallbackUnansweredIdx;
          if (targetIdx !== -1 && targetIdx !== currentIdx) {
            const delayMs = targetSubCategory === 'komparasi_angka' ? 40 : 75;
            advanceTimerRef.current = window.setTimeout(() => {
              advanceTimerRef.current = null;
              setCurrentIdx(targetIdx);
            }, delayMs);
          }
        }
        return;
      }

      // Flash Card & Practice Modes: per-item lock + instant optimistic highlight
      if (inFlightItemsRef.current.has(targetItemId)) return;
      inFlightItemsRef.current.add(targetItemId);
      setInFlightItemIds(Array.from(inFlightItemsRef.current));
      setPendingChoices((prev) => ({ ...prev, [targetItemId]: displayKey }));
      setError('');
      soundEngine.playClick();

      const wasAnsweredBefore =
        mode === 'flashcard'
          ? Boolean(activeQuestion.answered)
          : Boolean(questionsRef.current.find((q) => q.itemId === targetItemId)?.answered);

      try {
        const sendAnswer = (nonce: string) =>
          apiFetch<any>(`/api/attempts/${attemptId}/answer`, {
            method: 'POST',
            attemptNonce: nonce,
            body: JSON.stringify({
              itemId: targetItemId,
              selectedDisplayKey: displayKey,
              ...(cleanSlider !== undefined ? { sliderValue: cleanSlider } : {}),
              responseMs,
            }),
          });

        let res: any;
        try {
          res = await sendAnswer(attemptNonceRef.current || attemptNonce);
        } catch (firstErr: any) {
          if (firstErr?.code === 'INVALID_NONCE') {
            const rec = await recoverAttemptNonce();
            if (rec.completed) return;
            res = await sendAnswer(rec.nonce || attemptNonceRef.current || attemptNonce);
          } else {
            throw firstErr;
          }
        }

        if (targetQuestionType === 'likert_dna' && cleanSlider !== undefined) {
          const hist = [...recentDnaValsRef.current, cleanSlider].slice(-5);
          recentDnaValsRef.current = hist;
          setDnaRepeatWarn(hist.length >= 5 && hist.every((v) => v === cleanSlider));
        }

        const fb: QuestionFeedback = {
          isCorrect: res.isCorrect,
          isProfileItem: res.isProfileItem,
          selectedDisplayKey: displayKey,
          selectedText: res.selectedText || null,
          correctDisplayKey: res.correctDisplayKey,
          correctText: res.correctText || null,
          earnedScore: res.earnedScore ?? 0,
          maxScore: res.maxScore ?? 1,
          displayOptionWeights: res.displayOptionWeights || null,
          earnedPoints: res.earnedPoints || 0,
          streakCurrent: res.streakCurrent || 0,
          explanation: res.explanation || '',
        };

        if (mode === 'flashcard') {
          if (activeItemIdRef.current === targetItemId) {
            setCurrentCard((prev) =>
              prev && prev.itemId === targetItemId
                ? {
                    ...prev,
                    selectedDisplayKey: displayKey,
                    earnedScore: cleanSlider ?? res.earnedScore ?? prev.earnedScore,
                    answered: true,
                    feedback: fb,
                  }
                : prev
            );
            setFlashFeedback(fb);
          }
          setStreak(res.streakCurrent || 0);
          setPoints((p) => p + (res.earnedPoints || 0));
          setAnsweredCount((c) => c + 1);
          triggerAnswerEffects(res.isCorrect, res.isProfileItem, res.earnedPoints || 0, res.streakCurrent || 0);
        } else {
          // blitz_sprint / subtes_drill / review_salah
          const nextQs = (questionsRef.current.length > 0 ? questionsRef.current : questions).map((q) =>
            q.itemId === targetItemId
              ? {
                  ...q,
                  selectedDisplayKey: displayKey,
                  earnedScore: cleanSlider ?? res.earnedScore ?? q.earnedScore,
                  answered: true,
                  feedback: fb,
                }
              : q
          );
          questionsRef.current = nextQs;
          setQuestions(nextQs);
          if (activeItemIdRef.current === targetItemId) {
            setFlashFeedback(fb);
          }
          setStreak(res.streakCurrent || 0);
          if (!wasAnsweredBefore) {
            setPoints((p) => p + (res.earnedPoints || 0));
            setAnsweredCount((c) => c + 1);
          }
          triggerAnswerEffects(res.isCorrect, res.isProfileItem, res.earnedPoints || 0, res.streakCurrent || 0);
        }
      } catch (e: any) {
        if (e.code === 'SUBTEST_EXPIRED' || e.code === 'QUESTION_EXPIRED' || e.code === 'ATTEMPT_CLOSED') {
          await loadState();
        } else {
          setError(e.message || 'Gagal mengirim jawaban');
        }
      } finally {
        inFlightItemsRef.current.delete(targetItemId);
        setInFlightItemIds(Array.from(inFlightItemsRef.current));
        setPendingChoices((prev) => {
          const next = { ...prev };
          delete next[targetItemId];
          return next;
        });
      }
    },
    [
      activeQuestion,
      finishing,
      mode,
      flashFeedback,
      viewPhase,
      clearAdvanceTimer,
      questions,
      flushAnswerQueue,
      currentIdx,
      attemptId,
      attemptNonce,
      recoverAttemptNonce,
      loadState,
      triggerAnswerEffects,
    ]
  );

  const handleNextSubtest = async () => {
    clearAdvanceTimer();
    setSubmitting(true);
    setError('');
    try {
      const flushed = await flushAnswerQueue();
      if (!flushed || answerQueueRef.current.length > 0) {
        setError('Sebagian jawaban masih menunggu koneksi untuk tersimpan. Pastikan internet aktif lalu coba lagi.');
        return;
      }
      const res = await apiFetch<{ completed: boolean }>(`/api/attempts/${attemptId}/next-subtest`, {
        method: 'POST',
        attemptNonce: attemptNonceRef.current || attemptNonce,
      });
      if (res.completed) {
        updateLocalGuestAttempt(attemptId, { status: 'completed', finishedAt: Date.now() });
        soundEngine.stopArenaBgm();
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }
      setShowSubtestDonePrompt(false);
      setShowSubtestFinalConfirm(false);
      setFlashFeedback(null);
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal berpindah subtes');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishSession = async () => {
    clearAdvanceTimer();
    setFinishing(true);
    setError('');
    try {
      const flushed = await flushAnswerQueue();
      if (!flushed || answerQueueRef.current.length > 0) {
        setError('Sebagian jawaban masih menunggu koneksi untuk tersimpan. Tunggu jaringan kembali lalu Akhiri lagi.');
        setFinishing(false);
        return;
      }
      await apiFetch(`/api/attempts/${attemptId}/finish`, {
        method: 'POST',
        attemptNonce: attemptNonceRef.current || attemptNonce,
      });
      updateLocalGuestAttempt(attemptId, { status: 'completed', finishedAt: Date.now() });
      soundEngine.stopArenaBgm();
      soundEngine.playVictory();
      nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
    } catch (e: any) {
      setError(e.message || 'Gagal mengakhiri sesi');
      setFinishing(false);
    }
  };

  const handleSkipQuestion = () => {
    clearAdvanceTimer();
    if (mode === 'flashcard') {
      handleNextCard();
      return;
    }
    if (questions.length <= 1) return;
    const after = questions.findIndex((q, idx) => idx > currentIdx && !q.answered);
    const before = questions.findIndex((q, idx) => idx < currentIdx && !q.answered);
    const nextIdx =
      after !== -1
        ? after
        : before !== -1
        ? before
        : currentIdx < questions.length - 1
        ? currentIdx + 1
        : 0;
    setCurrentIdx(nextIdx);
  };

  const toggleBookmark = async () => {
    if (!activeQuestion) return;
    try {
      const res = await apiFetch<{ isBookmarked: boolean }>(`/api/attempts/${attemptId}/bookmark`, {
        method: 'POST',
        attemptNonce,
        body: JSON.stringify({ questionId: activeQuestion.questionId }),
      });
      soundEngine.playBookmark();
      if (mode === 'flashcard') {
        setCurrentCard((c) => (c ? { ...c, isBookmarked: res.isBookmarked } : c));
      } else {
        setQuestions((qs) =>
          qs.map((q) => (q.questionId === activeQuestion.questionId ? { ...q, isBookmarked: res.isBookmarked } : q))
        );
      }
    } catch {
      // Guest bookmark skipped gracefully
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showFlaggedModal) setShowFlaggedModal(false);
        if (showFinishConfirm) setShowFinishConfirm(false);
        if (showSubtestDonePrompt) setShowSubtestDonePrompt(false);
        if (showSubtestFinalConfirm) setShowSubtestFinalConfirm(false);
        return;
      }
      if (
        !activeQuestion ||
        loading ||
        finishing ||
        showFlaggedModal ||
        showFinishConfirm ||
        showSubtestDonePrompt ||
        showSubtestFinalConfirm
      ) {
        return;
      }
      if (activeQuestion.questionType === 'likert_dna') return;
      const keyMap: Record<string, string> = {
        '1': 'A',
        '2': 'B',
        '3': 'C',
        '4': 'D',
        '5': 'E',
        '6': 'F',
        a: 'A',
        b: 'B',
        c: 'C',
        d: 'D',
        e: 'E',
        f: 'F',
      };
      const mapped = keyMap[e.key.toLowerCase()];
      const isProfileQ = activeQuestion.questionType === 'riasec_pair';
      const lockedAfterAnswer = mode !== 'simulasi_penuh' && !isProfileQ && activeQuestion.answered;
      if (mapped && activeQuestion.options.some((o) => o.key === mapped)) {
        if (!lockedAfterAnswer && (mode === 'simulasi_penuh' || !flashFeedback)) {
          submitAnswer(mapped);
        }
      } else if (e.key === 'Enter') {
        if (mode === 'flashcard' && flashFeedback) {
          handleNextCard();
        } else if (mode !== 'flashcard' && currentIdx < questions.length - 1) {
          clearAdvanceTimer();
          setCurrentIdx((i) => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeQuestion,
    loading,
    finishing,
    showFlaggedModal,
    showFinishConfirm,
    showSubtestDonePrompt,
    showSubtestFinalConfirm,
    mode,
    flashFeedback,
    submitAnswer,
    handleNextCard,
    currentIdx,
    questions.length,
  ]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <div className="text-center space-y-3">
          <BrandMark className="w-10 h-10 mx-auto" variant="color" />
          <div className="font-display font-bold text-[var(--text-primary)] text-lg">
            Menyiapkan Ruang Arena
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Menyusun subtes dan menyinkronkan timer server...
          </p>
        </div>
      </div>
    );
  }

  if (error && mode !== 'simulasi_penuh' && !activeQuestion) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <div className="surface-panel max-w-md w-full p-6 text-center space-y-4">
          <AlertTriangleIcon className="w-10 h-10 text-[var(--status-danger-text)] mx-auto" />
          <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Tidak Dapat Memuat Sesi
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => nav('/AsesmenProASN')}
            className="btn btn-ink w-full"
          >
            Kembali ke Beranda ProASN
          </button>
        </div>
      </div>
    );
  }

  const isTimedUjian = mode === 'flashcard' || mode !== 'simulasi_penuh' || viewPhase === 'ujian';
  const flashCardMaxSec = currentCard?.cardDurationSec ?? 20;
  const { urgentSec: flashUrgentSec, criticalSec: flashCriticalSec } =
    getFlashcardUrgencyThresholds(flashCardMaxSec);
  const subUrgentSec =
    activeSubtest?.duration_sec && activeSubtest.duration_sec <= 30
      ? Math.max(5, Math.round(activeSubtest.duration_sec * 0.25))
      : activeSubtest?.duration_sec && activeSubtest.duration_sec <= 90
      ? 15
      : 45;
  const subFinalSec = activeSubtest?.duration_sec && activeSubtest.duration_sec <= 30 ? 5 : 10;
  const isUrgent =
    isTimedUjian &&
    !isFlashPaused &&
    remainingSec <= (mode === 'flashcard' ? flashUrgentSec : subUrgentSec);
  const isFinalCountdown =
    isTimedUjian &&
    !isFlashPaused &&
    ((mode === 'flashcard' && remainingSec <= flashCriticalSec) ||
      (mode !== 'flashcard' && activeSubtest?.status === 'active' && remainingSec <= subFinalSec));

  const flashGlobalNum = currentItemIdx + 1;
  const flashSubNum = (currentCard?.itemOrder ?? 0) + 1;
  const answeredInSub = questions.filter((q) => q.answered).length;
  const allInSubAnswered = questions.length > 0 && answeredInSub === questions.length;
  const subtestProgressPct =
    mode === 'flashcard'
      ? Math.min(100, Math.round((flashGlobalNum / Math.max(1, totalQuestions)) * 100))
      : questions.length > 0
      ? Math.round((answeredInSub / questions.length) * 100)
      : 0;

  const groupedSubtests = Object.entries(SECTION_GROUP_TITLES).map(([secCode, heading]) => ({
    secCode,
    heading,
    items: subtests.filter((s) => s.section_code === secCode),
  }));

  const isProfileQuestion =
    activeQuestion?.questionType === 'likert_dna' || activeQuestion?.questionType === 'riasec_pair';
  const isItemSubmitting = Boolean(activeQuestion && inFlightItemIds.includes(activeQuestion.itemId));
  const pendingKeyForActive = activeQuestion ? pendingChoices[activeQuestion.itemId] : undefined;
  const scorableLockedInPractice =
    mode !== 'simulasi_penuh' && !isProfileQuestion && Boolean(activeQuestion?.answered);

  return (
    <div className="min-h-[100dvh] bg-arena-canvas pb-28 overflow-x-clip">
      <UrgentTimeVignette
        active={isFinalCountdown}
        seconds={remainingSec}
        label={mode === 'flashcard' ? 'Waktu Kartu' : 'Waktu Subtes'}
      />
      <StreakComboBanner streak={streak} triggerKey={streakMilestoneKey} />
      <AnswerFlashOverlay state={flashOverlay.state} triggerKey={flashOverlay.key} />

      {/* Dedicated Elevated Focus HUD */}
      <header
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="sticky top-0 z-30 nav-elevated backdrop-blur-md border-b border-[var(--border-subtle)]"
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 md:h-15 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <BrandMark className="w-6 h-6" variant="color" />
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-ink)] text-[var(--text-on-ink)] text-xs font-mono-num font-bold shrink-0">
              {mode === 'flashcard'
                ? subtests.length > 1
                  ? `S${(activeSubtest?.subtest_idx ?? 0) + 1}/${subtests.length}`
                  : `#${flashGlobalNum}`
                : `S${(activeSubtest?.subtest_idx ?? 0) + 1}/${subtests.length}`}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              {mode === 'simulasi_penuh' && viewPhase === 'daftar_tes'
                ? 'Daftar Tes Profiling ProASN'
                : activeSubtest?.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {mode !== 'simulasi_penuh' && streak >= 2 && (
              <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full bg-[var(--game-gold-soft)] border border-[var(--game-gold)] text-[var(--status-warning-text)] text-xs font-mono-num font-extrabold streak-flame-dance whitespace-nowrap shrink-0">
                <FlameIcon className="w-3.5 h-3.5" /> {streak}x
              </div>
            )}

            {isTimedUjian ? (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] font-mono-num font-bold text-sm border ${
                  isFlashPaused
                    ? 'bg-[var(--status-success-soft)] border-[var(--status-success-border)] text-[var(--status-success-text)]'
                    : isUrgent
                    ? 'bg-[var(--status-danger-soft)] border-[var(--status-danger-border)] text-[var(--status-danger-text)] timer-urgent-pulse'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                {isFlashPaused ? (
                  <>
                    <ClockIcon className="w-3.5 h-3.5" />
                    <span>Jeda</span>
                  </>
                ) : (
                  <>
                    <TimerRing
                      seconds={remainingSec}
                      maxSeconds={mode === 'flashcard' ? flashCardMaxSec : activeSubtest?.duration_sec || 600}
                      urgent={isUrgent}
                    />
                    <span>{mode === 'flashcard' ? `${remainingSec}s` : formatDurationClock(remainingSec)}</span>
                  </>
                )}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-xs font-mono-num font-semibold text-[var(--text-secondary)]">
                <ClockIcon className="w-3.5 h-3.5" />
                <span>{activeSubtest ? formatMinutesLabel(activeSubtest.duration_sec) : '-'}</span>
              </div>
            )}

            {mode === 'simulasi_penuh' && spareRemainingSec !== null && (
              <div
                title="Batas spare 3 jam sejak memilih paket simulasi (jika ditutup tanpa Akhiri)"
                className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] font-mono-num font-semibold text-xs border ${
                  spareRemainingSec <= 600
                    ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <span>Spare 3 jam: {formatDurationClock(spareRemainingSec)}</span>
              </div>
            )}

            <ThemeToggle className="hidden sm:inline-flex" />
            <AudioControlPopover />

            <button
              type="button"
              onClick={() => (mode === 'simulasi_penuh' ? setShowFinishConfirm(true) : handleFinishSession())}
              disabled={finishing}
              className="btn btn-danger btn-sm"
            >
              {finishing ? 'Menyimpan...' : 'Akhiri'}
            </button>
          </div>
        </div>

        {/* Official BKN Green/Amber Subtest Progress Bar during ujian */}
        {isTimedUjian && (
          <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-2">
            <div className="h-5 rounded-[var(--radius-xs)] overflow-hidden bg-[#92540A] border border-[var(--border-subtle)] relative flex items-center justify-center">
              <div
                className="absolute inset-y-0 left-0 bg-[var(--status-success)] transition-[width] duration-300 ease-[var(--ease-out)]"
                style={{ width: `${subtestProgressPct}%` }}
              />
              <span className="relative z-10 text-[11px] font-mono-num font-extrabold text-white drop-shadow-xs">
                {mode === 'flashcard'
                  ? subtests.length > 1
                    ? `S${(activeSubtest?.subtest_idx ?? 0) + 1}/${subtests.length} - Kartu ${flashGlobalNum}/${totalQuestions} (Terjawab ${answeredCount})`
                    : `Kartu ${flashGlobalNum}/${totalQuestions} (Terjawab ${answeredCount})`
                  : `${answeredInSub} dari ${questions.length} terjawab`}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Global Always-Visible Banners & Error Display (never silently swallow errors!) */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 enter-panel"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangleIcon className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  loadState();
                }}
                className="px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--status-danger-border)] text-xs font-bold hover:bg-[var(--surface-subtle)]"
              >
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={() => setError('')}
                className="px-2 py-1 text-xs underline"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {timeWarnBanner && (
          <div role="status" className="rounded-[var(--radius-sm)] bg-[var(--status-warning-soft)] border border-[var(--status-warning-border)] text-[var(--status-warning-text)] px-4 py-2 text-xs sm:text-sm font-bold flex items-center gap-2 subtest-warp-in">
            <ClockIcon className="w-4 h-4 shrink-0" />
            <span>{timeWarnBanner}</span>
          </div>
        )}

        {transitionMsg && (
          <div className="rounded-[var(--radius-sm)] bg-[var(--surface-ink)] text-[var(--text-on-ink)] px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-[var(--shadow-md)] subtest-warp-in">
            <ClockIcon className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span>{transitionMsg}</span>
          </div>
        )}

        {integrityBanner && (
          <div role="alert" className="rounded-[var(--radius-sm)] bg-[var(--status-danger)] text-white px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 enter-panel">
            <AlertTriangleIcon className="w-4 h-4 shrink-0" />
            <span>{integrityBanner}</span>
          </div>
        )}

        {mode === 'simulasi_penuh' && integrityStatus === 'flagged' && (
          <IntegrityFlagNotice
            integrityStatus={integrityStatus}
            violationCount={violationCount}
            events={integrityEvents}
            compact
          />
        )}
      </div>

      {/* VIEW 1 (Official BKN Simulasi Penuh): Halaman Daftar Tes Berurutan */}
      {mode === 'simulasi_penuh' && viewPhase === 'daftar_tes' && (
        <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-4 enter-panel">
          <div className="surface-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide">
                <ListChecksIcon className="w-4 h-4 text-[var(--accent-text)]" />
                <span>Simulasi CAT BKN Resmi (Berurutan Tanpa Lompat)</span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
                Halaman Daftar Tes Profiling Talenta ASN
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Kerjakan subtes secara berurutan dimulai dari tombol merah aktif. Subtes hijau telah selesai dan subtes abu-abu masih terkunci.
                {spareRemainingSec !== null && (
                  <span className="ml-1 font-mono-num text-[var(--accent-text)] font-semibold">
                    (Batas spare sesi: {formatDurationClock(spareRemainingSec)})
                  </span>
                )}
              </p>
            </div>
            <div className="pt-2.5 border-t border-[var(--border-subtle)] sm:border-t-0 sm:pt-0 flex sm:block items-center justify-between sm:text-right shrink-0">
              <div className="text-xs text-[var(--text-muted)]">Progres Total</div>
              <div className="font-mono-num font-extrabold text-base sm:text-lg text-[var(--text-primary)]">
                {subtests.filter((s) => s.status === 'completed' || s.status === 'expired').length} / {subtests.length} Subtes
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {groupedSubtests.map((grp) => (
              <section key={grp.secCode} className="surface-panel p-4 space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--status-danger-text)] border-b border-[var(--border-subtle)] pb-2">
                  {grp.heading}
                </h2>
                <div className="space-y-2">
                  {grp.items.map((st) => {
                    const isDone = st.status === 'completed' || st.status === 'expired';
                    const isCurrent = activeSubtest?.subtest_idx === st.subtest_idx && !isDone;
                    const shortBadge =
                      st.subtest_id === 'talent_dna'
                        ? 'DNA'
                        : `SUB TES ${st.subtest_idx + 1}`;
                    const mobileBadge =
                      st.subtest_id === 'talent_dna'
                        ? 'DNA'
                        : `S${st.subtest_idx + 1}`;
                    return (
                      <button
                        key={st.subtest_idx}
                        type="button"
                        disabled={!isCurrent || submitting}
                        onClick={openCurrentSubtestInstruksi}
                        className={`w-full text-left p-3 rounded-[var(--radius-sm)] border flex items-center justify-between gap-2.5 sm:gap-3 transition-[transform,border-color,background-color] duration-150 ${
                          isDone
                            ? 'bg-[var(--status-success-soft)]/50 border-[var(--status-success-border)] cursor-default'
                            : isCurrent
                            ? 'bg-[var(--surface-card)] border-[var(--status-danger)] ring-1 ring-[var(--status-danger)] hover:bg-[var(--surface-subtle)] cursor-pointer bkn-red-pulse'
                            : 'bg-[var(--surface-page)] border-[var(--border-subtle)] opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <span
                            className={`px-2 sm:px-2.5 py-2 rounded-[var(--radius-xs)] text-[11px] font-mono-num font-extrabold shrink-0 min-w-[46px] sm:min-w-[82px] text-center ${
                              isDone
                                ? 'bg-[var(--status-success)] text-white'
                                : isCurrent
                                ? 'bg-[var(--status-danger)] text-white'
                                : 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                            }`}
                          >
                            <span className="sm:hidden">{mobileBadge}</span>
                            <span className="hidden sm:inline">{shortBadge}</span>
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug line-clamp-2">
                              {st.title.includes(':') ? st.title.split(':')[1].trim() : st.title}
                            </div>
                            <div className="text-[11px] font-mono-num text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              <span className="whitespace-nowrap">{st.question_count} soal</span>
                              <span>|</span>
                              <span className="whitespace-nowrap">{formatMinutesLabel(st.duration_sec)}</span>
                              {isDone && (
                                <span className="font-bold text-[var(--status-success-text)] whitespace-nowrap">
                                  - {st.status === 'expired' ? 'Waktu Habis' : 'Selesai'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {isDone ? (
                            <CheckCircleIcon className="w-5 h-5 text-[var(--status-success-text)]" />
                          ) : isCurrent ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--status-danger)] text-white text-xs font-bold">
                              Mulai <ChevronRightIcon className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <LockIcon className="w-4 h-4 text-[var(--text-muted)]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </main>
      )}

      {/* VIEW 2 (Official BKN Simulasi Penuh): Halaman Instruksi Umum & Contoh Soal */}
      {mode === 'simulasi_penuh' && viewPhase === 'instruksi' && activeSubtest && (
        <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 enter-panel">
          <div className="surface-panel border-2 border-[var(--status-danger)] p-5 sm:p-7 space-y-5 shadow-[var(--shadow-md)]">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <div className="text-xs font-mono-num font-bold text-[var(--status-danger-text)] uppercase tracking-wider">
                  SUB TES {activeSubtest.subtest_idx + 1} DARI {subtests.length}
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-1">
                  {activeSubtest.title}
                </h1>
              </div>
              <div className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-xs font-mono-num font-bold text-[var(--text-primary)]">
                {activeSubtest.question_count} Soal | {formatMinutesLabel(activeSubtest.duration_sec)}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                INSTRUKSI UMUM
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                {getSubtestInstructionBullets(activeSubtest.subtest_id, activeSubtest.section_code).map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 space-y-2 text-xs sm:text-sm">
              <div className="font-bold text-[var(--accent-text)]">CONTOH ALUR PENGERJAAN:</div>
              <p className="text-[var(--text-primary)] leading-relaxed">
                {activeSubtest.subtest_id === 'pot_tes1_matriks'
                  ? 'Perhatikan perubahan elemen baris demi baris dan kolom demi kolom pada matriks 3x3. Pilih satu dari 6 opsi (A-F) untuk melengkapi bagian sudut kanan bawah.'
                  : activeSubtest.subtest_id === 'pot_tes3_komparasi'
                  ? 'Misal Kolom A: 48 + 19 (=67) dan Kolom B: 63. Klik nilai yang lebih besar (A) secepat mungkin.'
                  : activeSubtest.section_code === 'mansoskul'
                  ? 'Pilih langkah solusi yang paling berintegritas, kolaboratif, dan berdampak nyata bagi organisasi & pelayanan publik.'
                  : activeSubtest.section_code === 'talent_dna'
                  ? 'Pernyataan dibagi ke 3 bagian progress (30 per tahap). Geser persentase 0%-100% lalu tekan Simpan Jawaban.'
                  : 'Timer subtes baru akan mulai berjalan saat Anda menekan tombol Lanjutkan di bawah ini.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[var(--text-muted)]">
                Timer {formatMinutesLabel(activeSubtest.duration_sec)} dimulai saat klik Lanjutkan.
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={startCurrentSubtest}
                className="btn btn-primary w-full sm:w-auto"
              >
                <PlayIcon className="w-4 h-4" />
                {submitting ? 'Memulai Subtes...' : 'Lanjutkan & Mulai Timer'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* VIEW 3: Active Question Stage (Simulasi Ujian, Flash Card, Blitz Sprint, Drill, Review) */}
      {activeQuestion && (mode !== 'simulasi_penuh' || viewPhase === 'ujian') && (
        <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'simulasi_penuh' && (
                <button
                  type="button"
                  onClick={() => setShowInstructions((v) => !v)}
                  className="min-h-[36px] px-3 py-1 rounded-[var(--radius-sm)] bg-[var(--game-gold)] text-[var(--text-on-gold)] text-xs font-bold hover:opacity-95"
                >
                  {showInstructions ? 'Tutup Instruksi' : 'Buka Instruksi'}
                </button>
              )}
              <span
                className={
                  mode === 'flashcard'
                    ? 'hidden sm:inline font-mono-num font-bold text-[var(--text-primary)]'
                    : 'font-mono-num font-bold text-[var(--text-primary)]'
                }
              >
                {mode === 'flashcard'
                  ? subtests.length > 1
                    ? `Subtes ${flashSubNum}/${activeSubtest?.question_count ?? totalQuestions} (Kartu #${flashGlobalNum}/${totalQuestions})`
                    : `Kartu ${flashGlobalNum}/${totalQuestions} (Terjawab ${answeredCount})`
                  : `Soal ${currentIdx + 1} dari ${questions.length}`}
              </span>
              {mode !== 'flashcard' && <span className="text-[var(--text-muted)]">|</span>}
              <span className="font-medium text-[var(--text-secondary)] uppercase tracking-wide text-[11px]">
                {mode === 'flashcard'
                  ? `${SECTION_SHORT_LABELS[activeQuestion.sectionCode] || activeQuestion.sectionCode} - ${activeQuestion.subCategory.replace(/_/g, ' ')}`
                  : activeQuestion.subCategory.replace(/_/g, ' ')}
              </span>
              {mode === 'flashcard' && (
                <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-mono-num text-[11px] font-semibold whitespace-nowrap shrink-0">
                  Tempo {flashCardMaxSec} dtk/soal
                </span>
              )}
              {mode === 'simulasi_penuh' && integrityStatus === 'flagged' ? (
                <button
                  type="button"
                  onClick={() => setShowFlaggedModal(true)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[11px] font-bold text-[var(--status-danger-text)] hover:opacity-90 cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
                >
                  <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[var(--status-danger)]" />
                  Flagged ({violationCount}) - Lihat Alasan
                </button>
              ) : (
                <span
                  title={
                    isFlashPaused
                      ? 'Soal ini sudah terjawab. Timer jeda dan Anda bebas berpindah aplikasi sebelum menekan Kartu Berikutnya.'
                      : mode === 'flashcard'
                      ? 'Jangan berpindah tab atau aplikasi saat sedang menjawab soal. Setelah terjawab, Anda bebas berpindah aplikasi.'
                      : 'Status pengawasan integritas server'
                  }
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      isFlashPaused
                        ? 'bg-[var(--status-success)]'
                        : integrityStatus === 'flagged'
                        ? 'bg-[var(--status-danger)]'
                        : integrityStatus === 'warning'
                        ? 'bg-[var(--status-warning)]'
                        : 'bg-[var(--status-success)]'
                    }`}
                  />
                  {isFlashPaused
                    ? 'Jeda aman (boleh pindah app)'
                    : integrityStatus === 'clean'
                    ? 'Integritas bersih'
                    : `Peringatan ${violationCount}`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {mode === 'simulasi_penuh' && syncingCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-[var(--radius-xs)] border text-[11px] font-mono-num font-semibold whitespace-nowrap shrink-0 ${
                    queueOfflinePaused
                      ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                      : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                  }`}
                >
                  {queueOfflinePaused ? `Antrean offline (${syncingCount})` : `Menyimpan (${syncingCount})`}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] font-mono-num font-bold text-[var(--text-primary)] shadow-[var(--shadow-sm)] whitespace-nowrap shrink-0">
                <AnimatedNumber value={points} suffix=" pts" />
              </span>
              {mode !== 'simulasi_penuh' && (
                <button
                  type="button"
                  onClick={() => setShowInstructions((v) => !v)}
                  className="min-h-[36px] px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] whitespace-nowrap shrink-0"
                >
                  {showInstructions ? 'Tutup Instruksi' : 'Instruksi'}
                </button>
              )}
              <button
                type="button"
                onClick={toggleBookmark}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  activeQuestion.isBookmarked
                    ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <BookmarkIcon className="w-3.5 h-3.5" filled={Boolean(activeQuestion.isBookmarked)} />
                Tandai
              </button>
              {mode !== 'flashcard' && (
                <button
                  type="button"
                  onClick={() => setShowNavGrid((v) => !v)}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-[var(--radius-sm)] text-xs font-bold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    mode === 'simulasi_penuh'
                      ? 'bg-[var(--myasn-blue)] text-white hover:opacity-95'
                      : 'bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {showNavGrid ? 'Tutup Nav' : 'Navigasi'}
                </button>
              )}
            </div>
          </div>

          {showInstructions && activeQuestion && (
            <div className="rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 sm:p-4 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed shadow-[var(--shadow-sm)] feedback-unfold">
              <span className="font-bold text-[var(--accent-text)]">Instruksi Subtes: </span>
              {getSubtestInstructionText(activeQuestion)}
            </div>
          )}

          {showNavGrid && mode !== 'flashcard' && (
            <div className="surface-panel p-4 feedback-unfold">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)] mb-2.5">
                <span>
                  Navigasi Subtes Aktif ({answeredInSub}/{questions.length} terjawab)
                </span>
                <span className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--status-success)]" /> Dijawab
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--status-danger)]" /> Belum
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-12 gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.itemId}
                    type="button"
                    onClick={() => {
                      clearAdvanceTimer();
                      setCurrentIdx(idx);
                      setShowNavGrid(false);
                    }}
                    className={`h-9 rounded-[var(--radius-xs)] text-xs font-mono-num font-bold border transition-colors duration-100 ${
                      idx === currentIdx
                        ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)] ring-2 ring-[var(--accent-primary)]'
                        : q.answered
                        ? 'bg-[var(--status-success)] text-white border-[var(--status-success)]'
                        : 'bg-[var(--status-danger)]/85 text-white border-[var(--status-danger)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="relative">
            <BurstConfetti triggerKey={burstKey} />
            <FloatingScorePop
              triggerKey={scorePop.key}
              points={scorePop.points}
              streak={scorePop.streak}
              isProfile={scorePop.isProfile}
            />

            <section className="surface-panel shadow-[var(--shadow-md)] p-4 sm:p-6 space-y-5 select-none">
              {activeQuestion.svgSpec && (
                <div className="flex justify-center py-1">
                  <FiguralSvg
                    key={activeQuestion.itemId}
                    spec={activeQuestion.svgSpec}
                    className={activeQuestion.svgSpec.kind === 'motif' ? 'w-36 h-36 sm:w-44 sm:h-44' : 'w-full'}
                  />
                </div>
              )}

              <p className="text-base sm:text-[18px] font-semibold text-[var(--text-primary)] leading-[1.6] whitespace-pre-line">
                {activeQuestion.stem}
              </p>

              {activeQuestion.questionType === 'likert_dna' ? (
                <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-4 sm:p-5 select-text">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {mode !== 'flashcard' && questions.length === 90
                        ? `Progres ${Math.min(3, Math.floor(currentIdx / 30) + 1)} / 3 (Pernyataan ${currentIdx + 1} dari 90)`
                        : 'Skala Kesesuaian Talent DNA (0% - 100%)'}
                    </span>
                    <span className="px-3 py-1 rounded-[var(--radius-xs)] bg-[var(--myasn-pink)] text-white font-mono-num font-bold text-sm">
                      {dnaSliderVal}%
                    </span>
                  </div>

                  <div className="space-y-2 pt-1">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={dnaSliderVal}
                      disabled={(mode !== 'simulasi_penuh' && isItemSubmitting) || (mode === 'flashcard' && Boolean(flashFeedback))}
                      onChange={(e) => setDnaSliderVal(Number(e.target.value))}
                      aria-label="Geser slider kesesuaian Talent DNA antara 0 hingga 100 persen"
                      className="w-full h-2.5 accent-[var(--myasn-pink)] cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                      <span>Sangat Tidak Setuju (0%)</span>
                      <span>Netral (50%)</span>
                      <span>Sangat Setuju (100%)</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {[
                      { pct: 0, label: '0%', sub: 'STS' },
                      { pct: 25, label: '25%', sub: 'TS' },
                      { pct: 50, label: '50%', sub: 'Netral' },
                      { pct: 75, label: '75%', sub: 'Setuju' },
                      { pct: 100, label: '100%', sub: 'SS' },
                    ].map((preset) => (
                      <button
                        key={preset.pct}
                        type="button"
                        disabled={(mode !== 'simulasi_penuh' && isItemSubmitting) || (mode === 'flashcard' && Boolean(flashFeedback))}
                        onClick={() => setDnaSliderVal(preset.pct)}
                        className={`py-2 px-1 rounded-[var(--radius-xs)] border text-center cursor-pointer touch-manipulation transition-colors duration-100 ${
                          dnaSliderVal === preset.pct
                            ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)] font-bold'
                            : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-mono-num font-bold">{preset.label}</div>
                        <div className="text-[10px] opacity-80">{preset.sub}</div>
                      </button>
                    ))}
                  </div>

                  {dnaRepeatWarn && (
                    <div role="status" className="rounded-[var(--radius-sm)] bg-[var(--status-warning-soft)] border border-[var(--status-warning-border)] text-[var(--status-warning-text)] px-3 py-2 text-xs font-medium">
                      Perhatian: terdeteksi 5 jawaban beruntun dengan nilai identik. Variasikan persentase jawaban sesuai kondisi nyata agar hasil 45 Talenta akurat.
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--text-muted)]">
                      {activeQuestion.answered ? `Tersimpan: ${activeQuestion.earnedScore ?? dnaSliderVal}%` : 'Geser lalu klik Simpan'}
                    </span>
                    <button
                      type="button"
                      disabled={finishing || (mode !== 'simulasi_penuh' && isItemSubmitting) || (mode === 'flashcard' && Boolean(flashFeedback))}
                      onClick={() => submitAnswer(dnaToBucketKey(dnaSliderVal), dnaSliderVal)}
                      className="btn btn-primary btn-sm touch-manipulation"
                    >
                      {mode !== 'simulasi_penuh' && isItemSubmitting ? 'Menyimpan...' : activeQuestion.answered ? 'Ubah & Simpan' : 'Simpan Jawaban'}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={
                    activeQuestion.options.some((o) => o.svgSpec)
                      ? activeQuestion.options.length === 6
                        ? 'grid grid-cols-2 sm:grid-cols-3 gap-3'
                        : 'grid grid-cols-2 sm:grid-cols-4 gap-3'
                      : activeQuestion.subCategory === 'komparasi_angka' && activeQuestion.options.length === 2
                      ? 'grid grid-cols-2 gap-3 sm:gap-4'
                      : 'grid grid-cols-1 gap-2.5'
                  }
                >
                  {activeQuestion.options.map((opt) => {
                    const isPendingSelected = pendingKeyForActive === opt.key;
                    const isSelected = activeQuestion.selectedDisplayKey === opt.key || isPendingSelected;
                    const isRevealedCorrect =
                      flashFeedback && !flashFeedback.isProfileItem && flashFeedback.correctDisplayKey === opt.key;
                    const isRevealedWrong =
                      flashFeedback && !flashFeedback.isProfileItem && isSelected && !flashFeedback.isCorrect;

                    const optTintVar =
                      opt.key === 'A'
                        ? 'var(--game-opt-a)'
                        : opt.key === 'B'
                        ? 'var(--game-opt-b)'
                        : opt.key === 'C'
                        ? 'var(--game-opt-c)'
                        : opt.key === 'D'
                        ? 'var(--game-opt-d)'
                        : opt.key === 'E'
                        ? 'var(--game-opt-e)'
                        : 'var(--myasn-blue)';

                    let cardStyle =
                      'bg-[var(--surface-card)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:border-[var(--accent-primary)]';
                    let badgeStyle =
                      'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)]';
                    let motionCls = '';

                    if (isRevealedCorrect) {
                      cardStyle =
                        'bg-[var(--status-success-soft)] border-[var(--status-success)] ring-1 ring-[var(--status-success)]';
                      badgeStyle = 'bg-[var(--status-success)] text-white';
                      motionCls = 'option-correct-pop';
                    } else if (isRevealedWrong) {
                      cardStyle =
                        'bg-[var(--status-danger-soft)] border-[var(--status-danger)] ring-1 ring-[var(--status-danger)]';
                      badgeStyle = 'bg-[var(--status-danger)] text-white';
                      motionCls = 'option-wrong-shake';
                    } else if (isSelected) {
                      cardStyle =
                        'bg-[var(--accent-soft)] border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]';
                      badgeStyle = 'bg-[var(--accent-primary)] text-[var(--text-on-accent)]';
                      motionCls = 'option-select-snap';
                    }

                    const hasSvgOpt = Boolean(opt.svgSpec);
                    const isSpeedPair =
                      activeQuestion.subCategory === 'komparasi_angka' && activeQuestion.options.length === 2;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={
                          finishing ||
                          (mode !== 'simulasi_penuh' && isItemSubmitting) ||
                          (mode === 'flashcard' && Boolean(flashFeedback)) ||
                          scorableLockedInPractice
                        }
                        onClick={() => submitAnswer(opt.key)}
                        className={`${
                          hasSvgOpt
                            ? 'min-h-[120px] rounded-[var(--radius-md)] border p-3 sm:p-4 flex flex-col-reverse sm:flex-row items-center justify-center gap-2.5 sm:gap-3.5'
                            : isSpeedPair
                            ? 'min-h-[88px] sm:min-h-[104px] rounded-[var(--radius-md)] border p-4 sm:p-5 flex flex-col items-center justify-center gap-2 text-center'
                            : 'min-h-[54px] rounded-[var(--radius-md)] border p-3.5 sm:px-4 text-left flex items-center gap-3.5'
                        } cursor-pointer touch-manipulation select-none active:bg-[var(--accent-soft)] transition-[background-color,border-color,box-shadow] duration-100 ease-[var(--ease-out)] disabled:cursor-default ${cardStyle} ${motionCls}`}
                      >
                        {hasSvgOpt ? (
                          <>
                            <div className="flex items-center gap-2">
                              <span
                                style={{
                                  color: isRevealedCorrect || isRevealedWrong || isSelected ? '#FFFFFF' : optTintVar,
                                  borderColor:
                                    isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
                                }}
                                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-xs)] flex items-center justify-center shrink-0 ${badgeStyle}`}
                              >
                                <OptionShapeBadge letter={opt.key} className="w-3.5 h-3.5" />
                              </span>
                              <span className="text-xs sm:text-sm font-mono-num font-bold text-[var(--text-primary)]">
                                {opt.key}
                              </span>
                            </div>
                            <div className="flex items-center justify-center w-full">
                              <FiguralSvg spec={opt.svgSpec!} className="w-20 h-20 sm:w-24 sm:h-24" />
                            </div>
                          </>
                        ) : isSpeedPair ? (
                          <>
                            <span
                              style={{
                                color: isRevealedCorrect || isRevealedWrong || isSelected ? '#FFFFFF' : optTintVar,
                                borderColor:
                                  isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
                              }}
                              className={`w-8 h-8 rounded-[var(--radius-xs)] flex items-center justify-center shrink-0 text-xs font-mono-num font-bold ${badgeStyle}`}
                            >
                              {opt.key}
                            </span>
                            <div className="font-mono-num text-lg sm:text-2xl font-bold text-[var(--text-primary)] leading-tight break-words">
                              {opt.text}
                            </div>
                          </>
                        ) : (
                          <>
                            <span
                              style={{
                                color: isRevealedCorrect || isRevealedWrong || isSelected ? '#FFFFFF' : optTintVar,
                                borderColor:
                                  isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
                              }}
                              className={`w-9 h-9 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 ${badgeStyle}`}
                            >
                              <OptionShapeBadge letter={opt.key} className="w-4 h-4" />
                            </span>
                            <div className="flex-1 text-sm sm:text-[15px] font-medium text-[var(--text-primary)] leading-snug">
                              <span className="font-mono-num font-bold mr-2 text-[var(--text-secondary)]">
                                {opt.key}.
                              </span>
                              {opt.text}
                              {isPendingSelected && (
                                <span className="ml-2 inline-block px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-primary)] text-[var(--text-on-accent)] text-[10px] font-bold align-middle">
                                  Menyimpan...
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {flashFeedback && (
                <div
                  className={`rounded-[var(--radius-md)] border p-4 sm:p-5 space-y-3 select-text feedback-unfold ${
                    flashFeedback.isProfileItem
                      ? 'bg-[var(--status-info-soft)] border-[var(--status-info-border)]'
                      : flashFeedback.isCorrect
                      ? 'bg-[var(--status-success-soft)] border-[var(--status-success-border)]'
                      : 'bg-[var(--status-danger-soft)] border-[var(--status-danger-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      {flashFeedback.isProfileItem ? (
                        <span className="text-[var(--status-info-text)]">
                          Preferensi Tersimpan (+{flashFeedback.earnedPoints} pts)
                        </span>
                      ) : flashFeedback.isCorrect ? (
                        <>
                          <CheckCircleIcon className="w-5 h-5 text-[var(--status-success-text)]" />
                          <span className="text-[var(--status-success-text)]">
                            Tepat! +{flashFeedback.earnedPoints} poin (Streak {flashFeedback.streakCurrent}x)
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircleIcon className="w-5 h-5 text-[var(--status-danger-text)]" />
                          <span className="text-[var(--status-danger-text)]">Kurang Tepat</span>
                        </>
                      )}
                    </div>
                    {activeQuestion.questionType === 'sjt' && flashFeedback.maxScore > 1 && (
                      <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-mono-num font-bold text-[var(--text-primary)]">
                        Skor SJT: {flashFeedback.earnedScore} / {flashFeedback.maxScore}
                      </span>
                    )}
                    {activeQuestion.questionType === 'likert_dna' && (
                      <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-mono-num font-bold text-[var(--text-primary)]">
                        Skor Kesesuaian: {flashFeedback.earnedScore}%
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-[var(--surface-card)] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3">
                      <div className="font-semibold text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                        Jawaban Anda
                      </div>
                      <div className="font-semibold text-[var(--text-primary)] mt-1 leading-relaxed">
                        {flashFeedback.selectedDisplayKey}. {flashFeedback.selectedText || '-'}
                      </div>
                    </div>
                    {!flashFeedback.isProfileItem && flashFeedback.correctDisplayKey && (
                      <div className="bg-[var(--surface-card)] rounded-[var(--radius-sm)] border border-[var(--status-success-border)] p-3">
                        <div className="font-semibold text-[11px] uppercase tracking-wide text-[var(--status-success-text)]">
                          Kunci Jawaban Terbaik
                        </div>
                        <div className="font-semibold text-[var(--text-primary)] mt-1 leading-relaxed">
                          {flashFeedback.correctDisplayKey}. {flashFeedback.correctText || '-'}
                        </div>
                      </div>
                    )}
                  </div>

                  {flashFeedback.displayOptionWeights && activeQuestion.questionType === 'sjt' && (
                    <div className="flex flex-wrap gap-1.5 text-xs font-mono-num font-semibold">
                      {Object.entries(flashFeedback.displayOptionWeights).map(([k, w]) => (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        >
                          {k} = Bobot {String(w)}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="bg-[var(--surface-card)] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3.5 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    <span className="font-bold text-[var(--text-primary)]">Pembahasan: </span>
                    {flashFeedback.explanation}
                  </div>

                  {mode === 'flashcard' && (
                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Timer jeda: soal ini sudah terkunci, Anda boleh berpindah ke aplikasi lain atau menekan Akhiri kapan saja sebelum lanjut ke Kartu Berikutnya.
                    </p>
                  )}

                  {/* Inline Quick Advance inside Feedback Card (desktop/tablet; mobile uses sticky bottom bar) */}
                  <div className="hidden sm:flex flex-wrap items-center justify-end gap-2 pt-1">
                    {mode === 'flashcard' ? (
                      <button type="button" disabled={advancingCard} onClick={handleNextCard} className="btn btn-primary btn-sm">
                        {advancingCard ? 'Memuat...' : 'Kartu Berikutnya'} <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    ) : currentIdx < questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                        }}
                        className="btn btn-primary btn-sm"
                      >
                        Soal Berikutnya <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    ) : activeSubtest && activeSubtest.subtest_idx < subtests.length - 1 ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleNextSubtest}
                        className="btn btn-primary btn-sm"
                      >
                        Lanjut Subtes Berikutnya <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={finishing}
                        onClick={handleFinishSession}
                        className="btn btn-primary btn-sm"
                      >
                        {finishing ? 'Menyimpan...' : 'Selesai & Lihat Laporan MyASN'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {/* BKN Simulasi Integrity Flagged Alert Modal */}
      {showFlaggedModal && mode === 'simulasi_penuh' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="flagged-modal-title"
          className="fixed inset-0 z-[75] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--status-danger-border)] shadow-[var(--shadow-modal)] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden modal-dialog">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <IntegrityFlagNotice
                titleId="flagged-modal-title"
                integrityStatus="flagged"
                violationCount={violationCount}
                events={integrityEvents}
              />
            </div>
            <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-subtle)] shrink-0">
              <span className="text-[11px] text-[var(--text-secondary)]">
                Anda tetap dapat menyelesaikan simulasi untuk mendapatkan Rapor MyASN &amp; Pembahasan pribadi.
              </span>
              <button
                type="button"
                onClick={() => setShowFlaggedModal(false)}
                className="btn btn-primary btn-sm shrink-0"
              >
                Saya Mengerti, Lanjutkan Simulasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BKN Simulasi Modal 1: All Questions in Subtest Answered (Slide 12) */}
      {showSubtestDonePrompt && mode === 'simulasi_penuh' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="subtest-done-title"
          className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 text-center space-y-4 modal-dialog">
            <CheckCircleIcon className="w-11 h-11 text-[var(--accent-primary)] mx-auto" />
            <h2 id="subtest-done-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
              Anda telah selesai menjawab semua soal di sub tes ini.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Silakan periksa kembali jawaban Anda menggunakan Navigasi Soal, atau tekan Selesai untuk melanjutkan subtes berikutnya melalui Daftar Tes.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubtestDonePrompt(false)}
                className="btn btn-secondary btn-sm"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubtestDonePrompt(false);
                  setShowSubtestFinalConfirm(true);
                }}
                className="btn btn-primary btn-sm"
              >
                Selesai Subtes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BKN Simulasi Modal 2: Confirm Finishing Subtest -> Back to Daftar Tes */}
      {showSubtestFinalConfirm && mode === 'simulasi_penuh' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="subtest-confirm-title"
          className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 text-center space-y-4 modal-dialog">
            <h2 id="subtest-confirm-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
              Semua Soal Sudah Terjawab!
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Apakah Anda yakin untuk mengunci subtes ini dan melanjutkan ke subtes berikutnya? Subtes yang sudah diselesaikan tidak dapat dibuka kembali.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleNextSubtest}
                className="btn btn-primary btn-sm"
              >
                {submitting ? 'Menyimpan...' : 'Ya, Lanjutkan'}
              </button>
              <button
                type="button"
                onClick={() => setShowSubtestFinalConfirm(false)}
                className="btn btn-secondary btn-sm"
              >
                Tidak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Simulation Early Finish Modal */}
      {showFinishConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-modal-title"
          className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4 modal-dialog">
            <h2 id="finish-modal-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
              Hentikan Simulasi Penuh Lebih Awal?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Pada Simulasi Penuh standar BKN, pembahasan baru terbuka setelah simulasi berakhir. Subtes yang belum Anda kerjakan akan dinilai 0. Lanjutkan mengakhiri sesi?
            </p>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="btn btn-secondary btn-sm"
              >
                Lanjut Kerjakan
              </button>
              <button
                type="button"
                disabled={finishing}
                onClick={() => {
                  setShowFinishConfirm(false);
                  handleFinishSession();
                }}
                className="btn btn-danger btn-sm"
              >
                Ya, Akhiri &amp; Lihat Hasil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Action Bar */}
      {(mode !== 'simulasi_penuh' || viewPhase === 'ujian') && (
        <div
          style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed bottom-0 inset-x-0 z-30 bar-glass backdrop-blur-md border-t border-[var(--border-subtle)] px-4 pt-3"
        >
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            {mode === 'flashcard' ? (
              <>
                <button
                  type="button"
                  onClick={handleFinishSession}
                  disabled={finishing}
                  className="hidden sm:inline-flex btn btn-secondary btn-sm"
                >
                  {finishing ? 'Menyimpan...' : `Akhiri (${answeredCount} soal)`}
                </button>
                <button
                  type="button"
                  disabled={advancingCard || isItemSubmitting}
                  onClick={handleNextCard}
                  className="btn btn-primary btn-sm w-full sm:w-auto"
                >
                  {advancingCard ? 'Memuat...' : flashFeedback ? 'Kartu Berikutnya' : 'Lewati Kartu'}
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </>
            ) : mode === 'simulasi_penuh' ? (
              <>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => {
                      clearAdvanceTimer();
                      setCurrentIdx((i) => Math.max(0, i - 1));
                    }}
                    className="btn btn-secondary btn-sm px-2.5 sm:px-3.5"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipQuestion}
                    className="btn btn-secondary btn-sm px-2.5 sm:px-3.5"
                  >
                    Lewatkan
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {allInSubAnswered ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setShowSubtestFinalConfirm(true)}
                      className="btn btn-primary btn-sm px-2.5 sm:px-3.5"
                    >
                      Selesai Subtes <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  ) : currentIdx < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        clearAdvanceTimer();
                        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                      }}
                      className="btn btn-ink btn-sm px-2.5 sm:px-3.5"
                    >
                      Berikutnya <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="text-[11px] sm:text-xs font-medium text-[var(--text-muted)] text-right">
                      {answeredInSub}/{questions.length} terjawab
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => {
                    setCurrentIdx((i) => Math.max(0, i - 1));
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  Sebelumnya
                </button>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                    }}
                    className="btn btn-ink btn-sm"
                  >
                    Soal Berikutnya
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                ) : activeSubtest && activeSubtest.subtest_idx < subtests.length - 1 ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleNextSubtest}
                    className="btn btn-primary btn-sm"
                  >
                    Lanjut Subtes Berikutnya
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={finishing}
                    onClick={handleFinishSession}
                    className="btn btn-primary btn-sm"
                  >
                    {finishing ? 'Menyimpan...' : 'Selesai & Lihat Laporan MyASN'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
