export interface UserProfile {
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
  role?: 'user' | 'superadmin';
  isDisabled?: boolean;
  createdAt: number;
}

export interface ExamSet {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  total_questions: number;
  total_duration_sec: number;
  difficulty_label: string;
  sort_order: number;
}

export interface SubtestMeta {
  id: string;
  section_code: string;
  section_title: string;
  title: string;
  description: string;
  question_count: number;
  duration_sec: number;
  is_scorable: number;
  sort_order: number;
}

export interface MotifSpec {
  kind: 'motif';
  shape: 'L' | 'flag' | 'hook' | 'step' | 'key' | 'prong' | 'wedge' | 'arrow';
  rot: number;
  flipX: boolean;
  flipY: boolean;
  accent: 'dot' | 'bar' | 'ring' | 'cross' | 'tri' | 'double_dot';
  fill: 'solid' | 'outline' | 'striped';
  color: string;
  count?: number;
}

export type FiguralSpec =
  | MotifSpec
  | { kind: 'sequence'; frames: MotifSpec[] }
  | { kind: 'matrix3'; cells: MotifSpec[] };

export interface DisplayOption {
  key: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  text: string;
  svgSpec?: MotifSpec;
}

export interface QuestionFeedback {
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

export interface ActiveQuestion {
  itemId: string;
  questionId: string;
  itemOrder: number;
  sectionCode: string;
  subCategory: string;
  questionType: string;
  stem: string;
  svgSpec: FiguralSpec | null;
  options: DisplayOption[];
  selectedDisplayKey: string | null;
  earnedScore?: number | null;
  answered: boolean;
  servedAt?: number;
  expiresAt?: number;
  cardDurationSec?: number;
  isBookmarked?: boolean;
  feedback?: QuestionFeedback | null;
}

export interface IntegrityEventItem {
  id: string;
  eventType: string;
  detail: string | null;
  createdAt: number;
}

export interface RiasecDim {
  code: string;
  name: string;
  englishName?: string;
  title: string;
  summary: string;
  officialDesc?: string;
  count: number;
  shown: number;
  pct: number;
}

export interface RiasecProfile {
  hollandCode: string;
  totalAnswered: number;
  dimensions: RiasecDim[];
  topDimensions: RiasecDim[];
  careerTracks: Array<{
    track: string;
    label: string;
    count: number;
    pct: number;
  }>;
}

export interface TalentItem {
  code: string;
  label: string;
  cluster: string;
  score: number;
  count: number;
}

export interface TalentDnaProfile {
  totalTalentsMeasured: number;
  clusters: { drive: number; network: number; action: number };
  top10: TalentItem[];
  bottom5: TalentItem[];
}

export interface MansoskulDetailItem {
  key: string;
  label: string;
  group: string;
  pct: number | null;
  scale4?: number | null;
  scaleTarget?: number | null;
  achievedLevel: number | null;
  targetLevel: number;
  gap: number | null;
  count: number;
}

export interface MansoskulSummary {
  levelKompetensi: number | null;
  nilaiKuantitatif: number | null;
  maxKuantitatif: number;
  answeredCompetencies: number;
  standarLevel?: number;
  nilaiCapaian?: number | null;
  standarTotal?: number;
  jpmPercent?: number | null;
  jpmCategory?: string | null;
}

export interface PotensiAspectItem {
  key: string;
  label: string;
  tileLabel: string;
  score5: number | null;
  pct: number | null;
  measured: boolean;
}

export interface PotensiSummary {
  nilaiCapaian: number | null;
  maxCapaian: number;
  personJobFit: number | null;
  category: string | null;
}

export interface LiterasiSummary {
  nilaiCapaian: number | null;
  maxCapaian: number;
  standarPerAspek: number;
  standarTotal: number;
  jpmPercent: number | null;
  jpmCategory: string | null;
}

export interface LiterasiDigitalItem {
  key: string;
  label: string;
  pct: number | null;
  scale5?: number | null;
  level: string | null;
  count: number;
}

export interface TalentAxisXBreakdown {
  kompetensiWeight: number;
  potensiWeight: number;
  kualifikasiWeight: number;
  integritasWeight: number;
  proasnShareWeight: number;
  kompetensiPct: number | null;
  potensiPct: number | null;
  kompetensiContrib: number | null;
  potensiContrib: number | null;
  proasnContribTotal: number | null;
  proasnPotensialPct: number | null;
}

export interface BknSummaryScale {
  potensiScale40: number | null;
  potensiCategory: string | null;
  mansoskulScale36: number | null;
  mansoskulCategory: string | null;
  litdigScale12: number | null;
  litdigCategory: string | null;
}

export interface MyAsnDetailReport {
  targetLevel: number;
  jenjangTarget: string;
  scorableCounts: { potensi: number; mansoskul: number; literasi_digital: number };
  bknSummary?: BknSummaryScale;
  potensiPsychogram: Array<{ key: string; pct: number | null; scale5: number | null; count: number }>;
  potensiAspects8?: PotensiAspectItem[];
  potensiSummary?: PotensiSummary;
  mansoskul: MansoskulDetailItem[];
  mansoskulSummary?: MansoskulSummary;
  literasiDigital: LiterasiDigitalItem[];
  literasiSummary?: LiterasiSummary;
  talentAxisX?: TalentAxisXBreakdown;
  idpRecommendations: string[];
}

export interface AttemptReportBundle {
  scoreOverall: number | null;
  scorePotensi: number | null;
  scoreMansoskul: number | null;
  scoreLiterasi: number | null;
  jpmPercent: number | null;
  jpmCategory: string | null;
  nineBoxPos: number | null;
  riasec: RiasecProfile | null;
  talentDna: TalentDnaProfile | null;
  detail: MyAsnDetailReport | null;
}

export interface LocalGuestAttemptRef {
  attemptId: string;
  guestToken: string;
  guestName: string;
  mode: string;
  setId?: string | null;
  subtestFilter?: string | null;
  status: 'active' | 'completed' | 'abandoned';
  scoreOverall?: number | null;
  pointsTotal?: number;
  answeredCount?: number;
  correctCount?: number;
  totalQuestions?: number;
  integrityStatus?: string;
  violationCount?: number;
  finishReason?: string | null;
  expiresAt?: number | null;
  startedAt: number;
  finishedAt?: number | null;
}

export interface ActiveAttemptSummary {
  id: string;
  mode: string;
  setId: string | null;
  subtestFilter: string | null;
  viewPhase: string;
  currentSubtestIdx: number;
  activeSubtestTitle: string | null;
  answeredCount: number;
  totalQuestions: number;
  startedAt: number;
  lastActivityAt: number;
  expiresAt: number;
}

export interface GuestClaimCandidate {
  id: string;
  source: 'online' | 'offline';
  mode: string;
  setId?: string | null;
  subtestFilter?: string | null;
  guestName: string;
  scoreOverall: number | null;
  pointsTotal: number;
  answeredCount: number;
  correctCount: number;
  totalQuestions: number;
  integrityStatus: string;
  violationCount: number;
  startedAt: number;
  finishedAt: number | null;
}
