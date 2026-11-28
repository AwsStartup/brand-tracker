import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Columns3 as IconColumns,
  Database as IconDatabase,
  Info as IconInfoCircle,
  RefreshCw as IconRefresh,
  Settings as IconSettings,
  TriangleAlert as IconAlertTriangle,
} from 'lucide-react';
import type {
  RecoveryCounts,
  RecoveryOperationsProps,
} from './recovery-contracts';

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
  { key: 'total', label: 'Tổng phiên', note: 'Tổng phiên thu thập hiện đang lưu' },
  { key: 'running', label: 'Đang xử lý', note: 'Phiên đang giữ quyền thực thi' },
  { key: 'deferred', label: 'Đang hẹn lại', note: 'Phiên tạm hoãn chờ lượt kế tiếp' },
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
  { key: 'total', label: 'Tổng phiên', shortHint: 'Tổng số phiên ghi nhận của nguồn', isPrimary: true },
  { key: 'queued', label: 'Đang chờ', shortHint: 'Phiên đang xếp hàng chờ xử lý', isPrimary: false },
  { key: 'running', label: 'Đang xử lý', shortHint: 'Phiên đang thực thi', isPrimary: true },
  { key: 'deferred', label: 'Đang hẹn lại', shortHint: 'Phiên đang hẹn xét lại sau', isPrimary: true },
  { key: 'due', label: 'Đến hạn xét lại', shortHint: 'Phiên đủ điều kiện xét lại', isPrimary: true },
  { key: 'expiredLease', label: 'Mất quyền xử lý cũ', shortHint: 'Phiên hết hạn giữ quyền xử lý cũ', isPrimary: true },
  { key: 'unconfirmed', label: 'Chưa rõ tiến trình', shortHint: 'Phiên chưa xác nhận trạng thái tiến trình', isPrimary: true },
  { key: 'partial', label: 'Lưu một phần', shortHint: 'Đã lưu dữ liệu thu thập một phần', isPrimary: false },
  { key: 'failed', label: 'Thất bại', shortHint: 'Phiên dừng do lỗi sau các lần thử', isPrimary: false },
  { key: 'complete', label: 'Hoàn tất', shortHint: 'Phiên đã hoàn thành chu kỳ thu thập', isPrimary: false },
  { key: 'cancelled', label: 'Đã hủy', shortHint: 'Phiên đã bị hủy theo lệnh hoặc chính sách', isPrimary: false },
  { key: 'other', label: 'Khác', shortHint: 'Trạng thái phân loại khác', isPrimary: false },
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
    return { text: 'Chưa ghi nhận', isMissing: true, numericValue: null };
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
  if (typeof asOfUtc !== 'string') return { text: 'Chưa ghi nhận', isMissing: true };
  const trimmed = asOfUtc.trim();
  if (!trimmed || /^\d+$/.test(trimmed)) return { text: 'Chưa ghi nhận', isMissing: true };
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) return { text: 'Chưa ghi nhận', isMissing: true };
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
  if (typeof rawSource !== 'string') return { displayName: 'Nguồn chưa xác định', rawSlug: null };
  const trimmed = rawSource.trim();
  if (!trimmed) return { displayName: 'Nguồn chưa xác định', rawSlug: null };
  const normalized = trimmed.toLowerCase();
  const mapped = Object.hasOwn(KNOWN_SOURCE_LABELS, normalized)
    ? KNOWN_SOURCE_LABELS[normalized]
    : undefined;
  if (mapped) return { displayName: mapped, rawSlug: normalized };
  return { displayName: trimmed, rawSlug: null };
}

function isTotalsAllZero(totals: RecoveryCounts | undefined | null): boolean {
  return totals?.total === 0;
}

/* Metronic v9.5.0 Demo 10 Collection Recovery Snapshot (ZERO <img> tags) */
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
  if (prevSnapshotRef.current !== snapshot || prevPropErrorRef.current !== error) {
    prevSnapshotRef.current = snapshot;
    prevPropErrorRef.current = error;
    if (localRefreshError) setLocalRefreshError('');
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
      setLiveStatusMessage(!activeError ? 'Đã cập nhật số liệu khôi phục thu thập.' : '');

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

  const handlePanelFocusCapture = (event: React.FocusEvent<HTMLElement>): void => {
    if (!isBusy) return;
    const target = event.target;
    if (target !== refreshButtonRef.current && target !== retryButtonRef.current) {
      userMovedFocusWhileBusyRef.current = true;
    }
  };

  const triggerRefresh = async (source: 'refresh' | 'retry'): Promise<void> => {
    if (isBusy) return;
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
  const isZeroSnapshot = snapshot !== null && isTotalsAllZero(snapshot.totals);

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
      className={`kt-card bt-recovery-operations bt-recovery-operations--${theme} ${
        theme === 'dark' ? 'dark' : ''
      }`}
      data-theme={theme}
      aria-labelledby={headingId}
      onFocusCapture={handlePanelFocusCapture}
    >
      {/* Metronic v9.5.0 Enterprise Card Header */}
      <header className="kt-card-header py-4 flex-wrap gap-3 upgrade-bg [background-position:121%_41%] bg-no-repeat bg-[length:620px_290px]">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="relative size-[48px] shrink-0" aria-hidden="true">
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
              <IconDatabase size={19} />
            </div>
          </div>

          <div className="min-w-0 grid gap-1">
            <div className="flex items-center flex-wrap gap-2">
              <h2 id={headingId} className="text-base font-bold text-mono">
                Tình trạng khôi phục thu thập
              </h2>
              <span
                data-slot="badge"
                className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary"
              >
                Phiên thu thập đã lưu
              </span>
              <button
                type="button"
                className="kt-btn kt-btn-xs kt-btn-icon kt-btn-ghost"
                aria-label="Giải thích phạm vi số liệu khôi phục"
                title="Trạng thái các phiên thu thập đang lưu, không tính phiên con của Tìm trực tiếp."
                onClick={() => {
                  const el = document.getElementById(guidelinesHeadingId);
                  el?.closest('details')?.setAttribute('open', '');
                  el?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
                }}
              >
                <IconInfoCircle size={14} aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-secondary-foreground">
              Theo dõi các phiên đang chạy, chờ thử lại hoặc cần kiểm tra · Thời điểm ghi nhận:{' '}
              {timestampInfo.isoAttr ? (
                <time dateTime={timestampInfo.isoAttr} className="font-semibold text-mono tabular-nums">
                  {timestampInfo.text}
                </time>
              ) : (
                <span className="font-medium">{timestampInfo.text}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            ref={refreshButtonRef}
            type="button"
            className="kt-btn kt-btn-outline bg-background"
            disabled={isBusy}
            onClick={() => {
              void triggerRefresh('refresh');
            }}
          >
            <IconRefresh size={14} className={isBusy ? 'bt-admin-icon-spin' : undefined} />
            <span>Làm mới số liệu</span>
          </button>
          <button
            type="button"
            className="kt-btn kt-btn-outline bg-background"
            onClick={() => {
              onConfigure();
            }}
          >
            <IconSettings size={14} />
            <span>Xem cấu hình khôi phục</span>
          </button>
        </div>
      </header>

      <div className="kt-card-content grid gap-6">
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={
            isBusy
              ? 'rounded-lg border border-primary/30 bg-primary/5 py-2.5 px-4 text-xs font-medium text-primary'
              : 'bt-sr-only'
          }
        >
          {isBusy
            ? snapshot
              ? 'Đang làm mới số liệu khôi phục thu thập (giữ nguyên bản ghi gần nhất trên màn hình)...'
              : 'Đang tải bản ghi trạng thái khôi phục thu thập...'
            : liveStatusMessage}
        </div>

        {activeError ? (
          <div
            className="rounded-xl border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-4 flex flex-wrap items-center justify-between gap-3"
            role="alert"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <IconAlertTriangle size={16} aria-hidden="true" className="text-destructive shrink-0 mt-0.5" />
              <div className="grid gap-1 text-xs">
                <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                  Không thể cập nhật số liệu khôi phục
                </p>
                <p className="text-red-800 dark:text-red-300">{activeError}</p>
                {snapshot ? (
                  <p className="text-secondary-foreground">
                    Đang giữ lại số liệu từ bản ghi nhanh gần nhất (Thời điểm ghi nhận: {timestampInfo.text}).
                  </p>
                ) : null}
              </div>
            </div>
            <button
              ref={retryButtonRef}
              type="button"
              className="kt-btn kt-btn-sm kt-btn-outline bg-background"
              disabled={isBusy}
              onClick={() => {
                void triggerRefresh('retry');
              }}
            >
              <IconRefresh size={13} />
              <span>Thử lại</span>
            </button>
          </div>
        ) : null}

        {snapshot === null ? (
          isBusy ? (
            <div aria-hidden="true" data-testid="recovery-loading-skeleton" className="grid gap-4">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                {SUMMARY_CARDS.map((card) => (
                  <div key={card.key} className="h-24 rounded-xl bg-muted animate-pulse" />
                ))}
              </div>
              <div className="h-28 rounded-xl bg-muted animate-pulse" />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-secondary-foreground">
              Chưa có bản ghi trạng thái khôi phục nào được nạp. Nhấn{' '}
              <strong>Làm mới số liệu</strong> để truy vấn trạng thái hiện thời.
            </div>
          )
        ) : (
          <>
            {/* R01: Six Summary Cards (account/billing/enterprise.html dashed stat tiles) */}
            <section aria-label="Tổng quan sáu chỉ số khôi phục chính" className="grid gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold text-mono">Tổng hợp trạng thái phiên hiện thời</h3>
                <span className="text-xs text-muted-foreground">Theo trạng thái đang lưu trong hệ thống</span>
              </div>

              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5 list-none p-0 m-0">
                {SUMMARY_CARDS.map((card) => {
                  const formatted = formatCountValue(snapshot.totals?.[card.key]);
                  const isAttention =
                    Boolean(card.attentionWhenPositive) &&
                    formatted.numericValue !== null &&
                    formatted.numericValue > 0;

                  return (
                    <li
                      key={card.key}
                      className={`border border-dashed rounded-xl p-3.5 flex flex-col justify-between gap-2 ${
                        isAttention
                          ? 'border-yellow-500/60 bg-yellow-50/60 dark:bg-yellow-950/25'
                          : 'border-input bg-muted/30'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-secondary-foreground">{card.label}</p>
                        <p
                          className={`mt-1 font-bold tabular-nums ${
                            formatted.isMissing ? 'text-xs text-muted-foreground' : 'text-xl text-mono'
                          }`}
                        >
                          {formatted.text}
                        </p>
                      </div>
                      <p className="text-2xs text-muted-foreground leading-snug">{card.note}</p>
                    </li>
                  );
                })}
              </ul>

              {isZeroSnapshot ? (
                <div className="rounded-lg border border-dashed border-input p-3.5 text-center text-xs text-secondary-foreground">
                  Không có phiên nào được ghi nhận trong kỳ tổng hợp hiện tại.
                </div>
              ) : null}
            </section>

            {/* R02: Current Policy Summary */}
            <section aria-labelledby={policyHeadingId} className="kt-card bg-muted/20">
              <div className="kt-card-header py-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <h3 id={policyHeadingId} className="text-sm font-bold text-mono">
                    Tóm tắt chính sách khôi phục hiện hành
                  </h3>
                  {!policyRevisionFormatted.isMissing ? (
                    <span
                      data-slot="badge"
                      className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary"
                    >
                      {`Bản #${policyRevisionFormatted.text}`}
                    </span>
                  ) : null}
                </div>
                <span className="text-xs text-muted-foreground">
                  Thay đổi tại nhóm Khôi phục thu thập trên trang này.
                </span>
              </div>

              <div className="kt-card-content grid gap-4">
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 m-0">
                  <div className="border border-dashed border-input rounded-lg p-3 bg-background">
                    <dt className="text-xs text-muted-foreground">Phiên bản chính sách</dt>
                    <dd className="mt-1 text-sm font-bold text-mono tabular-nums">
                      {policyRevisionFormatted.text}
                    </dd>
                  </div>

                  <div className="border border-dashed border-input rounded-lg p-3 bg-background">
                    <dt className="text-xs text-muted-foreground">Lần tự tiếp tục tối đa</dt>
                    <dd className="mt-1 text-sm font-bold text-mono">
                      {maxAttemptsFormatted.isMissing ? (
                        'Chưa ghi nhận'
                      ) : maxAttemptsFormatted.numericValue === 0 ? (
                        <>
                          <span className="block">Tắt tự tiếp tục cho phiên mới</span>
                          <span className="block text-xs font-normal text-secondary-foreground mt-0.5">
                            0 lần — lượt đầu vẫn được xử lý.
                          </span>
                        </>
                      ) : (
                        `${maxAttemptsFormatted.text} lần`
                      )}
                    </dd>
                  </div>

                  <div className="border border-dashed border-input rounded-lg p-3 bg-background">
                    <dt className="text-xs text-muted-foreground">Thời hạn khôi phục (phút)</dt>
                    <dd className="mt-1 text-sm font-bold text-mono tabular-nums">
                      {windowMinutesFormatted.isMissing
                        ? 'Chưa ghi nhận'
                        : `${windowMinutesFormatted.text} phút`}
                    </dd>
                  </div>

                  <div className="border border-dashed border-input rounded-lg p-3 bg-background">
                    <dt className="text-xs text-muted-foreground">Phiên xét mỗi lượt</dt>
                    <dd className="mt-1 text-sm font-bold text-mono tabular-nums">
                      {batchSizeFormatted.isMissing
                        ? 'Chưa ghi nhận'
                        : `${batchSizeFormatted.text} phiên`}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs text-secondary-foreground">
                  Áp dụng cho chu kỳ mới hoặc phiên được tiếp tục thủ công. Phiên đang chạy hoặc hẹn lại giữ giới hạn đã chốt; thay đổi chính sách không hủy các phiên này.
                </p>
              </div>
            </section>

            {/* R03: Sources Status Table */}
            <section aria-labelledby={tableHeadingId} className="kt-card kt-card-grid min-w-full">
              <div className="kt-card-header py-3 flex-wrap gap-2">
                <div>
                  <h3 id={tableHeadingId} className="text-sm font-bold text-mono">
                    Phân bổ trạng thái theo nguồn thu thập
                  </h3>
                  <p className="text-xs text-secondary-foreground mt-0.5">
                    Hiển thị đầy đủ trạng thái ghi nhận theo từng nguồn
                  </p>
                </div>

                <button
                  type="button"
                  className="kt-btn kt-btn-sm kt-btn-outline"
                  aria-expanded={showAllColumns}
                  onClick={() => {
                    setShowAllColumns((prev) => !prev);
                  }}
                >
                  <IconColumns size={14} />
                  <span>{showAllColumns ? 'Thu gọn cột' : 'Hiện tất cả cột'}</span>
                </button>
              </div>

              <div
                className="kt-scrollable-x-auto"
                role="region"
                aria-labelledby={tableHeadingId}
                tabIndex={0}
              >
                <table className="kt-table table-auto kt-table-border w-full">
                  <caption className="bt-sr-only">
                    Số phiên theo nguồn — {timestampInfo.text}
                  </caption>
                  <thead>
                    <tr className="bg-accent/60">
                      <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                        Nguồn thu thập
                      </th>
                      {visibleColumns.map((col) => (
                        <th
                          key={col.key}
                          scope="col"
                          title={col.shortHint}
                          className="text-end text-xs font-semibold py-3 px-3 whitespace-nowrap"
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sourcesList.length === 0 ? (
                      <tr>
                        <td
                          colSpan={visibleColumns.length + 1}
                          className="py-6 px-4 text-center text-xs text-secondary-foreground"
                        >
                          Chưa có nguồn thu thập nào ghi nhận phiên trong bản tổng hợp này.
                        </td>
                      </tr>
                    ) : (
                      sourcesList.map((row, index) => {
                        const sourceMeta = resolveSourceLabel(row?.source);
                        return (
                          <tr key={`${String(row?.source ?? 'unknown')}-${index}`}>
                            <th scope="row" className="text-start py-3 px-4 font-semibold text-sm text-mono">
                              <span>{sourceMeta.displayName}</span>
                              {sourceMeta.rawSlug ? (
                                <span className="ms-1.5 text-xs font-normal text-muted-foreground">
                                  ({sourceMeta.rawSlug})
                                </span>
                              ) : null}
                            </th>
                            {visibleColumns.map((col) => {
                              const cell = formatCountValue(row?.counts?.[col.key]);
                              return (
                                <td
                                  key={col.key}
                                  className={`text-end py-3 px-3 tabular-nums ${
                                    cell.isMissing
                                      ? 'text-xs text-muted-foreground'
                                      : 'text-sm font-medium text-foreground'
                                  }`}
                                >
                                  {cell.text}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* R04: Operational Interpretation Notes */}
            <details className="rounded-xl border border-border bg-muted/25 px-4 py-3">
              <summary
                id={guidelinesHeadingId}
                className="cursor-pointer text-xs font-semibold text-mono"
              >
                Lưu ý diễn giải số liệu khôi phục
              </summary>
              <ul className="mt-2.5 grid gap-1.5 text-xs text-secondary-foreground list-disc ps-5">
                <li>Chỉ thống kê các phiên thu thập đã lưu trong SQL; không tính lượt con của Tìm trực tiếp.</li>
                <li>Phiên ở trạng thái Đến hạn xét lại sẽ được bộ điều phối bảo trì xét theo hạn mức nguồn và chính sách.</li>
                <li>Trạng thái Lưu một phần nghĩa là đã lưu được một phần bình luận trước khi nguồn chặn hoặc chạm giới hạn.</li>
              </ul>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
