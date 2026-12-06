import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/PwaContext';
import { apiFetch } from '../lib/api';
import {
  getAllKnownGuestTokens,
  getDeviceGuestToken,
  getGuestTokenForAttempt,
  removeLocalGuestAttempts,
  upsertLocalGuestAttempt,
} from '../lib/guestPersistence';
import { getOfflineAttempt, markOfflineAttemptSynced } from '../lib/offlineStore';
import { syncPendingOfflineAttempts } from '../lib/offlineSync';
import type { MyAsnDetailReport, RiasecProfile, TalentDnaProfile } from '../lib/types';
import {
  classifyReviewStatus,
  matchesStatusFilter,
  resolveCompetencyGroup,
  shortSubtestLabel,
  type ReviewItem,
  type ReviewItemStatus,
  type ReviewStatusFilter,
} from '../lib/reviewTaxonomy';
import { Listbox } from '../components/Listbox';
import {
  JpmGauge,
  NineBoxTalentMatrix,
  RiasecHexagonChart,
  TalentDnaClusterBars,
} from '../components/MyAsnCharts';
import { MyAsnDetailKompetensi } from '../components/MyAsnDetailKompetensi';
import { IntegrityFlagNotice } from '../components/IntegrityNotice';
import { FiguralSvg } from '../components/FiguralSvg';
import { AnimatedNumber, BurstConfetti } from '../components/MotionEffects';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from '../components/Icons';

const MODE_LABELS: Record<string, string> = {
  simulasi_penuh: 'Simulasi Penuh',
  flashcard: 'Flash Card',
  blitz_sprint: 'Blitz Sprint',
  subtes_drill: 'Drill Subtes',
  review_salah: 'Review Salah',
};

const POTENSI_LABELS: Record<string, string> = {
  figural_matriks: 'Matriks Figural 3x3',
  numerik: 'Numerik & Pola Angka',
  komparasi_angka: 'Komparasi Angka Cepat',
  figural_rotasi: 'Figural Rotasi',
  figural_pola: 'Figural Pola',
  verbal: 'Verbal & Logika',
  penalaran: 'Penalaran',
};

export const ResultReportPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { isOnline, syncingResults, syncPendingResults } = usePwa();
  const { attemptId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const adminQueryFlag = searchParams.get('admin') === '1';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingProvisional, setRefreshingProvisional] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'myasn' | 'pembahasan'>('myasn');
  const [selectedSubtestId, setSelectedSubtestId] = useState<string>('all');
  const [selectedCompetencyKey, setSelectedCompetencyKey] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState<number>(30);
  const [approvingAppeal, setApprovingAppeal] = useState(false);
  const [appealMessage, setAppealMessage] = useState('');
  const [claimingGuest, setClaimingGuest] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState('');
  const subtestStripRef = useRef<HTMLDivElement>(null);

  const loadResult = useCallback(() => {
    const qs = adminQueryFlag ? '?review=1&admin=1' : '?review=1';
    apiFetch(`/api/attempts/${attemptId}/result${qs}`)
      .then((res) => {
        setData(res);
        if (!user && res?.isGuest && !res?.isAdminView && res?.attempt && (res.attempt.status === 'completed' || res.attempt.status === 'abandoned')) {
          const a = res.attempt;
          upsertLocalGuestAttempt({
            attemptId: a.id || attemptId,
            guestToken:
              getGuestTokenForAttempt(attemptId) ||
              (!attemptId.startsWith('off_att_') || res.syncedAt ? getDeviceGuestToken() || '' : ''),
            guestName: a.guestName || res.guestName || 'Guest',
            mode: a.mode,
            setId: a.setId ?? null,
            subtestFilter: a.subtestFilter ?? null,
            status: a.status === 'abandoned' ? 'abandoned' : 'completed',
            scoreOverall: a.scoreOverall ?? null,
            pointsTotal: a.pointsTotal ?? 0,
            answeredCount: a.answeredCount ?? 0,
            correctCount: a.correctCount ?? 0,
            totalQuestions: a.totalQuestions ?? 0,
            integrityStatus: a.integrityStatus || 'clean',
            violationCount: a.violationCount || 0,
            finishReason: a.finishReason ?? null,
            expiresAt: a.expiresAt ?? null,
            startedAt: a.startedAt || Date.now(),
            finishedAt: a.finishedAt ?? Date.now(),
          });
        }
      })
      .catch((e) => setError(e.message || 'Gagal memuat laporan hasil'))
      .finally(() => {
        setLoading(false);
        setRefreshingProvisional(false);
      });
  }, [attemptId, adminQueryFlag, user?.id]);

  useEffect(() => {
    setSelectedSubtestId('all');
    setSelectedCompetencyKey('all');
    setStatusFilter('all');
    setVisibleLimit(30);
    loadResult();
  }, [attemptId, loadResult]);

  useEffect(() => {
    const onRefresh = () => loadResult();
    window.addEventListener('proasn:guest-claimed', onRefresh);
    window.addEventListener('proasn:offline-synced', onRefresh);
    return () => {
      window.removeEventListener('proasn:guest-claimed', onRefresh);
      window.removeEventListener('proasn:offline-synced', onRefresh);
    };
  }, [loadResult]);

  interface EnrichedReviewEntry {
    item: ReviewItem;
    globalNum: number;
    subtestId: string;
    subtestTitle: string;
    subtestSortOrder: number;
    compGroup: { key: string; label: string; detailBadge?: string };
    status: ReviewItemStatus;
  }

  const enrichedReview = useMemo<EnrichedReviewEntry[]>(() => {
    const raw: ReviewItem[] = data?.reviewItems || [];
    return raw.map((item, idx) => ({
      item,
      globalNum: idx + 1,
      subtestId: item.subtestId || item.sectionCode || 'umum',
      subtestTitle: item.subtestTitle || item.subCategory.replace(/_/g, ' '),
      subtestSortOrder: typeof item.subtestSortOrder === 'number' ? item.subtestSortOrder : idx,
      compGroup: resolveCompetencyGroup(item),
      status: classifyReviewStatus(item),
    }));
  }, [data?.reviewItems]);

  const subtestTabs = useMemo(() => {
    const map = new Map<
      string,
      { id: string; title: string; shortTitle: string; sortOrder: number; total: number; wrong: number; unanswered: number }
    >();
    for (const entry of enrichedReview) {
      let cur = map.get(entry.subtestId);
      if (!cur) {
        cur = {
          id: entry.subtestId,
          title: entry.subtestTitle,
          shortTitle: shortSubtestLabel(entry.subtestTitle, entry.subtestId),
          sortOrder: entry.subtestSortOrder,
          total: 0,
          wrong: 0,
          unanswered: 0,
        };
        map.set(entry.subtestId, cur);
      }
      cur.total += 1;
      if (entry.status === 'wrong') cur.wrong += 1;
      if (entry.status === 'unanswered') cur.unanswered += 1;
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [enrichedReview]);

  const itemsInSubtest = useMemo(() => {
    if (selectedSubtestId === 'all') return enrichedReview;
    return enrichedReview.filter((e) => e.subtestId === selectedSubtestId);
  }, [enrichedReview, selectedSubtestId]);

  const competencyOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of itemsInSubtest) {
      const prev = counts.get(entry.compGroup.key);
      if (prev) prev.count += 1;
      else counts.set(entry.compGroup.key, { label: entry.compGroup.label, count: 1 });
    }
    return [
      { value: 'all', label: 'Semua Kompetensi / Aspek', meta: `${itemsInSubtest.length} soal` },
      ...Array.from(counts.entries()).map(([k, v]) => ({
        value: k,
        label: v.label,
        meta: `${v.count} soal`,
      })),
    ];
  }, [itemsInSubtest]);

  const itemsInSubAndComp = useMemo(() => {
    if (selectedCompetencyKey === 'all') return itemsInSubtest;
    return itemsInSubtest.filter((e) => e.compGroup.key === selectedCompetencyKey);
  }, [itemsInSubtest, selectedCompetencyKey]);

  const statusCounts = useMemo(() => {
    let wrong = 0;
    let unanswered = 0;
    let correct = 0;
    let profile = 0;
    for (const entry of itemsInSubAndComp) {
      if (entry.status === 'wrong') wrong += 1;
      else if (entry.status === 'unanswered') unanswered += 1;
      else if (entry.status === 'correct') correct += 1;
      else profile += 1;
    }
    return {
      all: itemsInSubAndComp.length,
      wrong,
      unanswered,
      wrong_or_unanswered: wrong + unanswered,
      correct,
      profile,
    };
  }, [itemsInSubAndComp]);

  const filteredItems = useMemo(
    () => itemsInSubAndComp.filter((e) => matchesStatusFilter(e.status, statusFilter)),
    [itemsInSubAndComp, statusFilter]
  );

  const visibleItems = useMemo(() => filteredItems.slice(0, visibleLimit), [filteredItems, visibleLimit]);

  const groupedVisible = useMemo(() => {
    const subMap = new Map<
      string,
      {
        subtestId: string;
        subtestTitle: string;
        subtestSortOrder: number;
        totalInGroup: number;
        compMap: Map<
          string,
          {
            key: string;
            label: string;
            wrongCount: number;
            unansweredCount: number;
            correctCount: number;
            items: EnrichedReviewEntry[];
          }
        >;
      }
    >();

    for (const entry of visibleItems) {
      let sGrp = subMap.get(entry.subtestId);
      if (!sGrp) {
        sGrp = {
          subtestId: entry.subtestId,
          subtestTitle: entry.subtestTitle,
          subtestSortOrder: entry.subtestSortOrder,
          totalInGroup: 0,
          compMap: new Map(),
        };
        subMap.set(entry.subtestId, sGrp);
      }
      sGrp.totalInGroup += 1;

      let cGrp = sGrp.compMap.get(entry.compGroup.key);
      if (!cGrp) {
        cGrp = {
          key: entry.compGroup.key,
          label: entry.compGroup.label,
          wrongCount: 0,
          unansweredCount: 0,
          correctCount: 0,
          items: [],
        };
        sGrp.compMap.set(entry.compGroup.key, cGrp);
      }
      cGrp.items.push(entry);
      if (entry.status === 'wrong') cGrp.wrongCount += 1;
      else if (entry.status === 'unanswered') cGrp.unansweredCount += 1;
      else if (entry.status === 'correct') cGrp.correctCount += 1;
    }

    return Array.from(subMap.values())
      .sort((a, b) => a.subtestSortOrder - b.subtestSortOrder)
      .map((s) => ({
        subtestId: s.subtestId,
        subtestTitle: s.subtestTitle,
        totalInGroup: s.totalInGroup,
        competencies: Array.from(s.compMap.values()),
      }));
  }, [visibleItems]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-sm font-medium text-[var(--text-muted)]">
        Menghitung rapor MyASN...
      </div>
    );
  }

  if (error || !data?.attempt) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="surface-panel p-6 text-center space-y-4">
          <h1 className="font-display text-lg font-bold text-[var(--status-danger-text)]">Laporan Tidak Dapat Diakses</h1>
          <p className="text-sm text-[var(--text-secondary)]">{error || 'Sesi tidak ditemukan'}</p>
          <Link to="/AsesmenProASN" className="btn btn-ink btn-sm">
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  const att = data.attempt;
  const modeLabel = MODE_LABELS[att.mode] || att.mode.replace('_', ' ');
  const isGuest: boolean = data.isGuest;
  const isAdminView: boolean = Boolean(data.isAdminView);
  const isProvisional: boolean = Boolean(data.isProvisional || att.status === 'active');
  const isArchived: boolean = Boolean(data.isArchived || att.status === 'abandoned');
  const adminOwnerMeta = data.adminOwnerMeta as {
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
  } | null;
  const isOffline: boolean = Boolean(data.isOffline || attemptId.startsWith('off_att_'));
  const detail = att.detail as MyAsnDetailReport | null;
  const riasec = att.riasec as RiasecProfile | null;
  const talentDna = att.talentDna as TalentDnaProfile | null;
  const reviewItems: any[] = data.reviewItems || [];

  const handleQuickApproveAppeal = async () => {
    setApprovingAppeal(true);
    setAppealMessage('');
    try {
      const res = await apiFetch<{ ok: boolean; xpAdded?: number }>(`/api/admin/attempts/${attemptId}/approve-appeal`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Banding disetujui dari inspeksi detail rapor' }),
      });
      setAppealMessage(
        res.xpAdded
          ? `Banding disetujui (+${res.xpAdded} XP dikreditkan).`
          : 'Banding disetujui. Status integritas kini Clean dan hasil tampil di Papan Peringkat.'
      );
      loadResult();
    } catch (err: any) {
      setAppealMessage(err.message || 'Gagal menyetujui banding');
    } finally {
      setApprovingAppeal(false);
    }
  };

  const handleDirectClaimGuestResult = async () => {
    if (!user) return;
    setClaimingGuest(true);
    setClaimFeedback('');
    try {
      if (isOffline) {
        const localRow = await getOfflineAttempt(attemptId);
        if (localRow && !localRow.synced_at) {
          const synced = await syncPendingOfflineAttempts({
            includeGuestOffline: true,
            onlyAttemptIds: [attemptId],
            currentUserId: user.id,
          });
          if (synced.syncedIds.includes(attemptId)) {
            removeLocalGuestAttempts([attemptId]);
            await refreshUser().catch(() => {});
            window.dispatchEvent(new CustomEvent('proasn:guest-claimed', { detail: { claimedIds: [attemptId] } }));
            setClaimFeedback(`Berhasil disinkronkan ke akun @${user.username} dan masuk Leaderboard Akun Login.`);
            loadResult();
          } else {
            setClaimFeedback(
              synced.error ||
                (synced.offline
                  ? 'Perangkat sedang offline. Hubungkan internet untuk memindahkan hasil offline ke akun.'
                  : 'Gagal memindahkan hasil offline ke akun.')
            );
          }
          return;
        }
      }
      const tokens = getAllKnownGuestTokens();
      const singleTok = getGuestTokenForAttempt(attemptId);
      const guestTokens = Array.from(new Set([...(singleTok ? [singleTok] : []), ...tokens]));
      const res = await apiFetch<{ claimedIds: string[]; xpAdded: number }>('/api/attempts/guest-claim', {
        method: 'POST',
        body: JSON.stringify({ attemptIds: [attemptId], guestTokens }),
      });
      if ((res.claimedIds || []).length > 0) {
        if (attemptId.startsWith('off_att_')) {
          await markOfflineAttemptSynced(attemptId, Date.now(), { userId: user.id, syncedAsGuest: false });
        }
        removeLocalGuestAttempts(res.claimedIds);
        await refreshUser().catch(() => {});
        window.dispatchEvent(new CustomEvent('proasn:guest-claimed', { detail: { claimedIds: res.claimedIds } }));
        setClaimFeedback(
          `Hasil berhasil dipindahkan ke akun @${user.username}${res.xpAdded ? ` (+${res.xpAdded} XP)` : ''} dan tampil di Leaderboard Akun Login.`
        );
        loadResult();
      } else {
        setClaimFeedback('Sesi ini tidak dapat diklaim otomatis atau sudah dimiliki akun.');
      }
    } catch (err: any) {
      setClaimFeedback(err?.message || 'Gagal memindahkan hasil ke akun login.');
    } finally {
      setClaimingGuest(false);
    }
  };

  const nextReturnPath = `/AsesmenProASN/hasil/${attemptId}`;

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  return (
    <div className={containerCls}>
      {isAdminView && adminOwnerMeta && (
        <div
          role="region"
          aria-label="Banner Inspeksi Superadmin"
          className="surface-panel border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
                Inspeksi Superadmin
              </span>
              {isProvisional && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
                  Rapor Sementara (Aktif)
                </span>
              )}
              {isArchived && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-secondary)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
                  Diarsipkan (Kosong)
                </span>
              )}
              <span className="font-bold text-[var(--text-primary)] truncate">{adminOwnerMeta.name}</span>
              {adminOwnerMeta.username ? (
                <span className="font-mono-num text-[var(--accent-text)]">@{adminOwnerMeta.username}</span>
              ) : (
                <span className="font-mono-num text-[var(--text-secondary)]">
                  Guest{adminOwnerMeta.guestTokenPrefix ? ` (${adminOwnerMeta.guestTokenPrefix})` : ''}
                </span>
              )}
              {adminOwnerMeta.instansi && (
                <span className="text-[var(--text-secondary)] truncate">- {adminOwnerMeta.instansi}</span>
              )}
            </div>
            {isProvisional && (
              <p className="text-xs text-[var(--text-secondary)]">
                Mode pratinjau read-only terhadap sesi yang masih berjalan. Tidak menghentikan atau mengubah sesi peserta.
              </p>
            )}
            {isArchived && (
              <p className="text-xs text-[var(--text-secondary)]">
                Sesi latihan ini melewati batas waktu dengan 0 jawaban dan diarsipkan otomatis. Kunci &amp; pembahasan soal tetap tersedia.
              </p>
            )}
            {att.appealApprovedAt && (
              <p className="text-xs text-[var(--status-success-text)] font-medium">
                Banding disetujui oleh @{att.appealApprovedBy || 'superadmin'}
                {att.appealNote ? ` - Catatan: ${att.appealNote}` : ''}
              </p>
            )}
            {appealMessage && (
              <p className="text-xs font-semibold text-[var(--accent-text)]">{appealMessage}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isProvisional && (
              <button
                type="button"
                disabled={refreshingProvisional}
                onClick={() => {
                  setRefreshingProvisional(true);
                  loadResult();
                }}
                className="btn btn-warning btn-sm whitespace-nowrap"
              >
                <RefreshCwIcon className={`w-3.5 h-3.5 ${refreshingProvisional ? 'animate-spin' : ''}`} />
                <span>{refreshingProvisional ? 'Memuat...' : 'Muat Ulang Progres'}</span>
              </button>
            )}
            {att.integrityStatus === 'flagged' && (
              <button
                type="button"
                disabled={approvingAppeal}
                onClick={handleQuickApproveAppeal}
                className="btn btn-primary btn-sm whitespace-nowrap"
              >
                {approvingAppeal ? 'Memproses...' : 'Loloskan Banding (Clean)'}
              </button>
            )}
            <Link to="/AsesmenProASN/admin" className="btn btn-secondary btn-sm whitespace-nowrap">
              Kembali ke Panel Superadmin
            </Link>
          </div>
        </div>
      )}

      <header className="relative surface-panel p-5 sm:p-6 space-y-4">
        <BurstConfetti
          triggerKey={!isProvisional && !isArchived && att.scoreOverall !== null && att.scoreOverall >= 70 ? 1 : 0}
          variant="victory"
        />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] uppercase tracking-wide whitespace-nowrap shrink-0">
                {modeLabel}
              </span>
              {isProvisional && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
                  Sementara - Sesi Aktif
                </span>
              )}
              {isArchived && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
                  Diarsipkan
                </span>
              )}
              {att.setId && (
                <>
                  <span>|</span>
                  <span className="font-mono-num uppercase">{att.setId}</span>
                </>
              )}
              <span>|</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Integritas: {att.integrityStatus}
              </span>
            </div>

            <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
              {isProvisional
                ? 'Laporan Hasil Asesmen ProASN (Sementara)'
                : isArchived
                ? 'Arsip Sesi Latihan ProASN (Diarsipkan)'
                : 'Laporan Hasil Asesmen ProASN'}
            </h1>

            <p className="text-sm text-[var(--text-secondary)] font-mono-num">
              Terjawab {att.answeredCount} / {att.totalQuestions} butir - Benar/Optimal {att.correctCount} - Total {att.pointsTotal} pts
            </p>
          </div>

          <div className="surface-subtle px-5 py-3.5 flex items-center gap-4 shrink-0">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {isProvisional ? 'Skor Sementara' : isArchived ? 'Skor Arsip' : 'Skor ProASN'}
              </div>
              <div className="text-3xl font-extrabold font-mono-num text-[var(--accent-text)] mt-0.5">
                {att.scoreOverall !== null ? <AnimatedNumber value={Math.round(att.scoreOverall)} suffix="%" durationMs={650} /> : 'Profil'}
              </div>
            </div>
          </div>
        </div>

        {isProvisional && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--status-warning-text)] leading-relaxed"
          >
            <span className="font-bold">Status Sementara (Belum Selesai):</span>{' '}
            Peserta masih mengerjakan sesi ini ({att.answeredCount} dari {att.totalQuestions} butir terjawab). Skor rapor dan pembahasan di bawah bersifat sementara (read-only) dan dapat berubah sampai peserta menekan Akhiri atau batas waktu spare berakhir.
          </div>
        )}

        {isArchived && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-3 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed"
          >
            <span className="font-bold text-[var(--text-primary)]">Sesi Diarsipkan (Kosong Expired):</span>{' '}
            Sesi latihan ini melewati batas waktu spare/idle tanpa ada jawaban tersimpan sehingga diarsipkan otomatis dan tidak masuk Leaderboard maupun kredit XP. {isAdminView ? 'Superadmin' : 'Anda'} tetap dapat meninjau paket soal serta pembahasannya di tab Pembahasan Soal.
          </div>
        )}

        {claimFeedback && !isGuest && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--status-success-border)] bg-[var(--status-success-soft)] px-4 py-3 text-xs sm:text-sm font-semibold text-[var(--status-success-text)]"
          >
            {claimFeedback}
          </div>
        )}

        {att.finishReason === 'auto_expired' && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--status-info-border)] bg-[var(--status-info-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--status-info-text)] leading-relaxed"
          >
            <span className="font-bold">Sesi Diakhiri Otomatis:</span>{' '}
            {att.mode === 'simulasi_penuh'
              ? 'Batas waktu spare 3 jam sejak memilih paket simulasi telah terlewati tanpa tombol Akhiri. Seluruh jawaban tersimpan telah dinilai otomatis dan hasilnya langsung dapat dilihat oleh Anda maupun Superadmin.'
              : 'Batas waktu spare/idle sesi latihan ini telah terlewati tanpa tombol Akhiri, sehingga jawaban tersimpan otomatis dinilai dan disimpan sebagai hasil akhir.'}
          </div>
        )}

        {isOffline && !isGuest && (
          <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-3 text-xs sm:text-sm">
            {data.syncedAt ? (
              <span className="text-[var(--accent-text)] font-medium block">
                Hasil latihan offline ini sudah otomatis tersinkronisasi ke Profil MyASN &amp; Leaderboard akun Anda.
              </span>
            ) : (
              <div className="rounded-[var(--radius-md)] border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-[var(--status-warning-text)]">
                    Mode Offline - Sinkronisasi Tertunda
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {isOnline
                      ? 'Sesi dikerjakan di Mode Offline dan siap diunggah ke akun & Leaderboard Anda.'
                      : 'Sesi dikerjakan di Mode Offline. Hasil akan otomatis diunggah ke akun & Leaderboard saat perangkat kembali online.'}
                  </p>
                </div>
                {isOnline && (
                  <button
                    type="button"
                    disabled={syncingResults}
                    onClick={() => void syncPendingResults().then(() => loadResult())}
                    className="btn btn-secondary btn-sm shrink-0"
                  >
                    <RefreshCwIcon className={`w-3.5 h-3.5 ${syncingResults ? 'animate-spin' : ''}`} />
                    <span>{syncingResults ? 'Mengunggah...' : 'Unggah Sekarang'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {isGuest && !isAdminView && !isArchived && !isProvisional && (
          <div className="pt-3.5 border-t border-[var(--border-subtle)]">
            <div className="rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--accent-text)]">
                  <span>
                    {isOffline
                      ? `Simpan Hasil ${modeLabel} Offline & Masuk Leaderboard Akun Login`
                      : 'Saran: Login untuk Menyimpan Hasil & Peringkat Akun'}
                  </span>
                  {att.guestName && (
                    <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--text-primary)]">
                      {att.guestName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isOffline
                    ? data.syncedAt
                      ? `Hasil ${modeLabel} offline ini sudah tersimpan di server sebagai Guest (tampil di Leaderboard Guest). Silakan login agar hasil & pembahasan dapat dipindahkan ke Profil MyASN atas nama akun Anda (bukan Guest).`
                      : `Hasil ${modeLabel} ini masih tersimpan di perangkat (Mode Guest Offline) dan akan otomatis dicadangkan ke database Guest saat online. Silakan login agar hasil & pembahasan masuk ke Profil MyASN dan Leaderboard Akun Login atas nama Anda.`
                    : `Hasil ${modeLabel} Anda saat ini hanya tersimpan sementara di browser/perangkat ini (Mode Guest). Silakan login atau daftar agar hasil test & pembahasan dapat dilihat kembali kapan saja di Profil MyASN, serta masuk ke Leaderboard Akun Login atas nama Anda (bukan Guest).`}
                </p>
                {claimFeedback && <p className="text-xs font-semibold text-[var(--accent-text)]">{claimFeedback}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {user ? (
                  <button
                    type="button"
                    disabled={claimingGuest}
                    onClick={handleDirectClaimGuestResult}
                    className="btn btn-primary btn-sm"
                  >
                    {claimingGuest ? 'Memindahkan...' : `Pindahkan ke Akun @${user.username}`}
                  </button>
                ) : (
                  <>
                    <Link
                      to={`/AsesmenProASN/login?next=${encodeURIComponent(nextReturnPath)}`}
                      className="btn btn-primary btn-sm"
                    >
                      Login &amp; Simpan Hasil
                    </Link>
                    <Link
                      to={`/AsesmenProASN/register?next=${encodeURIComponent(nextReturnPath)}`}
                      className="btn btn-secondary btn-sm"
                    >
                      Daftar Akun Gratis
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {att.integrityStatus === 'flagged' ? (
          <IntegrityFlagNotice
            integrityStatus={att.integrityStatus}
            violationCount={att.violationCount || 0}
            events={att.integrityEvents || []}
            isGuest={isGuest}
          />
        ) : !isGuest && !isProvisional && !isArchived && att.scoreOverall === null ? (
          <div className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
            <span className="font-semibold text-[var(--text-primary)]">Catatan Papan Peringkat:</span> Sesi ini hanya memuat instrumen profil non-skor (Tripatha Karier / Talent DNA), sehingga tidak masuk Papan Peringkat bernilai namun tetap tercatat di Profil MyASN dan Profil Publik Anda.
          </div>
        ) : null}
      </header>

      <div role="tablist" aria-label="Tampilan laporan hasil" className="segmented-track grid grid-cols-2 w-full sm:w-fit sm:inline-flex">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'myasn'}
          onClick={() => setTab('myasn')}
          className="segmented-tab"
        >
          Rapor Profil MyASN
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pembahasan'}
          onClick={() => setTab('pembahasan')}
          className="segmented-tab"
        >
          Pembahasan Soal ({reviewItems.length})
        </button>
      </div>

      {tab === 'myasn' ? (
        <div className="space-y-5 enter-panel">
          {detail?.bknSummary && (
            <section aria-label="Ringkasan Capaian Layar Akhir ProASN" className="surface-panel p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  Ringkasan Capaian (Skala Layar Akhir ProASN BKN)
                </h2>
                <span className="text-xs text-[var(--text-muted)]">Integrasi MyASN dalam 2x24 jam pada tes resmi</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Tes Potensi</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.potensiScale40 !== null ? `${detail.bknSummary.potensiScale40} / 40` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.potensiCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Mansoskul</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.mansoskulScale36 !== null ? `${detail.bknSummary.mansoskulScale36} / 36` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.mansoskulCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Literasi Digital</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.litdigScale12 !== null ? `${detail.bknSummary.litdigScale12} / 12` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.litdigCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Tripatha Karir ASN</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {riasec ? riasec.hollandCode : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Kode Dominan R/I/A/S/E/C
                  </div>
                </div>
                <div className="col-span-2 lg:col-span-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Hasil Talent DNA</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {talentDna ? `${talentDna.totalTalentsMeasured} Talenta` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    10 Teratas | 5 Terbawah
                  </div>
                </div>
              </div>
            </section>
          )}

          {detail && (
            <MyAsnDetailKompetensi
              detail={detail}
              riasec={riasec}
              activityTitle={`Profiling Talenta ProASN - ${(att.setId || modeLabel).toUpperCase()}`}
              yearLabel={att.finishedAt ? String(new Date(att.finishedAt).getFullYear()) : '2026'}
              jpmPercent={att.jpmPercent}
            />
          )}

          {att.scoreOverall !== null && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 surface-panel p-5 flex flex-col gap-4">
                <JpmGauge percent={att.jpmPercent} category={att.jpmCategory} />
                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] pt-3.5 border-t border-[var(--border-subtle)] text-center">
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Potensi</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scorePotensi !== null ? `${att.scorePotensi}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Mansoskul</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scoreMansoskul !== null ? `${att.scoreMansoskul}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Lit. Digital</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scoreLiterasi !== null ? `${att.scoreLiterasi}%` : '-'}
                    </div>
                  </div>
                </div>
                {detail?.potensiPsychogram?.some((p) => p.count > 0) && (
                  <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Psikogram Potensi (Skala 1 - 5)
                    </div>
                    {detail.potensiPsychogram
                      .filter((p) => p.count > 0)
                      .map((p) => (
                        <div key={p.key} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-[var(--text-secondary)]">
                              {POTENSI_LABELS[p.key] || p.key.replace('_', ' ')}
                            </span>
                            <span className="font-mono-num text-[var(--text-primary)]">
                              {p.scale5} / 5 ({p.pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent-primary)] rounded-full"
                              style={{ width: `${Math.min(100, p.pct ?? 0)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 surface-panel p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Pemetaan 9 Kotak Manajemen Talenta
                  </h2>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Skema Manajemen Talenta BKN</span>
                </div>
                <NineBoxTalentMatrix
                  activeBox={att.nineBoxPos}
                  scorePotensi={att.scorePotensi}
                  scoreMansoskul={att.scoreMansoskul}
                  scoreOverall={att.scoreOverall}
                />
              </div>
            </div>
          )}

          {(riasec || talentDna) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {riasec && (
                <div className="lg:col-span-6 surface-panel p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Tripatha Karier & RIASEC
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-mono-num font-bold whitespace-nowrap shrink-0">
                      Kode: {riasec.hollandCode}
                    </span>
                  </div>
                  <RiasecHexagonChart riasec={riasec} />
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {riasec.topDimensions.map((d) => (
                      <div key={d.code} className="py-2 text-xs">
                        <div className="font-bold text-[var(--text-primary)]">
                          {d.code} - {d.name} ({d.pct}%)
                        </div>
                        <p className="text-[var(--text-secondary)] mt-0.5">{d.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {talentDna && (
                <div className="lg:col-span-6 surface-panel p-5 space-y-4">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Talent DNA ({talentDna.totalTalentsMeasured} Bakat Terukur)
                  </h2>
                  <TalentDnaClusterBars talentDna={talentDna} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <div>
                      <div className="text-xs font-bold text-[var(--status-success-text)] mb-1.5">
                        Top 10 Talenta Dominan
                      </div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {talentDna.top10.map((t, i) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="text-[var(--text-primary)] truncate">
                              {i + 1}. {t.label}
                            </span>
                            <span className="font-mono-num font-bold text-[var(--status-success-text)] shrink-0">
                              {t.score}%
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--status-warning-text)] mb-1.5">
                        Bottom 5 Area Rentan
                      </div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {talentDna.bottom5.map((t, i) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="text-[var(--text-primary)] truncate">
                              {i + 1}. {t.label}
                            </span>
                            <span className="font-mono-num font-bold text-[var(--status-warning-text)] shrink-0">
                              {t.score}%
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 w-full enter-panel">
          {reviewItems.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              Belum ada butir soal yang tercatat pada sesi ini.
            </div>
          ) : (
            <>
              {/* Filter Bar: Subtes + Kompetensi + Status Jawaban */}
              <div className="surface-panel p-4 sm:p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--text-primary)]">
                      Pembahasan per Subtes &amp; Kompetensi
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">
                      Menampilkan {filteredItems.length} dari {enrichedReview.length} butir
                    </span>
                  </div>

                  {subtestTabs.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Geser subtes ke kiri"
                        onClick={() => subtestStripRef.current?.scrollBy({ left: -220, behavior: 'smooth' })}
                        className="hidden sm:inline-flex w-8 h-8 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center shrink-0"
                      >
                        <ChevronLeftIcon className="w-4 h-4" />
                      </button>
                      <div ref={subtestStripRef} className="flex gap-1.5 overflow-x-auto pb-1 snap-x flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubtestId('all');
                            setSelectedCompetencyKey('all');
                            setVisibleLimit(30);
                          }}
                          className={`snap-start min-h-[36px] px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border shrink-0 transition-colors duration-150 ${
                            selectedSubtestId === 'all'
                              ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)]'
                              : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          Semua Subtes ({enrichedReview.length})
                        </button>
                        {subtestTabs.map((st) => {
                          const active = selectedSubtestId === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                setSelectedSubtestId(st.id);
                                setSelectedCompetencyKey('all');
                                setVisibleLimit(30);
                              }}
                              className={`snap-start min-h-[36px] px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border shrink-0 transition-colors duration-150 ${
                                active
                                  ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)]'
                                  : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {st.shortTitle} ({st.total})
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        aria-label="Geser subtes ke kanan"
                        onClick={() => subtestStripRef.current?.scrollBy({ left: 220, behavior: 'smooth' })}
                        className="hidden sm:inline-flex w-8 h-8 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center shrink-0"
                      >
                        <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4">
                    <Listbox
                      id="review-competency"
                      label="Filter Kompetensi / Aspek"
                      value={selectedCompetencyKey}
                      options={competencyOptions}
                      onChange={(nextVal) => {
                        setSelectedCompetencyKey(nextVal);
                        setVisibleLimit(30);
                      }}
                    />
                  </div>

                  <div className="md:col-span-8 space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      Filter Status Jawaban
                    </div>
                    <div role="group" aria-label="Filter status jawaban" className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: `Semua (${statusCounts.all})`, tone: 'ink' },
                          { id: 'wrong', label: `Salah (${statusCounts.wrong})`, tone: 'danger' },
                          { id: 'unanswered', label: `Belum Dijawab (${statusCounts.unanswered})`, tone: 'warning' },
                          {
                            id: 'wrong_or_unanswered',
                            label: `Salah & Belum Dijawab (${statusCounts.wrong_or_unanswered})`,
                            tone: 'accent',
                          },
                          { id: 'correct', label: `Benar (${statusCounts.correct})`, tone: 'success' },
                        ] as const
                      ).map((opt) => {
                        const isActive = statusFilter === opt.id;
                        let activeCls =
                          'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)]';
                        if (opt.tone === 'danger') {
                          activeCls =
                            'bg-[var(--status-danger)] text-white border-[var(--status-danger)]';
                        } else if (opt.tone === 'warning') {
                          activeCls =
                            'bg-[var(--status-warning)] text-[var(--text-on-gold)] border-[var(--status-warning)]';
                        } else if (opt.tone === 'accent') {
                          activeCls =
                            'bg-[var(--accent-primary)] text-[var(--text-on-accent)] border-[var(--accent-primary)]';
                        } else if (opt.tone === 'success') {
                          activeCls =
                            'bg-[var(--status-success)] text-white border-[var(--status-success)]';
                        }
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => {
                              setStatusFilter(opt.id);
                              setVisibleLimit(30);
                            }}
                            className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border transition-colors duration-150 ${
                              isActive
                                ? activeCls
                                : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="surface-panel p-8 text-center space-y-3">
                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                    Tidak ada soal yang cocok dengan kombinasi filter subtes, kompetensi, dan status jawaban yang dipilih.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubtestId('all');
                      setSelectedCompetencyKey('all');
                      setStatusFilter('all');
                      setVisibleLimit(30);
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    Reset Filter Pembahasan
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {groupedVisible.map((sGroup) => (
                    <section key={sGroup.subtestId} className="space-y-3.5">
                      <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                          {sGroup.subtestTitle}
                        </h2>
                        <span className="text-xs font-mono-num font-semibold text-[var(--accent-text)]">
                          {sGroup.totalInGroup} butir ditampilkan
                        </span>
                      </div>

                      {sGroup.competencies.map((cGroup) => (
                        <div key={`${sGroup.subtestId}:${cGroup.key}`} className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--myasn-blue-text)]">
                              Kompetensi / Aspek: {cGroup.label} ({cGroup.items.length} soal)
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[var(--text-muted)]">
                              {cGroup.wrongCount > 0 && (
                                <span className="text-[var(--status-danger-text)] font-semibold">
                                  {cGroup.wrongCount} salah
                                </span>
                              )}
                              {cGroup.unansweredCount > 0 && (
                                <span className="text-[var(--status-warning-text)] font-semibold">
                                  {cGroup.unansweredCount} belum dijawab
                                </span>
                              )}
                              {cGroup.correctCount > 0 && (
                                <span className="text-[var(--status-success-text)] font-semibold">
                                  {cGroup.correctCount} benar
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-3">
                            {cGroup.items.map(({ item: it, globalNum, compGroup, status }) => (
                              <article
                                key={it.questionId + '_' + globalNum}
                                className="surface-panel p-4 sm:p-5 space-y-3"
                              >
                                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono-num font-bold text-[var(--text-primary)]">
                                      #{globalNum}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                                      {compGroup.label}
                                    </span>
                                    {compGroup.detailBadge && (
                                      <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue-soft)] text-[11px] font-semibold text-[var(--myasn-blue-text)]">
                                        {compGroup.detailBadge}
                                      </span>
                                    )}
                                  </div>

                                  {status === 'unanswered' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-warning-soft)] border border-[var(--status-warning-border)] text-[var(--status-warning-text)] font-semibold whitespace-nowrap shrink-0">
                                      <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                                      Belum Dijawab{it.correctDisplayKey ? ` | Kunci: ${it.correctDisplayKey}` : ''}
                                    </span>
                                  ) : status === 'profile' ? (
                                    <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-info-soft)] text-[var(--status-info-text)] font-semibold whitespace-nowrap shrink-0">
                                      {it.questionType === 'likert_dna'
                                        ? `Skor Kesesuaian: ${it.earnedScore}%`
                                        : `Pilihan Anda: ${it.selectedDisplayKey || '-'}`}
                                    </span>
                                  ) : status === 'correct' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-success-soft)] text-[var(--status-success-text)] font-semibold whitespace-nowrap shrink-0">
                                      <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" /> Benar ({it.selectedDisplayKey})
                                      {it.questionType === 'sjt' && it.maxScore > 1
                                        ? ` - Skor ${it.earnedScore}/${it.maxScore}`
                                        : ''}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] font-semibold whitespace-nowrap shrink-0">
                                      <XCircleIcon className="w-3.5 h-3.5 shrink-0" /> Anda: {it.selectedDisplayKey || '-'}
                                      {it.correctDisplayKey ? ` | Kunci: ${it.correctDisplayKey}` : ''}
                                      {it.questionType === 'sjt' && it.maxScore > 1
                                        ? ` - Skor ${it.earnedScore}/${it.maxScore}`
                                        : ''}
                                    </span>
                                  )}
                                </div>

                                {it.svgSpec && (
                                  <FiguralSvg
                                    spec={it.svgSpec}
                                    className={it.svgSpec.kind === 'motif' ? 'w-32 h-32' : 'w-full max-w-lg'}
                                  />
                                )}

                                <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                                  {it.stem}
                                </p>

                                <div
                                  className={
                                    it.options.some((o: any) => o.svgSpec)
                                      ? it.options.length === 6
                                        ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs'
                                        : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs'
                                      : 'grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs'
                                  }
                                >
                                  {it.options.map((o: any) => {
                                    const weight = it.displayOptionWeights?.[o.key];
                                    return (
                                      <div
                                        key={o.key}
                                        className={`p-2.5 rounded-[var(--radius-sm)] border flex items-start justify-between gap-2 ${
                                          o.key === it.correctDisplayKey
                                            ? 'bg-[var(--status-success-soft)] border-[var(--status-success-border)] font-semibold text-[var(--text-primary)]'
                                            : o.key === it.selectedDisplayKey
                                            ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)] font-semibold text-[var(--text-primary)]'
                                            : 'bg-[var(--surface-page)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        <div className="flex-1 min-w-0">
                                          {o.svgSpec ? (
                                            <div className="flex flex-col items-center gap-1">
                                              <FiguralSvg spec={o.svgSpec} className="w-20 h-20" />
                                              <span className="font-mono-num">{o.key}</span>
                                            </div>
                                          ) : (
                                            <span>
                                              <strong className="font-mono-num mr-1">{o.key}.</strong>
                                              {o.text}
                                            </span>
                                          )}
                                        </div>
                                        {weight !== undefined && weight !== '-' && it.questionType === 'sjt' && (
                                          <span className="text-[11px] font-mono-num text-[var(--text-muted)] shrink-0">
                                            Bobot {String(weight)}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="pt-2.5 border-t border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                                  <span className="font-bold text-[var(--text-primary)]">Pembahasan: </span>
                                  {it.explanation}
                                </div>
                              </article>
                            ))}
                          </div>
                        </div>
                      ))}
                    </section>
                  ))}

                  {filteredItems.length > visibleLimit && (
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((v) => v + 30)}
                        className="btn btn-secondary btn-sm"
                      >
                        Tampilkan 30 Soal Berikutnya (sisa {filteredItems.length - visibleLimit})
                      </button>
                      {filteredItems.length - visibleLimit <= 90 && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(filteredItems.length)}
                          className="btn btn-ink btn-sm"
                        >
                          Tampilkan Semua ({filteredItems.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
