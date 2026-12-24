import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('Dirty Dozen security invariants are explicitly enforced in firestore.rules', () => {
  // 1. Global default-deny safety net
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // 2. Verified email & bootstrapped admin guard (blocks email spoofing)
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /request\.auth\.token\.email == 'mrtran661@gmail\.com'/);

  // 3. PII isolation subcollection for teacher credentials
  assert.match(rulesText, /match \/private\/\{docName\}/);
  assert.match(rulesText, /docName == 'credentials'/);

  // 4. Strict schema validation helpers with hasAll + hasOnly (blocks shadow updates)
  for (const helper of [
    'isValidAdminUser',
    'isValidTeacherAccount',
    'isValidTeacherCredentials',
    'isValidExam',
    'isValidQuizSession',
    'isValidSubmission',
  ]) {
    assert.ok(rulesText.includes(`function ${helper}(`), `Missing helper ${helper}`);
  }
  assert.match(rulesText, /keys\(\)\.hasOnly\(/);

  // 5. Path ID hardening (blocks ID poisoning)
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 6. Terminal state locking on sessions and submissions
  assert.match(rulesText, /existing\(\)\.status != 'finished'/);
  assert.match(rulesText, /existing\(\)\.status == 'in_progress'/);

  // 7. Temporal integrity using request.time
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);

  // 8. Action-based updates with affectedKeys().hasOnly()
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);

  // 9. Bounded arrays & maps (Denial of Wallet protection)
  assert.match(rulesText, /list\.size\(\) <= 100/);
  assert.match(rulesText, /data\.answers\.size\(\) <= 100/);
});
