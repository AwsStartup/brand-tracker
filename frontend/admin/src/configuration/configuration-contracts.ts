import type { QualityPreviewInput, QualityPreviewResult } from './quality-contracts';

export type ConfigAction = 'validate' | 'draft' | 'publish' | 'rollback';

export interface ConfigField {
  key: string;
  label: string;
  type: 'number' | 'text' | 'textarea' | 'secret' | 'select' | 'boolean';
  value: unknown;
  help?: string;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  options?: { value: string | number; label: string }[] | null;
}

export interface ConfigHistory {
  revision: number;
  createdUtc: string;
  state: string;
  hash: string;
  restoredFrom?: number | null;
}

export interface ConfigGroup {
  kind: string;
  title: string;
  description: string;
  applyMode: string;
  status: string;
  revision: number;
  hash: string;
  fields: ConfigField[];
  history: ConfigHistory[];
}

export interface BedrockRegionOption {
  id: string;
  label: string;
}

export interface BedrockAuthModeOption {
  id: string;
  label: string;
  secretFormat: string;
}

export interface BedrockExtractionModel {
  id: string;
  family: string;
  label: string;
  supportsCaching: boolean;
  structuredMode: string;
  recommendedRegion?: string | null;
}

export interface ArchitectureServiceItem {
  id: string;
  category: string;
  title: string;
  ready: boolean;
  state: string;
  summary: string;
}

export interface ArchitectureCronJobItem {
  id: string;
  label: string;
  queue: string;
  purpose: string;
  cron: string;
  registered: boolean;
  lastExecutionUtc?: string | null;
  nextExecutionUtc?: string | null;
  lastJobState?: string | null;
}

export interface ArchitectureStatusSnapshot {
  asOfUtc: string;
  jobsEnabled: boolean;
  workerStats: {
    activeServers: number;
    enqueued: number;
    processing: number;
    scheduled: number;
    succeeded: number;
    failed: number;
  };
  services: ArchitectureServiceItem[];
  cronJobs: ArchitectureCronJobItem[];
}

export interface BedrockEmbeddingModel {
  id: string;
  label: string;
  dimensions: number[];
}

export interface ProviderExtractionModelOption {
  id: string;
  family?: string;
  label: string;
  supportsCaching?: boolean;
  structuredMode?: string;
  recommendedRegion?: string | null;
}

export interface ProviderCatalogEntry {
  provider: 'OpenAI' | 'Gemini' | 'Bedrock';
  portalLabel: string;
  keyPlaceholder: string;
  envVarHint: string;
  defaultExtractionModel: string;
  defaultEmbeddingModel: string;
  extractionModels: ProviderExtractionModelOption[];
  embeddingModels: BedrockEmbeddingModel[];
}

export interface BedrockCatalog {
  defaultRegion: string;
  regions: BedrockRegionOption[];
  authModes: BedrockAuthModeOption[];
  extractionModels: BedrockExtractionModel[];
  embeddingModels: BedrockEmbeddingModel[];
  providerCatalogs?: {
    OpenAI?: ProviderCatalogEntry;
    Gemini?: ProviderCatalogEntry;
    Bedrock?: ProviderCatalogEntry;
  } | null;
}

export interface IntelligenceProbeInput {
  values: Record<string, unknown> | null;
  probeEmbedding: boolean;
}

export interface IntelligenceProbeSection {
  ok: boolean;
  provider?: string | null;
  model?: string | null;
  region?: string | null;
  authMode?: string | null;
  dimensions?: number | null;
  latencyMs?: number | null;
  selectedCount?: number | null;
  error?: string | null;
}

export interface IntelligenceProbeResult {
  extraction: IntelligenceProbeSection;
  embedding?: IntelligenceProbeSection | null;
}

export interface PipelineRuntimeServiceHealth {
  ready?: boolean;
  configured?: boolean;
  state?: string;
  model?: string | null;
  checkedUtc?: string | null;
}

export interface PipelineRuntimeHealth {
  localSentiment?: PipelineRuntimeServiceHealth | null;
  localSemantic?: PipelineRuntimeServiceHealth | null;
}

export interface PipelinePreviewSample {
  id: string;
  text: string;
  parentId?: string | null;
  author?: string | null;
  likes?: number | null;
}

export interface PipelinePreviewInput {
  values?: Record<string, unknown> | null;
  brandFocus?: string | null;
  postTitle: string;
  samples: PipelinePreviewSample[];
}

export interface PipelinePreviewRow {
  id: string;
  preview: string;
  layer1Decision: string;
  layer1Reasons: string[];
  sentiment: string;
  binaryPolarity?: string | null;
  confidence?: number | null;
  clauseMixed: boolean;
  needsReview: boolean;
  priority: number;
  selectedForSynthesis: boolean;
  skippedPaidExtraction: boolean;
}

export interface PipelinePreviewResult {
  summary: {
    totalSamples: number;
    passedLayer1Hygiene: number;
    filteredNoise: number;
    scoredByLocalOnnx: number;
    selectedForAi: number;
    skippedPurePraise: number;
  };
  items: PipelinePreviewRow[];
}

export interface OAuthGatewayStatus {
  publicBaseUrl: string;
  googleEnabled: boolean;
  googleReady: boolean;
  googleClientId: string;
  hasGoogleClientSecret: boolean;
  googleSecretHint?: string | null;
  googleCallbackUrl: string;
  gitHubEnabled: boolean;
  gitHubReady: boolean;
  gitHubClientId: string;
  hasGitHubClientSecret: boolean;
  gitHubSecretHint?: string | null;
  gitHubCallbackUrl: string;
  revision: number;
}

export interface OAuthGatewayUpdateInput {
  publicBaseUrl: string;
  googleEnabled: boolean;
  googleClientId: string;
  googleClientSecret: string;
  clearGoogleClientSecret: boolean;
  gitHubEnabled: boolean;
  gitHubClientId: string;
  gitHubClientSecret: string;
  clearGitHubClientSecret: boolean;
}

export interface FeatureModePolicy {
  defaultMode: 'basic' | 'advanced';
  allowUserModeSwitch: boolean;
}

export interface FeatureCatalogSectionInfo {
  key: string;
  title: string;
  description: string;
  order: number;
}

export interface FeatureCatalogItem {
  key: string;
  section: string;
  title: string;
  description: string;
  tier: 'core' | 'advanced';
  enabled: boolean;
  order: number;
  coreLocked: boolean;
  routes?: string[] | null;
  surface?: string | null;
}

export interface FeatureCatalogSummary {
  total: number;
  coreCount: number;
  advancedCount: number;
  disabledCount: number;
  visibleInBasicCount: number;
  visibleInAdvancedCount: number;
}

export interface FeatureCatalogHistoryRow {
  revision: number;
  state: string;
  createdUtc: string;
  actor?: string | null;
  hash: string;
  restoredFrom?: number | null;
}

export interface AdminFeatureCatalogPayload {
  kind: string;
  revision: number;
  hash: string;
  modePolicy: FeatureModePolicy;
  sections: FeatureCatalogSectionInfo[];
  items: FeatureCatalogItem[];
  summary: FeatureCatalogSummary;
  history: FeatureCatalogHistoryRow[];
}

export interface FeatureCatalogUpdateInput {
  expectedRevision: number;
  modePolicy: FeatureModePolicy;
  items: Array<{
    key: string;
    tier: 'core' | 'advanced';
    enabled: boolean;
    order?: number | null;
  }>;
}

export interface AwsServiceFieldSpec {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'select' | 'secret';
  value: unknown;
  help?: string;
  min?: number | null;
  max?: number | null;
  options?: Array<{ value: string | number; label: string }> | null;
  hasSecret?: boolean;
  secretHint?: string | null;
}

export interface AwsServiceCardDto {
  id: string;
  category: string;
  categoryLabel: string;
  awsNode: string;
  title: string;
  subtitle: string;
  iconClass: string;
  enabled: boolean;
  ready: boolean;
  state: 'Ready' | 'Warning' | 'Misconfigured' | 'Disabled' | string;
  summary: string;
  metrics: string[];
  fields: AwsServiceFieldSpec[];
  canonicalJumpKind?: string | null;
  canonicalJumpRoute?: string | null;
  canonicalJumpLabel?: string | null;
  supportsProbe: boolean;
}

export interface AwsArchitectureRecommendationDto {
  id: string;
  serviceName: string;
  category: string;
  priority: string;
  status: string;
  currentGap: string;
  proposedBenefit: string;
  cloudFormationRef: string;
}

export interface AwsServiceHubSummary {
  totalServices: number;
  enabledServices: number;
  readyServices: number;
  attentionServices: number;
  dailyAiSpendVnd: number;
  monthlyAiSpendVnd: number;
  monthlyAiBudgetVnd: number;
  storedArtifacts: number;
}

export interface AwsServiceHubPayload {
  asOfUtc: string;
  revision: number;
  summary: AwsServiceHubSummary;
  services: AwsServiceCardDto[];
  recommendations: AwsArchitectureRecommendationDto[];
}

export interface AwsServiceProbeResponse {
  ok: boolean;
  serviceId: string;
  latencyMs?: number;
  message: string;
}

export interface ConfigurationCenterProps {
  groups: ConfigGroup[];
  selectedKind?: string;
  theme: 'light' | 'dark';
  busy: boolean;
  error: string;
  message: string;
  onAction: (
    kind: string,
    action: ConfigAction,
    input: {
      expectedRevision: number;
      values?: Record<string, unknown>;
      targetRevision?: number;
    },
  ) => Promise<void>;
  onRefresh: () => Promise<void>;
  onQualityPreview?: (input: QualityPreviewInput) => Promise<QualityPreviewResult>;
  bedrockCatalog?: BedrockCatalog | null;
  onProbeIntelligence?: (input: IntelligenceProbeInput) => Promise<IntelligenceProbeResult>;
  pipelineRuntime?: PipelineRuntimeHealth | null;
  onPipelinePreview?: (input: PipelinePreviewInput) => Promise<PipelinePreviewResult>;
  oauthGateways?: OAuthGatewayStatus | null;
  onSaveOAuthGateways?: (input: OAuthGatewayUpdateInput) => Promise<OAuthGatewayStatus>;
  featureCatalog?: AdminFeatureCatalogPayload | null;
  onSaveFeatureCatalog?: (input: FeatureCatalogUpdateInput) => Promise<AdminFeatureCatalogPayload>;
  onResetFeatureCatalog?: (expectedRevision: number) => Promise<AdminFeatureCatalogPayload>;
  onRollbackFeatureCatalog?: (
    expectedRevision: number,
    targetRevision: number,
  ) => Promise<AdminFeatureCatalogPayload>;
  architectureStatus?: ArchitectureStatusSnapshot | null;
  onTriggerCronJob?: (jobId: string) => Promise<ArchitectureStatusSnapshot>;
  awsServiceHub?: AwsServiceHubPayload | null;
  onToggleAwsService?: (serviceId: string, enabled: boolean) => Promise<AwsServiceHubPayload>;
  onSaveAwsService?: (
    serviceId: string,
    input: {
      enabled: boolean;
      values: Record<string, unknown>;
      secrets: Record<string, string>;
      clearSecrets: string[];
    },
  ) => Promise<AwsServiceHubPayload>;
  onProbeAwsService?: (
    serviceId: string,
    input?: { testEmailRecipient?: string },
  ) => Promise<AwsServiceProbeResponse>;
  onCreateArchitectureSnapshot?: () => Promise<{ id: string; storageBackend: string; objectKey: string }>;
  onNavigateAdminRoute?: (routeId: string) => void;
}
