import type {
  ChoiceOption,
  ExamQuestion,
  LeaderboardSort,
  QuestionType,
  StudentAnswer,
  StudentSubmission,
  TrueFalseKey,
} from '../types';

export interface ParsedPdfUrl {
  valid: boolean;
  embedUrl: string;
  fileId: string | null;
  sourceType: 'drive' | 'direct_pdf' | 'sample' | 'invalid';
  error?: string;
}

export interface QuestionGradeResult {
  questionId: string;
  questionNumber: number;
  earned: number;
  max: number;
  isFullyCorrect: boolean;
  answered: boolean;
  subCorrect?: number;
  subTotal?: number;
}

export interface ExamGradeSummary {
  score: number;
  maxScore: number;
  correctCount: number;
  answeredCount: number;
  totalQuestions: number;
  details: QuestionGradeResult[];
}

export interface QuestionAccuracyStat {
  questionId: string;
  questionNumber: number;
  type: QuestionType;
  points: number;
  correctKeySummary: string;
  totalStudents: number;
  answeredCount: number;
  fullyCorrectCount: number;
  partialCorrectCount: number;
  wrongOrBlankCount: number;
  correctRate: number;
  averageScoreRatio: number;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án (A–D)',
  multi_choice: 'Chọn nhiều đáp án đúng',
  true_false: 'Đúng / Sai (4 ý a–d)',
  short_answer: 'Trả lời ngắn (4 ký tự)',
};

export const QUESTION_TYPE_SHORT_LABELS: Record<QuestionType, string> = {
  single_choice: '1 đáp án',
  multi_choice: 'Nhiều ĐA',
  true_false: 'Đúng / Sai',
  short_answer: 'Ngắn 4 KT',
};

export const CHOICE_OPTIONS: ChoiceOption[] = ['A', 'B', 'C', 'D'];
export const TRUE_FALSE_KEYS: TrueFalseKey[] = ['a', 'b', 'c', 'd'];

export function parseGoogleDrivePdfUrl(rawUrl: string): ParsedPdfUrl {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      embedUrl: '',
      fileId: null,
      sourceType: 'invalid',
      error: 'Vui lòng nhập đường dẫn tệp PDF từ Google Drive.',
    };
  }

  if (trimmed.startsWith('sample://')) {
    return {
      valid: true,
      embedUrl: trimmed,
      fileId: trimmed.replace('sample://', ''),
      sourceType: 'sample',
    };
  }

  // Match /file/d/{ID}/... on drive.google.com or docs.google.com
  const filePathMatch = trimmed.match(
    /(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/
  );
  if (filePathMatch?.[1]) {
    const fileId = filePathMatch[1];
    return {
      valid: true,
      embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      fileId,
      sourceType: 'drive',
    };
  }

  // Match ?id={ID} on drive.google.com/open or /uc
  const queryIdMatch = trimmed.match(
    /drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/
  );
  if (queryIdMatch?.[1]) {
    const fileId = queryIdMatch[1];
    return {
      valid: true,
      embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      fileId,
      sourceType: 'drive',
    };
  }

  // Allow direct HTTPS PDF URLs as fallback
  if (/^https:\/\/.+\.pdf(\?.*)?$/i.test(trimmed)) {
    return {
      valid: true,
      embedUrl: trimmed,
      fileId: null,
      sourceType: 'direct_pdf',
    };
  }

  return {
    valid: false,
    embedUrl: '',
    fileId: null,
    sourceType: 'invalid',
    error:
      'Đường dẫn chưa hợp lệ. Hãy dán link chia sẻ tệp PDF trên Google Drive (vd: https://drive.google.com/file/d/.../view).',
  };
}

export function sanitizeShortAnswerInput(raw: string): string {
  // Allow up to 4 characters: digits, minus, comma, dot, and uppercase letters
  const cleaned = raw.replace(/[^0-9A-Za-z.,\-]/g, '').toUpperCase();
  return cleaned.slice(0, 4);
}

export function normalizeShortAnswer(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().slice(0, 4).replace(/,/g, '.').toUpperCase();
  // Normalize numeric representations like "-0.5" vs "-.5" or "2.0" vs "2" only if strictly numeric
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isNaN(num)) {
      return String(num);
    }
  }
  return trimmed;
}

export function isQuestionAnswered(
  question: ExamQuestion,
  answer?: StudentAnswer
): boolean {
  if (!answer) return false;
  switch (question.type) {
    case 'single_choice':
      return Boolean(answer.single);
    case 'multi_choice':
      return Array.isArray(answer.multi) && answer.multi.length > 0;
    case 'true_false': {
      const tf = answer.trueFalse;
      if (!tf) return false;
      return TRUE_FALSE_KEYS.some((k) => typeof tf[k] === 'boolean');
    }
    case 'short_answer':
      return Boolean(answer.short && answer.short.trim().length > 0);
  }
}

export function gradeQuestion(
  question: ExamQuestion,
  answer?: StudentAnswer
): QuestionGradeResult {
  const max = Number(question.points) || 0;
  const answered = isQuestionAnswered(question, answer);

  if (!answered || !answer) {
    return {
      questionId: question.id,
      questionNumber: question.number,
      earned: 0,
      max,
      isFullyCorrect: false,
      answered: false,
    };
  }

  switch (question.type) {
    case 'single_choice': {
      const isCorrect =
        Boolean(question.correctSingle) && answer.single === question.correctSingle;
      return {
        questionId: question.id,
        questionNumber: question.number,
        earned: isCorrect ? max : 0,
        max,
        isFullyCorrect: isCorrect,
        answered: true,
      };
    }

    case 'multi_choice': {
      const expected = [...(question.correctMulti ?? [])].sort().join(',');
      const actual = [...new Set(answer.multi ?? [])].sort().join(',');
      const isCorrect = expected.length > 0 && expected === actual;
      return {
        questionId: question.id,
        questionNumber: question.number,
        earned: isCorrect ? max : 0,
        max,
        isFullyCorrect: isCorrect,
        answered: true,
      };
    }

    case 'true_false': {
      const expected = question.correctTrueFalse;
      const actual = answer.trueFalse ?? {};
      if (!expected) {
        return {
          questionId: question.id,
          questionNumber: question.number,
          earned: 0,
          max,
          isFullyCorrect: false,
          answered: true,
          subCorrect: 0,
          subTotal: 4,
        };
      }
      let subCorrect = 0;
      for (const key of TRUE_FALSE_KEYS) {
        if (typeof actual[key] === 'boolean' && actual[key] === expected[key]) {
          subCorrect += 1;
        }
      }
      // Official Vietnam MOET 2025 partial-credit weights: 1->0.1, 2->0.25, 3->0.5, 4->1.0
      const weights = [0, 0.1, 0.25, 0.5, 1];
      const earned = Math.round(max * weights[subCorrect] * 100) / 100;
      return {
        questionId: question.id,
        questionNumber: question.number,
        earned,
        max,
        isFullyCorrect: subCorrect === 4,
        answered: true,
        subCorrect,
        subTotal: 4,
      };
    }

    case 'short_answer': {
      const expected = normalizeShortAnswer(question.correctShort);
      const actual = normalizeShortAnswer(answer.short);
      const isCorrect = expected.length > 0 && expected === actual;
      return {
        questionId: question.id,
        questionNumber: question.number,
        earned: isCorrect ? max : 0,
        max,
        isFullyCorrect: isCorrect,
        answered: true,
      };
    }
  }
}

export function gradeExam(
  questions: ExamQuestion[],
  answers: Record<string, StudentAnswer>
): ExamGradeSummary {
  const details = questions.map((q) => gradeQuestion(q, answers[q.id]));
  const rawScore = details.reduce((sum, item) => sum + item.earned, 0);
  const rawMax = details.reduce((sum, item) => sum + item.max, 0);
  const correctCount = details.filter((d) => d.isFullyCorrect).length;
  const answeredCount = details.filter((d) => d.answered).length;

  return {
    score: Math.round(rawScore * 100) / 100,
    maxScore: Math.round(rawMax * 100) / 100,
    correctCount,
    answeredCount,
    totalQuestions: questions.length,
    details,
  };
}

export function computeQuestionAccuracyStats(
  questions: ExamQuestion[],
  submissions: StudentSubmission[]
): QuestionAccuracyStat[] {
  const totalStudents = submissions.length;
  return questions.map((q) => {
    let answeredCount = 0;
    let fullyCorrectCount = 0;
    let partialCorrectCount = 0;
    let earnedSum = 0;

    for (const sub of submissions) {
      const res = gradeQuestion(q, sub.answers[q.id]);
      if (res.answered) answeredCount += 1;
      if (res.isFullyCorrect) {
        fullyCorrectCount += 1;
      } else if (res.earned > 0) {
        partialCorrectCount += 1;
      }
      earnedSum += res.earned;
    }

    const wrongOrBlankCount = Math.max(
      0,
      totalStudents - fullyCorrectCount - partialCorrectCount
    );
    const correctRate =
      totalStudents > 0
        ? Math.round((fullyCorrectCount / totalStudents) * 1000) / 10
        : 0;
    const maxTotal = totalStudents * (Number(q.points) || 0);
    const averageScoreRatio =
      maxTotal > 0 ? Math.round((earnedSum / maxTotal) * 1000) / 10 : 0;

    return {
      questionId: q.id,
      questionNumber: q.number,
      type: q.type,
      points: q.points,
      correctKeySummary: formatCorrectKeySummary(q),
      totalStudents,
      answeredCount,
      fullyCorrectCount,
      partialCorrectCount,
      wrongOrBlankCount,
      correctRate,
      averageScoreRatio,
    };
  });
}

export function sortSubmissions(
  submissions: StudentSubmission[],
  sortBy: LeaderboardSort
): StudentSubmission[] {
  return [...submissions].sort((a, b) => {
    if (sortBy === 'score') {
      if (b.score !== a.score) return b.score - a.score;
      if (a.elapsedSeconds !== b.elapsedSeconds) {
        return a.elapsedSeconds - b.elapsedSeconds;
      }
      return a.studentName.localeCompare(b.studentName, 'vi');
    }
    if (sortBy === 'time') {
      // Submitted students appear before in-progress students when sorting by completion time
      if (a.status !== b.status) {
        return a.status === 'submitted' ? -1 : 1;
      }
      if (a.elapsedSeconds !== b.elapsedSeconds) {
        return a.elapsedSeconds - b.elapsedSeconds;
      }
      return b.score - a.score;
    }
    // sortBy === 'class'
    const classCmp = a.studentClass.localeCompare(b.studentClass, 'vi');
    if (classCmp !== 0) return classCmp;
    return a.studentName.localeCompare(b.studentName, 'vi');
  });
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatAnswerSummary(
  question: ExamQuestion,
  answer?: StudentAnswer
): string {
  if (!answer || !isQuestionAnswered(question, answer)) return '—';
  switch (question.type) {
    case 'single_choice':
      return answer.single ?? '—';
    case 'multi_choice':
      return (answer.multi ?? []).slice().sort().join(', ') || '—';
    case 'true_false': {
      const tf = answer.trueFalse ?? {};
      return TRUE_FALSE_KEYS.map((k) => {
        const val = tf[k];
        if (val === true) return `${k}:Đ`;
        if (val === false) return `${k}:S`;
        return `${k}:-`;
      }).join(' ');
    }
    case 'short_answer':
      return answer.short?.trim() || '—';
  }
}

export function formatAnswerMiniBadge(
  question: ExamQuestion,
  answer?: StudentAnswer
): string {
  if (!answer || !isQuestionAnswered(question, answer)) return '';
  switch (question.type) {
    case 'single_choice':
      return answer.single ?? '';
    case 'multi_choice':
      return (answer.multi ?? []).slice().sort().join('');
    case 'true_false': {
      const tf = answer.trueFalse ?? {};
      return TRUE_FALSE_KEYS.map((k) => {
        const val = tf[k];
        if (val === true) return 'Đ';
        if (val === false) return 'S';
        return '·';
      }).join('');
    }
    case 'short_answer':
      return (answer.short ?? '').trim().slice(0, 4);
  }
}

export function formatCorrectKeySummary(question: ExamQuestion): string {
  switch (question.type) {
    case 'single_choice':
      return question.correctSingle ?? '—';
    case 'multi_choice':
      return (question.correctMulti ?? []).slice().sort().join(', ') || '—';
    case 'true_false': {
      const tf = question.correctTrueFalse;
      if (!tf) return '—';
      return TRUE_FALSE_KEYS.map((k) => `${k}:${tf[k] ? 'Đ' : 'S'}`).join(' ');
    }
    case 'short_answer':
      return question.correctShort?.trim() || '—';
  }
}

export function parseQuickSingleChoiceKeys(
  raw: string,
  startNumber = 1,
  pointsPerQuestion = 0.5
): ExamQuestion[] {
  // Extracts tokens A/B/C/D from formats like "1A 2B 3C 4D" or "A, B, C, D" or "ABCD"
  const upper = raw.toUpperCase();
  const explicitPairs = [...upper.matchAll(/\d+\s*[.:)\-]?\s*([ABCD])\b/g)];
  const letters: ChoiceOption[] =
    explicitPairs.length > 0
      ? explicitPairs.map((m) => m[1] as ChoiceOption)
      : (upper.replace(/[^ABCD]/g, '').split('') as ChoiceOption[]);

  return letters.slice(0, 100).map((choice, idx) => ({
    id: `q_${Date.now()}_${startNumber + idx}_${idx}`,
    number: startNumber + idx,
    type: 'single_choice',
    points: pointsPerQuestion,
    correctSingle: choice,
  }));
}

export function slugifyVietnameseUsername(fullName: string): string {
  const normalized = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  return normalized || 'giaovien';
}

export function generateAccessCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}
