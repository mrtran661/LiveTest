import * as XLSX from 'xlsx';
import type { ExamQuestion, QuizSession, StudentSubmission } from '../types';
import {
  computeQuestionAccuracyStats,
  formatAnswerSummary,
  formatDuration,
  gradeQuestion,
  QUESTION_TYPE_SHORT_LABELS,
  sortSubmissions,
} from './quizLogic';

export function exportResultsToExcel(
  session: QuizSession,
  submissions: StudentSubmission[],
  sortBy: 'score' | 'time' | 'class' = 'score'
): void {
  const ordered = sortSubmissions(submissions, sortBy);
  const questions: ExamQuestion[] = session.questions;

  // Sheet 1: Summary Leaderboard
  const summaryRows = ordered.map((sub, index) => ({
    'Hạng': index + 1,
    'Họ và tên': sub.studentName,
    'Lớp': sub.studentClass,
    'Trạng thái': sub.status === 'submitted' ? 'Đã nộp bài' : 'Đang làm bài',
    'Số câu đã làm': `${sub.answeredCount}/${sub.totalQuestions}`,
    'Số câu đúng hoàn toàn': sub.correctCount,
    'Điểm số': sub.score,
    'Thang điểm': sub.maxScore,
    'Thời gian làm (mm:ss)': formatDuration(sub.elapsedSeconds),
    'Thời gian làm (giây)': sub.elapsedSeconds,
    'Thời điểm nộp':
      sub.submittedAtMs > 0
        ? new Date(sub.submittedAtMs).toLocaleString('vi-VN')
        : 'Chưa nộp',
  }));

  // Sheet 2: Per-Question Detailed Breakdown
  const detailRows = ordered.map((sub, index) => {
    const row: Record<string, string | number> = {
      'Hạng': index + 1,
      'Họ và tên': sub.studentName,
      'Lớp': sub.studentClass,
      'Tổng điểm': sub.score,
    };
    for (const q of questions) {
      const studentAns = sub.answers[q.id];
      const graded = gradeQuestion(q, studentAns);
      row[`Câu ${q.number} (Bài làm)`] = formatAnswerSummary(q, studentAns);
      row[`Câu ${q.number} (Điểm)`] = graded.earned;
    }
    return row;
  });

  // Sheet 3: Per-Question Accuracy Statistics & Answer Key Reference
  const accuracyStats = computeQuestionAccuracyStats(questions, ordered);
  const accuracyRows = accuracyStats.map((stat) => ({
    'Câu số': stat.questionNumber,
    'Hình thức': QUESTION_TYPE_SHORT_LABELS[stat.type],
    'Điểm tối đa': stat.points,
    'Đáp án chuẩn': stat.correctKeySummary,
    'Tổng HS': stat.totalStudents,
    'Số HS làm đúng': stat.fullyCorrectCount,
    'Đúng một phần': stat.partialCorrectCount,
    'Sai / Bỏ trống': stat.wrongOrBlankCount,
    'Tỉ lệ đúng (%)': stat.correctRate,
    'Tỉ lệ điểm TB (%)': stat.averageScoreRatio,
  }));

  const workbook = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0
      ? summaryRows
      : [{ 'Thông báo': 'Chưa có học sinh tham gia phiên kiểm tra này.' }]
  );
  const wsDetail = XLSX.utils.json_to_sheet(
    detailRows.length > 0
      ? detailRows
      : [{ 'Thông báo': 'Chưa có dữ liệu chi tiết từng câu.' }]
  );
  const wsAccuracy = XLSX.utils.json_to_sheet(accuracyRows);

  wsSummary['!cols'] = [
    { wch: 7 },
    { wch: 24 },
    { wch: 10 },
    { wch: 15 },
    { wch: 14 },
    { wch: 20 },
    { wch: 10 },
    { wch: 11 },
    { wch: 20 },
    { wch: 18 },
    { wch: 22 },
  ];
  wsAccuracy['!cols'] = [
    { wch: 9 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 10 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
  ];

  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Bang_Tong_Hop');
  XLSX.utils.book_append_sheet(workbook, wsDetail, 'Chi_Tiet_Tung_Cau');
  XLSX.utils.book_append_sheet(workbook, wsAccuracy, 'Thong_Ke_Cau_Hoi');

  const safeTitle = session.examTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  XLSX.writeFile(workbook, `KetQua_${safeTitle || 'BaiKiemTra'}_${stamp}.xlsx`);
}
