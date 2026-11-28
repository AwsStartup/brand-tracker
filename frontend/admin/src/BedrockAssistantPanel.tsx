import React from 'react';
import {
  Activity as IconActivity,
  CheckCircle2 as IconCheckCircle,
  Cloud as IconCloud,
  Cpu as IconCpu,
  KeyRound as IconKeyRound,
  ShieldCheck as IconShieldCheck,
  Sparkles as IconSparkles,
  XCircle as IconXCircle,
} from 'lucide-react';
import type {
  BedrockCatalog,
  BedrockEmbeddingModel,
  BedrockExtractionModel,
  IntelligenceProbeResult,
  IntelligenceProbeSection,
} from './configuration-contracts';
import { V95HexBadge } from './V95HexBadge';

export interface BedrockCatalogStripProps {
  mode: 'extraction' | 'embedding';
  catalog: BedrockCatalog;
  currentProvider: string;
  currentModel: string;
  currentRegion: string;
  currentDimensions?: number;
  busy: boolean;
  onSelectExtractionModel: (model: BedrockExtractionModel, defaultRegion: string) => void;
  onSelectEmbeddingModel: (model: BedrockEmbeddingModel, defaultRegion: string) => void;
  onSelectRegion: (regionId: string) => void;
  onSelectDimensions?: (dimensions: number) => void;
  onSelectIamAuth: () => void;
}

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
    case 'api-key':
      return 'API Key';
    default:
      return authMode || '—';
  }
}

/* Metronic v9.5.0 Demo 10 Amazon Bedrock Quick Catalog (ZERO <img> & ZERO <details>) */
export function BedrockCatalogStrip(props: BedrockCatalogStripProps) {
  const {
    mode,
    catalog,
    currentProvider,
    currentModel,
    currentRegion,
    currentDimensions,
    busy,
    onSelectExtractionModel,
    onSelectEmbeddingModel,
    onSelectRegion,
    onSelectDimensions,
    onSelectIamAuth,
  } = props;

  const isBedrock = currentProvider === 'Bedrock';
  const effectiveRegion = currentRegion || catalog.defaultRegion || 'ap-southeast-1';

  return (
    <section
      className="md:col-span-2 rounded-xl border border-primary bg-primary/5 p-4 grid gap-4"
      aria-label={
        mode === 'extraction'
          ? 'Danh mục nhanh Amazon Bedrock Converse'
          : 'Danh mục nhanh Amazon Bedrock Vector Embeddings'
      }
    >
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <V95HexBadge iconClass={mode === 'extraction' ? 'ki-cloud' : 'ki-data'} tone="primary" size="md" />
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h3 className="text-sm font-bold text-mono">
                {mode === 'extraction'
                  ? 'Danh mục Amazon Bedrock · Cross-Region Inference Profiles'
                  : 'Danh mục Amazon Bedrock · Mô hình Vector Embeddings'}
              </h3>
              <span
                data-slot="badge"
                className={`kt-badge kt-badge-xs kt-badge-outline ${
                  isBedrock ? 'kt-badge-success' : 'kt-badge-primary'
                }`}
              >
                {isBedrock ? 'Đang chọn Amazon Bedrock' : 'Chọn 1 chạm để chuyển sang Bedrock'}
              </span>
            </div>
            <p className="text-xs text-secondary-foreground mt-0.5">
              {mode === 'extraction'
                ? 'Chọn nhanh AWS Region, Inference Profile (tự điền Structured Mode & Prompt Caching) và phương thức IAM Role / SigV4 / Bearer.'
                : 'Chọn nhanh Amazon Titan Text Embeddings V2 (256/512/1024 chiều) hoặc Cohere Embed Multilingual v3 cho tiếng Việt.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="kt-btn kt-btn-sm kt-btn-outline bg-background"
          disabled={busy}
          onClick={onSelectIamAuth}
        >
          <IconShieldCheck size={14} aria-hidden />
          <span>Dùng IAM Role tự động</span>
        </button>
      </div>

      {/* AWS Regions 1-Click Chips */}
      <div className="grid gap-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-mono">
          <IconCloud size={13} aria-hidden className="text-primary" />
          <span>Chọn nhanh AWS Region</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {catalog.regions.map((region) => {
            const active = isBedrock && effectiveRegion === region.id;
            return (
              <button
                key={region.id}
                type="button"
                disabled={busy}
                onClick={() => onSelectRegion(region.id)}
                className={`kt-btn kt-btn-sm cursor-pointer ${
                  active ? 'kt-btn-primary' : 'kt-btn-outline bg-background'
                }`}
                title={region.label}
              >
                <span className="font-mono">{region.id}</span>
                {region.id === catalog.defaultRegion && (
                  <span className="opacity-80">· VN khuyến nghị</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Model Presets */}
      {mode === 'extraction' ? (
        <div className="grid gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-mono">
            <IconCpu size={13} aria-hidden className="text-primary" />
            <span>Inference Profile phân tích khuyến nghị (1 chạm)</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {catalog.extractionModels.map((model) => {
              const active = isBedrock && currentModel === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onSelectExtractionModel(model, effectiveRegion)}
                  className={`text-start rounded-lg border p-3 transition-colors cursor-pointer grid gap-1.5 ${
                    active
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-mono">{model.family}</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        data-slot="badge"
                        className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary font-mono"
                      >
                        {model.structuredMode}
                      </span>
                      {model.supportsCaching && (
                        <span
                          data-slot="badge"
                          className="kt-badge kt-badge-xs kt-badge-outline kt-badge-success"
                        >
                          Prompt Cache
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-foreground leading-snug">{model.label}</div>
                  <div className="font-mono text-[11px] text-muted-foreground break-all">{model.id}</div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-mono">
            <IconSparkles size={13} aria-hidden className="text-primary" />
            <span>Mô hình Vector Embeddings Bedrock (1 chạm)</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {catalog.embeddingModels.map((model) => {
              const active = isBedrock && currentModel === model.id;
              return (
                <div
                  key={model.id}
                  className={`rounded-lg border p-3 grid gap-2 ${
                    active ? 'border-primary bg-primary/10' : 'border-border bg-background'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-mono">{model.label}</div>
                      <div className="font-mono text-[11px] text-muted-foreground break-all mt-0.5">
                        {model.id}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSelectEmbeddingModel(model, effectiveRegion)}
                      className={`kt-btn kt-btn-sm shrink-0 ${
                        active ? 'kt-btn-primary' : 'kt-btn-outline'
                      }`}
                    >
                      {active ? 'Đang chọn' : 'Áp dụng'}
                    </button>
                  </div>
                  {model.dimensions?.length > 0 && onSelectDimensions && (
                    <div className="flex items-center flex-wrap gap-1.5 pt-1 border-t border-border">
                      <span className="text-[11px] text-secondary-foreground font-medium">Số chiều:</span>
                      {model.dimensions.map((dim) => (
                        <button
                          key={dim}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            onSelectEmbeddingModel(model, effectiveRegion);
                            onSelectDimensions(dim);
                          }}
                          className={`kt-btn kt-btn-sm tabular-nums ${
                            active && currentDimensions === dim ? 'kt-btn-primary' : 'kt-btn-outline'
                          }`}
                        >
                          {dim}d
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Auth Mode Guidance */}
      {mode === 'extraction' && catalog.authModes?.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-border/70">
          {catalog.authModes.map((am) => (
            <div
              key={am.id}
              className="rounded-lg border border-dashed border-input bg-background/80 p-2.5 grid gap-1"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-mono">
                <IconKeyRound size={12} aria-hidden className="text-primary shrink-0" />
                <span>{am.label}</span>
              </div>
              <p className="text-[11px] text-secondary-foreground leading-relaxed">{am.secretFormat}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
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
