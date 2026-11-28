import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity as IconActivity,
  Cpu as IconCpu,
  Database as IconDatabase,
  FileText as IconFileText,
  Filter as IconFilter,
  Globe as IconGlobe,
  KeyRound as IconKeyRound,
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
import type {
  AdminFeatureCatalogPayload,
  BedrockEmbeddingModel,
  BedrockExtractionModel,
  ConfigAction,
  ConfigField,
  ConfigGroup,
  ConfigHistory,
  ConfigurationCenterProps,
  FeatureCatalogUpdateInput,
  IntelligenceProbeResult,
  OAuthGatewayUpdateInput,
} from './configuration-contracts';
import { BedrockCatalogStrip, LiveProbeCard } from './BedrockAssistantPanel';
import { FeatureCatalogPanel } from './FeatureCatalogPanel';
import { OAuthGatewaysPanel } from './OAuthGatewaysPanel';
import { PipelineSimulator } from './PipelineSimulator';
import { QualityComparison } from './QualityComparison';

type SecretMode = 'keep' | 'replace' | 'clear' | 'iam';
type SubTab =
  | 'params'
  | 'embedding'
  | 'budgets'
  | 'triage'
  | 'preview'
  | 'diversity'
  | 'layer1'
  | 'layer2'
  | 'layer3'
  | 'layer4'
  | 'layer5'
  | 'simulator'
  | 'history';

const PIPELINE_LAYER_KEYS: Record<'layer1' | 'layer2' | 'layer3' | 'layer4' | 'layer5', readonly string[]> = {
  layer1: ['filterPlaceholders', 'filterGiveawaySpam', 'filterAffiliatePromo', 'minMeaningfulChars'],
  layer2: ['enforceApprovedBrandProfile', 'retainAmbiguousBrandMentions'],
  layer3: ['semanticDedupeEnabled', 'semanticDedupeCosineThreshold'],
  layer4: [
    'localSentimentEnabled',
    'polarityDeadzoneMargin',
    'minPolarizedConfidence',
    'clauseMixedSplittingEnabled',
    'negativePriorityBoost',
    'clauseMixedPriorityBoost',
    'skipPurePraiseInExtraction',
    'praiseSkipMinConfidence',
  ],
  layer5: [
    'maxCandidatePosts',
    'maxSampledComments',
    'verifyCitationsStrict',
    'generatePlaybooks',
    'maxPlaybookActionsPerFinding',
  ],
};

function fieldTab(kind: string, key: string): SubTab {
  if (kind === 'pipeline') {
    for (const [layer, keys] of Object.entries(PIPELINE_LAYER_KEYS) as [
      'layer1' | 'layer2' | 'layer3' | 'layer4' | 'layer5',
      readonly string[],
    ][]) {
      if (keys.includes(key)) return layer;
    }
    return 'layer1';
  }
  if (['seedBonus', 'duplicatePenalty', 'branchPenalty', 'authorPenalty'].includes(key)) return 'diversity';
  if (key.startsWith('embedding')) return 'embedding';
  if (key.startsWith('jev')) return 'triage';
  if (['maxContextChars', 'maxOutputTokens', 'timeoutSeconds'].includes(key)) return 'budgets';
  return 'params';
}

function defaultSubTabForKind(kind: string): SubTab {
  return kind === 'pipeline' ? 'layer1' : 'params';
}

function formatStatus(status: string): string {
  return (
    ({ Available: 'Sẵn sàng', ReadOnly: 'Chỉ xem', Planned: 'Trong lộ trình' } as Record<string, string>)[status] ??
    status
  );
}

type DialogState = { type: 'publish' } | { type: 'rollback'; row: ConfigHistory } | null;

const SECRET_MODE_LABELS: Record<SecretMode, string> = {
  keep: 'Giữ nguyên',
  replace: 'Thay khóa',
  clear: 'Xóa khóa',
  iam: 'IAM Role / AWS Profile',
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
    case 'pipeline':
      return <IconFilter size={15} aria-hidden />;
    case 'oauth-gateways':
      return <IconKeyRound size={15} aria-hidden />;
    case 'ui-feature-catalog':
      return <IconSliders size={15} aria-hidden />;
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
  if (m === 'nextoperation' || m === 'next_job' || m === 'nextjob' || m === 'next_run' || m === 'queued')
    return 'Áp dụng ở tác vụ kế tiếp';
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
    const matched = field.options.find((o) => String(o.value) === String(val ?? ''));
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
    if (
      num < (field.min ?? 0) ||
      num > (field.max ?? Number.MAX_VALUE) ||
      Math.abs(num / field.step - Math.round(num / field.step)) > 0.000001
    )
      return `"${field.label}" cần nằm trong giới hạn và theo bước ${field.step}.`;
    return null;
  }
  if (!Number.isInteger(num)) return `"${field.label}" bắt buộc là số nguyên.`;
  if (field.min !== null && field.min !== undefined && num < field.min)
    return `"${field.label}" tối thiểu là ${field.min}.`;
  if (field.max !== null && field.max !== undefined && num > field.max)
    return `"${field.label}" tối đa là ${field.max}.`;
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

/* Metronic v9.5.0 Demo 10 Enterprise Settings (account/home/settings-enterprise.html & settings-sidebar.html) */
export function ConfigurationCenter(props: ConfigurationCenterProps) {
  const {
    groups,
    selectedKind,
    theme,
    busy,
    error,
    message,
    onAction,
    onRefresh,
    onQualityPreview,
    bedrockCatalog,
    onProbeIntelligence,
    pipelineRuntime,
    onPipelinePreview,
    oauthGateways,
    onSaveOAuthGateways,
    featureCatalog,
    onSaveFeatureCatalog,
    onResetFeatureCatalog,
    onRollbackFeatureCatalog,
  } = props;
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
  const [subTab, setSubTab] = useState<SubTab>(() => defaultSubTabForKind(effectiveKind));
  const [draftsByGroup, setDraftsByGroup] = useState<Record<string, Record<string, unknown>>>({});
  const [dirtyByGroup, setDirtyByGroup] = useState<Record<string, Record<string, boolean>>>({});
  const [secretModes, setSecretModes] = useState<Record<string, SecretMode>>({});
  const [secretBuffers, setSecretBuffers] = useState<Record<string, string>>({});
  const secretBuffersRef = useRef<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<ConfigAction | 'refresh' | 'probe' | null>(null);
  const [dialogState, setDialogState] = useState<DialogState>(null);
  const [probeEmbedding, setProbeEmbedding] = useState<boolean>(true);
  const [probeResult, setProbeResult] = useState<IntelligenceProbeResult | null>(null);
  const [probeError, setProbeError] = useState<string>('');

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
      setProbeResult(null);
      setProbeError('');
      setSubTab(defaultSubTabForKind(effectiveKind));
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
      setProbeResult(null);
      setProbeError('');
    }
    setActiveKindState(kind);
    setSubTab(defaultSubTabForKind(kind));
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

  const patchGroupFields = (groupKind: string, patch: Record<string, unknown>) => {
    setDraftsByGroup((prev) => ({
      ...prev,
      [groupKind]: { ...(prev[groupKind] ?? {}), ...patch },
    }));
    setDirtyByGroup((prev) => {
      const nextFlags: Record<string, boolean> = { ...(prev[groupKind] ?? {}) };
      for (const key of Object.keys(patch)) nextFlags[key] = true;
      return { ...prev, [groupKind]: nextFlags };
    });
  };

  const handleFieldChange = (groupKind: string, field: ConfigField, nextVal: unknown) => {
    setDraftsByGroup((prev) => ({ ...prev, [groupKind]: { ...(prev[groupKind] ?? {}), [field.key]: nextVal } }));
    setDirtyByGroup((prev) => ({ ...prev, [groupKind]: { ...(prev[groupKind] ?? {}), [field.key]: true } }));
    if (groupKind === 'providers') {
      if (field.key === 'extractionProvider' && String(nextVal) !== 'Bedrock' && secretModes.extractionApiKey === 'iam') {
        handleSecretModeChange('extractionApiKey', 'keep');
      }
      if (field.key === 'embeddingProvider' && String(nextVal) !== 'Bedrock' && secretModes.embeddingApiKey === 'iam') {
        handleSecretModeChange('embeddingApiKey', 'keep');
      }
    }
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

  const getProviderDraftValue = (group: ConfigGroup, key: 'extractionProvider' | 'embeddingProvider'): string => {
    const field = group.fields.find((f) => f.key === key);
    return field ? String(getFieldDraftValue(group.kind, field) ?? '') : '';
  };

  const isBedrockSecretField = (group: ConfigGroup, fieldKey: string): boolean => {
    if (group.kind !== 'providers') return false;
    if (fieldKey === 'extractionApiKey') return getProviderDraftValue(group, 'extractionProvider') === 'Bedrock';
    if (fieldKey === 'embeddingApiKey') return getProviderDraftValue(group, 'embeddingProvider') === 'Bedrock';
    return false;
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
    if (firstInvalid && ['providers', 'quality', 'pipeline'].includes(group.kind)) {
      setSubTab(fieldTab(group.kind, firstInvalid));
    }
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayloadValues = (group: ConfigGroup): Record<string, unknown> => {
    const values: Record<string, unknown> = {};
    for (const field of group.fields) {
      if (field.type === 'secret') {
        let mode: SecretMode = secretModes[field.key] ?? 'keep';
        if (mode === 'iam' && !isBedrockSecretField(group, field.key)) mode = 'keep';
        values[`${field.key}Mode`] = mode;
        values[field.key] = mode === 'replace' ? (secretBuffersRef.current[field.key] ?? '') : '';
      } else if (field.type === 'number') {
        values[field.key] = Number(getFieldDraftValue(group.kind, field));
      } else if (field.type === 'boolean') {
        values[field.key] = Boolean(getFieldDraftValue(group.kind, field));
      } else if (
        field.type === 'select' &&
        (field.key === 'embeddingDimensions' ||
          (Array.isArray(field.options) &&
            field.options.length > 0 &&
            field.options.every((opt) => typeof opt.value === 'number')))
      ) {
        const numVal = Number(getFieldDraftValue(group.kind, field) ?? 0);
        values[field.key] = Number.isFinite(numVal) ? numVal : 0;
      } else {
        values[field.key] = String(getFieldDraftValue(group.kind, field) ?? '');
      }
    }
    return values;
  };

  const handleLiveProbeClick = async () => {
    if (!activeGroup || activeGroup.kind !== 'providers' || !onProbeIntelligence || isBusy) return;
    if (!validateAllGroupFields(activeGroup)) return;
    setProbeError('');
    setProbeResult(null);
    setPendingAction('probe');
    try {
      const res = await onProbeIntelligence({
        values: buildPayloadValues(activeGroup),
        probeEmbedding,
      });
      setProbeResult(res);
    } catch (err) {
      const rawMsg =
        err instanceof Error && err.message
          ? err.message
          : 'Không thể kiểm tra kết nối AI trực tiếp. Hãy kiểm tra mô hình, vùng AWS hoặc khóa xác thực.';
      setProbeError(maskSecretsInText(rawMsg, secretBuffersRef.current));
    } finally {
      setPendingAction(null);
    }
  };

  const applyBedrockExtractionPreset = (model: BedrockExtractionModel, regionId: string) => {
    if (!activeGroup || activeGroup.kind !== 'providers' || isBusy) return;
    const prevProvider = getProviderDraftValue(activeGroup, 'extractionProvider');
    const patch: Record<string, unknown> = {
      extractionProvider: 'Bedrock',
      extractionModel: model.id,
      extractionRegion: regionId,
      bedrockStructuredMode: model.structuredMode,
      bedrockPromptCaching: model.supportsCaching,
    };
    patchGroupFields('providers', patch);
    if (prevProvider !== 'Bedrock' && (!secretModes.extractionApiKey || secretModes.extractionApiKey === 'keep')) {
      handleSecretModeChange('extractionApiKey', 'iam');
    }
  };

  const applyBedrockEmbeddingPreset = (model: BedrockEmbeddingModel, regionId: string) => {
    if (!activeGroup || activeGroup.kind !== 'providers' || isBusy) return;
    const prevProvider = getProviderDraftValue(activeGroup, 'embeddingProvider');
    const patch: Record<string, unknown> = {
      embeddingProvider: 'Bedrock',
      embeddingModel: model.id,
      embeddingRegion: regionId,
    };
    if (model.dimensions?.length) {
      patch.embeddingDimensions = model.dimensions[0];
    }
    patchGroupFields('providers', patch);
    if (prevProvider !== 'Bedrock' && (!secretModes.embeddingApiKey || secretModes.embeddingApiKey === 'keep')) {
      handleSecretModeChange('embeddingApiKey', 'iam');
    }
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
    void runAction(activeGroup, action, {
      expectedRevision: activeGroup.revision,
      values: buildPayloadValues(activeGroup),
    });
  };

  const handleDialogConfirm = () => {
    if (!activeGroup || !dialogState || isBusy) return;
    if (dialogState.type === 'publish') {
      void runAction(activeGroup, 'publish', {
        expectedRevision: activeGroup.revision,
        values: buildPayloadValues(activeGroup),
      });
    } else {
      void runAction(activeGroup, 'rollback', {
        expectedRevision: activeGroup.revision,
        targetRevision: dialogState.row.revision,
      });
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
    <div
      className={`bt-configuration-center grid gap-5 lg:gap-6 min-w-0 ${theme === 'dark' ? 'dark' : ''}`}
      data-theme={theme}
    >
      {/* Metronic v9.5.0 Demo 10 Callout Card (account/home/settings-enterprise.html:3067) */}
      <div className="kt-card">
        <div className="flex items-center flex-wrap sm:flex-nowrap justify-between grow gap-4 p-5 [background-position:121%_41%] bg-no-repeat bg-[length:660px_310px] upgrade-bg">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative size-[50px] shrink-0" aria-hidden="true">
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
                <IconSettings size={20} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center flex-wrap gap-2.5">
                <h2 className="text-base font-bold text-mono">
                  Trung tâm Thông số Hệ thống, AI &amp; Quản trị Nội dung (CMS)
                </h2>
                <span
                  data-slot="badge"
                  className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary"
                >
                  SHA-256 Revisioned
                </span>
              </div>
              <p className="text-xs text-secondary-foreground leading-relaxed">
                Quản trị tập trung nội dung Trang chủ/Bảng giá/Thông báo, hạn mức thương mại, mô hình AI, bộ điều phối thu thập và lịch sử hoàn tác phiên bản.
              </p>
            </div>
          </div>
          <div className="flex items-center shrink-0">
            <button
              type="button"
              className="kt-btn kt-btn-outline bg-background"
              disabled={isBusy}
              onClick={handleRefreshClick}
            >
              <IconRefresh size={14} className={pendingAction === 'refresh' ? 'bt-admin-icon-spin' : undefined} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>
      </div>

      {visibleError && (
        <div
          className="kt-card border-destructive/40 bg-red-50/70 dark:bg-red-950/30"
          role="alert"
        >
          <div className="kt-card-content py-3 px-4 text-sm font-medium text-red-800 dark:text-red-200">
            {visibleError}
          </div>
        </div>
      )}
      {visibleMessage && (
        <div
          className="kt-card border-green-500/40 bg-green-50/70 dark:bg-green-950/30"
          role="status"
          aria-live="polite"
        >
          <div className="kt-card-content py-3 px-4 text-sm font-medium text-green-800 dark:text-green-200">
            {visibleMessage}
          </div>
        </div>
      )}

      {displayGroups.length === 0 ? (
        <div className="kt-card" role={isBusy ? 'status' : undefined}>
          <div className="kt-card-content py-8 text-center text-sm text-secondary-foreground">
            {isBusy
              ? 'Đang tải dữ liệu cấu hình hệ thống...'
              : visibleError
                ? 'Không thể hiển thị nhóm cấu hình do lỗi tải dữ liệu. Vui lòng nhấn Làm mới để thử lại.'
                : 'Chưa có nhóm cấu hình nào được cung cấp từ máy chủ.'}
          </div>
        </div>
      ) : (
        /* Metronic v9.5.0 Demo 10 Sidebar Settings Split (account/home/settings-sidebar.html:3060) */
        <div className="flex flex-col lg:flex-row items-start grow gap-5 lg:gap-7.5 min-w-0">
          <aside
            className="w-full lg:w-[270px] shrink-0 kt-card p-3.5"
            aria-label="Điều hướng nhóm cấu hình"
          >
            <label className="kt-input mb-3 w-full">
              <IconSearch size={14} aria-hidden="true" className="text-muted-foreground shrink-0" />
              <input
                type="search"
                aria-label="Tìm kiếm nhóm cấu hình theo tên"
                placeholder="Tìm nhóm cấu hình..."
                disabled={isBusy}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className="kt-btn kt-btn-xs kt-btn-icon kt-btn-ghost -me-1.5"
                aria-label="Xóa tìm kiếm"
                disabled={isBusy || !searchQuery}
                onClick={() => setSearchQuery('')}
              >
                <IconX size={13} aria-hidden />
              </button>
            </label>

            <div
              role="tablist"
              aria-label="Danh sách nhóm cấu hình"
              className="flex flex-col gap-1"
              onKeyDown={handleGroupTabKeyDown}
            >
              {filteredGroups.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground text-center">
                  Không tìm thấy nhóm cấu hình phù hợp.
                </div>
              ) : (
                filteredGroups.map((group) => {
                  const selected = group.kind === effectiveKind;
                  const groupAvailable = group.status.trim().toLowerCase() === 'available';
                  return (
                    <button
                      key={group.kind}
                      id={`bt-tab-${group.kind}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`bt-panel-${group.kind}`}
                      tabIndex={selected ? 0 : -1}
                      disabled={isBusy}
                      onClick={() => handleSelectGroup(group.kind)}
                      className={`flex items-center justify-between gap-2 w-full px-3 py-2.5 rounded-lg text-start text-xs font-semibold cursor-pointer border transition-colors ${
                        selected
                          ? 'bg-primary/10 border-primary/30 text-primary'
                          : 'bg-transparent border-transparent text-foreground hover:bg-muted'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center size-7 rounded-md shrink-0 ${
                            selected
                              ? 'bg-primary text-white'
                              : 'bg-muted text-secondary-foreground'
                          }`}
                        >
                          {groupVisualIcon(group.kind)}
                        </span>
                        <span className="truncate">{group.title}</span>
                      </span>
                      <span
                        data-slot="badge"
                        className={`kt-badge kt-badge-xs kt-badge-outline shrink-0 ${
                          groupAvailable ? 'kt-badge-primary' : 'kt-badge-secondary'
                        }`}
                      >
                        {formatStatus(group.status)}
                      </span>
                    </button>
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
              className="kt-card grow min-w-0 w-full bt-panel"
              style={{ marginLeft: 0 }}
            >
              <div className="kt-card-header py-4 flex-wrap gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className="inline-flex items-center justify-center size-10 rounded-lg bg-primary/10 text-primary shrink-0"
                    aria-hidden="true"
                  >
                    {groupVisualIcon(activeGroup.kind)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h2 className="kt-card-title text-base font-bold text-mono">
                        {activeGroup.title}
                      </h2>
                      <span
                        data-slot="badge"
                        className={`kt-badge kt-badge-sm kt-badge-outline ${
                          isAvailable ? 'kt-badge-primary' : 'kt-badge-secondary'
                        }`}
                      >
                        {formatStatus(activeGroup.status)}
                      </span>
                    </div>
                    <p className="text-xs text-secondary-foreground mt-1">
                      {activeGroup.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center flex-wrap gap-2">
                  <span className="border border-dashed border-input rounded-md px-2.5 py-1 text-xs font-medium text-secondary-foreground bg-background">
                    Phiên bản #{activeGroup.revision}
                  </span>
                  <span className="border border-dashed border-input rounded-md px-2.5 py-1 text-xs font-medium text-secondary-foreground bg-background">
                    {formatApplyMode(activeGroup.applyMode)}
                  </span>
                </div>
              </div>

              {activeGroup.kind === 'ui-feature-catalog' &&
              featureCatalog &&
              onSaveFeatureCatalog &&
              onResetFeatureCatalog &&
              onRollbackFeatureCatalog ? (
                <FeatureCatalogPanel
                  catalog={featureCatalog}
                  busy={isBusy}
                  onSave={async (input: FeatureCatalogUpdateInput) => onSaveFeatureCatalog(input)}
                  onReset={async (expectedRevision: number) =>
                    onResetFeatureCatalog(expectedRevision)
                  }
                  onRollback={async (expectedRevision: number, targetRevision: number) =>
                    onRollbackFeatureCatalog(expectedRevision, targetRevision)
                  }
                  onReload={handleRefreshClick}
                />
              ) : activeGroup.kind === 'oauth-gateways' && oauthGateways && onSaveOAuthGateways ? (
                <OAuthGatewaysPanel
                  status={oauthGateways}
                  busy={isBusy}
                  onSave={async (input: OAuthGatewayUpdateInput) => onSaveOAuthGateways(input)}
                />
              ) : !isAvailable ? (
                <div className="kt-card-content grid gap-4">
                  <div className="rounded-lg border border-dashed border-input bg-muted/50 p-4">
                    <p className="text-sm font-semibold text-mono mb-1">
                      Trạng thái nhóm: {formatStatus(activeGroup.status)}
                    </p>
                    <p className="text-xs text-secondary-foreground">{activeGroup.description}</p>
                  </div>
                  <div className="grid gap-4">
                    {activeGroup.fields.map((field) => {
                      const roId = `${baseId}-ro-${activeGroup.kind}-${field.key}`;
                      return (
                        <div
                          key={field.key}
                          className="flex items-baseline flex-wrap lg:flex-nowrap gap-2.5"
                        >
                          <label htmlFor={roId} className="kt-form-label max-w-64 w-full">
                            {field.label}
                          </label>
                          <input
                            id={roId}
                            type="text"
                            className="kt-input grow"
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
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  {activeGroup.kind === 'pipeline' && pipelineRuntime && (
                    <div className="px-5 pt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        ['Cảm xúc ONNX INT8 cục bộ', pipelineRuntime.localSentiment],
                        ['Ngữ nghĩa E5 cục bộ (Gom trùng)', pipelineRuntime.localSemantic],
                      ].map(([label, svc]) => {
                        const ready = Boolean(svc && typeof svc === 'object' && svc.ready);
                        const configured = Boolean(svc && typeof svc === 'object' && svc.configured);
                        const stateText =
                          svc && typeof svc === 'object' && svc.state
                            ? svc.state
                            : ready
                              ? 'Sẵn sàng'
                              : configured
                                ? 'Đang khởi động'
                                : 'Chưa bật';
                        return (
                          <div
                            key={String(label)}
                            className="border border-dashed border-input rounded-lg px-3.5 py-2.5 bg-muted/30 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-mono">{String(label)}</div>
                              {svc && typeof svc === 'object' && svc.model && (
                                <div className="text-[11px] font-mono text-muted-foreground truncate">
                                  {svc.model}
                                </div>
                              )}
                            </div>
                            <span
                              data-slot="badge"
                              className={`kt-badge kt-badge-xs kt-badge-outline shrink-0 ${
                                ready
                                  ? 'kt-badge-success'
                                  : configured
                                    ? 'kt-badge-warning'
                                    : 'kt-badge-secondary'
                              }`}
                            >
                              {ready ? 'Sẵn sàng' : stateText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Metronic v9.5 kt-tabs kt-tabs-line */}
                  <div
                    role="tablist"
                    aria-label="Chế độ xem chi tiết"
                    className={`kt-tabs kt-tabs-line px-5 border-b border-border overflow-x-auto ${
                      activeGroup.kind === 'pipeline' ? 'gap-3.5 flex-wrap' : 'gap-5'
                    }`}
                    onKeyDown={(event) => {
                      const tabs = [
                        ...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
                      ];
                      const index = tabs.indexOf(event.target as HTMLButtonElement);
                      const offset =
                        event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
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
                        : activeGroup.kind === 'pipeline'
                          ? [
                              ['layer1', 'Tầng 1 · Nhiễu MXH'],
                              ['layer2', 'Tầng 2 · Thực thể'],
                              ['layer3', 'Tầng 3 · Gom trùng'],
                              ['layer4', 'Tầng 4 · ONNX & LLM'],
                              ['layer5', 'Tầng 5 · Tổng hợp'],
                              ...(onPipelinePreview ? [['simulator', 'Mô phỏng 5 tầng']] : []),
                              ['history', 'Lịch sử'],
                            ]
                          : [
                              ['params', 'Thông số'],
                              ['history', 'Lịch sử'],
                            ]
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        id={`${baseId}-tab-${key}`}
                        aria-controls={`${baseId}-settings-panel`}
                        aria-selected={subTab === key}
                        tabIndex={subTab === key ? 0 : -1}
                        disabled={isBusy}
                        className={`kt-tab-toggle py-3.5 text-sm font-semibold cursor-pointer whitespace-nowrap ${
                          subTab === key ? 'active text-primary' : 'text-secondary-foreground'
                        }`}
                        onClick={() => setSubTab(key as SubTab)}
                      >
                        {label}
                      </button>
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

                  {activeGroup.kind === 'pipeline' && onPipelinePreview && (
                    <div hidden={subTab !== 'simulator'}>
                      <PipelineSimulator
                        revision={activeGroup.revision}
                        values={buildPayloadValues(activeGroup)}
                        busy={isBusy}
                        onPreview={onPipelinePreview}
                      />
                    </div>
                  )}

                  {subTab === 'preview' || subTab === 'simulator' ? null : subTab !== 'history' ? (
                    <>
                      <div
                        className="kt-card-content grid grid-cols-1 md:grid-cols-2 gap-5"
                        id={`${baseId}-settings-panel`}
                        role="tabpanel"
                        aria-labelledby={`${baseId}-tab-${subTab}`}
                      >
                        {activeGroup.kind === 'providers' &&
                          bedrockCatalog &&
                          (subTab === 'params' || subTab === 'embedding') && (
                            <BedrockCatalogStrip
                              mode={subTab === 'embedding' ? 'embedding' : 'extraction'}
                              catalog={bedrockCatalog}
                              currentProvider={getProviderDraftValue(
                                activeGroup,
                                subTab === 'embedding' ? 'embeddingProvider' : 'extractionProvider',
                              )}
                              currentModel={String(
                                getFieldDraftValue(
                                  'providers',
                                  activeGroup.fields.find(
                                    (f) =>
                                      f.key ===
                                      (subTab === 'embedding' ? 'embeddingModel' : 'extractionModel'),
                                  ) ?? { key: '', label: '', type: 'text', value: '' },
                                ) ?? '',
                              )}
                              currentRegion={String(
                                getFieldDraftValue(
                                  'providers',
                                  activeGroup.fields.find(
                                    (f) =>
                                      f.key ===
                                      (subTab === 'embedding' ? 'embeddingRegion' : 'extractionRegion'),
                                  ) ?? { key: '', label: '', type: 'text', value: '' },
                                ) ?? '',
                              )}
                              currentDimensions={Number(
                                getFieldDraftValue(
                                  'providers',
                                  activeGroup.fields.find((f) => f.key === 'embeddingDimensions') ?? {
                                    key: 'embeddingDimensions',
                                    label: '',
                                    type: 'select',
                                    value: 0,
                                  },
                                ) ?? 0,
                              )}
                              busy={isBusy}
                              onSelectExtractionModel={applyBedrockExtractionPreset}
                              onSelectEmbeddingModel={applyBedrockEmbeddingPreset}
                              onSelectRegion={(regionId) =>
                                patchGroupFields(
                                  'providers',
                                  subTab === 'embedding'
                                    ? { embeddingProvider: 'Bedrock', embeddingRegion: regionId }
                                    : { extractionProvider: 'Bedrock', extractionRegion: regionId },
                                )
                              }
                              onSelectDimensions={(dim) =>
                                patchGroupFields('providers', { embeddingDimensions: dim })
                              }
                              onSelectIamAuth={() => {
                                if (subTab === 'embedding') {
                                  patchGroupFields('providers', { embeddingProvider: 'Bedrock' });
                                  handleSecretModeChange('embeddingApiKey', 'iam');
                                } else {
                                  patchGroupFields('providers', { extractionProvider: 'Bedrock' });
                                  handleSecretModeChange('extractionApiKey', 'iam');
                                }
                              }}
                            />
                          )}

                        {activeGroup.fields
                          .filter(
                            (field) =>
                              !['providers', 'quality', 'pipeline'].includes(activeGroup.kind) ||
                              fieldTab(activeGroup.kind, field.key) === subTab,
                          )
                          .map((field) => {
                            const inputId = `${baseId}-${activeGroup.kind}-${field.key}`;
                            const helpId = field.help ? `${inputId}-help` : undefined;
                            const errMsg = fieldErrors[field.key];
                            const errId = errMsg ? `${inputId}-err` : undefined;
                            const describedBy =
                              [helpId, errId].filter(Boolean).join(' ') || undefined;

                            if (field.type === 'secret') {
                              const configured = Boolean(field.value);
                              const allowIam = isBedrockSecretField(activeGroup, field.key);
                              const availableModes: readonly SecretMode[] = allowIam
                                ? (['keep', 'replace', 'clear', 'iam'] as const)
                                : (['keep', 'replace', 'clear'] as const);
                              const mode: SecretMode =
                                secretModes[field.key] && (secretModes[field.key] !== 'iam' || allowIam)
                                  ? secretModes[field.key]
                                  : 'keep';
                              const secretVal =
                                mode === 'replace' ? (secretBuffers[field.key] ?? '') : '';
                              return (
                                <div
                                  key={field.key}
                                  className="md:col-span-2 rounded-xl border border-border bg-muted/30 p-4 grid gap-3"
                                >
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <label
                                      htmlFor={inputId}
                                      className="kt-form-label flex items-center gap-1.5 font-semibold text-mono"
                                    >
                                      <IconLock size={14} aria-hidden className="text-primary" />
                                      <span>{field.label}</span>
                                    </label>
                                    <span
                                      data-slot="badge"
                                      className={`kt-badge kt-badge-sm kt-badge-outline ${
                                        mode === 'iam'
                                          ? 'kt-badge-primary'
                                          : configured
                                            ? 'kt-badge-success'
                                            : 'kt-badge-secondary'
                                      }`}
                                    >
                                      {mode === 'iam'
                                        ? 'Chế độ IAM Role'
                                        : configured
                                          ? 'Đã cấu hình'
                                          : 'Chưa cấu hình'}
                                    </span>
                                  </div>
                                  {field.help && (
                                    <p id={helpId} className="text-xs text-secondary-foreground">
                                      {field.help}
                                    </p>
                                  )}
                                  <div
                                    role="radiogroup"
                                    aria-label={`Chế độ khóa cho ${field.label}`}
                                    className="flex flex-wrap items-center gap-4"
                                  >
                                    {availableModes.map((m) => (
                                      <label
                                        key={m}
                                        htmlFor={`${inputId}-${m}`}
                                        className="inline-flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer"
                                      >
                                        <input
                                          id={`${inputId}-${m}`}
                                          name={`${inputId}-secret-mode`}
                                          type="radio"
                                          className="kt-radio"
                                          checked={mode === m}
                                          disabled={isBusy}
                                          onChange={() => handleSecretModeChange(field.key, m)}
                                        />
                                        <span>{SECRET_MODE_LABELS[m]}</span>
                                      </label>
                                    ))}
                                  </div>
                                  <input
                                    id={inputId}
                                    type="password"
                                    className="kt-input"
                                    autoComplete="new-password"
                                    spellCheck={false}
                                    disabled={isBusy || mode !== 'replace'}
                                    aria-describedby={describedBy}
                                    value={secretVal}
                                    placeholder={
                                      mode === 'replace'
                                        ? allowIam
                                          ? 'Nhập AKIA...:Secret[:SessionToken] hoặc Bedrock Bearer API Key...'
                                          : 'Nhập khóa bảo mật mới...'
                                        : mode === 'iam'
                                          ? 'Dùng IAM Task Role / Instance Profile / ~/.aws/credentials của máy chủ'
                                          : configured
                                            ? '•••••••• (Đang giữ nguyên khóa)'
                                            : 'Chọn "Thay khóa" để nhập khóa mới'
                                    }
                                    onChange={(e) =>
                                      handleSecretInputChange(field.key, e.target.value)
                                    }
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
                                className={`grid gap-1.5 content-start ${
                                  isWideField ? 'md:col-span-2' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <label
                                    htmlFor={inputId}
                                    className="kt-form-label font-semibold text-mono"
                                  >
                                    {field.label}
                                  </label>
                                  {field.type === 'number' &&
                                    (field.min != null ||
                                      field.max != null ||
                                      field.key === 'jevMinConfidence') && (
                                      <span className="text-xs text-muted-foreground tabular-nums">
                                        {`Giới hạn ${field.min ?? 0}–${field.max ?? '∞'}, bước ${
                                          field.step ??
                                          (field.key === 'jevMinConfidence' ? 0.01 : 1)
                                        }`}
                                      </span>
                                    )}
                                </div>
                                {field.help && (
                                  <p id={helpId} className="text-xs text-secondary-foreground">
                                    {field.help}
                                  </p>
                                )}
                                {field.type === 'boolean' ? (
                                  <div className="flex items-center gap-2.5 min-h-[38px] px-3 rounded-lg border border-border bg-muted/30">
                                    <input
                                      id={inputId}
                                      type="checkbox"
                                      className="kt-switch"
                                      checked={Boolean(currentVal)}
                                      disabled={isBusy}
                                      aria-describedby={describedBy}
                                      onChange={(e) =>
                                        handleFieldChange(
                                          activeGroup.kind,
                                          field,
                                          e.target.checked,
                                        )
                                      }
                                    />
                                    <span className="text-sm font-medium text-foreground">
                                      {Boolean(currentVal) ? 'Đang bật' : 'Đang tắt'}
                                    </span>
                                  </div>
                                ) : field.type === 'select' ||
                                  (field.options && field.options.length > 0) ? (
                                  <select
                                    id={inputId}
                                    className="kt-select"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        activeGroup.kind,
                                        field,
                                        e.target.value,
                                      )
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
                                    className="kt-textarea py-2.5 px-3"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        activeGroup.kind,
                                        field,
                                        e.target.value,
                                      )
                                    }
                                  />
                                ) : field.type === 'number' ? (
                                  <input
                                    id={inputId}
                                    type="number"
                                    className="kt-input tabular-nums"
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
                                    step={
                                      field.step ??
                                      (field.key === 'jevMinConfidence' ? 0.01 : 1)
                                    }
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-invalid={Boolean(errMsg)}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        activeGroup.kind,
                                        field,
                                        e.target.value,
                                      )
                                    }
                                  />
                                ) : (
                                  <input
                                    id={inputId}
                                    type="text"
                                    className="kt-input"
                                    value={String(currentVal ?? '')}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        activeGroup.kind,
                                        field,
                                        e.target.value,
                                      )
                                    }
                                  />
                                )}
                                {errMsg && (
                                  <p
                                    id={errId}
                                    className="text-xs font-medium text-destructive"
                                    role="alert"
                                  >
                                    {errMsg}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                      </div>

                      {activeGroup.kind === 'providers' && onProbeIntelligence && (
                        <LiveProbeCard
                          result={probeResult}
                          error={probeError}
                          probing={pendingAction === 'probe'}
                        />
                      )}

                      <div className="kt-card-footer justify-between flex-wrap gap-3">
                        <div className="flex items-center flex-wrap gap-3">
                          {activeGroup.kind === 'providers' && onProbeIntelligence && (
                            <>
                              <button
                                type="button"
                                className="kt-btn kt-btn-outline"
                                disabled={isBusy}
                                onClick={() => void handleLiveProbeClick()}
                              >
                                <IconActivity size={14} aria-hidden />
                                <span>
                                  {pendingAction === 'probe'
                                    ? 'Đang kiểm tra kết nối...'
                                    : 'Kiểm tra kết nối trực tiếp'}
                                </span>
                              </button>
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-secondary-foreground cursor-pointer">
                                <input
                                  type="checkbox"
                                  className="kt-checkbox"
                                  checked={probeEmbedding}
                                  disabled={isBusy}
                                  onChange={(e) => setProbeEmbedding(e.target.checked)}
                                />
                                <span>Kèm kiểm tra Vector</span>
                              </label>
                            </>
                          )}
                        </div>
                        <div className="flex items-center flex-wrap gap-2.5 ms-auto">
                          <button
                            type="button"
                            className="kt-btn kt-btn-outline"
                            disabled={isBusy}
                            onClick={() => handleFormActionClick('validate')}
                          >
                            Kiểm tra
                          </button>
                          <button
                            type="button"
                            className="kt-btn kt-btn-secondary"
                            disabled={isBusy}
                            onClick={() => handleFormActionClick('draft')}
                          >
                            Lưu nháp
                          </button>
                          <button
                            type="button"
                            className="kt-btn kt-btn-primary"
                            disabled={isBusy}
                            onClick={() => handleFormActionClick('publish')}
                          >
                            Xuất bản
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="kt-card-content">
                      {activeGroup.history.length === 0 ? (
                        <div className="py-6 text-center text-sm text-secondary-foreground">
                          Chưa có lịch sử phiên bản nào được ghi nhận cho nhóm cấu hình này.
                        </div>
                      ) : (
                        <div className="kt-scrollable-x-auto">
                          <table className="kt-table table-auto kt-table-border w-full">
                            <thead>
                              <tr className="bg-accent/60">
                                <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                                  Phiên bản
                                </th>
                                <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                                  Trạng thái
                                </th>
                                <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                                  Thời gian
                                </th>
                                <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                                  Mã băm SHA-256
                                </th>
                                <th scope="col" className="text-start text-xs font-semibold py-3 px-4">
                                  Thao tác
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeGroup.history.map((row) => {
                                const isPublishedRow =
                                  row.state.trim().toLowerCase() === 'published';
                                return (
                                  <tr key={`${row.revision}-${row.hash}`}>
                                    <td className="py-3 px-4">
                                      <strong className="text-mono">#{row.revision}</strong>
                                      {row.restoredFrom != null && (
                                        <div className="text-xs text-muted-foreground">
                                          Khôi phục từ #{row.restoredFrom}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-3 px-4">
                                      <span
                                        data-slot="badge"
                                        className={`kt-badge kt-badge-sm kt-badge-outline ${
                                          isPublishedRow
                                            ? 'kt-badge-success'
                                            : 'kt-badge-secondary'
                                        }`}
                                      >
                                        {formatHistoryState(row.state)}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-xs tabular-nums">
                                      {formatUtcDate(row.createdUtc)}
                                    </td>
                                    <td className="py-3 px-4 font-mono text-xs text-secondary-foreground">
                                      {row.hash || '—'}
                                    </td>
                                    <td className="py-3 px-4">
                                      {isPublishedRow ? (
                                        <button
                                          type="button"
                                          className="kt-btn kt-btn-sm kt-btn-outline"
                                          disabled={isBusy}
                                          onClick={() => {
                                            lastFocusedRef.current =
                                              document.activeElement as HTMLElement | null;
                                            setDialogState({ type: 'rollback', row });
                                          }}
                                        >
                                          <IconArrowBackUp size={13} aria-hidden />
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

      {/* Metronic v9.5 Modal Dialog */}
      <dialog
        ref={dialogRef}
        className={`bt-admin-portal bg-transparent border-0 p-0 max-w-2xl w-[min(94vw,680px)] m-auto backdrop:bg-black/50 ${
          theme === 'dark' ? 'dark' : ''
        }`}
        data-theme={theme}
        aria-labelledby={`${baseId}-dialog-title`}
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
        onKeyDown={handleDialogKeyDown}
      >
        {dialogState && activeGroup && (
          <div className="kt-card shadow-xl w-full">
            <div className="kt-card-header py-3.5">
              <h3 id={`${baseId}-dialog-title`} className="kt-card-title text-base font-bold text-mono">
                {dialogState.type === 'rollback'
                  ? 'Xác nhận hoàn tác phiên bản'
                  : 'Xác nhận xuất bản cấu hình'}
              </h3>
              <button
                type="button"
                className="kt-btn kt-btn-sm kt-btn-icon kt-btn-ghost"
                aria-label="Đóng hộp thoại"
                disabled={isBusy}
                onClick={closeDialog}
              >
                <IconX size={16} aria-hidden />
              </button>
            </div>
            <div className="kt-card-content grid gap-4 max-h-[65vh] overflow-y-auto">
              <div className="flex flex-wrap gap-2">
                <span className="border border-dashed border-input rounded-md px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                  Nhóm: {activeGroup.title}
                </span>
                <span className="border border-dashed border-input rounded-md px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                  Phiên bản hiện tại: #{activeGroup.revision}
                </span>
                <span className="border border-dashed border-input rounded-md px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                  {formatApplyMode(activeGroup.applyMode)}
                </span>
              </div>
              {dialogState.type === 'publish' ? (
                <div className="kt-scrollable-x-auto">
                  <table className="kt-table table-auto kt-table-border w-full">
                    <thead>
                      <tr className="bg-accent/60">
                        <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                          Thông số
                        </th>
                        <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                          Giá trị hiện tại
                        </th>
                        <th scope="col" className="text-start text-xs font-semibold py-2.5 px-3">
                          Thay đổi xuất bản
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeGroup.fields.map((field) => {
                        if (field.type === 'secret') {
                          const configured = Boolean(field.value);
                          const allowIam = isBedrockSecretField(activeGroup, field.key);
                          const rawMode: SecretMode = secretModes[field.key] ?? 'keep';
                          const mode: SecretMode = rawMode === 'iam' && !allowIam ? 'keep' : rawMode;
                          return (
                            <tr key={field.key}>
                              <td className="py-2.5 px-3 text-sm">{field.label}</td>
                              <td className="py-2.5 px-3 text-xs text-secondary-foreground">
                                {configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  data-slot="badge"
                                  className={`kt-badge kt-badge-sm kt-badge-outline ${
                                    mode === 'keep' ? 'kt-badge-secondary' : 'kt-badge-primary'
                                  }`}
                                >
                                  {SECRET_MODE_LABELS[mode]}
                                </span>
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={field.key}>
                            <td className="py-2.5 px-3 text-sm">{field.label}</td>
                            <td className="py-2.5 px-3 text-xs text-secondary-foreground">
                              {formatFieldDisplay(field, field.value)}
                            </td>
                            <td className="py-2.5 px-3 text-sm font-semibold text-mono">
                              {formatFieldDisplay(
                                field,
                                getFieldDraftValue(activeGroup.kind, field),
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid gap-2 text-sm">
                  <p>
                    Bạn sắp hoàn tác cấu hình nhóm <strong>{activeGroup.title}</strong> về phiên bản đã xuất bản{' '}
                    <strong>#{dialogState.row.revision}</strong>.
                  </p>
                  <p className="font-mono text-xs text-secondary-foreground">
                    Mã băm phiên bản đích: {dialogState.row.hash}
                  </p>
                </div>
              )}
            </div>
            <div className="kt-card-footer justify-end gap-2.5">
              <button
                type="button"
                className="kt-btn kt-btn-outline"
                disabled={isBusy}
                onClick={closeDialog}
              >
                Hủy
              </button>
              <button
                type="button"
                className={`kt-btn ${
                  dialogState.type === 'rollback' ? 'kt-btn-destructive' : 'kt-btn-primary'
                }`}
                disabled={isBusy}
                onClick={handleDialogConfirm}
              >
                {dialogState.type === 'rollback' ? 'Xác nhận hoàn tác' : 'Xác nhận xuất bản'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
export default ConfigurationCenter;
