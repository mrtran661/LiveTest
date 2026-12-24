import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Play,
  QrCode,
  Send,
  SlidersHorizontal,
  Square,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAvatarById, STUDENT_AVATARS } from '../data/seedData';
import type {
  Exam,
  ExamQuestion,
  QuizSession,
  StudentAnswer,
  StudentSubmission,
} from '../types';
import {
  createSafeId,
  formatDuration,
  gradeExam,
  gradeQuestion,
  isQuestionAnswered,
  QUESTION_TYPE_SHORT_LABELS,
} from '../utils/quizLogic';
import type { StudentLoginProfile } from '../utils/roleAccess';
import { AnswerPanelContent, type SubmittedExamSummary } from './AnswerPanelContent';
import { PdfExamViewer } from './PdfExamViewer';

interface QuizTabProps {
  exams: Exam[];
  activeSession: QuizSession | null;
  submissions: StudentSubmission[];
  isQrStudentMode: boolean;
  initialStudentProfile?: StudentLoginProfile | null;
  onSelectExamForSession: (exam: Exam, durationMinutes: number) => Promise<void>;
  onStartSession: (durationMinutes: number) => Promise<void>;
  onEndSession: () => Promise<void>;
  onCreateStudentSubmission: (submission: StudentSubmission) => Promise<void>;
  onSyncStudentSubmission: (
    sessionId: string,
    submissionId: string,
    patch: Pick<
      StudentSubmission,
      'answers' | 'score' | 'correctCount' | 'answeredCount' | 'elapsedSeconds'
    > & {
      status?: 'in_progress' | 'submitted';
      submittedAtMs?: number;
    }
  ) => Promise<void>;
  onGoToResults: () => void;
}

export function QuizTab({
  exams,
  activeSession,
  submissions,
  isQrStudentMode,
  initialStudentProfile,
  onSelectExamForSession,
  onStartSession,
  onEndSession,
  onCreateStudentSubmission,
  onSyncStudentSubmission,
  onGoToResults,
}: QuizTabProps) {
  const [selectedExamId, setSelectedExamId] = useState<string>(
    activeSession?.examId ?? exams[0]?.id ?? ''
  );
  const [durationInput, setDurationInput] = useState<number>(
    activeSession ? Math.round(activeSession.durationSeconds / 60) : 15
  );
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedQrLink, setCopiedQrLink] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);

  // Student participation state
  const [studentJoined, setStudentJoined] = useState(Boolean(initialStudentProfile));
  const [showStudentEntry, setShowStudentEntry] = useState(
    isQrStudentMode && !initialStudentProfile
  );
  const [studentName, setStudentName] = useState(
    initialStudentProfile?.studentName ?? ''
  );
  const [studentClass, setStudentClass] = useState(
    initialStudentProfile?.studentClass ?? ''
  );
  const [selectedAvatarId, setSelectedAvatarId] = useState(
    initialStudentProfile?.avatarId ?? 'owl'
  );
  const [entryError, setEntryError] = useState('');

  // Live exam-taking state
  const [submissionId, setSubmissionId] = useState<string | null>(
    initialStudentProfile?.submissionId ?? null
  );
  const [studentStartedAtMs, setStudentStartedAtMs] = useState<number>(
    initialStudentProfile?.startedAtMs ?? 0
  );
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [submittedResult, setSubmittedResult] =
    useState<SubmittedExamSummary | null>(null);

  // Mobile reading-priority & right-edge slide-over drawer state
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const autoCloseTimerRef = useRef<number | null>(null);

  // Live ticking clock
  const [nowMs, setNowMs] = useState(() => Date.now());
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearInterval(id);
      if (autoCloseTimerRef.current) {
        window.clearTimeout(autoCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (activeSession) {
      setSelectedExamId(activeSession.examId);
      setDurationInput(Math.max(1, Math.round(activeSession.durationSeconds / 60)));
    }
  }, [activeSession?.id, activeSession?.examId, activeSession?.durationSeconds]);

  useEffect(() => {
    if (initialStudentProfile) {
      setSubmissionId(initialStudentProfile.submissionId);
      setStudentName(initialStudentProfile.studentName);
      setStudentClass(initialStudentProfile.studentClass);
      setSelectedAvatarId(initialStudentProfile.avatarId);
      setStudentStartedAtMs(initialStudentProfile.startedAtMs);
      setStudentJoined(true);
      setShowStudentEntry(false);
    } else if (isQrStudentMode) {
      setShowStudentEntry(true);
    }
  }, [isQrStudentMode, initialStudentProfile]);

  const currentQuestions: ExamQuestion[] = activeSession?.questions ?? [];
  const activeQuestion = currentQuestions[activeQuestionIndex] ?? currentQuestions[0];

  const remainingSeconds = useMemo(() => {
    if (!activeSession) return durationInput * 60;
    if (activeSession.status === 'waiting') return activeSession.durationSeconds;
    if (activeSession.status === 'finished') return 0;
    const elapsed = Math.floor((nowMs - activeSession.startedAtMs) / 1000);
    return Math.max(0, activeSession.durationSeconds - elapsed);
  }, [activeSession, durationInput, nowMs]);

  const qrJoinUrl = useMemo(() => {
    const base =
      window.location.origin && window.location.origin !== 'null'
        ? `${window.location.origin}${window.location.pathname}`
        : window.location.href.split('?')[0];
    if (!activeSession) return base;
    const params = new URLSearchParams({ join: activeSession.id });
    return `${base}?${params.toString()}`;
  }, [activeSession]);

  const gradeSummary = useMemo(
    () => gradeExam(currentQuestions, answers),
    [currentQuestions, answers]
  );

  const handleCopyQrLink = async () => {
    try {
      await navigator.clipboard.writeText(qrJoinUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = qrJoinUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedQrLink(true);
    window.setTimeout(() => setCopiedQrLink(false), 2000);
  };

  const handleExamDropdownChange = async (nextExamId: string) => {
    setSelectedExamId(nextExamId);
    const chosen = exams.find((e) => e.id === nextExamId);
    if (!chosen) return;
    setDurationInput(chosen.durationMinutes);
    setSessionBusy(true);
    try {
      await onSelectExamForSession(chosen, chosen.durationMinutes);
      // Reset local student preview state when switching exam
      setStudentJoined(false);
      setSubmittedResult(null);
      setAnswers({});
      setActiveQuestionIndex(0);
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStartClick = async () => {
    setSessionBusy(true);
    try {
      await onStartSession(Math.max(1, Math.min(300, durationInput || 15)));
    } finally {
      setSessionBusy(false);
    }
  };

  const handleEndClick = async () => {
    setSessionBusy(true);
    try {
      await onEndSession();
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStudentJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError('');

    const trimmedName = studentName.trim();
    const trimmedClass = studentClass.trim();

    if (!trimmedName) {
      setEntryError('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    if (!trimmedClass) {
      setEntryError('Vui lòng nhập lớp của bạn (ví dụ: 12A1).');
      return;
    }
    if (!activeSession) {
      setEntryError('Chưa có phiên làm bài nào được chọn.');
      return;
    }

    const now = Date.now();
    const newSubId = createSafeId('sub');
    const maxScore =
      Math.round(
        activeSession.questions.reduce((s, q) => s + q.points, 0) * 100
      ) / 100;

    const initialSub: StudentSubmission = {
      id: newSubId,
      sessionId: activeSession.id,
      studentName: trimmedName,
      studentClass: trimmedClass.toUpperCase(),
      avatarId: selectedAvatarId,
      status: 'in_progress',
      answers: {},
      score: 0,
      maxScore: Math.max(0.1, maxScore),
      correctCount: 0,
      totalQuestions: activeSession.questions.length,
      answeredCount: 0,
      elapsedSeconds: 0,
      startedAtMs: now,
      submittedAtMs: 0,
    };

    try {
      await onCreateStudentSubmission(initialSub);
      setSubmissionId(newSubId);
      setStudentStartedAtMs(now);
      setAnswers({});
      setActiveQuestionIndex(0);
      setSubmittedResult(null);
      setStudentJoined(true);
      setShowStudentEntry(false);
    } catch (err) {
      setEntryError(
        err instanceof Error
          ? err.message
          : 'Không thể tham gia phòng kiểm tra lúc này.'
      );
    }
  };

  const scheduleSyncProgress = (nextAnswers: Record<string, StudentAnswer>) => {
    if (!activeSession || !submissionId || submittedResult) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      const graded = gradeExam(activeSession.questions, nextAnswers);
      const elapsedSeconds = Math.max(
        1,
        Math.floor((Date.now() - studentStartedAtMs) / 1000)
      );
      void onSyncStudentSubmission(activeSession.id, submissionId, {
        answers: nextAnswers,
        score: graded.score,
        correctCount: graded.correctCount,
        answeredCount: graded.answeredCount,
        elapsedSeconds,
        status: 'in_progress',
      });
    }, 800);
  };

  const updateCurrentAnswer = (
    questionId: string,
    updater: (prev?: StudentAnswer) => StudentAnswer
  ) => {
    if (submittedResult || activeSession?.status === 'finished') return;
    setAnswers((prev) => {
      const next = {
        ...prev,
        [questionId]: updater(prev[questionId]),
      };
      scheduleSyncProgress(next);
      return next;
    });
  };

  const handleSubmitExam = async () => {
    if (!activeSession || submittedResult) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    const graded = gradeExam(activeSession.questions, answers);
    const elapsedSeconds = Math.max(
      1,
      Math.floor((Date.now() - (studentStartedAtMs || Date.now())) / 1000)
    );
    if (submissionId) {
      await onSyncStudentSubmission(activeSession.id, submissionId, {
        answers,
        score: graded.score,
        correctCount: graded.correctCount,
        answeredCount: graded.answeredCount,
        elapsedSeconds,
        status: 'submitted',
        submittedAtMs: Date.now(),
      });
    }
    setSubmittedResult({
      score: graded.score,
      maxScore: graded.maxScore,
      correctCount: graded.correctCount,
      totalQuestions: graded.totalQuestions,
      elapsedSeconds,
    });
  };

  // Auto-submit if session ends while student is taking exam
  useEffect(() => {
    if (
      studentJoined &&
      !submittedResult &&
      activeSession?.status === 'finished'
    ) {
      void handleSubmitExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.status, studentJoined, submittedResult]);

  const sessionStatusMeta = !activeSession
    ? { label: 'Chưa chọn đề', cls: 'text-slate-600' }
    : activeSession.status === 'active'
      ? { label: 'Đang làm bài', cls: 'text-emerald-700' }
      : activeSession.status === 'finished'
        ? { label: 'Đã kết thúc', cls: 'text-rose-700' }
        : { label: 'Sẵn sàng mở lớp', cls: 'text-amber-700' };

  const activeAvatar = getAvatarById(selectedAvatarId);

  const handleOpenQuestionOnMobile = (idx: number) => {
    if (autoCloseTimerRef.current) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    setActiveQuestionIndex(idx);
    setMobileDrawerOpen(true);
  };

  const handleMobileAnswerCompleted = () => {
    if (autoCloseTimerRef.current) {
      window.clearTimeout(autoCloseTimerRef.current);
    }
    autoCloseTimerRef.current = window.setTimeout(() => {
      setMobileDrawerOpen(false);
      autoCloseTimerRef.current = null;
    }, 180);
  };

  const handleSubmitOrPromptJoin = () => {
    if (!studentJoined) {
      setMobileDrawerOpen(false);
      setShowStudentEntry(true);
    } else {
      void handleSubmitExam();
    }
  };

  const handleRailTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleRailTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    if (touchStartXRef.current - endX > 28) {
      setMobileDrawerOpen(true);
    }
    touchStartXRef.current = null;
  };

  const handleDrawerTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleDrawerTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    if (endX - touchStartXRef.current > 48) {
      setMobileDrawerOpen(false);
    }
    touchStartXRef.current = null;
  };

  const getQuestionButtonStyle = (q: ExamQuestion, idx: number) => {
    const isCurrent = idx === activeQuestionIndex;
    const answered = isQuestionAnswered(q, answers[q.id]);
    const graded = submittedResult ? gradeQuestion(q, answers[q.id]) : null;

    let btnClass =
      'bg-white text-slate-700 border-slate-200 hover:border-blue-400';
    if (graded) {
      btnClass = graded.isFullyCorrect
        ? 'bg-emerald-600 text-white border-emerald-600'
        : graded.earned > 0
          ? 'bg-amber-500 text-white border-amber-500'
          : 'bg-rose-600 text-white border-rose-600';
    } else if (answered) {
      btnClass =
        'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700';
    }
    if (isCurrent) {
      btnClass += answered || graded
        ? ' ring-2 ring-blue-600 ring-offset-1 font-bold'
        : ' ring-2 ring-blue-600 border-blue-600 font-bold';
    }
    return btnClass;
  };

  return (
    <div className="space-y-2 lg:space-y-5">
      {/* Compact Mobile Exam Status Strip (prioritizes PDF reading area on phones/tablets) */}
      {activeSession && !showStudentEntry && (
        <div className="lg:hidden bg-white border border-slate-200 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
            {studentJoined ? (
              <span
                className={`w-6 h-6 rounded-md flex items-center justify-center text-sm shrink-0 ${activeAvatar.bgClass}`}
                aria-hidden="true"
              >
                {activeAvatar.symbol}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-slate-900 shrink-0">
              <Clock
                className={`w-3.5 h-3.5 ${
                  remainingSeconds <= 60 && activeSession.status === 'active'
                    ? 'text-rose-600'
                    : 'text-blue-700'
                }`}
                aria-hidden="true"
              />
              <span
                className={
                  remainingSeconds <= 60 && activeSession.status === 'active'
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }
              >
                {formatDuration(remainingSeconds)}
              </span>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums shrink-0">
              <strong className="text-slate-900">{gradeSummary.answeredCount}</strong>/
              {currentQuestions.length} câu
            </span>
            {studentJoined ? (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="truncate font-medium text-slate-700">
                  {studentName}
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
                <span className={`hidden sm:inline truncate font-medium ${sessionStatusMeta.cls}`}>
                  {sessionStatusMeta.label}
                </span>
              </>
            )}
          </div>

          {!isQrStudentMode && (
            <div className="flex items-center gap-1.5 shrink-0">
              {!studentJoined && (
                <button
                  type="button"
                  onClick={() => setShowStudentEntry(true)}
                  className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Vào thi
                </button>
              )}
              <button
                type="button"
                aria-expanded={mobileControlsOpen}
                aria-controls="classroom-host-controls"
                onClick={() => setMobileControlsOpen((v) => !v)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Điều khiển</span>
                {mobileControlsOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Classroom Host Control Bar (always visible on desktop; collapsible on mobile) */}
      {!isQrStudentMode && (
        <section
          id="classroom-host-controls"
          aria-label="Điều khiển phiên làm bài"
          className={`bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-4 ${
            mobileControlsOpen || showStudentEntry || !activeSession
              ? 'block'
              : 'hidden lg:block'
          }`}
        >
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
            {/* Left: Exam Selector & Duration */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-3 flex-1 min-w-0">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="quiz-exam-select"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Chọn đề kiểm tra
                </label>
                <select
                  id="quiz-exam-select"
                  value={selectedExamId}
                  disabled={sessionBusy}
                  onChange={(e) => handleExamDropdownChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.questions.length} câu)
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-full sm:w-36 shrink-0">
                <label
                  htmlFor="quiz-duration-input"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Thời gian (phút)
                </label>
                <input
                  id="quiz-duration-input"
                  type="number"
                  min={1}
                  max={300}
                  value={durationInput}
                  onChange={(e) => setDurationInput(Number(e.target.value))}
                  disabled={activeSession?.status === 'active'}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                />
              </div>
            </div>

            {/* Right: Session Start / End / QR / Student Mode Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={
                  sessionBusy ||
                  !activeSession ||
                  activeSession.status === 'active'
                }
                onClick={handleStartClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Bắt đầu
              </button>

              <button
                type="button"
                disabled={
                  sessionBusy ||
                  !activeSession ||
                  activeSession.status !== 'active'
                }
                onClick={handleEndClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                Kết thúc
              </button>

              <button
                type="button"
                disabled={!activeSession}
                onClick={() => setShowQrModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                Mã QR học sinh
              </button>

              {!studentJoined && (
                <button
                  type="button"
                  disabled={!activeSession}
                  onClick={() => setShowStudentEntry(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  Vào làm bài (Học sinh)
                </button>
              )}
            </div>
          </div>

          {/* Quiet Session Metadata Strip */}
          {activeSession && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  Trạng thái:{' '}
                  <strong className={sessionStatusMeta.cls}>
                    {sessionStatusMeta.label}
                  </strong>
                </span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <span>
                  Mã phòng:{' '}
                  <strong className="font-mono text-slate-900">
                    {activeSession.roomCode}
                  </strong>
                </span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <strong className="font-mono tabular-nums text-slate-900">
                    {submissions.length}
                  </strong>{' '}
                  học sinh tham gia
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono tabular-nums">
                <Clock
                  className={`w-4 h-4 ${
                    remainingSeconds <= 60 && activeSession.status === 'active'
                      ? 'text-rose-600'
                      : 'text-blue-700'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-base font-bold ${
                    remainingSeconds <= 60 && activeSession.status === 'active'
                      ? 'text-rose-700'
                      : 'text-slate-900'
                  }`}
                >
                  {formatDuration(remainingSeconds)}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Student Onboarding / Identification Form */}
      {showStudentEntry && !studentJoined && activeSession && (
        <section
          aria-labelledby="student-join-heading"
          className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="student-join-heading"
                className="text-lg font-bold text-slate-900"
              >
                Nhập thông tin học sinh để làm bài
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                {activeSession.examTitle} · Mã phòng{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {activeSession.roomCode}
                </span>
              </p>
            </div>
            {!isQrStudentMode && (
              <button
                type="button"
                onClick={() => setShowStudentEntry(false)}
                aria-label="Đóng biểu mẫu nhập thông tin học sinh"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <form onSubmit={handleStudentJoinSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="student-name-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Họ và tên học sinh <span className="text-rose-600">*</span>
                </label>
                <input
                  id="student-name-input"
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Thư"
                  maxLength={100}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="student-class-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Lớp <span className="text-rose-600">*</span>
                </label>
                <input
                  id="student-class-input"
                  type="text"
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="12A1"
                  maxLength={32}
                  className="w-full px-3.5 py-2 text-sm uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700">
                Chọn biểu tượng cá nhân ({activeAvatar.label})
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {STUDENT_AVATARS.map((av) => {
                  const chosen = selectedAvatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      aria-pressed={chosen}
                      aria-label={`Biểu tượng ${av.label}`}
                      onClick={() => setSelectedAvatarId(av.id)}
                      className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-lg border text-center transition-colors ${
                        chosen
                          ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xl leading-none" aria-hidden="true">
                        {av.symbol}
                      </span>
                      <span className="text-[11px] text-slate-600 mt-1 truncate max-w-full">
                        {av.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {entryError && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                {entryError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Vào làm bài ngay
            </button>
          </form>
        </section>
      )}

      {/* Exam Room: Mobile Reading-First + Right-Edge Question Slider Rail & Slide-Over Drawer | Desktop Split-Screen */}
      {activeSession && !showStudentEntry && (
        <>
          {/* MOBILE & TABLET (< lg): Reading-Priority PDF Stage + Right-Edge Vertical Question Slider */}
          <div
            className={`lg:hidden relative flex w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 ${
              isQrStudentMode
                ? 'h-[calc(100dvh-124px)] min-h-[500px]'
                : mobileControlsOpen
                  ? 'h-[62dvh] min-h-[420px]'
                  : 'h-[calc(100dvh-166px)] min-h-[480px]'
            }`}
          >
            {/* Main Reading Area (~86-88% screen width dedicated to exam PDF) */}
            <div className="flex-1 min-w-0 h-full">
              <PdfExamViewer
                embedUrl={activeSession.examEmbedUrl}
                examTitle={activeSession.examTitle}
                activeQuestionNumber={activeQuestion?.number}
                borderless
              />
            </div>

            {/* Right-Edge Vertical Question Slider Rail (Thanh trượt chọn câu hỏi bên lề phải) */}
            <nav
              aria-label="Thanh trượt chọn câu hỏi bên lề phải"
              onTouchStart={handleRailTouchStart}
              onTouchEnd={handleRailTouchEnd}
              className="w-[52px] shrink-0 h-full bg-white border-l border-slate-200 flex flex-col select-none"
            >
              {/* Slide-Out Handle Button */}
              <button
                type="button"
                aria-label="Mở thanh điền đáp án"
                aria-expanded={mobileDrawerOpen}
                onClick={() => setMobileDrawerOpen(true)}
                className="min-h-[46px] w-full shrink-0 border-b border-slate-200 bg-blue-50/90 hover:bg-blue-100 active:bg-blue-100 text-blue-700 flex flex-col items-center justify-center gap-0.5 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span className="text-[10px] font-semibold leading-none">
                  Đáp án
                </span>
              </button>

              {/* Scrollable Vertical Question Numbers (green-only when answered, no chosen answer text shown) */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1.5 px-1 space-y-1.5">
                {currentQuestions.map((q, idx) => {
                  const isCurrent = idx === activeQuestionIndex;
                  const answered = isQuestionAnswered(q, answers[q.id]);
                  const btnClass = getQuestionButtonStyle(q, idx);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleOpenQuestionOnMobile(idx)}
                      aria-label={`Mở câu ${q.number} (${
                        answered ? 'đã làm' : 'chưa làm'
                      })`}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`w-full min-h-[44px] rounded-lg border flex items-center justify-center transition-colors ${btnClass}`}
                    >
                      <span className="text-sm font-mono font-bold tabular-nums leading-none">
                        {q.number}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Quick Submit / Score Button */}
              <button
                type="button"
                aria-label={
                  submittedResult ? 'Xem kết quả đã nộp' : 'Mở phiếu nộp bài'
                }
                onClick={() => setMobileDrawerOpen(true)}
                className={`min-h-[46px] w-full shrink-0 border-t flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  submittedResult
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                    : 'bg-blue-700 hover:bg-blue-800 text-white border-blue-800'
                }`}
              >
                {submittedResult ? (
                  <>
                    <span className="text-[11px] font-mono font-bold tabular-nums leading-none">
                      {submittedResult.score}đ
                    </span>
                    <span className="text-[9px] leading-none opacity-90">
                      Điểm
                    </span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="text-[10px] font-semibold leading-none">
                      Nộp
                    </span>
                  </>
                )}
              </button>
            </nav>
          </div>

          {/* MOBILE RIGHT-EDGE SLIDE-OVER ANSWER DRAWER */}
          <div
            className={`fixed inset-0 z-40 lg:hidden transition-[visibility] duration-200 ${
              mobileDrawerOpen
                ? 'visible pointer-events-auto'
                : 'invisible pointer-events-none'
            }`}
            aria-hidden={!mobileDrawerOpen}
          >
            {/* Backdrop Scrim (tap left edge to return to reading exam) */}
            <button
              type="button"
              tabIndex={mobileDrawerOpen ? 0 : -1}
              aria-label="Đóng thanh điền đáp án và quay lại xem đề"
              onClick={() => setMobileDrawerOpen(false)}
              className={`absolute inset-0 bg-slate-900/35 transition-opacity duration-200 ${
                mobileDrawerOpen ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Sliding Answer Sheet Panel */}
            <div
              role="dialog"
              aria-modal={mobileDrawerOpen}
              aria-label="Phiếu điền đáp án"
              onTouchStart={handleDrawerTouchStart}
              onTouchEnd={handleDrawerTouchEnd}
              className={`absolute top-0 right-0 bottom-0 w-[min(86vw,360px)] max-w-full bg-white shadow-2xl border-l border-slate-200 flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                mobileDrawerOpen ? 'translate-x-0' : 'translate-x-full'
              }`}
            >
              {/* Drawer Header */}
              <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 shrink-0 flex items-center justify-between gap-2">
                {studentJoined ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 ${activeAvatar.bgClass}`}
                      aria-hidden="true"
                    >
                      {activeAvatar.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {studentName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {studentClass.toUpperCase()} · {gradeSummary.answeredCount}/
                        {currentQuestions.length} · {formatDuration(remainingSeconds)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        Phiếu trả lời ({gradeSummary.answeredCount}/
                        {currentQuestions.length})
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        Còn lại {formatDuration(remainingSeconds)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setShowStudentEntry(true);
                      }}
                      className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg shrink-0 whitespace-nowrap"
                    >
                      Nhập tên
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Đóng thanh điền đáp án"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg shrink-0 transition-colors"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Quick Horizontal Question Switcher Strip inside Drawer */}
              <div className="px-3 py-2 border-b border-slate-200 bg-white shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {currentQuestions.map((q, idx) => {
                    const isCurrent = idx === activeQuestionIndex;
                    const btnClass = getQuestionButtonStyle(q, idx);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveQuestionIndex(idx)}
                        aria-label={`Chuyển sang câu ${q.number}`}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center shrink-0 transition-colors ${btnClass}`}
                      >
                        <span className="text-xs font-mono font-bold tabular-nums leading-none">
                          {q.number}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shared Answer Inputs + Auto-Hide on Complete + Prev/Xem đề/Next + Submit */}
              <AnswerPanelContent
                activeQuestion={activeQuestion}
                activeQuestionIndex={activeQuestionIndex}
                totalQuestions={currentQuestions.length}
                answers={answers}
                answeredCount={gradeSummary.answeredCount}
                submittedResult={submittedResult}
                studentJoined={studentJoined}
                isQrStudentMode={isQrStudentMode}
                onUpdateAnswer={updateCurrentAnswer}
                onAnswerCompleted={handleMobileAnswerCompleted}
                onPrevQuestion={() =>
                  setActiveQuestionIndex((i) => Math.max(0, i - 1))
                }
                onNextQuestion={() =>
                  setActiveQuestionIndex((i) =>
                    Math.min(currentQuestions.length - 1, i + 1)
                  )
                }
                onSubmitOrPromptJoin={handleSubmitOrPromptJoin}
                onGoToResults={() => {
                  setMobileDrawerOpen(false);
                  onGoToResults();
                }}
                onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
                inputIdPrefix="mobile"
              />
            </div>
          </div>

          {/* DESKTOP (>= lg): Classic 12-Column Split-Screen Exam Room */}
          <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-stretch lg:min-h-[540px]">
            {/* Left Zone: PDF Exam Viewer */}
            <div className="lg:col-span-8 lg:h-[calc(100vh-252px)] lg:min-h-[540px]">
              <PdfExamViewer
                embedUrl={activeSession.examEmbedUrl}
                examTitle={activeSession.examTitle}
                activeQuestionNumber={activeQuestion?.number}
              />
            </div>

            {/* Right Zone: Question Selector + Active Question Answer Form */}
            <aside
              aria-label="Phiếu trả lời câu hỏi"
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col lg:h-[calc(100vh-252px)] lg:min-h-[540px] overflow-hidden"
            >
              {/* Student / Progress Header */}
              <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-2">
                {studentJoined ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 ${activeAvatar.bgClass}`}
                        aria-hidden="true"
                      >
                        {activeAvatar.symbol}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {studentName}
                        </div>
                        <div className="text-xs text-slate-500">
                          Lớp {studentClass.toUpperCase()} · Đã làm{' '}
                          <span className="font-mono tabular-nums font-semibold text-slate-800">
                            {gradeSummary.answeredCount}/{currentQuestions.length}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Còn lại</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-blue-700">
                        {formatDuration(remainingSeconds)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Phiếu trả lời ({currentQuestions.length} câu)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Chọn câu hỏi bên dưới hoặc nhập thông tin học sinh để tính điểm xếp hạng.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStudentEntry(true)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg shrink-0 whitespace-nowrap"
                    >
                      Nhập tên HS
                    </button>
                  </div>
                )}
              </div>

              {/* Question Number Grid Selector */}
              <div className="p-4 border-b border-slate-200 shrink-0">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>Chọn câu hỏi</span>
                  <span className="font-mono tabular-nums">
                    {gradeSummary.answeredCount}/{currentQuestions.length} đã trả lời
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {currentQuestions.map((q, idx) => {
                    const isCurrent = idx === activeQuestionIndex;
                    const btnClass = getQuestionButtonStyle(q, idx);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveQuestionIndex(idx)}
                        aria-label={`Chọn câu ${q.number} (${QUESTION_TYPE_SHORT_LABELS[q.type]})`}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`h-9 rounded-lg border text-xs font-mono tabular-nums transition-colors ${btnClass}`}
                      >
                        {q.number}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shared Answer Inputs + Prev/Next + Submit */}
              <AnswerPanelContent
                activeQuestion={activeQuestion}
                activeQuestionIndex={activeQuestionIndex}
                totalQuestions={currentQuestions.length}
                answers={answers}
                answeredCount={gradeSummary.answeredCount}
                submittedResult={submittedResult}
                studentJoined={studentJoined}
                isQrStudentMode={isQrStudentMode}
                onUpdateAnswer={updateCurrentAnswer}
                onPrevQuestion={() =>
                  setActiveQuestionIndex((i) => Math.max(0, i - 1))
                }
                onNextQuestion={() =>
                  setActiveQuestionIndex((i) =>
                    Math.min(currentQuestions.length - 1, i + 1)
                  )
                }
                onSubmitOrPromptJoin={handleSubmitOrPromptJoin}
                onGoToResults={onGoToResults}
                inputIdPrefix="desktop"
              />
            </aside>
          </div>
        </>
      )}

      {/* QR Code Classroom Join Modal */}
      {showQrModal && activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="qr-modal-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Quét mã QR để vào làm bài
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeSession.examTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                aria-label="Đóng cửa sổ mã QR"
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center py-4 px-6 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <QRCodeSVG
                  value={qrJoinUrl}
                  size={210}
                  level="M"
                  includeMargin={false}
                />
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-500">Mã phòng lớp học</div>
                <div className="text-2xl font-mono font-bold tracking-widest text-blue-700 mt-0.5">
                  {activeSession.roomCode}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-slate-500">Đường dẫn cho học sinh:</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Đường dẫn làm bài cho học sinh"
                  value={qrJoinUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopyQrLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
                >
                  {copiedQrLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedQrLink ? 'Đã chép' : 'Sao chép'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowQrModal(false);
                  setShowStudentEntry(true);
                }}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                Mở giao diện học sinh trên máy này →
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
