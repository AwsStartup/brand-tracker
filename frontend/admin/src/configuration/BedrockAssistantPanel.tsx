import React, { useState } from 'react';
import {
  Activity as IconActivity,
  CheckCircle2 as IconCheckCircle,
  Clock as IconClock,
  Play as IconPlay,
  ShieldCheck as IconShieldCheck,
  XCircle as IconXCircle,
} from 'lucide-react';
import type {
  ArchitectureStatusSnapshot,
  IntelligenceProbeResult,
  IntelligenceProbeSection,
} from './configuration-contracts';
import { V95HexBadge } from '../shell/V95HexBadge';

function authModeLabel(authMode?: string | null): string {
  switch (authMode) {
    case 'iam-or-ambient':
      return 'IAM Role / AWS Credentials';
    case 'aws-shared-profile':
      return 'AWS Shared Profile';
    case 'sigv4-access-key':
      return 'AWS Access Key (SigV4)';
    case 'bedrock-bearer-token':
      return 'Bedrock Bearer API Key';
    case 'openai-api-key':
      return 'OpenAI Platform API Key';
    case 'env-openai-key':
      return 'Biến môi trường (OPENAI_API_KEY)';
    case 'gemini-api-key':
      return 'Google AI Studio API Key';
    case 'env-gemini-key':
      return 'Biến môi trường (GEMINI_API_KEY)';
    case 'api-key':
      return 'API Key';
    default:
      return authMode || '—';
  }
}

export interface LiveProbeCardProps {
  result: IntelligenceProbeResult | null;
  error: string;
  probing: boolean;
}

function ProbeSectionTile({
  title,
  section,
}: {
  title: string;
  section: IntelligenceProbeSection;
}) {
  return (
    <div
      className={`rounded-lg border p-3.5 grid gap-2 ${
        section.ok
          ? 'border-green-500/40 bg-green-50/50 dark:bg-green-950/20'
          : 'border-destructive/40 bg-red-50/50 dark:bg-red-950/20'
      }`}
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          {section.ok ? (
            <IconCheckCircle size={16} className="text-green-600 dark:text-green-400 shrink-0" aria-hidden />
          ) : (
            <IconXCircle size={16} className="text-destructive shrink-0" aria-hidden />
          )}
          <strong className="text-sm font-bold text-mono">{title}</strong>
        </div>
        <span
          data-slot="badge"
          className={`kt-badge kt-badge-sm kt-badge-outline ${
            section.ok ? 'kt-badge-success' : 'kt-badge-destructive'
          }`}
        >
          {section.ok ? 'Kết nối thành công' : 'Kết nối thất bại'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
          <div className="text-muted-foreground">Nhà cung cấp</div>
          <div className="font-semibold text-mono truncate">{section.provider || '—'}</div>
        </div>
        <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
          <div className="text-muted-foreground">Độ trễ</div>
          <div className="font-semibold text-mono tabular-nums">
            {section.latencyMs != null ? `${section.latencyMs} ms` : '—'}
          </div>
        </div>
        {section.region && (
          <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
            <div className="text-muted-foreground">AWS Region</div>
            <div className="font-mono font-semibold text-mono">{section.region}</div>
          </div>
        )}
        {section.authMode && (
          <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
            <div className="text-muted-foreground">Xác thực</div>
            <div className="font-semibold text-mono truncate">{authModeLabel(section.authMode)}</div>
          </div>
        )}
        {section.dimensions != null && (
          <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
            <div className="text-muted-foreground">Số chiều</div>
            <div className="font-semibold text-mono tabular-nums">{section.dimensions}d</div>
          </div>
        )}
        {section.selectedCount != null && (
          <div className="border border-dashed border-input rounded px-2.5 py-1.5 bg-background">
            <div className="text-muted-foreground">Mẫu chọn trả về</div>
            <div className="font-semibold text-mono tabular-nums">{section.selectedCount}</div>
          </div>
        )}
      </div>

      <div className="text-xs text-secondary-foreground font-mono break-all">
        Model: {section.model || '—'}
      </div>

      {!section.ok && section.error && (
        <div className="text-xs font-medium text-red-800 dark:text-red-200 bg-background/80 rounded p-2 border border-destructive/30">
          Chi tiết lỗi: {section.error}
        </div>
      )}
    </div>
  );
}

export function LiveProbeCard({ result, error, probing }: LiveProbeCardProps) {
  if (!probing && !error && !result) return null;

  return (
    <div className="px-5 pb-4">
      <div className="rounded-xl border border-border bg-muted/30 p-4 grid gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <IconActivity size={15} className="text-primary" aria-hidden />
            <h4 className="text-sm font-bold text-mono">
              Kết quả Kiểm tra Kết nối AI Trực tiếp (Live Probe · 0 trừ hạn mức khách hàng)
            </h4>
          </div>
          {probing && (
            <span data-slot="badge" className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary">
              Đang gọi thử mô hình...
            </span>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs font-medium text-red-800 dark:text-red-200"
          >
            {error}
          </div>
        )}

        {result && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <ProbeSectionTile title="Mô hình Phân tích (Extraction / Converse)" section={result.extraction} />
            {result.embedding && (
              <ProbeSectionTile title="Mô hình Vector (Embedding)" section={result.embedding} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function formatShortTime(utc?: string | null): string {
  if (!utc) return 'Chưa chạy';
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return utc;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export interface ArchitectureRuntimePanelProps {
  mode: 'jobs' | 'security';
  status: ArchitectureStatusSnapshot;
  busy: boolean;
  onTriggerJob?: (jobId: string) => Promise<ArchitectureStatusSnapshot>;
}

/* Metronic v9.5 Architecture Services & Hangfire Cron Control (ZERO <img> & ZERO <details>) */
export function ArchitectureRuntimePanel({
  mode,
  status,
  busy,
  onTriggerJob,
}: ArchitectureRuntimePanelProps) {
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [triggerError, setTriggerError] = useState<string>('');

  const handleTrigger = async (jobId: string, label: string) => {
    if (!onTriggerJob || busy || triggeringId) return;
    setTriggeringId(jobId);
    setNotice('');
    setTriggerError('');
    try {
      await onTriggerJob(jobId);
      setNotice(`Đã đưa tác vụ "${label}" vào hàng đợi thực thi ngay.`);
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : 'Không thể kích hoạt tác vụ nền.');
    } finally {
      setTriggeringId(null);
    }
  };

  return (
    <div className="px-5 pt-4 grid gap-4">
      {mode === 'security' ? (
        <div className="rounded-xl border border-border bg-muted/20 p-4 grid gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <V95HexBadge iconClass="ki-shield-tick" tone="primary" size="md" />
              <div>
                <h3 className="text-sm font-bold text-mono">
                  Trạng thái Kết nối Dịch vụ theo Kiến trúc AWS
                </h3>
                <p className="text-xs text-secondary-foreground">
                  Tổng hợp trực tiếp tình trạng AI Bedrock, Phễu NLP cục bộ, S3/SQL Storage, Kho Cookie mã hóa và Edge Security.
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {status.services.map((svc) => (
              <div
                key={svc.id}
                className="rounded-lg border border-dashed border-input bg-background p-3 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 grid gap-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-mono">
                    <IconShieldCheck size={13} className="text-primary shrink-0" aria-hidden />
                    <span className="truncate">{svc.title}</span>
                  </div>
                  <p className="text-xs text-secondary-foreground leading-snug">{svc.summary}</p>
                </div>
                <span
                  data-slot="badge"
                  className={`kt-badge kt-badge-xs kt-badge-outline shrink-0 ${
                    svc.state === 'Ready'
                      ? 'kt-badge-success'
                      : svc.state === 'Warning'
                        ? 'kt-badge-warning'
                        : svc.state === 'Misconfigured'
                          ? 'kt-badge-destructive'
                          : 'kt-badge-secondary'
                  }`}
                >
                  {svc.state === 'Ready'
                    ? 'Sẵn sàng'
                    : svc.state === 'Warning'
                      ? 'Cần lưu ý'
                      : svc.state === 'Misconfigured'
                        ? 'Lỗi cấu hình'
                        : 'Đang tắt'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-muted/20 p-4 grid gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5">
              <V95HexBadge iconClass="ki-time" tone="primary" size="md" />
              <div>
                <h3 className="text-sm font-bold text-mono">
                  Trạng thái Hàng đợi Worker &amp; Thực thi Cron Tức thì
                </h3>
                <p className="text-xs text-secondary-foreground tabular-nums">
                  {status.workerStats.activeServers} Hangfire Server · {status.workerStats.enqueued} chờ ·{' '}
                  {status.workerStats.processing} đang chạy · {status.workerStats.succeeded} thành công ·{' '}
                  {status.workerStats.failed} lỗi
                </p>
              </div>
            </div>
          </div>

          {notice && (
            <div
              role="status"
              className="rounded-lg border border-green-500/40 bg-green-50/70 dark:bg-green-950/30 px-3 py-2 text-xs font-medium text-green-800 dark:text-green-200"
            >
              {notice}
            </div>
          )}
          {triggerError && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs font-medium text-red-800 dark:text-red-200"
            >
              {triggerError}
            </div>
          )}

          <div className="kt-scrollable-x-auto rounded-lg border border-border bg-background">
            <table className="kt-table table-auto kt-table-border w-full">
              <thead>
                <tr className="bg-accent/60">
                  <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                    Tác vụ định kỳ
                  </th>
                  <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                    Hàng đợi / Cron
                  </th>
                  <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                    Lần chạy gần nhất / Kế tiếp
                  </th>
                  <th scope="col" className="text-end text-xs font-semibold py-2.5 px-3">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody>
                {status.cronJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2.5 px-3">
                      <div className="text-xs font-bold text-mono">{job.label}</div>
                      <div className="text-[11px] text-secondary-foreground">{job.purpose}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        data-slot="badge"
                        className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary font-mono"
                      >
                        {job.cron}
                      </span>
                      <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                        queue: {job.queue}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs tabular-nums whitespace-nowrap">
                      <div className="flex items-center gap-1 text-foreground">
                        <IconClock size={12} className="text-muted-foreground shrink-0" aria-hidden />
                        <span>Gần nhất: {formatShortTime(job.lastExecutionUtc)}</span>
                      </div>
                      <div className="text-[11px] text-secondary-foreground mt-0.5">
                        Kế tiếp: {formatShortTime(job.nextExecutionUtc)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      {onTriggerJob && (
                        <button
                          type="button"
                          className="kt-btn kt-btn-sm kt-btn-outline"
                          disabled={busy || triggeringId !== null || !status.jobsEnabled}
                          onClick={() => void handleTrigger(job.id, job.label)}
                        >
                          <IconPlay size={12} aria-hidden />
                          <span>{triggeringId === job.id ? 'Đang gửi...' : 'Chạy ngay'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
