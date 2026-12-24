import { ExternalLink, FileText, ZoomIn, ZoomOut } from 'lucide-react';
import { useState } from 'react';

interface PdfExamViewerProps {
  embedUrl: string;
  driveUrl?: string;
  examTitle: string;
  activeQuestionNumber?: number;
  borderless?: boolean;
}

export function PdfExamViewer({
  embedUrl,
  driveUrl,
  examTitle,
  activeQuestionNumber,
  borderless = false,
}: PdfExamViewerProps) {
  const [zoom, setZoom] = useState<number>(100);
  const isSampleMath = embedUrl === 'sample://math12';
  const isSamplePhysics = embedUrl === 'sample://physics12';
  const isSample = isSampleMath || isSamplePhysics;

  const openHref =
    driveUrl && !driveUrl.startsWith('sample://')
      ? driveUrl
      : embedUrl && !embedUrl.startsWith('sample://')
        ? embedUrl
        : undefined;

  return (
    <div
      className={`flex flex-col h-full bg-slate-100 overflow-hidden ${
        borderless ? '' : 'border border-slate-200 rounded-xl'
      }`}
    >
      {/* Document Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2.5 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <FileText className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-medium text-slate-900 truncate">
            {examTitle}
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isSample && (
            <div className="flex items-center gap-0.5 sm:gap-1 border border-slate-200 rounded-lg px-0.5 sm:px-1 py-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(80, z - 10))}
                aria-label="Thu nhỏ đề thi"
                className="p-1.5 sm:p-1 text-slate-600 hover:text-slate-900 rounded"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="text-[11px] sm:text-xs font-mono tabular-nums text-slate-700 w-9 sm:w-10 text-center">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(130, z + 10))}
                aria-label="Phóng to đề thi"
                className="p-1.5 sm:p-1 text-slate-600 hover:text-slate-900 rounded"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          {openHref && (
            <a
              href={openHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-200 rounded-lg bg-white transition-colors whitespace-nowrap"
            >
              Mở Drive
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Document Viewport */}
      <div className="flex-1 min-h-0 overflow-auto overscroll-contain">
        {isSample ? (
          <div className="p-1.5 sm:p-6 flex justify-center">
            <article
              style={{
                width: `${Math.min(100, zoom)}%`,
                maxWidth: `${Math.round(780 * (zoom / 100))}px`,
              }}
              className="bg-white border border-slate-200 shadow-sm rounded-lg p-3.5 sm:p-10 text-slate-900 space-y-5 sm:space-y-6 transition-all"
            >
              {isSampleMath ? (
                <SampleMathPaper activeQuestionNumber={activeQuestionNumber} />
              ) : (
                <SamplePhysicsPaper activeQuestionNumber={activeQuestionNumber} />
              )}
            </article>
          </div>
        ) : embedUrl ? (
          <iframe
            title={`Đề thi PDF: ${examTitle}`}
            src={embedUrl}
            className="w-full h-full min-h-[420px] lg:min-h-[560px] bg-white"
            allow="autoplay"
          />
        ) : (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center p-6 sm:p-8 text-center text-slate-500">
            <FileText className="w-8 h-8 mb-3 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">
              Chưa có đường dẫn tệp PDF cho đề thi này.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Giáo viên có thể cập nhật link Google Drive tại tab Giáo viên.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function SampleMathPaper({
  activeQuestionNumber,
}: {
  activeQuestionNumber?: number;
}) {
  const hl = (n: number) =>
    activeQuestionNumber === n
      ? 'bg-blue-50/80 ring-1 ring-blue-300 rounded-lg p-3 -mx-3 transition-colors'
      : 'py-1.5';

  return (
    <div className="space-y-6 text-sm leading-relaxed">
      <header className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 tracking-wide">
            SỞ GIÁO DỤC &amp; ĐÀO TẠO · ĐỀ ÔN TẬP TRÊN LỚP
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-1 [text-wrap:balance]">
            CHƯƠNG I: ỨNG DỤNG ĐẠO HÀM &amp; KHẢO SÁT HÀM SỐ
          </h2>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums sm:text-right whitespace-nowrap shrink-0">
          <div>Môn: Toán học 12</div>
          <div>Thời gian: 15 phút · Mã đề: 101</div>
        </div>
      </header>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-blue-800 border-b border-slate-100 pb-1">
          PHẦN I. Trắc nghiệm chọn 1 đáp án đúng (Câu 1 – Câu 3)
        </h3>

        <div className={hl(1)}>
          <p className="font-semibold text-slate-900">
            Câu 1 (1,0 điểm): Cho hàm số y = x³ − 3x² + 2. Hàm số nghịch biến trên khoảng nào dưới đây?
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-slate-700">
            <div><span className="font-semibold">A.</span> (−∞; 0)</div>
            <div><span className="font-semibold">B.</span> (0; 2)</div>
            <div><span className="font-semibold">C.</span> (2; +∞)</div>
            <div><span className="font-semibold">D.</span> (−1; 1)</div>
          </div>
        </div>

        <div className={hl(2)}>
          <p className="font-semibold text-slate-900">
            Câu 2 (1,0 điểm): Điểm cực tiểu của hàm số y = x⁴ − 2x² − 3 là giá trị nào?
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-slate-700">
            <div><span className="font-semibold">A.</span> x = 0</div>
            <div><span className="font-semibold">B.</span> x = −3</div>
            <div><span className="font-semibold">C.</span> x = ±1</div>
            <div><span className="font-semibold">D.</span> x = 2</div>
          </div>
        </div>

        <div className={hl(3)}>
          <p className="font-semibold text-slate-900">
            Câu 3 (1,0 điểm): Tiệm cận ngang của đồ thị hàm số y = (2x − 1) / (x + 3) là đường thẳng nào?
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-slate-700">
            <div><span className="font-semibold">A.</span> y = 2</div>
            <div><span className="font-semibold">B.</span> y = −3</div>
            <div><span className="font-semibold">C.</span> x = −3</div>
            <div><span className="font-semibold">D.</span> y = −1/3</div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-blue-800 border-b border-slate-100 pb-1">
          PHẦN II. Trắc nghiệm chọn nhiều đáp án đúng (Câu 4)
        </h3>
        <div className={hl(4)}>
          <p className="font-semibold text-slate-900">
            Câu 4 (1,5 điểm): Xét hàm số y = x³ − 3x + 1. Chọn TẤT CẢ các khẳng định đúng:
          </p>
          <ul className="space-y-1 mt-2 text-slate-700">
            <li><span className="font-semibold">A.</span> Hàm số đạt cực đại tại x = −1 với giá trị y = 3.</li>
            <li><span className="font-semibold">B.</span> Đồ thị hàm số có đường tiệm cận đứng x = 0.</li>
            <li><span className="font-semibold">C.</span> Tâm đối xứng của đồ thị là điểm I(0; 1).</li>
            <li><span className="font-semibold">D.</span> Hàm số đồng biến trên toàn tập số thực ℝ.</li>
          </ul>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-blue-800 border-b border-slate-100 pb-1">
          PHẦN III. Trắc nghiệm Đúng / Sai (Câu 5 – Câu 6)
        </h3>

        <div className={hl(5)}>
          <p className="font-semibold text-slate-900">
            Câu 5 (2,0 điểm): Cho hàm số y = (x + 2) / (x − 1). Xét tính Đúng/Sai của các mệnh đề sau:
          </p>
          <ul className="space-y-1 mt-2 text-slate-700">
            <li><span className="font-semibold">a)</span> Tập xác định của hàm số là D = ℝ \ &#123;1&#125;.</li>
            <li><span className="font-semibold">b)</span> Hàm số đồng biến trên từng khoảng xác định.</li>
            <li><span className="font-semibold">c)</span> Đồ thị hàm số có tiệm cận đứng x = 1 và tiệm cận ngang y = 1.</li>
            <li><span className="font-semibold">d)</span> Giao điểm hai đường tiệm cận là tâm đối xứng I(1; 1).</li>
          </ul>
        </div>

        <div className={hl(6)}>
          <p className="font-semibold text-slate-900">
            Câu 6 (1,5 điểm): Một vật chuyển động theo quy luật s(t) = −t³ + 6t² (m) với t ∈ [0; 6] (giây).
          </p>
          <ul className="space-y-1 mt-2 text-slate-700">
            <li><span className="font-semibold">a)</span> Vận tốc tức thời của vật là v(t) = −3t² + 6t.</li>
            <li><span className="font-semibold">b)</span> Vận tốc đạt giá trị lớn nhất tại thời điểm t = 2 giây.</li>
            <li><span className="font-semibold">c)</span> Giá trị vận tốc lớn nhất bằng 12 m/s.</li>
            <li><span className="font-semibold">d)</span> Gia tốc của vật luôn dương trong khoảng t ∈ (2; 6).</li>
          </ul>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-blue-800 border-b border-slate-100 pb-1">
          PHẦN IV. Trắc nghiệm Trả lời ngắn — tối đa 4 ký tự (Câu 7 – Câu 8)
        </h3>

        <div className={hl(7)}>
          <p className="font-semibold text-slate-900">
            Câu 7 (1,0 điểm): Tìm giá trị lớn nhất của hàm số f(x) = −0,5x² + 4x + 4,5 trên đoạn [0; 4].
          </p>
        </div>

        <div className={hl(8)}>
          <p className="font-semibold text-slate-900">
            Câu 8 (1,0 điểm): Cho hàm số y = (1/3)x³ + (3/2)x² − 4x + 5. Tính tổng hoành độ các điểm cực trị của hàm số.
          </p>
        </div>
      </section>
    </div>
  );
}

function SamplePhysicsPaper({
  activeQuestionNumber,
}: {
  activeQuestionNumber?: number;
}) {
  const hl = (n: number) =>
    activeQuestionNumber === n
      ? 'bg-blue-50/80 ring-1 ring-blue-300 rounded-lg p-3 -mx-3 transition-colors'
      : 'py-1.5';

  return (
    <div className="space-y-6 text-sm leading-relaxed">
      <header className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-500 tracking-wide">
            BỘ MÔN VẬT LÍ · KIỂM TRA 15 PHÚT
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-1">
            DAO ĐỘNG ĐIỀU HÒA &amp; CON LẮC LÒ XO
          </h2>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums sm:text-right">
          <div>Môn: Vật lí 12</div>
          <div>Thời gian: 15 phút · Mã đề: 204</div>
        </div>
      </header>

      <section className="space-y-4">
        <div className={hl(1)}>
          <p className="font-semibold text-slate-900">
            Câu 1 (1,5 điểm): Một vật dao động điều hòa với phương trình x = 6cos(5πt − π/3) (cm). Tần số góc ω bằng:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-slate-700">
            <div><span className="font-semibold">A.</span> 5π rad/s</div>
            <div><span className="font-semibold">B.</span> 6 rad/s</div>
            <div><span className="font-semibold">C.</span> −π/3 rad/s</div>
            <div><span className="font-semibold">D.</span> 2,5 rad/s</div>
          </div>
        </div>

        <div className={hl(2)}>
          <p className="font-semibold text-slate-900">
            Câu 2 (1,5 điểm): Tại t = 0, vật ở biên âm x = −A thì pha ban đầu φ bằng:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-slate-700">
            <div><span className="font-semibold">A.</span> 0 rad</div>
            <div><span className="font-semibold">B.</span> π/2 rad</div>
            <div><span className="font-semibold">C.</span> −π/2 rad</div>
            <div><span className="font-semibold">D.</span> π rad</div>
          </div>
        </div>

        <div className={hl(3)}>
          <p className="font-semibold text-slate-900">
            Câu 3 (2,0 điểm — Nhiều đáp án đúng): Chọn các đại lượng biến thiên điều hòa CÙNG tần số góc ω với li độ x:
          </p>
          <ul className="space-y-1 mt-2 text-slate-700">
            <li><span className="font-semibold">A.</span> Động năng của vật.</li>
            <li><span className="font-semibold">B.</span> Vận tốc tức thời v.</li>
            <li><span className="font-semibold">C.</span> Thế năng đàn hồi.</li>
            <li><span className="font-semibold">D.</span> Gia tốc tức thời a.</li>
          </ul>
        </div>

        <div className={hl(4)}>
          <p className="font-semibold text-slate-900">
            Câu 4 (2,5 điểm — Đúng/Sai): Con lắc lò xo có k = 100 N/m, m = 0,4 kg dao động điều hòa với A = 4 cm.
          </p>
          <ul className="space-y-1 mt-2 text-slate-700">
            <li><span className="font-semibold">a)</span> Tần số góc ω = √(k/m) = 5√10 rad/s.</li>
            <li><span className="font-semibold">b)</span> Cơ năng toàn phần bằng 0,08 J.</li>
            <li><span className="font-semibold">c)</span> Lực kéo về cực đại bằng 40 N.</li>
            <li><span className="font-semibold">d)</span> Tại vị trí cân bằng, tốc độ của vật đạt cực đại.</li>
          </ul>
        </div>

        <div className={hl(5)}>
          <p className="font-semibold text-slate-900">
            Câu 5 (2,5 điểm — Trả lời ngắn 4 ký tự): Một vật dao động với tần số góc ω = 5π rad/s. Tính chu kì T (đơn vị giây).
          </p>
        </div>
      </section>
    </div>
  );
}
