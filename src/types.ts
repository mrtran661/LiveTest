export type AppTab = 'admin' | 'teacher' | 'quiz' | 'results';

export type QuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'true_false'
  | 'short_answer';

export type ChoiceOption = 'A' | 'B' | 'C' | 'D';
export type TrueFalseKey = 'a' | 'b' | 'c' | 'd';

export interface TrueFalseMap {
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
}

export interface ExamQuestion {
  id: string;
  number: number;
  type: QuestionType;
  points: number;
  correctSingle?: ChoiceOption;
  correctMulti?: ChoiceOption[];
  correctTrueFalse?: TrueFalseMap;
  correctShort?: string;
  note?: string;
}

export interface StudentAnswer {
  single?: ChoiceOption;
  multi?: ChoiceOption[];
  trueFalse?: Partial<Record<TrueFalseKey, boolean>>;
  short?: string;
}

export interface TeacherAccount {
  id: string;
  displayName: string;
  subject: string;
  username: string;
  email: string;
  accessCode: string;
  active: boolean;
  ownerUid: string;
  createdBy: string;
  createdAtMs: number;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  grade: string;
  driveUrl: string;
  embedUrl: string;
  durationMinutes: number;
  questions: ExamQuestion[];
  teacherId: string;
  teacherName: string;
  ownerUid: string;
  createdAtMs: number;
}

export type SessionStatus = 'waiting' | 'active' | 'finished';

export interface QuizSession {
  id: string;
  examId: string;
  examTitle: string;
  examSubject: string;
  examEmbedUrl: string;
  questions: ExamQuestion[];
  roomCode: string;
  status: SessionStatus;
  durationSeconds: number;
  startedAtMs: number;
  endedAtMs: number;
  ownerUid: string;
  teacherName: string;
  createdAtMs: number;
}

export type SubmissionStatus = 'in_progress' | 'submitted';

export interface StudentSubmission {
  id: string;
  sessionId: string;
  studentName: string;
  studentClass: string;
  avatarId: string;
  status: SubmissionStatus;
  answers: Record<string, StudentAnswer>;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  answeredCount: number;
  elapsedSeconds: number;
  startedAtMs: number;
  submittedAtMs: number;
}

export interface StudentAvatarOption {
  id: string;
  label: string;
  symbol: string;
  bgClass: string;
  textClass: string;
}

export type LeaderboardSort = 'score' | 'time' | 'class';
