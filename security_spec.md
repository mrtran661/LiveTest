# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Any path not explicitly matched is denied for both read and write.
2. **Admin & Role Integrity**: Only the verified bootstrapped admin (`mrtran661@gmail.com` with `email_verified == true`) or a UID present in `/admins/{uid}` can manage `/admins` or create/delete `/teachers`. Self-assignment of admin roles is forbidden.
3. **PII Isolation**: Teacher email addresses and access codes live exclusively in `/teachers/{teacherId}/private/credentials` and are readable/writable only by `isAdmin()` or the matched `ownerUid`.
4. **Exam Ownership**: An `/exams/{examId}` document must have `ownerUid == request.auth.uid` on creation, `ownerUid` and `createdAt` are immutable on update, and `questions` is bounded to `<= 100` entries.
5. **Session Lifecycle & Terminal Locking**: `/sessions/{sessionId}` references an existing `/exams/{examId}` owned by the caller (or admin). Once `status == 'finished'`, non-admin updates are blocked (terminal state locking).
6. **Master Gate on Student Submissions**: `/sessions/{sessionId}/submissions/{submissionId}` requires the parent `/sessions/{sessionId}` document to exist and have `status == 'active'` for creating or updating an attempt. Once `status == 'submitted'`, subsequent updates by non-admins are rejected (terminal state lock).
7. **Temporal Integrity**: `createdAt` and `updatedAt` fields must strictly equal `request.time`.
8. **Path ID & Payload Size Bounds**: Every single-document operation validates `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and every string/list/map enforces strict `.size()` upper bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: Non-admin user attempts to `create` `/admins/{uid}` with their own UID -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: User with `email == 'mrtran661@gmail.com'` and `email_verified == false` tries to create `/teachers/t1` -> `PERMISSION_DENIED`.
3. **PII Leak Attempt**: Signed-in non-owner teacher attempts `get` on `/teachers/t1/private/credentials` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Exam**: Authenticated teacher sends `create` on `/exams/e1` with extra ghost field `isOfficial: true` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Exam**: Teacher A creates `/exams/e2` setting `ownerUid: 'teacherB'` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Attacker targets `/exams/../../../etc/passwd` or a 200-char document ID -> `PERMISSION_DENIED`.
7. **Orphaned Session Creation**: Teacher creates `/sessions/s1` referencing a non-existent `examId: 'missing_exam'` -> `PERMISSION_DENIED`.
8. **Terminal State Bypass on Session**: Teacher tries to mutate `status` of a `'finished'` session back to `'active'` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Caller submits `createdAt` with a backdated client timestamp instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
10. **Post-Submission Score Tampering**: Student attempts to update `score` on `/sessions/s1/submissions/sub1` after `status == 'submitted'` -> `PERMISSION_DENIED`.
11. **Inactive Session Submission**: Student attempts to create `/sessions/s_finished/submissions/sub2` when parent session has `status == 'finished'` -> `PERMISSION_DENIED`.
12. **Oversized Array / String DoW Attack**: Caller attempts to write an exam with 150 questions or a 5KB `title` -> `PERMISSION_DENIED`.
