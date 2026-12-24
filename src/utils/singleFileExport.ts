import type {
  Exam,
  QuizSession,
  StudentSubmission,
  TeacherAccount,
} from '../types';

export interface WorkspaceSnapshot {
  teachers: TeacherAccount[];
  exams: Exam[];
  sessions: QuizSession[];
  submissions: StudentSubmission[];
}

export const INITIAL_STATE_ELEMENT_ID = 'classexam-initial-state';

function triggerHtmlDownload(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeJsonForInlineHtml(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function injectInitialStateIntoHtml(
  html: string,
  snapshot: WorkspaceSnapshot
): string {
  const safeJson = escapeJsonForInlineHtml(snapshot);
  const stateTag = `<script id="${INITIAL_STATE_ELEMENT_ID}" type="application/json">${safeJson}</script>`;

  // Replace any existing embedded state tag
  const existingPattern = new RegExp(
    `<script\\b[^>]*id=["']${INITIAL_STATE_ELEMENT_ID}["'][^>]*>[\\s\\S]*?<\\/script>`,
    'i'
  );
  if (existingPattern.test(html)) {
    return html.replace(existingPattern, () => stateTag);
  }

  // Insert right before the main inlined app bundle (or before </body>)
  const bundleIdx = html.indexOf('<script data-classexam-bundle="true">');
  if (bundleIdx !== -1) {
    return `${html.slice(0, bundleIdx)}${stateTag}\n${html.slice(bundleIdx)}`;
  }

  const bodyCloseIdx = html.lastIndexOf('</body>');
  if (bodyCloseIdx !== -1) {
    return `${html.slice(0, bodyCloseIdx)}${stateTag}\n${html.slice(bodyCloseIdx)}`;
  }
  return `${html}\n${stateTag}`;
}

function serializeCurrentSingleFileDocument(
  snapshot: WorkspaceSnapshot
): string | null {
  const inlineScripts = Array.from(
    document.querySelectorAll<HTMLScriptElement>('script')
  ).filter(
    (s) =>
      !s.src &&
      s.id !== INITIAL_STATE_ELEMENT_ID &&
      (s.dataset.classexamBundle === 'true' ||
        (s.textContent?.length ?? 0) > 50_000)
  );
  if (inlineScripts.length === 0) return null;

  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const rootEl = clone.querySelector('#root');
  if (rootEl) {
    rootEl.innerHTML = '';
  }

  // Remove any stale embedded state script in the clone before injecting fresh state
  const oldState = clone.querySelector(`#${INITIAL_STATE_ELEMENT_ID}`);
  if (oldState) {
    oldState.remove();
  }

  const rawDoc = `<!doctype html>\n${clone.outerHTML}`;
  return injectInitialStateIntoHtml(rawDoc, snapshot);
}

function isValidStandaloneBundle(html: string): boolean {
  return (
    html.includes('<div id="root">') &&
    (html.includes('data-classexam-bundle="true"') || html.length > 100_000)
  );
}

export function readEmbeddedWorkspaceSnapshot(): WorkspaceSnapshot | null {
  try {
    const el = document.getElementById(INITIAL_STATE_ELEMENT_ID);
    if (!el || !el.textContent) return null;
    const parsed = JSON.parse(el.textContent) as Partial<WorkspaceSnapshot>;
    if (
      Array.isArray(parsed.teachers) &&
      Array.isArray(parsed.exams) &&
      Array.isArray(parsed.sessions) &&
      Array.isArray(parsed.submissions)
    ) {
      return {
        teachers: parsed.teachers,
        exams: parsed.exams,
        sessions: parsed.sessions,
        submissions: parsed.submissions,
      };
    }
  } catch {
    // Ignore malformed embedded state
  }
  return null;
}

export async function downloadStandaloneHtmlFile(
  snapshot: WorkspaceSnapshot
): Promise<{ ok: boolean; error?: string }> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `ClassExam_1File_${dateStamp}.html`;

  // 1. If already running from the compiled single-file HTML bundle, export it directly
  const inlineSelf = serializeCurrentSingleFileDocument(snapshot);
  if (inlineSelf) {
    triggerHtmlDownload(inlineSelf, filename);
    return { ok: true };
  }

  // 2. Fetch the full compiled single-file ClassExam.html bundle (relative + root paths)
  const candidateUrls = ['./ClassExam.html', '/ClassExam.html'];
  for (const url of candidateUrls) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) continue;
      const html = await response.text();
      if (isValidStandaloneBundle(html)) {
        const hydrated = injectInitialStateIntoHtml(html, snapshot);
        triggerHtmlDownload(hydrated, filename);
        return { ok: true };
      }
    } catch {
      // Try next candidate URL
    }
  }

  return {
    ok: false,
    error:
      'Không tải được bản HTML hoàn chỉnh (ClassExam.html). Vui lòng tải lại trang rồi thử lại.',
  };
}
