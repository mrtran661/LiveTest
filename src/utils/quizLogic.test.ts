import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeQuestionAccuracyStats,
  formatAnswerMiniBadge,
  formatDuration,
  gradeExam,
  gradeQuestion,
  normalizeShortAnswer,
  parseGoogleDrivePdfUrl,
  parseQuickSingleChoiceKeys,
  sanitizeShortAnswerInput,
  slugifyVietnameseUsername,
  sortSubmissions,
} from './quizLogic';
import type { ExamQuestion, StudentSubmission } from '../types';

test('parseGoogleDrivePdfUrl converts standard Drive links to preview embed URLs', () => {
  const shareUrl =
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view?usp=sharing';
  const parsed = parseGoogleDrivePdfUrl(shareUrl);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.sourceType, 'drive');
  assert.equal(
    parsed.embedUrl,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/preview'
  );

  const openUrl =
    'https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz123456';
  const parsedOpen = parseGoogleDrivePdfUrl(openUrl);
  assert.equal(parsedOpen.valid, true);
  assert.equal(
    parsedOpen.embedUrl,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/preview'
  );

  const invalid = parseGoogleDrivePdfUrl('https://example.com/not-a-pdf');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.sourceType, 'invalid');
});

test('short answer sanitization enforces 4-char limit and normalizes comma/dot decimals', () => {
  assert.equal(sanitizeShortAnswerInput('-12,599'), '-12,');
  assert.equal(normalizeShortAnswer('12,5'), '12.5');
  assert.equal(normalizeShortAnswer('-0,5'), '-0.5');
  assert.equal(normalizeShortAnswer('2026'), '2026');
});

test('gradeQuestion handles all 4 objective question formats accurately', () => {
  const qSingle: ExamQuestion = {
    id: 'q1',
    number: 1,
    type: 'single_choice',
    points: 0.5,
    correctSingle: 'C',
  };
  assert.equal(gradeQuestion(qSingle, { single: 'C' }).earned, 0.5);
  assert.equal(gradeQuestion(qSingle, { single: 'A' }).earned, 0);

  const qMulti: ExamQuestion = {
    id: 'q2',
    number: 2,
    type: 'multi_choice',
    points: 1,
    correctMulti: ['A', 'C'],
  };
  assert.equal(gradeQuestion(qMulti, { multi: ['C', 'A'] }).earned, 1);
  assert.equal(gradeQuestion(qMulti, { multi: ['A'] }).earned, 0);

  const qTrueFalse: ExamQuestion = {
    id: 'q3',
    number: 3,
    type: 'true_false',
    points: 1,
    correctTrueFalse: { a: true, b: false, c: true, d: false },
  };
  // 4/4 -> 1.0
  assert.equal(
    gradeQuestion(qTrueFalse, {
      trueFalse: { a: true, b: false, c: true, d: false },
    }).earned,
    1
  );
  // 3/4 -> 0.5
  assert.equal(
    gradeQuestion(qTrueFalse, {
      trueFalse: { a: true, b: false, c: true, d: true },
    }).earned,
    0.5
  );
  // 2/4 -> 0.25
  assert.equal(
    gradeQuestion(qTrueFalse, {
      trueFalse: { a: true, b: false, c: false, d: true },
    }).earned,
    0.25
  );
  // 1/4 -> 0.1
  assert.equal(
    gradeQuestion(qTrueFalse, {
      trueFalse: { a: true, b: true, c: false, d: true },
    }).earned,
    0.1
  );

  const qShort: ExamQuestion = {
    id: 'q4',
    number: 4,
    type: 'short_answer',
    points: 1,
    correctShort: '12,5',
  };
  assert.equal(gradeQuestion(qShort, { short: '12.5' }).earned, 1);
  assert.equal(gradeQuestion(qShort, { short: '12.4' }).earned, 0);
});

test('gradeExam aggregates score, maxScore, answeredCount, and correctCount', () => {
  const questions: ExamQuestion[] = [
    { id: 'q1', number: 1, type: 'single_choice', points: 2, correctSingle: 'B' },
    { id: 'q2', number: 2, type: 'short_answer', points: 3, correctShort: '-4,5' },
  ];
  const result = gradeExam(questions, {
    q1: { single: 'B' },
    q2: { short: '-4.5' },
  });
  assert.equal(result.score, 5);
  assert.equal(result.maxScore, 5);
  assert.equal(result.correctCount, 2);
  assert.equal(result.answeredCount, 2);
});

test('sortSubmissions ranks by score desc then elapsed time asc, or by time asc', () => {
  const base: Omit<
    StudentSubmission,
    'id' | 'studentName' | 'studentClass' | 'score' | 'elapsedSeconds' | 'status'
  > = {
    sessionId: 's1',
    avatarId: 'owl',
    answers: {},
    maxScore: 10,
    correctCount: 5,
    totalQuestions: 10,
    answeredCount: 10,
    startedAtMs: 0,
    submittedAtMs: 0,
  };
  const list: StudentSubmission[] = [
    { ...base, id: '1', studentName: 'An', studentClass: '12A1', score: 8, elapsedSeconds: 300, status: 'submitted' },
    { ...base, id: '2', studentName: 'Bình', studentClass: '12A1', score: 9, elapsedSeconds: 420, status: 'submitted' },
    { ...base, id: '3', studentName: 'Châu', studentClass: '12A2', score: 9, elapsedSeconds: 280, status: 'submitted' },
  ];

  const byScore = sortSubmissions(list, 'score');
  assert.deepEqual(
    byScore.map((s) => s.studentName),
    ['Châu', 'Bình', 'An']
  );

  const byTime = sortSubmissions(list, 'time');
  assert.deepEqual(
    byTime.map((s) => s.studentName),
    ['Châu', 'An', 'Bình']
  );
});

test('parseQuickSingleChoiceKeys, slugifyVietnameseUsername, and formatDuration work deterministically', () => {
  const parsed = parseQuickSingleChoiceKeys('1A 2C 3D 4B', 1, 0.5);
  assert.equal(parsed.length, 4);
  assert.deepEqual(
    parsed.map((q) => q.correctSingle),
    ['A', 'C', 'D', 'B']
  );
  assert.equal(slugifyVietnameseUsername('Nguyễn Đặng Minh Anh'), 'nguyen.dang.minh.anh');
  assert.equal(formatDuration(125), '02:05');
});

test('formatAnswerMiniBadge renders concise indicator for each question format', () => {
  const q1: ExamQuestion = { id: '1', number: 1, type: 'single_choice', points: 1, correctSingle: 'B' };
  const q2: ExamQuestion = { id: '2', number: 2, type: 'multi_choice', points: 1, correctMulti: ['A', 'C'] };
  const q3: ExamQuestion = {
    id: '3',
    number: 3,
    type: 'true_false',
    points: 1,
    correctTrueFalse: { a: true, b: false, c: true, d: false },
  };
  const q4: ExamQuestion = { id: '4', number: 4, type: 'short_answer', points: 1, correctShort: '12,5' };

  assert.equal(formatAnswerMiniBadge(q1, undefined), '');
  assert.equal(formatAnswerMiniBadge(q1, { single: 'B' }), 'B');
  assert.equal(formatAnswerMiniBadge(q2, { multi: ['C', 'A'] }), 'AC');
  assert.equal(
    formatAnswerMiniBadge(q3, { trueFalse: { a: true, b: false, c: true } }),
    'ĐSĐ·'
  );
  assert.equal(formatAnswerMiniBadge(q4, { short: '12,5' }), '12,5');
});

test('computeQuestionAccuracyStats calculates per-question accuracy rates and partial credit counts', () => {
  const questions: ExamQuestion[] = [
    { id: 'q1', number: 1, type: 'single_choice', points: 1, correctSingle: 'B' },
    {
      id: 'q2',
      number: 2,
      type: 'true_false',
      points: 2,
      correctTrueFalse: { a: true, b: false, c: true, d: false },
    },
    { id: 'q3', number: 3, type: 'short_answer', points: 1, correctShort: '12,5' },
  ];

  const baseSub: Omit<StudentSubmission, 'id' | 'studentName' | 'answers'> = {
    sessionId: 's1',
    studentClass: '12A1',
    avatarId: 'owl',
    status: 'submitted',
    score: 0,
    maxScore: 4,
    correctCount: 0,
    totalQuestions: 3,
    answeredCount: 3,
    elapsedSeconds: 120,
    startedAtMs: 0,
    submittedAtMs: 120000,
  };

  const subs: StudentSubmission[] = [
    {
      ...baseSub,
      id: 'sub1',
      studentName: 'An',
      answers: {
        q1: { single: 'B' },
        q2: { trueFalse: { a: true, b: false, c: true, d: false } },
        q3: { short: '12.5' },
      },
    },
    {
      ...baseSub,
      id: 'sub2',
      studentName: 'Bình',
      answers: {
        q1: { single: 'B' },
        q2: { trueFalse: { a: true, b: false, c: false, d: true } }, // 2/4 partial
        q3: { short: '9' },
      },
    },
    {
      ...baseSub,
      id: 'sub3',
      studentName: 'Châu',
      answers: {
        q1: { single: 'A' },
      },
    },
  ];

  const stats = computeQuestionAccuracyStats(questions, subs);
  assert.equal(stats.length, 3);
  assert.equal(stats[0].fullyCorrectCount, 2);
  assert.equal(stats[0].correctRate, 66.7);
  assert.equal(stats[1].fullyCorrectCount, 1);
  assert.equal(stats[1].partialCorrectCount, 1);
  assert.equal(stats[1].wrongOrBlankCount, 1);
  assert.equal(stats[1].correctRate, 33.3);
  assert.equal(stats[2].fullyCorrectCount, 1);
  assert.equal(stats[2].answeredCount, 2);

  // Empty submissions edge case
  const emptyStats = computeQuestionAccuracyStats(questions, []);
  assert.equal(emptyStats[0].totalStudents, 0);
  assert.equal(emptyStats[0].correctRate, 0);
});


