import { CircleAlert } from 'lucide-react';
import { Alert, AlertContent, AlertIcon } from '@/components/ui/alert';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface CollectionScopeModel {
  identityLabel?: string;
  platforms?: number | (string | { name?: string; id?: string } | null)[];
  resultsPerPlatform?: number;
  postsPerPlatform?: number;
  busy?: boolean;
  ready?: boolean;
  statusLabel?: string;
}

export interface CollectionMetric {
  label: string;
  value: string;
}

export interface CollectionStatusProps {
  label: string;
  state: string;
  className?: string;
}

const statusVariants: Record<string, NonNullable<BadgeProps['variant']>> = {
  ready: 'success',
  success: 'success',
  complete: 'success',
  completed: 'success',
  collected: 'success',
  hoan_tat: 'success',
  busy: 'info',
  running: 'info',
  dang_chay: 'info',
  queued: 'warning',
  cho: 'warning',
  cooling: 'warning',
  partial: 'warning',
  failed: 'destructive',
  error: 'destructive',
  loi: 'destructive',
};

export function CollectionStatus({ label, state, className }: CollectionStatusProps) {
  const key = state.toLowerCase();
  const variant = Object.hasOwn(statusVariants, key) ? statusVariants[key] : 'secondary';
  return (
    <Badge appearance="light" variant={variant} className={className}>
      {label}
    </Badge>
  );
}

export function CollectionScope({ model = {} }: { model?: CollectionScopeModel }) {
  const { platforms, busy, ready } = model;
  const labels = Array.isArray(platforms)
    ? platforms.map((item) => typeof item === 'string' ? item : item?.name || item?.id || 'Nguồn')
    : [];
  const count = typeof platforms === 'number' ? platforms : labels.length;
  const state = busy ? 'busy' : ready ? 'ready' : 'pending';

  return (
    <Card className="bt-sidebar-card">
      <CardContent className="p-0">
        <h2 className="bt-sidebar-heading">Tổng quan phạm vi</h2>
        <dl className="bt-sidebar-summary-list">
          {[
            ['Định danh thương hiệu', model.identityLabel || 'Chưa chọn'],
            ['Nền tảng hoạt động', count],
            ['Kết quả mỗi nguồn', model.resultsPerPlatform ?? 0],
            ['Bài viết mỗi nguồn', model.postsPerPlatform ?? 0],
          ].map(([label, value]) => (
            <div key={label} className="bt-summary-row">
              <dt className="bt-summary-label">{label}</dt>
              <dd className="bt-summary-val m-0">{value}</dd>
            </div>
          ))}
          <div className="bt-summary-row">
            <dt className="bt-summary-label">Trạng thái thiết lập</dt>
            <dd className="m-0">
              <CollectionStatus
                className={`bt-summary-val bt-status-${state}`}
                state={state}
                label={busy ? 'Đang xử lý' : model.statusLabel || 'Chưa sẵn sàng'}
              />
            </dd>
          </div>
        </dl>
        {labels.length > 0 && (
          <div className="bt-sidebar-platforms-chips">
            {labels.map((label, index) => (
              <Badge key={`${label}-${index}`} variant="outline" className="bt-platform-chip">{label}</Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CollectionMetrics({ items }: { items: CollectionMetric[] }) {
  return (
    <div className="contents">
      {items.map(({ label, value }) => (
        <Card key={label} className="min-w-0 gap-1 px-4 py-3">
          <span className="bt-metric-label bt-source-health__summary-title">{label}</span>
          <span className="bt-metric-value bt-source-health__summary-value">{value}</span>
        </Card>
      ))}
    </div>
  );
}

export function CollectionAlert({ message }: { message: string }) {
  return (
    <Alert appearance="light" variant="destructive" className="my-3">
      <AlertIcon><CircleAlert aria-hidden="true" /></AlertIcon>
      <AlertContent className="min-w-0 break-words">{message}</AlertContent>
    </Alert>
  );
}

export interface SourceHealthRow {
  source: string;
  name: string;
  status: CollectionStatusProps;
  reason: string;
  nextObservation: string;
  lastObserved: string;
  outcome: string;
}

const healthColumns = [
  'Nguồn',
  'Trạng thái điều phối',
  'Thời điểm kế tiếp',
  'Ghi nhận gần nhất',
  'Kết quả gần nhất',
];

export function SourceHealthTable({ rows }: { rows: SourceHealthRow[] }) {
  return (
    <Table className="bt-source-health__table">
      <TableCaption className="bt-source-health__sr-only">
        Danh sách trạng thái điều phối các nguồn thu thập
      </TableCaption>
      <TableHeader>
        <TableRow>
          {healthColumns.map((title) => <TableHead key={title} scope="col">{title}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && (
          <TableRow className="bt-source-health__empty-row">
            <TableCell className="bt-source-health__empty-cell" colSpan={healthColumns.length}>
              Chưa ghi nhận nguồn thu thập nào trong hệ thống.
            </TableCell>
          </TableRow>
        )}
        {rows.map((row, index) => (
          <TableRow key={`${row.source}:${index}`} className="bt-source-health__row">
            <TableCell className="bt-source-health__cell bt-source-health__cell--source" data-label={healthColumns[0]}>
              <div className="min-w-0">
                <div className="bt-source-health__source-name">{row.name}</div>
                {row.source && row.source !== row.name && (
                  <div className="bt-source-health__source-id">{row.source}</div>
                )}
              </div>
            </TableCell>
            <TableCell className="bt-source-health__cell bt-source-health__cell--state" data-label={healthColumns[1]}>
              <div className="min-w-0">
                <CollectionStatus {...row.status} />
                {row.reason && <div className="bt-source-health__cell-reason">{row.reason}</div>}
              </div>
            </TableCell>
            <TableCell className="bt-source-health__cell bt-source-health__cell--next" data-label={healthColumns[2]}>
              <span className="bt-source-health__cell-value">{row.nextObservation}</span>
            </TableCell>
            <TableCell className="bt-source-health__cell bt-source-health__cell--observed" data-label={healthColumns[3]}>
              <span className="bt-source-health__cell-value">{row.lastObserved}</span>
            </TableCell>
            <TableCell className="bt-source-health__cell bt-source-health__cell--outcome" data-label={healthColumns[4]}>
              <span className="bt-source-health__cell-value">{row.outcome}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
