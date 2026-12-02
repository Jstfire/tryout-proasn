import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch, formatDurationClock, formatMinutesLabel, getStoredNonce } from '../lib/api';
import { soundEngine } from '../lib/sound';
import { useExamIntegrity } from '../lib/anticheat';
import type { ActiveQuestion } from '../lib/types';
import { FiguralSvg } from '../components/FiguralSvg';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { AnimatedNumber, BurstConfetti, FloatingScorePop, TimerRing } from '../components/MotionEffects';
import {
  AlertTriangleIcon,
  BookmarkIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  OptionShapeBadge,
  VolumeIcon,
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
  status: string;
  started_at: number | null;
  deadline_at: number | null;
}

interface FlashFeedback {
  isCorrect: boolean;
  isProfileItem: boolean;
  selectedDisplayKey: string;
  selectedText: string | null;
  correctDisplayKey: string | null;
  correctText: string | null;
  earnedScore: number;
  maxScore: number;
  displayOptionWeights: Record<string, number | string> | null;
  earnedPoints: number;
  streakCurrent: number;
  explanation: string;
}

export const ExamArenaPage: React.FC = () => {
  const { attemptId = '' } = useParams();
  const nav = useNavigate();
  const attemptNonce = useMemo(() => getStoredNonce(attemptId), [attemptId]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<string>('simulasi_penuh');
  const [subtests, setSubtests] = useState<SubtestState[]>([]);
  const [activeSubtest, setActiveSubtest] = useState<SubtestState | null>(null);
  const [questions, setQuestions] = useState<ActiveQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [currentCard, setCurrentCard] = useState<ActiveQuestion | null>(null);
  const [flashFeedback, setFlashFeedback] = useState<FlashFeedback | null>(null);

  const [answeredCount, setAnsweredCount] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [streak, setStreak] = useState(0);
  const [points, setPoints] = useState(0);
  const [integrityStatus, setIntegrityStatus] = useState('clean');
  const [violationCount, setViolationCount] = useState(0);
  const [integrityBanner, setIntegrityBanner] = useState('');

  const [remainingSec, setRemainingSec] = useState(0);
  const [serverSkewMs, setServerSkewMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [dnaSliderVal, setDnaSliderVal] = useState(50);
  const [dnaRepeatWarn, setDnaRepeatWarn] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [transitionMsg, setTransitionMsg] = useState('');
  const [navDirection, setNavDirection] = useState<'next' | 'prev' | 'deal'>('deal');
  const [burstKey, setBurstKey] = useState(0);
  const [scorePop, setScorePop] = useState<{ key: number; points: number; streak: number; isProfile: boolean }>({
    key: 0,
    points: 0,
    streak: 0,
    isProfile: false,
  });

  const lastSubIdxRef = useRef<number | null>(null);
  const cardStartMsRef = useRef<number>(Date.now());
  const autoAdvanceLockRef = useRef(false);
  const recentDnaValsRef = useRef<number[]>([]);

  const loadState = useCallback(async () => {
    if (!attemptId) return;
    try {
      const res = await apiFetch<any>(`/api/attempts/${attemptId}/state`, {
        attemptNonce,
      });
      if (res.status === 'completed') {
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }

      setMode(res.mode);
      setSubtests(res.subtests || []);
      setActiveSubtest(res.activeSubtest || null);
      setAnsweredCount(res.answeredCount || 0);
      setTotalQuestions(res.totalQuestions || 0);
      setStreak(res.streakCurrent || 0);
      setPoints(res.pointsTotal || 0);
      setIntegrityStatus(res.integrityStatus || 'clean');
      setViolationCount(res.violationCount || 0);

      const skew = (res.serverNow || Date.now()) - Date.now();
      setServerSkewMs(skew);
      const estNow = Date.now() + skew;
      if (res.mode === 'flashcard' && res.currentCard?.expiresAt) {
        setRemainingSec(Math.max(0, Math.ceil((res.currentCard.expiresAt - estNow) / 1000)));
      } else if (res.activeSubtest?.deadline_at) {
        setRemainingSec(Math.max(0, Math.ceil((res.activeSubtest.deadline_at - estNow) / 1000)));
      }

      if (res.activeSubtest && lastSubIdxRef.current !== null && lastSubIdxRef.current !== res.activeSubtest.subtest_idx) {
        soundEngine.playSubtestSwitch();
        setTransitionMsg(`Berpindah ke Subtes ${res.activeSubtest.subtest_idx + 1}: ${res.activeSubtest.title}`);
        setCurrentIdx(0);
        setTimeout(() => setTransitionMsg(''), 4000);
      }
      if (res.activeSubtest) {
        lastSubIdxRef.current = res.activeSubtest.subtest_idx;
      }

      if (res.mode === 'flashcard') {
        setNavDirection('deal');
        setCurrentCard(res.currentCard || null);
        setFlashFeedback(null);
        cardStartMsRef.current = Date.now();
      } else {
        setNavDirection('next');
        setQuestions(res.questions || []);
        setCurrentIdx((prev) => Math.min(prev, Math.max(0, (res.questions || []).length - 1)));
      }
      autoAdvanceLockRef.current = false;
      setError('');
    } catch (e: any) {
      setError(e.message || 'Gagal memuat ruang tryout');
    } finally {
      setLoading(false);
    }
  }, [attemptId, attemptNonce, nav]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleViolation = useCallback((cnt: number, status: string, msg: string) => {
    setViolationCount(cnt);
    setIntegrityStatus(status);
    setIntegrityBanner(`${msg} (Peringatan #${cnt})`);
    setTimeout(() => setIntegrityBanner(''), 5000);
  }, []);

  useExamIntegrity({
    attemptId,
    attemptNonce,
    enabled: !loading && !finishing && !error,
    onViolation: handleViolation,
  });

  const handleNextCard = useCallback(async () => {
    try {
      const res = await apiFetch<{ completed: boolean }>(`/api/attempts/${attemptId}/next-card`, {
        method: 'POST',
        attemptNonce,
      });
      if (res.completed) {
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal memuat kartu berikutnya');
    }
  }, [attemptId, attemptNonce, nav, loadState]);

  useEffect(() => {
    const timer = setInterval(() => {
      const estServerNow = Date.now() + serverSkewMs;
      if (mode === 'flashcard') {
        if (!currentCard?.expiresAt || flashFeedback) {
          return;
        }
        const rem = Math.max(0, Math.ceil((currentCard.expiresAt - estServerNow) / 1000));
        setRemainingSec(rem);
        if (rem <= 0 && !autoAdvanceLockRef.current) {
          autoAdvanceLockRef.current = true;
          handleNextCard();
        }
      } else if (activeSubtest?.deadline_at) {
        const rem = Math.max(0, Math.ceil((activeSubtest.deadline_at - estServerNow) / 1000));
        setRemainingSec(rem);
        if (rem <= 0 && !autoAdvanceLockRef.current) {
          autoAdvanceLockRef.current = true;
          loadState();
        }
      }
    }, 250);
    return () => clearInterval(timer);
  }, [mode, currentCard?.expiresAt, activeSubtest?.deadline_at, serverSkewMs, flashFeedback, loadState, handleNextCard]);

  const activeQuestion: ActiveQuestion | null = mode === 'flashcard' ? currentCard : questions[currentIdx] ?? null;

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

  const getSubtestInstructionText = (q: ActiveQuestion | null): string => {
    if (!q) return '';
    if (q.subCategory === 'figural_matriks') {
      return 'Perhatikan pola perubahan tiap baris dan kolom pada matriks 3x3, lalu pilih satu dari enam potongan gambar (A-F) yang paling tepat melengkapi sudut kanan bawah (?).';
    }
    if (q.subCategory === 'komparasi_angka') {
      return 'Bandingkan nilai kolom A dan kolom B secara cepat tanpa alat bantu hitung, lalu pilih nilai yang lebih besar.';
    }
    if (q.subCategory === 'figural_rotasi' || q.subCategory === 'figural_pola') {
      return 'Amati orientasi, arah putaran, cerminan, atau aturan deret pada gambar acuan lalu pilih satu gambar yang paling tepat.';
    }
    if (q.sectionCode === 'mansoskul') {
      return 'Baca situasi kerja ASN secara saksama, lalu pilih satu dari tiga alternatif tindakan terbaik (berbobot 1-3) sesuai standar perilaku ASN.';
    }
    if (q.sectionCode === 'literasi_digital') {
      return 'Pilih tindakan paling tepat terkait kecakapan, budaya, etika, dan keamanan digital ASN serta pelindungan data pribadi.';
    }
    if (q.questionType === 'riasec_pair') {
      return 'Pilih secara jujur apakah pernyataan aktivitas, keterampilan, bidang tugas, atau karakteristik tersebut sesuai dengan diri Anda.';
    }
    if (q.questionType === 'likert_dna') {
      return 'Geser slider antara Sangat Tidak Setuju (0%) sampai Sangat Setuju (100%) sesuai kondisi nyata diri Anda, lalu klik Simpan. Variasikan jawaban agar pemetaan 45 Talenta akurat.';
    }
    return 'Baca pertanyaan dengan cermat dan pilih satu jawaban yang paling tepat sebelum waktu subtes berakhir.';
  };

  const submitAnswer = useCallback(
    async (displayKey: string, sliderValue?: number) => {
      if (!activeQuestion || submitting) return;
      if (mode === 'flashcard' && flashFeedback) return;
      setSubmitting(true);
      soundEngine.playClick();
      const responseMs = Math.max(0, Date.now() - cardStartMsRef.current);

      try {
        const res = await apiFetch<any>(`/api/attempts/${attemptId}/answer`, {
          method: 'POST',
          attemptNonce,
          body: JSON.stringify({
            itemId: activeQuestion.itemId,
            selectedDisplayKey: displayKey,
            ...(sliderValue !== undefined ? { sliderValue } : {}),
            responseMs,
          }),
        });

        if (activeQuestion.questionType === 'likert_dna' && sliderValue !== undefined) {
          const hist = [...recentDnaValsRef.current, sliderValue].slice(-5);
          recentDnaValsRef.current = hist;
          setDnaRepeatWarn(hist.length >= 5 && hist.every((v) => v === sliderValue));
        }

        if (mode === 'flashcard') {
          setCurrentCard((prev) =>
            prev
              ? {
                  ...prev,
                  selectedDisplayKey: displayKey,
                  earnedScore: sliderValue ?? res.earnedScore ?? prev.earnedScore,
                  answered: true,
                }
              : prev
          );
          setFlashFeedback({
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
          });
          setStreak(res.streakCurrent || 0);
          setPoints((p) => p + (res.earnedPoints || 0));
          setAnsweredCount((c) => c + 1);
          if (res.isProfileItem || res.isCorrect) {
            soundEngine.playCorrect(res.streakCurrent || 1);
            setBurstKey((k) => k + 1);
            setScorePop((prev) => ({
              key: prev.key + 1,
              points: res.earnedPoints || 0,
              streak: res.streakCurrent || 0,
              isProfile: Boolean(res.isProfileItem),
            }));
          } else {
            soundEngine.playWrong();
          }
        } else if (mode === 'simulasi_penuh') {
          setQuestions((prev) =>
            prev.map((q) =>
              q.itemId === activeQuestion.itemId
                ? { ...q, selectedDisplayKey: displayKey, earnedScore: sliderValue ?? q.earnedScore, answered: true }
                : q
            )
          );
          if (!activeQuestion.answered) {
            setAnsweredCount((c) => c + 1);
          }
          if (currentIdx < questions.length - 1) {
            setNavDirection('next');
            setTimeout(() => setCurrentIdx((i) => Math.min(i + 1, questions.length - 1)), 220);
          }
        } else {
          setQuestions((prev) =>
            prev.map((q) =>
              q.itemId === activeQuestion.itemId
                ? { ...q, selectedDisplayKey: displayKey, earnedScore: sliderValue ?? res.earnedScore ?? q.earnedScore, answered: true }
                : q
            )
          );
          setFlashFeedback({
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
          });
          setStreak(res.streakCurrent || 0);
          setPoints((p) => p + (res.earnedPoints || 0));
          if (!activeQuestion.answered) setAnsweredCount((c) => c + 1);
          if (res.isProfileItem || res.isCorrect) {
            soundEngine.playCorrect(res.streakCurrent || 1);
            setBurstKey((k) => k + 1);
            setScorePop((prev) => ({
              key: prev.key + 1,
              points: res.earnedPoints || 0,
              streak: res.streakCurrent || 0,
              isProfile: Boolean(res.isProfileItem),
            }));
          } else {
            soundEngine.playWrong();
          }
        }
      } catch (e: any) {
        if (e.code === 'SUBTEST_EXPIRED' || e.code === 'QUESTION_EXPIRED') {
          await loadState();
        } else {
          setError(e.message || 'Gagal mengirim jawaban');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [activeQuestion, submitting, mode, flashFeedback, attemptId, attemptNonce, currentIdx, questions.length, loadState]
  );

  const handleNextSubtest = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ completed: boolean }>(`/api/attempts/${attemptId}/next-subtest`, {
        method: 'POST',
        attemptNonce,
      });
      if (res.completed) {
        soundEngine.playVictory();
        nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
        return;
      }
      setFlashFeedback(null);
      await loadState();
    } catch (e: any) {
      setError(e.message || 'Gagal berpindah subtes');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishSession = async () => {
    setFinishing(true);
    try {
      await apiFetch(`/api/attempts/${attemptId}/finish`, {
        method: 'POST',
        attemptNonce,
      });
      soundEngine.playVictory();
      nav(`/AsesmenProASN/hasil/${attemptId}`, { replace: true });
    } catch (e: any) {
      setError(e.message || 'Gagal mengakhiri sesi');
      setFinishing(false);
    }
  };

  const toggleBookmark = async () => {
    if (!activeQuestion) return;
    try {
      const res = await apiFetch<{ isBookmarked: boolean }>(`/api/attempts/${attemptId}/bookmark`, {
        method: 'POST',
        attemptNonce,
        body: JSON.stringify({ questionId: activeQuestion.questionId }),
      });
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
      if (e.key === 'Escape' && showFinishConfirm) {
        setShowFinishConfirm(false);
        return;
      }
      if (!activeQuestion || loading || finishing || showFinishConfirm) return;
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
      if (mapped && activeQuestion.options.some((o) => o.key === mapped)) {
        if (mode === 'simulasi_penuh' || !flashFeedback) {
          submitAnswer(mapped);
        }
      } else if (e.key === 'Enter') {
        if (mode === 'flashcard' && flashFeedback) {
          handleNextCard();
        } else if (mode !== 'flashcard' && currentIdx < questions.length - 1) {
          setNavDirection('next');
          setFlashFeedback(null);
          setCurrentIdx((i) => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeQuestion, loading, finishing, showFinishConfirm, mode, flashFeedback, submitAnswer, handleNextCard, currentIdx, questions.length]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <div className="text-center space-y-3">
          <BrandMark className="w-10 h-10 mx-auto" variant="color" />
          <div className="font-display font-bold text-[var(--text-primary)] text-lg">
            Menyiapkan Ruang Arena
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Mengacak opsi jawaban dan menyinkronkan timer server...
          </p>
        </div>
      </div>
    );
  }

  if (error && !activeQuestion) {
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

  const isUrgent = remainingSec <= (mode === 'flashcard' ? 5 : 45);
  const subtestProgressPct =
    mode === 'flashcard'
      ? Math.min(100, Math.round(((currentCard?.itemOrder ?? 0) + 1) / Math.max(1, totalQuestions) * 100))
      : Math.round(((currentIdx + 1) / Math.max(1, questions.length)) * 100);

  return (
    <div className="min-h-[100dvh] bg-arena-canvas pb-28 overflow-x-clip">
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
                ? `#${(currentCard?.itemOrder ?? 0) + 1}`
                : `S${(activeSubtest?.subtest_idx ?? 0) + 1}/${subtests.length}`}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              {activeSubtest?.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {mode !== 'simulasi_penuh' && streak >= 2 && (
              <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full bg-[var(--game-gold-soft)] border border-[var(--game-gold)] text-[var(--status-warning-text)] text-xs font-mono-num font-extrabold streak-flame-dance">
                <FlameIcon className="w-3.5 h-3.5" /> {streak}x
              </div>
            )}

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] font-mono-num font-bold text-sm border ${
                isUrgent
                  ? 'bg-[var(--status-danger-soft)] border-[var(--status-danger-border)] text-[var(--status-danger-text)] timer-urgent-pulse'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              <TimerRing
                seconds={remainingSec}
                maxSeconds={mode === 'flashcard' ? 20 : activeSubtest?.duration_sec || 600}
                urgent={isUrgent}
              />
              <span>{mode === 'flashcard' ? `${remainingSec}s` : formatDurationClock(remainingSec)}</span>
            </div>

            <ThemeToggle className="hidden sm:inline-flex" />

            <button
              type="button"
              aria-label={muted ? 'Aktifkan suara' : 'Matikan suara'}
              onClick={() => setMuted(soundEngine.toggleMute())}
              className="w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] flex items-center justify-center transition-colors duration-150"
            >
              <VolumeIcon className="w-4 h-4" muted={muted} />
            </button>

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

        {mode === 'simulasi_penuh' && subtests.length > 1 && (
          <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-2 flex items-center gap-1 overflow-x-auto">
            {subtests.map((st) => (
              <span
                key={st.subtest_idx}
                title={`${st.title} (${formatMinutesLabel(st.duration_sec)})`}
                className={`px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-mono-num font-semibold shrink-0 transition-colors duration-150 ${
                  st.status === 'active'
                    ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                    : st.status === 'completed' || st.status === 'expired'
                    ? 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                    : 'bg-transparent text-[var(--text-muted)] border border-[var(--border-subtle)]'
                }`}
              >
                S{st.subtest_idx + 1}
              </span>
            ))}
          </div>
        )}

        <div className="h-[3px] bg-[var(--surface-subtle)] w-full overflow-hidden">
          <div
            className="h-full progress-shimmer transition-[width] duration-300 ease-[var(--ease-out)]"
            style={{ width: `${subtestProgressPct}%` }}
          />
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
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
      </div>

      {activeQuestion && (
        <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-num font-bold text-[var(--text-primary)]">
                {mode === 'flashcard'
                  ? `Kartu ${(currentCard?.itemOrder ?? 0) + 1} (Terjawab ${answeredCount})`
                  : `Soal ${currentIdx + 1} dari ${questions.length}`}
              </span>
              <span className="text-[var(--text-muted)]">|</span>
              <span className="font-medium text-[var(--text-secondary)] uppercase tracking-wide text-[11px]">
                {activeQuestion.subCategory.replace('_', ' ')}
              </span>
              <span
                title="Status pengawasan integritas server"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    integrityStatus === 'flagged'
                      ? 'bg-[var(--status-danger)]'
                      : integrityStatus === 'warning'
                      ? 'bg-[var(--status-warning)]'
                      : 'bg-[var(--status-success)]'
                  }`}
                />
                {integrityStatus === 'clean' ? 'Integritas bersih' : `Peringatan ${violationCount}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] font-mono-num font-bold text-[var(--text-primary)] shadow-[var(--shadow-sm)]">
                <AnimatedNumber value={points} suffix=" pts" />
              </span>
              <button
                type="button"
                onClick={() => setShowInstructions((v) => !v)}
                className="min-h-[36px] px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                {showInstructions ? 'Tutup Instruksi' : 'Buka Instruksi'}
              </button>
              <button
                type="button"
                onClick={toggleBookmark}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border text-xs font-semibold transition-colors duration-150 ${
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
                  className="min-h-[36px] px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  {showNavGrid ? 'Tutup Daftar' : 'Daftar Soal'}
                </button>
              )}
            </div>
          </div>

          {showInstructions && activeQuestion && (
            <div className="rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 sm:p-4 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed shadow-[var(--shadow-sm)]">
              <span className="font-bold text-[var(--accent-text)]">Instruksi Subtes: </span>
              {getSubtestInstructionText(activeQuestion)}
            </div>
          )}

          {showNavGrid && mode !== 'flashcard' && (
            <div className="surface-panel p-4 feedback-unfold">
              <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2.5">
                Navigasi Subtes Aktif ({questions.filter((q) => q.answered).length}/{questions.length} terjawab)
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-12 gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.itemId}
                    type="button"
                    onClick={() => {
                      setNavDirection(idx >= currentIdx ? 'next' : 'prev');
                      setCurrentIdx(idx);
                      setFlashFeedback(null);
                      setShowNavGrid(false);
                    }}
                    className={`h-9 rounded-[var(--radius-xs)] text-xs font-mono-num font-bold border transition-colors duration-100 ${
                      idx === currentIdx
                        ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)]'
                        : q.answered
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]'
                        : 'bg-[var(--surface-page)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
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

            <section
              key={activeQuestion.itemId}
              className={`surface-panel shadow-[var(--shadow-md)] p-4 sm:p-6 space-y-5 select-none ${
                mode === 'flashcard'
                  ? 'flashcard-deal-in'
                  : navDirection === 'prev'
                  ? 'question-slide-prev'
                  : 'question-slide-next'
              }`}
            >
              {activeQuestion.svgSpec && (
                <div className="flex justify-center py-1">
                  <FiguralSvg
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
                      disabled={submitting || (mode === 'flashcard' && Boolean(flashFeedback))}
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
                        disabled={submitting || (mode === 'flashcard' && Boolean(flashFeedback))}
                        onClick={() => setDnaSliderVal(preset.pct)}
                        className={`py-2 px-1 rounded-[var(--radius-xs)] border text-center transition-colors duration-150 ${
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
                      disabled={submitting || (mode === 'flashcard' && Boolean(flashFeedback))}
                      onClick={() => submitAnswer(dnaToBucketKey(dnaSliderVal), dnaSliderVal)}
                      className="btn btn-primary btn-sm"
                    >
                      {submitting ? 'Menyimpan...' : activeQuestion.answered ? 'Ubah & Simpan' : 'Simpan Jawaban'}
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
                {activeQuestion.options.map((opt, optIdx) => {
                  const isSelected = activeQuestion.selectedDisplayKey === opt.key;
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
                    'bg-[var(--surface-card)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] card-lift';
                  let badgeStyle = 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)]';
                  let motionCls = 'option-cascade-in';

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
                  const isSpeedPair = activeQuestion.subCategory === 'komparasi_angka' && activeQuestion.options.length === 2;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={submitting || (mode === 'flashcard' && Boolean(flashFeedback))}
                      onClick={() => submitAnswer(opt.key)}
                      style={{ '--stagger-i': optIdx } as React.CSSProperties}
                      className={`${
                        hasSvgOpt
                          ? 'min-h-[120px] rounded-[var(--radius-md)] border p-3 sm:p-4 flex flex-col-reverse sm:flex-row items-center justify-center gap-2.5 sm:gap-3.5'
                          : isSpeedPair
                          ? 'min-h-[88px] sm:min-h-[104px] rounded-[var(--radius-md)] border p-4 sm:p-5 flex flex-col items-center justify-center gap-2 text-center'
                          : 'min-h-[54px] rounded-[var(--radius-md)] border p-3.5 sm:px-4 text-left flex items-center gap-3.5'
                      } active:scale-[0.985] transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[var(--ease-out)] disabled:cursor-default ${cardStyle} ${motionCls}`}
                    >
                      {hasSvgOpt ? (
                        <>
                          <div className="flex items-center gap-2">
                            <span
                              style={{
                                color: isRevealedCorrect || isRevealedWrong || isSelected ? '#FFFFFF' : optTintVar,
                                borderColor: isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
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
                              borderColor: isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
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
                              borderColor: isRevealedCorrect || isRevealedWrong || isSelected ? 'transparent' : optTintVar,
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
              </div>
            )}
            </section>
          </div>
        </main>
      )}

      {showFinishConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-modal-title"
          className="fixed inset-0 z-50 bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4 modal-dialog">
            <h2 id="finish-modal-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
              Akhiri Simulasi Penuh Sekarang?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Pada Simulasi Penuh, pembahasan baru terbuka setelah simulasi selesai dikerjakan. Subtes yang belum Anda kerjakan akan dinilai 0. Lanjutkan mengakhiri sesi?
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
                Ya, Akhiri & Lihat Hasil
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
        className="fixed bottom-0 inset-x-0 z-30 bar-glass backdrop-blur-md border-t border-[var(--border-subtle)] px-4 pt-3"
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          {mode === 'flashcard' ? (
            <>
              <button
                type="button"
                onClick={handleFinishSession}
                disabled={finishing}
                className="btn btn-secondary btn-sm"
              >
                Akhiri ({answeredCount} soal)
              </button>
              <button
                type="button"
                onClick={handleNextCard}
                className="btn btn-primary btn-sm"
              >
                {flashFeedback ? 'Kartu Berikutnya' : 'Lewati Kartu'}
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => {
                  setNavDirection('prev');
                  setFlashFeedback(null);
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
                    setNavDirection('next');
                    setFlashFeedback(null);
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
                  Selesai & Lihat Laporan MyASN
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
