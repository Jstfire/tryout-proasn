import {
  getOfflineProgress,
  listUnsyncedOfflineAttempts,
  markOfflineAttemptSynced,
  setOfflineAttemptSyncError,
  type OfflineAttempt,
} from './offlineStore';

export interface SyncBatchSummary {
  attempted: number;
  synced: number;
  alreadySynced: number;
  needsLogin: boolean;
  offline: boolean;
  error: string | null;
}

let inFlightSync: Promise<SyncBatchSummary> | null = null;

function buildSyncPayload(attempt: OfflineAttempt, bookmarkedIds: string[]) {
  return {
    clientAttemptId: attempt.id,
    mode: attempt.mode,
    setId: attempt.set_id ?? null,
    subtestFilter: attempt.subtest_filter ?? null,
    startedAt: attempt.started_at,
    finishedAt: attempt.finished_at ?? Date.now(),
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
    items: attempt.items.map((it) => ({
      id: it.id,
      subtest_idx: it.subtest_idx,
      item_order: it.item_order,
      question_id: it.question_id,
      option_map_json: it.option_map_json,
      selected_display_key: (it.selected_display_key as 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | null) ?? null,
      selected_canonical_key: (it.selected_canonical_key as 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | null) ?? null,
      slider_value: it.answered_at !== null && typeof it.earned_score === 'number' && it.max_score === 100
        ? Math.max(0, Math.min(100, Math.round(it.earned_score)))
        : null,
      response_ms: it.response_ms ?? null,
      served_at: it.served_at ?? null,
      expires_at: it.expires_at ?? null,
      answered_at: it.answered_at ?? null,
    })),
    bookmarks: bookmarkedIds,
  };
}

export interface SyncOptions {
  includeGuestOffline?: boolean;
  onlyAttemptIds?: string[];
}

async function runSyncQueue(opts: SyncOptions = {}): Promise<SyncBatchSummary> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { attempted: 0, synced: 0, alreadySynced: 0, needsLogin: false, offline: true, error: null };
  }

  let pending = await listUnsyncedOfflineAttempts();
  if (!opts.includeGuestOffline) {
    pending = pending.filter((a) => a.user_id !== null);
  }
  if (opts.onlyAttemptIds && opts.onlyAttemptIds.length > 0) {
    const idSet = new Set(opts.onlyAttemptIds);
    pending = pending.filter((a) => idSet.has(a.id));
  }
  if (pending.length === 0) {
    return { attempted: 0, synced: 0, alreadySynced: 0, needsLogin: false, offline: false, error: null };
  }

  const progressMap = await getOfflineProgress();
  const bookmarkedIds = Object.entries(progressMap)
    .filter(([, entry]) => entry.bm === 1)
    .map(([qid]) => qid)
    .slice(0, 500);

  let synced = 0;
  let alreadySynced = 0;
  let needsLogin = false;
  let lastError: string | null = null;

  for (const attempt of pending) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        attempted: pending.length,
        synced,
        alreadySynced,
        needsLogin,
        offline: true,
        error: lastError,
      };
    }

    try {
      const res = await fetch('/api/attempts/sync-offline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(buildSyncPayload(attempt, synced === 0 ? bookmarkedIds : [])),
      });

      if (res.status === 401) {
        needsLogin = true;
        break;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg = data?.error || `Sinkronisasi gagal (HTTP ${res.status})`;
        lastError = msg;
        await setOfflineAttemptSyncError(attempt.id, msg);
        continue;
      }

      const syncedAt = typeof data.syncedAt === 'number' ? data.syncedAt : Date.now();
      await markOfflineAttemptSynced(attempt.id, syncedAt);
      if (data.alreadySynced) {
        alreadySynced += 1;
      } else {
        synced += 1;
      }
    } catch (err: any) {
      lastError = err?.message || 'Gagal menghubungi server saat sinkronisasi.';
      await setOfflineAttemptSyncError(attempt.id, lastError);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }
    }
  }

  if ((synced > 0 || alreadySynced > 0) && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('proasn:offline-synced', {
        detail: { synced, alreadySynced },
      })
    );
  }

  return {
    attempted: pending.length,
    synced,
    alreadySynced,
    needsLogin,
    offline: false,
    error: lastError,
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
  inFlightSync = runSyncQueue({ includeGuestOffline: false }).finally(() => {
    inFlightSync = null;
  });
  return inFlightSync;
}
