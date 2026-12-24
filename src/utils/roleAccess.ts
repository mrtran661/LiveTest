import type { AppTab, QuizSession, TeacherAccount } from '../types';

export type UserRole = 'admin' | 'teacher' | 'student';

export interface StudentLoginProfile {
  submissionId: string;
  sessionId: string;
  studentName: string;
  studentClass: string;
  avatarId: string;
  startedAtMs: number;
}

export type AuthSession =
  | {
      role: 'admin';
      displayName: string;
      email?: string;
      viaGoogle: boolean;
    }
  | {
      role: 'teacher';
      teacher: TeacherAccount;
      viaGoogle: boolean;
    }
  | {
      role: 'student';
      student: StudentLoginProfile;
    };

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  teacher: 'Giáo viên',
  student: 'Học sinh',
};

export const TAB_LABELS: Record<AppTab, string> = {
  admin: 'Admin',
  teacher: 'Giáo viên',
  quiz: 'Làm bài',
  results: 'Kết quả',
};

export const LOCAL_ADMIN_USERNAME = 'admin';
export const LOCAL_ADMIN_PASSWORD = 'ADMIN2026';

export function getAllowedTabsForRole(role: UserRole): AppTab[] {
  if (role === 'admin') {
    return ['admin'];
  }
  if (role === 'teacher') {
    return ['teacher', 'quiz', 'results'];
  }
  return ['quiz'];
}

export function getDefaultTabForRole(role: UserRole): AppTab {
  return getAllowedTabsForRole(role)[0];
}

export function canAccessTab(role: UserRole, tab: AppTab): boolean {
  return getAllowedTabsForRole(role).includes(tab);
}

export function resolveSafeTabForRole(
  role: UserRole,
  requestedTab: AppTab | null | undefined
): AppTab {
  if (requestedTab && canAccessTab(role, requestedTab)) {
    return requestedTab;
  }
  return getDefaultTabForRole(role);
}

export function authenticateAdminCredentials(
  username: string,
  password: string
): { ok: boolean; error?: string } {
  const user = username.trim().toLowerCase();
  const pass = password.trim();

  if (!user || !pass) {
    return {
      ok: false,
      error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu quản trị viên.',
    };
  }
  if (user !== LOCAL_ADMIN_USERNAME || pass !== LOCAL_ADMIN_PASSWORD) {
    return {
      ok: false,
      error: 'Sai tài khoản hoặc mật khẩu Admin. Vui lòng kiểm tra lại.',
    };
  }
  return { ok: true };
}

export function authenticateTeacherCredentials(
  teachers: TeacherAccount[],
  username: string,
  accessCode: string
): { ok: boolean; teacher?: TeacherAccount; error?: string } {
  const user = username.trim().toLowerCase();
  const code = accessCode.trim();

  if (!user || !code) {
    return {
      ok: false,
      error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu được Admin cấp.',
    };
  }

  const found = teachers.find(
    (t) =>
      t.username.trim().toLowerCase() === user &&
      t.accessCode.trim() === code
  );
  if (!found) {
    return {
      ok: false,
      error:
        'Sai tên đăng nhập hoặc mật khẩu. Kiểm tra lại thông tin do Admin cấp.',
    };
  }
  if (!found.active) {
    return {
      ok: false,
      error: 'Tài khoản giáo viên này hiện đang bị tạm khóa.',
    };
  }
  return { ok: true, teacher: found };
}

export function findSessionByRoomCodeOrId(
  sessions: QuizSession[],
  roomInput: string
): QuizSession | null {
  const clean = roomInput.trim().toUpperCase();
  if (!clean) {
    return sessions.find((s) => s.status === 'active') ?? sessions[0] ?? null;
  }
  return (
    sessions.find(
      (s) =>
        s.roomCode.trim().toUpperCase() === clean ||
        s.id.trim().toUpperCase() === clean
    ) ?? null
  );
}
