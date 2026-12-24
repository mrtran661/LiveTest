import type { User } from 'firebase/auth';
import { Cloud, GraduationCap, LogOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminTab } from './components/AdminTab';
import { LoginGate } from './components/LoginGate';
import { QuizTab } from './components/QuizTab';
import { ResultsTab } from './components/ResultsTab';
import { TeacherTab } from './components/TeacherTab';
import {
  SEED_EXAMS,
  SEED_SESSION,
  SEED_SUBMISSIONS,
  SEED_TEACHERS,
} from './data/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  createSessionInFirestore,
  createSubmissionInFirestore,
  createTeacherInFirestore,
  deleteExamInFirestore,
  deleteTeacherInFirestore,
  getSessionByIdFromFirestore,
  listExamsFromFirestore,
  listSessionsFromFirestore,
  listTeachersFromFirestore,
  saveExamInFirestore,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  subscribeSessionById,
  subscribeSubmissions,
  testConnection,
  toggleTeacherActiveInFirestore,
  updateSessionStateInFirestore,
  updateSubmissionInFirestore,
} from './firebase/client';
import type {
  AppTab,
  Exam,
  QuizSession,
  StudentSubmission,
  TeacherAccount,
} from './types';
import { createSafeId, generateRoomCode } from './utils/quizLogic';
import {
  authenticateAdminCredentials,
  authenticateTeacherCredentials,
  getAllowedTabsForRole,
  getDefaultTabForRole,
  resolveSafeTabForRole,
  ROLE_LABELS,
  TAB_LABELS,
  type AuthSession,
  type StudentLoginProfile,
  type UserRole,
} from './utils/roleAccess';
import { readEmbeddedWorkspaceSnapshot } from './utils/singleFileExport';

const STORAGE_KEY = 'classexam_local_workspace_v1';
const AUTH_SESSION_STORAGE_KEY = 'classexam_auth_session_v1';

interface LocalWorkspaceState {
  teachers: TeacherAccount[];
  exams: Exam[];
  sessions: QuizSession[];
  submissions: StudentSubmission[];
}

function loadLocalWorkspace(): LocalWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
      if (
        Array.isArray(parsed.teachers) &&
        Array.isArray(parsed.exams) &&
        Array.isArray(parsed.sessions) &&
        Array.isArray(parsed.submissions)
      ) {
        return {
          teachers: parsed.teachers,
          exams: parsed.exams,
          sessions: parsed.sessions,
          submissions: parsed.submissions,
        };
      }
    }
  } catch {
    // Fall back to embedded or deterministic seed state
  }
  const embedded = readEmbeddedWorkspaceSnapshot();
  if (embedded) {
    return embedded;
  }
  return {
    teachers: SEED_TEACHERS,
    exams: SEED_EXAMS,
    sessions: [SEED_SESSION],
    submissions: SEED_SUBMISSIONS,
  };
}

function saveLocalWorkspace(state: LocalWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedAuthSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (
      parsed &&
      (parsed.role === 'admin' ||
        parsed.role === 'teacher' ||
        parsed.role === 'student')
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage errors on restricted origins
  }
  return null;
}

function saveAuthSession(session: AuthSession | null): void {
  try {
    if (session) {
      window.sessionStorage.setItem(
        AUTH_SESSION_STORAGE_KEY,
        JSON.stringify(session)
      );
    } else {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const initialParams = useMemo(
    () => new URLSearchParams(window.location.search),
    []
  );
  const joinSessionParam = initialParams.get('join');
  const tabParam = initialParams.get('tab') as AppTab | null;
  const userParam = initialParams.get('user');
  const codeParam = initialParams.get('code');

  // Core Domain State (initialized from local workspace / embedded HTML / deterministic seed)
  const initialLocal = useMemo(() => loadLocalWorkspace(), []);
  const [teachers, setTeachers] = useState<TeacherAccount[]>(initialLocal.teachers);
  const [exams, setExams] = useState<Exam[]>(initialLocal.exams);
  const [sessions, setSessions] = useState<QuizSession[]>(initialLocal.sessions);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(
    initialLocal.submissions
  );

  // Role-based authenticated session (null => show LoginGate)
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => {
    if (joinSessionParam) {
      return null;
    }
    if (userParam && codeParam) {
      const authRes = authenticateTeacherCredentials(
        initialLocal.teachers,
        userParam,
        codeParam
      );
      if (authRes.ok && authRes.teacher) {
        return {
          role: 'teacher',
          teacher: authRes.teacher,
          viaGoogle: false,
        };
      }
    }
    return loadSavedAuthSession();
  });

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (authSession) {
      return resolveSafeTabForRole(authSession.role, tabParam);
    }
    return 'quiz';
  });

  // Firebase Auth State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [seedingCloud, setSeedingCloud] = useState(false);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    if (joinSessionParam) return joinSessionParam;
    if (authSession?.role === 'student') return authSession.student.sessionId;
    return initialLocal.sessions[0]?.id ?? null;
  });
  const [qrRemoteSession, setQrRemoteSession] = useState<QuizSession | null>(null);
  const [isRemoteSessionMode, setIsRemoteSessionMode] = useState(false);

  const isFirebaseSignedIn = Boolean(firebaseUser && firebaseUser.emailVerified);
  const isAdminGoogleUser =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL;

  // Persist role auth session in sessionStorage
  useEffect(() => {
    saveAuthSession(authSession);
  }, [authSession]);

  // Always enforce safe tab for current role whenever authSession changes
  useEffect(() => {
    if (!authSession) return;
    setActiveTab((prev) => resolveSafeTabForRole(authSession.role, prev));
  }, [authSession]);

  // Persist local workspace whenever not in Firebase-authenticated mode
  useEffect(() => {
    if (!isFirebaseSignedIn && !isRemoteSessionMode) {
      saveLocalWorkspace({ teachers, exams, sessions, submissions });
    }
  }, [teachers, exams, sessions, submissions, isFirebaseSignedIn, isRemoteSessionMode]);

  // Startup Firestore connection validation & Firebase Auth subscription
  useEffect(() => {
    void testConnection();
    const unsub = subscribeAuthState((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load Firestore data when authenticated with Google and set appropriate role session
  const loadCloudData = useCallback(
    async (user: User) => {
      const admin =
        user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL;
      try {
        const [cloudTeachers, cloudExams, cloudSessions] = await Promise.all([
          listTeachersFromFirestore(user.uid, admin),
          listExamsFromFirestore(user.uid, admin),
          listSessionsFromFirestore(user.uid, admin),
        ]);
        setTeachers(cloudTeachers);
        setExams(cloudExams);
        setSessions(cloudSessions);
        setSubmissions([]);
        if (cloudSessions.length > 0) {
          setActiveSessionId(cloudSessions[0].id);
        } else {
          setActiveSessionId(null);
        }

        // If user is not already signed into a specific local role, derive role from Google account
        setAuthSession((prev) => {
          if (prev?.role === 'student') return prev;
          if (admin) {
            return {
              role: 'admin',
              displayName: user.displayName || user.email || 'Admin',
              email: user.email || undefined,
              viaGoogle: true,
            };
          }
          const matchedTeacher =
            cloudTeachers.find(
              (t) =>
                t.active &&
                t.email &&
                user.email &&
                t.email.toLowerCase() === user.email.toLowerCase()
            ) ??
            cloudTeachers[0] ?? {
              id: `teacher_${user.uid.slice(0, 12)}`,
              displayName: user.displayName || user.email || 'Giáo viên',
              subject: 'Tổng hợp',
              username: (user.email?.split('@')[0] || 'giaovien').replace(
                /[^a-zA-Z0-9._-]/g,
                ''
              ),
              email: user.email || '',
              accessCode: 'GOOGLE',
              active: true,
              ownerUid: user.uid,
              createdBy: user.uid,
              createdAtMs: Date.now(),
            };
          return {
            role: 'teacher',
            teacher: matchedTeacher,
            viaGoogle: true,
          };
        });
      } catch (err) {
        setSyncNotice(
          err instanceof Error
            ? 'Không thể tải dữ liệu từ Firebase. Kiểm tra kết nối hoặc quyền tài khoản.'
            : 'Lỗi đồng bộ Firebase.'
        );
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady) return;
    if (firebaseUser && firebaseUser.emailVerified) {
      void loadCloudData(firebaseUser);
    }
  }, [authReady, firebaseUser, loadCloudData]);

  // Subscribe to live student submissions on Firestore when signed in & session selected
  useEffect(() => {
    if (!authReady || !isFirebaseSignedIn || !activeSessionId) return;
    const unsub = subscribeSubmissions(
      activeSessionId,
      (liveSubs) => {
        setSubmissions(liveSubs);
      },
      () => {
        // Handled cleanly via console log
      }
    );
    return unsub;
  }, [authReady, isFirebaseSignedIn, activeSessionId]);

  // QR Student Direct Join: load target session from Firestore if ?join={sessionId} is present
  useEffect(() => {
    if (!joinSessionParam) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;

    const initJoin = async () => {
      try {
        const remote = await getSessionByIdFromFirestore(joinSessionParam);
        if (!cancelled && remote) {
          setQrRemoteSession(remote);
          setIsRemoteSessionMode(true);
          setActiveSessionId(remote.id);
          unsub = subscribeSessionById(joinSessionParam, (updated) => {
            if (updated) setQrRemoteSession(updated);
          });
        }
      } catch {
        // Fallback to local session if this is a local preview session ID
      }
    };

    void initJoin();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [joinSessionParam]);

  const activeSession = useMemo(() => {
    if (isRemoteSessionMode && qrRemoteSession) return qrRemoteSession;
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;
  }, [isRemoteSessionMode, qrRemoteSession, sessions, activeSessionId]);

  const activeSessionSubmissions = useMemo(() => {
    if (!activeSession) return [];
    return submissions.filter((s) => s.sessionId === activeSession.id);
  }, [submissions, activeSession]);

  const lockedStudentSession = useMemo(() => {
    if (!joinSessionParam) return null;
    if (qrRemoteSession) return qrRemoteSession;
    return sessions.find((s) => s.id === joinSessionParam) ?? null;
  }, [joinSessionParam, qrRemoteSession, sessions]);

  // Role Login & Logout Handlers
  const handleAdminLocalLogin = (username: string, password: string) => {
    const res = authenticateAdminCredentials(username, password);
    if (!res.ok) return res;
    setSyncNotice(null);
    setAuthSession({
      role: 'admin',
      displayName: 'Quản trị viên',
      viaGoogle: false,
    });
    setActiveTab('admin');
    return { ok: true };
  };

  const handleTeacherCredentialLogin = (username: string, accessCode: string) => {
    const res = authenticateTeacherCredentials(teachers, username, accessCode);
    if (!res.ok || !res.teacher) return res;
    setSyncNotice(null);
    setAuthSession({
      role: 'teacher',
      teacher: res.teacher,
      viaGoogle: false,
    });
    setActiveTab('teacher');
    return { ok: true };
  };

  const handleStudentRoleJoin = async (payload: {
    session: QuizSession;
    studentName: string;
    studentClass: string;
    avatarId: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const now = Date.now();
    const newSubId = createSafeId('sub');
    const maxScore =
      Math.round(
        payload.session.questions.reduce((s, q) => s + q.points, 0) * 100
      ) / 100;

    const initialSub: StudentSubmission = {
      id: newSubId,
      sessionId: payload.session.id,
      studentName: payload.studentName.trim(),
      studentClass: payload.studentClass.trim().toUpperCase(),
      avatarId: payload.avatarId,
      status: 'in_progress',
      answers: {},
      score: 0,
      maxScore: Math.max(0.1, maxScore),
      correctCount: 0,
      totalQuestions: payload.session.questions.length,
      answeredCount: 0,
      elapsedSeconds: 0,
      startedAtMs: now,
      submittedAtMs: 0,
    };

    try {
      await handleCreateStudentSubmission(initialSub);
      const profile: StudentLoginProfile = {
        submissionId: newSubId,
        sessionId: payload.session.id,
        studentName: initialSub.studentName,
        studentClass: initialSub.studentClass,
        avatarId: initialSub.avatarId,
        startedAtMs: now,
      };
      setActiveSessionId(payload.session.id);
      setAuthSession({ role: 'student', student: profile });
      setActiveTab('quiz');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Không thể tham gia phòng kiểm tra lúc này.',
      };
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setSyncNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('file://')
          ? err.message
          : 'Đăng nhập Google chưa hoàn tất hoặc bị đóng cửa sổ.';
      setSyncNotice(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutAll = async () => {
    setAuthBusy(true);
    setSyncNotice(null);
    try {
      if (isFirebaseSignedIn) {
        await signOutUser();
        const local = loadLocalWorkspace();
        setTeachers(local.teachers);
        setExams(local.exams);
        setSessions(local.sessions);
        setSubmissions(local.submissions);
        setActiveSessionId(local.sessions[0]?.id ?? null);
      }
      setAuthSession(null);
    } finally {
      setAuthBusy(false);
    }
  };

  // Optional one-click Cloud Demo Seeder when signed in to an empty Firestore DB
  const handleSeedCloudDemo = async () => {
    if (!firebaseUser) return;
    setSeedingCloud(true);
    setSyncNotice(null);
    try {
      const uid = firebaseUser.uid;
      for (const t of SEED_TEACHERS) {
        const teacherCopy: TeacherAccount = {
          ...t,
          id: createSafeId('teacher'),
          ownerUid: uid,
          createdBy: uid,
        };
        await createTeacherInFirestore(teacherCopy, uid);
      }
      const createdExams: Exam[] = [];
      for (const ex of SEED_EXAMS) {
        const examCopy: Exam = {
          ...ex,
          id: createSafeId('exam'),
          ownerUid: uid,
        };
        await saveExamInFirestore(examCopy, uid, false);
        createdExams.push(examCopy);
      }
      if (createdExams[0]) {
        const firstSession: QuizSession = {
          id: createSafeId('session'),
          examId: createdExams[0].id,
          examTitle: createdExams[0].title,
          examSubject: createdExams[0].subject,
          examEmbedUrl: createdExams[0].embedUrl,
          questions: createdExams[0].questions,
          roomCode: generateRoomCode(),
          status: 'active',
          durationSeconds: createdExams[0].durationMinutes * 60,
          startedAtMs: Date.now(),
          endedAtMs: 0,
          ownerUid: uid,
          teacherName: createdExams[0].teacherName,
          createdAtMs: Date.now(),
        };
        await createSessionInFirestore(firstSession, uid);
      }
      await loadCloudData(firebaseUser);
    } catch {
      setSyncNotice('Không thể nạp dữ liệu mẫu lên Firebase. Vui lòng thử lại.');
    } finally {
      setSeedingCloud(false);
    }
  };

  // Admin Handlers
  const handleCreateTeacher = async (teacher: TeacherAccount) => {
    if (isFirebaseSignedIn && firebaseUser) {
      const synced: TeacherAccount = {
        ...teacher,
        ownerUid: firebaseUser.uid,
        createdBy: firebaseUser.uid,
      };
      await createTeacherInFirestore(synced, firebaseUser.uid);
      setTeachers((prev) => [synced, ...prev]);
    } else {
      setTeachers((prev) => [teacher, ...prev]);
    }
  };

  const handleToggleTeacherActive = async (teacherId: string, active: boolean) => {
    if (isFirebaseSignedIn) {
      await toggleTeacherActiveInFirestore(teacherId, active);
    }
    setTeachers((prev) =>
      prev.map((t) => (t.id === teacherId ? { ...t, active } : t))
    );
  };

  const handleDeleteTeacher = async (teacherId: string) => {
    if (isFirebaseSignedIn) {
      await deleteTeacherInFirestore(teacherId);
    }
    setTeachers((prev) => prev.filter((t) => t.id !== teacherId));
  };

  // Exam Handlers
  const handleSaveExam = async (exam: Exam, isUpdate: boolean) => {
    if (isFirebaseSignedIn && firebaseUser) {
      const synced: Exam = { ...exam, ownerUid: firebaseUser.uid };
      await saveExamInFirestore(synced, firebaseUser.uid, isUpdate);
      setExams((prev) =>
        isUpdate
          ? prev.map((e) => (e.id === synced.id ? synced : e))
          : [synced, ...prev]
      );
    } else {
      setExams((prev) =>
        isUpdate
          ? prev.map((e) => (e.id === exam.id ? exam : e))
          : [exam, ...prev]
      );
    }
  };

  const handleDeleteExam = async (examId: string) => {
    if (isFirebaseSignedIn) {
      await deleteExamInFirestore(examId);
    }
    setExams((prev) => prev.filter((e) => e.id !== examId));
  };

  // Quiz Session Handlers
  const handleSelectExamForSession = async (
    exam: Exam,
    durationMinutes: number
  ) => {
    const newSession: QuizSession = {
      id: createSafeId('session'),
      examId: exam.id,
      examTitle: exam.title,
      examSubject: exam.subject,
      examEmbedUrl: exam.embedUrl,
      questions: exam.questions,
      roomCode: generateRoomCode(),
      status: 'waiting',
      durationSeconds: Math.max(1, durationMinutes) * 60,
      startedAtMs: 0,
      endedAtMs: 0,
      ownerUid: firebaseUser?.uid ?? 'demo_admin',
      teacherName: exam.teacherName,
      createdAtMs: Date.now(),
    };

    if (isFirebaseSignedIn && firebaseUser) {
      await createSessionInFirestore(newSession, firebaseUser.uid);
    }
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
  };

  const handleStartSession = async (durationMinutes: number) => {
    if (!activeSession) return;
    const now = Date.now();
    const durationSeconds = Math.max(1, durationMinutes) * 60;

    if (activeSession.status === 'finished') {
      const freshSession: QuizSession = {
        ...activeSession,
        id: createSafeId('session'),
        roomCode: generateRoomCode(),
        status: 'active',
        durationSeconds,
        startedAtMs: now,
        endedAtMs: 0,
        createdAtMs: now,
      };
      if (isFirebaseSignedIn && firebaseUser) {
        await createSessionInFirestore(freshSession, firebaseUser.uid);
      }
      setSessions((prev) => [freshSession, ...prev]);
      setActiveSessionId(freshSession.id);
      return;
    }

    if (isFirebaseSignedIn) {
      await updateSessionStateInFirestore(activeSession.id, {
        status: 'active',
        durationSeconds,
        startedAtMs: now,
      });
    }
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, status: 'active', durationSeconds, startedAtMs: now }
          : s
      )
    );
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    const now = Date.now();
    if (isFirebaseSignedIn) {
      await updateSessionStateInFirestore(activeSession.id, {
        status: 'finished',
        endedAtMs: now,
      });
    }
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, status: 'finished', endedAtMs: now }
          : s
      )
    );
  };

  const handleCreateStudentSubmission = async (submission: StudentSubmission) => {
    if (isFirebaseSignedIn || isRemoteSessionMode) {
      await createSubmissionInFirestore(submission);
    }
    setSubmissions((prev) => [submission, ...prev]);
  };

  const handleSyncStudentSubmission = async (
    sessionId: string,
    submissionId: string,
    patch: Pick<
      StudentSubmission,
      'answers' | 'score' | 'correctCount' | 'answeredCount' | 'elapsedSeconds'
    > & {
      status?: 'in_progress' | 'submitted';
      submittedAtMs?: number;
    }
  ) => {
    if (isFirebaseSignedIn || isRemoteSessionMode) {
      await updateSubmissionInFirestore(sessionId, submissionId, patch);
    }
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? {
              ...sub,
              ...patch,
              status: patch.status ?? sub.status,
              submittedAtMs: patch.submittedAtMs ?? sub.submittedAtMs,
            }
          : sub
      )
    );
  };

  const handleLaunchExamQuiz = async (exam: Exam) => {
    await handleSelectExamForSession(exam, exam.durationMinutes);
    setActiveTab('quiz');
  };

  // Unauthenticated => Render Role-Based Login Gate
  if (!authSession) {
    const initialRole: UserRole = joinSessionParam
      ? 'student'
      : tabParam === 'admin'
        ? 'admin'
        : tabParam === 'quiz'
          ? 'student'
          : 'teacher';

    return (
      <LoginGate
        initialRole={initialRole}
        lockedStudentSession={lockedStudentSession}
        sessions={sessions}
        teachers={teachers}
        authBusy={authBusy}
        syncNotice={syncNotice}
        onDismissNotice={() => setSyncNotice(null)}
        onAdminLocalLogin={handleAdminLocalLogin}
        onGoogleSignIn={handleGoogleSignIn}
        onTeacherLogin={handleTeacherCredentialLogin}
        onStudentJoin={handleStudentRoleJoin}
      />
    );
  }

  // Strictly compute allowed tabs and safe active tab for the logged-in account type
  const allowedTabs = getAllowedTabsForRole(authSession.role);
  const safeActiveTab = resolveSafeTabForRole(authSession.role, activeTab);
  const visibleNavItems = allowedTabs.map((id) => ({
    id,
    label: TAB_LABELS[id],
  }));

  const accountDisplayName =
    authSession.role === 'admin'
      ? authSession.displayName
      : authSession.role === 'teacher'
        ? authSession.teacher.displayName
        : `${authSession.student.studentName} (${authSession.student.studentClass})`;

  const accountRoleLabel = ROLE_LABELS[authSession.role];
  const isStudentRole = authSession.role === 'student';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab(getDefaultTabForRole(authSession.role))}
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            <GraduationCap className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <span>ClassExam</span>
          </button>

          {/* Zone 2: Strictly Role-Scoped Navigation Tabs (Desktop) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-7"
          >
            {visibleNavItems.map((item) => {
              const isActive = safeActiveTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-700 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Account / Sign-Out Action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleSignOutAll()}
              title={`${accountRoleLabel}: ${accountDisplayName} — Bấm để đăng xuất`}
              className="inline-flex items-center gap-2 px-3 py-1.5 md:px-3.5 md:py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isFirebaseSignedIn && (
                <Cloud className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              )}
              <span className="max-w-[140px] sm:max-w-[200px] truncate">
                {accountRoleLabel}: {accountDisplayName}
              </span>
              <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Compact Mobile Navigation Row (only shown when role has multiple tabs) */}
        {visibleNavItems.length > 1 && (
          <nav
            aria-label="Điều hướng di động"
            className={`md:hidden grid border-t border-slate-100 bg-white px-2 ${
              visibleNavItems.length === 3
                ? 'grid-cols-3'
                : visibleNavItems.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-4'
            }`}
          >
            {visibleNavItems.map((item) => {
              const isActive = safeActiveTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2.5 text-xs font-medium text-center transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-blue-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-0.5 bg-blue-700 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Main Content Container */}
      <main
        className={`flex-1 max-w-[1400px] w-full mx-auto space-y-4 sm:space-y-5 ${
          safeActiveTab === 'quiz'
            ? 'px-2 py-2 lg:px-6 lg:py-6'
            : 'px-4 sm:px-6 py-4 sm:py-6'
        }`}
      >
        {syncNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Ẩn
            </button>
          </div>
        )}

        {/* Helpful 1-click sample seed bar when signed into an empty cloud database */}
        {isFirebaseSignedIn && !isStudentRole && exams.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3.5 text-sm">
            <div className="text-slate-700">
              Đã kết nối Firebase Firestore ({isAdminGoogleUser ? 'Quản trị viên' : 'Giáo viên'}). Kho đề đám mây hiện đang trống.
            </div>
            <button
              type="button"
              disabled={seedingCloud}
              onClick={handleSeedCloudDemo}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {seedingCloud ? 'Đang nạp...' : 'Nạp 2 đề mẫu lên Firebase'}
            </button>
          </div>
        )}

        {safeActiveTab === 'admin' && authSession.role === 'admin' && (
          <AdminTab
            teachers={teachers}
            exams={exams}
            sessions={sessions}
            submissions={submissions}
            isFirebaseConnected={isFirebaseSignedIn}
            authBusy={authBusy}
            onConnectFirebase={handleGoogleSignIn}
            onCreateTeacher={handleCreateTeacher}
            onToggleTeacherActive={handleToggleTeacherActive}
            onDeleteTeacher={handleDeleteTeacher}
          />
        )}

        {safeActiveTab === 'teacher' && authSession.role === 'teacher' && (
          <TeacherTab
            teachers={teachers}
            activeTeacher={authSession.teacher}
            exams={exams}
            isFirebaseConnected={isFirebaseSignedIn}
            authBusy={authBusy}
            onConnectFirebase={handleGoogleSignIn}
            onLoginTeacher={handleTeacherCredentialLogin}
            onSelectQuickTeacher={(t) =>
              setAuthSession({ role: 'teacher', teacher: t, viaGoogle: false })
            }
            onSaveExam={handleSaveExam}
            onDeleteExam={handleDeleteExam}
            onLaunchExamQuiz={(ex) => void handleLaunchExamQuiz(ex)}
          />
        )}

        {safeActiveTab === 'quiz' &&
          (authSession.role === 'teacher' || authSession.role === 'student') && (
            <QuizTab
              exams={exams}
              activeSession={activeSession}
              submissions={activeSessionSubmissions}
              isQrStudentMode={isStudentRole}
              initialStudentProfile={
                authSession.role === 'student' ? authSession.student : null
              }
              onSelectExamForSession={handleSelectExamForSession}
              onStartSession={handleStartSession}
              onEndSession={handleEndSession}
              onCreateStudentSubmission={handleCreateStudentSubmission}
              onSyncStudentSubmission={handleSyncStudentSubmission}
              onGoToResults={() => {
                if (authSession.role === 'teacher') {
                  setActiveTab('results');
                }
              }}
            />
          )}

        {safeActiveTab === 'results' && authSession.role === 'teacher' && (
          <ResultsTab
            sessions={sessions}
            activeSessionId={activeSession?.id ?? null}
            submissions={submissions}
            onSelectSession={(id) => setActiveSessionId(id)}
          />
        )}
      </main>
    </div>
  );
}
