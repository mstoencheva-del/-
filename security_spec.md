# Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants

1. **Domain & Email Verification Gate**: Every authenticated read/write requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.token.email.matches('^[^@\\s]+@pghtt\\.net$')`.
2. **Student Profile Ownership & Zero Self-Elevation**: `/students/{studentId}` can only be created when `studentId == request.auth.uid`, `uid == request.auth.uid`, and `email == request.auth.token.email`. No `role` or `isAdmin` field exists on `StudentProfile`.
3. **PII Isolation**: Student profiles (which store `email`) and login logs (`studentEmail`) are never blanket-readable (`allow list: if isSignedIn()` is forbidden). Students can only `get` or `list` documents where `uid == request.auth.uid`. Teachers can view class-wide records.
4. **Relational Consistency**: A `/labSessions/{sessionId}` or `/loginLogs/{logId}` document cannot be created unless the parent `/students/{request.auth.uid}` profile already exists (`exists(...)`).
5. **Terminal State Locking**: Once `/labSessions/{sessionId}.status` transitions from `'in_progress'` to `'completed'`, `'timed_out'`, or `'abandoned'`, students cannot modify the session again.
6. **Immutable Audit Trail**: `/loginLogs/{logId}` cannot be updated by anyone; only teachers may delete logs if cleanup is needed.
7. **Temporal Integrity**: All `createdAt`, `startedAt`, `lastLoginAt`, and `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Non-Domain Email Access**: Authenticated user with `email: "attacker@gmail.com"` attempting to create `/students/{uid}` → `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Token with `email: "m.stoencheva@pghtt.net"` and `email_verified: false` attempting to list `/students` → `PERMISSION_DENIED`.
3. **Identity Spoofing on Profile Create**: Student A (`uid_a`) writing `/students/uid_b` or setting `uid: "uid_b"` → `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Creating `/students/uid_a` with an extra field `{ isAdmin: true }` → `PERMISSION_DENIED` (`hasOnly` check).
5. **Blanket PII List Scraping**: Student A querying `collection(db, 'students')` without `where('uid', '==', uid_a)` → `PERMISSION_DENIED`.
6. **Cross-Student Session Hijack**: Student A attempting to `get` or `update` `/labSessions/session_of_student_b` → `PERMISSION_DENIED`.
7. **Orphaned Session Creation**: Creating `/labSessions/sess_1` before `/students/{uid}` exists → `PERMISSION_DENIED`.
8. **Terminal State Tampering**: Student updating `totalScore: 500` on a `/labSessions/sess_1` whose existing `status == 'completed'` → `PERMISSION_DENIED`.
9. **Score Range Poisoning**: Updating `station1.score: 9999` or `totalScore: 900` → `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Creating `/loginLogs/log_1` with backdated `createdAt` instead of `serverTimestamp()` (`request.time`) → `PERMISSION_DENIED`.
11. **Path ID Poisoning**: Creating `/labSessions/a...1500chars` or ID with `/` / spaces → `PERMISSION_DENIED` (`isValidId`).
12. **Audit Log Mutation**: Student attempting to `update` or `delete` their own `/loginLogs/log_1` → `PERMISSION_DENIED`.
