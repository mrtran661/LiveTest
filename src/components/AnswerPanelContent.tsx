import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Send,
  Trophy,
} from 'lucide-react';
import { useRef } from 'react';
import type {
  ChoiceOption,
  ExamQuestion,
  StudentAnswer,
  TrueFalseKey,
} from '../types';
import {
  CHOICE_OPTIONS,
  formatCorrectKeySummary,
  formatDuration,
  gradeQuestion,
  QUESTION_TYPE_LABELS,
  sanitizeShortAnswerInput,
  TRUE_FALSE_KEYS,
} from '../utils/quizLogic';

export interface SubmittedExamSummary {
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  elapsedSeconds: number;
}

interface AnswerPanelContentProps {
  activeQuestion: ExamQuestion | undefined;
  activeQuestionIndex: number;
  totalQuestions: number;
  answers: Record<string, StudentAnswer>;
  answeredCount: number;
  submittedResult: SubmittedExamSummary | null;
  studentJoined: boolean;
  isQrStudentMode: boolean;
  onUpdateAnswer: (
    questionId: string,
    updater: (prev?: StudentAnswer) => StudentAnswer
  ) => void;
  onAnswerCompleted?: () => void;
  onPrevQuestion: () => void;
  onNextQuestion: () => void;
  onSubmitOrPromptJoin: () => void;
  onGoToResults: () => void;
  onCloseMobileDrawer?: () => void;
  inputIdPrefix: string;
}

export function AnswerPanelContent({
  activeQuestion,
  activeQuestionIndex,
  totalQuestions,
  answers,
  answeredCount,
  submittedResult,
  studentJoined,
  isQrStudentMode,
  onUpdateAnswer,
  onAnswerCompleted,
  onPrevQuestion,
  onNextQuestion,
  onSubmitOrPromptJoin,
  onGoToResults,
  onCloseMobileDrawer,
  inputIdPrefix,
}: AnswerPanelContentProps) {
  const shortSlotRefs = useRef<Array<HTMLInputElement | null>>([]);

  return (
    <>
      {/* Active Question Answer Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {submittedResult && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Đã nộp bài thành công
              </div>
              <span className="font-mono tabular-nums text-lg font-bold text-emerald-900">
                {submittedResult.score}/{submittedResult.maxScore}đ
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-emerald-800">
              <span>
                Đúng hoàn toàn:{' '}
                <strong className="font-mono tabular-nums">
                  {submittedResult.correctCount}/{submittedResult.totalQuestions}
                </strong>{' '}
                câu
              </span>
              <span>
                Thời gian:{' '}
                <strong className="font-mono tabular-nums">
                  {formatDuration(submittedResult.elapsedSeconds)}
                </strong>
              </span>
            </div>
            {!isQrStudentMode && (
              <button
                type="button"
                onClick={onGoToResults}
                className="w-full mt-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                Xem bảng xếp hạng kết quả
              </button>
            )}
          </div>
        )}

        {activeQuestion ? (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Câu {activeQuestion.number}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {QUESTION_TYPE_LABELS[activeQuestion.type]}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 whitespace-nowrap">
                {activeQuestion.points} điểm
              </span>
            </div>

            {/* Format 1: Single Choice A-D */}
            {activeQuestion.type === 'single_choice' && (
              <div className="grid grid-cols-2 gap-2.5">
                {CHOICE_OPTIONS.map((opt) => {
                  const selected = answers[activeQuestion.id]?.single === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(submittedResult)}
                      aria-pressed={selected}
                      onClick={() => {
                        onUpdateAnswer(activeQuestion.id, () => ({
                          single: opt,
                        }));
                        onAnswerCompleted?.();
                      }}
                      className={`min-h-[52px] py-3.5 px-4 rounded-xl border text-left flex items-center justify-between transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-800 border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40'
                      }`}
                    >
                      <span className="text-base font-mono font-bold">{opt}</span>
                      {selected && <Check className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Format 2: Multiple Choice (Select multiple A-D) */}
            {activeQuestion.type === 'multi_choice' && (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600">
                  Chọn tất cả các phương án đúng cho câu hỏi này:
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {CHOICE_OPTIONS.map((opt) => {
                    const current = answers[activeQuestion.id]?.multi ?? [];
                    const selected = current.includes(opt);
                    const toggle = () => {
                      const next: ChoiceOption[] = selected
                        ? current.filter((c) => c !== opt)
                        : [...current, opt].sort();
                      onUpdateAnswer(activeQuestion.id, () => ({
                        multi: next,
                      }));
                    };
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(submittedResult)}
                        aria-pressed={selected}
                        onClick={toggle}
                        className={`min-h-[52px] py-3.5 px-4 rounded-xl border text-left flex items-center justify-between transition-colors ${
                          selected
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40'
                        }`}
                      >
                        <span className="text-base font-mono font-bold">{opt}</span>
                        <span className="text-xs whitespace-nowrap">
                          {selected ? 'Đã chọn' : 'Chọn'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {onCloseMobileDrawer && !submittedResult && (
                  <button
                    type="button"
                    onClick={onCloseMobileDrawer}
                    className="w-full min-h-[44px] mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Xác nhận &amp; tiếp tục đọc đề
                  </button>
                )}
              </div>
            )}

            {/* Format 3: True / False (4 statements a, b, c, d) */}
            {activeQuestion.type === 'true_false' && (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600">
                  Đánh dấu Đúng hoặc Sai cho từng mệnh đề a, b, c, d:
                </p>
                {TRUE_FALSE_KEYS.map((subKey: TrueFalseKey) => {
                  const val = answers[activeQuestion.id]?.trueFalse?.[subKey];
                  const handlePickTrueFalse = (choice: boolean) => {
                    const nextTf = {
                      ...(answers[activeQuestion.id]?.trueFalse ?? {}),
                      [subKey]: choice,
                    };
                    onUpdateAnswer(activeQuestion.id, () => ({
                      trueFalse: nextTf,
                    }));
                    if (
                      TRUE_FALSE_KEYS.every(
                        (k) => typeof nextTf[k] === 'boolean'
                      )
                    ) {
                      onAnswerCompleted?.();
                    }
                  };
                  return (
                    <div
                      key={subKey}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <span className="text-sm font-semibold text-slate-900">
                        Ý {subKey})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={Boolean(submittedResult)}
                          aria-pressed={val === true}
                          aria-label={`Ý ${subKey} Đúng`}
                          onClick={() => handlePickTrueFalse(true)}
                          className={`min-h-[44px] min-w-[64px] px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            val === true
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-500'
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(submittedResult)}
                          aria-pressed={val === false}
                          aria-label={`Ý ${subKey} Sai`}
                          onClick={() => handlePickTrueFalse(false)}
                          className={`min-h-[44px] min-w-[56px] px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            val === false
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-rose-500'
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Format 4: Short Answer (4 characters) */}
            {activeQuestion.type === 'short_answer' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Nhập đáp án ngắn tối đa 4 ký tự (chữ số, dấu{' '}
                  <span className="font-mono">-</span>,{' '}
                  <span className="font-mono">,</span> hoặc{' '}
                  <span className="font-mono">.</span>):
                </p>

                {/* 4-Slot Segmented OMR Boxes */}
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const currentVal = answers[activeQuestion.id]?.short ?? '';
                    const char = currentVal[slotIdx] ?? '';
                    return (
                      <input
                        key={slotIdx}
                        ref={(el) => {
                          shortSlotRefs.current[slotIdx] = el;
                        }}
                        type="text"
                        inputMode="text"
                        disabled={Boolean(submittedResult)}
                        aria-label={`Ký tự thứ ${slotIdx + 1} của câu ${activeQuestion.number}`}
                        maxLength={1}
                        value={char}
                        onChange={(e) => {
                          const ch = sanitizeShortAnswerInput(
                            e.target.value
                          ).slice(-1);
                          const padded = currentVal.padEnd(4, ' ').split('');
                          padded[slotIdx] = ch || ' ';
                          const nextStr = sanitizeShortAnswerInput(
                            padded.join('').trimEnd()
                          );
                          onUpdateAnswer(activeQuestion.id, () => ({
                            short: nextStr,
                          }));
                          if (ch && slotIdx < 3) {
                            shortSlotRefs.current[slotIdx + 1]?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !char && slotIdx > 0) {
                            shortSlotRefs.current[slotIdx - 1]?.focus();
                          }
                          if (e.key === 'Enter' && currentVal.trim().length > 0) {
                            onAnswerCompleted?.();
                          }
                        }}
                        className="h-14 text-center text-xl font-mono font-bold uppercase bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor={`${inputIdPrefix}-short-answer-direct`}
                    className="block text-xs text-slate-500 mb-1"
                  >
                    Hoặc gõ trực tiếp (tối đa 4 ký tự):
                  </label>
                  <input
                    id={`${inputIdPrefix}-short-answer-direct`}
                    type="text"
                    disabled={Boolean(submittedResult)}
                    maxLength={4}
                    value={answers[activeQuestion.id]?.short ?? ''}
                    onChange={(e) =>
                      onUpdateAnswer(activeQuestion.id, () => ({
                        short: sanitizeShortAnswerInput(e.target.value),
                      }))
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        (answers[activeQuestion.id]?.short ?? '').trim().length > 0
                      ) {
                        onAnswerCompleted?.();
                      }
                    }}
                    placeholder="Ví dụ: 12,5 hoặc -3"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono font-semibold tracking-wider uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                {onCloseMobileDrawer && !submittedResult && (
                  <button
                    type="button"
                    onClick={onCloseMobileDrawer}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Xác nhận &amp; tiếp tục đọc đề
                  </button>
                )}
              </div>
            )}

            {/* Per-question official key review after submission */}
            {submittedResult && (
              <div className="pt-3 border-t border-slate-200 text-xs space-y-1">
                <div className="text-slate-600">
                  Đáp án chuẩn:{' '}
                  <strong className="font-mono text-slate-900">
                    {formatCorrectKeySummary(activeQuestion)}
                  </strong>
                </div>
                <div className="text-slate-600">
                  Điểm câu này:{' '}
                  <strong className="font-mono tabular-nums text-blue-700">
                    {gradeQuestion(activeQuestion, answers[activeQuestion.id]).earned}/
                    {activeQuestion.points}
                  </strong>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Đề thi chưa có câu hỏi nào.</p>
        )}
      </div>

      {/* Footer Prev/Next + Submit */}
      <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50/70 shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={activeQuestionIndex <= 0}
            onClick={onPrevQuestion}
            className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            Câu trước
          </button>

          {onCloseMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Xem đề
            </button>
          ) : (
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {activeQuestionIndex + 1} / {totalQuestions}
            </span>
          )}

          <button
            type="button"
            disabled={activeQuestionIndex >= totalQuestions - 1}
            onClick={onNextQuestion}
            className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg whitespace-nowrap"
          >
            Câu tiếp
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!submittedResult && (
          <button
            type="button"
            onClick={onSubmitOrPromptJoin}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {studentJoined
              ? `Nộp bài (${answeredCount}/${totalQuestions} câu)`
              : 'Nhập tên học sinh & Nộp bài'}
          </button>
        )}
      </div>
    </>
  );
}
