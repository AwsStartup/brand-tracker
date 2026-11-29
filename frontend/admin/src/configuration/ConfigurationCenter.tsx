import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity as IconActivity,
  Clock as IconClock,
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
  ConfigAction,
  ConfigField,
  ConfigGroup,
  ConfigHistory,
  ConfigurationCenterProps,
  FeatureCatalogUpdateInput,
  IntelligenceProbeResult,
  OAuthGatewayUpdateInput,
  ProviderCatalogEntry,
  ProviderExtractionModelOption,
} from './configuration-contracts';
import { ArchitectureRuntimePanel, LiveProbeCard } from './BedrockAssistantPanel';
import { AwsServiceHubPanel } from './AwsServiceHubPanel';
import { FeatureCatalogPanel } from './FeatureCatalogPanel';
import { OAuthGatewaysPanel } from './OAuthGatewaysPanel';
import { PipelineSimulator } from './PipelineSimulator';
import { QualityComparison } from './QualityComparison';
import { SettingsSplitSkeleton } from '../shell/SkeletonUI';

type SecretMode = 'keep' | 'replace' | 'clear' | 'iam' | 'env';

const FALLBACK_PROVIDER_CATALOGS: Record<'OpenAI' | 'Gemini' | 'Bedrock', ProviderCatalogEntry> = {
  OpenAI: {
    provider: 'OpenAI',
    portalLabel: 'OpenAI Web Platform (platform.openai.com/api-keys)',
    keyPlaceholder: 'Nhập OpenAI API Key từ platform.openai.com/api-keys (sk-proj-... hoặc sk-...)...',
    envVarHint: 'OPENAI_API_KEY',
    defaultExtractionModel: 'gpt-4.1-mini',
    defaultEmbeddingModel: 'text-embedding-3-small',
    extractionModels: [
      { id: 'gpt-4.1-mini', family: 'GPT-4.1', label: 'GPT-4.1 Mini (Khuyến nghị — Cân bằng tốc độ, tiếng Việt & chi phí)' },
      { id: 'gpt-4.1', family: 'GPT-4.1', label: 'GPT-4.1 (Flagship — Phân tích chuyên sâu & trích dẫn chuẩn xác nhất)' },
      { id: 'gpt-4.1-nano', family: 'GPT-4.1', label: 'GPT-4.1 Nano (Siêu nhanh & tiết kiệm chi phí tối đa)' },
      { id: 'gpt-4o', family: 'GPT-4o', label: 'GPT-4o (Đa phương thức chuẩn doanh nghiệp, ổn định cao)' },
      { id: 'gpt-4o-mini', family: 'GPT-4o', label: 'GPT-4o Mini (Nhẹ, độ trễ thấp, tiết kiệm ngân sách)' },
      { id: 'o4-mini', family: 'Reasoning', label: 'o4-mini (Suy luận chuỗi sâu cho hội thoại đa chiều phức tạp)' },
    ],
    embeddingModels: [
      { id: 'text-embedding-3-small', label: 'text-embedding-3-small (Khuyến nghị — 1536 / 1024 / 768 / 512 / 256 chiều)', dimensions: [1536, 1024, 768, 512, 256] },
      { id: 'text-embedding-3-large', label: 'text-embedding-3-large (Độ chính xác cao nhất — 3072 / 1536 / 1024 / 768 / 512 / 256 chiều)', dimensions: [3072, 1536, 1024, 768, 512, 256] },
      { id: 'text-embedding-ada-002', label: 'text-embedding-ada-002 (Legacy — Cố định 1536 chiều)', dimensions: [1536] },
    ],
  },
  Gemini: {
    provider: 'Gemini',
    portalLabel: 'Google AI Studio / Gemini Web Platform (aistudio.google.com/apikey)',
    keyPlaceholder: 'Nhập Google Gemini API Key từ aistudio.google.com/apikey (AIzaSy...)...',
    envVarHint: 'GEMINI_API_KEY hoặc GOOGLE_API_KEY',
    defaultExtractionModel: 'gemini-2.5-flash',
    defaultEmbeddingModel: 'gemini-embedding-001',
    extractionModels: [
      { id: 'gemini-2.5-flash', family: 'Gemini 2.5', label: 'Gemini 2.5 Flash (Khuyến nghị — Nhanh, tiếng Việt tự nhiên, tối ưu chi phí)' },
      { id: 'gemini-2.5-pro', family: 'Gemini 2.5', label: 'Gemini 2.5 Pro (Suy luận chuyên sâu, tổng hợp đa nhánh hội thoại lớn)' },
      { id: 'gemini-2.5-flash-lite', family: 'Gemini 2.5', label: 'Gemini 2.5 Flash-Lite (Tốc độ phản hồi cực nhanh, chi phí siêu thấp)' },
      { id: 'gemini-2.0-flash', family: 'Gemini 2.0', label: 'Gemini 2.0 Flash (Ổn định, ép JSON Schema tốc độ cao)' },
    ],
    embeddingModels: [
      { id: 'gemini-embedding-001', label: 'gemini-embedding-001 (Khuyến nghị — Đa ngôn ngữ thế hệ mới, 3072 / 1536 / 768 / 512 / 256 chiều)', dimensions: [3072, 1536, 768, 512, 256] },
      { id: 'text-embedding-004', label: 'text-embedding-004 (Tiêu chuẩn 768 / 512 / 256 chiều, gọn nhẹ)', dimensions: [768, 512, 256] },
    ],
  },
  Bedrock: {
    provider: 'Bedrock',
    portalLabel: 'Amazon Bedrock Console',
    keyPlaceholder: 'Nhập AKIA...:Secret[:SessionToken] hoặc Bedrock API Key (ABSK...)...',
    envVarHint: 'IAM Role / AWS_PROFILE / AWS_BEARER_TOKEN_BEDROCK',
    defaultExtractionModel: 'global.anthropic.claude-sonnet-4-6',
    defaultEmbeddingModel: 'cohere.embed-multilingual-v3',
    extractionModels: [
      { id: 'global.anthropic.claude-sonnet-4-6', family: 'Anthropic Claude', label: 'Claude Sonnet 4.6 (Global Cross-Region — Chính xác cao nhất)', supportsCaching: true, structuredMode: 'tool-strict', recommendedRegion: 'ap-southeast-1' },
      { id: 'global.anthropic.claude-haiku-4-5-20251001-v1:0', family: 'Anthropic Claude', label: 'Claude Haiku 4.5 (Global Cross-Region — Nhanh & tiết kiệm)', supportsCaching: true, structuredMode: 'tool-strict', recommendedRegion: 'ap-southeast-1' },
      { id: 'apac.amazon.nova-pro-v1:0', family: 'Amazon Nova', label: 'Amazon Nova Pro (APAC — Đa ngôn ngữ Việt/Anh tối ưu chi phí)', supportsCaching: true, structuredMode: 'tool-any', recommendedRegion: 'ap-southeast-1' },
      { id: 'apac.amazon.nova-lite-v1:0', family: 'Amazon Nova', label: 'Amazon Nova Lite (APAC — Tốc độ nhanh & siêu tiết kiệm)', supportsCaching: true, structuredMode: 'tool-any', recommendedRegion: 'ap-southeast-1' },
      { id: 'global.amazon.nova-2-lite-v1:0', family: 'Amazon Nova', label: 'Amazon Nova 2 Lite (Global — Thế hệ mới)', supportsCaching: true, structuredMode: 'tool-any', recommendedRegion: 'ap-southeast-1' },
      { id: 'global.anthropic.claude-sonnet-4-5-20250929-v1:0', family: 'Anthropic Claude', label: 'Claude Sonnet 4.5 (Global Cross-Region)', supportsCaching: true, structuredMode: 'tool-strict', recommendedRegion: 'ap-southeast-1' },
      { id: 'us.anthropic.claude-sonnet-4-5-20250929-v1:0', family: 'Anthropic Claude', label: 'Claude Sonnet 4.5 (US Cross-Region — Yêu cầu us-east-1 / us-west-2)', supportsCaching: true, structuredMode: 'tool-strict', recommendedRegion: 'us-east-1' },
      { id: 'us.meta.llama3-3-70b-instruct-v1:0', family: 'Meta Llama', label: 'Llama 3.3 70B Instruct (US — Yêu cầu us-east-1 / us-west-2)', supportsCaching: false, structuredMode: 'json-schema', recommendedRegion: 'us-east-1' },
    ],
    embeddingModels: [
      { id: 'cohere.embed-multilingual-v3', label: 'Cohere Embed Multilingual v3 (1024 chiều — Khả dụng tại ap-southeast-1, hỗ trợ tiếng Việt)', dimensions: [1024] },
      { id: 'global.cohere.embed-v4:0', label: 'Cohere Embed v4 (Global — 1536 / 1024 / 512 / 256 chiều, khả dụng tại ap-southeast-1)', dimensions: [1536, 1024, 512, 256] },
      { id: 'amazon.titan-embed-text-v2:0', label: 'Amazon Titan Text Embeddings V2 (1024 / 512 / 256 chiều — Yêu cầu us-east-1 / ap-northeast-1)', dimensions: [1024, 512, 256] },
    ],
  },
};

function isModelNativeToProvider(provider: string, modelId: string): boolean {
  const m = modelId.trim();
  if (!m) return false;
  if (provider === 'Bedrock') {
    return /^(apac\.|us\.|eu\.|global\.|anthropic\.|amazon\.|meta\.|cohere\.|mistral\.|deepseek\.|ai21\.|arn:aws)/i.test(m);
  }
  if (provider === 'OpenAI') {
    return /^(gpt-|o[134]-|chatgpt-|ft:|text-embedding-)/i.test(m);
  }
  if (provider === 'Gemini') {
    return /^(models\/)?(gemini-|text-embedding-004|embedding-001)/i.test(m);
  }
  return false;
}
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
  env: 'Biến môi trường máy chủ',
};

function groupVisualIcon(kind: string): React.ReactNode {
  switch (kind) {
    case 'aws-service-hub':
      return <IconActivity size={15} aria-hidden />;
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
    case 'jobs-schedule':
      return <IconClock size={15} aria-hidden />;
    case 'security-policy':
      return <IconShieldCheck size={15} aria-hidden />;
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
    architectureStatus,
    onTriggerCronJob,
    awsServiceHub,
    onToggleAwsService,
    onSaveAwsService,
    onProbeAwsService,
    onCreateArchitectureSnapshot,
    onNavigateAdminRoute,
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
  const [customModelInput, setCustomModelInput] = useState<{ extraction: boolean; embedding: boolean }>({
    extraction: false,
    embedding: false,
  });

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

  const alignRegionForModel = (modelId: string, currentRegion: string, recommended?: string | null): string => {
    const lower = modelId.trim().toLowerCase();
    const reg = currentRegion.trim().toLowerCase();
    if (lower.startsWith('apac.') && !reg.startsWith('ap-')) return recommended || bedrockCatalog?.defaultRegion || 'ap-southeast-1';
    if (lower.startsWith('us.') && !reg.startsWith('us-')) return recommended || 'us-east-1';
    if (lower.startsWith('eu.') && !reg.startsWith('eu-')) return recommended || 'eu-central-1';
    return currentRegion || recommended || bedrockCatalog?.defaultRegion || 'ap-southeast-1';
  };

  const getProviderCatalog = (provider: string): ProviderCatalogEntry | null => {
    if (provider === 'OpenAI') {
      return bedrockCatalog?.providerCatalogs?.OpenAI ?? FALLBACK_PROVIDER_CATALOGS.OpenAI;
    }
    if (provider === 'Gemini') {
      return bedrockCatalog?.providerCatalogs?.Gemini ?? FALLBACK_PROVIDER_CATALOGS.Gemini;
    }
    if (provider === 'Bedrock') {
      if (bedrockCatalog?.providerCatalogs?.Bedrock) return bedrockCatalog.providerCatalogs.Bedrock;
      if (bedrockCatalog?.extractionModels?.length) {
        return {
          ...FALLBACK_PROVIDER_CATALOGS.Bedrock,
          extractionModels: bedrockCatalog.extractionModels,
          embeddingModels: bedrockCatalog.embeddingModels ?? FALLBACK_PROVIDER_CATALOGS.Bedrock.embeddingModels,
        };
      }
      return FALLBACK_PROVIDER_CATALOGS.Bedrock;
    }
    return null;
  };

  const handleFieldChange = (groupKind: string, field: ConfigField, nextVal: unknown) => {
    if (groupKind === 'providers' && activeGroup) {
      if (field.key === 'extractionProvider') {
        const targetProv = String(nextVal);
        const savedProv = String(field.value ?? '');
        const cat = getProviderCatalog(targetProv);
        const modelField = activeGroup.fields.find((f) => f.key === 'extractionModel');
        const regionField = activeGroup.fields.find((f) => f.key === 'extractionRegion');
        const secretField = activeGroup.fields.find((f) => f.key === 'extractionApiKey');
        const curModel = modelField ? String(getFieldDraftValue('providers', modelField) ?? '').trim() : '';
        const curRegion = regionField ? String(getFieldDraftValue('providers', regionField) ?? '').trim() : '';
        const patch: Record<string, unknown> = { extractionProvider: targetProv };

        if (cat && (!curModel || !isModelNativeToProvider(targetProv, curModel))) {
          const firstPreset = cat.extractionModels[0];
          if (firstPreset) {
            patch.extractionModel = firstPreset.id;
            if (targetProv === 'Bedrock') {
              patch.extractionRegion = alignRegionForModel(firstPreset.id, curRegion, firstPreset.recommendedRegion);
              if (firstPreset.structuredMode) patch.bedrockStructuredMode = firstPreset.structuredMode;
              if (typeof firstPreset.supportsCaching === 'boolean') patch.bedrockPromptCaching = firstPreset.supportsCaching;
            }
          }
        } else if (targetProv === 'Bedrock' && !curRegion) {
          patch.extractionRegion = alignRegionForModel(curModel, curRegion, bedrockCatalog?.defaultRegion);
        }
        setCustomModelInput((prev) => ({ ...prev, extraction: false }));

        const prevDraftProv = String(getFieldDraftValue('providers', field) ?? savedProv);
        if (prevDraftProv !== targetProv) {
          if (targetProv === 'Bedrock') {
            handleSecretModeChange('extractionApiKey', savedProv === 'Bedrock' && Boolean(secretField?.value) ? 'keep' : 'iam');
          } else {
            const sameConfigured = targetProv === savedProv && Boolean(secretField?.value);
            handleSecretModeChange('extractionApiKey', sameConfigured ? 'keep' : 'replace');
          }
        }
        patchGroupFields('providers', patch);
        return;
      }

      if (field.key === 'embeddingProvider') {
        const targetProv = String(nextVal);
        const savedProv = String(field.value ?? '');
        const prevDraftEmbProv = String(getFieldDraftValue('providers', field) ?? savedProv);
        const cat = getProviderCatalog(targetProv);
        const modelField = activeGroup.fields.find((f) => f.key === 'embeddingModel');
        const regionField = activeGroup.fields.find((f) => f.key === 'embeddingRegion');
        const dimsField = activeGroup.fields.find((f) => f.key === 'embeddingDimensions');
        const secretField = activeGroup.fields.find((f) => f.key === 'embeddingApiKey');
        const curModel = modelField ? String(getFieldDraftValue('providers', modelField) ?? '').trim() : '';
        const curRegion = regionField ? String(getFieldDraftValue('providers', regionField) ?? '').trim() : '';
        const curDims = dimsField ? Number(getFieldDraftValue('providers', dimsField) ?? 0) : 0;
        const patch: Record<string, unknown> = { embeddingProvider: targetProv };

        let nextEmbedModel: BedrockEmbeddingModel | undefined;
        if (cat && (!curModel || !isModelNativeToProvider(targetProv, curModel))) {
          nextEmbedModel = cat.embeddingModels[0];
          if (nextEmbedModel) {
            patch.embeddingModel = nextEmbedModel.id;
            if (targetProv === 'Bedrock') {
              patch.embeddingRegion = curRegion || bedrockCatalog?.defaultRegion || 'ap-southeast-1';
            }
          }
        } else if (cat) {
          nextEmbedModel = cat.embeddingModels.find((m) => m.id === curModel);
          if (targetProv === 'Bedrock' && !curRegion) {
            patch.embeddingRegion = bedrockCatalog?.defaultRegion || 'ap-southeast-1';
          }
        }
        if (nextEmbedModel && curDims > 0 && !nextEmbedModel.dimensions.includes(curDims)) {
          patch.embeddingDimensions = 0;
        }
        setCustomModelInput((prev) => ({ ...prev, embedding: false }));

        if (prevDraftEmbProv !== targetProv) {
          if (targetProv === 'Bedrock') {
            handleSecretModeChange('embeddingApiKey', savedProv === 'Bedrock' && Boolean(secretField?.value) ? 'keep' : 'iam');
          } else {
            const sameConfigured = targetProv === savedProv && Boolean(secretField?.value);
            handleSecretModeChange('embeddingApiKey', sameConfigured ? 'keep' : 'replace');
          }
        }
        patchGroupFields('providers', patch);
        return;
      }
    }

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

  const getProviderDraftValue = (group: ConfigGroup, key: 'extractionProvider' | 'embeddingProvider'): string => {
    const field = group.fields.find((f) => f.key === key);
    return field ? String(getFieldDraftValue(group.kind, field) ?? '') : '';
  };

  const getSecretProvider = (group: ConfigGroup, fieldKey: string): string => {
    if (group.kind !== 'providers') return '';
    if (fieldKey === 'extractionApiKey') return getProviderDraftValue(group, 'extractionProvider');
    if (fieldKey === 'embeddingApiKey') return getProviderDraftValue(group, 'embeddingProvider');
    return '';
  };

  const isBedrockSecretField = (group: ConfigGroup, fieldKey: string): boolean =>
    getSecretProvider(group, fieldKey) === 'Bedrock';

  const isWebPlatformSecretField = (group: ConfigGroup, fieldKey: string): boolean => {
    const prov = getSecretProvider(group, fieldKey);
    return prov === 'OpenAI' || prov === 'Gemini';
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
        const configured = Boolean(field.value);
        const allowIam = isBedrockSecretField(group, field.key);
        const allowEnv = isWebPlatformSecretField(group, field.key);
        const defaultSecretMode: SecretMode = allowIam
          ? (configured ? 'keep' : 'iam')
          : allowEnv && !configured
            ? 'replace'
            : 'keep';
        let mode: SecretMode = secretModes[field.key] ?? defaultSecretMode;
        if (mode === 'iam' && !allowIam) mode = allowEnv && !configured ? 'replace' : 'keep';
        if (mode === 'env' && !allowEnv) mode = allowIam && !configured ? 'iam' : 'keep';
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

  const isProviderSpecificFieldVisible = (group: ConfigGroup, fieldKey: string): boolean => {
    if (group.kind !== 'providers') return true;
    const extBedrock = getProviderDraftValue(group, 'extractionProvider') === 'Bedrock';
    const embBedrock = getProviderDraftValue(group, 'embeddingProvider') === 'Bedrock';
    if (
      ['extractionRegion', 'bedrockStructuredMode', 'bedrockPromptCaching', 'bedrockGuardrailId', 'bedrockGuardrailVersion'].includes(
        fieldKey,
      )
    ) {
      return extBedrock;
    }
    if (fieldKey === 'embeddingRegion') {
      return embBedrock;
    }
    if (fieldKey === 'embeddingDimensions') {
      const embModelField = group.fields.find((f) => f.key === 'embeddingModel');
      const embModel = embModelField ? String(getFieldDraftValue(group.kind, embModelField) ?? '').trim().toLowerCase() : '';
      if (!embModel || embModel.includes('ada-002')) return false;
      return true;
    }
    return true;
  };

  const applyExtractionPreset = (provider: string, model: ProviderExtractionModelOption, currentRegion: string) => {
    if (!activeGroup || activeGroup.kind !== 'providers' || isBusy) return;
    const prevProvider = getProviderDraftValue(activeGroup, 'extractionProvider');
    const patch: Record<string, unknown> = {
      extractionProvider: provider,
      extractionModel: model.id,
    };
    if (provider === 'Bedrock') {
      patch.extractionRegion = alignRegionForModel(model.id, currentRegion, model.recommendedRegion);
      if (model.structuredMode) patch.bedrockStructuredMode = model.structuredMode;
      if (typeof model.supportsCaching === 'boolean') patch.bedrockPromptCaching = model.supportsCaching;
      if (prevProvider !== 'Bedrock' && (!secretModes.extractionApiKey || secretModes.extractionApiKey === 'keep' || secretModes.extractionApiKey === 'env')) {
        handleSecretModeChange('extractionApiKey', 'iam');
      }
    }
    patchGroupFields('providers', patch);
    setCustomModelInput((prev) => ({ ...prev, extraction: false }));
  };

  const applyEmbeddingPreset = (provider: string, model: BedrockEmbeddingModel, currentRegion: string) => {
    if (!activeGroup || activeGroup.kind !== 'providers' || isBusy) return;
    const prevProvider = getProviderDraftValue(activeGroup, 'embeddingProvider');
    const dimsField = activeGroup.fields.find((f) => f.key === 'embeddingDimensions');
    const curDims = dimsField ? Number(getFieldDraftValue('providers', dimsField) ?? 0) : 0;
    const patch: Record<string, unknown> = {
      embeddingProvider: provider,
      embeddingModel: model.id,
    };
    if (provider === 'Bedrock') {
      patch.embeddingRegion = currentRegion || bedrockCatalog?.defaultRegion || 'ap-southeast-1';
      if (model.dimensions?.length && (curDims === 0 || !model.dimensions.includes(curDims))) {
        patch.embeddingDimensions = model.dimensions[0];
      }
      if (prevProvider !== 'Bedrock' && (!secretModes.embeddingApiKey || secretModes.embeddingApiKey === 'keep' || secretModes.embeddingApiKey === 'env')) {
        handleSecretModeChange('embeddingApiKey', 'iam');
      }
    } else if (curDims > 0 && model.dimensions?.length && !model.dimensions.includes(curDims)) {
      patch.embeddingDimensions = 0;
    }
    patchGroupFields('providers', patch);
    setCustomModelInput((prev) => ({ ...prev, embedding: false }));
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
              </div>
              <p className="text-xs text-secondary-foreground leading-relaxed">
                Quản trị tập trung nội dung Trang chủ/Bảng giá/Thông báo, hạn mức thương mại, mô hình AI và bộ điều phối thu thập. Thay đổi được lưu và áp dụng trực tiếp.
              </p>
            </div>
          </div>
          <div className="flex items-center shrink-0">
            <button
              type="button"
              className="kt-btn kt-btn-icon kt-btn-outline bg-background"
              aria-label="Làm mới"
              title="Làm mới cấu hình"
              disabled={isBusy}
              onClick={handleRefreshClick}
            >
              <IconRefresh size={15} aria-hidden="true" className={pendingAction === 'refresh' ? 'bt-admin-icon-spin' : undefined} />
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
        isBusy ? (
          <SettingsSplitSkeleton />
        ) : (
          <div className="kt-card">
            <div className="kt-card-content py-8 text-center text-sm text-secondary-foreground">
              {visibleError
                ? 'Không thể hiển thị nhóm cấu hình do lỗi tải dữ liệu. Vui lòng nhấn Làm mới để thử lại.'
                : 'Chưa có nhóm cấu hình nào được cung cấp từ máy chủ.'}
            </div>
          </div>
        )
      ) : (
        /* Metronic v9.5.0 Demo 10 Sidebar Settings Split (account/home/settings-sidebar.html:3060) */
        <div className="flex flex-col lg:flex-row items-start grow gap-5 lg:gap-7.5 min-w-0 bt-v95-fade-in">
          <aside
            className="w-full lg:w-[270px] shrink-0 kt-card p-3.5"
            aria-label="Điều hướng nhóm cấu hình"
          >
            <form
              role="search"
              autoComplete="off"
              onSubmit={(e) => e.preventDefault()}
              className="mb-3"
            >
              <label className="kt-input w-full">
                <IconSearch size={14} aria-hidden="true" className="text-muted-foreground shrink-0" />
                <input
                  id={`${baseId}-group-search`}
                  name="bt_cfg_group_search"
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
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
            </form>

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
                    {formatApplyMode(activeGroup.applyMode)}
                  </span>
                </div>
              </div>

              {activeGroup.kind === 'aws-service-hub' &&
              awsServiceHub &&
              onToggleAwsService &&
              onSaveAwsService &&
              onProbeAwsService ? (
                <AwsServiceHubPanel
                  hub={awsServiceHub}
                  theme={theme}
                  busy={isBusy}
                  onToggleService={onToggleAwsService}
                  onSaveService={onSaveAwsService}
                  onProbeService={onProbeAwsService}
                  onCreateSnapshot={onCreateArchitectureSnapshot}
                  onSelectConfigGroup={handleSelectGroup}
                  onNavigateAdminRoute={onNavigateAdminRoute}
                />
              ) : activeGroup.kind === 'ui-feature-catalog' &&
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
                  <div className="rounded-lg border border-dashed border-input bg-muted/50 p-4 flex items-center justify-between flex-wrap gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-mono mb-1">
                        Trạng thái nhóm: {formatStatus(activeGroup.status)}
                      </p>
                      <p className="text-xs text-secondary-foreground">{activeGroup.description}</p>
                    </div>
                    {awsServiceHub &&
                      (activeGroup.kind === 'sources' || activeGroup.kind === 'delivery') && (
                        <button
                          type="button"
                          className="kt-btn kt-btn-sm kt-btn-primary shrink-0"
                          onClick={() => handleSelectGroup('aws-service-hub')}
                        >
                          Mở Trung tâm Dịch vụ AWS &amp; Hệ thống →
                        </button>
                      )}
                    {activeGroup.kind === 'products' && onNavigateAdminRoute && (
                      <button
                        type="button"
                        className="kt-btn kt-btn-sm kt-btn-primary shrink-0"
                        onClick={() => onNavigateAdminRoute('plans')}
                      >
                        Mở Quản lý Gói &amp; Cổng thanh toán →
                      </button>
                    )}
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

                  {(activeGroup.kind === 'jobs-schedule' || activeGroup.kind === 'security-policy') &&
                    architectureStatus && (
                      <ArchitectureRuntimePanel
                        mode={activeGroup.kind === 'jobs-schedule' ? 'jobs' : 'security'}
                        status={architectureStatus}
                        busy={isBusy}
                        onTriggerJob={onTriggerCronJob}
                      />
                    )}

                  {/* Metronic v9.5 kt-tabs kt-tabs-line (only shown for multi-section groups) */}
                  {['providers', 'quality', 'pipeline'].includes(activeGroup.kind) && (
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
                        ]
                      : activeGroup.kind === 'quality'
                        ? [
                            ['params', 'Chấm điểm'],
                            ['diversity', 'Đa dạng mẫu'],
                            ['preview', 'So sánh mẫu'],
                          ]
                        : [
                            ['layer1', 'Tầng 1 · Nhiễu MXH'],
                            ['layer2', 'Tầng 2 · Thực thể'],
                            ['layer3', 'Tầng 3 · Gom trùng'],
                            ['layer4', 'Tầng 4 · ONNX & LLM'],
                            ['layer5', 'Tầng 5 · Tổng hợp'],
                            ...(onPipelinePreview ? [['simulator', 'Mô phỏng 5 tầng']] : []),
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
                  )}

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
                      <form
                        autoComplete="off"
                        onSubmit={(e) => e.preventDefault()}
                        className="kt-card-content grid grid-cols-1 md:grid-cols-2 gap-5"
                        id={`${baseId}-settings-panel`}
                        role="tabpanel"
                        aria-labelledby={`${baseId}-tab-${subTab}`}
                      >
                        {activeGroup.fields
                          .filter(
                            (field) =>
                              (!['providers', 'quality', 'pipeline'].includes(activeGroup.kind) ||
                                fieldTab(activeGroup.kind, field.key) === subTab) &&
                              isProviderSpecificFieldVisible(activeGroup, field.key),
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
                              const secretProv = getSecretProvider(activeGroup, field.key);
                              const secretCat = getProviderCatalog(secretProv);
                              const allowIam = secretProv === 'Bedrock';
                              const allowEnv = secretProv === 'OpenAI' || secretProv === 'Gemini';
                              const availableModes: readonly SecretMode[] = allowIam
                                ? (['iam', 'replace', 'keep', 'clear'] as const)
                                : allowEnv
                                  ? (['replace', 'env', 'keep', 'clear'] as const)
                                  : (['keep', 'replace', 'clear'] as const);
                              const defaultSecretMode: SecretMode = allowIam
                                ? (configured ? 'keep' : 'iam')
                                : allowEnv && !configured
                                  ? 'replace'
                                  : 'keep';
                              const rawMode = secretModes[field.key];
                              const mode: SecretMode =
                                rawMode &&
                                (rawMode !== 'iam' || allowIam) &&
                                (rawMode !== 'env' || allowEnv)
                                  ? rawMode
                                  : defaultSecretMode;
                              const secretVal =
                                mode === 'replace' ? (secretBuffers[field.key] ?? '') : '';
                              const canCopyExtractionKey =
                                field.key === 'embeddingApiKey' &&
                                allowEnv &&
                                secretProv === getProviderDraftValue(activeGroup, 'extractionProvider') &&
                                Boolean(secretBuffers.extractionApiKey) &&
                                secretBuffers.embeddingApiKey !== secretBuffers.extractionApiKey;
                              const dynamicSecretHelp = secretCat
                                ? allowIam
                                  ? 'Với Bedrock: chọn IAM Role tự động (hoặc AWS_BEARER_TOKEN_BEDROCK), hoặc nhập AKIA...:Secret[:SessionToken], hoặc Bedrock API Key (ABSK...).'
                                  : `Lấy khóa trực tiếp từ ${secretCat.portalLabel}, hoặc chọn "Biến môi trường máy chủ" (${secretCat.envVarHint}).`
                                : field.help;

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
                                    <div className="flex items-center flex-wrap gap-2">
                                      {canCopyExtractionKey && (
                                        <button
                                          type="button"
                                          className="kt-btn kt-btn-xs kt-btn-outline"
                                          disabled={isBusy}
                                          onClick={() => {
                                            handleSecretModeChange('embeddingApiKey', 'replace');
                                            handleSecretInputChange(
                                              'embeddingApiKey',
                                              secretBuffersRef.current.extractionApiKey ?? '',
                                            );
                                          }}
                                        >
                                          Dùng chung khóa vừa nhập ở tab Phân tích
                                        </button>
                                      )}
                                      <span
                                        data-slot="badge"
                                        className={`kt-badge kt-badge-sm kt-badge-outline ${
                                          mode === 'iam' || mode === 'env'
                                            ? 'kt-badge-primary'
                                            : configured || secretVal.length > 0
                                              ? 'kt-badge-success'
                                              : 'kt-badge-secondary'
                                        }`}
                                      >
                                        {mode === 'iam'
                                          ? 'Chế độ IAM Role'
                                          : mode === 'env'
                                            ? `Biến ${secretCat?.envVarHint ?? 'ENV'}`
                                            : secretVal.length > 0
                                              ? 'Sẵn sàng lưu khóa mới'
                                              : configured
                                                ? 'Đã cấu hình'
                                                : 'Chưa cấu hình'}
                                      </span>
                                    </div>
                                  </div>
                                  {dynamicSecretHelp && (
                                    <p id={helpId} className="text-xs text-secondary-foreground">
                                      {dynamicSecretHelp}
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
                                    name={`bt_cfg_secret_${activeGroup.kind}_${field.key}`}
                                    type="password"
                                    className="kt-input"
                                    autoComplete="new-password"
                                    spellCheck={false}
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    data-bwignore="true"
                                    data-form-type="other"
                                    disabled={isBusy || mode !== 'replace'}
                                    aria-describedby={describedBy}
                                    value={secretVal}
                                    placeholder={
                                      mode === 'replace'
                                        ? (secretCat?.keyPlaceholder ?? 'Nhập khóa bảo mật mới...')
                                        : mode === 'iam'
                                          ? 'Tự động dùng IAM Task Role / ~/.aws/credentials / AWS_BEARER_TOKEN_BEDROCK'
                                          : mode === 'env'
                                            ? `Tự động đọc biến môi trường máy chủ: ${secretCat?.envVarHint ?? 'OPENAI_API_KEY / GEMINI_API_KEY'}`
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
                            const currentStr = String(currentVal ?? '');
                            const extProvider =
                              activeGroup.kind === 'providers'
                                ? getProviderDraftValue(activeGroup, 'extractionProvider')
                                : '';
                            const embProvider =
                              activeGroup.kind === 'providers'
                                ? getProviderDraftValue(activeGroup, 'embeddingProvider')
                                : '';
                            const extCatalog =
                              activeGroup.kind === 'providers' && field.key === 'extractionModel'
                                ? getProviderCatalog(extProvider)
                                : null;
                            const embCatalog =
                              activeGroup.kind === 'providers' && field.key === 'embeddingModel'
                                ? getProviderCatalog(embProvider)
                                : null;
                            const isBedrockRegionField =
                              activeGroup.kind === 'providers' &&
                              (field.key === 'extractionRegion' || field.key === 'embeddingRegion') &&
                              Boolean(bedrockCatalog?.regions?.length);
                            const isWideField = field.type === 'textarea';
                            const effectiveFieldOptions = (() => {
                              if (
                                activeGroup.kind === 'providers' &&
                                field.key === 'embeddingDimensions' &&
                                Array.isArray(field.options)
                              ) {
                                const embModelField = activeGroup.fields.find((f) => f.key === 'embeddingModel');
                                const embModelId = embModelField
                                  ? String(getFieldDraftValue('providers', embModelField) ?? '').trim()
                                  : '';
                                const pCat = getProviderCatalog(embProvider);
                                const matchedModel = pCat?.embeddingModels.find((m) => m.id === embModelId);
                                if (matchedModel?.dimensions?.length) {
                                  const allowed = new Set<number>([0, ...matchedModel.dimensions]);
                                  return field.options.filter((o) => allowed.has(Number(o.value)));
                                }
                              }
                              return field.options;
                            })();
                            const effectiveHelp = (() => {
                              if (activeGroup.kind === 'providers' && field.key === 'extractionModel' && extCatalog) {
                                return extProvider === 'Bedrock'
                                  ? 'Chọn mô hình / Cross-Region Inference Profile trên AWS Bedrock hoặc nhập ARN tùy chỉnh.'
                                  : `Chọn mô hình xử lý từ ${extCatalog.portalLabel} hoặc chọn tùy chỉnh để nhập mã model mới.`;
                              }
                              if (activeGroup.kind === 'providers' && field.key === 'embeddingModel' && embCatalog) {
                                return `Chọn mô hình Vector Embedding của ${embProvider} (hỗ trợ kết hợp độc lập với nhà cung cấp phân tích).`;
                              }
                              return field.help;
                            })();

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
                                {effectiveHelp && (
                                  <p id={helpId} className="text-xs text-secondary-foreground">
                                    {effectiveHelp}
                                  </p>
                                )}
                                {extCatalog && extCatalog.extractionModels.length > 0 ? (
                                  (() => {
                                    const inPreset = extCatalog.extractionModels.some(
                                      (m) => m.id === currentStr,
                                    );
                                    const showCustom =
                                      customModelInput.extraction || (!inPreset && currentStr.length > 0);
                                    const regionField = activeGroup.fields.find(
                                      (f) => f.key === 'extractionRegion',
                                    );
                                    const curRegion = regionField
                                      ? String(getFieldDraftValue('providers', regionField) ?? '')
                                      : '';
                                    const customLabel =
                                      extProvider === 'Bedrock'
                                        ? 'Tùy chỉnh mã Model / Application Inference Profile ARN...'
                                        : `Tùy chỉnh mã Model ${extProvider} khác...`;
                                    const customPlaceholder =
                                      extProvider === 'Bedrock'
                                        ? 'arn:aws:bedrock:ap-southeast-1:123456789012:application-inference-profile/...'
                                        : extProvider === 'Gemini'
                                          ? 'VD: gemini-2.5-pro-preview-05-06'
                                          : 'VD: gpt-4.1-2025-04-14 hoặc o3';
                                    return (
                                      <div className="grid gap-2">
                                        <select
                                          id={inputId}
                                          className="kt-select"
                                          value={
                                            showCustom
                                              ? '__custom__'
                                              : inPreset
                                                ? currentStr
                                                : ''
                                          }
                                          disabled={isBusy}
                                          aria-describedby={describedBy}
                                          onChange={(e) => {
                                            const picked = e.target.value;
                                            if (picked === '__custom__') {
                                              setCustomModelInput((prev) => ({
                                                ...prev,
                                                extraction: true,
                                              }));
                                              return;
                                            }
                                            if (picked === '') {
                                              setCustomModelInput((prev) => ({
                                                ...prev,
                                                extraction: false,
                                              }));
                                              handleFieldChange(activeGroup.kind, field, '');
                                              return;
                                            }
                                            const preset = extCatalog.extractionModels.find(
                                              (m) => m.id === picked,
                                            );
                                            if (preset) {
                                              applyExtractionPreset(extProvider, preset, curRegion);
                                            }
                                          }}
                                        >
                                          {!inPreset && !showCustom && (
                                            <option value="">{`— Chọn mô hình ${extProvider} —`}</option>
                                          )}
                                          {extCatalog.extractionModels.map((m) => (
                                            <option key={m.id} value={m.id}>
                                              {`${m.label} — ${m.id}`}
                                            </option>
                                          ))}
                                          <option value="__custom__">{customLabel}</option>
                                        </select>
                                        {showCustom && (
                                          <input
                                            name={`bt_cfg_custom_ext_${field.key}`}
                                            type="text"
                                            autoComplete="off"
                                            data-lpignore="true"
                                            data-1p-ignore="true"
                                            data-form-type="other"
                                            className="kt-input font-mono text-xs"
                                            aria-label={`Mã Model ${extProvider} phân tích tùy chỉnh`}
                                            placeholder={customPlaceholder}
                                            value={currentStr}
                                            disabled={isBusy}
                                            onChange={(e) =>
                                              handleFieldChange(
                                                activeGroup.kind,
                                                field,
                                                e.target.value,
                                              )
                                            }
                                          />
                                        )}
                                      </div>
                                    );
                                  })()
                                ) : embCatalog && embCatalog.embeddingModels.length > 0 ? (
                                  (() => {
                                    const inPreset = embCatalog.embeddingModels.some(
                                      (m) => m.id === currentStr,
                                    );
                                    const showCustom =
                                      customModelInput.embedding || (!inPreset && currentStr.length > 0);
                                    const regionField = activeGroup.fields.find(
                                      (f) => f.key === 'embeddingRegion',
                                    );
                                    const curRegion = regionField
                                      ? String(getFieldDraftValue('providers', regionField) ?? '')
                                      : '';
                                    const customPlaceholder =
                                      embProvider === 'Bedrock'
                                        ? 'cohere.embed-multilingual-v3'
                                        : embProvider === 'Gemini'
                                          ? 'gemini-embedding-001'
                                          : 'text-embedding-3-small';
                                    return (
                                      <div className="grid gap-2">
                                        <select
                                          id={inputId}
                                          className="kt-select"
                                          value={
                                            showCustom
                                              ? '__custom__'
                                              : inPreset
                                                ? currentStr
                                                : ''
                                          }
                                          disabled={isBusy}
                                          aria-describedby={describedBy}
                                          onChange={(e) => {
                                            const picked = e.target.value;
                                            if (picked === '__custom__') {
                                              setCustomModelInput((prev) => ({
                                                ...prev,
                                                embedding: true,
                                              }));
                                              return;
                                            }
                                            if (picked === '') {
                                              setCustomModelInput((prev) => ({
                                                ...prev,
                                                embedding: false,
                                              }));
                                              handleFieldChange(activeGroup.kind, field, '');
                                              return;
                                            }
                                            const preset = embCatalog.embeddingModels.find(
                                              (m) => m.id === picked,
                                            );
                                            if (preset) {
                                              applyEmbeddingPreset(embProvider, preset, curRegion);
                                            }
                                          }}
                                        >
                                          <option value="">{`Không dùng Vector ${embProvider} riêng`}</option>
                                          {embCatalog.embeddingModels.map((m) => (
                                            <option key={m.id} value={m.id}>
                                              {`${m.label} — ${m.id}`}
                                            </option>
                                          ))}
                                          <option value="__custom__">
                                            {`Tùy chỉnh mã Model Vector ${embProvider} khác...`}
                                          </option>
                                        </select>
                                        {showCustom && (
                                          <input
                                            name={`bt_cfg_custom_emb_${field.key}`}
                                            type="text"
                                            autoComplete="off"
                                            data-lpignore="true"
                                            data-1p-ignore="true"
                                            data-form-type="other"
                                            className="kt-input font-mono text-xs"
                                            aria-label={`Mã Model Vector ${embProvider} tùy chỉnh`}
                                            placeholder={customPlaceholder}
                                            value={currentStr}
                                            disabled={isBusy}
                                            onChange={(e) =>
                                              handleFieldChange(
                                                activeGroup.kind,
                                                field,
                                                e.target.value,
                                              )
                                            }
                                          />
                                        )}
                                      </div>
                                    );
                                  })()
                                ) : isBedrockRegionField && bedrockCatalog ? (
                                  <select
                                    id={inputId}
                                    className="kt-select"
                                    value={currentStr}
                                    disabled={isBusy}
                                    aria-describedby={describedBy}
                                    onChange={(e) =>
                                      handleFieldChange(activeGroup.kind, field, e.target.value)
                                    }
                                  >
                                    <option value="">
                                      {`Theo máy chủ (${bedrockCatalog.defaultRegion} / AWS_REGION)`}
                                    </option>
                                    {bedrockCatalog.regions.map((r) => (
                                      <option key={r.id} value={r.id}>
                                        {`${r.id} — ${r.label}`}
                                      </option>
                                    ))}
                                    {currentStr &&
                                      !bedrockCatalog.regions.some((r) => r.id === currentStr) && (
                                        <option value={currentStr}>{currentStr}</option>
                                      )}
                                  </select>
                                ) : field.type === 'boolean' ? (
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
                                  (effectiveFieldOptions && effectiveFieldOptions.length > 0) ? (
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
                                    {(effectiveFieldOptions ?? []).map((opt) => (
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
                                    name={`bt_cfg_${activeGroup.kind}_${field.key}`}
                                    type="text"
                                    autoComplete="off"
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    data-bwignore="true"
                                    data-form-type="other"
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
                      </form>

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
                            className="kt-btn kt-btn-primary"
                            disabled={isBusy}
                            onClick={() => handleFormActionClick('publish')}
                          >
                            {pendingAction === 'publish' ? 'Đang lưu...' : 'Lưu cấu hình'}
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
                      {activeGroup.fields
                        .filter((field) => isProviderSpecificFieldVisible(activeGroup, field.key))
                        .map((field) => {
                        if (field.type === 'secret') {
                          const configured = Boolean(field.value);
                          const allowIam = isBedrockSecretField(activeGroup, field.key);
                          const defaultSecretMode: SecretMode =
                            allowIam && !configured ? 'iam' : 'keep';
                          const rawMode: SecretMode = secretModes[field.key] ?? defaultSecretMode;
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
