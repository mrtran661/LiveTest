import {
  Check,
  Cloud,
  Copy,
  Download,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Exam, QuizSession, StudentSubmission, TeacherAccount } from '../types';
import {
  createSafeId,
  generateAccessCode,
  slugifyVietnameseUsername,
} from '../utils/quizLogic';
import { downloadStandaloneHtmlFile } from '../utils/singleFileExport';

interface AdminTabProps {
  teachers: TeacherAccount[];
  exams: Exam[];
  sessions: QuizSession[];
  submissions: StudentSubmission[];
  isFirebaseConnected: boolean;
  authBusy?: boolean;
  onConnectFirebase?: () => Promise<void>;
  onCreateTeacher: (teacher: TeacherAccount) => Promise<void>;
  onToggleTeacherActive: (teacherId: string, active: boolean) => Promise<void>;
  onDeleteTeacher: (teacherId: string) => Promise<void>;
}

export function AdminTab({
  teachers,
  exams,
  sessions,
  submissions,
  isFirebaseConnected,
  authBusy,
  onConnectFirebase,
  onCreateTeacher,
  onToggleTeacherActive,
  onDeleteTeacher,
}: AdminTabProps) {
  const [displayName, setDisplayName] = useState('');
  const [subject, setSubject] = useState('Toán học');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [accessCode, setAccessCode] = useState(() => generateAccessCode(8));
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedCredentialTeacher, setSelectedCredentialTeacher] =
    useState<TeacherAccount | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);

  const handleNameChange = (value: string) => {
    setDisplayName(value);
    if (!usernameEdited) {
      setUsername(value.trim() ? `gv.${slugifyVietnameseUsername(value)}` : '');
    }
  };

  const buildTeacherLink = (teacher: TeacherAccount) => {
    const base =
      window.location.origin && window.location.origin !== 'null'
        ? `${window.location.origin}${window.location.pathname}`
        : window.location.href.split('?')[0];
    const params = new URLSearchParams({
      tab: 'teacher',
      user: teacher.username,
      code: teacher.accessCode,
    });
    return `${base}?${params.toString()}`;
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = displayName.trim();
    const trimmedSubject = subject.trim();
    const trimmedUser = username.trim().toLowerCase();
    const trimmedCode = accessCode.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setFormError('Vui lòng nhập họ và tên giáo viên.');
      return;
    }
    if (!trimmedSubject) {
      setFormError('Vui lòng nhập môn giảng dạy.');
      return;
    }
    if (trimmedUser.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(trimmedUser)) {
      setFormError(
        'Tên đăng nhập tối thiểu 3 ký tự, chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch dưới.'
      );
      return;
    }
    if (teachers.some((t) => t.username.toLowerCase() === trimmedUser)) {
      setFormError('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên khác.');
      return;
    }
    if (trimmedCode.length < 4) {
      setFormError('Mật khẩu / mã đăng nhập cần ít nhất 4 ký tự.');
      return;
    }

    const newTeacher: TeacherAccount = {
      id: createSafeId('teacher'),
      displayName: trimmedName,
      subject: trimmedSubject,
      username: trimmedUser,
      email: trimmedEmail,
      accessCode: trimmedCode,
      active: true,
      ownerUid: 'pending',
      createdBy: 'pending',
      createdAtMs: Date.now(),
    };

    setSubmitting(true);
    try {
      await onCreateTeacher(newTeacher);
      setSelectedCredentialTeacher(newTeacher);
      setDisplayName('');
      setUsername('');
      setUsernameEdited(false);
      setEmail('');
      setAccessCode(generateAccessCode(8));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo tài khoản giáo viên. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.displayName.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q)
    );
  }, [teachers, searchQuery]);

  const activeTeacherCount = teachers.filter((t) => t.active).length;

  return (
    <div className="space-y-8">
      {/* Page Title & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản trị tài khoản giáo viên
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Cấp tài khoản, tạo liên kết đăng nhập trực tiếp và quản lý quyền truy cập kho đề thi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <div className="whitespace-nowrap">
            <span className="text-slate-500">Giáo viên hoạt động: </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {activeTeacherCount}/{teachers.length}
            </span>
          </div>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <div className="whitespace-nowrap">
            <span className="text-slate-500">Tổng số đề: </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {exams.length}
            </span>
          </div>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={async () => {
              setExportError(null);
              const result = await downloadStandaloneHtmlFile({
                teachers,
                exams,
                sessions,
                submissions,
              });
              if (!result.ok && result.error) {
                setExportError(result.error);
              }
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Tải bản HTML (1 file duy nhất)
          </button>
          {!isFirebaseConnected && onConnectFirebase && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onConnectFirebase()}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Cloud className="w-4 h-4" aria-hidden="true" />
                Đồng bộ Firebase
              </button>
            </>
          )}
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm"
        >
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Ẩn
          </button>
        </div>
      )}

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Create Teacher Form */}
        <section
          aria-labelledby="create-teacher-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <h2
              id="create-teacher-heading"
              className="text-base font-semibold text-slate-900"
            >
              Cấp tài khoản giáo viên mới
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="teacher-fullname"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Họ và tên giáo viên <span className="text-rose-600">*</span>
              </label>
              <input
                id="teacher-fullname"
                type="text"
                value={displayName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ví dụ: Lê Minh Tuấn"
                maxLength={120}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="teacher-subject"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Môn giảng dạy <span className="text-rose-600">*</span>
                </label>
                <input
                  id="teacher-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Toán học, Vật lí..."
                  maxLength={80}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-username"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Tên đăng nhập <span className="text-rose-600">*</span>
                </label>
                <input
                  id="teacher-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsernameEdited(true);
                    setUsername(e.target.value);
                  }}
                  placeholder="gv.minhtuan"
                  maxLength={48}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="teacher-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Mật khẩu / Mã cấp <span className="text-rose-600">*</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="teacher-password"
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    maxLength={64}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setAccessCode(generateAccessCode(8))}
                    aria-label="Tạo mật khẩu ngẫu nhiên mới"
                    title="Tạo mã mới"
                    className="p-2.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="teacher-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email liên hệ (tùy chọn)
                </label>
                <input
                  id="teacher-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="giaovien@truong.edu.vn"
                  maxLength={160}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Đang khởi tạo...' : 'Tạo tài khoản & xuất link đăng nhập'}
            </button>

            {!isFirebaseConnected && (
              <p className="text-xs text-slate-500 leading-relaxed">
                Đang lưu cục bộ trong phiên làm việc. Đăng nhập Google ở góc trên để đồng bộ danh sách giáo viên lên Firebase Firestore.
              </p>
            )}
          </form>

          {/* Issued Credentials Handover Panel */}
          {selectedCredentialTeacher && (
            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-700">
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">
                    Thông tin bàn giao · {selectedCredentialTeacher.displayName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCredentialTeacher(null)}
                  className="text-xs text-slate-500 hover:text-slate-700"
                >
                  Đóng
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Tên đăng nhập</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedCredentialTeacher.username}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Mật khẩu cấp</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedCredentialTeacher.accessCode}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-slate-200">
                  <span className="text-slate-500 block mb-1">Link đăng nhập trực tiếp</span>
                  <p className="font-mono text-[11px] text-blue-800 break-all bg-white border border-slate-200 rounded px-2.5 py-1.5">
                    {buildTeacherLink(selectedCredentialTeacher)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'link',
                      buildTeacherLink(selectedCredentialTeacher)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  {copiedKey === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedKey === 'link' ? 'Đã chép link' : 'Sao chép link'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'full',
                      `Thông tin đăng nhập Giáo viên — ClassExam\nGiáo viên: ${selectedCredentialTeacher.displayName} (${selectedCredentialTeacher.subject})\nTên đăng nhập: ${selectedCredentialTeacher.username}\nMật khẩu: ${selectedCredentialTeacher.accessCode}\nLink truy cập nhanh: ${buildTeacherLink(selectedCredentialTeacher)}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  {copiedKey === 'full' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedKey === 'full' ? 'Đã chép trọn bộ' : 'Chép trọn bộ thông tin'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Teacher Directory Table */}
        <section
          aria-labelledby="teacher-list-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2
              id="teacher-list-heading"
              className="text-base font-semibold text-slate-900"
            >
              Danh sách tài khoản đã cấp ({filteredTeachers.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm kiếm giáo viên"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên, môn hoặc tài khoản..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>
          </div>

          {filteredTeachers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Không tìm thấy tài khoản giáo viên phù hợp.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Giáo viên</th>
                    <th className="py-3 px-3">Đăng nhập</th>
                    <th className="py-3 px-3 text-right">Đề đã tạo</th>
                    <th className="py-3 px-3">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeachers.map((teacher) => {
                    const examCount = exams.filter(
                      (ex) => ex.teacherId === teacher.id
                    ).length;
                    return (
                      <tr
                        key={teacher.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900">
                            {teacher.displayName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {teacher.subject}
                            {teacher.email ? ` · ${teacher.email}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-mono text-xs text-slate-800">
                            {teacher.username}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            Mã: {teacher.accessCode}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {examCount}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              teacher.active ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {teacher.active ? 'Hoạt động' : 'Tạm khóa'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedCredentialTeacher(teacher)}
                              aria-label={`Xem link và thông tin đăng nhập của ${teacher.displayName}`}
                              title="Xem link & thông tin đăng nhập"
                              className="px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap"
                            >
                              Lấy link
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleTeacherActive(teacher.id, !teacher.active)
                              }
                              aria-label={`${teacher.active ? 'Khóa' : 'Mở khóa'} tài khoản ${teacher.displayName}`}
                              title={teacher.active ? 'Tạm khóa' : 'Mở khóa'}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              {teacher.active ? (
                                <Lock className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTeacher(teacher.id)}
                              aria-label={`Xóa tài khoản ${teacher.displayName}`}
                              title="Xóa tài khoản"
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
