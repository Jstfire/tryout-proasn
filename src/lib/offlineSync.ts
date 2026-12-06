import { loadCachedAuthUser, loadPersistentSessionToken, savePersistentSession } from './authPersistence';
import {
  getAllKnownGuestTokens,
  getDeviceGuestToken,
  getGuestTokenForAttempt,
  loadGuestIdentity,
  saveGuestIdentity,
  upsertLocalGuestAttempt,
} from './guestPersistence';
import {
  getOfflineProgress,
  isSyncableOfflineAttempt,
  listOfflineAttempts,
  listUnsyncedOfflineAttempts,
  markOfflineAttemptSynced,
  setOfflineAttemptSyncError,
  type OfflineAttempt,
} from './offlineStore';

export interface SyncBatchSummary {
  attempted: number;
  synced: number;
  syncedGuest: number;
  alreadySynced: number;
  needsLogin: boolean;
  offline: boolean;
  error: string | null;
  syncedIds: string[];
  failedIds: string[];
}

let inFlightSync: Promise<SyncBatchSummary> | null = null;

function cleanResponseMs(v: number | null | undefined): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(3_600_000, Math.max(0, Math.round(v)));
}

function cleanFinishReason(
  raw: string | null | undefined
): 'manual' | 'subtest_complete' | 'auto_expired' | 'offline_sync' {
  if (raw === 'manual' || raw === 'subtest_complete' || raw === 'auto_expired') return raw;
  return 'offline_sync';
}

function buildSyncPayload(
  attempt: OfflineAttempt,
  bookmarkedIds: string[],
  extra: { asGuest: boolean; guestTokens?: string[] }
) {
  return {
    clientAttemptId: attempt.id,
    asGuest: extra.asGuest,
    guestName: extra.asGuest ? attempt.guest_name ?? null : null,
    guestTokens: extra.guestTokens && extra.guestTokens.length > 0 ? extra.guestTokens : undefined,
    finishReason: cleanFinishReason(attempt.finish_reason),
    mode: attempt.mode,
    setId: attempt.set_id ?? null,
    subtestFilter: attempt.subtest_filter ?? null,
    startedAt: Math.round(attempt.started_at),
    finishedAt: typeof attempt.finished_at === 'number' ? Math.round(attempt.finished_at) : Date.now(),
    violationCount: attempt.violation_count || 0,
    integrityEvents: (attempt.integrity_events || []).slice(0, 50),
    subtests: attempt.subtests.map((s) => ({
      subtest_idx: s.subtest_idx,
      subtest_id: s.subtest_id,
      section_code: s.section_code,
      title: s.title,
      is_scorable: s.is_scorable,
      question_count: s.question_count,
      duration_sec: s.duration_sec,
      status: s.status,
      started_at: s.started_at ?? null,
      deadline_at: s.deadline_at ?? null,
      completed_at: s.completed_at ?? null,
    })),
    items: attempt.items.map((it) => {
      const disp =
        typeof it.selected_display_key === 'string'
          ? (it.selected_display_key.trim().toUpperCase() as 'A' | 'B' | 'C' | 'D' | 'E' | 'F')
          : null;
      const canon =
        typeof it.selected_canonical_key === 'string'
          ? (it.selected_canonical_key.trim().toUpperCase() as 'A' | 'B' | 'C' | 'D' | 'E' | 'F')
          : null;
      return {
        id: it.id,
        subtest_idx: it.subtest_idx,
        item_order: it.item_order,
        question_id: it.question_id,
        option_map_json: it.option_map_json,
        selected_display_key: disp,
        selected_canonical_key: canon,
        slider_value:
          it.answered_at !== null && typeof it.earned_score === 'number' && it.max_score === 100
            ? Math.max(0, Math.min(100, Math.round(it.earned_score)))
            : null,
        response_ms: cleanResponseMs(it.response_ms),
        served_at: it.served_at ?? null,
        expires_at: it.expires_at ?? null,
        answered_at: it.answered_at ?? null,
      };
    }),
    bookmarks: bookmarkedIds,
  };
}

export interface SyncOptions {
  includeGuestOffline?: boolean;
  onlyAttemptIds?: string[];
  currentUserId?: string | null;
}

async function tryRestoreHttpSession(): Promise<boolean> {
  const savedToken = await loadPersistentSessionToken();
  if (!savedToken) return false;
  try {
    const res = await fetch('/api/auth/restore-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ sessionToken: savedToken }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (!data?.user) return false;
    await savePersistentSession(data.sessionToken || savedToken, data.user);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('proasn:auth-changed', { detail: { userId: data.user.id, restored: true } })
      );
    }
    return true;
  } catch {
    return false;
  }
}

async function runSyncQueue(opts: SyncOptions = {}): Promise<SyncBatchSummary> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      attempted: 0,
      synced: 0,
      syncedGuest: 0,
      alreadySynced: 0,
      needsLogin: false,
      offline: true,
      error: null,
      syncedIds: [],
      failedIds: [],
    };
  }

  const activeUserId =
    opts.currentUserId !== undefined ? opts.currentUserId : (await loadCachedAuthUser())?.id ?? null;

  let pending: OfflineAttempt[];
  if (opts.onlyAttemptIds && opts.onlyAttemptIds.length > 0) {
    const idSet = new Set(opts.onlyAttemptIds);
    const allRows = await listOfflineAttempts();
    pending = allRows.filter((a) => {
      if (!idSet.has(a.id) || a.status !== 'completed') return false;
      if (a.user_id === null && opts.includeGuestOffline && activeUserId) {
        return !a.synced_at || Boolean(a.synced_as_guest);
      }
      if (a.user_id !== null && activeUserId && a.user_id !== activeUserId) return false;
      return isSyncableOfflineAttempt(a);
    });
  } else if (activeUserId) {
    pending = await listUnsyncedOfflineAttempts({
      userId: activeUserId,
      includeGuest: opts.includeGuestOffline === true,
    });
  } else {
    pending = await listUnsyncedOfflineAttempts({ userId: null, includeGuest: true });
  }

  if (pending.length === 0) {
    return {
      attempted: 0,
      synced: 0,
      syncedGuest: 0,
      alreadySynced: 0,
      needsLogin: false,
      offline: false,
      error: null,
      syncedIds: [],
      failedIds: [],
    };
  }

  const progressMap = await getOfflineProgress();
  const bookmarkedIds = Object.entries(progressMap)
    .filter(([, entry]) => entry.bm === 1)
    .map(([qid]) => qid)
    .slice(0, 500);

  let synced = 0;
  let syncedGuest = 0;
  let alreadySynced = 0;
  let needsLogin = false;
  let lastError: string | null = null;
  let triedRestore = false;
  const syncedIds: string[] = [];
  const failedIds: string[] = [];

  for (let i = 0; i < pending.length; i += 1) {
    const attempt = pending[i];
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        attempted: pending.length,
        synced,
        syncedGuest,
        alreadySynced,
        needsLogin,
        offline: true,
        error: lastError,
        syncedIds,
        failedIds,
      };
    }

    const syncingAsGuest = attempt.user_id === null && !activeUserId && !opts.includeGuestOffline;
    const knownTokens = getAllKnownGuestTokens();
    const attTok = attempt.guest_token || getGuestTokenForAttempt(attempt.id) || getDeviceGuestToken();
    if (attTok && !knownTokens.includes(attTok)) {
      knownTokens.unshift(attTok);
    }

    const sendSyncRequest = () => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (attTok && (attempt.user_id === null || opts.includeGuestOffline)) {
        headers['X-Guest-Token'] = attTok;
      }
      return fetch('/api/attempts/sync-offline', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(
          buildSyncPayload(attempt, synced === 0 && !syncingAsGuest ? bookmarkedIds : [], {
            asGuest: syncingAsGuest,
            guestTokens: attempt.user_id === null ? knownTokens : undefined,
          })
        ),
      });
    };

    try {
      let res = await sendSyncRequest();
      if (res.status === 401 && !syncingAsGuest && !triedRestore) {
        triedRestore = true;
        const restored = await tryRestoreHttpSession();
        if (restored) {
          res = await sendSyncRequest();
        }
      }

      if (res.status === 401) {
        needsLogin = true;
        for (let remIdx = i; remIdx < pending.length; remIdx += 1) {
          failedIds.push(pending[remIdx].id);
        }
        break;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg = data?.error || `Sinkronisasi gagal (HTTP ${res.status})`;
        lastError = msg;
        failedIds.push(attempt.id);
        await setOfflineAttemptSyncError(attempt.id, msg);
        continue;
      }

      const syncedAt = typeof data.syncedAt === 'number' ? data.syncedAt : Date.now();
      if (data.isGuest) {
        const existingIdent = loadGuestIdentity();
        const resolvedGuestTok =
          (typeof data.guestToken === 'string' && data.guestToken) ||
          attTok ||
          existingIdent?.guestToken ||
          '';
        const resolvedGuestName =
          (typeof data.guestName === 'string' && data.guestName) ||
          attempt.guest_name ||
          existingIdent?.guestName ||
          'Guest Offline';
        if (resolvedGuestTok) {
          saveGuestIdentity({
            guestToken: resolvedGuestTok,
            guestName: existingIdent?.guestName || resolvedGuestName,
            isCustomName: existingIdent?.isCustomName ?? false,
          });
        }
        upsertLocalGuestAttempt({
          attemptId: attempt.id,
          guestToken: resolvedGuestTok,
          guestName: resolvedGuestName,
          mode: attempt.mode,
          setId: attempt.set_id ?? null,
          subtestFilter: attempt.subtest_filter ?? null,
          status: 'completed',
          scoreOverall: data.scoreOverall ?? attempt.score_overall ?? null,
          pointsTotal: data.pointsTotal ?? attempt.points_total ?? 0,
          answeredCount: attempt.answered_count ?? 0,
          correctCount: attempt.correct_count ?? 0,
          totalQuestions: attempt.total_questions ?? 0,
          integrityStatus: attempt.integrity_status || 'clean',
          violationCount: attempt.violation_count || 0,
          finishReason: attempt.finish_reason ?? null,
          expiresAt: attempt.expires_at ?? null,
          startedAt: attempt.started_at || Date.now(),
          finishedAt: attempt.finished_at ?? syncedAt,
        });
        await markOfflineAttemptSynced(attempt.id, syncedAt, {
          syncedAsGuest: true,
          guestToken: resolvedGuestTok || null,
        });
        syncedGuest += 1;
      } else {
        await markOfflineAttemptSynced(attempt.id, syncedAt, {
          userId: data.ownerUserId || activeUserId || attempt.user_id,
          syncedAsGuest: false,
        });
      }

      syncedIds.push(attempt.id);
      if (data.alreadySynced) {
        alreadySynced += 1;
      } else {
        synced += 1;
      }
    } catch (err: any) {
      lastError = err?.message || 'Gagal menghubungi server saat sinkronisasi.';
      failedIds.push(attempt.id);
      await setOfflineAttemptSyncError(attempt.id, lastError);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }
    }
  }

  if ((synced > 0 || alreadySynced > 0) && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('proasn:offline-synced', {
        detail: { synced, syncedGuest, alreadySynced, syncedIds },
      })
    );
  }

  return {
    attempted: pending.length,
    synced,
    syncedGuest,
    alreadySynced,
    needsLogin,
    offline: false,
    error: lastError,
    syncedIds,
    failedIds,
  };
}

export async function syncPendingOfflineAttempts(opts: SyncOptions = {}): Promise<SyncBatchSummary> {
  if (opts.includeGuestOffline || (opts.onlyAttemptIds && opts.onlyAttemptIds.length > 0)) {
    if (inFlightSync) {
      await inFlightSync.catch(() => {});
    }
    return runSyncQueue(opts);
  }
  if (inFlightSync) return inFlightSync;
  inFlightSync = runSyncQueue(opts).finally(() => {
    inFlightSync = null;
  });
  return inFlightSync;
}
