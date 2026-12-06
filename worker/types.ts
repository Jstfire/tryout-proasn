export interface Env {
  DB: D1Database;
  PROASN_STORE: DurableObjectNamespace;
  ASSETS: Fetcher;
  SESSION_SECRET?: string;
  GOOGLE_DRIVE_CLIENT_ID?: string;
  GOOGLE_DRIVE_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_REFRESH_TOKEN?: string;
  GOOGLE_DRIVE_AVATARS_FOLDER_ID?: string;
  GOOGLE_LOGIN_CLIENT_ID?: string;
  GOOGLE_LOGIN_CLIENT_SECRET?: string;
}

export interface UserRow {
  id: string;
  name: string;
  username: string;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
  avatar_type: string;
  avatar_value: string;
  avatar_drive_id: string | null;
  instansi: string;
  jabatan: string;
  jenjang_target: string;
  bio: string;
  xp: number;
  streak_best: number;
  role?: 'user' | 'superadmin';
  is_disabled?: boolean;
  created_at: number;
  updated_at: number;
}

export interface AuthContext {
  user: UserRow | null;
  guestTokenHash: string | null;
  rawGuestToken: string | null;
  rawSessionToken?: string | null;
}

export interface QuestionRow {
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

export interface AttemptRow {
  id: string;
  user_id: string | null;
  guest_token_hash: string | null;
  mode: string;
  set_id: string | null;
  subtest_filter: string | null;
  status: string;
  session_nonce: string;
  current_subtest_idx: number;
  current_item_idx: number;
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
  riasec_json: string | null;
  talent_dna_json: string | null;
  detail_report_json: string | null;
  violation_count: number;
  integrity_status: string;
  started_at: number;
  expires_at: number | null;
  finished_at: number | null;
}

export interface AppVariables {
  auth: AuthContext;
  clientIp: string;
}
