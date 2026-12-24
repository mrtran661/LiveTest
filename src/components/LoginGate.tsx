import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { STUDENT_AVATARS } from '../data/seedData';
import type { QuizSession, TeacherAccount } from '../types';
import {
  findSessionByRoomCodeOrId,
  LOCAL_ADMIN_PASSWORD,
  LOCAL_ADMIN_USERNAME,
  type UserRole,
} from '../utils/roleAccess';

interface LoginGateProps {
  initialRole: UserRole;
  lockedStudentSession: QuizSession | null;
  sessions: QuizSession[];
  teachers: TeacherAccount[];
  authBusy: boolean;
  syncNotice: string | null;
  onDismissNotice: () => void;
  onAdminLocalLogin: (username: string, password: string) => { ok: boolean; error?: string };
  onGoogleSignIn: () => Promise<void>;
  onTeacherLogin: (username: string, accessCode: string) => { ok: boolean; error?: string };
  onStudentJoin: (payload: {
    session: QuizSession;
    studentName: string;
    studentClass: string;
    avatarId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  tabSummary: string;
  icon: typeof ShieldCheck;
}> = [
  {
    id: 'admin',
    label: 'Admin',
    tabSummary: 'Tab Admin',
    icon: ShieldCheck,
  },
  {
    id: 'teacher',
    label: 'Giáo viên',
    tabSummary: 'Giáo viên · Làm bài · Kết quả',
    icon: BookOpen,
  },
  {
    id: 'student',
    label: 'Học sinh',
    tabSummary: 'Tab Làm bài',
    icon: UserRound,
  },
];

export function LoginGate({
  initialRole,
  lockedStudentSession,
  sessions,
  teachers,
  authBusy,
  syncNotice,
  onDismissNotice,
  onAdminLocalLogin,
  onGoogleSignIn,
  onTeacherLogin,
  onStudentJoin,
}: LoginGateProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    lockedStudentSession ? 'student' : initialRole
  );

  // Admin form
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [adminError, setAdminError] = useState('');

  // Teacher form
  const [teacherUser, setTeacherUser] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [teacherError, setTeacherError] = useState('');

  // Student form
  const defaultSession =
    lockedStudentSession ??
    sessions.find((s) => s.status === 'active') ??
    sessions[0] ??
    null;
  const [roomCode, setRoomCode] = useState(defaultSession?.roomCode ?? '');
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [avatarId, setAvatarId] = useState('owl');
  const [studentError, setStudentError] = useState('');
  const [studentSubmitting, setStudentSubmitting] = useState(false);

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setAdminError('');
    setTeacherError('');
    setStudentError('');
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    const res = onAdminLocalLogin(adminUser, adminPass);
    if (!res.ok) {
      setAdminError(res.error ?? 'Không thể đăng nhập quản trị viên.');
    }
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherError('');
    const res = onTeacherLogin(teacherUser, teacherCode);
    if (!res.ok) {
      setTeacherError(res.error ?? 'Thông tin giáo viên chưa chính xác.');
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentError('');

    const trimmedName = studentName.trim();
    const trimmedClass = studentClass.trim();
    if (!trimmedName) {
      setStudentError('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    if (!trimmedClass) {
      setStudentError('Vui lòng nhập lớp của bạn (ví dụ: 12A1).');
      return;
    }

    const targetSession =
      lockedStudentSession ?? findSessionByRoomCodeOrId(sessions, roomCode);
    if (!targetSession) {
      setStudentError(
        'Không tìm thấy phòng kiểm tra theo mã vừa nhập. Hãy kiểm tra lại mã phòng từ giáo viên.'
      );
      return;
    }

    setStudentSubmitting(true);
    try {
      const res = await onStudentJoin({
        session: targetSession,
        studentName: trimmedName,
        studentClass: trimmedClass,
        avatarId,
      });
      if (!res.ok) {
        setStudentError(res.error ?? 'Không thể vào phòng làm bài lúc này.');
      }
    } finally {
      setStudentSubmitting(false);
    }
  };

  const activeTeachers = teachers.filter((t) => t.active);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Minimal Single-Row Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            <GraduationCap className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <span>ClassExam</span>
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Hệ thống ôn tập &amp; kiểm tra trên lớp phân quyền theo tài khoản
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Clear Role Permissions Overview */}
          <section className="lg:col-span-5 space-y-6 lg:pt-4">
            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Đăng nhập đúng vai trò để vào không gian làm việc
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Giao diện chỉ hiển thị đúng các tab thuộc quyền hạn của tài khoản đang đăng nhập.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {ROLE_OPTIONS.map((item) => {
                const Icon = item.icon;
                const isSelected = selectedRole === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRoleSwitch(item.id)}
                    className={`w-full py-3.5 px-2 flex items-center justify-between gap-4 text-left transition-colors ${
                      isSelected
                        ? 'text-blue-700'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-blue-700' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          {item.label}
                        </div>
                        <div className="text-xs text-slate-500">
                          Hiển thị: {item.tabSummary}
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-opacity ${
                        isSelected ? 'opacity-100 text-blue-700' : 'opacity-30'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Column: Interactive Role Login Form */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            {syncNotice && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-3 text-sm"
              >
                <span>{syncNotice}</span>
                <button
                  type="button"
                  onClick={onDismissNotice}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Ẩn
                </button>
              </div>
            )}

            {/* Role Selector Segmented Control */}
            <div
              role="tablist"
              aria-label="Chọn loại tài khoản đăng nhập"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {ROLE_OPTIONS.map((item) => {
                const isSelected = selectedRole === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleRoleSwitch(item.id)}
                    className={`py-2.5 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* ADMIN LOGIN PANEL */}
            {selectedRole === 'admin' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Đăng nhập Quản trị viên (Admin)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quyền xem sau khi đăng nhập: Tab Admin (cấp tài khoản giáo viên &amp; tải bản HTML).
                  </p>
                </div>

                <form onSubmit={handleAdminSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="login-admin-user"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Tên đăng nhập Admin
                    </label>
                    <input
                      id="login-admin-user"
                      type="text"
                      value={adminUser}
                      onChange={(e) => setAdminUser(e.target.value)}
                      placeholder={LOCAL_ADMIN_USERNAME}
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-admin-pass"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Mật khẩu Admin
                    </label>
                    <input
                      id="login-admin-pass"
                      type="password"
                      value={adminPass}
                      onChange={(e) => setAdminPass(e.target.value)}
                      placeholder="Nhập mật khẩu quản trị"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  {adminError && (
                    <p
                      role="alert"
                      className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5"
                    >
                      {adminError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Đăng nhập Admin
                  </button>
                </form>

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onGoogleSignIn()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <LogIn className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    Đăng nhập Google (Admin Firebase)
                  </button>
                  <p className="text-xs text-slate-500">
                    Tài khoản mặc định cục bộ:{' '}
                    <span className="font-mono text-slate-700">{LOCAL_ADMIN_USERNAME}</span>
                    {' / '}
                    <span className="font-mono text-slate-700">{LOCAL_ADMIN_PASSWORD}</span>
                  </p>
                </div>
              </div>
            )}

            {/* TEACHER LOGIN PANEL */}
            {selectedRole === 'teacher' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Đăng nhập tài khoản Giáo viên
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quyền xem sau khi đăng nhập: Tab Giáo viên · Tab Làm bài · Tab Kết quả.
                  </p>
                </div>

                <form onSubmit={handleTeacherSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="login-teacher-user"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Tên đăng nhập giáo viên
                    </label>
                    <input
                      id="login-teacher-user"
                      type="text"
                      value={teacherUser}
                      onChange={(e) => setTeacherUser(e.target.value)}
                      placeholder="Ví dụ: gv.minhquan"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-teacher-code"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Mật khẩu / Mã cấp từ Admin
                    </label>
                    <input
                      id="login-teacher-code"
                      type="password"
                      value={teacherCode}
                      onChange={(e) => setTeacherCode(e.target.value)}
                      placeholder="Nhập mật khẩu được Admin cấp"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  {teacherError && (
                    <p
                      role="alert"
                      className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5"
                    >
                      {teacherError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    Đăng nhập Giáo viên
                  </button>
                </form>

                {activeTeachers.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <p className="text-xs text-slate-500">
                      Tài khoản giáo viên mẫu hiện có (nhập để đăng nhập):
                    </p>
                    <div className="space-y-1 text-xs text-slate-600">
                      {activeTeachers.slice(0, 3).map((t) => (
                        <div key={t.id} className="flex flex-wrap items-center gap-x-2">
                          <span className="font-medium text-slate-800">
                            {t.displayName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{t.username}</span>
                          <span aria-hidden="true">/</span>
                          <span className="font-mono">{t.accessCode}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STUDENT LOGIN PANEL */}
            {selectedRole === 'student' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Vào phòng làm bài (Học sinh)
                  </h2>
                  <p className="text-xs text-slate-500">
                    {lockedStudentSession
                      ? `Phòng thi: ${lockedStudentSession.examTitle} · Mã phòng ${lockedStudentSession.roomCode}`
                      : 'Quyền xem sau khi vào phòng: chỉ hiển thị giao diện Làm bài.'}
                  </p>
                </div>

                <form onSubmit={handleStudentSubmit} className="space-y-4" noValidate>
                  {!lockedStudentSession && (
                    <div>
                      <label
                        htmlFor="login-student-room"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Mã phòng thi
                      </label>
                      <input
                        id="login-student-room"
                        type="text"
                        value={roomCode}
                        onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                        placeholder="Ví dụ: TOAN12"
                        className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="login-student-name"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Họ và tên học sinh <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="login-student-name"
                        type="text"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Gia Bảo"
                        maxLength={100}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-student-class"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Lớp <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="login-student-class"
                        type="text"
                        value={studentClass}
                        onChange={(e) => setStudentClass(e.target.value)}
                        placeholder="12A1"
                        maxLength={32}
                        className="w-full px-3.5 py-2.5 text-sm uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-medium text-slate-700 mb-2">
                      Biểu tượng cá nhân
                    </span>
                    <div className="grid grid-cols-6 gap-2">
                      {STUDENT_AVATARS.map((av) => {
                        const selected = avatarId === av.id;
                        return (
                          <button
                            key={av.id}
                            type="button"
                            onClick={() => setAvatarId(av.id)}
                            aria-label={av.label}
                            aria-pressed={selected}
                            className={`h-11 rounded-lg border text-lg flex items-center justify-center transition-colors ${
                              selected
                                ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <span aria-hidden="true">{av.symbol}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {studentError && (
                    <p
                      role="alert"
                      className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5"
                    >
                      {studentError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={studentSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <UserRound className="w-4 h-4" aria-hidden="true" />
                    {studentSubmitting ? 'Đang vào phòng...' : 'Vào làm bài ngay'}
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
