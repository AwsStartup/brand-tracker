import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import {Badge, Button, IconButton, Tooltip} from './AdminModuleControls';
import {Columns3 as IconColumns, Info as IconInfoCircle, RefreshCw as IconRefresh, Settings as IconSettings, TriangleAlert as IconAlertTriangle} from 'lucide-react';
import {Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import type {
  RecoveryCounts,
  RecoveryOperationsProps,
} from './recovery-contracts';
import './recovery-operations.css';

type CountKey = keyof RecoveryCounts;

interface StatusColumnDef {
  key: CountKey;
  label: string;
  shortHint: string;
  isPrimary: boolean;
}

const SUMMARY_CARDS: ReadonlyArray<{
  key: CountKey;
  label: string;
  note: string;
  attentionWhenPositive?: boolean;
}> = [
  {
    key: 'total',
    label: 'Tổng phiên',
    note: 'Tổng phiên thu thập hiện đang lưu',
  },
  {
    key: 'running',
    label: 'Đang xử lý',
    note: 'Phiên đang giữ quyền thực thi',
  },
  {
    key: 'deferred',
    label: 'Đang hẹn lại',
    note: 'Phiên tạm hoãn chờ lượt kế tiếp',
  },
  {
    key: 'due',
    label: 'Đến hạn xét lại',
    note: 'Đủ điều kiện đưa vào diện kiểm tra',
    attentionWhenPositive: true,
  },
  {
    key: 'expiredLease',
    label: 'Mất quyền xử lý cũ',
    note: 'Hết hạn phiên giữ quyền cũ, chờ xét lại',
    attentionWhenPositive: true,
  },
  {
    key: 'unconfirmed',
    label: 'Chưa rõ tiến trình',
    note: 'Chưa ghi nhận xác nhận tiến trình cuối',
    attentionWhenPositive: true,
  },
];

const ALL_STATUS_COLUMNS: ReadonlyArray<StatusColumnDef> = [
  {
    key: 'total',
    label: 'Tổng phiên',
    shortHint: 'Tổng số phiên ghi nhận của nguồn',
    isPrimary: true,
  },
  {
    key: 'queued',
    label: 'Đang chờ',
    shortHint: 'Phiên đang xếp hàng chờ xử lý',
    isPrimary: false,
  },
  {
    key: 'running',
    label: 'Đang xử lý',
    shortHint: 'Phiên đang thực thi',
    isPrimary: true,
  },
  {
    key: 'deferred',
    label: 'Đang hẹn lại',
    shortHint: 'Phiên đang hẹn xét lại sau',
    isPrimary: true,
  },
  {
    key: 'due',
    label: 'Đến hạn xét lại',
    shortHint: 'Phiên đủ điều kiện xét lại (còn phụ thuộc cấp phép/ngân sách)',
    isPrimary: true,
  },
  {
    key: 'expiredLease',
    label: 'Mất quyền xử lý cũ',
    shortHint: 'Phiên hết hạn giữ quyền xử lý cũ, đủ điều kiện xét lại',
    isPrimary: true,
  },
  {
    key: 'unconfirmed',
    label: 'Chưa rõ tiến trình',
    shortHint: 'Phiên chưa xác nhận trạng thái tiến trình',
    isPrimary: true,
  },
  {
    key: 'partial',
    label: 'Lưu một phần',
    shortHint: 'Đã lưu dữ liệu thu thập một phần (không phải toàn bộ bình luận)',
    isPrimary: false,
  },
  {
    key: 'failed',
    label: 'Thất bại',
    shortHint: 'Phiên dừng do lỗi sau các lần thử',
    isPrimary: false,
  },
  {
    key: 'complete',
    label: 'Hoàn tất',
    shortHint: 'Phiên đã hoàn thành chu kỳ thu thập',
    isPrimary: false,
  },
  {
    key: 'cancelled',
    label: 'Đã hủy',
    shortHint: 'Phiên đã bị hủy theo lệnh hoặc chính sách',
    isPrimary: false,
  },
  {
    key: 'other',
    label: 'Khác',
    shortHint: 'Trạng thái phân loại khác',
    isPrimary: false,
  },
];

const KNOWN_SOURCE_LABELS: Readonly<Record<string, string>> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  reddit: 'Reddit',
  threads: 'Threads',
  hackernews: 'Hacker News',
  'reddit-archive': 'Reddit Archive',
};

function isValidSafeCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function formatCountValue(value: unknown): {
  text: string;
  isMissing: boolean;
  numericValue: number | null;
} {
  if (!isValidSafeCount(value)) {
    return {
      text: 'Chưa ghi nhận',
      isMissing: true,
      numericValue: null,
    };
  }
  return {
    text: value.toLocaleString('vi-VN'),
    isMissing: false,
    numericValue: value,
  };
}

function formatTimestampVi(asOfUtc: unknown): {
  text: string;
  isoAttr?: string;
  isMissing: boolean;
} {
  if (typeof asOfUtc !== 'string') {
    return { text: 'Chưa ghi nhận', isMissing: true };
  }
  const trimmed = asOfUtc.trim();
  if (!trimmed || /^\d+$/.test(trimmed)) {
    return { text: 'Chưa ghi nhận', isMissing: true };
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) {
    return { text: 'Chưa ghi nhận', isMissing: true };
  }
  try {
    const date = new Date(parsedMs);
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return {
      text: `${formatter.format(date)} (Asia/Ho_Chi_Minh)`,
      isoAttr: date.toISOString(),
      isMissing: false,
    };
  } catch {
    return { text: 'Chưa ghi nhận', isMissing: true };
  }
}

function resolveSourceLabel(rawSource: unknown): {
  displayName: string;
  rawSlug: string | null;
} {
  if (typeof rawSource !== 'string') {
    return { displayName: 'Nguồn chưa xác định', rawSlug: null };
  }
  const trimmed = rawSource.trim();
  if (!trimmed) {
    return { displayName: 'Nguồn chưa xác định', rawSlug: null };
  }
  const normalized = trimmed.toLowerCase();
  const mapped = Object.hasOwn(KNOWN_SOURCE_LABELS, normalized) ? KNOWN_SOURCE_LABELS[normalized] : undefined;
  if (mapped) {
    return { displayName: mapped, rawSlug: normalized };
  }
  return { displayName: trimmed, rawSlug: null };
}

function isTotalsAllZero(totals: RecoveryCounts | undefined | null): boolean {
  return totals?.total === 0;
}

export function RecoveryOperations(
  props: RecoveryOperationsProps,
): React.JSX.Element {
  const { snapshot, theme, busy, error, onRefresh, onConfigure } = props;

  const headingId = useId();
  const policyHeadingId = useId();
  const tableHeadingId = useId();
  const guidelinesHeadingId = useId();

  const panelRef = useRef<HTMLElement | null>(null);
  const refreshButtonRef = useRef<HTMLButtonElement | null>(null);
  const retryButtonRef = useRef<HTMLButtonElement | null>(null);
  const focusReturnTargetRef = useRef<'refresh' | 'retry' | null>(null);
  const userMovedFocusWhileBusyRef = useRef<boolean>(false);
  const prevBusyRef = useRef<boolean>(Boolean(busy));

  const [isRefreshPending, setIsRefreshPending] = useState<boolean>(false);
  const [localRefreshError, setLocalRefreshError] = useState<string>('');
  const [showAllColumns, setShowAllColumns] = useState<boolean>(true);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>('');

  const prevSnapshotRef = useRef(snapshot);
  const prevPropErrorRef = useRef(error);
  if (
    prevSnapshotRef.current !== snapshot ||
    prevPropErrorRef.current !== error
  ) {
    prevSnapshotRef.current = snapshot;
    prevPropErrorRef.current = error;
    if (localRefreshError) {
      setLocalRefreshError('');
    }
  }

  const isBusy = Boolean(busy) || isRefreshPending;
  const trimmedPropError = typeof error === 'string' ? error.trim() : '';
  const activeError = trimmedPropError || localRefreshError;

  useLayoutEffect(() => {
    const wasBusy = prevBusyRef.current;
    prevBusyRef.current = isBusy;

    if (!wasBusy && isBusy) {
      setLiveStatusMessage('Đang làm mới số liệu khôi phục thu thập...');
      return;
    }

    if (wasBusy && !isBusy) {
      if (!activeError) {
        setLiveStatusMessage('Đã cập nhật số liệu khôi phục thu thập.');
      } else {
        setLiveStatusMessage('');
      }

      const targetType = focusReturnTargetRef.current;
      const userMovedFocus = userMovedFocusWhileBusyRef.current;
      focusReturnTargetRef.current = null;
      userMovedFocusWhileBusyRef.current = false;

      if (targetType && !userMovedFocus && typeof document !== 'undefined') {
        const activeEl = document.activeElement;
        const focusWasNotMovedElsewhere =
          !activeEl ||
          activeEl === document.body ||
          activeEl === document.documentElement ||
          activeEl === refreshButtonRef.current ||
          activeEl === retryButtonRef.current;

        if (focusWasNotMovedElsewhere) {
          const preferredButton =
            targetType === 'retry' && retryButtonRef.current
              ? retryButtonRef.current
              : refreshButtonRef.current;
          preferredButton?.focus({ preventScroll: true });
        }
      }
    }
  }, [isBusy, activeError]);

  const handlePanelFocusCapture = (
    event: React.FocusEvent<HTMLElement>,
  ): void => {
    if (!isBusy) {
      return;
    }
    const target = event.target;
    if (
      target !== refreshButtonRef.current &&
      target !== retryButtonRef.current
    ) {
      userMovedFocusWhileBusyRef.current = true;
    }
  };

  const triggerRefresh = async (source: 'refresh' | 'retry'): Promise<void> => {
    if (isBusy) {
      return;
    }
    focusReturnTargetRef.current = source;
    userMovedFocusWhileBusyRef.current = false;
    setLocalRefreshError('');
    setIsRefreshPending(true);

    try {
      await onRefresh();
    } catch (err: unknown) {
      const fallbackMessage =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Không thể tải số liệu khôi phục. Vui lòng thử lại.';
      setLocalRefreshError(fallbackMessage);
    } finally {
      setIsRefreshPending(false);
    }
  };

  const timestampInfo = snapshot
    ? formatTimestampVi(snapshot.asOfUtc)
    : { text: 'Chưa ghi nhận', isMissing: true };

  const visibleColumns = showAllColumns
    ? ALL_STATUS_COLUMNS
    : ALL_STATUS_COLUMNS.filter((col) => col.isPrimary);

  const sourcesList = Array.isArray(snapshot?.sources) ? snapshot.sources : [];
  const isZeroSnapshot =
    snapshot !== null && isTotalsAllZero(snapshot.totals);

  const policyRevisionFormatted = snapshot
    ? formatCountValue(snapshot.policyRevision)
    : { text: 'Chưa ghi nhận', isMissing: true, numericValue: null };

  const maxAttemptsFormatted = snapshot
    ? formatCountValue(snapshot.policy?.maxAutomaticAttempts)
    : { text: 'Chưa ghi nhận', isMissing: true, numericValue: null };

  const windowMinutesFormatted = snapshot
    ? formatCountValue(snapshot.policy?.windowMinutes)
    : { text: 'Chưa ghi nhận', isMissing: true, numericValue: null };

  const batchSizeFormatted = snapshot
    ? formatCountValue(snapshot.policy?.maintenanceBatchSize)
    : { text: 'Chưa ghi nhận', isMissing: true, numericValue: null };

  return (
      <section
        ref={panelRef}
        className={`bt-recovery-operations bt-recovery-operations--${theme}`}
        data-theme={theme}
        aria-labelledby={headingId}
        onFocusCapture={handlePanelFocusCapture}
      >
        {/* Header */}
        <header className="bt-recovery-operations__header">
          <div className="bt-recovery-operations__title-group">
            <div className="bt-recovery-operations__title-row">
              <h2 id={headingId} className="bt-recovery-operations__heading">
                Tình trạng khôi phục thu thập
              </h2>
              <Badge size="sm" color="secondary" shape="pill">
                Phiên thu thập đã lưu
              </Badge>
              <Tooltip
                content="Trạng thái các phiên thu thập đang lưu, không tính phiên con của Tìm trực tiếp."
                side="bottom"
                container={panelRef.current}
              >
                <IconButton
                  size="sm"
                  variant="ghost"
                  color="neutral"
                  aria-label="Giải thích phạm vi số liệu khôi phục"
                  onClick={() => {
                    const el = document.getElementById(guidelinesHeadingId);
                    el?.closest('details')?.setAttribute('open', '');
                    el?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
                  }}
                >
                  <IconInfoCircle size={14} aria-hidden="true" />
                  <span className="bt-recovery-operations__sr-only">
                    Giải thích phạm vi số liệu khôi phục
                  </span>
                </IconButton>
              </Tooltip>
            </div>
            <p className="bt-recovery-operations__subtitle">
              Theo dõi các phiên đang chạy, chờ thử lại hoặc cần kiểm tra.
            </p>
            <div className="bt-recovery-operations__meta-row">
              <span className="bt-recovery-operations__timestamp">
                <span className="bt-recovery-operations__timestamp-label">
                  Thời điểm ghi nhận:
                </span>{' '}
                {timestampInfo.isoAttr ? (
                  <time
                    dateTime={timestampInfo.isoAttr}
                    className="bt-recovery-operations__timestamp-value"
                  >
                    {timestampInfo.text}
                  </time>
                ) : (
                  <span className="bt-recovery-operations__timestamp-value bt-recovery-operations__timestamp-value--missing">
                    {timestampInfo.text}
                  </span>
                )}
              </span>
              <span>
                Chọn Làm mới số liệu để đọc trạng thái mới nhất.
              </span>
            </div>
          </div>

          <div className="bt-recovery-operations__actions">
            <Button
              ref={refreshButtonRef}
              type="button"
              variant="outline"
              color="neutral"
              size="sm"
              startIcon={<IconRefresh size={14} />}
              disabled={isBusy}
              onClick={() => {
                void triggerRefresh('refresh');
              }}
            >
              Làm mới số liệu
            </Button>
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="sm"
              startIcon={<IconSettings size={14} />}
              onClick={() => {
                onConfigure();
              }}
            >
              Xem cấu hình khôi phục
            </Button>
          </div>
        </header>

        {/* Polite live region for real load status transitions only */}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={
             isBusy
              ? 'bt-recovery-operations__status-bar'
              : 'bt-recovery-operations__sr-only'
          }
        >
          {isBusy
            ? snapshot
              ? 'Đang làm mới số liệu khôi phục thu thập (giữ nguyên bản ghi gần nhất trên màn hình)...'
              : 'Đang tải bản ghi trạng thái khôi phục thu thập...'
            : liveStatusMessage}
        </div>

        {/* Error Alert (role="alert") with Retry & Preserved Last Snapshot */}
        {activeError ? (
          <div className="bt-recovery-operations__alert" role="alert">
            <div className="bt-recovery-operations__alert-content">
              <IconAlertTriangle
                size={16}
                aria-hidden="true"
                className="bt-recovery-operations__alert-icon"
              />
              <div className="bt-recovery-operations__alert-text">
                <p className="bt-recovery-operations__alert-title">
                  Không thể cập nhật số liệu khôi phục
                </p>
                <p className="bt-recovery-operations__alert-message">
                  {activeError}
                </p>
                {snapshot ? (
                  <p className="bt-recovery-operations__alert-preserved">
                    Đang giữ lại số liệu từ bản ghi nhanh gần nhất (Thời điểm
                    ghi nhận: {timestampInfo.text}).
                  </p>
                ) : null}
              </div>
            </div>
            <Button
              ref={retryButtonRef}
              type="button"
              variant="outline"
              color="danger"
              size="sm"
              startIcon={<IconRefresh size={14} />}
              disabled={isBusy}
              onClick={() => {
                void triggerRefresh('retry');
              }}
            >
              Thử lại
            </Button>
          </div>
        ) : null}

        {/* Null snapshot states: skeleton ONLY when busy/pending, neutral empty when idle */}
        {snapshot === null ? (
          isBusy ? (
            <div
              aria-hidden="true"
              data-testid="recovery-loading-skeleton"
            >
              <div className="bt-recovery-operations__skeleton-grid">
                {SUMMARY_CARDS.map((card) => (
                  <div
                    key={card.key}
                    className="bt-recovery-operations__skeleton-card"
                  />
                ))}
              </div>
              <div className="bt-recovery-operations__skeleton-block" />
              <div className="bt-recovery-operations__skeleton-block" />
            </div>
          ) : (
            <div className="bt-recovery-operations__empty-box">
              Chưa có bản ghi trạng thái khôi phục nào được nạp. Nhấn{' '}
              <strong>Làm mới số liệu</strong> để truy vấn trạng thái hiện thời.
            </div>
          )
        ) : (
          <>
            {/* R01: Six Summary Cards */}
            <section
              className="bt-recovery-operations__section"
              aria-label="Tổng quan sáu chỉ số khôi phục chính"
            >
              <div className="bt-recovery-operations__section-header">
                <h3 className="bt-recovery-operations__section-title">
                  Tổng hợp trạng thái phiên hiện thời
                </h3>
                <p className="bt-recovery-operations__section-caption">
                  Theo trạng thái đang lưu trong hệ thống
                </p>
              </div>

              <ul className="bt-recovery-operations__cards-grid">
                {SUMMARY_CARDS.map((card) => {
                  const formatted = formatCountValue(
                    snapshot.totals?.[card.key],
                  );
                  const isAttention =
                    Boolean(card.attentionWhenPositive) &&
                    formatted.numericValue !== null &&
                    formatted.numericValue > 0;

                  return (
                    <li
                      key={card.key}
                      className={`bt-recovery-operations__card${
                        isAttention
                          ? ' bt-recovery-operations__card--attention'
                          : ''
                      }`}
                    >
                      <div>
                        <p className="bt-recovery-operations__card-label">
                          {card.label}
                        </p>
                        <p
                          className={`bt-recovery-operations__card-value${
                            formatted.isMissing
                              ? ' bt-recovery-operations__card-value--missing'
                              : ''
                          }`}
                        >
                          {formatted.text}
                        </p>
                      </div>
                      <p className="bt-recovery-operations__card-note">
                        {card.note}
                      </p>
                    </li>
                  );
                })}
              </ul>

              {isZeroSnapshot ? (
                <div className="bt-recovery-operations__empty-box">
                  Không có phiên nào được ghi nhận trong kỳ tổng hợp hiện tại.
                </div>
              ) : null}
            </section>

            {/* R02: Current Policy Summary */}
            <section
              className="bt-recovery-operations__section"
              aria-labelledby={policyHeadingId}
            >
              <div className="bt-recovery-operations__section-header">
                <div className="bt-recovery-operations__title-row">
                  <h3
                    id={policyHeadingId}
                    className="bt-recovery-operations__section-title"
                  >
                    Tóm tắt chính sách khôi phục hiện hành
                  </h3>
                  {!policyRevisionFormatted.isMissing ? (
                    <Badge size="sm" color="tertiary" shape="pill">
                      {`Bản #${policyRevisionFormatted.text}`}
                    </Badge>
                  ) : null}
                </div>
                <p className="bt-recovery-operations__section-caption">
                  Thay đổi tại nhóm Khôi phục thu thập trên trang này.
                </p>
              </div>

              <div className="bt-recovery-operations__policy-box">
                <dl className="bt-recovery-operations__policy-grid">
                  <div className="bt-recovery-operations__policy-item">
                    <dt className="bt-recovery-operations__policy-term">
                      Phiên bản chính sách
                    </dt>
                    <dd
                      className={`bt-recovery-operations__policy-desc${
                        policyRevisionFormatted.isMissing
                          ? ' bt-recovery-operations__policy-desc--missing'
                          : ''
                      }`}
                    >
                      {policyRevisionFormatted.text}
                      <span className="bt-recovery-operations__policy-sub">
                        Số hiệu cấu hình đang áp dụng
                      </span>
                    </dd>
                  </div>

                  <div className="bt-recovery-operations__policy-item">
                    <dt className="bt-recovery-operations__policy-term">
                      Lần tự tiếp tục tối đa
                    </dt>
                    <dd
                      className={`bt-recovery-operations__policy-desc${
                        maxAttemptsFormatted.isMissing
                          ? ' bt-recovery-operations__policy-desc--missing'
                          : ''
                      }`}
                    >
                      {maxAttemptsFormatted.isMissing ? (
                        'Chưa ghi nhận'
                      ) : maxAttemptsFormatted.numericValue === 0 ? (
                        <>
                          <span>Tắt tự tiếp tục cho phiên mới</span>
                          <span className="bt-recovery-operations__policy-sub">
                            0 lần — lượt đầu vẫn được xử lý.
                          </span>
                        </>
                      ) : (
                        <>
                          <span>{`${maxAttemptsFormatted.text} lần`}</span>
                          <span className="bt-recovery-operations__policy-sub">
                            Giới hạn số lần tự động tiếp tục cho chu kỳ mới
                          </span>
                        </>
                      )}
                    </dd>
                  </div>

                  <div className="bt-recovery-operations__policy-item">
                    <dt className="bt-recovery-operations__policy-term">
                      Thời hạn khôi phục (phút)
                    </dt>
                    <dd
                      className={`bt-recovery-operations__policy-desc${
                        windowMinutesFormatted.isMissing
                          ? ' bt-recovery-operations__policy-desc--missing'
                          : ''
                      }`}
                    >
                      {windowMinutesFormatted.isMissing
                        ? 'Chưa ghi nhận'
                        : `${windowMinutesFormatted.text} phút`}
                      <span className="bt-recovery-operations__policy-sub">
                        Thời hạn khôi phục (phút) cho mỗi chu kỳ xét lại
                      </span>
                    </dd>
                  </div>

                  <div className="bt-recovery-operations__policy-item">
                    <dt className="bt-recovery-operations__policy-term">
                      Phiên xét mỗi lượt
                    </dt>
                    <dd
                      className={`bt-recovery-operations__policy-desc${
                        batchSizeFormatted.isMissing
                          ? ' bt-recovery-operations__policy-desc--missing'
                          : ''
                      }`}
                    >
                      {batchSizeFormatted.isMissing
                        ? 'Chưa ghi nhận'
                        : `${batchSizeFormatted.text} phiên`}
                      <span className="bt-recovery-operations__policy-sub">
                        Số phiên tối đa đưa vào mỗi đợt rà soát bảo trì
                      </span>
                    </dd>
                  </div>
                </dl>

                <div className="bt-recovery-operations__policy-notes">
                  <p>
                    Áp dụng cho chu kỳ mới hoặc phiên được tiếp tục thủ công.
                  </p>
                  <p>
                    Phiên đang chạy hoặc hẹn lại giữ giới hạn đã chốt. Thay đổi
                    chính sách không hủy các phiên này.
                  </p>
                </div>
              </div>
            </section>

            {/* R03: Sources Status Table */}
            <section
              className="bt-recovery-operations__section"
              aria-labelledby={tableHeadingId}
            >
              <div className="bt-recovery-operations__section-header">
                <div>
                  <h3
                    id={tableHeadingId}
                    className="bt-recovery-operations__section-title"
                  >
                    Phân bổ trạng thái theo nguồn thu thập
                  </h3>
                  <p className="bt-recovery-operations__section-caption">
                    Hiển thị đầy đủ các trạng thái ghi nhận theo từng nguồn; có
                    thể cuộn ngang bên trong vùng bảng bằng chuột hoặc bàn phím
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  color="neutral"
                  size="sm"
                  startIcon={<IconColumns size={14} />}
                  aria-expanded={showAllColumns}
                  onClick={() => {
                    setShowAllColumns((prev) => !prev);
                  }}
                >
                  {showAllColumns
                    ? 'Thu gọn cột'
                    : 'Hiện tất cả cột'}
                </Button>
              </div>

              <div
                className="bt-recovery-operations__table-region"
                role="region"
                aria-labelledby={tableHeadingId}
                tabIndex={0}
              >
                <Table className="bt-recovery-operations__table">
                  <TableCaption className="bt-recovery-operations__table-caption">
                    Số phiên theo nguồn — {timestampInfo.text}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Nguồn thu thập</TableHead>
                      {visibleColumns.map((col) => (
                        <TableHead key={col.key} scope="col" title={col.shortHint}>
                          {col.label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sourcesList.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={visibleColumns.length + 1}
                          className="bt-recovery-operations__table-empty-cell"
                        >
                          {isZeroSnapshot ? 'Không có phiên nào được ghi nhận theo nguồn.' : 'Chưa có dữ liệu phân bổ theo nguồn.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      sourcesList.map((entry, idx) => {
                        const rawSource = entry?.source;
                        const { displayName, rawSlug } =
                          resolveSourceLabel(rawSource);
                        const rowKey = `${
                          typeof rawSource === 'string' ? rawSource : 'source'
                        }-${idx}`;

                        return (
                          <TableRow key={rowKey}>
                            <TableHead scope="row">
                              <span>{displayName}</span>
                              {rawSlug &&
                              rawSlug !== displayName.toLowerCase() ? (
                                <span className="bt-recovery-operations__source-code">
                                  {rawSlug}
                                </span>
                              ) : null}
                            </TableHead>
                            {visibleColumns.map((col) => {
                              const cell = formatCountValue(
                                entry?.counts?.[col.key],
                              );
                              return (
                                <TableCell
                                  key={col.key}
                                  className={
                                    cell.isMissing
                                      ? 'bt-recovery-operations__cell-missing'
                                      : undefined
                                  }
                                >
                                  {cell.text}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                  <tfoot>
                    <TableRow>
                      <TableHead scope="row">Tổng cộng toàn hệ thống</TableHead>
                      {visibleColumns.map((col) => {
                        const totalCell = formatCountValue(
                          snapshot.totals?.[col.key],
                        );
                        return (
                          <TableCell
                            key={col.key}
                            className={
                              totalCell.isMissing
                                ? 'bt-recovery-operations__cell-missing'
                                : undefined
                            }
                          >
                            {totalCell.text}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </tfoot>
                </Table>
              </div>
            </section>
          </>
        )}

        <details className="bt-recovery-operations__guidelines">
          <summary id={guidelinesHeadingId} className="bt-recovery-operations__section-title">
            Phạm vi và cách đọc số liệu
          </summary>
          <ul className="bt-recovery-operations__guidelines-list">
            <li>Trạng thái hiện đang lưu, không phải lưu lượng lịch sử, độ phủ dữ liệu hoặc sức khỏe tiến trình. Không tính phiên con của Tìm trực tiếp.</li>
            <li>Đến hạn hoặc hết quyền xử lý cũ là diện được xét lại. Quyền truy cập, hạn mức và yêu cầu dừng vẫn được kiểm tra; nguồn cần đăng nhập hoặc xác minh phải được xử lý riêng.</li>
            <li>Lưu một phần nghĩa là đã giữ được một phần dữ liệu, chưa xác nhận đã thu hết bình luận.</li>
          </ul>
        </details>
      </section>
  );
}
