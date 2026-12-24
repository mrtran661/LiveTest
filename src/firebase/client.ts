import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  Exam,
  QuizSession,
  StudentSubmission,
  TeacherAccount,
} from '../types';

export function isLocalFileProtocol(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' ||
        window.location.origin === 'null')
    );
  } catch {
    return true;
  }
}

let app: FirebaseApp | null = null;
let firestoreInstance: Firestore | null = null;
let authInstance: Auth | null = null;

try {
  app = initializeApp(firebaseConfig);
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  if (!isLocalFileProtocol()) {
    authInstance = getAuth(app);
  }
} catch {
  // Running inside a restricted local file:// or sandboxed context without browser storage
}

export const db = firestoreInstance as Firestore;
export const auth = authInstance as Auth | null;
const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mrtran661@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (isLocalFileProtocol() || !firestoreInstance) {
    return false;
  }
  try {
    await getDocFromServer(doc(firestoreInstance, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function subscribeAuthState(
  callback: (user: User | null) => void
): () => void {
  if (isLocalFileProtocol() || !authInstance) {
    callback(null);
    return () => {};
  }
  try {
    return onAuthStateChanged(authInstance, callback);
  } catch {
    callback(null);
    return () => {};
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (isLocalFileProtocol() || !authInstance) {
    throw new Error(
      'Đăng nhập Google và đồng bộ Firebase không hoạt động khi mở trực tiếp file HTML từ máy tính (file://). Bạn vẫn có thể dùng đầy đủ 4 tab ngoại tuyến trên máy, hoặc mở qua địa chỉ web (https:// hoặc GitHub Pages) để đồng bộ Firebase.'
    );
  }
  const result = await signInWithPopup(authInstance, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

// ---------------------------------------------------------------------------
// Teachers CRUD (with PII credentials isolated in /teachers/{id}/private/credentials)
// ---------------------------------------------------------------------------
export async function listTeachersFromFirestore(
  uid: string,
  isAdmin: boolean
): Promise<TeacherAccount[]> {
  const path = 'teachers';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('createdBy', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items: TeacherAccount[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      let email = '';
      let accessCode = '••••••';
      try {
        const credSnap = await getDoc(
          doc(db, 'teachers', d.id, 'private', 'credentials')
        );
        if (credSnap.exists()) {
          const cred = credSnap.data();
          email = String(cred.email ?? '');
          accessCode = String(cred.accessCode ?? '');
        }
      } catch {
        // Credentials remain private if caller lacks permission
      }
      items.push({
        id: d.id,
        displayName: String(data.displayName ?? ''),
        subject: String(data.subject ?? ''),
        username: String(data.username ?? ''),
        email,
        accessCode,
        active: Boolean(data.active),
        ownerUid: String(data.ownerUid ?? ''),
        createdBy: String(data.createdBy ?? ''),
        createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
      });
    }
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeacherInFirestore(
  teacher: TeacherAccount,
  callerUid: string
): Promise<void> {
  const teacherPath = `teachers/${teacher.id}`;
  try {
    const batch = writeBatch(db);
    const teacherRef = doc(db, 'teachers', teacher.id);
    const credRef = doc(db, 'teachers', teacher.id, 'private', 'credentials');

    batch.set(teacherRef, {
      displayName: teacher.displayName.slice(0, 120),
      subject: teacher.subject.slice(0, 80),
      username: teacher.username.slice(0, 48),
      active: teacher.active,
      ownerUid: callerUid,
      createdBy: callerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(credRef, {
      email: teacher.email.slice(0, 160),
      accessCode: teacher.accessCode.slice(0, 64),
      ownerUid: callerUid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, teacherPath);
  }
}

export async function toggleTeacherActiveInFirestore(
  teacherId: string,
  active: boolean
): Promise<void> {
  const path = `teachers/${teacherId}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeacherInFirestore(teacherId: string): Promise<void> {
  const path = `teachers/${teacherId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'private', 'credentials')).catch(
      () => undefined
    );
    await deleteDoc(doc(db, 'teachers', teacherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Exams CRUD
// ---------------------------------------------------------------------------
export async function listExamsFromFirestore(
  uid: string,
  isAdmin: boolean
): Promise<Exam[]> {
  const path = 'exams';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('ownerUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          subject: String(data.subject ?? ''),
          grade: String(data.grade ?? ''),
          driveUrl: String(data.driveUrl ?? ''),
          embedUrl: String(data.embedUrl ?? ''),
          durationMinutes: Number(data.durationMinutes ?? 15),
          questions: Array.isArray(data.questions) ? data.questions : [],
          teacherId: String(data.teacherId ?? ''),
          teacherName: String(data.teacherName ?? ''),
          ownerUid: String(data.ownerUid ?? ''),
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        } as Exam;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExamInFirestore(
  exam: Exam,
  callerUid: string,
  isUpdate: boolean
): Promise<void> {
  const path = `exams/${exam.id}`;
  const ref = doc(db, 'exams', exam.id);
  const sanitizedQuestions = exam.questions.slice(0, 100);
  try {
    if (isUpdate) {
      await updateDoc(ref, {
        title: exam.title.slice(0, 180),
        subject: exam.subject.slice(0, 80),
        grade: exam.grade.slice(0, 40),
        driveUrl: exam.driveUrl.slice(0, 1000),
        embedUrl: exam.embedUrl.slice(0, 1000),
        durationMinutes: Math.max(1, Math.min(300, exam.durationMinutes)),
        questions: sanitizedQuestions,
        teacherId: exam.teacherId.slice(0, 128),
        teacherName: exam.teacherName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        title: exam.title.slice(0, 180),
        subject: exam.subject.slice(0, 80),
        grade: exam.grade.slice(0, 40),
        driveUrl: exam.driveUrl.slice(0, 1000),
        embedUrl: exam.embedUrl.slice(0, 1000),
        durationMinutes: Math.max(1, Math.min(300, exam.durationMinutes)),
        questions: sanitizedQuestions,
        teacherId: exam.teacherId.slice(0, 128),
        teacherName: exam.teacherName.slice(0, 120),
        ownerUid: callerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteExamInFirestore(examId: string): Promise<void> {
  const path = `exams/${examId}`;
  try {
    await deleteDoc(doc(db, 'exams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Quiz Sessions & Live Submissions
// ---------------------------------------------------------------------------
export async function listSessionsFromFirestore(
  uid: string,
  isAdmin: boolean
): Promise<QuizSession[]> {
  const path = 'sessions';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToSession(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getSessionByIdFromFirestore(
  sessionId: string
): Promise<QuizSession | null> {
  const path = `sessions/${sessionId}`;
  try {
    const snap = await getDoc(doc(db, 'sessions', sessionId));
    if (!snap.exists()) return null;
    return docToSession(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSessionById(
  sessionId: string,
  onData: (session: QuizSession | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `sessions/${sessionId}`;
  return onSnapshot(
    doc(db, 'sessions', sessionId),
    (snap) => {
      onData(snap.exists() ? docToSession(snap.id, snap.data()) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createSessionInFirestore(
  session: QuizSession,
  callerUid: string
): Promise<void> {
  const path = `sessions/${session.id}`;
  try {
    await setDoc(doc(db, 'sessions', session.id), {
      examId: session.examId,
      examTitle: session.examTitle.slice(0, 180),
      examSubject: session.examSubject.slice(0, 80),
      examEmbedUrl: session.examEmbedUrl.slice(0, 1000),
      questions: session.questions.slice(0, 100),
      roomCode: session.roomCode.slice(0, 12),
      status: session.status,
      durationSeconds: Math.max(60, Math.min(18000, session.durationSeconds)),
      startedAtMs: session.startedAtMs,
      endedAtMs: session.endedAtMs,
      ownerUid: callerUid,
      teacherName: session.teacherName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionStateInFirestore(
  sessionId: string,
  patch: Partial<Pick<QuizSession, 'status' | 'durationSeconds' | 'startedAtMs' | 'endedAtMs'>>
): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'sessions', sessionId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSubmissions(
  sessionId: string,
  onData: (items: StudentSubmission[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `sessions/${sessionId}/submissions`;
  const q = query(collection(db, 'sessions', sessionId, 'submissions'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: StudentSubmission[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          sessionId: String(data.sessionId ?? sessionId),
          studentName: String(data.studentName ?? ''),
          studentClass: String(data.studentClass ?? ''),
          avatarId: String(data.avatarId ?? 'owl'),
          status: data.status === 'submitted' ? 'submitted' : 'in_progress',
          answers: (data.answers as StudentSubmission['answers']) ?? {},
          score: Number(data.score ?? 0),
          maxScore: Number(data.maxScore ?? 10),
          correctCount: Number(data.correctCount ?? 0),
          totalQuestions: Number(data.totalQuestions ?? 0),
          answeredCount: Number(data.answeredCount ?? 0),
          elapsedSeconds: Number(data.elapsedSeconds ?? 0),
          startedAtMs: Number(data.startedAtMs ?? 0),
          submittedAtMs: Number(data.submittedAtMs ?? 0),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createSubmissionInFirestore(
  submission: StudentSubmission
): Promise<void> {
  const path = `sessions/${submission.sessionId}/submissions/${submission.id}`;
  try {
    await setDoc(
      doc(db, 'sessions', submission.sessionId, 'submissions', submission.id),
      {
        sessionId: submission.sessionId,
        studentName: submission.studentName.slice(0, 100),
        studentClass: submission.studentClass.slice(0, 32),
        avatarId: submission.avatarId.slice(0, 32),
        status: submission.status,
        answers: submission.answers,
        score: submission.score,
        maxScore: Math.max(0.1, submission.maxScore),
        correctCount: submission.correctCount,
        totalQuestions: Math.max(1, submission.totalQuestions),
        answeredCount: submission.answeredCount,
        elapsedSeconds: Math.max(0, Math.floor(submission.elapsedSeconds)),
        startedAtMs: submission.startedAtMs,
        submittedAtMs: submission.submittedAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubmissionInFirestore(
  sessionId: string,
  submissionId: string,
  patch: Pick<
    StudentSubmission,
    'answers' | 'score' | 'correctCount' | 'answeredCount' | 'elapsedSeconds'
  > & {
    status?: 'in_progress' | 'submitted';
    submittedAtMs?: number;
  }
): Promise<void> {
  const path = `sessions/${sessionId}/submissions/${submissionId}`;
  try {
    const payload: Record<string, unknown> = {
      answers: patch.answers,
      score: patch.score,
      correctCount: patch.correctCount,
      answeredCount: patch.answeredCount,
      elapsedSeconds: Math.max(0, Math.floor(patch.elapsedSeconds)),
      updatedAt: serverTimestamp(),
    };
    if (patch.status === 'submitted') {
      payload.status = 'submitted';
      payload.submittedAtMs = patch.submittedAtMs ?? Date.now();
    }
    await updateDoc(
      doc(db, 'sessions', sessionId, 'submissions', submissionId),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function docToSession(id: string, data: Record<string, unknown>): QuizSession {
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id,
    examId: String(data.examId ?? ''),
    examTitle: String(data.examTitle ?? ''),
    examSubject: String(data.examSubject ?? ''),
    examEmbedUrl: String(data.examEmbedUrl ?? ''),
    questions: Array.isArray(data.questions) ? (data.questions as QuizSession['questions']) : [],
    roomCode: String(data.roomCode ?? ''),
    status:
      data.status === 'active' || data.status === 'finished'
        ? data.status
        : 'waiting',
    durationSeconds: Number(data.durationSeconds ?? 900),
    startedAtMs: Number(data.startedAtMs ?? 0),
    endedAtMs: Number(data.endedAtMs ?? 0),
    ownerUid: String(data.ownerUid ?? ''),
    teacherName: String(data.teacherName ?? ''),
    createdAtMs: createdAt?.toMillis?.() ?? Date.now(),
  };
}

export function getFirebasePublicConfig() {
  return firebaseConfig;
}
