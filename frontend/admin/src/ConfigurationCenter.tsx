import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Button, IconButton } from './AdminModuleControls';
import {
  Cpu as IconCpu,
  Database as IconDatabase,
  FileText as IconFileText,
  Globe as IconGlobe,
  Layers as IconLayers,
  Lock as IconLock,
  RefreshCw as IconRefresh,
  Search as IconSearch,
  Settings as IconSettings,
  ShieldCheck as IconShieldCheck,
  Sliders as IconSliders,
  Sparkles as IconSparkles,
  Tag as IconTag,
  Undo2 as IconArrowBackUp,
  X as IconX,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type {
  ConfigAction,
  ConfigField,
  ConfigGroup,
  ConfigHistory,
  ConfigurationCenterProps,
} from './configuration-contracts';
import './configuration-center.css';
import { QualityComparison } from './QualityComparison';

type SecretMode = 'keep' | 'replace' | 'clear';
type SubTab = 'params' | 'embedding' | 'budgets' | 'triage' | 'preview' | 'diversity' | 'history';

function fieldTab(key: string): SubTab {
  if (['seedBonus', 'duplicatePenalty', 'branchPenalty', 'authorPenalty'].includes(key)) return 'diversity';
  if (key.startsWith('embedding')) return 'embedding';
  if (key.startsWith('jev')) return 'triage';
  if (['maxContextChars', 'maxOutputTokens', 'timeoutSeconds'].includes(key)) return 'budgets';
  return 'params';
}

function formatStatus(status: string): string {
  return ({ Available: 'Sẵn sàng', ReadOnly: 'Chỉ xem', Planned: 'Trong lộ trình' } as Record<string, string>)[status] ?? status;
}

type DialogState = { type: 'publish' } | { type: 'rollback'; row: ConfigHistory } | null;

const SECRET_MODE_LABELS: Record<SecretMode, string> = {
  keep: 'Giữ nguyên',
  replace: 'Thay khóa',
  clear: 'Xóa khóa',
};

function groupVisualIcon(kind: string): React.ReactNode {
  switch (kind) {
    case 'site-identity':
      return <IconGlobe size={15} aria-hidden />;
    case 'landing-content':
      return <IconFileText size={15} aria-hidden />;
    case 'pricing-auth-content':
      return <IconTag size={15} aria-hidden />;
    case 'commercial-policy':
      return <IconShieldCheck size={15} aria-hidden />;
    case 'workspace-limits':
      return <IconLayers size={15} aria-hidden />;
    case 'providers':
      return <IconCpu size={15} aria-hidden />;
    case 'collection':
    case 'recovery':
    case 'sources':
      return <IconDatabase size={15} aria-hidden />;
    case 'quality':
    case 'review':
      return <IconSparkles size={15} aria-hidden />;
    case 'graph':
      return <IconSliders size={15} aria-hidden />;
    default:
      return <IconSettings size={15} aria-hidden />;
  }
}

function formatApplyMode(mode: string): string {
  const m = mode.trim().toLowerCase();
  if (m === 'immediate' || m === 'hot' || m === 'hotreload' || m === 'runtime') return 'Áp dụng tức thì';
  if (m === 'nextoperation' || m === 'next_job' || m === 'nextjob' || m === 'next_run' || m === 'queued') return 'Áp dụng ở tác vụ kế tiếp';
  if (m === 'restart' || m === 'restartrequired' || m === 'requires_restart') return 'Cần khởi động lại dịch vụ';
  if (m === 'planned') return 'Trong lộ trình';
  if (m === 'manual') return 'Áp dụng thủ công';
  return mode ? `Chế độ: ${mode}` : 'Mặc định hệ thống';
}

function formatHistoryState(state: string): string {
  const s = state.trim().toLowerCase();
  if (s === 'published') return 'Đã xuất bản';
  if (s === 'draft') return 'Bản nháp';
  if (s === 'rolledback' || s === 'rollback') return 'Đã hoàn tác';
  if (s === 'archived' || s === 'superseded') return 'Đã lưu trữ';
  return state;
}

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

function formatFieldDisplay(field: ConfigField, val: unknown): string {
  if (field.type === 'boolean') return Boolean(val) ? 'Bật (True)' : 'Tắt (False)';
  if (field.type === 'select' && field.options) {
    const matched = field.options.find((o) => o.value === String(val ?? ''));
    if (matched) return `${matched.label} (${matched.value})`;
  }
  if (val === null || val === undefined || val === '') return '—';
  return String(val);
}

function validateNumberField(field: ConfigField, raw: unknown): string | null {
  if (field.type !== 'number') return null;
  const str = typeof raw === 'string' ? raw.trim() : String(raw ?? '');
  if (str === '') return `Vui lòng nhập giá trị số cho "${field.label}".`;
  const num = Number(str);
  if (!Number.isFinite(num)) return `Giá trị "${field.label}" phải là số hợp lệ.`;
  if (field.key === 'jevMinConfidence') {
    const min = field.min ?? 0;
    const max = field.max ?? 1;
    return num < min || num > max ? `"${field.label}" phải nằm trong khoảng từ ${min} đến ${max}.` : null;
  }
  if (field.step && field.step < 1) {
    if (num < (field.min ?? 0) || num > (field.max ?? Number.MAX_VALUE) || Math.abs(num / field.step - Math.round(num / field.step)) > 0.000001)
      return `"${field.label}" cần nằm trong giới hạn và theo bước ${field.step}.`;
    return null;
  }
  if (!Number.isInteger(num)) return `"${field.label}" bắt buộc là số nguyên.`;
  if (field.min !== null && field.min !== undefined && num < field.min) return `"${field.label}" tối thiểu là ${field.min}.`;
  if (field.max !== null && field.max !== undefined && num > field.max) return `"${field.label}" tối đa là ${field.max}.`;
  return null;
}

function maskSecretsInText(text: string, secrets: Record<string, string>): string {
  if (!text) return '';
  let safe = text;
  for (const val of Object.values(secrets)) {
    if (val && val.length > 0 && safe.includes(val)) {
      safe = safe.split(val).join('[ĐÃ ẨN KHÓA]');
    }
  }
  return safe;
}

export function ConfigurationCenter(props: ConfigurationCenterProps) {
  const { groups, selectedKind, theme, busy, error, message, onAction, onRefresh, onQualityPreview } = props;
  const baseId = useId();

  const lastGroupsRef = useRef<ConfigGroup[]>([]);
  if (groups.length > 0) lastGroupsRef.current = groups;
  const displayGroups =
    groups.length > 0
      ? groups
      : (busy || Boolean(error)) && lastGroupsRef.current.length > 0
        ? lastGroupsRef.current
        : [];

  const [activeKindState, setActiveKindState] = useState<string>(() =>
    selectedKind && groups.some((g) => g.kind === selectedKind) ? selectedKind : (groups[0]?.kind ?? ''),
  );
  const prevSelectedKindPropRef = useRef<string | undefined>(selectedKind);

  let effectiveKind = activeKindState;
  if (selectedKind !== prevSelectedKindPropRef.current) {
    prevSelectedKindPropRef.current = selectedKind;
    if (selectedKind && displayGroups.some((g) => g.kind === selectedKind)) {
      effectiveKind = selectedKind;
      if (activeKindState !== selectedKind) {
        setActiveKindState(selectedKind);
      }
    }
  }
  if (!displayGroups.some((g) => g.kind === effectiveKind)) {
    effectiveKind =
      selectedKind && displayGroups.some((g) => g.kind === selectedKind)
        ? selectedKind
        : (displayGroups[0]?.kind ?? '');
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [subTab, setSubTab] = useState<SubTab>('params');
  const [draftsByGroup, setDraftsByGroup] = useState<Record<string, Record<string, unknown>>>({});
  const [dirtyByGroup, setDirtyByGroup] = useState<Record<string, Record<string, boolean>>>({});
  const [secretModes, setSecretModes] = useState<Record<string, SecretMode>>({});
  const [secretBuffers, setSecretBuffers] = useState<Record<string, string>>({});
  const secretBuffersRef = useRef<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<ConfigAction | 'refresh' | null>(null);
  const [dialogState, setDialogState] = useState<DialogState>(null);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const prevEffectiveKindRef = useRef<string>(effectiveKind);

  const clearSecrets = () => {
    secretBuffersRef.current = {};
    setSecretBuffers({});
    setSecretModes({});
  };

  useEffect(() => {
    if (prevEffectiveKindRef.current !== effectiveKind) {
      prevEffectiveKindRef.current = effectiveKind;
      clearSecrets();
      setFieldErrors({});
      setActionError('');
      setDialogState(null);
      setSubTab('params');
    }
  }, [effectiveKind]);

  useEffect(
    () => () => {
      secretBuffersRef.current = {};
    },
    [],
  );

  useLayoutEffect(() => {
    const dialogEl = dialogRef.current;
    if (!dialogEl) return;
    if (dialogState) {
      if (!dialogEl.open) {
        if (typeof dialogEl.showModal === 'function') dialogEl.showModal();
        else dialogEl.setAttribute('open', '');
      }
      dialogEl.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    } else if (dialogEl.open) {
      if (typeof dialogEl.close === 'function') dialogEl.close();
      else dialogEl.removeAttribute('open');
    }
  }, [dialogState]);

  const isBusy = busy || pendingAction !== null;
  const activeGroup = displayGroups.find((g) => g.kind === effectiveKind) ?? null;
  const isAvailable = activeGroup?.status.trim().toLowerCase() === 'available';

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredGroups = displayGroups.filter((g) =>
    normalizedQuery === ''
      ? true
      : `${g.title} ${g.description} ${g.kind}`.toLowerCase().includes(normalizedQuery),
  );

  const getFieldDraftValue = (groupKind: string, field: ConfigField): unknown =>
    dirtyByGroup[groupKind]?.[field.key] ? draftsByGroup[groupKind]?.[field.key] : field.value;

  const handleSelectGroup = (kind: string) => {
    if (kind !== effectiveKind) {
      clearSecrets();
      setFieldErrors({});
      setActionError('');
      setDialogState(null);
    }
    setActiveKindState(kind);
    setSubTab('params');
  };

  const handleGroupTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (filteredGroups.length === 0 || isBusy) return;
    const idx = filteredGroups.findIndex((g) => g.kind === effectiveKind);
    let nextIdx = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      nextIdx = idx < 0 ? 0 : (idx + 1) % filteredGroups.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      nextIdx = idx <= 0 ? filteredGroups.length - 1 : idx - 1;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIdx = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIdx = filteredGroups.length - 1;
    }
    if (nextIdx >= 0) {
      const target = filteredGroups[nextIdx];
      handleSelectGroup(target.kind);
      document.getElementById(`bt-tab-${target.kind}`)?.focus();
    }
  };

  const handleFieldChange = (groupKind: string, field: ConfigField, nextVal: unknown) => {
    setDraftsByGroup((prev) => ({ ...prev, [groupKind]: { ...(prev[groupKind] ?? {}), [field.key]: nextVal } }));
    setDirtyByGroup((prev) => ({ ...prev, [groupKind]: { ...(prev[groupKind] ?? {}), [field.key]: true } }));
    if (field.type === 'number') {
      const err = validateNumberField(field, nextVal);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        if (err) copy[field.key] = err;
        else delete copy[field.key];
        return copy;
      });
    }
  };

  const handleSecretModeChange = (fieldKey: string, mode: SecretMode) => {
    setSecretModes((prev) => ({ ...prev, [fieldKey]: mode }));
    if (mode !== 'replace') {
      const nextBuf = { ...secretBuffersRef.current };
      delete nextBuf[fieldKey];
      secretBuffersRef.current = nextBuf;
      setSecretBuffers(nextBuf);
    }
  };

  const handleSecretInputChange = (fieldKey: string, value: string) => {
    const nextBuf = { ...secretBuffersRef.current, [fieldKey]: value };
    secretBuffersRef.current = nextBuf;
    setSecretBuffers(nextBuf);
  };

  const validateAllGroupFields = (group: ConfigGroup): boolean => {
    const nextErrors: Record<string, string> = {};
    for (const field of group.fields) {
      if (field.type === 'number') {
        const err = validateNumberField(field, getFieldDraftValue(group.kind, field));
        if (err) nextErrors[field.key] = err;
      }
    }
    setFieldErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0];
    if (firstInvalid && group.kind === 'providers') setSubTab(fieldTab(firstInvalid));
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayloadValues = (group: ConfigGroup): Record<string, unknown> => {
    const values: Record<string, unknown> = {};
    for (const field of group.fields) {
      if (field.type === 'secret') {
        const mode: SecretMode = secretModes[field.key] ?? 'keep';
        values[`${field.key}Mode`] = mode;
        values[field.key] = mode === 'replace' ? (secretBuffersRef.current[field.key] ?? '') : '';
      } else if (field.type === 'number') {
        values[field.key] = Number(getFieldDraftValue(group.kind, field));
      } else if (field.type === 'boolean') {
        values[field.key] = Boolean(getFieldDraftValue(group.kind, field));
      } else {
        values[field.key] = String(getFieldDraftValue(group.kind, field) ?? '');
      }
    }
    return values;
  };

  const closeDialog = () => {
    if (isBusy) return;
    setDialogState(null);
    const toRestore = lastFocusedRef.current;
    lastFocusedRef.current = null;
    toRestore?.focus?.();
  };

  const runAction = async (
    group: ConfigGroup,
    action: ConfigAction,
    input: { expectedRevision: number; values?: Record<string, unknown>; targetRevision?: number },
  ) => {
    setActionError('');
    setPendingAction(action);
    try {
      await onAction(group.kind, action, input);
      if (action !== 'validate') clearSecrets();
      if (action === 'publish' || action === 'rollback') {
        setDirtyByGroup((prev) => {
          const copy = { ...prev };
          delete copy[group.kind];
          return copy;
        });
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || 'Yêu cầu xử lý thất bại.');
      setActionError(maskSecretsInText(rawMsg, secretBuffersRef.current));
    } finally {
      setPendingAction(null);
      if (dialogState) {
        setDialogState(null);
        const toRestore = lastFocusedRef.current;
        lastFocusedRef.current = null;
        toRestore?.focus?.();
      }
    }
  };

  const handleRefreshClick = async () => {
    if (isBusy) return;
    setActionError('');
    setPendingAction('refresh');
    try {
      await onRefresh();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || 'Không thể làm mới dữ liệu.');
      setActionError(maskSecretsInText(rawMsg, secretBuffersRef.current));
    } finally {
      setPendingAction(null);
    }
  };

  const handleFormActionClick = (action: 'validate' | 'draft' | 'publish') => {
    if (!activeGroup || !isAvailable || isBusy) return;
    if (!validateAllGroupFields(activeGroup)) return;
    if (action === 'publish') {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
      setDialogState({ type: 'publish' });
      return;
    }
    void runAction(activeGroup, action, { expectedRevision: activeGroup.revision, values: buildPayloadValues(activeGroup) });
  };

  const handleDialogConfirm = () => {
    if (!activeGroup || !dialogState || isBusy) return;
    if (dialogState.type === 'publish') {
      void runAction(activeGroup, 'publish', { expectedRevision: activeGroup.revision, values: buildPayloadValues(activeGroup) });
    } else {
      void runAction(activeGroup, 'rollback', { expectedRevision: activeGroup.revision, targetRevision: dialogState.row.revision });
    }
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog();
      return;
    }
    if (e.key === 'Tab' && dialogRef.current) {
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const visibleError = maskSecretsInText(error || actionError, secretBuffers);
  const visibleMessage = maskSecretsInText(message, secretBuffers);

  return (
    <div className={`bt-configuration-center bt-theme-${theme}`} data-theme={theme}>
      {/* Metronic v9.5.0 settings-enterprise.html Hero Banner Header */}
      <header className="bt-header bt-v95-enterprise-banner">
        <div className="bt-header-lead">
          <div className="bt-v95-hex-badge" aria-hidden="true">
            <svg viewBox="0 0 44 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M16 2.4641C19.7128 0.320509 24.2872 0.320508 28 2.4641L37.6506 8.0359C41.3634 10.1795 43.6506 14.141 43.6506 18.4282V29.5718C43.6506 33.859 41.3634 37.8205 37.6506 39.9641L28 45.5359C24.2872 47.6795 19.7128 47.6795 16 45.5359L6.34937 39.9641C2.63655 37.8205 0.349365 33.859 0.349365 29.5718V18.4282C0.349365 14.141 2.63655 10.1795 6.34937 8.0359L16 2.4641Z"
                className="bt-v95-hex-fill"
              />
              <path
                d="M16.25 2.89711C19.8081 0.842838 24.1919 0.842837 27.75 2.89711L37.4006 8.46891C40.9587 10.5232 43.1506 14.3196 43.1506 18.4282V29.5718C43.1506 33.6804 40.9587 37.4768 37.4006 39.5311L27.75 45.1029C24.1919 47.1572 19.8081 47.1572 16.25 45.1029L6.59937 39.5311C3.04125 37.4768 0.849365 33.6803 0.849365 29.5718V18.4282C0.849365 14.3196 3.04125 10.5232 6.59937 8.46891L16.25 2.89711Z"
                className="bt-v95-hex-stroke"
              />
            </svg>
            <span className="bt-v95-hex-icon">
              <IconSettings size={18} />
            </span>
          </div>
          <div className="bt-header-titles">
            <h2 className="bt-title">Trung tâm Thông số Hệ thống, AI &amp; Quản trị Nội dung (CMS)</h2>
            <p className="bt-subtitle">
              Quản trị tập trung nội dung Trang chủ/Bảng giá/Thông báo, hạn mức thương mại, mô hình AI, bộ điều phối thu thập và đối chiếu phiên bản SHA-256.
            </p>
          </div>
        </div>
        <div className="bt-header-actions">
          <Button
            type="button"
            variant="outline"
            color="neutral"
            size="sm"
            disabled={isBusy}
            loading={pendingAction === 'refresh'}
            startIcon={<IconRefresh size={15} aria-hidden />}
            onClick={handleRefreshClick}
          >
            Làm mới
          </Button>
        </div>
      </header>

      {visibleError && (
        <div className="bt-banner bt-banner-error" role="alert">
          <span>{visibleError}</span>
        </div>
      )}
      {visibleMessage && (
        <div className="bt-banner bt-banner-message" role="status" aria-live="polite">
          <span>{visibleMessage}</span>
        </div>
      )}

      {displayGroups.length === 0 ? (
        <div className="bt-state-box" role={isBusy ? 'status' : undefined}>
          {isBusy
            ? 'Đang tải dữ liệu cấu hình hệ thống...'
            : visibleError
              ? 'Không thể hiển thị nhóm cấu hình do lỗi tải dữ liệu. Vui lòng nhấn Làm mới để thử lại.'
              : 'Chưa có nhóm cấu hình nào được cung cấp từ máy chủ.'}
        </div>
      ) : (
        <div className="bt-workspace">
          <aside className="bt-sidebar" aria-label="Điều hướng nhóm cấu hình">
            <div className="bt-search-wrap">
              <span className="bt-search-icon" aria-hidden="true">
                <IconSearch size={14} />
              </span>
              <Input
                type="search"
                className="bt-search-input"
                aria-label="Tìm kiếm nhóm cấu hình theo tên"
                placeholder="Tìm nhóm cấu hình hoặc nội dung..."
                disabled={isBusy}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span className="bt-search-clear">
                <IconButton
                  type="button"
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  aria-label="Xóa tìm kiếm"
                  disabled={isBusy || !searchQuery}
                  onClick={() => setSearchQuery('')}
                >
                  <IconX size={13} aria-hidden />
                </IconButton>
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Danh sách nhóm cấu hình"
              className="bt-group-tablist"
              onKeyDown={handleGroupTabKeyDown}
            >
              {filteredGroups.length === 0 ? (
                <div className="bt-nav-empty">Không tìm thấy nhóm cấu hình phù hợp.</div>
              ) : (
                filteredGroups.map((group) => {
                  const selected = group.kind === effectiveKind;
                  const groupAvailable = group.status.trim().toLowerCase() === 'available';
                  return (
                    <Button
                      key={group.kind}
                      id={`bt-tab-${group.kind}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`bt-panel-${group.kind}`}
                      tabIndex={selected ? 0 : -1}
                      disabled={isBusy}
                      className="bt-group-tab"
                      onClick={() => handleSelectGroup(group.kind)}
                    >
                      <span className="bt-group-tab-lead">
                        <span className="bt-group-tab-icon">{groupVisualIcon(group.kind)}</span>
                        <span className="bt-group-tab-title">{group.title}</span>
                      </span>
                      <Badge size="xs" color={groupAvailable ? 'primary' : 'secondary'}>
                        {formatStatus(group.status)}
                      </Badge>
                    </Button>
                  );
                })
              )}
            </div>
          </aside>

          {activeGroup && (
            <main
              id={`bt-panel-${activeGroup.kind}`}
              role="tabpanel"
              aria-labelledby={`bt-tab-${activeGroup.kind}`}
              className="bt-panel"
            >
              <div className="bt-panel-header">
                <div className="bt-panel-header-copy">
                  <div className="bt-panel-title-row">
                    <span className="bt-panel-icon-chip" aria-hidden="true">
                      {groupVisualIcon(activeGroup.kind)}
                    </span>
                    <h2 className="bt-panel-title">{activeGroup.title}</h2>
                    <Badge size="sm" color={isAvailable ? 'primary' : 'secondary'}>
                      {formatStatus(activeGroup.status)}
                    </Badge>
                  </div>
                  <p className="bt-panel-desc">{activeGroup.description}</p>
                </div>
                <div className="bt-meta-bar">
                  <span className="bt-meta-item">Phiên bản #{activeGroup.revision}</span>
                  <span className="bt-meta-item">{formatApplyMode(activeGroup.applyMode)}</span>
                </div>
              </div>

              {!isAvailable ? (
                <div className="bt-unavailable-box">
                  <p style={{ margin: '0 0 6px 0', fontWeight: 600 }}>
                    Trạng thái nhóm: {formatStatus(activeGroup.status)}
                  </p>
                  <p style={{ margin: 0 }}>{activeGroup.description}</p>
                  {activeGroup.fields.map((field) => (
                    <label key={field.key} className="bt-field-row">
                      <span className="bt-field-label">{field.label}</span>
                      <Input
                        className="bt-input"
                        disabled
                        readOnly
                        value={
                          field.type === 'secret'
                            ? field.value
                              ? 'Đã cấu hình'
                              : 'Chưa cấu hình'
                            : formatFieldDisplay(field, field.value)
                        }
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <>
                  <div
                    role="tablist"
                    aria-label="Chế độ xem chi tiết"
                    className="bt-subtabs"
                    onKeyDown={(event) => {
                      const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
                      const index = tabs.indexOf(event.target as HTMLButtonElement);
                      const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                      if (offset && index >= 0) {
                        event.preventDefault();
                        const next = tabs[(index + offset + tabs.length) % tabs.length];
                        next.click();
                        next.focus();
                      }
                    }}
                  >
                    {(activeGroup.kind === 'providers'
                      ? [
                          ['params', 'Phân tích'],
                          ['embedding', 'Vector'],
                          ['budgets', 'Ngân sách'],
                          ['triage', 'Phân loại'],
                          ['history', 'Lịch sử'],
                        ]
                      : activeGroup.kind === 'quality'
                        ? [
                            ['params', 'Chấm điểm'],
                            ['diversity', 'Đa dạng mẫu'],
                            ['preview', 'So sánh mẫu'],
                            ['history', 'Lịch sử'],
                          ]
                        : [
                            ['params', 'Thông số'],
                            ['history', 'Lịch sử'],
                          ]
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        type="button"
                        role="tab"
                        id={`${baseId}-tab-${key}`}
                        aria-controls={`${baseId}-settings-panel`}
                        aria-selected={subTab === key}
                        tabIndex={subTab === key ? 0 : -1}
                        disabled={isBusy}
                        className="bt-subtab"
                        onClick={() => setSubTab(key as SubTab)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>

                  {activeGroup.kind === 'quality' && onQualityPreview && (
                    <div hidden={subTab !== 'preview'}>
                      <QualityComparison
                        revision={activeGroup.revision}
                        values={buildPayloadValues(activeGroup)}
                        busy={isBusy}
                        onPreview={onQualityPreview}
                      />
                    </div>
                  )}

                  {subTab === 'preview' ? null : subTab !== 'history' ? (
                    <div className="bt-panel-body-wrap">
                      <div
                        className="bt-fields-grid"
                        id={`${baseId}-settings-panel`}
                        role="tabpanel"
                        aria-labelledby={`${baseId}-tab-${subTab}`}
                      >
                        {activeGroup.fields
                          .filter(
                            (field) =>
                              !['providers', 'quality'].includes(activeGroup.kind) ||
                              fieldTab(field.key) === subTab,
                          )
                          .map((field) => {
                            const inputId = `${baseId}-${activeGroup.kind}-${field.key}`;
                            const helpId = field.help ? `${inputId}-help` : undefined;
                            const errMsg = fieldErrors[field.key];
                            const errId = errMsg ? `${inputId}-err` : undefined;
                            const describedBy = [helpId, errId].filter(Boolean).join(' ') || undefined;

                            if (field.type === 'secret') {
                              const configured = Boolean(field.value);
                              const mode: SecretMode = secretModes[field.key] ?? 'keep';
                              const secretVal = mode === 'replace' ? (secretBuffers[field.key] ?? '') : '';
                              return (
                                <div key={field.key} className="bt-field-row bt-field-row--wide">
                                  <div className="bt-field-top">
                                    <label htmlFor={inputId} className="bt-field-label">
                                      <IconLock
                                        size={13}
                                        aria-hidden
                                        style={{ marginRight: 5, verticalAlign: 'middle' }}
                                      />
                                      {field.label}
                                    </label>
                                    <Badge size="sm" color={configured ? 'primary' : 'secondary'}>
                                      {configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
                                    </Badge>
                                  </div>
                                  {field.help && (
                                    <p id={helpId} className="bt-field-help">
                                      {field.help}
                                    </p>
                                  )}
                                  <RadioGroup
                                    className="bt-secret-fieldset"
                                    disabled={isBusy}
                                    aria-label={`Chế độ khóa cho ${field.label}`}
                                    orientation="horizontal"
                                    value={mode}
                                    onValueChange={(value) =>
                                      handleSecretModeChange(field.key, value as SecretMode)
                                    }
                                  >
                                    {(['keep', 'replace', 'clear'] as const).map((m) => (
                                      <label
                                        key={m}
                                        htmlFor={`${inputId}-${m}`}
                                        className="bt-secret-radio-label"
                                        data-checked={mode === m}
                                      >
                                        <RadioGroupItem id={`${inputId}-${m}`} value={m} />
                                        <span>{SECRET_MODE_LABELS[m]}</span>
                                      </label>
                                    ))}
                                  </RadioGroup>
                                  <Input
                                    id={inputId}
                                    type="password"
                                    className="bt-input"
                                    autoComplete="new-password"
                                    spellCheck={false}
                                    disabled={isBusy || mode !== 'replace'}
                                    aria-describedby={describedBy}
                                    value={secretVal}
                                    placeholder={
                                      mode === 'replace'
                                        ? 'Nhập khóa bảo mật mới...'
                                        : configured
                                          ? '•••••••• (Đang giữ nguyên khóa)'
                                          : 'Chọn "Thay khóa" để nhập khóa mới'
                                    }
                                    onChange={(e) => handleSecretInputChange(field.key, e.target.value)}
                                    onCopy={(e) => e.preventDefault()}
                                    onCut={(e) => e.preventDefault()}
                                  />
                                </div>
                              );
                            }

                            const currentVal = getFieldDraftValue(activeGroup.kind, field);
                            const isWideField = field.type === 'textarea';
                            return (
                              <div
                                key={field.key}
                                className={`bt-field-row ${isWideField ? 'bt-field-row--wide' : ''}`}
                              >
                                <div className="bt-field-top">
                                  <label htmlFor={inputId} className="bt-field-label">
                                    {field.label}
                                  </label>
                                  {field.type === 'number' &&
                                    (field.min != null ||
                                      field.max != null ||
                                      field.key === 'jevMinConfidence') && (
                                      <span className="bt-field-range">
                                        {`Giới hạn ${field.min ?? 0}–${field.max ?? '∞'}, bước ${
                                          field.step ?? (field.key === 'jevMinConfidence' ? 0.01 : 1)
                                        }`}
                                      </span>
                                    )}
                                </div>
                                {field.help && (
                                  <p id={helpId} className="bt-field-help">
                                    {field.help}
                                  </p>
                                )}
                                {field.type === 'boolean' ? (
                                  <label htmlFor={inputId} className="bt-checkbox-label">
                                    <Checkbox
                                      id={inputId}
                                      className="bt-checkbox"
                                      checked={Boolean(currentVal)}
                                      disabled={isBusy}
                                      aria-describedby={describedBy}
                                      onCheckedChange={(checked) =>
                                        handleFieldChange(activeGroup.kind, field, checked === true)
                                      }
                                    />
                                    <span>{Boolean(currentVal) ? 'Đang bật' : 'Đang tắt'}</span>
                                  </label>
                                ) : field.type === 'select' || (field.options && field.options.length > 0) ? (
                                  <select
                                    id={inputId}
                                    className="bt-select"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(activeGroup.kind, field, e.target.value)
                                    }
                                  >
                                    {(field.options ?? []).map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : field.type === 'textarea' ? (
                                  <textarea
                                    id={inputId}
                                    rows={3}
                                    className="bt-textarea"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(activeGroup.kind, field, e.target.value)
                                    }
                                  />
                                ) : field.type === 'number' ? (
                                  <Input
                                    id={inputId}
                                    type="number"
                                    className="bt-input"
                                    min={
                                      field.key === 'jevMinConfidence'
                                        ? (field.min ?? 0)
                                        : (field.min ?? undefined)
                                    }
                                    max={
                                      field.key === 'jevMinConfidence'
                                        ? (field.max ?? 1)
                                        : (field.max ?? undefined)
                                    }
                                    step={field.step ?? (field.key === 'jevMinConfidence' ? 0.01 : 1)}
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-invalid={Boolean(errMsg)}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(activeGroup.kind, field, e.target.value)
                                    }
                                  />
                                ) : (
                                  <Input
                                    id={inputId}
                                    type="text"
                                    className="bt-input"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(activeGroup.kind, field, e.target.value)
                                    }
                                  />
                                )}
                                {errMsg && (
                                  <p id={errId} className="bt-field-error" role="alert">
                                    {errMsg}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                      </div>

                      <div className="bt-actions-bar">
                        <Button
                          type="button"
                          variant="outline"
                          color="neutral"
                          disabled={isBusy}
                          loading={pendingAction === 'validate'}
                          onClick={() => handleFormActionClick('validate')}
                        >
                          Kiểm tra
                        </Button>
                        <Button
                          type="button"
                          variant="soft"
                          color="neutral"
                          disabled={isBusy}
                          loading={pendingAction === 'draft'}
                          onClick={() => handleFormActionClick('draft')}
                        >
                          Lưu nháp
                        </Button>
                        <Button
                          type="button"
                          variant="solid"
                          color="accent"
                          disabled={isBusy}
                          loading={pendingAction === 'publish'}
                          onClick={() => handleFormActionClick('publish')}
                        >
                          Xuất bản
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="bt-history-section">
                      {activeGroup.history.length === 0 ? (
                        <div className="bt-state-box">
                          Chưa có lịch sử phiên bản nào được ghi nhận cho nhóm cấu hình này.
                        </div>
                      ) : (
                        <div className="bt-table-wrap">
                          <Table className="bt-table">
                            <TableHeader>
                              <TableRow>
                                <TableHead scope="col">Phiên bản</TableHead>
                                <TableHead scope="col">Trạng thái</TableHead>
                                <TableHead scope="col">Thời gian (UTC)</TableHead>
                                <TableHead scope="col">Mã băm</TableHead>
                                <TableHead scope="col">Thao tác</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {activeGroup.history.map((row) => {
                                const isPublishedRow = row.state.trim().toLowerCase() === 'published';
                                return (
                                  <TableRow key={`${row.revision}-${row.hash}`}>
                                    <TableCell>
                                      <strong>#{row.revision}</strong>
                                      {row.restoredFrom != null && (
                                        <div style={{ fontSize: 11, color: 'var(--bt-text-muted)' }}>
                                          Khôi phục từ #{row.restoredFrom}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      <Badge size="xs" color={isPublishedRow ? 'primary' : 'secondary'}>
                                        {formatHistoryState(row.state)}
                                      </Badge>
                                    </TableCell>
                                    <TableCell>{formatUtcDate(row.createdUtc)}</TableCell>
                                    <TableCell className="bt-hash-cell">{row.hash || '—'}</TableCell>
                                    <TableCell>
                                      {isPublishedRow ? (
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          color="neutral"
                                          disabled={isBusy}
                                          startIcon={<IconArrowBackUp size={14} aria-hidden />}
                                          onClick={() => {
                                            lastFocusedRef.current =
                                              document.activeElement as HTMLElement | null;
                                            setDialogState({ type: 'rollback', row });
                                          }}
                                        >
                                          Hoàn tác
                                        </Button>
                                      ) : (
                                        <span style={{ fontSize: 12, color: 'var(--bt-text-muted)' }}>
                                          —
                                        </span>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </main>
          )}
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="bt-dialog"
        data-theme={theme}
        aria-labelledby={`${baseId}-dialog-title`}
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
        onKeyDown={handleDialogKeyDown}
      >
        {dialogState && activeGroup && (
          <>
            <div className="bt-dialog-header">
              <h3 id={`${baseId}-dialog-title`} className="bt-dialog-title">
                {dialogState.type === 'rollback'
                  ? 'Xác nhận hoàn tác phiên bản'
                  : 'Xác nhận xuất bản cấu hình'}
              </h3>
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                color="neutral"
                aria-label="Đóng hộp thoại"
                disabled={isBusy}
                onClick={closeDialog}
              >
                <IconX size={16} aria-hidden />
              </IconButton>
            </div>
            <div className="bt-dialog-body">
              <div className="bt-meta-bar">
                <span className="bt-meta-item">Nhóm: {activeGroup.title}</span>
                <span className="bt-meta-item">Phiên bản hiện tại: #{activeGroup.revision}</span>
                <span className="bt-meta-item">{formatApplyMode(activeGroup.applyMode)}</span>
              </div>
              {dialogState.type === 'publish' ? (
                <div className="bt-table-wrap">
                  <Table className="bt-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Thông số</TableHead>
                        <TableHead scope="col">Giá trị hiện tại</TableHead>
                        <TableHead scope="col">Thay đổi xuất bản</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activeGroup.fields.map((field) => {
                        if (field.type === 'secret') {
                          const configured = Boolean(field.value);
                          const mode: SecretMode = secretModes[field.key] ?? 'keep';
                          return (
                            <TableRow key={field.key}>
                              <TableCell>{field.label}</TableCell>
                              <TableCell>{configured ? 'Đã cấu hình' : 'Chưa cấu hình'}</TableCell>
                              <TableCell>
                                <Badge size="xs" color={mode === 'keep' ? 'secondary' : 'primary'}>
                                  {SECRET_MODE_LABELS[mode]}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          );
                        }
                        return (
                          <TableRow key={field.key}>
                            <TableCell>{field.label}</TableCell>
                            <TableCell>{formatFieldDisplay(field, field.value)}</TableCell>
                            <TableCell>
                              <strong>
                                {formatFieldDisplay(
                                  field,
                                  getFieldDraftValue(activeGroup.kind, field),
                                )}
                              </strong>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div>
                  <p style={{ margin: '0 0 8px 0' }}>
                    Bạn sắp hoàn tác cấu hình nhóm <strong>{activeGroup.title}</strong> về phiên bản đã xuất bản{' '}
                    <strong>#{dialogState.row.revision}</strong>.
                  </p>
                  <p className="bt-hash-inline" style={{ margin: 0, color: 'var(--bt-text-secondary)' }}>
                    Mã băm phiên bản đích: {dialogState.row.hash}
                  </p>
                </div>
              )}
            </div>
            <div className="bt-dialog-footer">
              <Button type="button" variant="outline" color="neutral" disabled={isBusy} onClick={closeDialog}>
                Hủy
              </Button>
              <Button
                type="button"
                variant="solid"
                color={dialogState.type === 'rollback' ? 'danger' : 'accent'}
                disabled={isBusy}
                loading={pendingAction === 'publish' || pendingAction === 'rollback'}
                onClick={handleDialogConfirm}
              >
                {dialogState.type === 'rollback' ? 'Xác nhận hoàn tác' : 'Xác nhận xuất bản'}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
export default ConfigurationCenter;
