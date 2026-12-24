import * as XLSX from 'xlsx';
import type {
  ChoiceOption,
  ExamQuestion,
  TrueFalseKey,
  TrueFalseMap,
} from '../types';
import {
  CHOICE_OPTIONS,
  createSafeId,
  sanitizeShortAnswerInput,
  TRUE_FALSE_KEYS,
} from './quizLogic';

export const TEMPLATE_SHEET_NAMES = {
  choice: '1_Trac_Nghiem',
  trueFalse: '2_Dung_Sai',
  shortAnswer: '3_Tra_Loi_Ngan',
} as const;

export interface ExcelImportSummary {
  questions: ExamQuestion[];
  counts: {
    choice: number;
    trueFalse: number;
    shortAnswer: number;
  };
  warnings: string[];
}

export function buildAnswerKeyTemplateWorkbook(
  existingQuestions?: ExamQuestion[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Trắc nghiệm chọn đáp án (1 đáp án A/B/C/D hoặc nhiều đáp án A,C)
  const choiceRows: Array<Record<string, string | number>> =
    existingQuestions && existingQuestions.length > 0
      ? existingQuestions
          .filter(
            (q) => q.type === 'single_choice' || q.type === 'multi_choice'
          )
          .map((q) => ({
            'Câu số': q.number,
            'Đáp án đúng (A/B/C/D hoặc A,C)':
              q.type === 'multi_choice'
                ? (q.correctMulti ?? []).join(', ')
                : (q.correctSingle ?? 'A'),
            'Điểm': q.points,
            'Ghi chú': q.note ?? '',
          }))
      : [
          {
            'Câu số': 1,
            'Đáp án đúng (A/B/C/D hoặc A,C)': 'B',
            'Điểm': 0.5,
            'Ghi chú': 'Ví dụ câu chọn 1 đáp án đúng',
          },
          {
            'Câu số': 2,
            'Đáp án đúng (A/B/C/D hoặc A,C)': 'C',
            'Điểm': 0.5,
            'Ghi chú': '',
          },
          {
            'Câu số': 3,
            'Đáp án đúng (A/B/C/D hoặc A,C)': 'A',
            'Điểm': 0.5,
            'Ghi chú': '',
          },
          {
            'Câu số': 4,
            'Đáp án đúng (A/B/C/D hoặc A,C)': 'A, C',
            'Điểm': 1,
            'Ghi chú': 'Ví dụ câu chọn nhiều đáp án (ngăn cách bằng dấu phẩy)',
          },
        ];

  if (choiceRows.length === 0) {
    choiceRows.push({
      'Câu số': 1,
      'Đáp án đúng (A/B/C/D hoặc A,C)': 'A',
      'Điểm': 0.5,
      'Ghi chú': 'Nhập A, B, C, D hoặc nhiều đáp án như A, C',
    });
  }

  // Sheet 2: Đúng - Sai (4 ý a, b, c, d)
  const tfRows: Array<Record<string, string | number>> =
    existingQuestions && existingQuestions.length > 0
      ? existingQuestions
          .filter((q) => q.type === 'true_false')
          .map((q) => ({
            'Câu số': q.number,
            'Ý a (Đ/S)': q.correctTrueFalse?.a ? 'Đ' : 'S',
            'Ý b (Đ/S)': q.correctTrueFalse?.b ? 'Đ' : 'S',
            'Ý c (Đ/S)': q.correctTrueFalse?.c ? 'Đ' : 'S',
            'Ý d (Đ/S)': q.correctTrueFalse?.d ? 'Đ' : 'S',
            'Điểm': q.points,
            'Ghi chú': q.note ?? '',
          }))
      : [
          {
            'Câu số': 5,
            'Ý a (Đ/S)': 'Đ',
            'Ý b (Đ/S)': 'S',
            'Ý c (Đ/S)': 'Đ',
            'Ý d (Đ/S)': 'Đ',
            'Điểm': 1,
            'Ghi chú': 'Nhập Đ (Đúng) hoặc S (Sai) cho từng ý',
          },
          {
            'Câu số': 6,
            'Ý a (Đ/S)': 'S',
            'Ý b (Đ/S)': 'Đ',
            'Ý c (Đ/S)': 'Đ',
            'Ý d (Đ/S)': 'S',
            'Điểm': 1,
            'Ghi chú': '',
          },
        ];

  if (tfRows.length === 0) {
    tfRows.push({
      'Câu số': 5,
      'Ý a (Đ/S)': 'Đ',
      'Ý b (Đ/S)': 'S',
      'Ý c (Đ/S)': 'Đ',
      'Ý d (Đ/S)': 'S',
      'Điểm': 1,
      'Ghi chú': 'Nhập Đ hoặc S cho 4 ý a, b, c, d',
    });
  }

  // Sheet 3: Trả lời ngắn (tối đa 4 ký tự)
  const shortRows: Array<Record<string, string | number>> =
    existingQuestions && existingQuestions.length > 0
      ? existingQuestions
          .filter((q) => q.type === 'short_answer')
          .map((q) => ({
            'Câu số': q.number,
            'Đáp án (tối đa 4 ký tự)': q.correctShort ?? '',
            'Điểm': q.points,
            'Ghi chú': q.note ?? '',
          }))
      : [
          {
            'Câu số': 7,
            'Đáp án (tối đa 4 ký tự)': '12,5',
            'Điểm': 1,
            'Ghi chú': 'Tối đa 4 ký tự (số, dấu -, dấu , hoặc .)',
          },
          {
            'Câu số': 8,
            'Đáp án (tối đa 4 ký tự)': '-3',
            'Điểm': 1,
            'Ghi chú': '',
          },
        ];

  if (shortRows.length === 0) {
    shortRows.push({
      'Câu số': 7,
      'Đáp án (tối đa 4 ký tự)': '12,5',
      'Điểm': 1,
      'Ghi chú': 'Tối đa 4 ký tự',
    });
  }

  const wsChoice = XLSX.utils.json_to_sheet(choiceRows);
  wsChoice['!cols'] = [{ wch: 10 }, { wch: 30 }, { wch: 10 }, { wch: 42 }];

  const wsTf = XLSX.utils.json_to_sheet(tfRows);
  wsTf['!cols'] = [
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 36 },
  ];

  const wsShort = XLSX.utils.json_to_sheet(shortRows);
  wsShort['!cols'] = [{ wch: 10 }, { wch: 24 }, { wch: 10 }, { wch: 40 }];

  XLSX.utils.book_append_sheet(wb, wsChoice, TEMPLATE_SHEET_NAMES.choice);
  XLSX.utils.book_append_sheet(wb, wsTf, TEMPLATE_SHEET_NAMES.trueFalse);
  XLSX.utils.book_append_sheet(wb, wsShort, TEMPLATE_SHEET_NAMES.shortAnswer);

  return wb;
}

export function downloadAnswerKeyTemplate(
  existingQuestions?: ExamQuestion[]
): void {
  const wb = buildAnswerKeyTemplateWorkbook(existingQuestions);
  XLSX.writeFile(wb, 'Mau_Nap_Dap_An_ClassExam_3Sheet.xlsx');
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseTrueFalseCell(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  const s = normalizeHeaderKey(String(raw ?? ''));
  if (!s) return null;
  if (['d', 'dung', 'true', 't', '1', 'x', 'yes', 'y'].includes(s)) return true;
  if (['s', 'sai', 'false', 'f', '0', 'no', 'n'].includes(s)) return false;
  return null;
}

function parsePointsCell(raw: unknown, fallback: number): number {
  const cleaned = String(raw ?? '').trim().replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(10, Math.round(num * 100) / 100);
}

function parseQuestionNumberCell(raw: unknown, fallback: number): number {
  const match = String(raw ?? '').match(/\d+/);
  if (!match) return fallback;
  const num = Number(match[0]);
  return Number.isFinite(num) && num >= 1 ? num : fallback;
}

function findCellValue(
  row: Record<string, unknown>,
  matchers: Array<(normalizedKey: string) => boolean>
): unknown {
  const entries = Object.entries(row);
  for (const matcher of matchers) {
    for (const [k, v] of entries) {
      if (matcher(normalizeHeaderKey(k))) {
        return v;
      }
    }
  }
  return undefined;
}

function resolveSheetName(
  sheetNames: string[],
  kind: 'choice' | 'trueFalse' | 'shortAnswer'
): string | null {
  const normalized = sheetNames.map((name) => ({
    raw: name,
    norm: normalizeHeaderKey(name),
  }));

  if (kind === 'choice') {
    const matched = normalized.find(
      (s) =>
        s.norm.includes('trac nghiem') ||
        s.norm.includes('chon') ||
        s.norm.startsWith('1 ') ||
        s.norm === '1'
    );
    return matched?.raw ?? sheetNames[0] ?? null;
  }

  if (kind === 'trueFalse') {
    const matched = normalized.find(
      (s) =>
        s.norm.includes('dung sai') ||
        s.norm.includes('true false') ||
        s.norm.startsWith('2 ') ||
        s.norm === '2'
    );
    return matched?.raw ?? sheetNames[1] ?? null;
  }

  const matched = normalized.find(
    (s) =>
      s.norm.includes('tra loi ngan') ||
      s.norm.includes('ngan') ||
      s.norm.includes('short') ||
      s.norm.startsWith('3 ') ||
      s.norm === '3'
  );
  return matched?.raw ?? sheetNames[2] ?? null;
}

export function parseAnswerKeyWorkbook(
  wb: XLSX.WorkBook
): ExcelImportSummary {
  const warnings: string[] = [];
  const parsed: Array<ExamQuestion & { _order: number }> = [];
  let seq = 0;

  const choiceSheetName = resolveSheetName(wb.SheetNames, 'choice');
  const tfSheetName = resolveSheetName(wb.SheetNames, 'trueFalse');
  const shortSheetName = resolveSheetName(wb.SheetNames, 'shortAnswer');

  let choiceCount = 0;
  let tfCount = 0;
  let shortCount = 0;

  // 1. Parse Choice Sheet
  if (choiceSheetName && wb.Sheets[choiceSheetName]) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[choiceSheetName],
      { defval: '' }
    );
    rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const rawAns = findCellValue(row, [
        (k) => k.includes('dap an'),
        (k) => k.includes('answer'),
      ]);
      const rawNum = findCellValue(row, [
        (k) => k.includes('cau'),
        (k) => k === 'stt' || k === 'so',
      ]);
      const rawPts = findCellValue(row, [
        (k) => k.includes('diem'),
        (k) => k.includes('point'),
      ]);
      const rawNote = findCellValue(row, [
        (k) => k.includes('ghi chu'),
        (k) => k.includes('note'),
      ]);

      const ansStr = String(rawAns ?? '').trim().toUpperCase();
      if (!ansStr && !String(rawNum ?? '').trim()) return; // Empty row

      const tokens = ansStr
        .split(/[\s,;\/|]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const validLetters: ChoiceOption[] = [];
      const invalidTokens: string[] = [];

      for (const token of tokens) {
        if (CHOICE_OPTIONS.includes(token as ChoiceOption)) {
          if (!validLetters.includes(token as ChoiceOption)) {
            validLetters.push(token as ChoiceOption);
          }
        } else if (
          token.length > 1 &&
          token.split('').every((ch) => CHOICE_OPTIONS.includes(ch as ChoiceOption))
        ) {
          for (const ch of token.split('')) {
            if (!validLetters.includes(ch as ChoiceOption)) {
              validLetters.push(ch as ChoiceOption);
            }
          }
        } else {
          invalidTokens.push(token);
        }
      }

      if (validLetters.length === 0 || invalidTokens.length > 0) {
        warnings.push(
          `Sheet ${choiceSheetName} (dòng ${rowNum}): Đáp án "${ansStr}" không hợp lệ (chỉ chấp nhận A, B, C, D).`
        );
        return;
      }

      validLetters.sort();
      seq += 1;
      const number = parseQuestionNumberCell(rawNum, seq);
      const points = parsePointsCell(rawPts, 0.5);
      const note = String(rawNote ?? '').trim().slice(0, 80);

      if (validLetters.length === 1) {
        parsed.push({
          id: createSafeId(`q${number}`),
          number,
          type: 'single_choice',
          points,
          correctSingle: validLetters[0],
          note: note || undefined,
          _order: seq,
        });
      } else {
        parsed.push({
          id: createSafeId(`q${number}`),
          number,
          type: 'multi_choice',
          points,
          correctMulti: validLetters,
          note: note || undefined,
          _order: seq,
        });
      }
      choiceCount += 1;
    });
  }

  // 2. Parse True/False Sheet (4 sub-items a, b, c, d)
  if (
    tfSheetName &&
    tfSheetName !== choiceSheetName &&
    wb.Sheets[tfSheetName]
  ) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[tfSheetName],
      { defval: '' }
    );
    rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const rawNum = findCellValue(row, [
        (k) => k.includes('cau'),
        (k) => k === 'stt' || k === 'so',
      ]);
      const rawPts = findCellValue(row, [
        (k) => k.includes('diem'),
        (k) => k.includes('point'),
      ]);
      const rawNote = findCellValue(row, [
        (k) => k.includes('ghi chu'),
        (k) => k.includes('note'),
      ]);

      const tfValues: Partial<TrueFalseMap> = {};
      let anyFilled = false;
      let missingKeys: string[] = [];

      for (const subKey of TRUE_FALSE_KEYS) {
        const cell = findCellValue(row, [
          (k) => k === subKey || k.startsWith(`y ${subKey}`) || k.startsWith(`${subKey} `),
        ]);
        if (String(cell ?? '').trim() !== '') {
          anyFilled = true;
        }
        const parsedBool = parseTrueFalseCell(cell);
        if (parsedBool === null) {
          missingKeys.push(subKey);
        } else {
          tfValues[subKey as TrueFalseKey] = parsedBool;
        }
      }

      if (!anyFilled && !String(rawNum ?? '').trim()) return; // Empty row

      if (missingKeys.length > 0) {
        warnings.push(
          `Sheet ${tfSheetName} (dòng ${rowNum}): Chưa điền hợp lệ Đ/S cho ý ${missingKeys.join(', ')}.`
        );
        return;
      }

      seq += 1;
      const number = parseQuestionNumberCell(rawNum, seq);
      const points = parsePointsCell(rawPts, 1);
      const note = String(rawNote ?? '').trim().slice(0, 80);

      parsed.push({
        id: createSafeId(`q${number}`),
        number,
        type: 'true_false',
        points,
        correctTrueFalse: tfValues as TrueFalseMap,
        note: note || undefined,
        _order: seq,
      });
      tfCount += 1;
    });
  }

  // 3. Parse Short Answer Sheet (max 4 characters)
  if (
    shortSheetName &&
    shortSheetName !== choiceSheetName &&
    shortSheetName !== tfSheetName &&
    wb.Sheets[shortSheetName]
  ) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[shortSheetName],
      { defval: '' }
    );
    rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const rawAns = findCellValue(row, [
        (k) => k.includes('dap an'),
        (k) => k.includes('tra loi'),
        (k) => k.includes('answer'),
      ]);
      const rawNum = findCellValue(row, [
        (k) => k.includes('cau'),
        (k) => k === 'stt' || k === 'so',
      ]);
      const rawPts = findCellValue(row, [
        (k) => k.includes('diem'),
        (k) => k.includes('point'),
      ]);
      const rawNote = findCellValue(row, [
        (k) => k.includes('ghi chu'),
        (k) => k.includes('note'),
      ]);

      const rawText = String(rawAns ?? '').trim();
      if (!rawText && !String(rawNum ?? '').trim()) return; // Empty row

      if (!rawText) {
        warnings.push(
          `Sheet ${shortSheetName} (dòng ${rowNum}): Thiếu đáp án trả lời ngắn.`
        );
        return;
      }

      const cleanedFull = rawText.replace(/[^0-9A-Za-z.,\-]/g, '').toUpperCase();
      if (cleanedFull.length === 0) {
        warnings.push(
          `Sheet ${shortSheetName} (dòng ${rowNum}): Đáp án "${rawText}" chứa ký tự không hợp lệ.`
        );
        return;
      }
      if (cleanedFull.length > 4) {
        warnings.push(
          `Sheet ${shortSheetName} (dòng ${rowNum}): Đáp án "${rawText}" vượt quá 4 ký tự (đã cắt còn "${cleanedFull.slice(0, 4)}").`
        );
      }

      const finalShort = sanitizeShortAnswerInput(cleanedFull);
      seq += 1;
      const number = parseQuestionNumberCell(rawNum, seq);
      const points = parsePointsCell(rawPts, 1);
      const note = String(rawNote ?? '').trim().slice(0, 80);

      parsed.push({
        id: createSafeId(`q${number}`),
        number,
        type: 'short_answer',
        points,
        correctShort: finalShort,
        note: note || undefined,
        _order: seq,
      });
      shortCount += 1;
    });
  }

  // Sort by question number then sheet order, cap at 100, and normalize numbering
  const sorted = parsed
    .sort((a, b) => a.number - b.number || a._order - b._order)
    .slice(0, 100)
    .map(({ _order: _ignored, ...q }, idx) => ({
      ...q,
      number: idx + 1,
    }));

  if (parsed.length > 100) {
    warnings.push('Mỗi đề hỗ trợ tối đa 100 câu hỏi; các câu sau câu 100 đã được lược bỏ.');
  }

  return {
    questions: sorted,
    counts: {
      choice: choiceCount,
      trueFalse: tfCount,
      shortAnswer: shortCount,
    },
    warnings,
  };
}

export async function parseAnswerKeyExcelFile(
  file: File
): Promise<ExcelImportSummary> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  return parseAnswerKeyWorkbook(wb);
}
