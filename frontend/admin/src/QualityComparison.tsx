import React, { useId, useRef, useState } from 'react';
import {Badge, Button} from './AdminModuleControls';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import type {
  QualityComparisonProps,
  QualityPreviewInput,
  QualityPreviewResult,
  QualityPreviewRow,
  QualitySample,
} from './quality-contracts';
import './quality-comparison.css';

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
    if (isBusy) {
      return;
    }
    invalidateInFlight();
    setTitle(SYNTHETIC_SAMPLE_TITLE);
    setSamplesText(SYNTHETIC_SAMPLE_LINES);
    setLimitInput(DEFAULT_LIMIT);
    setTabState({ signature: '', tab: 'form' });
  };

  const executePreview = () => {
    if (isBusy) {
      return;
    }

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
        if (!mountedRef.current) {
          return;
        }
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
        if (!mountedRef.current) {
          return;
        }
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
        if (!mountedRef.current) {
          return;
        }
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
    if (nextTab === 'result' && !canSelectResultTab) {
      return;
    }
    setTabState({
      signature: currentSignature,
      tab: nextTab,
    });
    if (focusElement) {
      if (nextTab === 'form') {
        formTabRef.current?.focus();
      } else {
        resultTabRef.current?.focus();
      }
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
      if (canSelectResultTab) {
        selectTab('result', true);
      } else {
        selectTab('form', true);
      }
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
      className="bt-quality-comparison"
      aria-label="So sánh cách chọn bình luận"
    >
      <header className="bt-qc-header">
        <div className="bt-qc-header-top">
          <h2 className="bt-qc-title">So sánh cách chọn bình luận</h2>
          <span className="bt-qc-revision-tag">Phiên bản cấu hình #{revision}</span>
        </div>
        <p className="bt-qc-disclaimer">
          Điểm ưu tiên hỗ trợ chọn bằng chứng; kết quả đang dùng quy tắc chưa được kiểm định.
        </p>
      </header>

      <div
        className="bt-qc-tabs"
        role="tablist"
        aria-label="Chế độ xem so sánh chất lượng"
        onKeyDown={handleTabKeyDown}
      >
        <Button
          ref={formTabRef}
          id={formTabId}
          type="button"
          role="tab"
          className="bt-qc-tab"
          aria-selected={activeTab === 'form'}
          aria-controls={formPanelId}
          tabIndex={activeTab === 'form' ? 0 : -1}
          onClick={() => selectTab('form')}
        >
          Mẫu thử
        </Button>
        <Button
          ref={resultTabRef}
          id={resultTabId}
          type="button"
          role="tab"
          className="bt-qc-tab"
          aria-selected={activeTab === 'result'}
          aria-controls={resultPanelId}
          tabIndex={activeTab === 'result' ? 0 : -1}
          disabled={!canSelectResultTab}
          onClick={() => selectTab('result')}
        >
          <span>Kết quả</span>
        </Button>
      </div>

      {isBusy && (
        <div className="bt-qc-status-live" role="status" aria-live="polite">
          Đang xử lý so sánh bình luận với cấu hình thử nghiệm...
        </div>
      )}

      {activeError !== null && (
        <div className="bt-qc-alert" role="alert">
          <p className="bt-qc-alert-text">{activeError}</p>
          <Button
            type="button"
            variant="outline"
            color="neutral"
            size="sm"
            className="bt-qc-secondary-btn"
            disabled={isBusy}
            onClick={executePreview}
          >
            Thử lại
          </Button>
        </div>
      )}

      <div
        id={formPanelId}
        role="tabpanel"
        aria-labelledby={formTabId}
        hidden={activeTab !== 'form'}
      >
        <form className="bt-qc-form" onSubmit={handleSubmit} noValidate>
          <div className="bt-qc-field">
            <div className="bt-qc-field-row">
              <label htmlFor={titleInputId} className="bt-qc-label">
                Bối cảnh bài viết
              </label>
              <span className="bt-qc-hint">
                {title.length}/{MAX_TITLE_LENGTH} ký tự
              </span>
            </div>
            <Input
              id={titleInputId}
              type="text"
              className="bt-qc-input"
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              disabled={isBusy}
              onChange={handleTitleChange}
              placeholder="Nhập tiêu đề hoặc tóm tắt bối cảnh bài viết..."
            />
          </div>

          <div className="bt-qc-field">
            <div className="bt-qc-field-row">
              <label htmlFor={samplesTextareaId} className="bt-qc-label">
                Bình luận mẫu (mỗi dòng một bình luận)
              </label>
              <span className="bt-qc-hint">
                {nonEmptyCount}/{MAX_NONEMPTY_LINES} dòng · {samplesText.length}/{MAX_TOTAL_CHARS} ký tự
              </span>
            </div>
            <Textarea
              id={samplesTextareaId}
              className="bt-qc-textarea"
              value={samplesText}
              disabled={isBusy}
              onChange={handleSamplesChange}
              placeholder="Nhập mỗi dòng một bình luận mẫu để kiểm thử quy tắc chọn..."
              rows={6}
            />
          </div>

          <div className="bt-qc-field">
            <label htmlFor={limitInputId} className="bt-qc-label">
              Giới hạn số bình luận được chọn (1–50)
            </label>
            <Input
              id={limitInputId}
              type="number"
              className="bt-qc-input bt-qc-input-limit"
              min={MIN_LIMIT}
              max={MAX_LIMIT}
              step={1}
              value={limitInput}
              disabled={isBusy}
              onChange={handleLimitChange}
            />
          </div>

          <div className="bt-qc-actions">
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="md"
              className="bt-qc-secondary-btn"
              disabled={isBusy}
              onClick={handleLoadSyntheticSample}
            >
              Nạp mẫu minh họa
            </Button>

            <div className="bt-qc-actions-right">
              <Button
                type="submit"
                variant="solid"
                color="accent"
                size="md"
                className="bt-qc-submit-btn"
                disabled={isBusy}
              >
                Xem so sánh
              </Button>
            </div>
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
          <div className="bt-qc-result-panel">
            <div className="bt-qc-summary-strip" aria-label="Tóm tắt số lượng so sánh">
              <div className="bt-qc-summary-item">
                <span className="bt-qc-summary-label">Tổng quan sát</span>
                <span className="bt-qc-summary-value">{activeResult.observed}</span>
              </div>
              <div className="bt-qc-summary-item">
                <span className="bt-qc-summary-label">Chọn trước</span>
                <span className="bt-qc-summary-value">{activeResult.selectedBefore}</span>
              </div>
              <div className="bt-qc-summary-item">
                <span className="bt-qc-summary-label">Chọn sau</span>
                <span className="bt-qc-summary-value">{activeResult.selectedAfter}</span>
              </div>
              <div className="bt-qc-summary-item">
                <span className="bt-qc-summary-label">Mới đưa vào</span>
                <span className="bt-qc-summary-value">{activeResult.entered}</span>
              </div>
              <div className="bt-qc-summary-item">
                <span className="bt-qc-summary-label">Loại ra</span>
                <span className="bt-qc-summary-value">{activeResult.left}</span>
              </div>
            </div>

            <p className="bt-qc-meta-line">
              Phiên bản #{activeResult.revision} · Quy tắc chưa được kiểm định · Mã hiện tại:{' '}
              {activeResult.currentHash || '—'} · Mã thử nghiệm: {activeResult.candidateHash || '—'}
            </p>

            {activeResult.rows.length === 0 ? (
              <div className="bt-qc-empty">
                <span>Không có dòng bình luận nào trong kết quả trả về.</span>
                <Button
                  type="button"
                  variant="outline"
                  color="neutral"
                  size="sm"
                  className="bt-qc-secondary-btn"
                  disabled={isBusy}
                  onClick={executePreview}
                >
                  Thử lại
                </Button>
              </div>
            ) : (
              <div className="bt-qc-table-scroll">
                <Table className="bt-qc-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col" className="bt-qc-col-comment">
                        Bình luận nguồn
                      </TableHead>
                      <TableHead scope="col">Vai trò ghi nhận</TableHead>
                      <TableHead scope="col">Trước (Điểm / Hạng)</TableHead>
                      <TableHead scope="col">Trạng thái trước</TableHead>
                      <TableHead scope="col">Sau (Điểm / Hạng)</TableHead>
                      <TableHead scope="col">Trạng thái sau</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeResult.rows.map((row) => {
                      const transitionLabel = getSelectionTransitionLabel(row);
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="bt-qc-col-comment">
                            <div className="bt-qc-comment-header">
                              <span className="bt-qc-comment-id">{row.id}</span>
                              {!row.contextComplete && (
                                <span className="bt-qc-context-missing">
                                  Thiếu bối cảnh
                                </span>
                              )}
                            </div>
                            <p className="bt-qc-comment-text">{row.text}</p>
                          </TableCell>
                          <TableCell>
                            <div className="bt-qc-roles-list">
                              {Array.isArray(row.roles) && row.roles.length > 0 ? (
                                row.roles.map((role, roleIdx) => (
                                  <Badge
                                    key={`${row.id}-role-${roleIdx}-${role}`}
                                    size="xs"
                                    color="secondary"
                                    shape="pill"
                                  >
                                    {formatRoleLabel(String(role))}
                                  </Badge>
                                ))
                              ) : (
                                <span className="bt-qc-metric-sub">Chưa gắn vai trò</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="bt-qc-metric-cell">
                            <span>Điểm: {row.beforePriority}</span>
                            <span className="bt-qc-metric-sub">Hạng #{row.beforeRank}</span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              size="xs"
                              color={row.beforeSelected ? 'primary' : 'tertiary'}
                              shape="pill"
                            >
                              {row.beforeSelected ? 'Được chọn' : 'Không chọn'}
                            </Badge>
                          </TableCell>
                          <TableCell className="bt-qc-metric-cell">
                            <span>Điểm: {row.afterPriority}</span>
                            <span className="bt-qc-metric-sub">Hạng #{row.afterRank}</span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              size="xs"
                              color={row.afterSelected ? 'accent' : 'tertiary'}
                              shape="pill"
                            >
                              {row.afterSelected ? 'Được chọn' : 'Không chọn'}
                            </Badge>
                            <span className="bt-qc-metric-sub">{transitionLabel}</span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        ) : (
          <div className="bt-qc-empty">
            <span>Chưa có kết quả so sánh cho mẫu thử hiện tại.</span>
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="sm"
              className="bt-qc-secondary-btn"
              disabled={isBusy}
              onClick={executePreview}
            >
              Thử lại
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
