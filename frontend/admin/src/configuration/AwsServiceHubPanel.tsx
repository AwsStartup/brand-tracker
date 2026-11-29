import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity as IconActivity,
  ArrowUpRight as IconArrowUpRight,
  CheckCircle2 as IconCheckCircle,
  FolderArchive as IconArchive,
  Layers as IconLayers,
  Search as IconSearch,
  Settings as IconSettings,
  ShieldCheck as IconShieldCheck,
  Sparkles as IconSparkles,
  X as IconX,
  XCircle as IconXCircle,
} from 'lucide-react';
import type {
  AwsServiceCardDto,
  AwsServiceFieldSpec,
  AwsServiceHubPayload,
  AwsServiceProbeResponse,
} from './configuration-contracts';
import { V95HexBadge } from '../shell/V95HexBadge';

export interface AwsServiceHubPanelProps {
  hub: AwsServiceHubPayload;
  theme: 'light' | 'dark';
  busy: boolean;
  onToggleService: (serviceId: string, enabled: boolean) => Promise<AwsServiceHubPayload>;
  onSaveService: (
    serviceId: string,
    input: {
      enabled: boolean;
      values: Record<string, unknown>;
      secrets: Record<string, string>;
      clearSecrets: string[];
    },
  ) => Promise<AwsServiceHubPayload>;
  onProbeService: (
    serviceId: string,
    input?: { testEmailRecipient?: string },
  ) => Promise<AwsServiceProbeResponse>;
  onCreateSnapshot?: () => Promise<{ id: string; storageBackend: string; objectKey: string }>;
  onSelectConfigGroup: (kind: string) => void;
  onNavigateAdminRoute?: (routeId: string) => void;
}

const CATEGORIES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'all', label: 'Tất cả dịch vụ' },
  { id: 'edge-security', label: 'Edge & Bảo mật' },
  { id: 'compute-crawl', label: 'Compute & Crawl' },
  { id: 'ai-nlp', label: 'AI & NLP' },
  { id: 'data-storage', label: 'Database & S3' },
  { id: 'monitoring-cost', label: 'Giám sát & Chi phí' },
  { id: 'email-billing', label: 'Email & Thanh toán' },
];

function formatVnd(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString('vi-VN')} ₫`;
}

function stateBadgeMeta(state: string): {
  label: string;
  badgeClass: string;
  hexTone: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (state) {
    case 'Ready':
      return { label: 'Sẵn sàng', badgeClass: 'kt-badge-success', hexTone: 'success' };
    case 'Warning':
      return { label: 'Cần lưu ý', badgeClass: 'kt-badge-warning', hexTone: 'warning' };
    case 'Misconfigured':
      return { label: 'Thiếu cấu hình', badgeClass: 'kt-badge-destructive', hexTone: 'danger' };
    default:
      return { label: 'Đang tắt', badgeClass: 'kt-badge-secondary', hexTone: 'neutral' };
  }
}

export function AwsServiceHubPanel({
  hub,
  theme,
  busy,
  onToggleService,
  onSaveService,
  onProbeService,
  onCreateSnapshot,
  onSelectConfigGroup,
  onNavigateAdminRoute,
}: AwsServiceHubPanelProps): React.ReactElement {
  const uid = useId();
  const [activeSubTab, setActiveSubTab] = useState<'services' | 'architecture'>('services');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, AwsServiceProbeResponse>>({});
  const [bannerMsg, setBannerMsg] = useState<string>('');
  const [bannerErr, setBannerErr] = useState<string>('');
  const [snapshotting, setSnapshotting] = useState<boolean>(false);

  // Configuration Modal State
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [modalEnabled, setModalEnabled] = useState<boolean>(true);
  const [modalValues, setModalValues] = useState<Record<string, unknown>>({});
  const [modalSecrets, setModalSecrets] = useState<Record<string, string>>({});
  const [modalClearSecrets, setModalClearSecrets] = useState<Record<string, boolean>>({});
  const [modalTestEmail, setModalTestEmail] = useState<string>('');
  const [modalSaving, setModalSaving] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');

  const modalRef = useRef<HTMLDialogElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const editingService = hub.services.find((s) => s.id === editingServiceId) ?? null;

  useLayoutEffect(() => {
    const dlg = modalRef.current;
    if (!dlg) return;
    if (editingService) {
      if (!dlg.open) {
        if (typeof dlg.showModal === 'function') dlg.showModal();
        else dlg.setAttribute('open', '');
      }
      dlg.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')?.focus();
    } else if (dlg.open) {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }
  }, [editingService]);

  useEffect(() => {
    return () => {
      setModalSecrets({});
    };
  }, []);

  const closeConfigModal = () => {
    if (modalSaving) return;
    setEditingServiceId(null);
    setModalSecrets({});
    setModalClearSecrets({});
    setModalError('');
    const prev = openerRef.current;
    openerRef.current = null;
    window.requestAnimationFrame(() => prev?.focus());
  };

  const openConfigModal = (svc: AwsServiceCardDto, trigger: HTMLElement | null) => {
    openerRef.current = trigger;
    const initialVals: Record<string, unknown> = {};
    for (const f of svc.fields) {
      if (f.type !== 'secret') {
        initialVals[f.key] = f.value;
      }
    }
    setEditingServiceId(svc.id);
    setModalEnabled(svc.enabled);
    setModalValues(initialVals);
    setModalSecrets({});
    setModalClearSecrets({});
    setModalTestEmail('');
    setModalError('');
  };

  const handleToggle = async (svc: AwsServiceCardDto, nextEnabled: boolean) => {
    if (busy || togglingId) return;
    setTogglingId(svc.id);
    setBannerErr('');
    setBannerMsg('');
    try {
      await onToggleService(svc.id, nextEnabled);
      setBannerMsg(`Đã ${nextEnabled ? 'bật' : 'tắt'} dịch vụ "${svc.title}".`);
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : 'Không thể đổi trạng thái dịch vụ.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleProbe = async (svc: AwsServiceCardDto, customEmail?: string) => {
    if (busy || probingId) return;
    setProbingId(svc.id);
    setBannerErr('');
    try {
      const res = await onProbeService(
        svc.id,
        customEmail ? { testEmailRecipient: customEmail } : undefined,
      );
      setProbeResults((prev) => ({ ...prev, [svc.id]: res }));
    } catch (err) {
      setProbeResults((prev) => ({
        ...prev,
        [svc.id]: {
          ok: false,
          serviceId: svc.id,
          message: err instanceof Error ? err.message : 'Kiểm tra kết nối thất bại.',
        },
      }));
    } finally {
      setProbingId(null);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService || modalSaving) return;
    setModalSaving(true);
    setModalError('');
    setBannerErr('');
    setBannerMsg('');
    try {
      const cleanValues: Record<string, unknown> = {};
      for (const f of editingService.fields) {
        if (f.type === 'secret') continue;
        const raw = modalValues[f.key];
        if (f.type === 'number') {
          const num = Number(raw);
          if (!Number.isFinite(num)) {
            throw new Error(`Giá trị "${f.label}" phải là số hợp lệ.`);
          }
          if (f.min != null && num < f.min) {
            throw new Error(`"${f.label}" tối thiểu là ${f.min}.`);
          }
          if (f.max != null && num > f.max) {
            throw new Error(`"${f.label}" tối đa là ${f.max}.`);
          }
          cleanValues[f.key] = Math.trunc(num);
        } else if (f.type === 'boolean') {
          cleanValues[f.key] = Boolean(raw);
        } else {
          cleanValues[f.key] = String(raw ?? '');
        }
      }

      const secretPayload: Record<string, string> = {};
      for (const [k, v] of Object.entries(modalSecrets)) {
        if (v && v.trim().length > 0) secretPayload[k] = v.trim();
      }
      const clearList = Object.entries(modalClearSecrets)
        .filter(([, flag]) => flag)
        .map(([k]) => k);

      await onSaveService(editingService.id, {
        enabled: modalEnabled,
        values: cleanValues,
        secrets: secretPayload,
        clearSecrets: clearList,
      });

      setBannerMsg(`Đã lưu cấu hình và áp dụng trực tiếp cho "${editingService.title}".`);
      setEditingServiceId(null);
      setModalSecrets({});
      setModalClearSecrets({});
      const prev = openerRef.current;
      openerRef.current = null;
      window.requestAnimationFrame(() => prev?.focus());
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Không thể lưu cấu hình dịch vụ.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleSnapshotClick = async () => {
    if (!onCreateSnapshot || snapshotting || busy) return;
    setSnapshotting(true);
    setBannerErr('');
    setBannerMsg('');
    try {
      const res = await onCreateSnapshot();
      setBannerMsg(
        `Đã lưu bản chụp kiến trúc vào ${res.storageBackend} (${res.objectKey}).`,
      );
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Không thể tạo bản chụp vào kho Artifact.',
      );
    } finally {
      setSnapshotting(false);
    }
  };

  const normalizedQuery = query.trim().toLowerCase();
  const visibleServices = hub.services.filter((svc) => {
    if (categoryFilter !== 'all' && svc.category !== categoryFilter) return false;
    if (!normalizedQuery) return true;
    const hay = `${svc.title} ${svc.subtitle} ${svc.awsNode} ${svc.categoryLabel} ${svc.summary}`.toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const handleModalKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeConfigModal();
    }
  };

  return (
    <div
      className="kt-card-content p-5 grid gap-5 min-w-0"
      id="aws-service-hub-root"
      data-theme={theme}
    >
      {/* 1. Summary KPI Band */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 min-w-0">
        <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-secondary-foreground">Dịch vụ đang bật</div>
            <div className="text-xl font-bold text-mono tabular-nums mt-0.5">
              {hub.summary.enabledServices} / {hub.summary.totalServices}
            </div>
          </div>
          <V95HexBadge iconClass="ki-setting-2" tone="primary" size="md" />
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-secondary-foreground">Sẵn sàng vận hành</div>
            <div className="text-xl font-bold text-mono tabular-nums mt-0.5">
              {hub.summary.readyServices} sẵn sàng
            </div>
          </div>
          <V95HexBadge
            iconClass="ki-shield-tick"
            tone={hub.summary.attentionServices > 0 ? 'warning' : 'success'}
            size="md"
          />
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-secondary-foreground">Chi phí AI tháng UTC</div>
            <div className="text-base font-bold text-mono tabular-nums whitespace-nowrap mt-0.5 leading-tight">
              {formatVnd(hub.summary.monthlyAiSpendVnd)}
            </div>
            <div className="text-xs text-secondary-foreground tabular-nums whitespace-nowrap mt-0.5">
              Hạn mức: {formatVnd(hub.summary.monthlyAiBudgetVnd)}
            </div>
          </div>
          <V95HexBadge iconClass="ki-dollar" tone="primary" size="md" />
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-secondary-foreground">Kho S3 / Local Artifacts</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xl font-bold text-mono tabular-nums">
                {hub.summary.storedArtifacts}
              </span>
              {onCreateSnapshot && (
                <button
                  type="button"
                  className="kt-btn kt-btn-xs kt-btn-outline bg-background"
                  disabled={busy || snapshotting}
                  onClick={() => void handleSnapshotClick()}
                >
                  <IconArchive size={12} aria-hidden />
                  <span>{snapshotting ? 'Đang lưu...' : 'Lưu Snapshot'}</span>
                </button>
              )}
            </div>
          </div>
          <V95HexBadge iconClass="ki-folder-up" tone="primary" size="md" />
        </div>
      </div>

      {bannerErr && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-200"
        >
          {bannerErr}
        </div>
      )}
      {bannerMsg && !bannerErr && (
        <div
          role="status"
          className="rounded-lg border border-green-500/40 bg-green-50/70 dark:bg-green-950/30 px-4 py-3 text-xs font-medium text-green-800 dark:text-green-200 flex items-center gap-2"
        >
          <IconCheckCircle size={15} className="shrink-0" aria-hidden />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* 2. Sub-Tabs: Live Services Grid vs Architecture Expansion Matrix */}
      <div
        className="kt-tabs kt-tabs-line border-b border-border gap-6 overflow-x-auto"
        role="tablist"
        aria-label="Chế độ quản trị kiến trúc AWS"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'services'}
          className={`kt-tab-toggle py-3 text-xs font-semibold cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'services' ? 'active text-primary' : 'text-secondary-foreground'
          }`}
          onClick={() => setActiveSubTab('services')}
        >
          <IconLayers size={14} aria-hidden />
          <span>1. Dịch vụ AWS &amp; Hệ thống ({hub.services.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'architecture'}
          className={`kt-tab-toggle py-3 text-xs font-semibold cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'architecture' ? 'active text-primary' : 'text-secondary-foreground'
          }`}
          onClick={() => setActiveSubTab('architecture')}
        >
          <IconSparkles size={14} aria-hidden />
          <span>2. Đề xuất Mở rộng Kiến trúc Production ({hub.recommendations.length})</span>
        </button>
      </div>

      {activeSubTab === 'services' ? (
        <div className="grid gap-4 min-w-0">
          {/* Category Filter Pills + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo tầng kiến trúc">
              {CATEGORIES.map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`kt-btn kt-btn-sm ${
                      active ? 'kt-btn-primary' : 'kt-btn-outline'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <form
              role="search"
              autoComplete="off"
              onSubmit={(e) => e.preventDefault()}
              className="w-full sm:w-64"
            >
              <label className="kt-input w-full">
                <IconSearch size={14} className="text-muted-foreground shrink-0" aria-hidden />
                <input
                  id={`${uid}-svc-search`}
                  name="bt_aws_svc_filter"
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  aria-label="Tìm nhanh dịch vụ AWS hoặc hệ thống"
                  placeholder="Tìm Bedrock, S3, SES, WAF..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="kt-btn kt-btn-xs kt-btn-icon kt-btn-ghost"
                    aria-label="Xóa từ khóa lọc"
                    onClick={() => setQuery('')}
                  >
                    <IconX size={13} aria-hidden />
                  </button>
                )}
              </label>
            </form>
          </div>

          {/* Metronic v9.5 Demo 10 Integrations Cards Grid (account/integrations.html) */}
          {visibleServices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-secondary-foreground">
              Không có dịch vụ nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div
              id="integrations_cards"
              className="grid grid-cols-1 xl:grid-cols-2 gap-4 min-w-0"
            >
              {visibleServices.map((svc) => {
                const meta = stateBadgeMeta(svc.state);
                const probe = probeResults[svc.id];
                const isToggling = togglingId === svc.id;
                const isProbing = probingId === svc.id;

                return (
                  <article
                    key={svc.id}
                    data-service-card={svc.id}
                    className="kt-card justify-between min-w-0"
                  >
                    <div className="kt-card-content p-5 grid gap-3.5 min-w-0">
                      <div className="flex items-start justify-between gap-3 min-w-0">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <V95HexBadge
                            iconClass={svc.iconClass}
                            tone={meta.hexTone}
                            size="lg"
                          />
                          <div className="min-w-0 grid gap-1">
                            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-primary">
                                {svc.categoryLabel}
                              </span>
                              <span className="text-xs text-muted-foreground">·</span>
                              <span className="text-xs font-mono text-secondary-foreground break-words">
                                {svc.awsNode}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-mono leading-snug">
                              {svc.title}
                            </h3>
                          </div>
                        </div>

                        <span
                          data-slot="badge"
                          className={`kt-badge kt-badge-sm kt-badge-outline shrink-0 ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <p className="text-xs text-secondary-foreground leading-relaxed">
                        {svc.subtitle}
                      </p>

                      <div className="rounded-lg border border-dashed border-input bg-muted/30 p-3 grid gap-2">
                        <div className="text-xs font-medium text-mono leading-snug">
                          {svc.summary}
                        </div>
                        {svc.metrics.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1.5">
                            {svc.metrics.map((m, idx) => (
                              <span
                                key={`${svc.id}-m-${idx}`}
                                className="rounded border border-border bg-background px-2 py-0.5 text-xs font-mono text-secondary-foreground tabular-nums"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {probe && (
                        <div
                          role="status"
                          className={`rounded-lg border p-2.5 text-xs font-medium flex items-start gap-2 ${
                            probe.ok
                              ? 'border-green-500/40 bg-green-50/70 dark:bg-green-950/30 text-green-800 dark:text-green-200'
                              : 'border-destructive/40 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                          }`}
                        >
                          {probe.ok ? (
                            <IconCheckCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                          ) : (
                            <IconXCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                          )}
                          <div className="min-w-0">
                            <span>{probe.message}</span>
                            {probe.latencyMs != null && (
                              <span className="ms-1.5 font-mono opacity-80 tabular-nums">
                                ({probe.latencyMs} ms)
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="kt-card-footer justify-between items-center py-3 px-5 flex-wrap gap-2.5">
                      <div className="flex items-center flex-wrap gap-2">
                        {svc.supportsProbe && (
                          <button
                            type="button"
                            className="kt-btn kt-btn-sm kt-btn-outline"
                            disabled={busy || isProbing || isToggling}
                            onClick={() => void handleProbe(svc)}
                          >
                            <IconActivity size={13} aria-hidden />
                            <span>{isProbing ? 'Đang kiểm tra...' : 'Kiểm tra'}</span>
                          </button>
                        )}

                        {svc.fields.length > 0 && (
                          <button
                            type="button"
                            className="kt-btn kt-btn-sm kt-btn-primary"
                            disabled={busy || isToggling}
                            onClick={(ev) => openConfigModal(svc, ev.currentTarget)}
                          >
                            <IconSettings size={13} aria-hidden />
                            <span>Cấu hình</span>
                          </button>
                        )}

                        {svc.canonicalJumpKind && (
                          <button
                            type="button"
                            className="kt-btn kt-btn-sm kt-btn-outline"
                            disabled={busy}
                            onClick={() => onSelectConfigGroup(svc.canonicalJumpKind!)}
                          >
                            <span>{svc.canonicalJumpLabel || 'Mở cấu hình chi tiết'}</span>
                            <IconArrowUpRight size={13} aria-hidden />
                          </button>
                        )}

                        {svc.canonicalJumpRoute && onNavigateAdminRoute && (
                          <button
                            type="button"
                            className="kt-btn kt-btn-sm kt-btn-outline"
                            disabled={busy}
                            onClick={() => onNavigateAdminRoute(svc.canonicalJumpRoute!)}
                          >
                            <span>{svc.canonicalJumpLabel || 'Mở phân hệ'}</span>
                            <IconArrowUpRight size={13} aria-hidden />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-secondary-foreground">
                          {svc.enabled ? 'Bật' : 'Tắt'}
                        </span>
                        <input
                          id={`${uid}-switch-${svc.id}`}
                          name={`bt_aws_toggle_${svc.id}`}
                          type="checkbox"
                          className="kt-switch"
                          aria-label={`Bật hoặc tắt ${svc.title}`}
                          checked={svc.enabled}
                          disabled={busy || isToggling}
                          onChange={(e) => void handleToggle(svc, e.target.checked)}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Architecture Recommendations Matrix */
        <div className="grid gap-4">
          <div className="rounded-xl border border-border bg-muted/30 p-4 flex items-start gap-3.5">
            <V95HexBadge iconClass="ki-rocket" tone="primary" size="md" />
            <div className="grid gap-1 min-w-0">
              <h3 className="text-sm font-bold text-mono">
                Đánh giá Kiến trúc AWS Hiện tại &amp; Lộ trình Bổ sung Dịch vụ Chịu tải Cao
              </h3>
              <p className="text-xs text-secondary-foreground leading-relaxed">
                Các mục đánh dấu <strong>IaC Ready</strong> đã được tích hợp sẵn trong{' '}
                <code className="font-mono">infra/aws/cloudformation-commercial.yaml</code>. Các dịch vụ{' '}
                <strong>Recommended</strong> được đề xuất bổ sung khi mở rộng nhiều ECS Web/Worker Replicas.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 min-w-0">
            {hub.recommendations.map((rec) => {
              const isReady = rec.status === 'IaC Ready';
              return (
                <article key={rec.id} className="kt-card justify-between min-w-0">
                  <div className="kt-card-content p-5 grid gap-3 min-w-0">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-primary mb-0.5">
                          {rec.category}
                        </div>
                        <h4 className="text-sm font-bold text-mono leading-snug">
                          {rec.serviceName}
                        </h4>
                      </div>
                      <span
                        data-slot="badge"
                        className={`kt-badge kt-badge-sm kt-badge-outline shrink-0 ${
                          isReady ? 'kt-badge-success' : 'kt-badge-primary'
                        }`}
                      >
                        {isReady ? 'Đã có trong CloudFormation' : 'Đề xuất mở rộng'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-dashed border-input bg-muted/20 p-3 grid gap-2 text-xs">
                      <div>
                        <strong className="text-mono">Hiện trạng / Điểm nghẽn: </strong>
                        <span className="text-secondary-foreground">{rec.currentGap}</span>
                      </div>
                      <div>
                        <strong className="text-mono">Giải pháp &amp; Lợi ích: </strong>
                        <span className="text-secondary-foreground">{rec.proposedBenefit}</span>
                      </div>
                    </div>
                  </div>
                  <div className="kt-card-footer justify-between items-center py-2.5 px-5 flex-wrap gap-2 text-xs">
                    <span className="font-semibold text-mono flex items-center gap-1.5">
                      <IconShieldCheck size={13} className="text-primary shrink-0" aria-hidden />
                      <span>{rec.priority}</span>
                    </span>
                    <span className="font-mono text-secondary-foreground truncate">
                      {rec.cloudFormationRef}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Accessible Per-Service Configuration Modal (<dialog>) */}
      <dialog
        ref={modalRef}
        id="bt-aws-service-config-dialog"
        aria-labelledby={`${uid}-modal-title`}
        onKeyDown={handleModalKeyDown}
        onClick={(ev) => {
          if (ev.target === modalRef.current) closeConfigModal();
        }}
        className="bt-admin-portal v95-modal bt-auto-modal"
      >
        {editingService && (
          <div className="kt-card bt-auto-modal-box bt-auto-modal-lg w-full">
            <div className="kt-card-header py-4 px-5 flex items-center justify-between gap-3 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <V95HexBadge iconClass={editingService.iconClass} tone="primary" size="md" />
                <div className="min-w-0">
                  <h3
                    id={`${uid}-modal-title`}
                    className="kt-card-title text-base font-bold text-mono truncate"
                  >
                    Cấu hình: {editingService.title}
                  </h3>
                  <p className="text-xs text-secondary-foreground truncate">
                    {editingService.awsNode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-outline shrink-0"
                aria-label="Đóng cửa sổ cấu hình"
                disabled={modalSaving}
                onClick={closeConfigModal}
              >
                <IconX size={14} aria-hidden />
                <span>Đóng</span>
              </button>
            </div>

            <form autoComplete="off" onSubmit={handleSaveModal}>
              <div className="kt-card-content p-5 grid gap-4 max-h-[70vh] overflow-y-auto">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs font-medium text-red-800 dark:text-red-200"
                  >
                    {modalError}
                  </div>
                )}

                <div className="rounded-lg border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-mono">
                      Trạng thái kích hoạt dịch vụ
                    </div>
                    <div className="text-xs text-secondary-foreground">
                      Áp dụng trực tiếp lên máy chủ ngay sau khi bấm Lưu cấu hình.
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-semibold text-mono">
                      {modalEnabled ? 'Đang bật' : 'Đang tắt'}
                    </span>
                    <input
                      id={`${uid}-modal-enabled`}
                      name="bt_aws_modal_enabled"
                      type="checkbox"
                      className="kt-switch"
                      checked={modalEnabled}
                      disabled={modalSaving}
                      onChange={(e) => setModalEnabled(e.target.checked)}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {editingService.fields.map((field: AwsServiceFieldSpec) => {
                    const inputId = `${uid}-f-${editingService.id}-${field.key}`;
                    if (field.type === 'boolean') {
                      return (
                        <div
                          key={field.key}
                          className="rounded-lg border border-dashed border-input p-3 flex items-center justify-between gap-3 md:col-span-2"
                        >
                          <div className="min-w-0">
                            <label
                              htmlFor={inputId}
                              className="text-xs font-semibold text-mono cursor-pointer block"
                            >
                              {field.label}
                            </label>
                            {field.help && (
                              <p className="text-xs text-secondary-foreground mt-0.5">
                                {field.help}
                              </p>
                            )}
                          </div>
                          <input
                            id={inputId}
                            name={`bt_aws_f_${field.key}`}
                            type="checkbox"
                            className="kt-switch shrink-0"
                            checked={Boolean(modalValues[field.key])}
                            disabled={modalSaving}
                            onChange={(e) =>
                              setModalValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                          />
                        </div>
                      );
                    }

                    if (field.type === 'secret') {
                      const clearing = Boolean(modalClearSecrets[field.key]);
                      return (
                        <div
                          key={field.key}
                          className="rounded-lg border border-input bg-muted/20 p-3.5 grid gap-2 md:col-span-2"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <label
                              htmlFor={inputId}
                              className="text-xs font-semibold text-mono"
                            >
                              {field.label}
                            </label>
                            <span
                              data-slot="badge"
                              className={`kt-badge kt-badge-xs kt-badge-outline ${
                                field.hasSecret ? 'kt-badge-success' : 'kt-badge-secondary'
                              }`}
                            >
                              {field.hasSecret
                                ? `Đã lưu khóa (${field.secretHint || '••••'})`
                                : 'Chưa lưu khóa'}
                            </span>
                          </div>
                          <input
                            id={inputId}
                            name={`bt_aws_sec_${editingService.id}_${field.key}`}
                            type="password"
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-bwignore="true"
                            data-form-type="other"
                            className="kt-input w-full font-mono"
                            placeholder={
                              field.hasSecret
                                ? 'Để trống nếu giữ nguyên khóa hiện tại, hoặc nhập khóa mới để thay thế...'
                                : 'Nhập khóa bí mật mới...'
                            }
                            disabled={modalSaving || clearing}
                            value={modalSecrets[field.key] ?? ''}
                            onChange={(e) =>
                              setModalSecrets((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                          />
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            {field.help && (
                              <span className="text-xs text-secondary-foreground">
                                {field.help}
                              </span>
                            )}
                            {field.hasSecret && (
                              <label className="flex items-center gap-1.5 text-xs font-medium text-secondary-foreground cursor-pointer">
                                <input
                                  id={`${inputId}-clear`}
                                  name={`bt_aws_clr_${field.key}`}
                                  type="checkbox"
                                  className="kt-checkbox"
                                  checked={clearing}
                                  disabled={modalSaving}
                                  onChange={(e) =>
                                    setModalClearSecrets((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>Xóa khóa đã lưu</span>
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (field.type === 'select') {
                      return (
                        <div key={field.key} className="grid gap-1.5">
                          <label
                            htmlFor={inputId}
                            className="text-xs font-semibold text-mono"
                          >
                            {field.label}
                          </label>
                          <select
                            id={inputId}
                            name={`bt_aws_sel_${field.key}`}
                            className="kt-select w-full"
                            disabled={modalSaving}
                            value={String(modalValues[field.key] ?? '')}
                            onChange={(e) =>
                              setModalValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                          >
                            {(field.options || []).map((opt) => (
                              <option key={String(opt.value)} value={String(opt.value)}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {field.help && (
                            <p className="text-xs text-secondary-foreground">{field.help}</p>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={field.key} className="grid gap-1.5">
                        <label
                          htmlFor={inputId}
                          className="text-xs font-semibold text-mono"
                        >
                          {field.label}
                        </label>
                        <input
                          id={inputId}
                          name={`bt_aws_inp_${editingService.id}_${field.key}`}
                          type={field.type === 'number' ? 'number' : 'text'}
                          min={field.min ?? undefined}
                          max={field.max ?? undefined}
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-form-type="other"
                          className="kt-input w-full"
                          disabled={modalSaving}
                          value={String(modalValues[field.key] ?? '')}
                          onChange={(e) =>
                            setModalValues((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                        />
                        {field.help && (
                          <p className="text-xs text-secondary-foreground">{field.help}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {editingService.id === 'aws-ses-email' && (
                  <div className="rounded-lg border border-dashed border-input bg-muted/20 p-3.5 grid gap-2">
                    <label
                      htmlFor={`${uid}-test-email`}
                      className="text-xs font-semibold text-mono"
                    >
                      Gửi Email kiểm tra sau khi lưu (Tùy chọn)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id={`${uid}-test-email`}
                        name="bt_aws_ses_probe_recipient"
                        type="email"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        className="kt-input flex-1 min-w-[220px]"
                        placeholder="Nhập địa chỉ email nhận thử (mặc định gửi tới email Admin)..."
                        value={modalTestEmail}
                        onChange={(e) => setModalTestEmail(e.target.value)}
                      />
                      <button
                        type="button"
                        className="kt-btn kt-btn-sm kt-btn-outline"
                        disabled={modalSaving || probingId === editingService.id}
                        onClick={() => void handleProbe(editingService, modalTestEmail)}
                      >
                        <IconActivity size={13} aria-hidden />
                        <span>
                          {probingId === editingService.id ? 'Đang gửi...' : 'Gửi Email thử'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="kt-card-footer py-3.5 px-5 flex items-center justify-end gap-2.5 border-t border-border">
                <button
                  type="button"
                  className="kt-btn kt-btn-outline"
                  disabled={modalSaving}
                  onClick={closeConfigModal}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="kt-btn kt-btn-primary"
                  disabled={modalSaving}
                >
                  {modalSaving ? 'Đang lưu...' : 'Lưu & Áp dụng trực tiếp'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>
    </div>
  );
}
