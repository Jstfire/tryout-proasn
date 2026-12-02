import type { QuestionRow } from '../types';

export interface ExamSetMeta {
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

export interface SubtestMetaRow {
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

export interface QuestionBankCache {
  sets: ExamSetMeta[];
  subtests: SubtestMetaRow[];
  questions: QuestionRow[];
  byId: Map<string, QuestionRow>;
  bySet: Map<string, QuestionRow[]>;
  bySubtest: Map<string, QuestionRow[]>;
  bySection: Map<string, QuestionRow[]>;
  scorablePool: QuestionRow[];
}

let cachedBank: QuestionBankCache | null = null;
let loadingPromise: Promise<QuestionBankCache> | null = null;

export async function getQuestionBank(db: D1Database): Promise<QuestionBankCache> {
  if (cachedBank) return cachedBank;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const [setsRes, subtestsRes, qRes] = await Promise.all([
      db.prepare('SELECT * FROM exam_sets ORDER BY sort_order ASC').all<ExamSetMeta>(),
      db.prepare('SELECT * FROM subtests ORDER BY sort_order ASC').all<SubtestMetaRow>(),
      db.prepare('SELECT * FROM questions ORDER BY order_in_subtest ASC').all<QuestionRow>(),
    ]);

    const byId = new Map<string, QuestionRow>();
    const bySet = new Map<string, QuestionRow[]>();
    const bySubtest = new Map<string, QuestionRow[]>();
    const bySection = new Map<string, QuestionRow[]>();
    const scorablePool: QuestionRow[] = [];

    for (const q of qRes.results) {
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

    const bank: QuestionBankCache = {
      sets: setsRes.results,
      subtests: subtestsRes.results,
      questions: qRes.results,
      byId,
      bySet,
      bySubtest,
      bySection,
      scorablePool,
    };
    cachedBank = bank;
    return bank;
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}
