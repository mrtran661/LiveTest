import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChoiceOption,
  Exam,
  ExamQuestion,
  QuestionType,
  TeacherAccount,
  TrueFalseKey,
} from '../types';
import {
  downloadAnswerKeyTemplate,
  parseAnswerKeyExcelFile,
  TEMPLATE_SHEET_NAMES,
} from '../utils/excelAnswerKey';
import {
  CHOICE_OPTIONS,
  createSafeId,
  parseGoogleDrivePdfUrl,
  QUESTION_TYPE_LABELS,
  sanitizeShortAnswerInput,
  TRUE_FALSE_KEYS,
} from '../utils/quizLogic';
import { PdfExamViewer } from './PdfExamViewer';

interface TeacherTabProps {
  teachers: TeacherAccount[];
  activeTeacher: TeacherAccount | null;
  exams: Exam[];
  isFirebaseConnected?: boolean;
  authBusy?: boolean;
  onConnectFirebase?: () => Promise<void>;
  onLoginTeacher: (username: string, accessCode: string) => { ok: boolean; error?: string };
  onSelectQuickTeacher: (teacher: TeacherAccount) => void;
  onSaveExam: (exam: Exam, isUpdate: boolean) => Promise<void>;
  onDeleteExam: (examId: string) => Promise<void>;
  onLaunchExamQuiz: (exam: Exam) => void;
}

function createDefaultQuestion(number: number, type: QuestionType): ExamQuestion {
  const base: ExamQuestion = {
    id: createSafeId(`q${number}`),
    number,
    type,
    points: type === 'true_false' ? 1 : 0.5,
  };
  if (type === 'single_choice') base.correctSingle = 'A';
  if (type === 'multi_choice') base.correctMulti = ['A', 'B'];
  if (type === 'true_false') base.correctTrueFalse = { a: true, b: false, c: true, d: false };
  if (type === 'short_answer') base.correctShort = '';
  return base;
}

export function TeacherTab({
  teachers,
  activeTeacher,
  exams,
  isFirebaseConnected,
  authBusy,
  onConnectFirebase,
  onLoginTeacher,
  onSelectQuickTeacher,
  onSaveExam,
  onDeleteExam,
  onLaunchExamQuiz,
}: TeacherTabProps) {
  // Teacher credential login form
  const [loginUser, setLoginUser] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showSwitchLogin, setShowSwitchLogin] = useState(false);

  // Selected exam editor state
  const [selectedExamId, setSelectedExamId] = useState<string | null>(
    exams[0]?.id ?? null
  );
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(activeTeacher?.subject ?? 'Toán học');
  const [grade, setGrade] = useState('Lớp 12');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [driveUrl, setDriveUrl] = useState('');
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  // Excel import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [excelReplaceMode, setExcelReplaceMode] = useState(true);
  const [excelImporting, setExcelImporting] = useState(false);
  const [isDraggingExcel, setIsDraggingExcel] = useState(false);
  const [excelImportMessage, setExcelImportMessage] = useState('');
  const [excelImportWarnings, setExcelImportWarnings] = useState<string[]>([]);
  const [excelImportError, setExcelImportError] = useState('');

  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  // Load selected exam into form whenever selection changes
  useEffect(() => {
    if (isCreatingNew) return;
    const target = exams.find((e) => e.id === selectedExamId) ?? exams[0];
    if (target) {
      setSelectedExamId(target.id);
      setTitle(target.title);
      setSubject(target.subject);
      setGrade(target.grade);
      setDurationMinutes(target.durationMinutes);
      setDriveUrl(target.driveUrl);
      setQuestions(target.questions.map((q) => ({ ...q })));
      setSaveError('');
    }
  }, [selectedExamId, exams, isCreatingNew]);

  const parsedUrl = useMemo(() => parseGoogleDrivePdfUrl(driveUrl), [driveUrl]);

  const totalPoints = useMemo(
    () =>
      Math.round(
        questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0) * 100
      ) / 100,
    [questions]
  );

  const typeCounts = useMemo(() => {
    const counts: Record<QuestionType, number> = {
      single_choice: 0,
      multi_choice: 0,
      true_false: 0,
      short_answer: 0,
    };
    for (const q of questions) {
      counts[q.type] += 1;
    }
    return counts;
  }, [questions]);

  const handleStartNewExam = () => {
    setIsCreatingNew(true);
    setSelectedExamId(null);
    setTitle('');
    setSubject(activeTeacher?.subject ?? 'Toán học');
    setGrade('Lớp 12');
    setDurationMinutes(15);
    setDriveUrl('');
    setQuestions([
      createDefaultQuestion(1, 'single_choice'),
      createDefaultQuestion(2, 'true_false'),
      createDefaultQuestion(3, 'short_answer'),
    ]);
    setSaveError('');
    setSaveSuccess('');
  };

  const handleSelectExistingExam = (exam: Exam) => {
    setIsCreatingNew(false);
    setSelectedExamId(exam.id);
    setTitle(exam.title);
    setSubject(exam.subject);
    setGrade(exam.grade);
    setDurationMinutes(exam.durationMinutes);
    setDriveUrl(exam.driveUrl);
    setQuestions(exam.questions.map((q) => ({ ...q })));
    setSaveError('');
    setSaveSuccess('');
  };

  const handleAddQuestion = (type: QuestionType) => {
    if (questions.length >= 100) {
      setSaveError('Mỗi đề thi hỗ trợ tối đa 100 câu hỏi.');
      return;
    }
    setQuestions((prev) => [
      ...prev,
      createDefaultQuestion(prev.length + 1, type),
    ]);
  };

  const handleChangeQuestionType = (id: string, nextType: QuestionType) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const fresh = createDefaultQuestion(q.number, nextType);
        return {
          ...fresh,
          id: q.id,
          number: q.number,
          points: q.points,
          note: q.note,
        };
      })
    );
  };

  const handleUpdateQuestion = (
    id: string,
    updater: (q: ExamQuestion) => ExamQuestion
  ) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? updater(q) : q)));
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) =>
      prev
        .filter((q) => q.id !== id)
        .map((q, idx) => ({ ...q, number: idx + 1 }))
    );
  };

  const handleExcelFileSelected = async (file: File | null) => {
    if (!file) return;
    setExcelImportError('');
    setExcelImportMessage('');
    setExcelImportWarnings([]);
    setSaveError('');

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setExcelImportError(
        'Vui lòng chọn tệp Excel đúng định dạng (.xlsx hoặc .xls).'
      );
      return;
    }

    setExcelImporting(true);
    try {
      const result = await parseAnswerKeyExcelFile(file);
      if (result.questions.length === 0) {
        setExcelImportError(
          'Không tìm thấy câu hỏi hợp lệ nào trong tệp Excel. Hãy tải lại file mẫu 3 sheet và điền đáp án theo đúng cột.'
        );
        setExcelImportWarnings(result.warnings);
        return;
      }

      if (excelReplaceMode) {
        setQuestions(result.questions);
      } else {
        setQuestions((prev) => {
          const combined = [...prev, ...result.questions].slice(0, 100);
          return combined.map((q, idx) => ({ ...q, number: idx + 1 }));
        });
      }

      setExcelImportMessage(
        `Đã nạp ${result.questions.length} câu từ "${file.name}" (${result.counts.choice} Trắc nghiệm · ${result.counts.trueFalse} Đúng/Sai · ${result.counts.shortAnswer} Trả lời ngắn). Hãy kiểm tra lại bên dưới và bấm Lưu đề.`
      );
      setExcelImportWarnings(result.warnings);
    } catch {
      setExcelImportError(
        'Không thể đọc tệp Excel này. Vui lòng kiểm tra tệp không bị lỗi hoặc mật khẩu bảo vệ.'
      );
    } finally {
      setExcelImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const buildValidatedExam = (): Exam | null => {
    setSaveError('');
    if (!title.trim()) {
      setSaveError('Vui lòng nhập tên đề kiểm tra.');
      return null;
    }
    if (!parsedUrl.valid) {
      setSaveError(
        parsedUrl.error ?? 'Link đề PDF trên Google Drive chưa hợp lệ.'
      );
      return null;
    }
    if (questions.length === 0) {
      setSaveError('Vui lòng nạp ít nhất 1 câu hỏi kèm đáp án.');
      return null;
    }

    for (const q of questions) {
      if (q.type === 'single_choice' && !q.correctSingle) {
        setSaveError(`Câu ${q.number}: Vui lòng chọn đáp án đúng (A–D).`);
        return null;
      }
      if (
        q.type === 'multi_choice' &&
        (!q.correctMulti || q.correctMulti.length === 0)
      ) {
        setSaveError(`Câu ${q.number}: Vui lòng chọn ít nhất 1 đáp án đúng.`);
        return null;
      }
      if (q.type === 'short_answer' && !q.correctShort?.trim()) {
        setSaveError(`Câu ${q.number}: Vui lòng nhập đáp án trả lời ngắn (tối đa 4 ký tự).`);
        return null;
      }
    }

    const existing = !isCreatingNew
      ? exams.find((e) => e.id === selectedExamId)
      : null;

    return {
      id: existing?.id ?? createSafeId('exam'),
      title: title.trim(),
      subject: subject.trim() || 'Tổng hợp',
      grade: grade.trim() || 'Chung',
      driveUrl: driveUrl.trim(),
      embedUrl: parsedUrl.embedUrl,
      durationMinutes: Math.max(1, Math.min(300, Number(durationMinutes) || 15)),
      questions: questions.map((q, idx) => ({
        ...q,
        number: idx + 1,
        points: Math.max(0.1, Number(q.points) || 0.5),
      })),
      teacherId: activeTeacher?.id ?? existing?.teacherId ?? 'teacher_default',
      teacherName:
        activeTeacher?.displayName ?? existing?.teacherName ?? 'Giáo viên',
      ownerUid: existing?.ownerUid ?? 'pending',
      createdAtMs: existing?.createdAtMs ?? Date.now(),
    };
  };

  const handleSave = async (launchAfter = false) => {
    const built = buildValidatedExam();
    if (!built) return;
    setSaving(true);
    setSaveSuccess('');
    try {
      const isUpdate = !isCreatingNew && Boolean(selectedExamId);
      await onSaveExam(built, isUpdate);
      setIsCreatingNew(false);
      setSelectedExamId(built.id);
      setSaveSuccess('Đã lưu đề kiểm tra và bộ đáp án thành công.');
      window.setTimeout(() => setSaveSuccess(''), 3000);
      if (launchAfter) {
        onLaunchExamQuiz(built);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Không thể lưu đề thi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTeacherLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginUser.trim() || !loginCode.trim()) {
      setLoginError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu được Admin cấp.');
      return;
    }
    const res = onLoginTeacher(loginUser.trim(), loginCode.trim());
    if (!res.ok) {
      setLoginError(res.error ?? 'Thông tin đăng nhập chưa chính xác.');
      return;
    }
    setLoginUser('');
    setLoginCode('');
    setShowSwitchLogin(false);
  };

  // Show login gate if no teacher is logged in
  if (!activeTeacher || showSwitchLogin) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-blue-700">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
                <h1 className="text-xl font-bold text-slate-900">
                  Đăng nhập không gian Giáo viên
                </h1>
              </div>
              {activeTeacher && (
                <button
                  type="button"
                  onClick={() => setShowSwitchLogin(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Quay lại
                </button>
              )}
            </div>
            <p className="text-sm text-slate-600">
              Sử dụng tài khoản và mật khẩu do Admin cấp (hoặc mở trực tiếp liên kết đăng nhập).
            </p>
          </div>

          <form onSubmit={handleTeacherLoginSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="gv-login-user"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Tên đăng nhập
              </label>
              <input
                id="gv-login-user"
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="Ví dụ: gv.minhquan"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="gv-login-code"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Mật khẩu / Mã cấp
              </label>
              <input
                id="gv-login-code"
                type="password"
                value={loginCode}
                onChange={(e) => setLoginCode(e.target.value)}
                placeholder="Nhập mật khẩu được cấp"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {loginError && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Đăng nhập giáo viên
            </button>
          </form>

          {teachers.filter((t) => t.active).length > 0 && (
            <div className="pt-5 border-t border-slate-200 space-y-2.5">
              <p className="text-xs font-medium text-slate-500">
                Hoặc chọn nhanh tài khoản giáo viên đang hoạt động:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {teachers
                  .filter((t) => t.active)
                  .slice(0, 4)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectQuickTeacher(t);
                        setShowSwitchLogin(false);
                      }}
                      className="text-left px-3 py-2 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 rounded-lg transition-colors"
                    >
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {t.displayName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.subject} · <span className="font-mono">{t.username}</span>
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Kho đề PDF &amp; Nạp đáp án
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Giáo viên: <span className="font-medium text-slate-900">{activeTeacher.displayName}</span>
            <span aria-hidden="true"> · </span>
            <span>{activeTeacher.subject}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono text-xs text-slate-500">{activeTeacher.username}</span>
          </p>
        </div>

        {!isFirebaseConnected && onConnectFirebase && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onConnectFirebase()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              Đồng bộ Firebase
            </button>
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Exam Selector List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Danh sách đề ({exams.length})
            </h2>
            <button
              type="button"
              onClick={handleStartNewExam}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              Tạo đề mới
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {isCreatingNew && (
              <div className="p-3.5 bg-blue-50/70">
                <div className="text-sm font-semibold text-blue-900">
                  Đề kiểm tra mới (chưa lưu)
                </div>
                <div className="text-xs text-blue-700 mt-0.5">
                  {questions.length} câu hỏi · {totalPoints} điểm
                </div>
              </div>
            )}

            {exams.map((exam) => {
              const isSelected = !isCreatingNew && selectedExamId === exam.id;
              const maxPts =
                Math.round(
                  exam.questions.reduce((s, q) => s + q.points, 0) * 100
                ) / 100;
              return (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => handleSelectExistingExam(exam)}
                  className={`w-full text-left p-3.5 transition-colors block ${
                    isSelected
                      ? 'bg-blue-50/70 text-blue-950'
                      : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="text-sm font-medium leading-snug line-clamp-2">
                    {exam.title}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>{exam.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {exam.questions.length} câu
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{maxPts}đ</span>
                  </div>
                </button>
              );
            })}

            {exams.length === 0 && !isCreatingNew && (
              <div className="p-6 text-center text-xs text-slate-500">
                Chưa có đề nào. Bấm &ldquo;Tạo đề mới&rdquo; để bắt đầu.
              </div>
            )}
          </div>
        </aside>

        {/* Right: Exam Editor & Answer Key Studio */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          {/* Section 1: Metadata & Google Drive PDF Link */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  1. Thông tin đề &amp; Link tệp PDF trên Google Drive
                </h2>
              </div>
              {!isCreatingNew && selectedExamId && (
                <button
                  type="button"
                  onClick={() => {
                    const idToDel = selectedExamId;
                    onDeleteExam(idToDel);
                    const next = exams.find((e) => e.id !== idToDel);
                    setSelectedExamId(next?.id ?? null);
                  }}
                  aria-label="Xóa đề kiểm tra đang chọn"
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-800 px-2.5 py-1 rounded-md hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Xóa đề
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-6">
                <label
                  htmlFor="exam-title"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Tên đề kiểm tra <span className="text-rose-600">*</span>
                </label>
                <input
                  id="exam-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Đề ôn tập giữa kỳ I — Toán 12"
                  maxLength={180}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="exam-subject"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Môn học
                </label>
                <input
                  id="exam-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={80}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="exam-grade"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Khối / Lớp
                </label>
                <input
                  id="exam-grade"
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  maxLength={40}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="exam-duration"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Thời gian (phút)
                </label>
                <input
                  id="exam-duration"
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="exam-drive-url"
                  className="block text-sm font-medium text-slate-700"
                >
                  Link file PDF lưu trên Google Drive <span className="text-rose-600">*</span>
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setDriveUrl('sample://math12')}
                    className="text-blue-700 hover:underline"
                  >
                    Dùng PDF mẫu Toán 12
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriveUrl('sample://physics12')}
                    className="text-blue-700 hover:underline"
                  >
                    Dùng PDF mẫu Vật lí 12
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="exam-drive-url"
                  type="url"
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/1AbCdEf.../view?usp=sharing"
                  maxLength={1000}
                  className="flex-1 px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  disabled={!parsedUrl.valid}
                  onClick={() => setShowPdfPreview((v) => !v)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {showPdfPreview ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                  {showPdfPreview ? 'Ẩn xem trước' : 'Xem trước PDF'}
                </button>
              </div>

              {driveUrl.trim() && (
                <p
                  className={`text-xs ${
                    parsedUrl.valid ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {parsedUrl.valid
                    ? parsedUrl.sourceType === 'drive'
                      ? `Đã nhận dạng tệp PDF Google Drive (ID: ${parsedUrl.fileId}). Hãy đảm bảo quyền chia sẻ trên Drive là "Bất kỳ ai có đường liên kết".`
                      : parsedUrl.sourceType === 'sample'
                        ? 'Đang sử dụng đề PDF minh họa tích hợp sẵn.'
                        : 'Đã nhận dạng đường dẫn tệp PDF trực tiếp.'
                    : parsedUrl.error}
                </p>
              )}

              {showPdfPreview && parsedUrl.valid && (
                <div className="h-[460px] pt-2">
                  <PdfExamViewer
                    embedUrl={parsedUrl.embedUrl}
                    driveUrl={driveUrl}
                    examTitle={title || 'Xem trước đề thi'}
                  />
                </div>
              )}
            </div>
          </section>

          {/* Section 2: Answer Key Import from 3-Sheet Excel & Inline Review */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  2. Nạp đáp án từ tệp Excel (3 sheet theo 3 hình thức câu hỏi)
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>
                    Tổng:{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      {questions.length}
                    </strong>{' '}
                    câu
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Thang điểm:{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      {totalPoints}
                    </strong>{' '}
                    điểm
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Trắc nghiệm: {typeCounts.single_choice + typeCounts.multi_choice} / Đúng–Sai: {typeCounts.true_false} / Trả lời ngắn: {typeCounts.short_answer}
                  </span>
                </div>
              </div>
            </div>

            {/* 2-Step Excel Import Workflow */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-slate-200">
              {/* Step 1: Download 3-Sheet Excel Template */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <FileSpreadsheet
                      className="w-4 h-4 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Bước 1. Tải file mẫu Excel (3 sheet)</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    File mẫu gồm 3 sheet chuẩn:{' '}
                    <span className="font-mono text-slate-800">
                      {TEMPLATE_SHEET_NAMES.choice}
                    </span>{' '}
                    (chọn 1 hoặc nhiều đáp án A–D),{' '}
                    <span className="font-mono text-slate-800">
                      {TEMPLATE_SHEET_NAMES.trueFalse}
                    </span>{' '}
                    (4 ý a–d điền Đ/S) và{' '}
                    <span className="font-mono text-slate-800">
                      {TEMPLATE_SHEET_NAMES.shortAnswer}
                    </span>{' '}
                    (tối đa 4 ký tự).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadAnswerKeyTemplate()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Tải file mẫu Excel (3 sheet)
                  </button>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => downloadAnswerKeyTemplate(questions)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Xuất bộ đáp án hiện tại
                    </button>
                  )}
                </div>
              </div>

              {/* Step 2: Upload Filled Excel File */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingExcel(true);
                }}
                onDragLeave={() => setIsDraggingExcel(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingExcel(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleExcelFileSelected(dropped);
                }}
                className={`border border-dashed rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isDraggingExcel
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/70'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Upload
                      className="w-4 h-4 text-blue-700 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Bước 2. Tải lên file Excel đã điền đáp án</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Kéo thả tệp <span className="font-mono">.xlsx</span> vào đây hoặc chọn từ máy tính. Hệ thống tự đọc cả 3 sheet và nạp ngay vào danh sách câu hỏi.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      id="excel-answer-upload"
                      type="file"
                      accept=".xlsx,.xls"
                      aria-label="Tải lên tệp Excel đáp án"
                      onChange={(e) =>
                        void handleExcelFileSelected(e.target.files?.[0] ?? null)
                      }
                      className="sr-only"
                    />
                    <label
                      htmlFor="excel-answer-upload"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      {excelImporting ? 'Đang đọc file...' : 'Chọn file Excel (.xlsx)'}
                    </label>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={excelReplaceMode}
                      onChange={(e) => setExcelReplaceMode(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    Ghi đè đáp án cũ
                  </label>
                </div>
              </div>
            </div>

            {excelImportError && (
              <p
                role="alert"
                className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5"
              >
                {excelImportError}
              </p>
            )}

            {excelImportMessage && (
              <div
                role="status"
                className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5"
              >
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{excelImportMessage}</span>
              </div>
            )}

            {excelImportWarnings.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Lưu ý khi đọc file Excel ({excelImportWarnings.length}):</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                  {excelImportWarnings.slice(0, 6).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Optional Manual Fine-Tuning Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span className="text-xs font-medium text-slate-600">
                Danh sách câu hỏi đã nạp (có thể chỉnh sửa hoặc thêm nhanh thủ công):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAddQuestion('single_choice')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                >
                  <Plus className="w-3 h-3 text-blue-700" aria-hidden="true" />
                  Trắc nghiệm
                </button>
                <button
                  type="button"
                  onClick={() => handleAddQuestion('true_false')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                >
                  <Plus className="w-3 h-3 text-blue-700" aria-hidden="true" />
                  Đúng – Sai
                </button>
                <button
                  type="button"
                  onClick={() => handleAddQuestion('short_answer')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                >
                  <Plus className="w-3 h-3 text-blue-700" aria-hidden="true" />
                  Trả lời ngắn
                </button>
              </div>
            </div>

            {/* Question List */}
            <div className="divide-y divide-slate-200">
              {questions.map((q) => (
                <div
                  key={q.id}
                  className="py-4 first:pt-1 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900 min-w-[54px]">
                        Câu {q.number}
                      </span>

                      <select
                        aria-label={`Hình thức câu ${q.number}`}
                        value={q.type}
                        onChange={(e) =>
                          handleChangeQuestionType(
                            q.id,
                            e.target.value as QuestionType
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        {(
                          Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]
                        ).map((typeKey) => (
                          <option key={typeKey} value={typeKey}>
                            {QUESTION_TYPE_LABELS[typeKey]}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`pts-${q.id}`}
                          className="text-xs text-slate-500"
                        >
                          Điểm:
                        </label>
                        <input
                          id={`pts-${q.id}`}
                          type="number"
                          step="0.25"
                          min="0.1"
                          max="10"
                          value={q.points}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, (curr) => ({
                              ...curr,
                              points: Number(e.target.value),
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q.id)}
                      aria-label={`Xóa câu ${q.number}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Format-Specific Answer Key Selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pl-0 sm:pl-[66px]">
                    {q.type === 'single_choice' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 mr-1">Đáp án đúng:</span>
                        {CHOICE_OPTIONS.map((opt) => {
                          const active = q.correctSingle === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={active}
                              aria-label={`Câu ${q.number} chọn đáp án ${opt}`}
                              onClick={() =>
                                handleUpdateQuestion(q.id, (curr) => ({
                                  ...curr,
                                  correctSingle: opt,
                                }))
                              }
                              className={`w-9 h-9 text-sm font-mono font-semibold rounded-lg border transition-colors ${
                                active
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'multi_choice' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500 mr-1">
                          Chọn các đáp án đúng:
                        </span>
                        {CHOICE_OPTIONS.map((opt) => {
                          const current = q.correctMulti ?? [];
                          const active = current.includes(opt);
                          const toggle = () => {
                            const next: ChoiceOption[] = active
                              ? current.filter((c) => c !== opt)
                              : [...current, opt].sort();
                            handleUpdateQuestion(q.id, (curr) => ({
                              ...curr,
                              correctMulti: next,
                            }));
                          };
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={active}
                              aria-label={`Câu ${q.number} bật/tắt đáp án ${opt}`}
                              onClick={toggle}
                              className={`w-9 h-9 text-sm font-mono font-semibold rounded-lg border transition-colors ${
                                active
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'true_false' && (
                      <div className="flex flex-wrap items-center gap-3">
                        {TRUE_FALSE_KEYS.map((subKey: TrueFalseKey) => {
                          const val = q.correctTrueFalse?.[subKey] ?? false;
                          return (
                            <div
                              key={subKey}
                              className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                            >
                              <span className="text-xs font-semibold text-slate-700 w-4">
                                {subKey})
                              </span>
                              <button
                                type="button"
                                aria-pressed={val === true}
                                aria-label={`Câu ${q.number} ý ${subKey} Đúng`}
                                onClick={() =>
                                  handleUpdateQuestion(q.id, (curr) => ({
                                    ...curr,
                                    correctTrueFalse: {
                                      a: curr.correctTrueFalse?.a ?? false,
                                      b: curr.correctTrueFalse?.b ?? false,
                                      c: curr.correctTrueFalse?.c ?? false,
                                      d: curr.correctTrueFalse?.d ?? false,
                                      [subKey]: true,
                                    },
                                  }))
                                }
                                className={`px-2 py-0.5 text-xs font-semibold rounded transition-colors ${
                                  val === true
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                Đ
                              </button>
                              <button
                                type="button"
                                aria-pressed={val === false}
                                aria-label={`Câu ${q.number} ý ${subKey} Sai`}
                                onClick={() =>
                                  handleUpdateQuestion(q.id, (curr) => ({
                                    ...curr,
                                    correctTrueFalse: {
                                      a: curr.correctTrueFalse?.a ?? false,
                                      b: curr.correctTrueFalse?.b ?? false,
                                      c: curr.correctTrueFalse?.c ?? false,
                                      d: curr.correctTrueFalse?.d ?? false,
                                      [subKey]: false,
                                    },
                                  }))
                                }
                                className={`px-2 py-0.5 text-xs font-semibold rounded transition-colors ${
                                  val === false
                                    ? 'bg-rose-600 text-white'
                                    : 'text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                S
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'short_answer' && (
                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor={`short-${q.id}`}
                          className="text-xs text-slate-500 whitespace-nowrap"
                        >
                          Đáp án (tối đa 4 ký tự):
                        </label>
                        <input
                          id={`short-${q.id}`}
                          type="text"
                          maxLength={4}
                          value={q.correctShort ?? ''}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, (curr) => ({
                              ...curr,
                              correctShort: sanitizeShortAnswerInput(e.target.value),
                            }))
                          }
                          placeholder="12,5"
                          className="w-28 px-3 py-1.5 text-sm font-mono font-semibold tracking-widest text-center uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          {(q.correctShort ?? '').length}/4
                        </span>
                      </div>
                    )}

                    <input
                      type="text"
                      aria-label={`Ghi chú câu ${q.number}`}
                      value={q.note ?? ''}
                      onChange={(e) =>
                        handleUpdateQuestion(q.id, (curr) => ({
                          ...curr,
                          note: e.target.value.slice(0, 80),
                        }))
                      }
                      placeholder="Ghi chú ngắn (tùy chọn)..."
                      className="sm:w-52 px-2.5 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                    />
                  </div>
                </div>
              ))}

              {questions.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-500">
                  Chưa có câu hỏi nào. Chọn một trong 4 hình thức trắc nghiệm phía trên để thêm đáp án.
                </div>
              )}
            </div>

            {saveError && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5">
                {saveError}
              </p>
            )}

            {saveSuccess && (
              <p role="status" className="flex items-center gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                {saveSuccess}
              </p>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {saving ? 'Đang lưu...' : 'Lưu đề & đáp án'}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Play className="w-4 h-4 text-blue-700" aria-hidden="true" />
                Lưu &amp; mở phòng làm bài
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
