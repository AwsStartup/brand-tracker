import React, { useId, useRef, useState } from 'react';
import { Sparkles as IconSparkles } from 'lucide-react';
import type {
  QualityComparisonProps,
  QualityPreviewInput,
  QualityPreviewResult,
  QualityPreviewRow,
  QualitySample,
} from './quality-contracts';

const MAX_TITLE_LENGTH = 300;
const MAX_TOTAL_CHARS = 50000;
const MAX_LINE_CHARS = 2000;
const MAX_NONEMPTY_LINES = 100;
const MIN_LIMIT = 1;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = '10';

const SYNTHETIC_SAMPLE_TITLE =
  '[Mẫu minh họa] Chi phí AWS tăng đột biến ở cụm dịch vụ đồng bộ dữ liệu';

const SYNTHETIC_SAMPLE_LINES = [
  '[Mẫu giả lập - Phàn nàn chi phí AWS] Hóa đơn NAT Gateway và CloudWatch Logs tháng này tăng gấp 3 lần dù lưu lượng không đổi, đội vận hành đang chịu áp lực lớn.',
  '[Mẫu giả lập - Giải pháp] Chuyển kết nối S3/DynamoDB sang Gateway VPC Endpoint và giới hạn thời gian lưu log 14 ngày giúp giảm ngay 45% chi phí truyền tải.',
  '[Mẫu giả lập - Phản biện] Tuy nhiên nếu giảm mức ghi log ở dịch vụ thanh toán xuống quá thấp thì khi xảy ra lỗi timeout liên vùng sẽ thiếu dữ liệu điều tra.',
  '[Mẫu giả lập - Đồng tình ngắn] Đồng ý, bên mình cũng gặp đúng tình huống này tuần trước.',
].join('\n');

const ROLE_LABELS: Record<string, string> = {
  pain: 'Vấn đề / Bất cập',
  experience: 'Trải nghiệm thực tế',
  solution: 'Giải pháp',
  counterpoint: 'Ý kiến phản biện',
  question: 'Câu hỏi',
  speculation: 'Suy đoán',
  figurative: 'Ẩn dụ / Hình tượng',
  quoted: 'Trích dẫn',
  agreement: 'Đồng tình',
  'external-reference': 'Tham chiếu ngoài',
};

function formatRoleLabel(role: string): string {
  const normalized = role.trim().replace(/-candidate$|-context-required$|-unverified$/g, '');
  if (Object.prototype.hasOwnProperty.call(ROLE_LABELS, normalized)) {
    return ROLE_LABELS[normalized];
  }
  return normalized ? `Vai trò khác (${normalized})` : 'Vai trò chưa xác định';
}

function canonicalizeValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(canonicalizeValue);
  }
  if (val !== null && typeof val === 'object') {
    const record = val as Record<string, unknown>;
    const sortedKeys = Object.keys(record).sort();
    const out: Record<string, unknown> = {};
    for (const key of sortedKeys) {
      out[key] = canonicalizeValue(record[key]);
    }
    return out;
  }
  return val;
}

function serializeValues(values: Record<string, unknown>): string {
  try {
    return JSON.stringify(canonicalizeValue(values ?? {}));
  } catch {
    return String(values);
  }
}

interface ParsedFormResult {
  ok: true;
  title: string;
  samples: QualitySample[];
  limit: number;
}

interface ParsedFormError {
  ok: false;
  message: string;
}

function validateAndBuildSamples(
  rawTitle: string,
  rawSamplesText: string,
  rawLimit: string,
): ParsedFormResult | ParsedFormError {
  const trimmedTitle = rawTitle.trim();
  if (trimmedTitle.length < 1) {
    return {
      ok: false,
      message: 'Vui lòng nhập bối cảnh bài viết (từ 1 đến 300 ký tự).',
    };
  }
  if (rawTitle.length > MAX_TITLE_LENGTH || trimmedTitle.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      message: `Bối cảnh bài viết không được vượt quá ${MAX_TITLE_LENGTH} ký tự.`,
    };
  }

  if (rawSamplesText.length > MAX_TOTAL_CHARS) {
    return {
      ok: false,
      message: `Tổng độ dài bình luận mẫu không được vượt quá ${MAX_TOTAL_CHARS} ký tự.`,
    };
  }

  const rawLines = rawSamplesText.split(/\r?\n/);
  const nonEmptyLines: string[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const trimmedLine = line.trim();
    if (trimmedLine.length === 0) {
      continue;
    }
    if (line.length > MAX_LINE_CHARS || trimmedLine.length > MAX_LINE_CHARS) {
      return {
        ok: false,
        message: `Dòng bình luận thứ ${nonEmptyLines.length + 1} vượt quá giới hạn ${MAX_LINE_CHARS} ký tự.`,
      };
    }
    nonEmptyLines.push(trimmedLine);
  }

  if (nonEmptyLines.length < 1) {
    return {
      ok: false,
      message: 'Vui lòng nhập ít nhất 1 dòng bình luận mẫu khác rỗng.',
    };
  }

  if (nonEmptyLines.length > MAX_NONEMPTY_LINES) {
    return {
      ok: false,
      message: `Số lượng bình luận mẫu tối đa là ${MAX_NONEMPTY_LINES} dòng khác rỗng.`,
    };
  }

  const parsedLimit = Number(rawLimit.trim());
  if (
    rawLimit.trim() === '' ||
    !Number.isInteger(parsedLimit) ||
    parsedLimit < MIN_LIMIT ||
    parsedLimit > MAX_LIMIT
  ) {
    return {
      ok: false,
      message: `Giới hạn chọn phải là số nguyên từ ${MIN_LIMIT} đến ${MAX_LIMIT}.`,
    };
  }

  const samples: QualitySample[] = nonEmptyLines.map((text, index) => ({
    id: `c${index + 1}`,
    text,
    parentId: 'post',
    likes: null,
    author: null,
  }));

  return {
    ok: true,
    title: trimmedTitle,
    samples,
    limit: parsedLimit,
  };
}

function getSelectionTransitionLabel(row: QualityPreviewRow): string {
  if (!row.beforeSelected && row.afterSelected) {
    return 'Mới đưa vào';
  }
  if (row.beforeSelected && !row.afterSelected) {
    return 'Loại ra';
  }
  if (row.beforeSelected && row.afterSelected) {
    return 'Giữ chọn';
  }
  return 'Không chọn';
}

/* Metronic v9.5.0 Demo 10 Quality Comparison Panel (ZERO <img> & ZERO <details>) */
export function QualityComparison(props: QualityComparisonProps) {
  const { revision, values, busy, onPreview } = props;
  const baseId = useId();

  const [title, setTitle] = useState<string>('');
  const [samplesText, setSamplesText] = useState<string>('');
  const [limitInput, setLimitInput] = useState<string>(DEFAULT_LIMIT);

  const valuesSignature = serializeValues(values);
  const currentSignature = `${revision}::${valuesSignature}::${title}::${samplesText}::${limitInput}`;

  const [pendingState, setPendingState] = useState<{
    signature: string;
    reqId: number;
  } | null>(null);

  const [resultState, setResultState] = useState<{
    signature: string;
    data: QualityPreviewResult;
  } | null>(null);

  const [errorState, setErrorState] = useState<{
    signature: string;
    message: string;
  } | null>(null);

  const [tabState, setTabState] = useState<{
    signature: string;
    tab: 'form' | 'result';
  }>({
    signature: '',
    tab: 'form',
  });

  const mountedRef = useRef<boolean>(false);
  const requestSeqRef = useRef<number>(0);
  const latestSignatureRef = useRef<string>(currentSignature);
  latestSignatureRef.current = currentSignature;

  const formTabRef = useRef<HTMLButtonElement | null>(null);
  const resultTabRef = useRef<HTMLButtonElement | null>(null);

  const handleRootRef = (node: HTMLElement | null) => {
    mountedRef.current = node !== null;
  };

  const activeResult =
    resultState !== null && resultState.signature === currentSignature
      ? resultState.data
      : null;

  const activeError =
    errorState !== null && errorState.signature === currentSignature
      ? errorState.message
      : null;

  const isOwnPending =
    pendingState !== null && pendingState.signature === currentSignature;

  const isBusy = Boolean(busy || isOwnPending);

  const canSelectResultTab = activeResult !== null;
  const activeTab: 'form' | 'result' =
    canSelectResultTab &&
    tabState.signature === currentSignature &&
    tabState.tab === 'result'
      ? 'result'
      : 'form';

  const invalidateInFlight = () => {
    requestSeqRef.current += 1;
    setPendingState(null);
    setResultState(null);
    setErrorState(null);
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    invalidateInFlight();
    setTitle(e.target.value);
  };

  const handleSamplesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    invalidateInFlight();
    setSamplesText(e.target.value);
  };

  const handleLimitChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    invalidateInFlight();
    setLimitInput(e.target.value);
  };

  const handleLoadSyntheticSample = () => {
    if (isBusy) return;
    invalidateInFlight();
    setTitle(SYNTHETIC_SAMPLE_TITLE);
    setSamplesText(SYNTHETIC_SAMPLE_LINES);
    setLimitInput(DEFAULT_LIMIT);
    setTabState({ signature: '', tab: 'form' });
  };

  const executePreview = () => {
    if (isBusy) return;

    const reqSignature = currentSignature;
    const validation = validateAndBuildSamples(title, samplesText, limitInput);
    if (!validation.ok) {
      setResultState(null);
      setErrorState({
        signature: reqSignature,
        message: validation.message,
      });
      setTabState({
        signature: reqSignature,
        tab: 'form',
      });
      return;
    }

    const reqId = requestSeqRef.current + 1;
    requestSeqRef.current = reqId;

    setErrorState(null);
    setResultState(null);
    setPendingState({
      signature: reqSignature,
      reqId,
    });

    const payload: QualityPreviewInput = {
      expectedRevision: revision,
      values,
      title: validation.title,
      samples: validation.samples,
      limit: validation.limit,
    };

    let previewPromise: Promise<QualityPreviewResult>;
    try {
      previewPromise = Promise.resolve(onPreview(payload));
    } catch (syncErr: unknown) {
      previewPromise = Promise.reject(syncErr);
    }

    previewPromise
      .then((res) => {
        if (!mountedRef.current) return;
        if (
          requestSeqRef.current !== reqId ||
          latestSignatureRef.current !== reqSignature
        ) {
          return;
        }
        setResultState({
          signature: reqSignature,
          data: res,
        });
        setErrorState(null);
        setTabState({
          signature: reqSignature,
          tab: 'result',
        });
      })
      .catch((err: unknown) => {
        if (!mountedRef.current) return;
        if (
          requestSeqRef.current !== reqId ||
          latestSignatureRef.current !== reqSignature
        ) {
          return;
        }
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : typeof err === 'string' && err.trim().length > 0
              ? err
              : 'Không thể hoàn tất so sánh. Vui lòng kiểm tra cấu hình và thử lại.';
        setResultState(null);
        setErrorState({
          signature: reqSignature,
          message,
        });
        setTabState({
          signature: reqSignature,
          tab: 'form',
        });
      })
      .finally(() => {
        if (!mountedRef.current) return;
        if (requestSeqRef.current === reqId) {
          setPendingState(null);
        }
      });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    executePreview();
  };

  const selectTab = (nextTab: 'form' | 'result', focusElement?: boolean) => {
    if (nextTab === 'result' && !canSelectResultTab) return;
    setTabState({
      signature: currentSignature,
      tab: nextTab,
    });
    if (focusElement) {
      if (nextTab === 'form') formTabRef.current?.focus();
      else resultTabRef.current?.focus();
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (!canSelectResultTab) {
        selectTab('form', true);
        return;
      }
      const nextTab = activeTab === 'form' ? 'result' : 'form';
      selectTab(nextTab, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectTab('form', true);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectTab(canSelectResultTab ? 'result' : 'form', true);
    }
  };

  const titleInputId = `${baseId}-title`;
  const samplesTextareaId = `${baseId}-samples`;
  const limitInputId = `${baseId}-limit`;
  const formTabId = `${baseId}-tab-form`;
  const resultTabId = `${baseId}-tab-result`;
  const formPanelId = `${baseId}-panel-form`;
  const resultPanelId = `${baseId}-panel-result`;

  const nonEmptyCount = samplesText
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0).length;

  return (
    <section
      ref={handleRootRef}
      className="bt-quality-comparison kt-card-content grid gap-5"
      aria-label="So sánh cách chọn bình luận"
    >
      <header className="rounded-xl border border-border bg-muted/40 p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative size-[44px] shrink-0" aria-hidden="true">
            <svg
              className="w-full h-full stroke-primary/30 fill-primary/10"
              fill="none"
              height="48"
              viewBox="0 0 44 48"
              width="44"
            >
              <path
                d="M16 2.4641C19.7128 0.320509 24.2872 0.320508 28 2.4641L37.6506 8.0359C41.3634 10.1795 43.6506 14.141 43.6506 18.4282V29.5718C43.6506 33.859 41.3634 37.8205 37.6506 39.9641L28 45.5359C24.2872 47.6795 19.7128 47.6795 16 45.5359L6.34937 39.9641C2.63655 37.8205 0.349365 33.859 0.349365 29.5718V18.4282C0.349365 14.141 2.63655 10.1795 6.34937 8.0359L16 2.4641Z"
                fill=""
              />
              <path
                d="M16.25 2.89711C19.8081 0.842838 24.1919 0.842837 27.75 2.89711L37.4006 8.46891C40.9587 10.5232 43.1506 14.3196 43.1506 18.4282V29.5718C43.1506 33.6804 40.9587 37.4768 37.4006 39.5311L27.75 45.1029C24.1919 47.1572 19.8081 47.1572 16.25 45.1029L6.59937 39.5311C3.04125 37.4768 0.849365 33.6803 0.849365 29.5718V18.4282C0.849365 14.3196 3.04125 10.5232 6.59937 8.46891L16.25 2.89711Z"
                stroke=""
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-primary">
              <IconSparkles size={18} />
            </div>
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-mono">So sánh cách chọn bình luận</h2>
            <p className="text-xs text-secondary-foreground mt-0.5">
              Điểm ưu tiên hỗ trợ chọn bằng chứng; kết quả đang dùng quy tắc chưa được kiểm định.
            </p>
          </div>
        </div>
        <span
          data-slot="badge"
          className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary"
        >
          Phiên bản cấu hình #{revision}
        </span>
      </header>

      <div
        className="kt-tabs kt-tabs-line border-b border-border gap-5"
        role="tablist"
        aria-label="Chế độ xem so sánh chất lượng"
        onKeyDown={handleTabKeyDown}
      >
        <button
          ref={formTabRef}
          id={formTabId}
          type="button"
          role="tab"
          className={`kt-tab-toggle py-3 text-sm font-semibold cursor-pointer ${
            activeTab === 'form' ? 'active text-primary' : 'text-secondary-foreground'
          }`}
          aria-selected={activeTab === 'form'}
          aria-controls={formPanelId}
          tabIndex={activeTab === 'form' ? 0 : -1}
          onClick={() => selectTab('form')}
        >
          Mẫu thử
        </button>
        <button
          ref={resultTabRef}
          id={resultTabId}
          type="button"
          role="tab"
          className={`kt-tab-toggle py-3 text-sm font-semibold cursor-pointer ${
            activeTab === 'result' ? 'active text-primary' : 'text-secondary-foreground'
          }`}
          aria-selected={activeTab === 'result'}
          aria-controls={resultPanelId}
          tabIndex={activeTab === 'result' ? 0 : -1}
          disabled={!canSelectResultTab}
          onClick={() => selectTab('result')}
        >
          Kết quả
        </button>
      </div>

      {isBusy && (
        <div
          className="rounded-lg border border-primary/30 bg-primary/5 py-2.5 px-4 text-xs font-medium text-primary"
          role="status"
          aria-live="polite"
        >
          Đang xử lý so sánh bình luận với cấu hình thử nghiệm...
        </div>
      )}

      {activeError !== null && (
        <div
          className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3"
          role="alert"
        >
          <p className="text-sm font-medium text-red-800 dark:text-red-200">{activeError}</p>
          <button
            type="button"
            className="kt-btn kt-btn-sm kt-btn-outline bg-background"
            disabled={isBusy}
            onClick={executePreview}
          >
            Thử lại
          </button>
        </div>
      )}

      <div
        id={formPanelId}
        role="tabpanel"
        aria-labelledby={formTabId}
        hidden={activeTab !== 'form'}
      >
        <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={titleInputId} className="kt-form-label font-semibold text-mono">
                Bối cảnh bài viết
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {title.length}/{MAX_TITLE_LENGTH} ký tự
              </span>
            </div>
            <input
              id={titleInputId}
              type="text"
              className="kt-input"
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              disabled={isBusy}
              onChange={handleTitleChange}
              placeholder="Nhập tiêu đề hoặc tóm tắt bối cảnh bài viết..."
            />
          </div>

          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={samplesTextareaId} className="kt-form-label font-semibold text-mono">
                Bình luận mẫu (mỗi dòng một bình luận)
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {nonEmptyCount}/{MAX_NONEMPTY_LINES} dòng · {samplesText.length}/{MAX_TOTAL_CHARS} ký tự
              </span>
            </div>
            <textarea
              id={samplesTextareaId}
              className="kt-textarea p-3"
              value={samplesText}
              disabled={isBusy}
              onChange={handleSamplesChange}
              placeholder="Nhập mỗi dòng một bình luận mẫu để kiểm thử quy tắc chọn..."
              rows={6}
            />
          </div>

          <div className="grid gap-1.5 max-w-xs">
            <label htmlFor={limitInputId} className="kt-form-label font-semibold text-mono">
              Giới hạn số bình luận được chọn (1–50)
            </label>
            <input
              id={limitInputId}
              type="number"
              className="kt-input tabular-nums"
              min={MIN_LIMIT}
              max={MAX_LIMIT}
              step={1}
              value={limitInput}
              disabled={isBusy}
              onChange={handleLimitChange}
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-border">
            <button
              type="button"
              className="kt-btn kt-btn-outline"
              disabled={isBusy}
              onClick={handleLoadSyntheticSample}
            >
              Nạp mẫu minh họa
            </button>

            <button
              type="submit"
              className="kt-btn kt-btn-primary"
              disabled={isBusy}
            >
              Xem so sánh
            </button>
          </div>
        </form>
      </div>

      <div
        id={resultPanelId}
        role="tabpanel"
        aria-labelledby={resultTabId}
        hidden={activeTab !== 'result'}
      >
        {activeResult !== null ? (
          <div className="grid gap-4">
            <div
              className="grid grid-cols-2 sm:grid-cols-5 gap-3"
              aria-label="Tóm tắt số lượng so sánh"
            >
              {[
                ['Tổng quan sát', activeResult.observed],
                ['Chọn trước', activeResult.selectedBefore],
                ['Chọn sau', activeResult.selectedAfter],
                ['Mới đưa vào', activeResult.entered],
                ['Loại ra', activeResult.left],
              ].map(([lbl, val]) => (
                <div
                  key={String(lbl)}
                  className="border border-dashed border-input rounded-lg px-3.5 py-2.5 bg-muted/30"
                >
                  <div className="text-lg font-bold text-mono tabular-nums">{val}</div>
                  <div className="text-xs text-secondary-foreground">{lbl}</div>
                </div>
              ))}
            </div>

            <p className="text-xs text-secondary-foreground">
              Phiên bản #{activeResult.revision} · Quy tắc chưa được kiểm định · Mã hiện tại:{' '}
              {activeResult.currentHash || '—'} · Mã thử nghiệm: {activeResult.candidateHash || '—'}
            </p>

            {activeResult.rows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-input p-6 text-center grid gap-2 justify-items-center">
                <span className="text-sm text-secondary-foreground">
                  Không có dòng bình luận nào trong kết quả trả về.
                </span>
                <button
                  type="button"
                  className="kt-btn kt-btn-sm kt-btn-outline"
                  disabled={isBusy}
                  onClick={executePreview}
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <div className="kt-scrollable-x-auto rounded-xl border border-border">
                <table className="kt-table table-auto kt-table-border w-full">
                  <thead>
                    <tr className="bg-accent/60">
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Bình luận nguồn
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Vai trò ghi nhận
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Trước (Điểm / Hạng)
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Trạng thái trước
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Sau (Điểm / Hạng)
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Trạng thái sau
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeResult.rows.map((row) => {
                      const transitionLabel = getSelectionTransitionLabel(row);
                      return (
                        <tr key={row.id}>
                          <td className="py-3 px-4 min-w-[240px]">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-mono text-xs font-semibold text-mono">
                                {row.id}
                              </span>
                              {!row.contextComplete && (
                                <span className="bt-qc-context-missing text-xs font-semibold text-yellow-800 dark:text-yellow-400">
                                  Thiếu bối cảnh
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-foreground">{row.text}</p>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1.5">
                              {Array.isArray(row.roles) && row.roles.length > 0 ? (
                                row.roles.map((role, roleIdx) => (
                                  <span
                                    key={`${row.id}-role-${roleIdx}-${role}`}
                                    data-slot="badge"
                                    className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary"
                                  >
                                    {formatRoleLabel(String(role))}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-muted-foreground">Chưa gắn vai trò</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums">
                            <div className="font-semibold text-mono">Điểm: {row.beforePriority}</div>
                            <div className="text-muted-foreground">Hạng #{row.beforeRank}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              data-slot="badge"
                              className={`kt-badge kt-badge-sm kt-badge-outline ${
                                row.beforeSelected ? 'kt-badge-primary' : 'kt-badge-secondary'
                              }`}
                            >
                              {row.beforeSelected ? 'Được chọn' : 'Không chọn'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums">
                            <div className="font-semibold text-mono">Điểm: {row.afterPriority}</div>
                            <div className="text-muted-foreground">Hạng #{row.afterRank}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="grid gap-1 justify-items-start">
                              <span
                                data-slot="badge"
                                className={`kt-badge kt-badge-sm kt-badge-outline ${
                                  row.afterSelected ? 'kt-badge-success' : 'kt-badge-secondary'
                                }`}
                              >
                                {row.afterSelected ? 'Được chọn' : 'Không chọn'}
                              </span>
                              <span className="text-xs text-muted-foreground">{transitionLabel}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-input p-6 text-center grid gap-2 justify-items-center">
            <span className="text-sm text-secondary-foreground">
              Chưa có kết quả so sánh cho mẫu thử hiện tại.
            </span>
            <button
              type="button"
              className="kt-btn kt-btn-sm kt-btn-outline"
              disabled={isBusy}
              onClick={executePreview}
            >
              Thử lại
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
