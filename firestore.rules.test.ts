/**
 * Payload-First Security Test Specification (Dirty Dozen)
 * Verifies the 12 adversarial payloads against the KardioLab @pghtt.net rule invariants.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
  payload?: Record<string, unknown>;
  existingDoc?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  guardReason: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Non-domain Gmail user attempting profile creation',
    targetPath: '/students/u1',
    operation: 'create',
    auth: { uid: 'u1', email: 'student@gmail.com', emailVerified: true },
    payload: { uid: 'u1', email: 'student@gmail.com' },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'isVerifiedPghtt() enforces ^[^@\\s]+@pghtt\\.net$',
  },
  {
    id: 2,
    name: 'Unverified teacher email spoofing',
    targetPath: '/students',
    operation: 'list',
    auth: { uid: 'u2', email: 'm.stoencheva@pghtt.net', emailVerified: false },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'isVerifiedPghtt() requires email_verified == true',
  },
  {
    id: 3,
    name: 'Identity spoofing across student UIDs',
    targetPath: '/students/u_victim',
    operation: 'create',
    auth: { uid: 'u_attacker', email: 'attacker@pghtt.net', emailVerified: true },
    payload: { uid: 'u_victim', email: 'attacker@pghtt.net' },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'studentId == request.auth.uid && incoming().uid == request.auth.uid',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection on student profile',
    targetPath: '/students/u1',
    operation: 'create',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    payload: { uid: 'u1', email: 'ivan@pghtt.net', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'isValidStudentProfile() enforces keys().hasOnly(...)',
  },
  {
    id: 5,
    name: 'Blanket list query by student on /students',
    targetPath: '/students',
    operation: 'list',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'allow list requires existing().uid == request.auth.uid unless isBootstrappedTeacher()',
  },
  {
    id: 6,
    name: 'Cross-student session hijack',
    targetPath: '/labSessions/sess_other',
    operation: 'update',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    existingDoc: { uid: 'u2', status: 'in_progress' },
    payload: { totalScore: 500 },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'existing().uid == request.auth.uid required for student updates',
  },
  {
    id: 7,
    name: 'Orphaned labSession creation without StudentProfile',
    targetPath: '/labSessions/sess_orphan',
    operation: 'create',
    auth: { uid: 'u_no_profile', email: 'new@pghtt.net', emailVerified: true },
    payload: { uid: 'u_no_profile', status: 'in_progress' },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'exists(/databases/$(database)/documents/students/$(request.auth.uid))',
  },
  {
    id: 8,
    name: 'Terminal state tampering after completion',
    targetPath: '/labSessions/sess_done',
    operation: 'update',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    existingDoc: { uid: 'u1', status: 'completed', totalScore: 320 },
    payload: { status: 'completed', totalScore: 500 },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: "existing().status == 'in_progress' blocks post-completion edits by students",
  },
  {
    id: 9,
    name: 'Score range poisoning (> 500 / > 100)',
    targetPath: '/labSessions/sess_1',
    operation: 'update',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    existingDoc: { uid: 'u1', status: 'in_progress' },
    payload: { totalScore: 999 },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'isValidLabSession() enforces totalScore <= 500 and station.score <= 100',
  },
  {
    id: 10,
    name: 'Backdated timestamp forgery on loginLog',
    targetPath: '/loginLogs/log_1',
    operation: 'create',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    payload: { uid: 'u1', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'incoming().createdAt == request.time',
  },
  {
    id: 11,
    name: 'Path ID poisoning (> 128 chars or invalid chars)',
    targetPath: `/labSessions/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'isValidId(sessionId) caps length at 128 and restricts charset',
  },
  {
    id: 12,
    name: 'Immutable audit log update by student',
    targetPath: '/loginLogs/log_1',
    operation: 'update',
    auth: { uid: 'u1', email: 'ivan@pghtt.net', emailVerified: true },
    existingDoc: { uid: 'u1', eventType: 'login' },
    payload: { score: 500 },
    expectedResult: 'PERMISSION_DENIED',
    guardReason: 'allow update: if false on /loginLogs/{logId}',
  },
];
