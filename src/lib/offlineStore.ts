import type { AttemptReportBundle, ExamSet, SubtestMeta } from './types';

export const OFFLINE_BANK_VERSION = '2026-12-04-v1';

const DB_NAME = 'proasn_offline_v1';
const DB_VERSION = 1;

export interface OfflineQuestion {
  id: string;
  set_id: string;
  subtest_id: string;
  section_code: string;
  sub_category: string;
  competency_tag: string;
  question_type: string;
  stem: string;
  svg_spec_json: string | null;
  options_json: string;
  correct_option: string | null;
  option_weights_json: string | null;
  explanation: string;
  source_ref: string;
  order_in_subtest: number;
}

export interface OfflineBankData {
  id: 'main';
  version: string;
  downloadedAt: number;
  sets: ExamSet[];
  subtests: SubtestMeta[];
  questions: OfflineQuestion[];
}

export interface OfflineBankMeta {
  ready: boolean;
  version: string | null;
  totalQuestions: number;
  downloadedAt: number | null;
}

export interface OfflineSubtest {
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
  completed_at: number | null;
}

export interface OfflineAttemptItem {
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

export interface OfflineAttempt {
  id: string;
  user_id: string | null;
  guest_name?: string | null;
  guest_token?: string | null;
  synced_as_guest?: boolean | null;
  mode: string;
  set_id: string | null;
  subtest_filter: string | null;
  status: string;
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
  riasec: AttemptReportBundle['riasec'] | null;
  talentDna: AttemptReportBundle['talentDna'] | null;
  detail: AttemptReportBundle['detail'] | null;
  violation_count: number;
  integrity_status: string;
  integrity_events: Array<{ id: string; event_type: string; detail: string | null; created_at: number }>;
  started_at: number;
  last_activity_at?: number | null;
  expires_at: number | null;
  finished_at: number | null;
  finish_reason?: string | null;
  synced_at?: number | null;
  sync_error?: string | null;
  subtests: OfflineSubtest[];
  items: OfflineAttemptItem[];
}

export interface OfflineProgressEntry {
  seen: number;
  corr: number;
  wrong: number;
  lastOk: number | null;
  bm: number;
  updatedAt: number;
}

export type OfflineProgressMap = Record<string, OfflineProgressEntry>;

export interface ApiSnapshotRecord {
  key: string;
  savedAt: number;
  data: any;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB tidak tersedia di browser ini.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('bank')) db.createObjectStore('bank', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('attempts')) db.createObjectStore('attempts', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('progress')) db.createObjectStore('progress', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Gagal membuka database offline.'));
    };
  });
  return dbPromise;
}

function idbRequest<T>(fn: (db: IDBDatabase) => IDBRequest<T>): Promise<T> {
  return openOfflineDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Operasi penyimpanan offline gagal.'));
      })
  );
}

export async function getOfflineBank(): Promise<OfflineBankData | null> {
  try {
    const row = await idbRequest<OfflineBankData | undefined>((db) =>
      db.transaction('bank', 'readonly').objectStore('bank').get('main')
    );
    return row || null;
  } catch {
    return null;
  }
}

export async function saveOfflineBank(payload: {
  version: string;
  sets: ExamSet[];
  subtests: SubtestMeta[];
  questions: OfflineQuestion[];
}): Promise<OfflineBankMeta> {
  const record: OfflineBankData = {
    id: 'main',
    version: payload.version,
    downloadedAt: Date.now(),
    sets: payload.sets,
    subtests: payload.subtests,
    questions: payload.questions,
  };
  await idbRequest((db) => db.transaction('bank', 'readwrite').objectStore('bank').put(record));
  const meta: OfflineBankMeta = {
    ready: true,
    version: record.version,
    totalQuestions: record.questions.length,
    downloadedAt: record.downloadedAt,
  };
  try {
    localStorage.setItem('proasn_offline_meta', JSON.stringify(meta));
  } catch {
    // ignore storage limits
  }
  return meta;
}

export async function getOfflineBankMeta(): Promise<OfflineBankMeta> {
  const bank = await getOfflineBank();
  if (bank && Array.isArray(bank.questions) && bank.questions.length > 0) {
    const meta: OfflineBankMeta = {
      ready: true,
      version: bank.version,
      totalQuestions: bank.questions.length,
      downloadedAt: bank.downloadedAt,
    };
    try {
      localStorage.setItem('proasn_offline_meta', JSON.stringify(meta));
    } catch {
      // ignore
    }
    return meta;
  }
  return { ready: false, version: null, totalQuestions: 0, downloadedAt: null };
}

export async function saveOfflineAttempt(attempt: OfflineAttempt): Promise<void> {
  await idbRequest((db) => db.transaction('attempts', 'readwrite').objectStore('attempts').put(attempt));
}

export async function hasOfflineAttempt(id: string): Promise<boolean> {
  const row = await getOfflineAttempt(id);
  return Boolean(row);
}

export function isSyncableOfflineAttempt(a: OfflineAttempt): boolean {
  if (a.status !== 'completed' || a.synced_at) return false;
  return a.user_id !== null || a.mode === 'simulasi_penuh' || (a.answered_count || 0) > 0;
}

export async function listUnsyncedOfflineAttempts(filter?: {
  userId?: string | null;
  includeGuest?: boolean;
}): Promise<OfflineAttempt[]> {
  const rows = await listOfflineAttempts();
  const base = rows.filter(isSyncableOfflineAttempt);
  if (!filter) return base;
  if (filter.userId) {
    return base.filter((a) => a.user_id === filter.userId || (filter.includeGuest === true && a.user_id === null));
  }
  return base.filter((a) => a.user_id === null);
}

export async function markOfflineAttemptSynced(
  id: string,
  syncedAt = Date.now(),
  meta?: { userId?: string | null; syncedAsGuest?: boolean; guestToken?: string | null }
): Promise<void> {
  const row = await getOfflineAttempt(id);
  if (!row) return;
  row.synced_at = syncedAt;
  row.sync_error = null;
  if (meta?.userId) {
    row.user_id = meta.userId;
    row.synced_as_guest = false;
    row.guest_name = null;
    row.guest_token = null;
  } else if (meta?.syncedAsGuest) {
    row.synced_as_guest = true;
    if (meta.guestToken) {
      row.guest_token = meta.guestToken;
    }
  }
  await saveOfflineAttempt(row);
}

export async function setOfflineAttemptSyncError(id: string, message: string | null): Promise<void> {
  const row = await getOfflineAttempt(id);
  if (!row) return;
  row.sync_error = message;
  await saveOfflineAttempt(row);
}

export async function getOfflineAttempt(id: string): Promise<OfflineAttempt | null> {
  try {
    const row = await idbRequest<OfflineAttempt | undefined>((db) =>
      db.transaction('attempts', 'readonly').objectStore('attempts').get(id)
    );
    return row || null;
  } catch {
    return null;
  }
}

export async function listOfflineAttempts(): Promise<OfflineAttempt[]> {
  try {
    const rows = await idbRequest<OfflineAttempt[]>((db) =>
      db.transaction('attempts', 'readonly').objectStore('attempts').getAll()
    );
    return (rows || []).sort((a, b) => (b.started_at || 0) - (a.started_at || 0));
  } catch {
    return [];
  }
}

export async function getOfflineProgress(): Promise<OfflineProgressMap> {
  try {
    const row = await idbRequest<{ id: string; map: OfflineProgressMap } | undefined>((db) =>
      db.transaction('progress', 'readonly').objectStore('progress').get('local')
    );
    return row?.map || {};
  } catch {
    return {};
  }
}

export async function saveOfflineProgress(map: OfflineProgressMap): Promise<void> {
  await idbRequest((db) =>
    db.transaction('progress', 'readwrite').objectStore('progress').put({ id: 'local', map })
  );
}

export async function getApiSnapshot<T = any>(key: string): Promise<T | null> {
  try {
    const row = await idbRequest<ApiSnapshotRecord | undefined>((db) =>
      db.transaction('snapshots', 'readonly').objectStore('snapshots').get(key)
    );
    return (row?.data as T) ?? null;
  } catch {
    return null;
  }
}

export async function saveApiSnapshot(key: string, data: any): Promise<void> {
  try {
    const rec: ApiSnapshotRecord = { key, savedAt: Date.now(), data };
    await idbRequest((db) => db.transaction('snapshots', 'readwrite').objectStore('snapshots').put(rec));
  } catch {
    // ignore snapshot write failures
  }
}
