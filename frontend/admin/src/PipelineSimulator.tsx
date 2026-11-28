import React, { useId, useRef, useState } from 'react';
import { Play as IconPlay, Sparkles as IconSparkles } from 'lucide-react';
import type {
  PipelinePreviewInput,
  PipelinePreviewResult,
  PipelinePreviewRow,
} from './configuration-contracts';
import { V95HexBadge } from './V95HexBadge';

export interface PipelineSimulatorProps {
  revision: number;
  values: Record<string, unknown>;
  busy: boolean;
  onPreview: (input: PipelinePreviewInput) => Promise<PipelinePreviewResult>;
}

const DEFAULT_POST_TITLE = 'Đánh giá dịch vụ giao hàng và chăm sóc khách hàng Brand X';
const DEFAULT_BRAND_FOCUS = 'Brand X';
const DEFAULT_SAMPLE_LINES = [
  'chấm hóng .',
  'tag 3 bạn nhận quà 888 @minh @lan @nam',
  'Đóng gói đẹp nhưng giao hàng trễ 5 ngày, gọi hotline không ai bắt máy.',
  'Sản phẩm tuyệt vời, rất hài lòng, sẽ tiếp tục ủng hộ!',
  'Ứng dụng cập nhật xong bị văng liên tục lúc thanh toán, trừ tiền nhưng không lên đơn.',
].join('\n');

const SENTIMENT_LABELS: Record<string, { label: string; cls: string }> = {
  Negative: { label: 'Tiêu cực', cls: 'kt-badge-destructive' },
  Positive: { label: 'Tích cực', cls: 'kt-badge-success' },
  Mixed: { label: 'Khen / Chê đan xen', cls: 'kt-badge-warning' },
  Neutral: { label: 'Trung tính', cls: 'kt-badge-secondary' },
  Skipped: { label: 'Đã lọc bỏ', cls: 'kt-badge-secondary' },
};

function renderSentimentBadge(row: PipelinePreviewRow) {
  const meta = SENTIMENT_LABELS[row.sentiment] ?? {
    label: row.sentiment || 'Chưa xác định',
    cls: 'kt-badge-secondary',
  };
  return (
    <span data-slot="badge" className={`kt-badge kt-badge-xs kt-badge-outline ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

/* Metronic v9.5.0 Demo 10 5-Layer Pre-AI Funnel Live Simulator (ZERO <img> & ZERO <details>) */
export function PipelineSimulator(props: PipelineSimulatorProps) {
  const { revision, values, busy, onPreview } = props;
  const baseId = useId();
  const [postTitle, setPostTitle] = useState(DEFAULT_POST_TITLE);
  const [brandFocus, setBrandFocus] = useState(DEFAULT_BRAND_FOCUS);
  const [samplesText, setSamplesText] = useState(DEFAULT_SAMPLE_LINES);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PipelinePreviewResult | null>(null);
  const seqRef = useRef(0);

  const nonEmptyLines = samplesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const isBusy = busy || running;

  const handleLoadPreset = () => {
    if (isBusy) return;
    setPostTitle(DEFAULT_POST_TITLE);
    setBrandFocus(DEFAULT_BRAND_FOCUS);
    setSamplesText(DEFAULT_SAMPLE_LINES);
    setError('');
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError('');
    if (nonEmptyLines.length < 1 || nonEmptyLines.length > 50) {
      setError('Cần nhập từ 1 đến 50 dòng bình luận mẫu khác rỗng để mô phỏng phễu lọc.');
      return;
    }
    const tooLongIdx = nonEmptyLines.findIndex((line) => line.length > 2000);
    if (tooLongIdx >= 0) {
      setError(`Bình luận dòng #${tooLongIdx + 1} vượt quá giới hạn 2.000 ký tự.`);
      return;
    }

    const reqId = ++seqRef.current;
    setRunning(true);
    try {
      const payload: PipelinePreviewInput = {
        values,
        brandFocus: brandFocus.trim() || null,
        postTitle: postTitle.trim() || 'Thảo luận thương hiệu mẫu',
        samples: nonEmptyLines.map((text, idx) => ({
          id: `s${idx + 1}`,
          text,
          parentId: 'post',
        })),
      };
      const data = await onPreview(payload);
      if (seqRef.current !== reqId) return;
      setResult(data);
    } catch (err) {
      if (seqRef.current !== reqId) return;
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể chạy mô phỏng phễu lọc 5 tầng. Vui lòng thử lại.',
      );
    } finally {
      if (seqRef.current === reqId) setRunning(false);
    }
  };

  return (
    <section
      className="kt-card-content grid gap-5"
      aria-label="Mô phỏng Phễu lọc 5 tầng Pre-AI trực tiếp"
    >
      <header className="rounded-xl border border-primary bg-primary/5 p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <V95HexBadge iconClass="ki-filter-search" tone="primary" size="md" />
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h3 className="text-sm font-bold text-mono">
                Mô phỏng Phễu Lọc 5 Tầng Thời Gian Thực (Chấm ONNX thật tại chỗ)
              </h3>
              <span
                data-slot="badge"
                className="kt-badge kt-badge-xs kt-badge-outline kt-badge-success"
              >
                0 Token trả phí
              </span>
            </div>
            <p className="text-xs text-secondary-foreground mt-0.5">
              Kiểm thử ngay toàn bộ tham số đang chỉnh ở Tầng 1 → Tầng 5 trên các bình luận mẫu trước khi xuất bản.
            </p>
          </div>
        </div>
        <span
          data-slot="badge"
          className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary tabular-nums"
        >
          Phiên bản gốc #{revision}
        </span>
      </header>

      <form className="grid gap-4" onSubmit={handleRunSimulation} noValidate>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 grid gap-1.5">
            <label htmlFor={`${baseId}-title`} className="kt-form-label font-semibold text-mono">
              Tiêu đề bài thảo luận mẫu
            </label>
            <input
              id={`${baseId}-title`}
              type="text"
              className="kt-input"
              maxLength={300}
              disabled={isBusy}
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="Ví dụ: Đánh giá dịch vụ giao hàng Brand X"
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${baseId}-brand`} className="kt-form-label font-semibold text-mono">
              Thương hiệu trọng tâm (tùy chọn)
            </label>
            <input
              id={`${baseId}-brand`}
              type="text"
              className="kt-input"
              maxLength={120}
              disabled={isBusy}
              value={brandFocus}
              onChange={(e) => setBrandFocus(e.target.value)}
              placeholder="Ví dụ: Brand X"
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label htmlFor={`${baseId}-samples`} className="kt-form-label font-semibold text-mono">
              Bình luận thử nghiệm (mỗi dòng một câu, 1–50 dòng)
            </label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {nonEmptyLines.length}/50 bình luận
            </span>
          </div>
          <textarea
            id={`${baseId}-samples`}
            rows={6}
            className="kt-textarea p-3"
            disabled={isBusy}
            value={samplesText}
            onChange={(e) => setSamplesText(e.target.value)}
            placeholder="Mỗi dòng một bình luận tiếng Việt hoặc tiếng Anh..."
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs font-medium text-red-800 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-border">
          <button
            type="button"
            className="kt-btn kt-btn-outline"
            disabled={isBusy}
            onClick={handleLoadPreset}
          >
            <IconSparkles size={14} aria-hidden />
            <span>Nạp bộ mẫu 5 tầng tiếng Việt</span>
          </button>
          <button type="submit" className="kt-btn kt-btn-primary" disabled={isBusy}>
            <IconPlay size={14} aria-hidden />
            <span>{running ? 'Đang chấm ONNX & mô phỏng...' : 'Chạy mô phỏng 5 tầng trực tiếp'}</span>
          </button>
        </div>
      </form>

      {result && (
        <div className="grid gap-4 pt-2 border-t border-border">
          <div
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3"
            aria-label="Tóm tắt phễu lọc 5 tầng"
          >
            {[
              ['Tổng mẫu', result.summary.totalSamples, 'text-mono'],
              ['Qua Tầng 1', result.summary.passedLayer1Hygiene, 'text-primary'],
              ['Lọc nhiễu', result.summary.filteredNoise, 'text-secondary-foreground'],
              ['Chấm ONNX', result.summary.scoredByLocalOnnx, 'text-mono'],
              ['Chọn gửi AI', result.summary.selectedForAi, 'text-green-600'],
              ['Bỏ qua khen (0 token)', result.summary.skippedPurePraise, 'text-yellow-600'],
            ].map(([label, val, tone]) => (
              <div
                key={String(label)}
                className="border border-dashed border-input rounded-lg px-3 py-2.5 bg-muted/30"
              >
                <div className={`text-xl font-bold tabular-nums ${tone}`}>{val}</div>
                <div className="text-xs text-secondary-foreground">{label}</div>
              </div>
            ))}
          </div>

          <div className="kt-scrollable-x-auto rounded-xl border border-border">
            <table className="kt-table table-auto kt-table-border w-full">
              <thead>
                <tr className="bg-accent/60">
                  <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                    Bình luận mẫu
                  </th>
                  <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                    Tầng 1 · Lọc nhiễu
                  </th>
                  <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                    Tầng 4 · Cảm xúc ONNX
                  </th>
                  <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                    Tầng 5 · Điểm ưu tiên &amp; Cổng AI
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((row) => {
                  const skippedL1 = row.layer1Decision === 'SkipAnalysis';
                  return (
                    <tr key={row.id}>
                      <td className="py-3 px-4 min-w-[240px]">
                        <div className="font-mono text-xs font-semibold text-muted-foreground mb-0.5">
                          {row.id}
                        </div>
                        <p className="text-sm text-foreground">{row.preview}</p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="grid gap-1 justify-items-start">
                          <span
                            data-slot="badge"
                            className={`kt-badge kt-badge-xs kt-badge-outline ${
                              skippedL1 ? 'kt-badge-secondary' : 'kt-badge-success'
                            }`}
                          >
                            {skippedL1 ? 'Loại nhiễu' : 'Đạt Tầng 1'}
                          </span>
                          {row.layer1Reasons?.length > 0 && (
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {row.layer1Reasons.join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderSentimentBadge(row)}
                          {row.confidence != null && (
                            <span className="text-xs text-secondary-foreground tabular-nums">
                              {Math.round(row.confidence * 100)}%
                            </span>
                          )}
                          {row.clauseMixed && (
                            <span
                              data-slot="badge"
                              className="kt-badge kt-badge-xs kt-badge-outline kt-badge-warning"
                            >
                              Tách mệnh đề Mixed
                            </span>
                          )}
                          {row.needsReview && (
                            <span
                              data-slot="badge"
                              className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary"
                            >
                              Cần rà soát
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="grid gap-1 justify-items-start">
                          <span className="text-xs font-bold text-mono tabular-nums">
                            Ưu tiên: {row.priority}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <span
                              data-slot="badge"
                              className={`kt-badge kt-badge-xs kt-badge-outline ${
                                row.selectedForSynthesis ? 'kt-badge-primary' : 'kt-badge-secondary'
                              }`}
                            >
                              {row.selectedForSynthesis ? 'Đưa vào tổng hợp AI' : 'Không chọn'}
                            </span>
                            {row.skippedPaidExtraction && (
                              <span
                                data-slot="badge"
                                className="kt-badge kt-badge-xs kt-badge-outline kt-badge-success"
                              >
                                Bỏ qua LLM (Thuần khen)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
