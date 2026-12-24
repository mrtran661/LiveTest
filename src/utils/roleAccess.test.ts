import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_SESSION, SEED_TEACHERS } from '../data/seedData';
import {
  authenticateAdminCredentials,
  authenticateTeacherCredentials,
  canAccessTab,
  findSessionByRoomCodeOrId,
  getAllowedTabsForRole,
  getDefaultTabForRole,
  LOCAL_ADMIN_PASSWORD,
  LOCAL_ADMIN_USERNAME,
  resolveSafeTabForRole,
} from './roleAccess';

test('each role only sees tabs assigned to that account type', () => {
  assert.deepEqual(getAllowedTabsForRole('admin'), ['admin']);
  assert.deepEqual(getAllowedTabsForRole('teacher'), ['teacher', 'quiz', 'results']);
  assert.deepEqual(getAllowedTabsForRole('student'), ['quiz']);

  assert.equal(getDefaultTabForRole('admin'), 'admin');
  assert.equal(getDefaultTabForRole('teacher'), 'teacher');
  assert.equal(getDefaultTabForRole('student'), 'quiz');
});

test('canAccessTab and resolveSafeTabForRole strictly block cross-role tabs', () => {
  assert.equal(canAccessTab('admin', 'admin'), true);
  assert.equal(canAccessTab('admin', 'teacher'), false);
  assert.equal(canAccessTab('admin', 'quiz'), false);
  assert.equal(canAccessTab('admin', 'results'), false);

  assert.equal(canAccessTab('teacher', 'admin'), false);
  assert.equal(canAccessTab('teacher', 'teacher'), true);
  assert.equal(canAccessTab('teacher', 'quiz'), true);
  assert.equal(canAccessTab('teacher', 'results'), true);

  assert.equal(canAccessTab('student', 'admin'), false);
  assert.equal(canAccessTab('student', 'teacher'), false);
  assert.equal(canAccessTab('student', 'quiz'), true);
  assert.equal(canAccessTab('student', 'results'), false);

  assert.equal(resolveSafeTabForRole('admin', 'results'), 'admin');
  assert.equal(resolveSafeTabForRole('teacher', 'admin'), 'teacher');
  assert.equal(resolveSafeTabForRole('teacher', 'results'), 'results');
  assert.equal(resolveSafeTabForRole('student', 'teacher'), 'quiz');
});

test('admin credential authentication validates required fields and matching credentials', () => {
  assert.equal(authenticateAdminCredentials('', '').ok, false);
  assert.equal(authenticateAdminCredentials('admin', 'wrong').ok, false);
  assert.equal(
    authenticateAdminCredentials(LOCAL_ADMIN_USERNAME, LOCAL_ADMIN_PASSWORD).ok,
    true
  );
  assert.equal(
    authenticateAdminCredentials('  ADMIN  ', ` ${LOCAL_ADMIN_PASSWORD} `).ok,
    true
  );
});

test('teacher credential authentication rejects invalid/inactive accounts and accepts valid ones', () => {
  const lockedTeachers = [
    ...SEED_TEACHERS,
    {
      ...SEED_TEACHERS[0],
      id: 'teacher_locked',
      username: 'gv.locked',
      accessCode: 'LOCKED1',
      active: false,
    },
  ];

  assert.equal(authenticateTeacherCredentials(lockedTeachers, '', '').ok, false);
  assert.equal(
    authenticateTeacherCredentials(lockedTeachers, 'gv.minhquan', 'WRONG').ok,
    false
  );
  const locked = authenticateTeacherCredentials(
    lockedTeachers,
    'gv.locked',
    'LOCKED1'
  );
  assert.equal(locked.ok, false);
  assert.match(locked.error ?? '', /tạm khóa/);

  const valid = authenticateTeacherCredentials(
    lockedTeachers,
    'GV.MINHQUAN',
    'TOAN2026'
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.teacher?.id, 'teacher_demo_toan');
});

test('findSessionByRoomCodeOrId resolves room codes case-insensitively', () => {
  const found = findSessionByRoomCodeOrId([SEED_SESSION], 'toan12');
  assert.equal(found?.id, SEED_SESSION.id);
  assert.equal(findSessionByRoomCodeOrId([SEED_SESSION], 'UNKNOWN'), null);
});
