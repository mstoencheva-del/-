import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { PatientCase, GameMode, StationId } from '../data/cases';
import {
  db,
  handleFirestoreError,
  OperationType,
  TEACHER_EMAIL,
} from '../firebase';
import type { StationResult } from '../components/SummaryModal';

export interface StationSnapshot {
  completed: boolean;
  score: number;
  summary: string;
  recordedValue: string;
}

export interface StudentProfile {
  uid: string;
  email: string;
  displayName: string;
  className: string;
  studentNumber: number;
  loginCount: number;
  totalSessions: number;
  completedSessions: number;
  bestScore: number;
  lastScore: number;
  totalActiveSeconds: number;
  createdAt?: Timestamp | null;
  lastLoginAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type LoginEventType = 'login' | 'session_start' | 'session_complete';

export interface LoginLogRecord {
  id: string;
  uid: string;
  studentEmail: string;
  studentName: string;
  className: string;
  eventType: LoginEventType;
  caseId: string;
  mode: '' | GameMode;
  score: number;
  createdAt?: Timestamp | null;
}

export type SessionStatus = 'in_progress' | 'completed' | 'timed_out' | 'abandoned';

export interface LabSessionRecord {
  id: string;
  uid: string;
  studentEmail: string;
  studentName: string;
  className: string;
  studentNumber: number;
  caseId: string;
  caseCode: string;
  caseName: string;
  mode: GameMode;
  status: SessionStatus;
  activeStation: number;
  completedCount: number;
  totalScore: number;
  gradeLabel: string;
  gradeNumeric: string;
  elapsedSeconds: number;
  station1: StationSnapshot;
  station2: StationSnapshot;
  station3: StationSnapshot;
  station4: StationSnapshot;
  station5: StationSnapshot;
  startedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function getBulgarianGrade(pct: number): {
  label: string;
  numeric: string;
  tone: string;
} {
  if (pct >= 90) return { label: 'Отличен', numeric: '6.00', tone: 'text-emerald-400' };
  if (pct >= 75) return { label: 'Много добър', numeric: '5.00', tone: 'text-cyan-400' };
  if (pct >= 60) return { label: 'Добър', numeric: '4.00', tone: 'text-amber-400' };
  if (pct >= 45) return { label: 'Среден', numeric: '3.00', tone: 'text-amber-500' };
  return { label: 'Има нужда от преговор', numeric: '2.00', tone: 'text-rose-400' };
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function cleanString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function toStationSnapshot(res?: StationResult): StationSnapshot {
  return {
    completed: Boolean(res?.completed),
    score: clampInt(res?.score ?? 0, 0, 100),
    summary: cleanString(res?.summary ?? '', 220),
    recordedValue: cleanString(res?.recordedValue ?? '', 64),
  };
}

export async function checkIsTeacher(user: User): Promise<boolean> {
  const email = (user.email || '').trim().toLowerCase();
  if (email === TEACHER_EMAIL && user.emailVerified) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    // Non-admins may receive permission-denied only if rule denies; handle gracefully if needed
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('Missing or insufficient permissions')) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function recordStudentLogin(user: User): Promise<StudentProfile> {
  const uid = user.uid;
  const email = cleanString((user.email || '').toLowerCase(), 120);
  const fallbackName = email.split('@')[0] || 'Ученик';
  const displayName = cleanString(user.displayName || fallbackName, 100, fallbackName);
  const studentPath = `students/${uid}`;
  const studentRef = doc(db, 'students', uid);

  let profile: StudentProfile;
  const sessionFlagKey = `kardiolab_logged_${uid}`;
  const alreadyLoggedThisTab =
    typeof window !== 'undefined' && window.sessionStorage.getItem(sessionFlagKey) === '1';

  try {
    const snap = await getDoc(studentRef);
    if (!snap.exists()) {
      const initialData = {
        uid,
        email,
        displayName,
        className: '',
        studentNumber: 0,
        loginCount: 1,
        totalSessions: 0,
        completedSessions: 0,
        bestScore: 0,
        lastScore: 0,
        totalActiveSeconds: 0,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(studentRef, initialData);
      profile = {
        uid,
        email,
        displayName,
        className: '',
        studentNumber: 0,
        loginCount: 1,
        totalSessions: 0,
        completedSessions: 0,
        bestScore: 0,
        lastScore: 0,
        totalActiveSeconds: 0,
      };
    } else {
      const existing = snap.data() as StudentProfile;
      if (!alreadyLoggedThisTab) {
        await updateDoc(studentRef, {
          displayName,
          loginCount: increment(1),
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        profile = {
          ...existing,
          displayName,
          loginCount: (existing.loginCount || 0) + 1,
        };
      } else {
        profile = existing;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, studentPath);
  }

  if (!alreadyLoggedThisTab) {
    const logId = makeDocId('login');
    const logPath = `loginLogs/${logId}`;
    try {
      await setDoc(doc(db, 'loginLogs', logId), {
        uid,
        studentEmail: email,
        studentName: profile.displayName,
        className: cleanString(profile.className, 20),
        eventType: 'login',
        caseId: '',
        mode: '',
        score: 0,
        createdAt: serverTimestamp(),
      });
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(sessionFlagKey, '1');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, logPath);
    }
  }

  return profile;
}

export function clearLoginSessionFlag(uid?: string) {
  if (typeof window !== 'undefined' && uid) {
    window.sessionStorage.removeItem(`kardiolab_logged_${uid}`);
  }
}

export async function updateStudentClassInfo(
  uid: string,
  displayName: string,
  className: string,
  studentNumber: number,
): Promise<void> {
  const path = `students/${uid}`;
  try {
    await updateDoc(doc(db, 'students', uid), {
      displayName: cleanString(displayName, 100, 'Ученик'),
      className: cleanString(className, 20),
      studentNumber: clampInt(studentNumber, 0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createLabSession(
  student: StudentProfile,
  patient: PatientCase,
  mode: GameMode,
): Promise<string> {
  const sessionId = makeDocId('sess');
  const sessionPath = `labSessions/${sessionId}`;
  const emptyStation: StationSnapshot = {
    completed: false,
    score: 0,
    summary: '',
    recordedValue: '',
  };
  const initialGrade = getBulgarianGrade(0);

  try {
    await setDoc(doc(db, 'labSessions', sessionId), {
      uid: student.uid,
      studentEmail: student.email,
      studentName: cleanString(student.displayName, 100, 'Ученик'),
      className: cleanString(student.className, 20),
      studentNumber: clampInt(student.studentNumber, 0, 50),
      caseId: patient.id,
      caseCode: patient.code,
      caseName: cleanString(patient.name, 80),
      mode,
      status: 'in_progress',
      activeStation: 1,
      completedCount: 0,
      totalScore: 0,
      gradeLabel: initialGrade.label,
      gradeNumeric: initialGrade.numeric,
      elapsedSeconds: 0,
      station1: emptyStation,
      station2: emptyStation,
      station3: emptyStation,
      station4: emptyStation,
      station5: emptyStation,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
  }

  try {
    await updateDoc(doc(db, 'students', student.uid), {
      totalSessions: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${student.uid}`);
  }

  const logId = makeDocId('start');
  try {
    await setDoc(doc(db, 'loginLogs', logId), {
      uid: student.uid,
      studentEmail: student.email,
      studentName: cleanString(student.displayName, 100, 'Ученик'),
      className: cleanString(student.className, 20),
      eventType: 'session_start',
      caseId: patient.id,
      mode,
      score: 0,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `loginLogs/${logId}`);
  }

  return sessionId;
}

export async function syncLabSession(
  sessionId: string,
  student: StudentProfile,
  patient: PatientCase,
  mode: GameMode,
  params: {
    status: SessionStatus;
    activeStation: StationId;
    results: Record<StationId, StationResult>;
    elapsedSeconds: number;
  },
): Promise<void> {
  const path = `labSessions/${sessionId}`;
  const s1 = toStationSnapshot(params.results[1]);
  const s2 = toStationSnapshot(params.results[2]);
  const s3 = toStationSnapshot(params.results[3]);
  const s4 = toStationSnapshot(params.results[4]);
  const s5 = toStationSnapshot(params.results[5]);

  const snapshots = [s1, s2, s3, s4, s5];
  const completedCount = snapshots.filter((s) => s.completed).length;
  const totalScore = clampInt(
    snapshots.reduce((sum, s) => sum + s.score, 0),
    0,
    500,
  );
  const pct = Math.round((totalScore / 500) * 100);
  const grade = getBulgarianGrade(pct);
  const elapsed = clampInt(params.elapsedSeconds, 0, 36000);

  const payload: Record<string, unknown> = {
    activeStation: clampInt(params.activeStation, 1, 5),
    completedCount,
    totalScore,
    gradeLabel: cleanString(grade.label, 40),
    gradeNumeric: cleanString(grade.numeric, 10),
    elapsedSeconds: elapsed,
    station1: s1,
    station2: s2,
    station3: s3,
    station4: s4,
    station5: s5,
    updatedAt: serverTimestamp(),
  };

  if (params.status !== 'in_progress') {
    payload.status = params.status;
  }

  try {
    await updateDoc(doc(db, 'labSessions', sessionId), payload);
  } catch (error) {
    // Ignore if session already reached terminal state in a race
    const msg = error instanceof Error ? error.message : '';
    if (params.status === 'in_progress' && msg.includes('Missing or insufficient permissions')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  if (params.status !== 'in_progress') {
    const studentPath = `students/${student.uid}`;
    try {
      const snap = await getDoc(doc(db, 'students', student.uid));
      const prev = snap.exists() ? (snap.data() as StudentProfile) : student;
      const isFullyCompleted = params.status === 'completed' && completedCount === 5;
      await updateDoc(doc(db, 'students', student.uid), {
        completedSessions: (prev.completedSessions || 0) + (isFullyCompleted ? 1 : 0),
        bestScore: Math.max(prev.bestScore || 0, totalScore),
        lastScore: totalScore,
        totalActiveSeconds: clampInt((prev.totalActiveSeconds || 0) + elapsed, 0, 10000000),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, studentPath);
    }

    if (params.status === 'completed' || params.status === 'timed_out') {
      const logId = makeDocId('done');
      try {
        await setDoc(doc(db, 'loginLogs', logId), {
          uid: student.uid,
          studentEmail: student.email,
          studentName: cleanString(student.displayName, 100, 'Ученик'),
          className: cleanString(student.className, 20),
          eventType: 'session_complete',
          caseId: patient.id,
          mode,
          score: totalScore,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `loginLogs/${logId}`);
      }
    }
  }
}

export function subscribeMyProfile(
  uid: string,
  onData: (profile: StudentProfile | null) => void,
) {
  const path = `students/${uid}`;
  return onSnapshot(
    doc(db, 'students', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as StudentProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeMySessions(
  uid: string,
  onData: (sessions: LabSessionRecord[]) => void,
) {
  const path = 'labSessions';
  const q = query(collection(db, 'labSessions'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: LabSessionRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LabSessionRecord, 'id'>),
      }));
      list.sort(
        (a, b) => (b.startedAt?.toMillis() ?? 0) - (a.startedAt?.toMillis() ?? 0),
      );
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAllStudents(onData: (students: StudentProfile[]) => void) {
  const path = 'students';
  return onSnapshot(
    collection(db, 'students'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as StudentProfile);
      list.sort(
        (a, b) => (b.lastLoginAt?.toMillis() ?? 0) - (a.lastLoginAt?.toMillis() ?? 0),
      );
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAllLabSessions(
  onData: (sessions: LabSessionRecord[]) => void,
) {
  const path = 'labSessions';
  return onSnapshot(
    collection(db, 'labSessions'),
    (snap) => {
      const list: LabSessionRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LabSessionRecord, 'id'>),
      }));
      list.sort(
        (a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0),
      );
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAllLoginLogs(onData: (logs: LoginLogRecord[]) => void) {
  const path = 'loginLogs';
  return onSnapshot(
    collection(db, 'loginLogs'),
    (snap) => {
      const list: LoginLogRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LoginLogRecord, 'id'>),
      }));
      list.sort(
        (a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0),
      );
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function deleteLabSessionAsTeacher(sessionId: string): Promise<void> {
  const path = `labSessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'labSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
