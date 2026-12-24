import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildAnswerKeyTemplateWorkbook,
  parseAnswerKeyWorkbook,
  TEMPLATE_SHEET_NAMES,
} from './excelAnswerKey';

test('buildAnswerKeyTemplateWorkbook creates exactly 3 sheets for the 3 question formats', () => {
  const wb = buildAnswerKeyTemplateWorkbook();
  assert.deepEqual(wb.SheetNames, [
    TEMPLATE_SHEET_NAMES.choice,
    TEMPLATE_SHEET_NAMES.trueFalse,
    TEMPLATE_SHEET_NAMES.shortAnswer,
  ]);
});

test('round-tripping the 3-sheet Excel template parses all question formats accurately', () => {
  const wb = buildAnswerKeyTemplateWorkbook();
  // Serialize to binary xlsx buffer and read back just like a real user upload
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const reloaded = XLSX.read(buffer, { type: 'buffer' });

  const result = parseAnswerKeyWorkbook(reloaded);
  assert.equal(result.warnings.length, 0);
  assert.equal(result.counts.choice, 4);
  assert.equal(result.counts.trueFalse, 2);
  assert.equal(result.counts.shortAnswer, 2);
  assert.equal(result.questions.length, 8);

  // Verify single choice, multi choice, true/false, and 4-char short answer
  assert.equal(result.questions[0].type, 'single_choice');
  assert.equal(result.questions[0].correctSingle, 'B');

  assert.equal(result.questions[3].type, 'multi_choice');
  assert.deepEqual(result.questions[3].correctMulti, ['A', 'C']);

  assert.equal(result.questions[4].type, 'true_false');
  assert.deepEqual(result.questions[4].correctTrueFalse, {
    a: true,
    b: false,
    c: true,
    d: true,
  });

  assert.equal(result.questions[6].type, 'short_answer');
  assert.equal(result.questions[6].correctShort, '12,5');

  assert.equal(result.questions[7].type, 'short_answer');
  assert.equal(result.questions[7].correctShort, '-3');
});

test('parseAnswerKeyWorkbook supports Vietnamese Đúng/Sai variants and surfaces warnings on invalid rows', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { 'Câu số': 1, 'Đáp án đúng': 'A', 'Điểm': 1 },
      { 'Câu số': 2, 'Đáp án đúng': 'Z', 'Điểm': 1 }, // invalid
    ]),
    '1_Trac_Nghiem'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      {
        'Câu số': 3,
        'Ý a': 'Đúng',
        'Ý b': 'Sai',
        'Ý c': 'D',
        'Ý d': '0',
        'Điểm': 2,
      },
    ]),
    '2_Dung_Sai'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { 'Câu số': 4, 'Đáp án': '12345', 'Điểm': 1 }, // > 4 chars -> warns & truncates
    ]),
    '3_Tra_Loi_Ngan'
  );

  const result = parseAnswerKeyWorkbook(wb);
  assert.equal(result.questions.length, 3);
  assert.equal(result.questions[1].type, 'true_false');
  assert.deepEqual(result.questions[1].correctTrueFalse, {
    a: true,
    b: false,
    c: true,
    d: false,
  });
  assert.equal(result.questions[2].correctShort, '1234');
  assert.equal(result.warnings.length, 2);
});
