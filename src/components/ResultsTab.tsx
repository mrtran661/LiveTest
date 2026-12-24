import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getAvatarById } from '../data/seedData';
import type {
  LeaderboardSort,
  QuizSession,
  StudentSubmission,
} from '../types';
import { exportResultsToExcel } from '../utils/excelExport';
import {
  computeQuestionAccuracyStats,
  formatAnswerSummary,
  formatCorrectKeySummary,
  formatDuration,
  gradeQuestion,
  QUESTION_TYPE_SHORT_LABELS,
  sortSubmissions,
} from '../utils/quizLogic';

interface ResultsTabProps {
  sessions: QuizSession[];
  activeSessionId: string | null;
  submissions: StudentSubmission[];
  onSelectSession: (sessionId: string) => void;
}

export function ResultsTab({
  sessions,
  activeSessionId,
  submissions,
  onSelectSession,
}: ResultsTabProps) {
  const [sortBy, setSortBy] = useState<LeaderboardSort>('score');
  const [accuracySort, setAccuracySort] = useState<'order' | 'hardest'>('order');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'submitted'>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedSubmission, setInspectedSubmission] =
    useState<StudentSubmission | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const sessionSubmissions = useMemo(() => {
    if (!activeSession) return [];
    return submissions.filter((sub) => sub.sessionId === activeSession.id);
  }, [submissions, activeSession]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const sub of sessionSubmissions) {
      if (sub.studentClass) set.add(sub.studentClass);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [sessionSubmissions]);

  const rankedList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = sessionSubmissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (classFilter !== 'all' && sub.studentClass !== classFilter) return false;
      if (
        q &&
        !sub.studentName.toLowerCase().includes(q) &&
        !sub.studentClass.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortSubmissions(filtered, sortBy);
  }, [sessionSubmissions, statusFilter, classFilter, searchQuery, sortBy]);

  const stats = useMemo(() => {
    if (sessionSubmissions.length === 0) {
      return {
        total: 0,
        submitted: 0,
        avgScore: 0,
        maxScoreEarned: 0,
        maxPossible: activeSession
          ? Math.round(
              activeSession.questions.reduce((s, q) => s + q.points, 0) * 100
            ) / 100
          : 10,
        avgSeconds: 0,
      };
    }
    const submittedCount = sessionSubmissions.filter(
      (s) => s.status === 'submitted'
    ).length;
    const sumScore = sessionSubmissions.reduce((s, item) => s + item.score, 0);
    const maxScoreEarned = Math.max(
      ...sessionSubmissions.map((item) => item.score)
    );
    const maxPossible = sessionSubmissions[0]?.maxScore ?? 10;
    const sumSeconds = sessionSubmissions.reduce(
      (s, item) => s + item.elapsedSeconds,
      0
    );
    return {
      total: sessionSubmissions.length,
      submitted: submittedCount,
      avgScore: Math.round((sumScore / sessionSubmissions.length) * 100) / 100,
      maxScoreEarned,
      maxPossible,
      avgSeconds: Math.round(sumSeconds / sessionSubmissions.length),
    };
  }, [sessionSubmissions, activeSession]);

  const questionAccuracy = useMemo(() => {
    if (!activeSession) return [];
    return computeQuestionAccuracyStats(
      activeSession.questions,
      sessionSubmissions
    );
  }, [activeSession, sessionSubmissions]);

  const sortedQuestionAccuracy = useMemo(() => {
    if (accuracySort === 'order') return questionAccuracy;
    return [...questionAccuracy].sort(
      (a, b) =>
        a.correctRate - b.correctRate || a.questionNumber - b.questionNumber
    );
  }, [questionAccuracy, accuracySort]);

  const accuracyExtremes = useMemo(() => {
    if (questionAccuracy.length === 0 || sessionSubmissions.length === 0) {
      return null;
    }
    const sorted = [...questionAccuracy].sort(
      (a, b) => a.correctRate - b.correctRate || a.questionNumber - b.questionNumber
    );
    return {
      hardest: sorted[0],
      easiest: sorted[sorted.length - 1],
    };
  }, [questionAccuracy, sessionSubmissions.length]);

  return (
    <div className="space-y-6">
      {/* Header + Primary Excel Export CTA */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bảng xếp hạng &amp; Kết quả trực tiếp
          </h1>
          <p className="text-sm text-slate-600">
            Cập nhật liên tục theo điểm số, thời gian làm bài và hỗ trợ xuất tệp Excel tổng hợp chi tiết.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {sessions.length > 0 && (
            <select
              aria-label="Chọn phiên kiểm tra"
              value={activeSession?.id ?? ''}
              onChange={(e) => onSelectSession(e.target.value)}
              className="px-3 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 max-w-xs truncate"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.roomCode}] {s.examTitle}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={!activeSession}
            onClick={() => {
              if (activeSession) {
                exportResultsToExcel(activeSession, sessionSubmissions, sortBy);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Xuất Excel tổng hợp (.xlsx)
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <section
        aria-label="Thống kê nhanh phiên kiểm tra"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Học sinh tham gia</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.total}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {stats.submitted} đã nộp · {stats.total - stats.submitted} đang làm
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Điểm trung bình</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {stats.avgScore}
            <span className="text-sm font-normal text-slate-400">
              /{stats.maxPossible}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Tính trên toàn bộ học sinh
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Điểm cao nhất</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {stats.maxScoreEarned}
            <span className="text-sm font-normal text-slate-400">
              /{stats.maxPossible}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Thành tích dẫn đầu lớp
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Thời gian làm TB</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatDuration(stats.avgSeconds)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Phút : Giây
          </div>
        </div>
      </section>

      {/* Sorting, Filtering & Leaderboard Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Segmented Sort Control */}
          <div
            role="group"
            aria-label="Sắp xếp thứ tự bảng kết quả"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            <button
              type="button"
              onClick={() => setSortBy('score')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortBy === 'score'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Theo điểm số
            </button>
            <button
              type="button"
              onClick={() => setSortBy('time')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortBy === 'time'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Theo thời gian làm
            </button>
            <button
              type="button"
              onClick={() => setSortBy('class')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortBy === 'class'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Theo lớp &amp; tên
            </button>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo lớp"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="all">Tất cả lớp</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái làm bài"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'in_progress' | 'submitted'
                )
              }
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="all">Mọi trạng thái</option>
              <option value="submitted">Đã nộp bài</option>
              <option value="in_progress">Đang làm bài</option>
            </select>

            <div className="relative w-full sm:w-52">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm học sinh"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên học sinh..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        {rankedList.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Trophy className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">
              Chưa có dữ liệu học sinh phù hợp bộ lọc.
            </p>
            <p className="text-xs text-slate-500">
              Chia sẻ mã QR tại tab Làm bài để học sinh tham gia và xem kết quả cập nhật trực tiếp tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-16">Hạng</th>
                  <th className="py-3 px-4">Học sinh</th>
                  <th className="py-3 px-3">Lớp</th>
                  <th className="py-3 px-3">Trạng thái</th>
                  <th className="py-3 px-3 text-right">Tiến độ</th>
                  <th className="py-3 px-3 text-right">Điểm số</th>
                  <th className="py-3 px-3 text-right">Thời gian</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedList.map((sub, index) => {
                  const avatar = getAvatarById(sub.avatarId);
                  const rank = index + 1;
                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-700">
                        <span
                          className={
                            rank === 1
                              ? 'text-amber-600'
                              : rank === 2
                                ? 'text-slate-600'
                                : rank === 3
                                  ? 'text-orange-700'
                                  : 'text-slate-400'
                          }
                        >
                          #{rank}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 ${avatar.bgClass}`}
                            aria-hidden="true"
                          >
                            {avatar.symbol}
                          </span>
                          <div className="font-medium text-slate-900">
                            {sub.studentName}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700">
                        {sub.studentClass}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {sub.status === 'submitted' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Đã nộp
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            Đang làm
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        {sub.answeredCount}/{sub.totalQuestions} câu
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-blue-700">
                        {sub.score}
                        <span className="font-normal text-slate-400">
                          /{sub.maxScore}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatDuration(sub.elapsedSeconds)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectedSubmission(sub)}
                          aria-label={`Xem chi tiết bài làm của ${sub.studentName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Xem bài
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Per-Question Accuracy Statistics Section */}
      {activeSession && questionAccuracy.length > 0 && (
        <section
          aria-labelledby="question-accuracy-heading"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <h2
                  id="question-accuracy-heading"
                  className="text-base font-bold text-slate-900"
                >
                  Thống kê tỉ lệ học sinh làm đúng theo từng câu hỏi
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>
                  Tổng hợp trên{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {sessionSubmissions.length}
                  </strong>{' '}
                  học sinh
                </span>
                {accuracyExtremes && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>
                      Đúng cao nhất:{' '}
                      <strong className="font-mono tabular-nums text-emerald-700">
                        Câu {accuracyExtremes.easiest.questionNumber} (
                        {accuracyExtremes.easiest.correctRate}%)
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>
                      Cần ôn tập nhất:{' '}
                      <strong className="font-mono tabular-nums text-rose-700">
                        Câu {accuracyExtremes.hardest.questionNumber} (
                        {accuracyExtremes.hardest.correctRate}%)
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div
              role="group"
              aria-label="Sắp xếp thống kê câu hỏi"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
            >
              <button
                type="button"
                onClick={() => setAccuracySort('order')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  accuracySort === 'order'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Theo thứ tự câu
              </button>
              <button
                type="button"
                onClick={() => setAccuracySort('hardest')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  accuracySort === 'hardest'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tỉ lệ đúng thấp nhất
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-24">Câu hỏi</th>
                  <th className="py-3 px-3">Hình thức</th>
                  <th className="py-3 px-3">Đáp án chuẩn</th>
                  <th className="py-3 px-3 text-right">Đúng / Tổng HS</th>
                  <th className="py-3 px-4 min-w-[230px]">Tỉ lệ làm đúng</th>
                  <th className="py-3 px-4 text-right">Đánh giá</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedQuestionAccuracy.map((item) => {
                  const level =
                    item.totalStudents === 0
                      ? { label: 'Chưa có dữ liệu', bar: 'bg-slate-300', text: 'text-slate-500' }
                      : item.correctRate >= 75
                        ? { label: 'Nắm vững', bar: 'bg-emerald-600', text: 'text-emerald-700' }
                        : item.correctRate >= 50
                          ? { label: 'Trung bình', bar: 'bg-amber-500', text: 'text-amber-700' }
                          : { label: 'Cần ôn lại', bar: 'bg-rose-600', text: 'text-rose-700' };

                  return (
                    <tr
                      key={item.questionId}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        Câu {item.questionNumber}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {QUESTION_TYPE_SHORT_LABELS[item.type]}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {item.correctKeySummary}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          {item.fullyCorrectCount}/{item.totalStudents}
                        </div>
                        {item.partialCorrectCount > 0 && (
                          <div className="text-[11px] text-amber-700 font-mono tabular-nums">
                            +{item.partialCorrectCount} đúng một phần
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${level.bar}`}
                              style={{ width: `${Math.min(100, Math.max(0, item.correctRate))}%` }}
                            />
                          </div>
                          <span
                            className={`w-12 text-right font-mono tabular-nums text-xs font-bold ${level.text}`}
                          >
                            {item.correctRate}%
                          </span>
                        </div>
                      </td>
                      <td className={`py-3 px-4 text-right text-xs font-semibold whitespace-nowrap ${level.text}`}>
                        {level.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Per-Student Answer Breakdown Modal */}
      {inspectedSubmission && activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submission-detail-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl ${
                    getAvatarById(inspectedSubmission.avatarId).bgClass
                  }`}
                  aria-hidden="true"
                >
                  {getAvatarById(inspectedSubmission.avatarId).symbol}
                </span>
                <div>
                  <h2
                    id="submission-detail-title"
                    className="text-base font-bold text-slate-900"
                  >
                    {inspectedSubmission.studentName} · Lớp {inspectedSubmission.studentClass}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Điểm: {inspectedSubmission.score}/{inspectedSubmission.maxScore} · Thời gian: {formatDuration(inspectedSubmission.elapsedSeconds)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSubmission(null)}
                aria-label="Đóng chi tiết bài làm"
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Câu</th>
                    <th className="py-2 pr-3">Hình thức</th>
                    <th className="py-2 pr-3">Bài làm</th>
                    <th className="py-2 pr-3">Đáp án chuẩn</th>
                    <th className="py-2 text-right">Điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSession.questions.map((q) => {
                    const ans = inspectedSubmission.answers[q.id];
                    const res = gradeQuestion(q, ans);
                    return (
                      <tr key={q.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                          Câu {q.number}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {QUESTION_TYPE_SHORT_LABELS[q.type]}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-800">
                          {formatAnswerSummary(q, ans)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-600">
                          {formatCorrectKeySummary(q)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                            res.isFullyCorrect
                              ? 'text-emerald-700'
                              : res.earned > 0
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {res.earned}/{res.max}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
