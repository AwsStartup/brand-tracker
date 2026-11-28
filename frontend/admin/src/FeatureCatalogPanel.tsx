import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2 as IconCheckCircle,
  EyeOff as IconEyeOff,
  History as IconHistory,
  Layers as IconLayers,
  Lock as IconLock,
  RotateCcw as IconReset,
  Save as IconSave,
  Search as IconSearch,
  Sliders as IconSliders,
  Sparkles as IconSparkles,
  Undo2 as IconRollback,
  X as IconX,
} from 'lucide-react';
import type {
  AdminFeatureCatalogPayload,
  FeatureCatalogHistoryRow,
  FeatureCatalogItem,
  FeatureCatalogUpdateInput,
  FeatureModePolicy,
} from './configuration-contracts';
import { V95HexBadge } from './V95HexBadge';

export interface FeatureCatalogPanelProps {
  catalog: AdminFeatureCatalogPayload;
  busy: boolean;
  onSave: (input: FeatureCatalogUpdateInput) => Promise<AdminFeatureCatalogPayload>;
  onReset: (expectedRevision: number) => Promise<AdminFeatureCatalogPayload>;
  onRollback: (expectedRevision: number, targetRevision: number) => Promise<AdminFeatureCatalogPayload>;
  onReload: () => Promise<void>;
}

type FeatureFilter = 'all' | 'core' | 'advanced' | 'disabled';
type PanelTab = 'catalog' | 'history';
type ConfirmDialog =
  | { type: 'reset' }
  | { type: 'rollback'; row: FeatureCatalogHistoryRow }
  | null;

const SECTION_ICON: Record<string, { ki: string; tone: 'primary' | 'success' | 'warning' | 'neutral' }> = {
  navigation: { ki: 'ki-compass', tone: 'primary' },
  conversation: { ki: 'ki-messages', tone: 'success' },
  analysis: { ki: 'ki-chart-simple-2', tone: 'warning' },
  collection_brands: { ki: 'ki-setting-2', tone: 'neutral' },
};

function formatUtcDate(utc: string): string {
  if (!utc) return '—';
  const parsed = new Date(utc);
  if (Number.isNaN(parsed.getTime())) return utc;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(parsed);
}

function formatStateLabel(state: string): string {
  const s = (state || '').trim().toLowerCase();
  if (s === 'published') return 'Đã xuất bản';
  if (s === 'rolledback' || s === 'rollback') return 'Đã hoàn tác';
  if (s === 'draft') return 'Bản nháp';
  return state || '—';
}

/* Metronic v9.5.0 Tailwind Demo 10 Feature Tiering & Visibility Matrix
   Reference: dist/html/demo10/account/members/permissions-toggle.html & account/home/settings-enterprise.html */
export function FeatureCatalogPanel(props: FeatureCatalogPanelProps): React.ReactElement {
  const { catalog, busy, onSave, onReset, onRollback, onReload } = props;
  const baseId = useId();

  const [activeTab, setActiveTab] = useState<PanelTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FeatureFilter>('all');

  const [modePolicy, setModePolicy] = useState<FeatureModePolicy>({
    defaultMode: catalog.modePolicy?.defaultMode === 'advanced' ? 'advanced' : 'basic',
    allowUserModeSwitch: catalog.modePolicy?.allowUserModeSwitch !== false,
  });
  const [draftItems, setDraftItems] = useState<FeatureCatalogItem[]>(() =>
    catalog.items.map((item) => ({ ...item })),
  );

  const [pendingOp, setPendingOp] = useState<'save' | 'reset' | 'rollback' | 'reload' | null>(null);
  const [localError, setLocalError] = useState('');
  const [isConflict, setIsConflict] = useState(false);
  const [localNotice, setLocalNotice] = useState('');
  const [confirmDlg, setConfirmDlg] = useState<ConfirmDialog>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const syncFromServer = (source: AdminFeatureCatalogPayload) => {
    setModePolicy({
      defaultMode: source.modePolicy?.defaultMode === 'advanced' ? 'advanced' : 'basic',
      allowUserModeSwitch: source.modePolicy?.allowUserModeSwitch !== false,
    });
    setDraftItems(source.items.map((item) => ({ ...item })));
    setIsConflict(false);
  };

  useEffect(() => {
    syncFromServer(catalog);
  }, [catalog.revision, catalog.hash]);

  useLayoutEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (confirmDlg) {
      if (!dlg.open) {
        if (typeof dlg.showModal === 'function') dlg.showModal();
        else dlg.setAttribute('open', '');
      }
      dlg.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    } else if (dlg.open) {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }
  }, [confirmDlg]);

  const isBusy = busy || pendingOp !== null;

  const originalByKey = useMemo(() => {
    const map = new Map<string, FeatureCatalogItem>();
    for (const item of catalog.items) map.set(item.key, item);
    return map;
  }, [catalog.items]);

  const changedItems = useMemo(
    () =>
      draftItems.filter((item) => {
        const orig = originalByKey.get(item.key);
        return !orig || orig.tier !== item.tier || orig.enabled !== item.enabled;
      }),
    [draftItems, originalByKey],
  );

  const policyDirty =
    modePolicy.defaultMode !== (catalog.modePolicy?.defaultMode === 'advanced' ? 'advanced' : 'basic') ||
    modePolicy.allowUserModeSwitch !== (catalog.modePolicy?.allowUserModeSwitch !== false);

  const totalDirtyChanges = changedItems.length + (policyDirty ? 1 : 0);

  const liveSummary = useMemo(() => {
    const total = draftItems.length;
    const coreCount = draftItems.filter((i) => i.tier === 'core').length;
    const advancedCount = draftItems.filter((i) => i.tier === 'advanced').length;
    const disabledCount = draftItems.filter((i) => !i.enabled).length;
    const visibleInBasicCount = draftItems.filter((i) => i.enabled && i.tier === 'core').length;
    const visibleInAdvancedCount = draftItems.filter((i) => i.enabled).length;
    return { total, coreCount, advancedCount, disabledCount, visibleInBasicCount, visibleInAdvancedCount };
  }, [draftItems]);

  const sectionsOrdered = useMemo(
    () => [...(catalog.sections || [])].sort((a, b) => a.order - b.order),
    [catalog.sections],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return draftItems.filter((item) => {
      if (filterMode === 'core' && item.tier !== 'core') return false;
      if (filterMode === 'advanced' && item.tier !== 'advanced') return false;
      if (filterMode === 'disabled' && item.enabled) return false;
      if (normalizedQuery) {
        const hay = `${item.title} ${item.description} ${item.key} ${item.surface || ''} ${(item.routes || []).join(' ')}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [draftItems, filterMode, normalizedQuery]);

  const updateItem = (key: string, patch: Partial<Pick<FeatureCatalogItem, 'tier' | 'enabled'>>) => {
    setLocalError('');
    setLocalNotice('');
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.key !== key || item.coreLocked) return item;
        return { ...item, ...patch };
      }),
    );
  };

  const handleSave = async () => {
    if (isBusy) return;
    setLocalError('');
    setLocalNotice('');
    setIsConflict(false);
    setPendingOp('save');
    try {
      const updated = await onSave({
        expectedRevision: catalog.revision,
        modePolicy,
        items: draftItems.map((item) => ({
          key: item.key,
          tier: item.coreLocked ? 'core' : item.tier,
          enabled: item.coreLocked ? true : item.enabled,
          order: item.order,
        })),
      });
      syncFromServer(updated);
      setLocalNotice(
        `Đã xuất bản Danh mục Tính năng phiên bản #${updated.revision} (Chính: ${updated.summary.coreCount} · Nâng cao: ${updated.summary.advancedCount} · Đang tắt: ${updated.summary.disabledCount}). Áp dụng tức thì cho Web Product.`,
      );
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Chưa thể xuất bản danh mục tính năng.';
      setLocalError(msg);
      if (msg.includes('409') || msg.toLowerCase().includes('thay đổi ở phiên khác')) {
        setIsConflict(true);
      }
    } finally {
      setPendingOp(null);
    }
  };

  const closeConfirmDialog = () => {
    if (isBusy) return;
    setConfirmDlg(null);
    const restore = lastFocusedRef.current;
    lastFocusedRef.current = null;
    restore?.focus?.();
  };

  const handleConfirmAction = async () => {
    if (!confirmDlg || isBusy) return;
    setLocalError('');
    setLocalNotice('');
    setIsConflict(false);
    const currentDialog = confirmDlg;
    setPendingOp(currentDialog.type);
    try {
      if (currentDialog.type === 'reset') {
        const updated = await onReset(catalog.revision);
        syncFromServer(updated);
        setLocalNotice(
          `Đã khôi phục mặc định 23 tính năng & chính sách Cơ bản (Phiên bản #${updated.revision}).`,
        );
      } else {
        const updated = await onRollback(catalog.revision, currentDialog.row.revision);
        syncFromServer(updated);
        setLocalNotice(
          `Đã hoàn tác về cấu hình phiên bản #${currentDialog.row.revision} (Xuất bản mới #${updated.revision}).`,
        );
        setActiveTab('catalog');
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Thao tác thất bại. Vui lòng thử lại.';
      setLocalError(msg);
      if (msg.includes('409') || msg.toLowerCase().includes('thay đổi ở phiên khác')) {
        setIsConflict(true);
      }
    } finally {
      setPendingOp(null);
      setConfirmDlg(null);
      const restore = lastFocusedRef.current;
      lastFocusedRef.current = null;
      restore?.focus?.();
    }
  };

  const handleReloadLatest = async () => {
    if (isBusy) return;
    setLocalError('');
    setIsConflict(false);
    setPendingOp('reload');
    try {
      await onReload();
    } catch (err) {
      setLocalError(err instanceof Error && err.message ? err.message : 'Không thể tải lại phiên bản mới nhất.');
    } finally {
      setPendingOp(null);
    }
  };

  return (
    <div id="bt-admin-feature-catalog" className="grid">
      <div className="kt-card-content grid gap-5">
        {/* 1. Upgrade-BG Summary Banner with Metronic v9.5 50px Hexagon Badge */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="flex items-center flex-wrap sm:flex-nowrap justify-between gap-4 p-4 [background-position:121%_41%] bg-no-repeat bg-[length:660px_310px] upgrade-bg">
            <div className="flex items-center gap-3.5 min-w-0">
              <V95HexBadge iconClass="ki-toggle-on" tone="primary" size="lg" />
              <div className="min-w-0 grid gap-1">
                <div className="flex items-center flex-wrap gap-2">
                  <h3 className="text-sm font-bold text-mono">
                    Quản trị Phân tầng Cơ bản / Nâng cao &amp; Ẩn/Hiện Tính năng
                  </h3>
                  <span
                    data-slot="badge"
                    className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary tabular-nums"
                  >
                    Phiên bản #{catalog.revision}
                  </span>
                  {totalDirtyChanges > 0 && (
                    <span
                      data-slot="badge"
                      className="kt-badge kt-badge-xs kt-badge-outline kt-badge-warning tabular-nums"
                    >
                      {totalDirtyChanges} thay đổi chưa lưu
                    </span>
                  )}
                </div>
                <p className="text-xs text-secondary-foreground">
                  Điều chỉnh tức thì những tính năng nào hiển thị ở chế độ Cơ bản (Core), Nâng cao (Advanced) hoặc tắt hoàn toàn trên toàn Web Product.
                </p>
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-outline bg-background"
                disabled={isBusy}
                onClick={() => {
                  lastFocusedRef.current = document.activeElement as HTMLElement | null;
                  setConfirmDlg({ type: 'reset' });
                }}
              >
                <IconReset size={14} aria-hidden />
                <span>Khôi phục mặc định</span>
              </button>
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-primary"
                disabled={isBusy}
                onClick={() => void handleSave()}
              >
                <IconSave size={14} aria-hidden />
                <span>{pendingOp === 'save' ? 'Đang xuất bản...' : 'Lưu & Xuất bản'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 2. Alerts (Error / 409 Conflict Preserving Draft / Success Notice) */}
        {localError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3.5 flex items-center justify-between flex-wrap gap-3 text-xs font-medium text-red-800 dark:text-red-200"
          >
            <span>{localError}</span>
            {isConflict && (
              <button
                type="button"
                className="kt-btn kt-btn-xs kt-btn-outline bg-background"
                disabled={isBusy}
                onClick={() => void handleReloadLatest()}
              >
                Tải lại phiên bản mới nhất
              </button>
            )}
          </div>
        )}
        {localNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-green-500/40 bg-green-50/70 dark:bg-green-950/30 p-3.5 text-xs font-medium text-green-800 dark:text-green-200"
          >
            {localNotice}
          </div>
        )}

        {/* 3. 4 Executive KPI Cards (Total 23, Core, Advanced, Disabled) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" aria-label="Thống kê phân loại tính năng">
          {[
            {
              label: 'Tổng tính năng',
              value: liveSummary.total,
              sub: `Hiển thị Nâng cao: ${liveSummary.visibleInAdvancedCount}`,
              icon: <IconLayers size={16} aria-hidden />,
              chip: 'bg-primary/10 text-primary',
            },
            {
              label: 'Chức năng chính (Core)',
              value: liveSummary.coreCount,
              sub: `Hiển thị Cơ bản: ${liveSummary.visibleInBasicCount}`,
              icon: <IconCheckCircle size={16} aria-hidden />,
              chip: 'bg-green-500/10 text-green-600 dark:text-green-400',
            },
            {
              label: 'Chức năng Nâng cao',
              value: liveSummary.advancedCount,
              sub: 'Ẩn mặc định ở chế độ Cơ bản',
              icon: <IconSparkles size={16} aria-hidden />,
              chip: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400',
            },
            {
              label: 'Đang tắt (Ẩn hoàn toàn)',
              value: liveSummary.disabledCount,
              sub: 'Không hiển thị trên mọi chế độ',
              icon: <IconEyeOff size={16} aria-hidden />,
              chip: liveSummary.disabledCount > 0
                ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                : 'bg-muted text-secondary-foreground',
            },
          ].map((kpi) => (
            <article key={kpi.label} className="kt-card p-3.5 flex flex-col justify-between gap-2 bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-secondary-foreground">{kpi.label}</span>
                <span
                  className={`inline-flex items-center justify-center size-8 rounded-lg shrink-0 ${kpi.chip}`}
                  aria-hidden="true"
                >
                  {kpi.icon}
                </span>
              </div>
              <div>
                <strong className="text-2xl font-bold text-mono tabular-nums leading-none block">
                  {kpi.value}
                </strong>
                <span className="text-[11px] text-muted-foreground tabular-nums block mt-1">{kpi.sub}</span>
              </div>
            </article>
          ))}
        </div>

        {/* 4. Global Mode Policy Card (defaultMode + allowUserModeSwitch) */}
        <section className="kt-card bg-muted/30" aria-label="Chính sách chế độ hiển thị toàn hệ thống">
          <div className="kt-card-header py-3 flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center size-8 rounded-lg bg-primary/10 text-primary shrink-0">
                <IconSliders size={15} aria-hidden />
              </span>
              <div>
                <h4 className="text-sm font-bold text-mono">Chính sách Chế độ hiển thị (Mode Policy)</h4>
                <p className="text-xs text-secondary-foreground">
                  Áp dụng làm chế độ mặc định và quyền tự chuyển đổi Cơ bản / Nâng cao trên thanh Header của người dùng.
                </p>
              </div>
            </div>
            <span
              data-slot="badge"
              className={`kt-badge kt-badge-sm kt-badge-outline ${
                modePolicy.allowUserModeSwitch ? 'kt-badge-success' : 'kt-badge-warning'
              }`}
            >
              {modePolicy.allowUserModeSwitch
                ? 'User được tự chuyển chế độ'
                : `Khóa cứng chế độ: ${modePolicy.defaultMode === 'advanced' ? 'Nâng cao' : 'Cơ bản'}`}
            </span>
          </div>
          <div className="kt-card-content grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="rounded-xl border border-border bg-background p-3.5 grid gap-2">
              <label htmlFor={`${baseId}-default-mode`} className="kt-form-label text-xs font-semibold text-mono">
                Chế độ mặc định toàn hệ thống (defaultMode)
              </label>
              <select
                id={`${baseId}-default-mode`}
                className="kt-select"
                disabled={isBusy}
                value={modePolicy.defaultMode}
                onChange={(e) => {
                  setLocalError('');
                  setLocalNotice('');
                  setModePolicy((prev) => ({
                    ...prev,
                    defaultMode: e.target.value === 'advanced' ? 'advanced' : 'basic',
                  }));
                }}
              >
                <option value="basic">Cơ bản (Basic — Tinh gọn 1-Click AI &amp; Điểm nóng)</option>
                <option value="advanced">Nâng cao (Advanced — Mở đầy đủ tab chuyên viên &amp; Đồ thị)</option>
              </select>
              <p className="text-[11px] text-muted-foreground">
                Người dùng mới (hoặc khi khóa công tắc đổi chế độ) sẽ luôn vào chế độ này.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background p-3.5 flex items-center justify-between gap-3">
              <div className="grid gap-1 min-w-0">
                <label
                  htmlFor={`${baseId}-allow-switch`}
                  className="kt-form-label text-xs font-semibold text-mono cursor-pointer"
                >
                  Cho phép người dùng tự đổi chế độ (allowUserModeSwitch)
                </label>
                <p className="text-[11px] text-muted-foreground">
                  Khi tắt, công tắc <strong>Cơ bản | Nâng cao</strong> trên Header sẽ ẩn và toàn bộ người dùng bị áp cứng theo chế độ mặc định.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id={`${baseId}-allow-switch`}
                  type="checkbox"
                  className="kt-switch"
                  disabled={isBusy}
                  checked={modePolicy.allowUserModeSwitch}
                  onChange={(e) => {
                    setLocalError('');
                    setLocalNotice('');
                    setModePolicy((prev) => ({ ...prev, allowUserModeSwitch: e.target.checked }));
                  }}
                />
                <span className="text-xs font-semibold text-foreground whitespace-nowrap">
                  {modePolicy.allowUserModeSwitch ? 'Đang bật' : 'Đang khóa'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Metronic v9.5 Sub-tabs (Danh mục tính năng vs Lịch sử phiên bản) */}
        <div
          role="tablist"
          aria-label="Phân mục quản trị danh mục tính năng"
          className="kt-tabs kt-tabs-line border-b border-border gap-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            className={`kt-tab-toggle py-3 text-sm font-semibold cursor-pointer ${
              activeTab === 'catalog' ? 'active text-primary' : 'text-secondary-foreground'
            }`}
            onClick={() => setActiveTab('catalog')}
          >
            Danh mục {liveSummary.total} tính năng ({sectionsOrdered.length} nhóm)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={`kt-tab-toggle py-3 text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'history' ? 'active text-primary' : 'text-secondary-foreground'
            }`}
            onClick={() => setActiveTab('history')}
          >
            <IconHistory size={14} aria-hidden />
            <span>Lịch sử xuất bản &amp; Hoàn tác ({catalog.history?.length || 0})</span>
          </button>
        </div>

        {activeTab === 'catalog' ? (
          <div className="grid gap-4">
            {/* Search & Filter Toolbar */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <label className="kt-input w-full sm:w-72">
                <IconSearch size={14} aria-hidden className="text-muted-foreground shrink-0" />
                <input
                  type="search"
                  aria-label="Tìm tính năng theo tên hoặc mã"
                  placeholder="Tìm tên tính năng, mã key, route..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="kt-btn kt-btn-xs kt-btn-icon kt-btn-ghost -me-1"
                    aria-label="Xóa từ khóa lọc"
                    onClick={() => setSearchQuery('')}
                  >
                    <IconX size={13} aria-hidden />
                  </button>
                )}
              </label>

              <div className="flex items-center flex-wrap gap-1.5" role="group" aria-label="Lọc theo phân tầng">
                {([
                  ['all', `Tất cả (${liveSummary.total})`],
                  ['core', `Chính (${liveSummary.coreCount})`],
                  ['advanced', `Nâng cao (${liveSummary.advancedCount})`],
                  ['disabled', `Đang tắt (${liveSummary.disabledCount})`],
                ] as [FeatureFilter, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`kt-btn kt-btn-xs ${
                      filterMode === key ? 'kt-btn-primary' : 'kt-btn-outline'
                    }`}
                    aria-pressed={filterMode === key}
                    onClick={() => setFilterMode(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Grouped Section Tables */}
            {sectionsOrdered.map((sec) => {
              const secItems = filteredItems.filter((item) => item.section === sec.key);
              if (secItems.length === 0) return null;
              const secAll = draftItems.filter((item) => item.section === sec.key);
              const secEnabledCount = secAll.filter((i) => i.enabled).length;
              const visual = SECTION_ICON[sec.key] || { ki: 'ki-category', tone: 'primary' as const };

              return (
                <section
                  key={sec.key}
                  className="kt-card"
                  aria-label={`Nhóm tính năng ${sec.title}`}
                >
                  <div className="kt-card-header py-3.5 flex-wrap gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <V95HexBadge iconClass={visual.ki} tone={visual.tone} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                          <h4 className="kt-card-title text-sm font-bold text-mono">{sec.title}</h4>
                          <span
                            data-slot="badge"
                            className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary tabular-nums"
                          >
                            {secEnabledCount}/{secAll.length} đang bật
                          </span>
                        </div>
                        <p className="text-xs text-secondary-foreground mt-0.5">{sec.description}</p>
                      </div>
                    </div>
                  </div>

                  <div className="kt-card-table kt-scrollable-x-auto">
                    <table className="kt-table table-auto kt-table-border w-full">
                      <thead>
                        <tr className="bg-accent/60">
                          <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4 min-w-[280px]">
                            Tính năng &amp; Phạm vi
                          </th>
                          <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4 min-w-[180px]">
                            Phân loại (Tier)
                          </th>
                          <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4 min-w-[130px]">
                            Bật / Tắt
                          </th>
                          <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4 min-w-[165px]">
                            Hiển thị thực tế
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {secItems.map((item) => {
                          const orig = originalByKey.get(item.key);
                          const rowDirty = Boolean(orig && (orig.tier !== item.tier || orig.enabled !== item.enabled));
                          const showInBasic = item.enabled && item.tier === 'core';
                          const showInAdv = item.enabled;

                          return (
                            <tr
                              key={item.key}
                              className={rowDirty ? 'bg-primary/5' : undefined}
                              data-feature-key={item.key}
                            >
                              <td className="py-3 px-4 align-top">
                                <div className="grid gap-1">
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    <strong className="text-sm font-semibold text-mono">{item.title}</strong>
                                    {item.coreLocked && (
                                      <span
                                        data-slot="badge"
                                        className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary inline-flex items-center gap-1"
                                        title="Tính năng điều hướng nền tảng luôn bật ở nhóm Chức năng chính để bảo toàn luồng cốt lõi."
                                      >
                                        <IconLock size={11} aria-hidden />
                                        <span>Khóa nền tảng</span>
                                      </span>
                                    )}
                                    {rowDirty && (
                                      <span
                                        data-slot="badge"
                                        className="kt-badge kt-badge-xs kt-badge-outline kt-badge-warning"
                                      >
                                        Đã chỉnh
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-secondary-foreground leading-relaxed">
                                    {item.description}
                                  </p>
                                  <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                                    <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-muted text-secondary-foreground">
                                      {item.key}
                                    </code>
                                    {item.surface && (
                                      <span className="text-[11px] font-mono text-muted-foreground">
                                        {item.surface}
                                      </span>
                                    )}
                                    {Array.isArray(item.routes) && item.routes.length > 0 && (
                                      <span className="text-[11px] font-mono text-muted-foreground">
                                        · {item.routes.join(', ')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle">
                                <select
                                  aria-label={`Phân loại tầng cho ${item.title}`}
                                  className="kt-select kt-select-sm w-44"
                                  value={item.tier}
                                  disabled={isBusy || item.coreLocked}
                                  title={
                                    item.coreLocked
                                      ? 'Mục điều hướng nền tảng luôn cố định ở Chức năng chính (Core).'
                                      : 'Chọn hiển thị ở Chức năng chính (Core) hoặc ẩn vào Nâng cao (Advanced).'
                                  }
                                  onChange={(e) =>
                                    updateItem(item.key, {
                                      tier: e.target.value === 'core' ? 'core' : 'advanced',
                                    })
                                  }
                                >
                                  <option value="core">Chức năng chính (Core)</option>
                                  <option value="advanced">Nâng cao (Advanced)</option>
                                </select>
                              </td>

                              <td className="py-3 px-4 align-middle">
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="kt-switch kt-switch-sm"
                                    aria-label={`Bật hoặc tắt tính năng ${item.title}`}
                                    checked={item.enabled}
                                    disabled={isBusy || item.coreLocked}
                                    onChange={(e) =>
                                      updateItem(item.key, { enabled: e.target.checked })
                                    }
                                  />
                                  <span
                                    className={`text-xs font-semibold ${
                                      item.enabled ? 'text-foreground' : 'text-muted-foreground'
                                    }`}
                                  >
                                    {item.coreLocked ? 'Luôn bật' : item.enabled ? 'Đang bật' : 'Đang tắt'}
                                  </span>
                                </label>
                              </td>

                              <td className="py-3 px-4 align-middle">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    data-slot="badge"
                                    className={`kt-badge kt-badge-xs kt-badge-outline ${
                                      showInBasic ? 'kt-badge-success' : 'kt-badge-secondary'
                                    }`}
                                  >
                                    Cơ bản: {showInBasic ? 'Hiện' : 'Ẩn'}
                                  </span>
                                  <span
                                    data-slot="badge"
                                    className={`kt-badge kt-badge-xs kt-badge-outline ${
                                      showInAdv ? 'kt-badge-primary' : 'kt-badge-destructive'
                                    }`}
                                  >
                                    Nâng cao: {showInAdv ? 'Hiện' : 'Ẩn'}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-secondary-foreground">
                Không có tính năng nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>
        ) : (
          /* History & Rollback Tab */
          <div className="kt-card">
            <div className="kt-card-header py-3.5">
              <h4 className="kt-card-title text-sm font-bold text-mono">
                Lịch sử xuất bản Danh mục Tính năng (50 phiên bản gần nhất)
              </h4>
            </div>
            <div className="kt-card-table kt-scrollable-x-auto">
              {!catalog.history || catalog.history.length === 0 ? (
                <div className="p-6 text-center text-sm text-secondary-foreground">
                  Đang sử dụng bộ mặc định gốc (Phiên bản #0). Lịch sử sẽ được ghi nhận ngay sau lần xuất bản đầu tiên.
                </div>
              ) : (
                <table className="kt-table table-auto kt-table-border w-full">
                  <thead>
                    <tr className="bg-accent/60">
                      <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4">
                        Phiên bản
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4">
                        Trạng thái
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4">
                        Thời gian
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4">
                        Mã băm SHA-256
                      </th>
                      <th scope="col" className="text-start text-xs font-semibold py-2.5 px-4">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.history.map((row) => {
                      const isPublished = (row.state || '').trim().toLowerCase() === 'published';
                      const isCurrent = row.revision === catalog.revision;
                      return (
                        <tr key={`${row.revision}-${row.hash}`}>
                          <td className="py-3 px-4 tabular-nums">
                            <strong className="text-mono">#{row.revision}</strong>
                            {isCurrent && (
                              <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary ms-2">
                                Hiện tại
                              </span>
                            )}
                            {row.restoredFrom != null && (
                              <div className="text-xs text-muted-foreground">
                                Khôi phục từ #{row.restoredFrom}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              data-slot="badge"
                              className={`kt-badge kt-badge-xs kt-badge-outline ${
                                isPublished ? 'kt-badge-success' : 'kt-badge-secondary'
                              }`}
                            >
                              {formatStateLabel(row.state)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums">
                            {formatUtcDate(row.createdUtc)}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-secondary-foreground">
                            {row.hash || '—'}
                          </td>
                          <td className="py-3 px-4">
                            {isPublished && !isCurrent ? (
                              <button
                                type="button"
                                className="kt-btn kt-btn-xs kt-btn-outline"
                                disabled={isBusy}
                                onClick={() => {
                                  lastFocusedRef.current = document.activeElement as HTMLElement | null;
                                  setConfirmDlg({ type: 'rollback', row });
                                }}
                              >
                                <IconRollback size={13} aria-hidden />
                                <span>Hoàn tác</span>
                              </button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 6. Sticky / Bottom Action Bar */}
      <div className="kt-card-footer justify-between flex-wrap gap-3">
        <div className="text-xs text-secondary-foreground tabular-nums">
          {totalDirtyChanges > 0
            ? `Đang có ${totalDirtyChanges} thay đổi chưa xuất bản (Cơ sở kiểm soát xung đột: expectedRevision = ${catalog.revision}).`
            : `Đã đồng bộ phiên bản #${catalog.revision} · Cơ bản hiển thị ${liveSummary.visibleInBasicCount}/${liveSummary.total} tính năng.`}
        </div>
        <div className="flex items-center flex-wrap gap-2">
          {totalDirtyChanges > 0 && (
            <button
              type="button"
              className="kt-btn kt-btn-sm kt-btn-outline"
              disabled={isBusy}
              onClick={() => syncFromServer(catalog)}
            >
              Hủy thay đổi nháp
            </button>
          )}
          <button
            type="button"
            className="kt-btn kt-btn-sm kt-btn-outline"
            disabled={isBusy}
            onClick={() => {
              lastFocusedRef.current = document.activeElement as HTMLElement | null;
              setConfirmDlg({ type: 'reset' });
            }}
          >
            <IconReset size={14} aria-hidden />
            <span>Khôi phục mặc định</span>
          </button>
          <button
            type="button"
            className="kt-btn kt-btn-sm kt-btn-primary"
            disabled={isBusy}
            onClick={() => void handleSave()}
          >
            <IconSave size={14} aria-hidden />
            <span>{pendingOp === 'save' ? 'Đang xuất bản...' : 'Lưu & Xuất bản'}</span>
          </button>
        </div>
      </div>

      {/* 7. Native Metronic v9.5 Confirmation Modal for Reset / Rollback */}
      <dialog
        ref={dialogRef}
        className="v95-modal"
        aria-labelledby={`${baseId}-fc-dlg-title`}
        onCancel={(e) => {
          e.preventDefault();
          closeConfirmDialog();
        }}
      >
        {confirmDlg && (
          <div className="grid">
            <div className="kt-card-header py-4 px-5">
              <h3 id={`${baseId}-fc-dlg-title`} className="kt-card-title text-base font-bold text-mono">
                {confirmDlg.type === 'reset'
                  ? 'Khôi phục danh mục tính năng về mặc định?'
                  : `Hoàn tác về phiên bản #${confirmDlg.row.revision}?`}
              </h3>
            </div>
            <div className="kt-card-content p-5 text-sm text-secondary-foreground grid gap-2">
              {confirmDlg.type === 'reset' ? (
                <p>
                  Toàn bộ 23 tính năng và Chính sách Chế độ hiển thị sẽ được đưa về thiết lập chuẩn mặc định (Chế độ Cơ bản, cho phép người dùng chuyển đổi, 10 mục Core / 13 mục Advanced). Thay đổi được xuất bản thành phiên bản mới và có thể hoàn tác lại sau.
                </p>
              ) : (
                <p>
                  Hệ thống sẽ khôi phục toàn bộ xếp loại &amp; bật/tắt tính năng từ phiên bản <strong>#{confirmDlg.row.revision}</strong> (xuất bản lúc {formatUtcDate(confirmDlg.row.createdUtc)}) và áp dụng ngay cho Web Product.
                </p>
              )}
            </div>
            <div className="kt-card-footer justify-end gap-2.5 px-5 py-3.5">
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-outline"
                disabled={isBusy}
                onClick={closeConfirmDialog}
              >
                Hủy
              </button>
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-primary"
                disabled={isBusy}
                onClick={() => void handleConfirmAction()}
              >
                {confirmDlg.type === 'reset' ? 'Xác nhận khôi phục mặc định' : 'Xác nhận hoàn tác'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
