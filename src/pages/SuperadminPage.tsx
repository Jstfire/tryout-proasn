import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { IntegrityEventItem } from '../lib/types';
import { UserAvatar } from '../components/PresetAvatars';
import { describeIntegrityEvent } from '../components/IntegrityNotice';
import { Listbox } from '../components/Listbox';
import { Checkbox } from '../components/Checkbox';
import { PaginationBar, paginateSlice } from '../components/PaginationBar';
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  CheckCircleIcon,
  KeyIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  TrashIcon,
  UsersIcon,
} from '../components/Icons';

type AdminTab = 'results' | 'appeals' | 'guest-assign' | 'users';
type AppealSubFilter = 'flagged' | 'warning' | 'all_issues' | 'approved';
type SortDir = 'asc' | 'desc';

type ResultSortKey =
  | 'time'
  | 'started'
  | 'score'
  | 'jpm'
  | 'points'
  | 'answered'
  | 'correct'
  | 'violations'
  | 'owner'
  | 'mode';

type AppealSortKey = 'time' | 'violations' | 'score' | 'points' | 'answered' | 'appeal_time' | 'owner';

type GuestSortKey = 'time' | 'started' | 'score' | 'points' | 'answered' | 'correct' | 'name' | 'mode' | 'status';

type UserSortKey =
  | 'xp'
  | 'best_sim'
  | 'streak'
  | 'completed'
  | 'total_att'
  | 'flagged'
  | 'last_active'
  | 'created'
  | 'name'
  | 'username'
  | 'email'
  | 'instansi'
  | 'role';

type DetailAttemptSortKey = 'time' | 'score' | 'points' | 'violations';

interface AdminOverviewSummary {
  totalUsers: number;
  superadminCount: number;
  disabledUsersCount: number;
  totalAttempts: number;
  completedAttempts: number;
  flaggedCount: number;
  warningCount: number;
  appealsApprovedCount: number;
  unclaimedGuestCount: number;
  unclaimedGuestCompletedCount: number;
}

interface AdminUserRow {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarType: string;
  avatarValue: string;
  instansi: string;
  jabatan: string;
  jenjangTarget: string;
  bio: string;
  xp: number;
  streakBest: number;
  role: 'user' | 'superadmin';
  isDisabled: boolean;
  isRootSuperadmin: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  totalAttempts: number;
  completedAttempts: number;
  simulasiCount: number;
  bestSimScore: number | null;
  flaggedCount: number;
  lastActivityAt: number | null;
  createdAt: number;
  updatedAt?: number;
}

interface AdminAttemptRow {
  id: string;
  userId: string | null;
  ownerType: 'user' | 'guest';
  ownerName: string;
  ownerUsername: string | null;
  ownerInstansi: string | null;
  guestName: string | null;
  guestPublicId?: string | null;
  guestTokenPrefix: string | null;
  mode: string;
  setId: string | null;
  subtestFilter: string | null;
  status: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  streakBest: number;
  pointsTotal: number;
  scoreOverall: number | null;
  scorePotensi: number | null;
  scoreMansoskul: number | null;
  scoreLiterasi: number | null;
  jpmPercent: number | null;
  jpmCategory: string | null;
  nineBoxPos: number | null;
  violationCount: number;
  integrityStatus: 'clean' | 'warning' | 'flagged' | string;
  integrityEvents: IntegrityEventItem[];
  appealApprovedAt: number | null;
  appealApprovedBy: string | null;
  appealNote: string | null;
  previousIntegrityStatus: string | null;
  assignedByAdmin: string | null;
  assignedAt: number | null;
  xpCreditedAt: number | null;
  finishReason?: string | null;
  expiresAt?: number | null;
  startedAt: number;
  finishedAt: number | null;
}

const MODE_LABELS: Record<string, string> = {
  simulasi_penuh: 'Simulasi Penuh',
  flashcard: 'Flash Card',
  blitz_sprint: 'Blitz Sprint',
  subtes_drill: 'Drill Subtes',
  review_salah: 'Review Salah',
};

const JENJANG_OPTIONS = [
  'Pelaksana / Terampil',
  'Ahli Pertama',
  'Ahli Muda',
  'Ahli Madya',
  'JPT Pratama',
] as const;

function formatTs(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return '-';
  try {
    return new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

function formatModePacket(a: AdminAttemptRow): string {
  const modeLabel = MODE_LABELS[a.mode] || a.mode;
  if (a.setId) return `${modeLabel} (${a.setId.toUpperCase()})`;
  if (a.subtestFilter) return `${modeLabel} (${a.subtestFilter})`;
  return modeLabel;
}

function formatAttemptStatusLabel(status: string): string {
  if (status === 'completed') return 'Selesai';
  if (status === 'abandoned') return 'Diarsipkan';
  return 'Aktif';
}

function AttemptReportLink({
  attemptId,
  status,
  variant = 'default',
  fullWidth = false,
  onClick,
}: {
  attemptId: string;
  status: string;
  variant?: 'default' | 'compact' | 'detail';
  fullWidth?: boolean;
  onClick?: () => void;
}) {
  const isCompleted = status === 'completed';
  const isAbandoned = status === 'abandoned';
  const colorClass = isCompleted
    ? variant === 'compact'
      ? 'btn-secondary'
      : 'btn-primary'
    : isAbandoned
    ? 'btn-muted'
    : 'btn-warning';
  const label = isCompleted
    ? variant === 'detail'
      ? 'Buka Rapor & Pembahasan'
      : variant === 'compact'
      ? 'Lihat Rapor'
      : 'Detail Rapor'
    : isAbandoned
    ? variant === 'detail'
      ? 'Buka Rapor Arsip'
      : 'Rapor Arsip'
    : variant === 'detail'
    ? 'Buka Rapor Sementara'
    : 'Rapor Sementara';

  return (
    <Link
      to={`/AsesmenProASN/hasil/${attemptId}?admin=1`}
      onClick={onClick}
      className={`btn ${colorClass} btn-sm whitespace-nowrap shrink-0 ${fullWidth ? 'flex-1' : ''}`}
    >
      {label}
    </Link>
  );
}

function compareNullableNum(a: number | null | undefined, b: number | null | undefined, dir: SortDir): number {
  const aValid = typeof a === 'number' && Number.isFinite(a);
  const bValid = typeof b === 'number' && Number.isFinite(b);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return dir === 'asc' ? (a as number) - (b as number) : (b as number) - (a as number);
}

function compareText(a: string | null | undefined, b: string | null | undefined, dir: SortDir): number {
  const cmp = (a || '').localeCompare(b || '', 'id', { sensitivity: 'base' });
  return dir === 'asc' ? cmp : -cmp;
}

function SortControl<T extends string>({
  id,
  label,
  options,
  sortBy,
  sortDir,
  onChangeSortBy,
  onToggleDir,
}: {
  id: string;
  label: string;
  options: Array<{ value: T; label: string }>;
  sortBy: T;
  sortDir: SortDir;
  onChangeSortBy: (val: T) => void;
  onToggleDir: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <Listbox
        id={id}
        size="sm"
        prefix="Urut:"
        ariaLabel={label}
        value={sortBy}
        options={options}
        onChange={(val) => onChangeSortBy(val as T)}
        className="flex-1 min-w-0"
      />
      <button
        type="button"
        onClick={onToggleDir}
        aria-label={`Ubah arah urutan (${sortDir === 'asc' ? 'Naik ke Turun' : 'Turun ke Naik'})`}
        title={sortDir === 'asc' ? 'Urutan Naik (A-Z / Kecil-Besar)' : 'Urutan Turun (Terbaru / Terbesar)'}
        className="btn btn-secondary btn-sm px-2.5 shrink-0 font-mono-num whitespace-nowrap"
      >
        {sortDir === 'asc' ? <ArrowUpIcon className="w-3.5 h-3.5" /> : <ArrowDownIcon className="w-3.5 h-3.5" />}
        <span>{sortDir === 'asc' ? 'Naik' : 'Turun'}</span>
      </button>
    </div>
  );
}

function SortTh({
  label,
  active,
  dir,
  onClick,
  className = '',
  align = 'left',
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  return (
    <th className={`font-semibold ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 uppercase tracking-wider whitespace-nowrap hover:text-[var(--text-primary)] transition-colors ${
          active ? 'text-[var(--accent-text)] font-bold' : 'text-[var(--text-muted)]'
        }`}
      >
        <span>{label}</span>
        {active ? (
          dir === 'asc' ? (
            <ArrowUpIcon className="w-3 h-3 shrink-0" />
          ) : (
            <ArrowDownIcon className="w-3 h-3 shrink-0" />
          )
        ) : (
          <ArrowUpDownIcon className="w-3 h-3 opacity-50 shrink-0" />
        )}
      </button>
    </th>
  );
}

function IntegrityPill({ status, violationCount, appealApproved }: { status: string; violationCount: number; appealApproved: boolean }) {
  if (status === 'flagged') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] text-[11px] font-bold leading-none whitespace-nowrap shrink-0">
        <AlertTriangleIcon className="w-3 h-3 shrink-0" />
        Flagged ({violationCount})
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] text-[11px] font-bold leading-none whitespace-nowrap shrink-0">
        Warning ({violationCount})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] border border-[var(--status-success-border)] bg-[var(--status-success-soft)] text-[var(--status-success-text)] text-[11px] font-bold leading-none whitespace-nowrap shrink-0">
      <CheckCircleIcon className="w-3 h-3 shrink-0" />
      {appealApproved ? 'Clean (Banding)' : 'Clean'}
    </span>
  );
}

export const SuperadminPage: React.FC = () => {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const isSuperadminUser = Boolean(user && user.role === 'superadmin');

  const [activeTab, setActiveTab] = useState<AdminTab>('results');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [summary, setSummary] = useState<AdminOverviewSummary | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [attempts, setAttempts] = useState<AdminAttemptRow[]>([]);

  // Results filters & sort
  const [resultQuery, setResultQuery] = useState('');
  const [resultOwnerFilter, setResultOwnerFilter] = useState<'all' | 'user' | 'guest'>('all');
  const [resultModeFilter, setResultModeFilter] = useState('all');
  const [resultSetFilter, setResultSetFilter] = useState('all');
  const [resultIntegrityFilter, setResultIntegrityFilter] = useState('all');
  const [resultStatusFilter, setResultStatusFilter] = useState<'all' | 'completed' | 'active' | 'abandoned'>('all');
  const [resultUserFilterId, setResultUserFilterId] = useState<string>('');
  const [resultSortBy, setResultSortBy] = useState<ResultSortKey>('time');
  const [resultSortDir, setResultSortDir] = useState<SortDir>('desc');
  const [resultsPage, setResultsPage] = useState(1);
  const [resultsPageSize, setResultsPageSize] = useState(20);

  // Appeals state, filters & sort
  const [appealSubFilter, setAppealSubFilter] = useState<AppealSubFilter>('flagged');
  const [appealSearch, setAppealSearch] = useState('');
  const [appealOwnerFilter, setAppealOwnerFilter] = useState<'all' | 'user' | 'guest'>('all');
  const [appealModeFilter, setAppealModeFilter] = useState('all');
  const [appealStatusFilter, setAppealStatusFilter] = useState<'all' | 'completed' | 'active'>('all');
  const [appealSortBy, setAppealSortBy] = useState<AppealSortKey>('time');
  const [appealSortDir, setAppealSortDir] = useState<SortDir>('desc');
  const [appealsPage, setAppealsPage] = useState(1);
  const [appealsPageSize, setAppealsPageSize] = useState(10);
  const [appealModalAttempt, setAppealModalAttempt] = useState<AdminAttemptRow | null>(null);
  const [appealNoteInput, setAppealNoteInput] = useState('');
  const [appealBusyId, setAppealBusyId] = useState<string | null>(null);

  // Guest assignment state, filters & sort
  const [guestSearch, setGuestSearch] = useState('');
  const [guestModeFilter, setGuestModeFilter] = useState('all');
  const [guestStatusFilter, setGuestStatusFilter] = useState<'all' | 'completed' | 'active'>('all');
  const [guestIntegrityFilter, setGuestIntegrityFilter] = useState<'all' | 'clean' | 'warning' | 'flagged'>('all');
  const [guestAnsweredFilter, setGuestAnsweredFilter] = useState<'all' | 'answered' | 'empty'>('all');
  const [guestSortBy, setGuestSortBy] = useState<GuestSortKey>('time');
  const [guestSortDir, setGuestSortDir] = useState<SortDir>('desc');
  const [guestPage, setGuestPage] = useState(1);
  const [guestPageSize, setGuestPageSize] = useState(20);
  const [selectedGuestIds, setSelectedGuestIds] = useState<Set<string>>(new Set());
  const [targetUserSearch, setTargetUserSearch] = useState('');
  const [targetUserId, setTargetUserId] = useState('');
  const [finalizeActiveOnAssign, setFinalizeActiveOnAssign] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);

  // User management filters, sort & modals
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'superadmin' | 'user' | 'disabled'>('all');
  const [userJenjangFilter, setUserJenjangFilter] = useState('all');
  const [userAuthFilter, setUserAuthFilter] = useState<'all' | 'password' | 'google' | 'both'>('all');
  const [userActivityFilter, setUserActivityFilter] = useState<'all' | 'tested' | 'never_tested' | 'has_flagged'>('all');
  const [userSortBy, setUserSortBy] = useState<UserSortKey>('xp');
  const [userSortDir, setUserSortDir] = useState<SortDir>('desc');
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize, setUsersPageSize] = useState(20);

  // Detail modal session filter & sort
  const [detailModeFilter, setDetailModeFilter] = useState('all');
  const [detailSortBy, setDetailSortBy] = useState<DetailAttemptSortKey>('time');
  const [detailSortDir, setDetailSortDir] = useState<SortDir>('desc');
  const [detailPage, setDetailPage] = useState(1);
  const [detailPageSize, setDetailPageSize] = useState(10);

  const [userDetailModal, setUserDetailModal] = useState<{
    user: AdminUserRow;
    weakSpotCount: number;
    attempts: AdminAttemptRow[];
  } | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    instansi: 'Umum / Pemerintah Daerah',
    jabatan: 'Calon / Peserta ProASN',
    jenjang_target: 'Ahli Pertama',
    role: 'user' as 'user' | 'superadmin',
  });
  const [createBusy, setCreateBusy] = useState(false);

  const [editUserTarget, setEditUserTarget] = useState<AdminUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    username: '',
    email: '',
    instansi: '',
    jabatan: '',
    jenjang_target: 'Ahli Pertama',
    bio: '',
    avatar_preset: '',
    role: 'user' as 'user' | 'superadmin',
    xp: '0',
    streak_best: '0',
    new_password: '',
    unlink_google: false,
    is_disabled: false,
  });
  const [editBusy, setEditBusy] = useState(false);

  const [resetPwdTarget, setResetPwdTarget] = useState<AdminUserRow | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [resetPwdRevoke, setResetPwdRevoke] = useState(true);
  const [resetPwdBusy, setResetPwdBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleteConfirmUsername, setDeleteConfirmUsername] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [deleteAttemptTarget, setDeleteAttemptTarget] = useState<AdminAttemptRow | null>(null);
  const [deleteAttemptBusy, setDeleteAttemptBusy] = useState(false);
  const [revokeBusyId, setRevokeBusyId] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    if (!isSuperadminUser) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        summary: AdminOverviewSummary;
        users: AdminUserRow[];
        attempts: AdminAttemptRow[];
      }>('/api/admin/overview');
      setSummary(res.summary);
      setUsers(res.users || []);
      setAttempts(res.attempts || []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data Superadmin');
    } finally {
      setLoading(false);
    }
  }, [isSuperadminUser]);

  useEffect(() => {
    if (!authLoading && isSuperadminUser) {
      void fetchOverview();
    }
  }, [authLoading, isSuperadminUser, fetchOverview]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (typeof document !== 'undefined' && document.querySelector('[role="listbox"]')) return;
      if (appealModalAttempt && !appealBusyId) setAppealModalAttempt(null);
      if (createUserOpen && !createBusy) setCreateUserOpen(false);
      if (editUserTarget && !editBusy) setEditUserTarget(null);
      if (resetPwdTarget && !resetPwdBusy) setResetPwdTarget(null);
      if (deleteTarget && !deleteBusy) setDeleteTarget(null);
      if (deleteAttemptTarget && !deleteAttemptBusy) setDeleteAttemptTarget(null);
      if (userDetailModal) setUserDetailModal(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [
    appealModalAttempt,
    appealBusyId,
    createUserOpen,
    createBusy,
    editUserTarget,
    editBusy,
    resetPwdTarget,
    resetPwdBusy,
    deleteTarget,
    deleteBusy,
    deleteAttemptTarget,
    deleteAttemptBusy,
    userDetailModal,
  ]);

  const activeUserFilterObj = useMemo(
    () => users.find((u) => u.id === resultUserFilterId) || null,
    [users, resultUserFilterId]
  );

  const filteredAttempts = useMemo(() => {
    const q = resultQuery.trim().toLowerCase();
    const list = attempts.filter((a) => {
      if (resultUserFilterId && a.userId !== resultUserFilterId) return false;
      if (resultOwnerFilter !== 'all' && a.ownerType !== resultOwnerFilter) return false;
      if (resultModeFilter !== 'all' && a.mode !== resultModeFilter) return false;
      if (resultSetFilter !== 'all') {
        if (resultSetFilter === 'none' && a.setId !== null) return false;
        if (resultSetFilter !== 'none' && a.setId !== resultSetFilter) return false;
      }
      if (resultIntegrityFilter !== 'all') {
        if (resultIntegrityFilter === 'appeal_approved') {
          if (!a.appealApprovedAt) return false;
        } else if (a.integrityStatus !== resultIntegrityFilter) {
          return false;
        }
      }
      if (resultStatusFilter !== 'all' && a.status !== resultStatusFilter) return false;
      if (!q) return true;
      return (
        a.ownerName.toLowerCase().includes(q) ||
        (a.ownerUsername || '').toLowerCase().includes(q) ||
        (a.guestName || '').toLowerCase().includes(q) ||
        (a.guestPublicId || '').toLowerCase().includes(q) ||
        (a.guestTokenPrefix || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.setId || '').toLowerCase().includes(q) ||
        (a.subtestFilter || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (resultSortBy) {
        case 'started':
          cmp = compareNullableNum(a.startedAt, b.startedAt, resultSortDir);
          break;
        case 'score':
          cmp = compareNullableNum(a.scoreOverall, b.scoreOverall, resultSortDir);
          break;
        case 'jpm':
          cmp = compareNullableNum(a.jpmPercent, b.jpmPercent, resultSortDir);
          break;
        case 'points':
          cmp = compareNullableNum(a.pointsTotal, b.pointsTotal, resultSortDir);
          break;
        case 'answered':
          cmp = compareNullableNum(a.answeredCount, b.answeredCount, resultSortDir);
          break;
        case 'correct':
          cmp = compareNullableNum(a.correctCount, b.correctCount, resultSortDir);
          break;
        case 'violations':
          cmp = compareNullableNum(a.violationCount, b.violationCount, resultSortDir);
          break;
        case 'owner':
          cmp = compareText(a.ownerName, b.ownerName, resultSortDir);
          break;
        case 'mode':
          cmp = compareText(formatModePacket(a), formatModePacket(b), resultSortDir);
          break;
        case 'time':
        default:
          cmp = compareNullableNum(a.finishedAt || a.startedAt, b.finishedAt || b.startedAt, resultSortDir);
          break;
      }
      return cmp !== 0 ? cmp : compareNullableNum(a.startedAt, b.startedAt, 'desc');
    });
  }, [
    attempts,
    resultQuery,
    resultOwnerFilter,
    resultModeFilter,
    resultSetFilter,
    resultIntegrityFilter,
    resultStatusFilter,
    resultUserFilterId,
    resultSortBy,
    resultSortDir,
  ]);

  const appealAttempts = useMemo(() => {
    const q = appealSearch.trim().toLowerCase();
    const list = attempts.filter((a) => {
      if (appealSubFilter === 'flagged' && a.integrityStatus !== 'flagged') return false;
      if (appealSubFilter === 'warning' && a.integrityStatus !== 'warning') return false;
      if (appealSubFilter === 'all_issues' && a.integrityStatus !== 'flagged' && a.integrityStatus !== 'warning') {
        return false;
      }
      if (appealSubFilter === 'approved' && !a.appealApprovedAt) return false;
      if (appealOwnerFilter !== 'all' && a.ownerType !== appealOwnerFilter) return false;
      if (appealModeFilter !== 'all' && a.mode !== appealModeFilter) return false;
      if (appealStatusFilter !== 'all' && a.status !== appealStatusFilter) return false;
      if (!q) return true;
      return (
        a.ownerName.toLowerCase().includes(q) ||
        (a.ownerUsername || '').toLowerCase().includes(q) ||
        (a.guestName || '').toLowerCase().includes(q) ||
        (a.guestPublicId || '').toLowerCase().includes(q) ||
        (a.guestTokenPrefix || '').toLowerCase().includes(q) ||
        (a.appealNote || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.integrityEvents.some(
          (ev) => ev.eventType.toLowerCase().includes(q) || (ev.detail || '').toLowerCase().includes(q)
        )
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (appealSortBy) {
        case 'violations':
          cmp = compareNullableNum(a.violationCount, b.violationCount, appealSortDir);
          break;
        case 'score':
          cmp = compareNullableNum(a.scoreOverall, b.scoreOverall, appealSortDir);
          break;
        case 'points':
          cmp = compareNullableNum(a.pointsTotal, b.pointsTotal, appealSortDir);
          break;
        case 'answered':
          cmp = compareNullableNum(a.answeredCount, b.answeredCount, appealSortDir);
          break;
        case 'appeal_time':
          cmp = compareNullableNum(a.appealApprovedAt, b.appealApprovedAt, appealSortDir);
          break;
        case 'owner':
          cmp = compareText(a.ownerName, b.ownerName, appealSortDir);
          break;
        case 'time':
        default:
          cmp = compareNullableNum(a.finishedAt || a.startedAt, b.finishedAt || b.startedAt, appealSortDir);
          break;
      }
      return cmp !== 0 ? cmp : compareNullableNum(a.startedAt, b.startedAt, 'desc');
    });
  }, [
    attempts,
    appealSubFilter,
    appealSearch,
    appealOwnerFilter,
    appealModeFilter,
    appealStatusFilter,
    appealSortBy,
    appealSortDir,
  ]);

  const guestAttempts = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    const list = attempts.filter((a) => {
      if (a.ownerType !== 'guest') return false;
      if (guestModeFilter !== 'all' && a.mode !== guestModeFilter) return false;
      if (guestStatusFilter !== 'all' && a.status !== guestStatusFilter) return false;
      if (guestIntegrityFilter !== 'all' && a.integrityStatus !== guestIntegrityFilter) return false;
      if (guestAnsweredFilter === 'answered' && a.answeredCount <= 0) return false;
      if (guestAnsweredFilter === 'empty' && a.answeredCount > 0) return false;
      if (!q) return true;
      return (
        (a.guestName || a.ownerName).toLowerCase().includes(q) ||
        (a.guestPublicId || '').toLowerCase().includes(q) ||
        (a.guestTokenPrefix || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.setId || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (guestSortBy) {
        case 'started':
          cmp = compareNullableNum(a.startedAt, b.startedAt, guestSortDir);
          break;
        case 'score':
          cmp = compareNullableNum(a.scoreOverall, b.scoreOverall, guestSortDir);
          break;
        case 'points':
          cmp = compareNullableNum(a.pointsTotal, b.pointsTotal, guestSortDir);
          break;
        case 'answered':
          cmp = compareNullableNum(a.answeredCount, b.answeredCount, guestSortDir);
          break;
        case 'correct':
          cmp = compareNullableNum(a.correctCount, b.correctCount, guestSortDir);
          break;
        case 'name':
          cmp = compareText(a.guestName || a.ownerName, b.guestName || b.ownerName, guestSortDir);
          break;
        case 'mode':
          cmp = compareText(formatModePacket(a), formatModePacket(b), guestSortDir);
          break;
        case 'status':
          cmp = compareText(a.status, b.status, guestSortDir);
          break;
        case 'time':
        default:
          cmp = compareNullableNum(a.finishedAt || a.startedAt, b.finishedAt || b.startedAt, guestSortDir);
          break;
      }
      return cmp !== 0 ? cmp : compareNullableNum(a.startedAt, b.startedAt, 'desc');
    });
  }, [
    attempts,
    guestSearch,
    guestModeFilter,
    guestStatusFilter,
    guestIntegrityFilter,
    guestAnsweredFilter,
    guestSortBy,
    guestSortDir,
  ]);

  const targetAccountOptions = useMemo(() => {
    const q = targetUserSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (u.isDisabled) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => compareText(a.name, b.name, 'asc'));
  }, [users, targetUserSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = users.filter((u) => {
      if (userRoleFilter === 'superadmin' && u.role !== 'superadmin') return false;
      if (userRoleFilter === 'user' && (u.role !== 'user' || u.isDisabled)) return false;
      if (userRoleFilter === 'disabled' && !u.isDisabled) return false;
      if (userJenjangFilter !== 'all' && u.jenjangTarget !== userJenjangFilter) return false;
      if (userAuthFilter === 'password' && !u.hasPassword) return false;
      if (userAuthFilter === 'google' && !u.hasGoogle) return false;
      if (userAuthFilter === 'both' && !(u.hasPassword && u.hasGoogle)) return false;
      if (userActivityFilter === 'tested' && u.completedAttempts <= 0) return false;
      if (userActivityFilter === 'never_tested' && u.totalAttempts > 0) return false;
      if (userActivityFilter === 'has_flagged' && u.flaggedCount <= 0) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.instansi.toLowerCase().includes(q) ||
        u.jabatan.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (userSortBy) {
        case 'best_sim':
          cmp = compareNullableNum(a.bestSimScore, b.bestSimScore, userSortDir);
          break;
        case 'streak':
          cmp = compareNullableNum(a.streakBest, b.streakBest, userSortDir);
          break;
        case 'completed':
          cmp = compareNullableNum(a.completedAttempts, b.completedAttempts, userSortDir);
          break;
        case 'total_att':
          cmp = compareNullableNum(a.totalAttempts, b.totalAttempts, userSortDir);
          break;
        case 'flagged':
          cmp = compareNullableNum(a.flaggedCount, b.flaggedCount, userSortDir);
          break;
        case 'last_active':
          cmp = compareNullableNum(a.lastActivityAt, b.lastActivityAt, userSortDir);
          break;
        case 'created':
          cmp = compareNullableNum(a.createdAt, b.createdAt, userSortDir);
          break;
        case 'name':
          cmp = compareText(a.name, b.name, userSortDir);
          break;
        case 'username':
          cmp = compareText(a.username, b.username, userSortDir);
          break;
        case 'email':
          cmp = compareText(a.email, b.email, userSortDir);
          break;
        case 'instansi':
          cmp = compareText(a.instansi, b.instansi, userSortDir);
          break;
        case 'role': {
          const rankA = a.isRootSuperadmin ? 3 : a.role === 'superadmin' ? 2 : a.isDisabled ? 0 : 1;
          const rankB = b.isRootSuperadmin ? 3 : b.role === 'superadmin' ? 2 : b.isDisabled ? 0 : 1;
          cmp = compareNullableNum(rankA, rankB, userSortDir);
          break;
        }
        case 'xp':
        default:
          cmp = compareNullableNum(a.xp, b.xp, userSortDir);
          break;
      }
      return cmp !== 0 ? cmp : compareNullableNum(a.xp, b.xp, 'desc');
    });
  }, [
    users,
    userSearch,
    userRoleFilter,
    userJenjangFilter,
    userAuthFilter,
    userActivityFilter,
    userSortBy,
    userSortDir,
  ]);

  const sortedDetailAttempts = useMemo(() => {
    const raw = userDetailModal?.attempts || [];
    const list = detailModeFilter === 'all' ? raw : raw.filter((a) => a.mode === detailModeFilter);
    return [...list].sort((a, b) => {
      switch (detailSortBy) {
        case 'score':
          return compareNullableNum(a.scoreOverall, b.scoreOverall, detailSortDir);
        case 'points':
          return compareNullableNum(a.pointsTotal, b.pointsTotal, detailSortDir);
        case 'violations':
          return compareNullableNum(a.violationCount, b.violationCount, detailSortDir);
        case 'time':
        default:
          return compareNullableNum(a.finishedAt || a.startedAt, b.finishedAt || b.startedAt, detailSortDir);
      }
    });
  }, [userDetailModal?.attempts, detailModeFilter, detailSortBy, detailSortDir]);

  const toggleSort = <T extends string>(
    currentKey: T,
    targetKey: T,
    currentDir: SortDir,
    setKey: (k: T) => void,
    setDir: (d: SortDir) => void,
    defaultDirForKey: SortDir = 'desc'
  ) => {
    if (currentKey === targetKey) {
      setDir(currentDir === 'desc' ? 'asc' : 'desc');
    } else {
      setKey(targetKey);
      setDir(defaultDirForKey);
    }
  };

  const openAppealModal = (att: AdminAttemptRow) => {
    setAppealModalAttempt(att);
    setAppealNoteInput('Verifikasi manual oleh Superadmin');
  };

  const handleConfirmApproveAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealModalAttempt) return;
    const target = appealModalAttempt;
    setAppealBusyId(target.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; xpAdded?: number }>(
        `/api/admin/attempts/${target.id}/approve-appeal`,
        {
          method: 'POST',
          body: JSON.stringify({ note: appealNoteInput.trim() || undefined }),
        }
      );
      setNotice({
        kind: 'success',
        text: `Banding untuk ${target.ownerName} disetujui (status: Clean${res.xpAdded ? `, +${res.xpAdded} XP` : ''}). Hasil kini tampil di Papan Peringkat.`,
      });
      setAppealModalAttempt(null);
      await fetchOverview();
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal menyetujui banding' });
    } finally {
      setAppealBusyId(null);
    }
  };

  const handleSetIntegrity = async (att: AdminAttemptRow, nextStatus: 'clean' | 'warning' | 'flagged') => {
    setAppealBusyId(att.id);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/attempts/${att.id}/integrity`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, note: `Diubah menjadi ${nextStatus} oleh Superadmin` }),
      });
      setNotice({
        kind: 'success',
        text: `Status integritas sesi ${att.ownerName} (${att.id}) diperbarui ke ${nextStatus}.`,
      });
      await fetchOverview();
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal mengubah status integritas' });
    } finally {
      setAppealBusyId(null);
    }
  };

  const toggleSelectGuestAttempt = (id: string) => {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAssignGuestAttempts = async () => {
    if (!targetUserId || selectedGuestIds.size === 0) return;
    setAssignBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        assignedIds: string[];
        skippedIds: string[];
        xpAdded: number;
        targetUser: { name: string; username: string };
      }>('/api/admin/attempts/assign-guest', {
        method: 'POST',
        body: JSON.stringify({
          userId: targetUserId,
          attemptIds: Array.from(selectedGuestIds),
          finalizeActive: finalizeActiveOnAssign,
        }),
      });
      setNotice({
        kind: 'success',
        text: `${res.assignedIds.length} sesi Guest dipindahkan ke @${res.targetUser.username}${
          res.xpAdded > 0 ? ` (+${res.xpAdded} XP)` : ''
        }.${res.skippedIds.length > 0 ? ` (${res.skippedIds.length} dilewati)` : ''}`,
      });
      setSelectedGuestIds(new Set());
      await fetchOverview();
      if (targetUserId === user?.id) {
        await refreshUser();
      }
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal memindahkan sesi Guest' });
    } finally {
      setAssignBusy(false);
    }
  };

  const handleOpenUserDetail = async (u: AdminUserRow) => {
    setDetailModeFilter('all');
    setDetailSortBy('time');
    setDetailSortDir('desc');
    setDetailPage(1);
    setUserDetailLoading(true);
    setUserDetailModal({ user: u, weakSpotCount: 0, attempts: [] });
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: AdminUserRow;
        weakSpotCount: number;
        attempts: AdminAttemptRow[];
      }>(`/api/admin/users/${u.id}/detail`);
      setUserDetailModal({
        user: { ...u, ...res.user },
        weakSpotCount: res.weakSpotCount || 0,
        attempts: res.attempts || [],
      });
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal memuat detail peserta' });
      setUserDetailModal(null);
    } finally {
      setUserDetailLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; user: AdminUserRow }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      setNotice({
        kind: 'success',
        text: `Akun baru @${res.user.username} (${res.user.name}) berhasil dibuat dengan role ${res.user.role}.`,
      });
      setCreateUserOpen(false);
      setCreateForm({
        name: '',
        username: '',
        email: '',
        password: '',
        instansi: 'Umum / Pemerintah Daerah',
        jabatan: 'Calon / Peserta ProASN',
        jenjang_target: 'Ahli Pertama',
        role: 'user',
      });
      await fetchOverview();
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal membuat akun baru' });
    } finally {
      setCreateBusy(false);
    }
  };

  const copyText = (text: string, label: string) => {
    try {
      void navigator.clipboard?.writeText(text);
      setNotice({ kind: 'success', text: `${label} disalin: ${text}` });
    } catch {
      setNotice({ kind: 'error', text: `Tidak dapat menyalin ${label} secara otomatis.` });
    }
  };

  const handleRevokeSessions = async (u: AdminUserRow) => {
    setRevokeBusyId(u.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; revokedCount: number }>(`/api/admin/users/${u.id}/revoke-sessions`, {
        method: 'POST',
      });
      setNotice({
        kind: 'success',
        text: `Semua sesi login @${u.username} dicabut (${res.revokedCount} sesi DO dibatalkan).`,
      });
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal mencabut sesi akun' });
    } finally {
      setRevokeBusyId(null);
    }
  };

  const handleConfirmDeleteAttempt = async () => {
    if (!deleteAttemptTarget) return;
    setDeleteAttemptBusy(true);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/attempts/${deleteAttemptTarget.id}`, { method: 'DELETE' });
      setNotice({
        kind: 'success',
        text: `Sesi ${deleteAttemptTarget.id} (${deleteAttemptTarget.ownerName}) dihapus permanen.`,
      });
      setDeleteAttemptTarget(null);
      await fetchOverview();
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal menghapus sesi' });
    } finally {
      setDeleteAttemptBusy(false);
    }
  };

  const openEditUserModal = (u: AdminUserRow) => {
    setEditUserTarget(u);
    setEditForm({
      name: u.name,
      username: u.username,
      email: u.email,
      instansi: u.instansi,
      jabatan: u.jabatan,
      jenjang_target: u.jenjangTarget || 'Ahli Pertama',
      bio: u.bio || '',
      avatar_preset: '',
      role: u.role,
      xp: String(u.xp || 0),
      streak_best: String(u.streakBest || 0),
      new_password: '',
      unlink_google: false,
      is_disabled: Boolean(u.isDisabled),
    });
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserTarget) return;
    setEditBusy(true);
    setNotice(null);
    try {
      const parsedXp = Number.parseInt(editForm.xp, 10);
      const parsedStreak = Number.parseInt(editForm.streak_best, 10);
      const payload: Record<string, unknown> = {
        name: editForm.name,
        email: editForm.email,
        instansi: editForm.instansi,
        jabatan: editForm.jabatan,
        jenjang_target: editForm.jenjang_target,
        bio: editForm.bio,
        role: editForm.role,
        xp: Number.isFinite(parsedXp) && parsedXp >= 0 ? parsedXp : 0,
        streak_best: Number.isFinite(parsedStreak) && parsedStreak >= 0 ? parsedStreak : 0,
        is_disabled: editForm.is_disabled,
      };
      if (!editUserTarget.isRootSuperadmin && editForm.username.trim() !== editUserTarget.username) {
        payload.username = editForm.username.trim();
      }
      if (editForm.avatar_preset) {
        payload.avatar_preset = editForm.avatar_preset;
      }
      if (editForm.unlink_google) {
        payload.unlink_google = true;
      }
      if (editForm.new_password.length > 0) {
        payload.new_password = editForm.new_password;
      }

      await apiFetch(`/api/admin/users/${editUserTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setNotice({
        kind: 'success',
        text: `Data lengkap akun @${editForm.username.trim() || editUserTarget.username} berhasil diperbarui.`,
      });
      setEditUserTarget(null);
      await fetchOverview();
      if (editUserTarget.id === user?.id) {
        await refreshUser();
      }
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal memperbarui akun' });
    } finally {
      setEditBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdTarget) return;
    setResetPwdBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; revokedSessions: boolean }>(
        `/api/admin/users/${resetPwdTarget.id}/reset-password`,
        {
          method: 'POST',
          body: JSON.stringify({
            newPassword: resetPwdValue,
            revokeSessions: resetPwdRevoke,
          }),
        }
      );
      setNotice({
        kind: 'success',
        text: `Kata sandi @${resetPwdTarget.username} berhasil direset.${
          res.revokedSessions ? ' Semua sesi aktif akun tersebut telah dicabut.' : ''
        }`,
      });
      setResetPwdTarget(null);
      setResetPwdValue('');
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal mereset kata sandi' });
    } finally {
      setResetPwdBusy(false);
    }
  };

  const handleDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      setNotice({
        kind: 'success',
        text: `Akun @${deleteTarget.username} beserta data sesinya telah dihapus permanen.`,
      });
      setDeleteTarget(null);
      setDeleteConfirmUsername('');
      await fetchOverview();
    } catch (err: any) {
      setNotice({ kind: 'error', text: err.message || 'Gagal menghapus akun' });
    } finally {
      setDeleteBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-12 text-center text-sm text-[var(--text-muted)]">
        Memeriksa otorisasi Superadmin...
      </div>
    );
  }

  if (!isSuperadminUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="surface-panel p-6 text-center space-y-4 border border-[var(--status-danger-border)]">
          <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] flex items-center justify-center mx-auto">
            <ShieldCheckIcon className="w-6 h-6" />
          </div>
          <h1 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
            Akses Ditolak - Khusus Superadmin
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Halaman kendali sistem ini hanya dapat diakses oleh akun ber-role Superadmin.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link to="/AsesmenProASN" className="btn btn-ink btn-sm">
              Kembali ke Beranda
            </Link>
            {!user && (
              <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm">
                Masuk Akun
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  useEffect(() => {
    setResultsPage(1);
  }, [
    resultQuery,
    resultOwnerFilter,
    resultModeFilter,
    resultSetFilter,
    resultIntegrityFilter,
    resultStatusFilter,
    resultUserFilterId,
    resultSortBy,
    resultSortDir,
    resultsPageSize,
  ]);

  useEffect(() => {
    setAppealsPage(1);
  }, [
    appealSubFilter,
    appealSearch,
    appealOwnerFilter,
    appealModeFilter,
    appealStatusFilter,
    appealSortBy,
    appealSortDir,
    appealsPageSize,
  ]);

  useEffect(() => {
    setGuestPage(1);
  }, [
    guestSearch,
    guestModeFilter,
    guestStatusFilter,
    guestIntegrityFilter,
    guestAnsweredFilter,
    guestSortBy,
    guestSortDir,
    guestPageSize,
  ]);

  useEffect(() => {
    setUsersPage(1);
  }, [
    userSearch,
    userRoleFilter,
    userJenjangFilter,
    userAuthFilter,
    userActivityFilter,
    userSortBy,
    userSortDir,
    usersPageSize,
  ]);

  useEffect(() => {
    setDetailPage(1);
  }, [detailModeFilter, detailSortBy, detailSortDir, detailPageSize]);

  const resultsPagination = paginateSlice(filteredAttempts, resultsPage, resultsPageSize);
  const appealsPagination = paginateSlice(appealAttempts, appealsPage, appealsPageSize);
  const guestPagination = paginateSlice(guestAttempts, guestPage, guestPageSize);
  const usersPagination = paginateSlice(filteredUsers, usersPage, usersPageSize);
  const detailPagination = paginateSlice(sortedDetailAttempts, detailPage, detailPageSize);

  const visibleResults = resultsPagination.pageItems;
  const visibleAppeals = appealsPagination.pageItems;
  const visibleGuestAttempts = guestPagination.pageItems;
  const visibleUsers = usersPagination.pageItems;
  const visibleDetailAttempts = detailPagination.pageItems;
  const allCurrentGuestPageSelected =
    visibleGuestAttempts.length > 0 && visibleGuestAttempts.every((g) => selectedGuestIds.has(g.id));

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter">
      {/* Header */}
      <header className="surface-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
              Panel Superadmin
            </span>
            <span className="font-mono-num text-[var(--text-muted)]">@{user?.username}</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            Kendali Hasil, Banding &amp; Manajemen Akun
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Pantau seluruh hasil peserta &amp; guest secara detail, proses banding anti-cheat, pindahkan sesi guest ke akun login, dan kelola akun pengguna.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchOverview()}
          disabled={loading}
          className="btn btn-secondary btn-sm shrink-0"
        >
          <RefreshCwIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Memuat...' : 'Muat Ulang Data'}</span>
        </button>
      </header>

      {/* KPI Strip */}
      {summary && (
        <section aria-label="Ringkasan statistik sistem" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className="surface-panel p-4 text-left interactive-card transition-all"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Total Akun
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono-num text-[var(--text-primary)]">
              {summary.totalUsers}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {summary.superadminCount} superadmin, {summary.disabledUsersCount} nonaktif
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('results')}
            className="surface-panel p-4 text-left interactive-card transition-all"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Sesi Selesai
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono-num text-[var(--accent-text)]">
              {summary.completedAttempts}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
              dari {summary.totalAttempts} total sesi tercatat
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('appeals');
              setAppealSubFilter('flagged');
            }}
            className={`surface-panel p-4 text-left interactive-card transition-all ${
              summary.flaggedCount > 0 ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-soft)]/50' : ''
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Menunggu Banding
            </div>
            <div
              className={`mt-1 text-2xl font-extrabold font-mono-num ${
                summary.flaggedCount > 0 ? 'text-[var(--status-danger-text)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {summary.flaggedCount}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {summary.warningCount} warning, {summary.appealsApprovedCount} disetujui
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guest-assign')}
            className="surface-panel p-4 text-left interactive-card transition-all"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Sesi Guest Unclaimed
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono-num text-[var(--text-primary)]">
              {summary.unclaimedGuestCount}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {summary.unclaimedGuestCompletedCount} selesai siap assign
            </div>
          </button>
        </section>
      )}

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="surface-panel p-3.5 border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-xs sm:text-sm font-medium text-[var(--status-danger-text)]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`surface-panel p-3.5 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            notice.kind === 'error'
              ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)]'
              : 'border-[var(--status-success-border)] bg-[var(--status-success-soft)] text-[var(--status-success-text)]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="overflow-x-auto pb-1">
        <div role="tablist" aria-label="Menu Superadmin" className="segmented-track inline-flex min-w-max">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'results'}
            onClick={() => setActiveTab('results')}
            className="segmented-tab whitespace-nowrap"
          >
            Semua Hasil ({attempts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'appeals'}
            onClick={() => setActiveTab('appeals')}
            className="segmented-tab whitespace-nowrap"
          >
            Banding Anti-Cheat ({summary?.flaggedCount ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guest-assign'}
            onClick={() => setActiveTab('guest-assign')}
            className="segmented-tab whitespace-nowrap"
          >
            Assign Sesi Guest ({summary?.unclaimedGuestCount ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className="segmented-tab whitespace-nowrap"
          >
            Manajemen Akun ({users.length})
          </button>
        </div>
      </div>

      {/* TAB 1: SEMUA HASIL */}
      {activeTab === 'results' && (
        <section className="space-y-4">
          <div className="surface-panel p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative sm:col-span-2">
                <SearchIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={resultQuery}
                  onChange={(e) => {
                    setResultQuery(e.target.value);
                  }}
                  placeholder="Cari nama, @username, guest, token, atau ID sesi..."
                  className="field-input field-input-sm pl-9"
                  aria-label="Cari hasil peserta"
                />
              </div>
              <Listbox
                id="sa-res-owner"
                size="sm"
                ariaLabel="Filter tipe peserta"
                value={resultOwnerFilter}
                onChange={(v) => setResultOwnerFilter(v as 'all' | 'user' | 'guest')}
                options={[
                  { value: 'all', label: 'Semua Pemilik' },
                  { value: 'user', label: 'Akun Terdaftar' },
                  { value: 'guest', label: 'Peserta Guest' },
                ]}
              />
              <Listbox
                id="sa-res-mode"
                size="sm"
                ariaLabel="Filter mode latihan"
                value={resultModeFilter}
                onChange={setResultModeFilter}
                options={[
                  { value: 'all', label: 'Semua Mode' },
                  { value: 'simulasi_penuh', label: 'Simulasi Penuh' },
                  { value: 'flashcard', label: 'Flash Card' },
                  { value: 'blitz_sprint', label: 'Blitz Sprint' },
                  { value: 'subtes_drill', label: 'Drill Subtes' },
                  { value: 'review_salah', label: 'Review Salah' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              <Listbox
                id="sa-res-set"
                size="sm"
                ariaLabel="Filter paket simulasi"
                value={resultSetFilter}
                onChange={setResultSetFilter}
                options={[
                  { value: 'all', label: 'Semua Paket' },
                  { value: 'set_1', label: 'Paket A (SET_1)' },
                  { value: 'set_2', label: 'Paket B (SET_2)' },
                  { value: 'set_3', label: 'Paket C (SET_3)' },
                  { value: 'set_4', label: 'Paket D (SET_4)' },
                  { value: 'set_5', label: 'Paket E (SET_5)' },
                  { value: 'none', label: 'Tanpa Paket (Drill/FC/Blitz)' },
                ]}
              />
              <Listbox
                id="sa-res-integrity"
                size="sm"
                ariaLabel="Filter integritas"
                value={resultIntegrityFilter}
                onChange={setResultIntegrityFilter}
                options={[
                  { value: 'all', label: 'Semua Integritas' },
                  { value: 'clean', label: 'Clean' },
                  { value: 'warning', label: 'Warning' },
                  { value: 'flagged', label: 'Flagged' },
                  { value: 'appeal_approved', label: 'Clean (Banding Disetujui)' },
                ]}
              />
              <Listbox
                id="sa-res-status"
                size="sm"
                ariaLabel="Filter status sesi"
                value={resultStatusFilter}
                onChange={(v) => setResultStatusFilter(v as 'all' | 'completed' | 'active' | 'abandoned')}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'completed', label: 'Selesai' },
                  { value: 'active', label: 'Aktif' },
                  { value: 'abandoned', label: 'Diarsipkan (Kosong Expired)' },
                ]}
              />
              <SortControl<ResultSortKey>
                id="sa-res-sort"
                label="Urutkan hasil"
                sortBy={resultSortBy}
                sortDir={resultSortDir}
                onChangeSortBy={(v) => setResultSortBy(v)}
                onToggleDir={() => setResultSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                options={[
                  { value: 'time', label: 'Waktu Selesai/Aktif' },
                  { value: 'started', label: 'Waktu Mulai' },
                  { value: 'score', label: 'Skor ProASN (%)' },
                  { value: 'jpm', label: 'Nilai JPM (%)' },
                  { value: 'points', label: 'Total Poin' },
                  { value: 'answered', label: 'Soal Terjawab' },
                  { value: 'correct', label: 'Benar / Optimal' },
                  { value: 'violations', label: 'Jumlah Pelanggaran' },
                  { value: 'owner', label: 'Nama Peserta' },
                  { value: 'mode', label: 'Mode & Paket' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--text-muted)]">
              <span>
                Menampilkan <strong className="font-mono-num text-[var(--text-primary)]">{filteredAttempts.length}</strong> dari{' '}
                <strong className="font-mono-num text-[var(--text-primary)]">{attempts.length}</strong> sesi
              </span>
              {(resultQuery ||
                resultOwnerFilter !== 'all' ||
                resultModeFilter !== 'all' ||
                resultSetFilter !== 'all' ||
                resultIntegrityFilter !== 'all' ||
                resultStatusFilter !== 'all' ||
                resultUserFilterId) && (
                <button
                  type="button"
                  onClick={() => {
                    setResultQuery('');
                    setResultOwnerFilter('all');
                    setResultModeFilter('all');
                    setResultSetFilter('all');
                    setResultIntegrityFilter('all');
                    setResultStatusFilter('all');
                    setResultUserFilterId('');
                    setResultsPage(1);
                  }}
                  className="text-xs font-bold text-[var(--accent-text)] hover:underline"
                >
                  Reset Semua Filter
                </button>
              )}
            </div>

            {activeUserFilterObj && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                <span className="text-[var(--text-secondary)]">
                  Filter akun aktif:{' '}
                  <strong className="text-[var(--text-primary)]">{activeUserFilterObj.name}</strong>{' '}
                  <span className="font-mono-num text-[var(--accent-text)]">@{activeUserFilterObj.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setResultUserFilterId('')}
                  className="text-xs font-bold text-[var(--accent-text)] hover:underline"
                >
                  Hapus Filter Akun
                </button>
              </div>
            )}
          </div>

          {visibleResults.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              {loading ? 'Memuat daftar hasil...' : 'Tidak ada sesi yang sesuai dengan filter.'}
            </div>
          ) : (
            <>
              {/* Mobile Cards (< lg) */}
              <div className="lg:hidden space-y-3">
                {visibleResults.map((a) => (
                  <article key={a.id} className="surface-panel p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-[var(--text-primary)] truncate">
                            {a.ownerName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[10px] font-bold font-mono-num text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                            {a.ownerType === 'user' ? `@${a.ownerUsername}` : a.guestPublicId || 'Guest'}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {formatModePacket(a)} - {formatAttemptStatusLabel(a.status)}
                        </div>
                      </div>
                      <IntegrityPill
                        status={a.integrityStatus}
                        violationCount={a.violationCount}
                        appealApproved={Boolean(a.appealApprovedAt)}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 surface-subtle p-2.5 text-center">
                      <div>
                        <div className="text-[10px] uppercase text-[var(--text-muted)]">Skor</div>
                        <div className="font-mono-num text-sm font-bold text-[var(--accent-text)]">
                          {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-[var(--text-muted)]">JPM / Benar</div>
                        <div className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                          {a.jpmPercent !== null ? `${Math.round(a.jpmPercent)}%` : `${a.correctCount}/${a.answeredCount}`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-[var(--text-muted)]">Poin</div>
                        <div className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                          {a.pointsTotal}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>{formatTs(a.finishedAt || a.startedAt)}</span>
                      <span className="font-mono-num">{a.answeredCount}/{a.totalQuestions} soal</span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <AttemptReportLink attemptId={a.id} status={a.status} fullWidth />
                      {a.integrityStatus === 'flagged' && (
                        <button
                          type="button"
                          onClick={() => openAppealModal(a)}
                          className="btn btn-secondary btn-sm"
                        >
                          Loloskan
                        </button>
                      )}
                      {a.ownerType === 'guest' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGuestIds(new Set([a.id]));
                            setActiveTab('guest-assign');
                          }}
                          className="btn btn-secondary btn-sm"
                        >
                          Assign
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteAttemptTarget(a)}
                        aria-label={`Hapus sesi ${a.id}`}
                        className="btn btn-danger btn-sm"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop Table (>= lg) */}
              <div className="hidden lg:block surface-panel overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <SortTh
                        label="Peserta / Guest"
                        active={resultSortBy === 'owner'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'owner', resultSortDir, setResultSortBy, setResultSortDir, 'asc')}
                        className="py-3 px-4"
                      />
                      <SortTh
                        label="Mode & Paket"
                        active={resultSortBy === 'mode'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'mode', resultSortDir, setResultSortBy, setResultSortDir, 'asc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Skor / JPM"
                        active={resultSortBy === 'score' || resultSortBy === 'jpm' || resultSortBy === 'points'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'score', resultSortDir, setResultSortBy, setResultSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Progres"
                        active={resultSortBy === 'answered' || resultSortBy === 'correct'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'answered', resultSortDir, setResultSortBy, setResultSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Integritas"
                        active={resultSortBy === 'violations'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'violations', resultSortDir, setResultSortBy, setResultSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Waktu"
                        active={resultSortBy === 'time' || resultSortBy === 'started'}
                        dir={resultSortDir}
                        onClick={() => toggleSort(resultSortBy, 'time', resultSortDir, setResultSortBy, setResultSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {visibleResults.map((a) => (
                      <tr key={a.id} className="hover:bg-[var(--surface-subtle)]/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[var(--text-primary)]">{a.ownerName}</div>
                          <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                            {a.ownerType === 'user' ? (
                              <>@{a.ownerUsername}</>
                            ) : (
                              <>
                                {a.guestPublicId || `Guest${a.guestTokenPrefix ? ` (${a.guestTokenPrefix})` : ''}`}
                              </>
                            )}
                            {a.assignedByAdmin ? ` - assigned` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[var(--text-primary)]">{formatModePacket(a)}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {a.status === 'completed'
                              ? a.finishReason === 'auto_expired'
                                ? 'Selesai (Otomatis)'
                                : 'Selesai'
                              : a.status === 'abandoned'
                              ? 'Diarsipkan (Kosong)'
                              : `Aktif${a.expiresAt ? ` (spare ${new Date(a.expiresAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})` : ''}`}{' '}
                            - <span className="font-mono-num">{a.id}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                          <div className="font-bold text-[var(--accent-text)]">
                            {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : 'Profil'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {a.jpmPercent !== null ? `JPM ${Math.round(a.jpmPercent)}%` : 'Non-JPM'} - {a.pointsTotal} pts
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                          <div>{a.answeredCount}/{a.totalQuestions} dijawab</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{a.correctCount} benar/opt</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <IntegrityPill
                            status={a.integrityStatus}
                            violationCount={a.violationCount}
                            appealApproved={Boolean(a.appealApprovedAt)}
                          />
                        </td>
                        <td className="py-3 px-3 font-mono-num text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          {formatTs(a.finishedAt || a.startedAt)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <AttemptReportLink attemptId={a.id} status={a.status} />
                            {a.integrityStatus === 'flagged' && (
                              <button
                                type="button"
                                onClick={() => openAppealModal(a)}
                                className="btn btn-secondary btn-sm whitespace-nowrap"
                              >
                                Loloskan
                              </button>
                            )}
                            {a.ownerType === 'guest' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedGuestIds(new Set([a.id]));
                                  setActiveTab('guest-assign');
                                }}
                                className="btn btn-secondary btn-sm whitespace-nowrap"
                              >
                                Assign
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteAttemptTarget(a)}
                              aria-label={`Hapus sesi ${a.id}`}
                              title="Hapus sesi"
                              className="btn btn-danger btn-sm"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                id="sa-res-page"
                totalItems={filteredAttempts.length}
                page={resultsPagination.safePage}
                pageSize={resultsPageSize}
                onPageChange={setResultsPage}
                onPageSizeChange={(next) => {
                  setResultsPageSize(next);
                  setResultsPage(1);
                }}
                itemLabel="sesi"
              />
            </>
          )}
        </section>
      )}

      {/* TAB 2: BANDING ANTI-CHEAT */}
      {activeTab === 'appeals' && (
        <section className="space-y-4">
          <div className="surface-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'flagged', label: `Flagged (${attempts.filter((a) => a.integrityStatus === 'flagged').length})` },
                    { id: 'warning', label: `Warning (${attempts.filter((a) => a.integrityStatus === 'warning').length})` },
                    {
                      id: 'all_issues',
                      label: `Semua Bermasalah (${attempts.filter((a) => a.integrityStatus === 'flagged' || a.integrityStatus === 'warning').length})`,
                    },
                    {
                      id: 'approved',
                      label: `Riwayat Disetujui (${attempts.filter((a) => Boolean(a.appealApprovedAt)).length})`,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAppealSubFilter(opt.id)}
                    className={`btn btn-sm ${appealSubFilter === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Menampilkan <strong className="font-mono-num text-[var(--text-primary)]">{appealAttempts.length}</strong> sesi
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="relative sm:col-span-2">
                  <SearchIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={appealSearch}
                    onChange={(e) => setAppealSearch(e.target.value)}
                    placeholder="Cari nama, pelanggaran, catatan..."
                    className="field-input field-input-sm pl-9"
                    aria-label="Cari sesi banding"
                  />
                </div>
                <Listbox
                  id="sa-app-owner"
                  size="sm"
                  ariaLabel="Filter pemilik sesi banding"
                  value={appealOwnerFilter}
                  onChange={(v) => setAppealOwnerFilter(v as 'all' | 'user' | 'guest')}
                  options={[
                    { value: 'all', label: 'Semua Pemilik' },
                    { value: 'user', label: 'Akun Terdaftar' },
                    { value: 'guest', label: 'Peserta Guest' },
                  ]}
                />
                <Listbox
                  id="sa-app-mode"
                  size="sm"
                  ariaLabel="Filter mode sesi banding"
                  value={appealModeFilter}
                  onChange={setAppealModeFilter}
                  options={[
                    { value: 'all', label: 'Semua Mode' },
                    { value: 'simulasi_penuh', label: 'Simulasi Penuh' },
                    { value: 'flashcard', label: 'Flash Card' },
                    { value: 'blitz_sprint', label: 'Blitz Sprint' },
                    { value: 'subtes_drill', label: 'Drill Subtes' },
                    { value: 'review_salah', label: 'Review Salah' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Listbox
                  id="sa-app-status"
                  size="sm"
                  ariaLabel="Filter status sesi banding"
                  value={appealStatusFilter}
                  onChange={(v) => setAppealStatusFilter(v as 'all' | 'completed' | 'active')}
                  options={[
                    { value: 'all', label: 'Semua Status Sesi' },
                    { value: 'completed', label: 'Sudah Selesai' },
                    { value: 'active', label: 'Masih Aktif' },
                  ]}
                />
                <SortControl<AppealSortKey>
                  id="sa-app-sort"
                  label="Urutkan sesi banding"
                  sortBy={appealSortBy}
                  sortDir={appealSortDir}
                  onChangeSortBy={(v) => setAppealSortBy(v)}
                  onToggleDir={() => setAppealSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  options={[
                    { value: 'time', label: 'Waktu Sesi' },
                    { value: 'violations', label: 'Jumlah Pelanggaran' },
                    { value: 'score', label: 'Skor ProASN (%)' },
                    { value: 'points', label: 'Total Poin' },
                    { value: 'answered', label: 'Soal Terjawab' },
                    { value: 'appeal_time', label: 'Waktu Banding Disetujui' },
                    { value: 'owner', label: 'Nama Peserta' },
                  ]}
                />
              </div>
            </div>
          </div>

          {appealAttempts.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              Tidak ada sesi pada kategori ini.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleAppeals.map((a) => (
                <article key={a.id} className="surface-panel p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{a.ownerName}</span>
                        <span className="text-xs font-mono-num text-[var(--accent-text)]">
                          {a.ownerType === 'user'
                            ? `@${a.ownerUsername}`
                            : `${a.guestPublicId || 'Guest'}${a.guestTokenPrefix ? ` (${a.guestTokenPrefix})` : ''}`}
                        </span>
                        <IntegrityPill
                          status={a.integrityStatus}
                          violationCount={a.violationCount}
                          appealApproved={Boolean(a.appealApprovedAt)}
                        />
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {formatModePacket(a)} - Skor {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : '-'} -{' '}
                        {a.pointsTotal} pts - {formatTs(a.finishedAt || a.startedAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <AttemptReportLink attemptId={a.id} status={a.status} variant="compact" />
                      {a.integrityStatus !== 'clean' ? (
                        <button
                          type="button"
                          disabled={appealBusyId === a.id}
                          onClick={() => openAppealModal(a)}
                          className="btn btn-primary btn-sm whitespace-nowrap"
                        >
                          Loloskan Banding (Clean)
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={appealBusyId === a.id}
                          onClick={() => void handleSetIntegrity(a, 'flagged')}
                          className="btn btn-secondary btn-sm whitespace-nowrap"
                        >
                          Tandai Flagged Kembali
                        </button>
                      )}
                    </div>
                  </div>

                  {a.appealApprovedAt && (
                    <div className="rounded-[var(--radius-sm)] border border-[var(--status-success-border)] bg-[var(--status-success-soft)] px-3 py-2 text-xs text-[var(--status-success-text)]">
                      Banding disetujui oleh <strong>@{a.appealApprovedBy || 'superadmin'}</strong> pada{' '}
                      {formatTs(a.appealApprovedAt)}
                      {a.appealNote ? ` - Catatan: ${a.appealNote}` : ''}
                    </div>
                  )}

                  {a.integrityEvents.length > 0 && (
                    <div className="surface-subtle p-3 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        Log Pelanggaran Integritas ({a.integrityEvents.length})
                      </div>
                      <ol className="space-y-1 max-h-48 overflow-y-auto pr-1 text-xs">
                        {a.integrityEvents.map((ev, idx) => {
                          const desc = describeIntegrityEvent(ev.eventType);
                          return (
                            <li
                              key={ev.id || `${a.id}_ev_${idx}`}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-[var(--border-subtle)]/60 pb-1 last:border-b-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  #{idx + 1} {desc.label}
                                </span>
                                {ev.detail && (
                                  <span className="ml-2 font-mono-num text-[11px] text-[var(--accent-text)]">
                                    ({ev.detail})
                                  </span>
                                )}
                              </div>
                              <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                                {formatTs(ev.createdAt)}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  )}
                </article>
              ))}
              <PaginationBar
                id="sa-app-page"
                totalItems={appealAttempts.length}
                page={appealsPagination.safePage}
                pageSize={appealsPageSize}
                onPageChange={setAppealsPage}
                onPageSizeChange={(next) => {
                  setAppealsPageSize(next);
                  setAppealsPage(1);
                }}
                itemLabel="sesi"
              />
            </div>
          )}
        </section>
      )}

      {/* TAB 3: ASSIGN SESI GUEST */}
      {activeTab === 'guest-assign' && (
        <section className="space-y-4">
          <div className="surface-panel p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="target-user-search" className="block text-xs font-bold text-[var(--text-secondary)]">
                  1. Pilih Akun Login Tujuan ({selectedGuestIds.size} sesi guest dipilih)
                </label>
                <input
                  id="target-user-search"
                  type="text"
                  value={targetUserSearch}
                  onChange={(e) => setTargetUserSearch(e.target.value)}
                  placeholder="Filter akun tujuan berdasarkan nama / @username..."
                  className="field-input field-input-sm"
                />
                <Listbox
                  id="sa-guest-target-user"
                  size="sm"
                  ariaLabel="Akun login tujuan"
                  value={targetUserId}
                  onChange={setTargetUserId}
                  placeholder="-- Pilih akun peserta terdaftar --"
                  options={[
                    { value: '', label: '-- Pilih akun peserta terdaftar --' },
                    ...targetAccountOptions.map((u) => ({
                      value: u.id,
                      label: u.name,
                      meta: `@${u.username} - ${u.jenjangTarget}`,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--text-secondary)]">2. Filter, Urutkan &amp; Opsi Penetapan</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <SearchIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={guestSearch}
                        onChange={(e) => setGuestSearch(e.target.value)}
                        placeholder="Cari nama guest, token, atau ID..."
                        className="field-input field-input-sm pl-9"
                        aria-label="Cari sesi guest"
                      />
                    </div>
                    <Listbox
                      id="sa-guest-mode"
                      size="sm"
                      ariaLabel="Filter mode guest"
                      value={guestModeFilter}
                      onChange={setGuestModeFilter}
                      options={[
                        { value: 'all', label: 'Semua Mode' },
                        { value: 'simulasi_penuh', label: 'Simulasi Penuh' },
                        { value: 'flashcard', label: 'Flash Card' },
                        { value: 'blitz_sprint', label: 'Blitz Sprint' },
                        { value: 'subtes_drill', label: 'Drill Subtes' },
                        { value: 'review_salah', label: 'Review Salah' },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Listbox
                      id="sa-guest-status"
                      size="sm"
                      ariaLabel="Filter status sesi guest"
                      value={guestStatusFilter}
                      onChange={(v) => setGuestStatusFilter(v as 'all' | 'completed' | 'active')}
                      options={[
                        { value: 'all', label: 'Semua Status' },
                        { value: 'completed', label: 'Sudah Selesai' },
                        { value: 'active', label: 'Masih Aktif' },
                      ]}
                    />
                    <Listbox
                      id="sa-guest-integrity"
                      size="sm"
                      ariaLabel="Filter integritas guest"
                      value={guestIntegrityFilter}
                      onChange={(v) => setGuestIntegrityFilter(v as 'all' | 'clean' | 'warning' | 'flagged')}
                      options={[
                        { value: 'all', label: 'Semua Integritas' },
                        { value: 'clean', label: 'Clean' },
                        { value: 'warning', label: 'Warning' },
                        { value: 'flagged', label: 'Flagged' },
                      ]}
                    />
                    <Listbox
                      id="sa-guest-answered"
                      size="sm"
                      ariaLabel="Filter progres jawaban guest"
                      value={guestAnsweredFilter}
                      onChange={(v) => setGuestAnsweredFilter(v as 'all' | 'answered' | 'empty')}
                      options={[
                        { value: 'all', label: 'Semua Progres' },
                        { value: 'answered', label: 'Sudah Ada Jawaban' },
                        { value: 'empty', label: 'Kosong (0 Dijawab)' },
                      ]}
                    />
                  </div>
                  <SortControl<GuestSortKey>
                    id="sa-guest-sort"
                    label="Urutkan sesi guest"
                    sortBy={guestSortBy}
                    sortDir={guestSortDir}
                    onChangeSortBy={(v) => setGuestSortBy(v)}
                    onToggleDir={() => setGuestSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    options={[
                      { value: 'time', label: 'Waktu Selesai/Aktif' },
                      { value: 'started', label: 'Waktu Mulai' },
                      { value: 'score', label: 'Skor ProASN (%)' },
                      { value: 'points', label: 'Total Poin' },
                      { value: 'answered', label: 'Soal Terjawab' },
                      { value: 'correct', label: 'Jumlah Benar' },
                      { value: 'name', label: 'Nama Guest' },
                      { value: 'mode', label: 'Mode & Paket' },
                      { value: 'status', label: 'Status Sesi' },
                    ]}
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                      <Checkbox
                        checked={finalizeActiveOnAssign}
                        onChange={setFinalizeActiveOnAssign}
                        ariaLabel="Finalisasi otomatis sesi aktif yang sudah dijawab"
                      />
                      <span>Finalisasi otomatis sesi aktif yang sudah dijawab</span>
                    </label>
                    {visibleGuestAttempts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (allCurrentGuestPageSelected) {
                            setSelectedGuestIds((prev) => {
                              const next = new Set(prev);
                              for (const g of visibleGuestAttempts) next.delete(g.id);
                              return next;
                            });
                          } else {
                            setSelectedGuestIds((prev) => {
                              const next = new Set(prev);
                              for (const g of visibleGuestAttempts) {
                                if (next.size >= 50) break;
                                next.add(g.id);
                              }
                              return next;
                            });
                          }
                        }}
                        className="text-xs font-bold text-[var(--accent-text)] hover:underline"
                      >
                        {allCurrentGuestPageSelected
                          ? 'Batal Pilih Halaman Ini'
                          : `Pilih Halaman Ini (${visibleGuestAttempts.length})`}
                      </button>
                    )}
                    {selectedGuestIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedGuestIds(new Set())}
                        className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                      >
                        Bersihkan Pilihan ({selectedGuestIds.size})
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={assignBusy || selectedGuestIds.size === 0 || !targetUserId}
                    onClick={() => void handleAssignGuestAttempts()}
                    className="btn btn-primary btn-sm shrink-0"
                  >
                    {assignBusy ? 'Memindahkan...' : `Assign ${selectedGuestIds.size} Sesi ke Akun`}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {guestAttempts.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              Tidak ada sesi Guest unclaimed yang sesuai dengan filter.
            </div>
          ) : (
            <>
              {/* Mobile Guest Cards (< lg) */}
              <div className="lg:hidden space-y-3">
                {visibleGuestAttempts.map((a) => {
                  const checked = selectedGuestIds.has(a.id);
                  return (
                    <article
                      key={a.id}
                      className={`surface-panel p-4 space-y-2.5 ${checked ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/35' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                          <Checkbox
                            checked={checked}
                            onChange={() => toggleSelectGuestAttempt(a.id)}
                            ariaLabel={`Pilih sesi guest ${a.id}`}
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[var(--text-primary)] truncate">
                              {a.guestName || a.ownerName}
                            </div>
                            <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                              {a.guestPublicId ? `${a.guestPublicId} - ` : ''}
                              {a.guestTokenPrefix ? `token:${a.guestTokenPrefix}` : 'no-token'} - {a.id}
                            </div>
                          </div>
                        </label>
                        <IntegrityPill
                          status={a.integrityStatus}
                          violationCount={a.violationCount}
                          appealApproved={Boolean(a.appealApprovedAt)}
                        />
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {formatModePacket(a)} - {formatAttemptStatusLabel(a.status)} -{' '}
                        <span className="font-mono-num">{formatTs(a.finishedAt || a.startedAt)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 text-xs font-mono-num">
                        <span>
                          <strong className="text-[var(--accent-text)]">
                            {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : 'Profil'}
                          </strong>{' '}
                          - {a.pointsTotal} pts ({a.answeredCount}/{a.totalQuestions})
                        </span>
                        <AttemptReportLink attemptId={a.id} status={a.status} variant="compact" />
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Guest Table (>= lg) */}
              <div className="hidden lg:block surface-panel overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-3 w-10 text-center">Pilih</th>
                      <SortTh
                        label="Guest & Token"
                        active={guestSortBy === 'name'}
                        dir={guestSortDir}
                        onClick={() => toggleSort(guestSortBy, 'name', guestSortDir, setGuestSortBy, setGuestSortDir, 'asc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Mode & Status"
                        active={guestSortBy === 'mode' || guestSortBy === 'status'}
                        dir={guestSortDir}
                        onClick={() => toggleSort(guestSortBy, 'mode', guestSortDir, setGuestSortBy, setGuestSortDir, 'asc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Skor / Progres"
                        active={guestSortBy === 'score' || guestSortBy === 'points' || guestSortBy === 'answered'}
                        dir={guestSortDir}
                        onClick={() => toggleSort(guestSortBy, 'score', guestSortDir, setGuestSortBy, setGuestSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <th className="py-3 px-3 font-semibold">Integritas</th>
                      <SortTh
                        label="Waktu"
                        active={guestSortBy === 'time' || guestSortBy === 'started'}
                        dir={guestSortDir}
                        onClick={() => toggleSort(guestSortBy, 'time', guestSortDir, setGuestSortBy, setGuestSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <th className="py-3 px-4 font-semibold text-right">Rapor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {visibleGuestAttempts.map((a) => {
                      const checked = selectedGuestIds.has(a.id);
                      return (
                        <tr
                          key={a.id}
                          className={`transition-colors ${checked ? 'bg-[var(--accent-soft)]/50' : 'hover:bg-[var(--surface-subtle)]/70'}`}
                        >
                          <td className="py-3 px-3 text-center">
                            <Checkbox
                              checked={checked}
                              onChange={() => toggleSelectGuestAttempt(a.id)}
                              ariaLabel={`Pilih sesi guest ${a.id}`}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-[var(--text-primary)]">{a.guestName || a.ownerName}</div>
                            <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                              {a.guestPublicId ? `${a.guestPublicId} - ` : ''}
                              {a.guestTokenPrefix ? `token:${a.guestTokenPrefix}` : 'no-token'} - {a.id}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[var(--text-primary)]">{formatModePacket(a)}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {formatAttemptStatusLabel(a.status)}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                            <div className="font-bold text-[var(--accent-text)]">
                              {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : 'Profil'} - {a.pointsTotal} pts
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {a.answeredCount}/{a.totalQuestions} dijawab ({a.correctCount} benar)
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <IntegrityPill
                              status={a.integrityStatus}
                              violationCount={a.violationCount}
                              appealApproved={Boolean(a.appealApprovedAt)}
                            />
                          </td>
                          <td className="py-3 px-3 font-mono-num text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                            {formatTs(a.finishedAt || a.startedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <AttemptReportLink attemptId={a.id} status={a.status} variant="compact" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                id="sa-guest-page"
                totalItems={guestAttempts.length}
                page={guestPagination.safePage}
                pageSize={guestPageSize}
                onPageChange={setGuestPage}
                onPageSizeChange={(next) => {
                  setGuestPageSize(next);
                  setGuestPage(1);
                }}
                itemLabel="sesi guest"
              />
            </>
          )}
        </section>
      )}

      {/* TAB 4: MANAJEMEN AKUN */}
      {activeTab === 'users' && (
        <section className="space-y-4">
          <div className="surface-panel p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <SearchIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama, @username, email, instansi, jabatan, atau ID..."
                  className="field-input field-input-sm pl-9"
                  aria-label="Cari akun pengguna"
                />
              </div>
              <button
                type="button"
                onClick={() => setCreateUserOpen(true)}
                className="btn btn-primary btn-sm shrink-0"
              >
                <UsersIcon className="w-4 h-4" />
                <span>Buat Akun Baru</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5">
              <div className="xl:col-span-2">
                <Listbox
                  id="sa-usr-role"
                  size="sm"
                  ariaLabel="Filter role akun"
                  value={userRoleFilter}
                  onChange={(v) => setUserRoleFilter(v as 'all' | 'superadmin' | 'user' | 'disabled')}
                  options={[
                    { value: 'all', label: 'Semua Role & Status' },
                    { value: 'superadmin', label: 'Superadmin' },
                    { value: 'user', label: 'Peserta Aktif' },
                    { value: 'disabled', label: 'Akun Nonaktif' },
                  ]}
                />
              </div>
              <div className="xl:col-span-2">
                <Listbox
                  id="sa-usr-jenjang"
                  size="sm"
                  ariaLabel="Filter jenjang target"
                  value={userJenjangFilter}
                  onChange={setUserJenjangFilter}
                  options={[
                    { value: 'all', label: 'Semua Jenjang' },
                    ...JENJANG_OPTIONS.map((j) => ({ value: j, label: j })),
                  ]}
                />
              </div>
              <div className="xl:col-span-2">
                <Listbox
                  id="sa-usr-auth"
                  size="sm"
                  ariaLabel="Filter metode autentikasi"
                  value={userAuthFilter}
                  onChange={(v) => setUserAuthFilter(v as 'all' | 'password' | 'google' | 'both')}
                  options={[
                    { value: 'all', label: 'Semua Metode Auth' },
                    { value: 'password', label: 'Punya Password' },
                    { value: 'google', label: 'Terhubung Google' },
                    { value: 'both', label: 'Password + Google' },
                  ]}
                />
              </div>
              <div className="xl:col-span-3">
                <Listbox
                  id="sa-usr-activity"
                  size="sm"
                  ariaLabel="Filter aktivitas akun"
                  value={userActivityFilter}
                  onChange={(v) => setUserActivityFilter(v as 'all' | 'tested' | 'never_tested' | 'has_flagged')}
                  options={[
                    { value: 'all', label: 'Semua Aktivitas' },
                    { value: 'tested', label: 'Sudah Pernah Selesai Tes' },
                    { value: 'never_tested', label: 'Belum Pernah Tes' },
                    { value: 'has_flagged', label: 'Punya Sesi Flagged' },
                  ]}
                />
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <SortControl<UserSortKey>
                  id="sa-usr-sort"
                  label="Urutkan akun pengguna"
                sortBy={userSortBy}
                sortDir={userSortDir}
                onChangeSortBy={(v) => setUserSortBy(v)}
                onToggleDir={() => setUserSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                options={[
                  { value: 'xp', label: 'Total XP' },
                  { value: 'best_sim', label: 'Skor Simulasi Terbaik' },
                  { value: 'streak', label: 'Best Streak' },
                  { value: 'completed', label: 'Jumlah Sesi Selesai' },
                  { value: 'total_att', label: 'Total Sesi' },
                  { value: 'flagged', label: 'Jumlah Flagged' },
                  { value: 'last_active', label: 'Aktivitas Terakhir' },
                  { value: 'created', label: 'Tanggal Daftar' },
                  { value: 'name', label: 'Nama Lengkap' },
                  { value: 'username', label: 'Username' },
                  { value: 'email', label: 'Email' },
                  { value: 'instansi', label: 'Instansi' },
                  { value: 'role', label: 'Role & Status' },
                ]}
              />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                Menampilkan <strong className="font-mono-num text-[var(--text-primary)]">{filteredUsers.length}</strong> dari{' '}
                <strong className="font-mono-num text-[var(--text-primary)]">{users.length}</strong> akun terdaftar
              </span>
              {(userSearch ||
                userRoleFilter !== 'all' ||
                userJenjangFilter !== 'all' ||
                userAuthFilter !== 'all' ||
                userActivityFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setUserSearch('');
                    setUserRoleFilter('all');
                    setUserJenjangFilter('all');
                    setUserAuthFilter('all');
                    setUserActivityFilter('all');
                  }}
                  className="text-xs font-bold text-[var(--accent-text)] hover:underline"
                >
                  Reset Filter Akun
                </button>
              )}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              Tidak ada akun yang sesuai dengan filter.
            </div>
          ) : (
            <>
              {/* Mobile Cards (< lg) */}
              <div className="lg:hidden space-y-3">
                {visibleUsers.map((u) => {
                  const isSelf = u.id === user?.id;
                  const protectedUser = u.isRootSuperadmin || isSelf;
                  return (
                    <article key={u.id} className="surface-panel p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            avatarType={u.avatarType}
                            avatarValue={u.avatarValue}
                            name={u.name}
                            sizeClass="w-10 h-10"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[var(--text-primary)] truncate">{u.name}</div>
                            <div className="text-xs font-mono-num text-[var(--accent-text)] truncate">@{u.username}</div>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-[11px] text-[var(--text-secondary)] truncate max-w-[190px]">{u.email}</span>
                              <button
                                type="button"
                                onClick={() => copyText(u.email, 'Email')}
                                className="text-[10px] font-bold text-[var(--accent-text)] underline"
                              >
                                Salin
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-[var(--radius-xs)] text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
                              u.role === 'superadmin'
                                ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]'
                                : 'bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {u.isRootSuperadmin ? 'Superadmin Utama' : u.role === 'superadmin' ? 'Superadmin' : 'Peserta'}
                          </span>
                          {u.isDisabled && (
                            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] text-[10px] font-bold uppercase whitespace-nowrap shrink-0">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-[var(--text-secondary)] space-y-0.5">
                        <div>{u.instansi} - {u.jenjangTarget}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Auth: {u.hasPassword ? 'Sandi' : ''}{u.hasPassword && u.hasGoogle ? ' + ' : ''}{u.hasGoogle ? 'Google' : ''}
                          {' | '}Daftar: {formatTs(u.createdAt)}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 surface-subtle p-2 text-center font-mono-num">
                        <div>
                          <div className="text-[10px] uppercase text-[var(--text-muted)]">Sesi</div>
                          <div className="text-xs font-bold">{u.completedAttempts}/{u.totalAttempts}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-[var(--text-muted)]">Best Sim</div>
                          <div className="text-xs font-bold text-[var(--accent-text)]">
                            {u.bestSimScore !== null ? `${u.bestSimScore.toFixed(1)}%` : '-'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-[var(--text-muted)]">XP / Streak</div>
                          <div className="text-xs font-bold">{u.xp} / {u.streakBest}x</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => void handleOpenUserDetail(u)} className="btn btn-primary btn-sm flex-1">
                          Detail Akun
                        </button>
                        <button type="button" onClick={() => openEditUserModal(u)} className="btn btn-secondary btn-sm">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdTarget(u);
                            setResetPwdValue('');
                            setResetPwdRevoke(!isSelf);
                          }}
                          className="btn btn-secondary btn-sm"
                        >
                          Ganti Sandi
                        </button>
                        {!protectedUser && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(u);
                              setDeleteConfirmUsername('');
                            }}
                            className="btn btn-danger btn-sm"
                            aria-label={`Hapus akun ${u.username}`}
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Table (>= lg) */}
              <div className="hidden lg:block surface-panel overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <SortTh
                        label="Pengguna"
                        active={userSortBy === 'name' || userSortBy === 'username' || userSortBy === 'email'}
                        dir={userSortDir}
                        onClick={() => toggleSort(userSortBy, 'name', userSortDir, setUserSortBy, setUserSortDir, 'asc')}
                        className="py-3 px-4"
                      />
                      <SortTh
                        label="Instansi & Target"
                        active={userSortBy === 'instansi'}
                        dir={userSortDir}
                        onClick={() => toggleSort(userSortBy, 'instansi', userSortDir, setUserSortBy, setUserSortDir, 'asc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Role & Status"
                        active={userSortBy === 'role'}
                        dir={userSortDir}
                        onClick={() => toggleSort(userSortBy, 'role', userSortDir, setUserSortBy, setUserSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <SortTh
                        label="Statistik"
                        active={
                          userSortBy === 'xp' ||
                          userSortBy === 'best_sim' ||
                          userSortBy === 'streak' ||
                          userSortBy === 'completed' ||
                          userSortBy === 'last_active' ||
                          userSortBy === 'flagged'
                        }
                        dir={userSortDir}
                        onClick={() => toggleSort(userSortBy, 'xp', userSortDir, setUserSortBy, setUserSortDir, 'desc')}
                        className="py-3 px-3"
                      />
                      <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {visibleUsers.map((u) => {
                      const isSelf = u.id === user?.id;
                      const protectedUser = u.isRootSuperadmin || isSelf;
                      return (
                        <tr key={u.id} className="hover:bg-[var(--surface-subtle)]/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                avatarType={u.avatarType}
                                avatarValue={u.avatarValue}
                                name={u.name}
                                sizeClass="w-8 h-8"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[var(--text-primary)]">{u.name}</div>
                                <div className="text-[11px] font-mono-num text-[var(--accent-text)]">@{u.username}</div>
                                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                                  <span className="truncate max-w-[200px]">{u.email}</span>
                                  <button
                                    type="button"
                                    onClick={() => copyText(u.email, 'Email')}
                                    className="text-[10px] font-bold text-[var(--accent-text)] hover:underline shrink-0"
                                  >
                                    Salin
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-[150px]">
                            <div className="text-[var(--text-primary)]">{u.instansi}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {u.jabatan} - {u.jenjangTarget}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                              Auth: {u.hasPassword ? 'Sandi' : ''}{u.hasPassword && u.hasGoogle ? ' + ' : ''}{u.hasGoogle ? 'Google' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex flex-wrap gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-[var(--radius-xs)] text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
                                  u.role === 'superadmin'
                                    ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]'
                                    : 'bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {u.isRootSuperadmin ? 'Superadmin Utama' : u.role === 'superadmin' ? 'Superadmin' : 'Peserta'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-[var(--radius-xs)] text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
                                  u.isDisabled
                                    ? 'bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)]'
                                    : 'bg-[var(--status-success-soft)] border border-[var(--status-success-border)] text-[var(--status-success-text)]'
                                }`}
                              >
                                {u.isDisabled ? 'Nonaktif' : 'Aktif'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-num">
                            <div className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {u.xp} XP - {u.streakBest}x streak - {u.completedAttempts} selesai
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              Best Sim: {u.bestSimScore !== null ? `${u.bestSimScore.toFixed(1)}%` : '-'}
                              {u.flaggedCount > 0 ? ` - ${u.flaggedCount} flagged` : ''}
                              {u.lastActivityAt ? ` - Aktif ${formatTs(u.lastActivityAt)}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleOpenUserDetail(u)}
                                className="btn btn-primary btn-sm whitespace-nowrap"
                              >
                                Detail
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="btn btn-secondary btn-sm whitespace-nowrap"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetPwdTarget(u);
                                  setResetPwdValue('');
                                  setResetPwdRevoke(!isSelf);
                                }}
                                className="btn btn-secondary btn-sm whitespace-nowrap"
                                title="Reset kata sandi"
                              >
                                <KeyIcon className="w-3.5 h-3.5" />
                                <span>Sandi</span>
                              </button>
                              <button
                                type="button"
                                disabled={protectedUser}
                                onClick={() => {
                                  setDeleteTarget(u);
                                  setDeleteConfirmUsername('');
                                }}
                                title={protectedUser ? 'Akun ini dilindungi dari penghapusan' : 'Hapus akun permanen'}
                                className="btn btn-danger btn-sm"
                                aria-label={`Hapus akun ${u.username}`}
                              >
                                <TrashIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                id="sa-usr-page"
                totalItems={filteredUsers.length}
                page={usersPagination.safePage}
                pageSize={usersPageSize}
                onPageChange={setUsersPage}
                onPageSizeChange={(next) => {
                  setUsersPageSize(next);
                  setUsersPage(1);
                }}
                itemLabel="akun"
              />
            </>
          )}
        </section>
      )}

      {/* MODAL: APPROVE APPEAL */}
      {appealModalAttempt &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Loloskan Banding"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !appealBusyId && setAppealModalAttempt(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-md w-full p-5 sm:p-6 space-y-4 modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Loloskan Banding Anti-Cheat
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Sesi <strong>{appealModalAttempt.ownerName}</strong> ({formatModePacket(appealModalAttempt)}) akan diubah ke status{' '}
                <strong>Clean</strong>, mengembalikan visibilitas di Papan Peringkat, dan mengkreditkan XP (jika belum pernah dikreditkan).
              </p>
              <form onSubmit={handleConfirmApproveAppeal} className="space-y-3">
                <div>
                  <label htmlFor="appeal-note-input" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Catatan Audit Banding (Opsional)
                  </label>
                  <input
                    id="appeal-note-input"
                    type="text"
                    maxLength={300}
                    value={appealNoteInput}
                    onChange={(e) => setAppealNoteInput(e.target.value)}
                    className="field-input"
                    placeholder="Alasan / keterangan pelolosan banding"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(appealBusyId)}
                    onClick={() => setAppealModalAttempt(null)}
                    className="btn btn-secondary btn-sm"
                  >
                    Batal
                  </button>
                  <button type="submit" disabled={Boolean(appealBusyId)} className="btn btn-primary btn-sm">
                    {appealBusyId ? 'Memproses...' : 'Loloskan Sekarang'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: USER DETAIL & ATTEMPTS */}
      {userDetailModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail Akun dan Hasil Peserta"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setUserDetailModal(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-3xl w-full max-h-[88dvh] overflow-y-auto p-5 sm:p-6 space-y-4 modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  avatarType={userDetailModal.user.avatarType}
                  avatarValue={userDetailModal.user.avatarValue}
                  name={userDetailModal.user.name}
                  sizeClass="w-11 h-11"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)] truncate">
                    {userDetailModal.user.name}
                  </h2>
                  <div className="text-xs font-mono-num text-[var(--accent-text)] flex flex-wrap items-center gap-2">
                    <span>@{userDetailModal.user.username}</span>
                    <span className="text-[var(--text-muted)]">|</span>
                    <span className="text-[var(--text-primary)]">{userDetailModal.user.email}</span>
                    <button
                      type="button"
                      onClick={() => copyText(userDetailModal.user.email, 'Email')}
                      className="text-[11px] font-bold underline"
                    >
                      Salin Email
                    </button>
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setUserDetailModal(null)} className="btn btn-secondary btn-sm">
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 surface-subtle p-3.5 text-xs">
              <div>
                <div className="text-[var(--text-muted)]">User ID</div>
                <div className="font-mono-num text-[11px] font-semibold text-[var(--text-primary)] break-all">
                  {userDetailModal.user.id}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Role &amp; Status</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {userDetailModal.user.isRootSuperadmin ? 'Superadmin Utama' : userDetailModal.user.role} -{' '}
                  {userDetailModal.user.isDisabled ? 'Nonaktif' : 'Aktif'}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">XP / Best Streak</div>
                <div className="font-mono-num font-bold text-[var(--accent-text)]">
                  {userDetailModal.user.xp} XP / {userDetailModal.user.streakBest}x
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Soal Lemah / Bookmark</div>
                <div className="font-mono-num font-bold text-[var(--text-primary)]">
                  {userDetailModal.weakSpotCount} butir
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Instansi &amp; Jabatan</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {userDetailModal.user.instansi} ({userDetailModal.user.jabatan})
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Jenjang Target</div>
                <div className="font-semibold text-[var(--text-primary)]">{userDetailModal.user.jenjangTarget}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Metode Login</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {userDetailModal.user.hasPassword ? 'Password' : 'Tanpa Password'}
                  {userDetailModal.user.hasGoogle ? ' + Google OAuth' : ''}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Terdaftar / Update</div>
                <div className="font-mono-num text-[11px] text-[var(--text-primary)]">
                  {formatTs(userDetailModal.user.createdAt)} / {formatTs(userDetailModal.user.updatedAt)}
                </div>
              </div>
              {userDetailModal.user.bio && (
                <div className="sm:col-span-2 lg:col-span-4 border-t border-[var(--border-subtle)] pt-2">
                  <div className="text-[var(--text-muted)]">Bio</div>
                  <div className="text-[var(--text-primary)]">{userDetailModal.user.bio}</div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const u = userDetailModal.user;
                  setUserDetailModal(null);
                  openEditUserModal(u);
                }}
                className="btn btn-secondary btn-sm"
              >
                Edit Lengkap
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = userDetailModal.user;
                  setUserDetailModal(null);
                  setResetPwdTarget(u);
                  setResetPwdValue('');
                  setResetPwdRevoke(u.id !== user?.id);
                }}
                className="btn btn-secondary btn-sm"
              >
                <KeyIcon className="w-3.5 h-3.5" />
                <span>Ganti Password</span>
              </button>
              {userDetailModal.user.id !== user?.id && (
                <button
                  type="button"
                  disabled={revokeBusyId === userDetailModal.user.id}
                  onClick={() => void handleRevokeSessions(userDetailModal.user)}
                  className="btn btn-secondary btn-sm"
                >
                  {revokeBusyId === userDetailModal.user.id ? 'Mencabut...' : 'Cabut Sesi Login'}
                </button>
              )}
              <Link
                to={`/AsesmenProASN/profil/${userDetailModal.user.username}`}
                onClick={() => setUserDetailModal(null)}
                className="btn btn-secondary btn-sm"
              >
                Profil Publik
              </Link>
              <button
                type="button"
                onClick={() => {
                  setResultUserFilterId(userDetailModal.user.id);
                  setActiveTab('results');
                  setUserDetailModal(null);
                }}
                className="btn btn-secondary btn-sm"
              >
                Filter di Tab Semua Hasil
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                Riwayat Sesi ({sortedDetailAttempts.length})
              </div>
              {userDetailModal.attempts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Listbox
                    id="sa-detail-mode"
                    size="sm"
                    ariaLabel="Filter mode riwayat peserta"
                    value={detailModeFilter}
                    onChange={setDetailModeFilter}
                    options={[
                      { value: 'all', label: 'Semua Mode' },
                      { value: 'simulasi_penuh', label: 'Simulasi Penuh' },
                      { value: 'flashcard', label: 'Flash Card' },
                      { value: 'blitz_sprint', label: 'Blitz Sprint' },
                      { value: 'subtes_drill', label: 'Drill Subtes' },
                      { value: 'review_salah', label: 'Review Salah' },
                    ]}
                  />
                  <SortControl<DetailAttemptSortKey>
                    id="sa-detail-sort"
                    label="Urutkan riwayat peserta"
                    sortBy={detailSortBy}
                    sortDir={detailSortDir}
                    onChangeSortBy={(v) => setDetailSortBy(v)}
                    onToggleDir={() => setDetailSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    options={[
                      { value: 'time', label: 'Waktu Sesi' },
                      { value: 'score', label: 'Skor (%)' },
                      { value: 'points', label: 'Total Poin' },
                      { value: 'violations', label: 'Pelanggaran' },
                    ]}
                  />
                </div>
              )}
            </div>

            {userDetailLoading ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">Memuat riwayat sesi peserta...</div>
            ) : sortedDetailAttempts.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                {userDetailModal.attempts.length === 0
                  ? 'Peserta ini belum memiliki riwayat latihan.'
                  : 'Tidak ada sesi yang sesuai dengan filter mode.'}
              </div>
            ) : (
              <div className="space-y-2">
                {visibleDetailAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{formatModePacket(a)}</span>
                        <IntegrityPill
                          status={a.integrityStatus}
                          violationCount={a.violationCount}
                          appealApproved={Boolean(a.appealApprovedAt)}
                        />
                      </div>
                      <div className="text-[var(--text-muted)] font-mono-num">
                        Skor {a.scoreOverall !== null ? `${a.scoreOverall.toFixed(1)}%` : 'Profil'} - {a.pointsTotal} pts -{' '}
                        {a.answeredCount}/{a.totalQuestions} soal - {formatTs(a.finishedAt || a.startedAt)}
                      </div>
                    </div>
                    <AttemptReportLink
                      attemptId={a.id}
                      status={a.status}
                      variant="detail"
                      onClick={() => setUserDetailModal(null)}
                    />
                  </div>
                ))}
                <PaginationBar
                  id="sa-detail-page"
                  compact
                  totalItems={sortedDetailAttempts.length}
                  page={detailPagination.safePage}
                  pageSize={detailPageSize}
                  pageSizeOptions={[5, 10, 20, 50]}
                  onPageChange={setDetailPage}
                  onPageSizeChange={(next) => {
                    setDetailPageSize(next);
                    setDetailPage(1);
                  }}
                  itemLabel="sesi"
                />
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: CREATE USER */}
      {createUserOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Buat Akun Baru"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !createBusy && setCreateUserOpen(false)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">Buat Akun Baru</h2>
              <form onSubmit={handleCreateUser} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={createForm.name}
                      onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Username</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      value={createForm.username}
                      onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                      className="field-input"
                      placeholder="huruf_angka_underscore"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={createForm.email}
                      onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Kata Sandi</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={createForm.password}
                      onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                      className="field-input"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Listbox
                    id="sa-create-jenjang"
                    size="md"
                    label="Jenjang Target"
                    value={createForm.jenjang_target}
                    onChange={(v) => setCreateForm((f) => ({ ...f, jenjang_target: v }))}
                    options={JENJANG_OPTIONS.map((j) => ({ value: j, label: j }))}
                  />
                  <Listbox
                    id="sa-create-role"
                    size="md"
                    label="Role Akun"
                    value={createForm.role}
                    onChange={(v) => setCreateForm((f) => ({ ...f, role: v as 'user' | 'superadmin' }))}
                    options={[
                      { value: 'user', label: 'Peserta (user)' },
                      { value: 'superadmin', label: 'Superadmin' },
                    ]}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Instansi</label>
                    <input
                      type="text"
                      value={createForm.instansi}
                      onChange={(e) => setCreateForm((f) => ({ ...f, instansi: e.target.value }))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Jabatan</label>
                    <input
                      type="text"
                      value={createForm.jabatan}
                      onChange={(e) => setCreateForm((f) => ({ ...f, jabatan: e.target.value }))}
                      className="field-input"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" disabled={createBusy} onClick={() => setCreateUserOpen(false)} className="btn btn-secondary btn-sm">
                    Batal
                  </button>
                  <button type="submit" disabled={createBusy} className="btn btn-primary btn-sm">
                    {createBusy ? 'Menyimpan...' : 'Buat Akun'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: EDIT USER */}
      {editUserTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Akun Pengguna"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !editBusy && setEditUserTarget(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Edit Akun @{editUserTarget.username}
              </h2>
              {editUserTarget.isRootSuperadmin && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] text-[10px] font-bold uppercase whitespace-nowrap shrink-0">
                  Superadmin Utama
                </span>
              )}
            </div>

            <form onSubmit={handleSaveEditUser} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Username</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    disabled={editUserTarget.isRootSuperadmin}
                    value={editForm.username}
                    onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                    className="field-input font-mono-num disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Email Akun</label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  className="field-input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Instansi</label>
                  <input
                    type="text"
                    required
                    value={editForm.instansi}
                    onChange={(e) => setEditForm((f) => ({ ...f, instansi: e.target.value }))}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Jabatan</label>
                  <input
                    type="text"
                    required
                    value={editForm.jabatan}
                    onChange={(e) => setEditForm((f) => ({ ...f, jabatan: e.target.value }))}
                    className="field-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Bio</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={editForm.bio}
                  onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                  className="field-input min-h-[64px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Listbox
                  id="sa-edit-jenjang"
                  size="md"
                  label="Jenjang Target"
                  value={editForm.jenjang_target}
                  onChange={(v) => setEditForm((f) => ({ ...f, jenjang_target: v }))}
                  options={JENJANG_OPTIONS.map((j) => ({ value: j, label: j }))}
                />
                <Listbox
                  id="sa-edit-role"
                  size="md"
                  label="Role"
                  value={editForm.role}
                  disabled={editUserTarget.isRootSuperadmin || editUserTarget.id === user?.id}
                  onChange={(v) => setEditForm((f) => ({ ...f, role: v as 'user' | 'superadmin' }))}
                  options={[
                    { value: 'user', label: 'Peserta' },
                    { value: 'superadmin', label: 'Superadmin' },
                  ]}
                />
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">XP</label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    value={editForm.xp}
                    onChange={(e) => setEditForm((f) => ({ ...f, xp: e.target.value }))}
                    className="field-input font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Best Streak</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={editForm.streak_best}
                    onChange={(e) => setEditForm((f) => ({ ...f, streak_best: e.target.value }))}
                    className="field-input font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Ganti Password Baru (Opsional)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    maxLength={100}
                    value={editForm.new_password}
                    onChange={(e) => setEditForm((f) => ({ ...f, new_password: e.target.value }))}
                    placeholder="Kosongkan jika tidak diubah"
                    className="field-input"
                  />
                </div>
                <Listbox
                  id="sa-edit-avatar"
                  size="md"
                  label="Reset Avatar Preset (Opsional)"
                  value={editForm.avatar_preset}
                  onChange={(v) => setEditForm((f) => ({ ...f, avatar_preset: v }))}
                  options={[
                    { value: '', label: 'Pertahankan Avatar Saat Ini' },
                    ...Array.from({ length: 16 }, (_, idx) => {
                      const code = `asn-${String(idx + 1).padStart(2, '0')}`;
                      return { value: code, label: code.toUpperCase() };
                    }),
                  ]}
                />
              </div>

              <div className="space-y-2.5 pt-1">
                {editUserTarget.hasGoogle && (
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                    <Checkbox
                      checked={editForm.unlink_google}
                      onChange={(checked) => setEditForm((f) => ({ ...f, unlink_google: checked }))}
                      ariaLabel="Putuskan tautan Login Google"
                    />
                    <span>Putuskan tautan Login Google (google_sub)</span>
                  </label>
                )}

                <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                  <Checkbox
                    tone="danger"
                    checked={editForm.is_disabled}
                    disabled={editUserTarget.isRootSuperadmin || editUserTarget.id === user?.id}
                    onChange={(checked) => setEditForm((f) => ({ ...f, is_disabled: checked }))}
                    ariaLabel="Nonaktifkan akun ini"
                  />
                  <span>Nonaktifkan akun ini (cabut semua sesi dan blokir login)</span>
                </label>
              </div>

              {(editUserTarget.isRootSuperadmin || editUserTarget.id === user?.id) && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Role dan status aktif Superadmin utama / akun yang sedang Anda pakai terkunci demi keamanan sistem.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={editBusy} onClick={() => setEditUserTarget(null)} className="btn btn-secondary btn-sm">
                  Batal
                </button>
                <button type="submit" disabled={editBusy} className="btn btn-primary btn-sm">
                  {editBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: RESET PASSWORD */}
      {resetPwdTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reset Kata Sandi"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !resetPwdBusy && setResetPwdTarget(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-md w-full p-5 sm:p-6 space-y-4 modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Reset Kata Sandi @{resetPwdTarget.username}
              </h2>
              <form onSubmit={handleResetPassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Kata Sandi Baru (minimal 6 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={100}
                    value={resetPwdValue}
                    onChange={(e) => setResetPwdValue(e.target.value)}
                    className="field-input"
                    placeholder="Masukkan kata sandi baru"
                  />
                </div>
                {resetPwdTarget.id !== user?.id && (
                  <label className="inline-flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                    <Checkbox
                      checked={resetPwdRevoke}
                      onChange={setResetPwdRevoke}
                      ariaLabel="Cabut seluruh sesi login aktif akun ini"
                    />
                    <span>Cabut seluruh sesi login aktif akun ini</span>
                  </label>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" disabled={resetPwdBusy} onClick={() => setResetPwdTarget(null)} className="btn btn-secondary btn-sm">
                    Batal
                  </button>
                  <button type="submit" disabled={resetPwdBusy} className="btn btn-primary btn-sm">
                    {resetPwdBusy ? 'Memproses...' : 'Reset Sandi'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: DELETE USER */}
      {deleteTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hapus Akun Permanen"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !deleteBusy && setDeleteTarget(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-md w-full p-5 sm:p-6 space-y-4 border border-[var(--status-danger-border)] modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-lg font-extrabold text-[var(--status-danger-text)]">
                Hapus Akun Permanen
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Tindakan ini menghapus akun <strong>{deleteTarget.name}</strong> (<code>@{deleteTarget.username}</code>), sesi login, dan seluruh riwayat latihannya secara permanen.
              </p>
              <form onSubmit={handleDeleteUser} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Ketik <span className="font-mono-num font-bold text-[var(--text-primary)]">{deleteTarget.username}</span> untuk konfirmasi
                  </label>
                  <input
                    type="text"
                    required
                    value={deleteConfirmUsername}
                    onChange={(e) => setDeleteConfirmUsername(e.target.value)}
                    className="field-input"
                    placeholder={deleteTarget.username}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" disabled={deleteBusy} onClick={() => setDeleteTarget(null)} className="btn btn-secondary btn-sm">
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={deleteBusy || deleteConfirmUsername.trim() !== deleteTarget.username}
                    className="btn btn-danger btn-sm"
                  >
                    {deleteBusy ? 'Menghapus...' : 'Hapus Permanen'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      {/* MODAL: DELETE ATTEMPT */}
      {deleteAttemptTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hapus Sesi Permanen"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !deleteAttemptBusy && setDeleteAttemptTarget(null)}
          >
            <div
              className="surface-panel shadow-[var(--shadow-modal)] max-w-md w-full p-5 sm:p-6 space-y-4 border border-[var(--status-danger-border)] modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-lg font-extrabold text-[var(--status-danger-text)]">
                Hapus Sesi Latihan
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Sesi <code>{deleteAttemptTarget.id}</code> milik <strong>{deleteAttemptTarget.ownerName}</strong> ({formatModePacket(deleteAttemptTarget)}) akan dihapus permanen dari sistem dan Leaderboard.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleteAttemptBusy}
                  onClick={() => setDeleteAttemptTarget(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleteAttemptBusy}
                  onClick={() => void handleConfirmDeleteAttempt()}
                  className="btn btn-danger btn-sm"
                >
                  {deleteAttemptBusy ? 'Menghapus...' : 'Hapus Sesi'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
