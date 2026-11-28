import React, { useState } from 'react';
import {
  CircleCheck as IconCircleCheck,
  Database as IconDatabase,
  ExternalLink as IconExternalLink,
  Lock as IconLock,
  RefreshCw as IconRefresh,
  Settings as IconSettings,
  Shield as IconShield,
} from 'lucide-react';

export interface CrawlApiProviderSpecDto {
  id: string;
  name: string;
  tierLabel: string;
  freeQuotaSummary: string;
  docsUrl: string;
  requiresKey: boolean;
  defaultDailyLimit: number;
  defaultMonthlyLimit: number;
  publicDiscovery: boolean;
  searchSources: string[];
  fetchSources: string[];
  secretFields: string[];
}

export interface CrawlApiProviderStatusDto {
  spec: CrawlApiProviderSpecDto;
  enabled: boolean;
  configured: boolean;
  keyHint?: string | null;
  dailyLimit: number;
  dailyUsed: number;
  monthlyLimit: number;
  monthlyUsed: number;
  totalBlocked: number;
  warningPercent: number;
  cutoffPercent: number;
  quotaState: 'Ok' | 'Warning' | 'Exhausted' | string;
  lastProbeUtc?: string | null;
  lastProbeState?: string | null;
  lastProbeMessage?: string | null;
  revision: number;
}

export interface CrawlSessionStatusDto {
  source: string;
  enabled: boolean;
  status: 'Missing' | 'Active' | 'Frozen' | 'Expired' | 'Disabled' | string;
  accountHint?: string | null;
  cookieCount: number;
  hasProxy: boolean;
  hasMsToken: boolean;
  userAgent?: string | null;
  earliestExpiryUtc?: string | null;
  freezeReason?: string | null;
  frozenUtc?: string | null;
  revision: number;
  updatedUtc?: string | null;
}

export interface BillingGatewayStatusDto {
  checkoutEnabled: boolean;
  sepayReady: boolean;
  bankName: string;
  bankAccount: string;
  bankAccountName: string;
  hasSePayWebhookKey: boolean;
  sePayKeyHint?: string | null;
  vnPayEnabled: boolean;
  vnPayReady: boolean;
  vnPayTmnCode: string;
  hasVnPayHashSecret: boolean;
  vnPaySecretHint?: string | null;
  vnPayPaymentUrl: string;
  vnPayReturnUrl: string;
  publishedPlansCount: number;
  revision: number;
}

export interface CrawlVaultCenterProps {
  providers: CrawlApiProviderStatusDto[];
  sessions: CrawlSessionStatusDto[];
  billing?: BillingGatewayStatusDto | null;
  theme: 'light' | 'dark';
  busy: boolean;
  message: string;
  error: string;
  onRefresh: () => void;
  onSaveApi: (
    providerId: string,
    payload: {
      enabled: boolean;
      secrets?: Record<string, string | null>;
      dailyQuotaLimit: number;
      monthlyQuotaLimit: number;
      warningPercent: number;
      cutoffPercent: number;
    },
  ) => Promise<void>;
  onClearApiSecrets: (providerId: string) => Promise<void>;
  onProbeApi: (providerId: string) => Promise<void>;
  onSaveSession: (
    source: string,
    payload: {
      enabled: boolean;
      rawCookies?: string | null;
      msToken?: string | null;
      proxyUrl?: string | null;
      userAgent?: string | null;
      accountHint?: string | null;
    },
  ) => Promise<void>;
  onDeleteSession: (source: string) => Promise<void>;
  onSaveBilling?: (payload: {
    checkoutEnabled: boolean;
    bankName: string;
    bankAccount: string;
    bankAccountName: string;
    sePayWebhookKey?: string | null;
    clearSePayWebhookKey: boolean;
    vnPayEnabled: boolean;
    vnPayTmnCode: string;
    vnPayHashSecret?: string | null;
    clearVnPayHashSecret: boolean;
    vnPayPaymentUrl: string;
    vnPayReturnUrl: string;
  }) => Promise<void>;
  onPublishTemplatePlans?: () => Promise<void>;
}

const SECRET_FIELD_LABELS: Record<string, string> = {
  apiKey: 'API Key / Access Token',
  clientId: 'OAuth Client ID',
  clientSecret: 'OAuth Client Secret',
  userAgent: 'User-Agent định danh ứng dụng',
  refreshToken: 'Refresh Token (Tùy chọn)',
  facebookActor: 'Apify Facebook Actor ID (Tùy chọn)',
  tiktokActor: 'Apify TikTok Actor ID (Tùy chọn)',
  threadsActor: 'Apify Threads Actor ID (Tùy chọn)',
};

const SOURCE_NAMES: Record<string, string> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  threads: 'Threads',
  reddit: 'Reddit',
  youtube: 'YouTube',
  hackernews: 'Hacker News',
};

function HexagonIcon({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="relative size-[46px] shrink-0" aria-hidden="true">
      <svg
        className="w-full h-full stroke-border fill-muted/70"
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
        {children}
      </div>
    </div>
  );
}

/* Metronic v9.5.0 Demo 10 API Keys & Cookie Vault (account/api-keys.html & integrations.html) */
export function CrawlVaultCenter(props: CrawlVaultCenterProps): React.ReactElement | null {
  const {
    providers,
    sessions,
    billing,
    theme,
    busy,
    message,
    error,
    onRefresh,
    onSaveApi,
    onClearApiSecrets,
    onProbeApi,
    onSaveSession,
    onDeleteSession,
    onSaveBilling,
    onPublishTemplatePlans,
  } = props;

  const [activeTab, setActiveTab] = useState<'apis' | 'cookies' | 'billing'>('apis');
  const [editingApiId, setEditingApiId] = useState<string | null>(null);
  const [apiEnabled, setApiEnabled] = useState<boolean>(true);
  const [apiDaily, setApiDaily] = useState<number>(1000);
  const [apiMonthly, setApiMonthly] = useState<number>(10000);
  const [apiWarn, setApiWarn] = useState<number>(80);
  const [apiCutoff, setApiCutoff] = useState<number>(95);
  const [apiSecrets, setApiSecrets] = useState<Record<string, string>>({});

  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [sessionEnabled, setSessionEnabled] = useState<boolean>(true);
  const [rawCookies, setRawCookies] = useState<string>('');
  const [msToken, setMsToken] = useState<string>('');
  const [proxyUrl, setProxyUrl] = useState<string>('');
  const [userAgent, setUserAgent] = useState<string>('');
  const [accountHint, setAccountHint] = useState<string>('');

  const [checkoutEnabled, setCheckoutEnabled] = useState<boolean>(false);
  const [bankName, setBankName] = useState<string>('');
  const [bankAccount, setBankAccount] = useState<string>('');
  const [bankAccountName, setBankAccountName] = useState<string>('');
  const [sePayKey, setSePayKey] = useState<string>('');
  const [vnPayEnabled, setVnPayEnabled] = useState<boolean>(false);
  const [vnPayTmnCode, setVnPayTmnCode] = useState<string>('');
  const [vnPaySecret, setVnPaySecret] = useState<string>('');
  const [vnPayPaymentUrl, setVnPayPaymentUrl] = useState<string>(
    'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
  );
  const [vnPayReturnUrl, setVnPayReturnUrl] = useState<string>('');
  const [syncedBillingRev, setSyncedBillingRev] = useState<number>(-1);

  if (billing && billing.revision !== syncedBillingRev) {
    setSyncedBillingRev(billing.revision);
    setCheckoutEnabled(billing.checkoutEnabled);
    setBankName(billing.bankName ?? '');
    setBankAccount(billing.bankAccount ?? '');
    setBankAccountName(billing.bankAccountName ?? '');
    setVnPayEnabled(billing.vnPayEnabled);
    setVnPayTmnCode(billing.vnPayTmnCode ?? '');
    setVnPayPaymentUrl(
      billing.vnPayPaymentUrl || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    );
    setVnPayReturnUrl(billing.vnPayReturnUrl ?? '');
  }

  if (providers.length === 0 && sessions.length === 0 && !billing) {
    return null;
  }

  const openApiEditor = (p: CrawlApiProviderStatusDto) => {
    setEditingApiId(p.spec.id);
    setApiEnabled(p.enabled || !p.configured);
    setApiDaily(p.dailyLimit);
    setApiMonthly(p.monthlyLimit);
    setApiWarn(p.warningPercent);
    setApiCutoff(p.cutoffPercent);
    setApiSecrets({});
  };

  const openSessionEditor = (s: CrawlSessionStatusDto) => {
    setEditingSource(s.source);
    setSessionEnabled(true);
    setRawCookies('');
    setMsToken('');
    setProxyUrl('');
    setUserAgent(s.userAgent ?? '');
    setAccountHint(s.accountHint ?? '');
  };

  const editingProvider = providers.find((x) => x.spec.id === editingApiId) ?? null;
  const editingSession = sessions.find((x) => x.source === editingSource) ?? null;

  return (
    <section
      className={`bt-cv-root grid gap-5 ${theme === 'dark' ? 'dark' : ''}`}
      data-theme={theme}
      aria-label="Quản lý cổng API Free Trial và Kho phiên Cookie"
    >
      {/* Metronic v9.5 API Keys Banner (account/api-keys.html:3106) */}
      <div className="kt-card">
        <div className="flex items-center flex-wrap sm:flex-nowrap justify-between grow gap-4 p-5 [background-position:121%_41%] bg-no-repeat bg-[length:660px_310px] user-access-bg">
          <div className="flex items-center gap-4 min-w-0">
            <HexagonIcon>
              <IconShield size={20} />
            </HexagonIcon>
            <div className="min-w-0 grid gap-1">
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base font-bold text-mono">
                  Cổng API Free Trial &amp; Kho Phiên Playwright/Cookie
                </h2>
                <span
                  data-slot="badge"
                  className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary"
                >
                  DataProtection SQL
                </span>
              </div>
              <p className="text-xs text-secondary-foreground leading-relaxed">
                Ưu tiên thu thập qua Official Free Tier / Trial API có bộ ngắt bảo vệ hạn mức tự động, sau đó mở rộng sang Playwright &amp; Cookie được mã hóa bền vững.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="kt-btn kt-btn-outline bg-background shrink-0"
            disabled={busy}
            onClick={onRefresh}
          >
            <IconRefresh size={14} className={busy ? 'bt-admin-icon-spin' : undefined} />
            <span>Làm mới trạng thái</span>
          </button>
        </div>

        <div
          className="kt-tabs kt-tabs-line px-5 border-t border-border gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Phân hệ kết nối nguồn"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apis'}
            className={`kt-tab-toggle py-3.5 text-sm font-semibold cursor-pointer flex items-center gap-2 ${
              activeTab === 'apis' ? 'active text-primary' : 'text-secondary-foreground'
            }`}
            onClick={() => setActiveTab('apis')}
          >
            <IconDatabase size={15} />
            <span>
              1. Cổng API Free Trial &amp; Quota ({providers.filter((p) => p.enabled).length}/{providers.length} bật)
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cookies'}
            className={`kt-tab-toggle py-3.5 text-sm font-semibold cursor-pointer flex items-center gap-2 ${
              activeTab === 'cookies' ? 'active text-primary' : 'text-secondary-foreground'
            }`}
            onClick={() => setActiveTab('cookies')}
          >
            <IconShield size={15} />
            <span>
              2. Kho Cookie &amp; Playwright ({sessions.filter((s) => s.status === 'Active').length}/{sessions.length} hoạt động)
            </span>
          </button>
          {billing && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'billing'}
              className={`kt-tab-toggle py-3.5 text-sm font-semibold cursor-pointer flex items-center gap-2 ${
                activeTab === 'billing' ? 'active text-primary' : 'text-secondary-foreground'
              }`}
              onClick={() => setActiveTab('billing')}
            >
              <IconLock size={15} />
              <span>
                3. Thanh toán SePay &amp; VNPay ({[billing.sepayReady, billing.vnPayReady].filter(Boolean).length}/2 sẵn sàng)
              </span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          className="kt-card border-destructive/40 bg-red-50/70 dark:bg-red-950/30"
          role="alert"
        >
          <div className="kt-card-content py-3 px-4 text-sm font-medium text-red-800 dark:text-red-200">
            {error}
          </div>
        </div>
      )}
      {message && !error && (
        <div
          className="kt-card border-green-500/40 bg-green-50/70 dark:bg-green-950/30"
          role="status"
        >
          <div className="kt-card-content py-3 px-4 flex items-center gap-2 text-sm font-medium text-green-800 dark:text-green-200">
            <IconCircleCheck size={15} />
            <span>{message}</span>
          </div>
        </div>
      )}

      {activeTab === 'apis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {providers.map((item) => {
            const dailyPct = Math.min(
              100,
              Math.round((item.dailyUsed * 100) / Math.max(1, item.dailyLimit)),
            );
            const monthlyPct = Math.min(
              100,
              Math.round((item.monthlyUsed * 100) / Math.max(1, item.monthlyLimit)),
            );
            const badgeCls = !item.enabled
              ? 'kt-badge-secondary'
              : item.quotaState === 'Exhausted'
                ? 'kt-badge-destructive'
                : item.quotaState === 'Warning'
                  ? 'kt-badge-warning'
                  : 'kt-badge-success';
            const barCls =
              item.quotaState === 'Exhausted'
                ? 'bg-destructive'
                : item.quotaState === 'Warning'
                  ? 'bg-yellow-500'
                  : 'bg-primary';

            return (
              <div key={item.spec.id} className="kt-card">
                <div className="kt-card-header py-3.5 flex-wrap gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <HexagonIcon>
                      <i className="ki-filled ki-technology-4 text-lg" />
                    </HexagonIcon>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-mono">{item.spec.name}</h3>
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        <span
                          data-slot="badge"
                          className={`kt-badge kt-badge-xs kt-badge-outline ${badgeCls}`}
                        >
                          {!item.enabled
                            ? 'Đang tắt'
                            : item.quotaState === 'Exhausted'
                              ? 'Đã chạm trần bảo vệ'
                              : item.quotaState === 'Warning'
                                ? 'Sắp hết quota'
                                : 'Đang kích hoạt'}
                        </span>
                        <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary">
                          {item.spec.tierLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <a
                    href={item.spec.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kt-btn kt-btn-sm kt-btn-outline"
                    title="Mở trang đăng ký API Free Trial"
                  >
                    <span>Lấy key</span>
                    <IconExternalLink size={13} />
                  </a>
                </div>

                <div className="kt-card-content grid gap-3.5">
                  <p className="text-xs text-secondary-foreground">{item.spec.freeQuotaSummary}</p>

                  <div className="flex flex-wrap gap-2 text-xs text-secondary-foreground">
                    {item.spec.searchSources.length > 0 && (
                      <span className="border border-dashed border-input rounded-md px-2.5 py-1">
                        <strong className="text-mono">Discovery:</strong>{' '}
                        {item.spec.searchSources.map((s) => SOURCE_NAMES[s] ?? s).join(', ')}
                      </span>
                    )}
                    {item.spec.fetchSources.length > 0 && (
                      <span className="border border-dashed border-input rounded-md px-2.5 py-1">
                        <strong className="text-mono">Đọc bài:</strong>{' '}
                        {item.spec.fetchSources.map((s) => SOURCE_NAMES[s] ?? s).join(', ')}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-2.5">
                    <div className="grid gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-secondary-foreground">Hôm nay (UTC)</span>
                        <strong className="text-mono tabular-nums">
                          {item.dailyUsed.toLocaleString('vi-VN')} / {item.dailyLimit.toLocaleString('vi-VN')} ({dailyPct}%)
                        </strong>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Mức sử dụng hạn ngạch hằng ngày"
                        aria-valuenow={dailyPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="kt-progress h-1.5"
                      >
                        <div className={`kt-progress-indicator ${barCls}`} style={{ width: `${dailyPct}%` }} />
                      </div>
                    </div>

                    <div className="grid gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-secondary-foreground">
                          Tháng này · Ngắt tự động ở {item.cutoffPercent}%
                        </span>
                        <strong className="text-mono tabular-nums">
                          {item.monthlyUsed.toLocaleString('vi-VN')} / {item.monthlyLimit.toLocaleString('vi-VN')} ({monthlyPct}%)
                        </strong>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Mức sử dụng hạn ngạch hằng tháng"
                        aria-valuenow={monthlyPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="kt-progress h-1.5"
                      >
                        <div className={`kt-progress-indicator ${barCls}`} style={{ width: `${monthlyPct}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted-foreground pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <IconLock size={12} />
                      {item.keyHint
                        ? `Khóa: ${item.keyHint}`
                        : item.spec.requiresKey
                          ? 'Chưa nhập API key'
                          : 'Không cần API key'}
                    </span>
                    {item.lastProbeState && (
                      <span
                        className="kt-badge kt-badge-xs kt-badge-outline kt-badge-secondary"
                        title={item.lastProbeMessage ?? ''}
                      >
                        Probe: {item.lastProbeState}
                      </span>
                    )}
                  </div>
                </div>

                <div className="kt-card-footer flex-wrap justify-between gap-2 py-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="kt-btn kt-btn-sm kt-btn-outline"
                      disabled={busy}
                      onClick={() => openApiEditor(item)}
                    >
                      <IconSettings size={13} />
                      <span>{item.configured ? 'Cấu hình & Hạn mức' : 'Nhập API Key'}</span>
                    </button>
                    {(item.configured || !item.spec.requiresKey) && (
                      <button
                        type="button"
                        className="kt-btn kt-btn-sm kt-btn-ghost"
                        disabled={busy || !item.enabled}
                        onClick={() => {
                          void onProbeApi(item.spec.id);
                        }}
                      >
                        Kiểm tra kết nối
                      </button>
                    )}
                  </div>
                  {item.configured && item.spec.requiresKey && (
                    <button
                      type="button"
                      className="kt-btn kt-btn-sm kt-btn-ghost kt-btn-destructive"
                      disabled={busy}
                      onClick={() => {
                        void onClearApiSecrets(item.spec.id);
                      }}
                    >
                      Xóa khóa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'cookies' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {sessions.map((s) => {
            const badgeCls =
              s.status === 'Active'
                ? 'kt-badge-success'
                : s.status === 'Frozen' || s.status === 'Expired'
                  ? 'kt-badge-destructive'
                  : 'kt-badge-secondary';
            return (
              <div key={s.source} className="kt-card">
                <div className="kt-card-header py-3.5 flex-wrap gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <HexagonIcon>
                      <span className="text-xs font-bold text-primary uppercase">
                        {s.source.slice(0, 2)}
                      </span>
                    </HexagonIcon>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-mono">
                        {SOURCE_NAMES[s.source] ?? s.source.toUpperCase()}
                      </h3>
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        <span
                          data-slot="badge"
                          className={`kt-badge kt-badge-xs kt-badge-outline ${badgeCls}`}
                        >
                          {s.status === 'Active'
                            ? 'Phiên đang hoạt động'
                            : s.status === 'Frozen'
                              ? 'Đã đóng băng an toàn'
                              : s.status === 'Expired'
                                ? 'Cookie đã hết hạn'
                                : 'Chưa gắn phiên'}
                        </span>
                        {s.hasProxy && (
                          <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary">
                            Sticky Proxy
                          </span>
                        )}
                        {s.hasMsToken && (
                          <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-info">
                            msToken
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">Rev #{s.revision}</span>
                </div>

                <div className="kt-card-content grid gap-3">
                  <p className="text-xs text-secondary-foreground">
                    {s.accountHint
                      ? `${s.accountHint} · ${s.cookieCount} cookies hợp lệ`
                      : 'Dùng cho Playwright Native Search và SDK đọc bình luận chuyên sâu khi hết gói API Free Trial.'}
                  </p>

                  {s.freezeReason && (
                    <div className="rounded-lg border border-yellow-400/50 bg-yellow-50/70 dark:bg-yellow-950/30 p-3 text-xs text-yellow-900 dark:text-yellow-200">
                      Hệ thống đã tự ngắt phiên khi gặp <code className="font-mono font-semibold">{s.freezeReason}</code>{' '}
                      (không tự vượt CAPTCHA để bảo vệ tài khoản). Hãy đăng nhập lại và cập nhật cookie mới.
                    </div>
                  )}

                  <div className="text-xs text-muted-foreground">
                    Hạn sớm nhất:{' '}
                    <strong className="text-mono">
                      {s.earliestExpiryUtc
                        ? new Date(s.earliestExpiryUtc).toLocaleDateString('vi-VN')
                        : 'Theo phiên'}
                    </strong>
                  </div>
                </div>

                <div className="kt-card-footer justify-between gap-2 py-3">
                  <button
                    type="button"
                    className="kt-btn kt-btn-sm kt-btn-outline"
                    disabled={busy}
                    onClick={() => openSessionEditor(s)}
                  >
                    <IconSettings size={13} />
                    <span>
                      {s.cookieCount > 0 ? 'Cập nhật Cookie / Proxy' : 'Nhập Cookie & Proxy'}
                    </span>
                  </button>
                  {s.cookieCount > 0 && (
                    <button
                      type="button"
                      className="kt-btn kt-btn-sm kt-btn-ghost kt-btn-destructive"
                      disabled={busy}
                      onClick={() => {
                        void onDeleteSession(s.source);
                      }}
                    >
                      Xóa phiên
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'billing' && billing && onSaveBilling && (
        <form
          className="grid grid-cols-1 lg:grid-cols-2 gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveBilling({
              checkoutEnabled,
              bankName,
              bankAccount,
              bankAccountName,
              sePayWebhookKey: sePayKey.trim() ? sePayKey.trim() : null,
              clearSePayWebhookKey: false,
              vnPayEnabled,
              vnPayTmnCode,
              vnPayHashSecret: vnPaySecret.trim() ? vnPaySecret.trim() : null,
              clearVnPayHashSecret: false,
              vnPayPaymentUrl,
              vnPayReturnUrl,
            });
            setSePayKey('');
            setVnPaySecret('');
          }}
        >
          <div className="kt-card">
            <div className="kt-card-header py-3.5 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <HexagonIcon>
                  <i className="ki-filled ki-wallet text-lg" />
                </HexagonIcon>
                <div>
                  <h3 className="text-sm font-bold text-mono">
                    Chuyển khoản tự động SePay + VietQR
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      data-slot="badge"
                      className={`kt-badge kt-badge-xs kt-badge-outline ${
                        billing.sepayReady ? 'kt-badge-success' : 'kt-badge-secondary'
                      }`}
                    >
                      {billing.sepayReady ? 'SePay & VietQR sẵn sàng' : 'Chưa đủ thông tin SePay'}
                    </span>
                    <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary">
                      VietQR Napas 24/7
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="kt-card-content grid gap-3.5">
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/30 cursor-pointer">
                <input
                  type="checkbox"
                  className="kt-switch"
                  checked={checkoutEnabled}
                  onChange={(e) => setCheckoutEnabled(e.target.checked)}
                />
                <span className="text-sm font-medium text-foreground">
                  Mở cổng thanh toán Gói dịch vụ cho khách hàng (Checkout Enabled)
                </span>
              </label>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">
                  Ngân hàng nhận (VD: Vietcombank, MBBank, ACB)
                </span>
                <input
                  type="text"
                  className="kt-input"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Vietcombank"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">Số tài khoản</span>
                  <input
                    type="text"
                    className="kt-input"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="0123456789"
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">Chủ tài khoản</span>
                  <input
                    type="text"
                    className="kt-input"
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    placeholder="CONG TY BRANDTRACKER"
                  />
                </label>
              </div>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">
                  SePay Webhook API Key (≥ 32 ký tự)
                </span>
                <input
                  type="password"
                  className="kt-input"
                  autoComplete="off"
                  value={sePayKey}
                  onChange={(e) => setSePayKey(e.target.value)}
                  placeholder={
                    billing.sePayKeyHint
                      ? `Đã lưu (${billing.sePayKeyHint}) — nhập để thay thế`
                      : 'Nhập khóa xác thực SePay Webhook…'
                  }
                />
              </label>
            </div>

            {billing.publishedPlansCount === 0 && onPublishTemplatePlans && (
              <div className="kt-card-footer py-3">
                <button
                  type="button"
                  className="kt-btn kt-btn-sm kt-btn-outline"
                  disabled={busy}
                  onClick={() => {
                    void onPublishTemplatePlans();
                  }}
                >
                  Khởi tạo &amp; Mở bán ngay bộ Gói dịch vụ mẫu
                </button>
              </div>
            )}
          </div>

          <div className="kt-card">
            <div className="kt-card-header py-3.5 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <HexagonIcon>
                  <i className="ki-filled ki-shield-tick text-lg" />
                </HexagonIcon>
                <div>
                  <h3 className="text-sm font-bold text-mono">
                    Cổng Thanh toán VNPay (Sandbox / Production)
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      data-slot="badge"
                      className={`kt-badge kt-badge-xs kt-badge-outline ${
                        billing.vnPayReady ? 'kt-badge-success' : 'kt-badge-secondary'
                      }`}
                    >
                      {billing.vnPayReady ? 'VNPay sẵn sàng' : 'Chưa kích hoạt VNPay'}
                    </span>
                    <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary">
                      v2.1.0 HMAC-SHA512
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="kt-card-content grid gap-3.5">
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/30 cursor-pointer">
                <input
                  type="checkbox"
                  className="kt-switch"
                  checked={vnPayEnabled}
                  onChange={(e) => setVnPayEnabled(e.target.checked)}
                />
                <span className="text-sm font-medium text-foreground">
                  Bật thanh toán qua cổng VNPay (ATM / Visa / MasterCard / VNPay-QR)
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    Mã Website (vnp_TmnCode)
                  </span>
                  <input
                    type="text"
                    className="kt-input"
                    value={vnPayTmnCode}
                    onChange={(e) => setVnPayTmnCode(e.target.value)}
                    placeholder="VD: DEMO2026"
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    HashSecret (≥ 16 ký tự)
                  </span>
                  <input
                    type="password"
                    className="kt-input"
                    autoComplete="off"
                    value={vnPaySecret}
                    onChange={(e) => setVnPaySecret(e.target.value)}
                    placeholder={
                      billing.vnPaySecretHint
                        ? `Đã lưu (${billing.vnPaySecretHint}) — nhập để thay thế`
                        : 'Nhập HashSecret…'
                    }
                  />
                </label>
              </div>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">VNPay Payment URL</span>
                <input
                  type="url"
                  className="kt-input"
                  value={vnPayPaymentUrl}
                  onChange={(e) => setVnPayPaymentUrl(e.target.value)}
                  placeholder="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
                />
              </label>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">
                  Return URL tùy chỉnh (Tùy chọn)
                </span>
                <input
                  type="text"
                  className="kt-input"
                  value={vnPayReturnUrl}
                  onChange={(e) => setVnPayReturnUrl(e.target.value)}
                  placeholder="Tự động: https://<domain>/api/billing/vnpay/return"
                />
              </label>
            </div>

            <div className="kt-card-footer justify-end py-3">
              <button type="submit" className="kt-btn kt-btn-primary" disabled={busy}>
                Lưu &amp; Áp dụng cấu hình Thanh toán tức thì
              </button>
            </div>
          </div>
        </form>
      )}

      {editingProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Cấu hình ${editingProvider.spec.name}`}
        >
          <form
            className="kt-card max-w-xl w-full shadow-xl"
            onSubmit={async (e) => {
              e.preventDefault();
              const cleanedSecrets: Record<string, string | null> = {};
              for (const field of editingProvider.spec.secretFields) {
                cleanedSecrets[field] =
                  apiSecrets[field] !== undefined && apiSecrets[field] !== ''
                    ? apiSecrets[field]
                    : null;
              }
              await onSaveApi(editingProvider.spec.id, {
                enabled: apiEnabled,
                secrets: cleanedSecrets,
                dailyQuotaLimit: apiDaily,
                monthlyQuotaLimit: apiMonthly,
                warningPercent: apiWarn,
                cutoffPercent: apiCutoff,
              });
              setEditingApiId(null);
            }}
          >
            <div className="kt-card-header py-3.5">
              <h3 className="kt-card-title text-base font-bold text-mono">
                Cấu hình {editingProvider.spec.name}
              </h3>
            </div>
            <div className="kt-card-content grid gap-4 max-h-[70vh] overflow-y-auto">
              <p className="text-xs text-secondary-foreground">
                Khóa bí mật được mã hóa bằng DataProtection trước khi lưu SQL. Để trống ô khóa nếu muốn giữ nguyên khóa đã lưu.
              </p>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/30 cursor-pointer">
                <input
                  type="checkbox"
                  className="kt-switch"
                  checked={apiEnabled}
                  onChange={(e) => setApiEnabled(e.target.checked)}
                />
                <span className="text-sm font-medium text-foreground">
                  Kích hoạt provider này trong chuỗi thu thập tự động
                </span>
              </label>

              {editingProvider.spec.secretFields.map((field) => (
                <label key={field} className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    {SECRET_FIELD_LABELS[field] ?? field}
                  </span>
                  <input
                    type={
                      field.toLowerCase().includes('actor') || field === 'userAgent'
                        ? 'text'
                        : 'password'
                    }
                    className="kt-input"
                    autoComplete="off"
                    placeholder={
                      editingProvider.keyHint
                        ? `Đã lưu (${editingProvider.keyHint}) — nhập để thay thế`
                        : 'Nhập giá trị mới…'
                    }
                    value={apiSecrets[field] ?? ''}
                    onChange={(e) =>
                      setApiSecrets((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                  />
                </label>
              ))}

              <div className="grid grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    Hạn mức ngày (units)
                  </span>
                  <input
                    type="number"
                    className="kt-input tabular-nums"
                    min={1}
                    max={10000000}
                    value={apiDaily}
                    onChange={(e) => setApiDaily(Number(e.target.value))}
                    required
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    Hạn mức tháng (units)
                  </span>
                  <input
                    type="number"
                    className="kt-input tabular-nums"
                    min={1}
                    max={100000000}
                    value={apiMonthly}
                    onChange={(e) => setApiMonthly(Number(e.target.value))}
                    required
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">Cảnh báo ở (%)</span>
                  <input
                    type="number"
                    className="kt-input tabular-nums"
                    min={50}
                    max={98}
                    value={apiWarn}
                    onChange={(e) => setApiWarn(Number(e.target.value))}
                    required
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    Ngắt bảo vệ Free Trial (%)
                  </span>
                  <input
                    type="number"
                    className="kt-input tabular-nums"
                    min={55}
                    max={100}
                    value={apiCutoff}
                    onChange={(e) => setApiCutoff(Number(e.target.value))}
                    required
                  />
                </label>
              </div>
            </div>
            <div className="kt-card-footer justify-end gap-2.5 py-3">
              <button
                type="button"
                className="kt-btn kt-btn-outline"
                onClick={() => setEditingApiId(null)}
              >
                Hủy
              </button>
              <button type="submit" className="kt-btn kt-btn-primary" disabled={busy}>
                Lưu cấu hình mã hóa
              </button>
            </div>
          </form>
        </div>
      )}

      {editingSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Cấu hình phiên ${editingSession.source}`}
        >
          <form
            className="kt-card max-w-xl w-full shadow-xl"
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSession(editingSession.source, {
                enabled: sessionEnabled,
                rawCookies: rawCookies.trim() ? rawCookies : null,
                msToken: msToken.trim() ? msToken : null,
                proxyUrl: proxyUrl.trim() ? proxyUrl : null,
                userAgent: userAgent.trim() ? userAgent : null,
                accountHint: accountHint.trim() ? accountHint : null,
              });
              setEditingSource(null);
            }}
          >
            <div className="kt-card-header py-3.5">
              <h3 className="kt-card-title text-base font-bold text-mono">
                Kho Phiên Cookie &amp; Playwright ·{' '}
                {SOURCE_NAMES[editingSession.source] ?? editingSession.source}
              </h3>
            </div>
            <div className="kt-card-content grid gap-3.5 max-h-[70vh] overflow-y-auto">
              <p className="text-xs text-secondary-foreground">
                Hỗ trợ dán trực tiếp JSON Playwright <code>storageState</code>, mảng JSON Cookie-Editor hoặc định dạng Netscape <code>cookies.txt</code>.
              </p>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/30 cursor-pointer">
                <input
                  type="checkbox"
                  className="kt-switch"
                  checked={sessionEnabled}
                  onChange={(e) => setSessionEnabled(e.target.checked)}
                />
                <span className="text-sm font-medium text-foreground">
                  Cho phép worker sử dụng phiên này
                </span>
              </label>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">
                  Nhãn nhận diện tài khoản vận hành (Tùy chọn)
                </span>
                <input
                  type="text"
                  className="kt-input"
                  maxLength={120}
                  placeholder="Ví dụ: Tài khoản vận hành #1 (VN)"
                  value={accountHint}
                  onChange={(e) => setAccountHint(e.target.value)}
                />
              </label>

              <label className="grid gap-1.5">
                <span className="kt-form-label font-semibold text-mono">
                  Dữ liệu Cookie (JSON hoặc Netscape)
                </span>
                <textarea
                  rows={4}
                  className="kt-textarea p-2.5 font-mono text-xs"
                  placeholder='[{"name":"c_user","value":"...","domain":".facebook.com"}]'
                  value={rawCookies}
                  onChange={(e) => setRawCookies(e.target.value)}
                />
              </label>

              {editingSession.source === 'tiktok' && (
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    TikTok msToken (Tùy chọn)
                  </span>
                  <input
                    type="password"
                    className="kt-input"
                    autoComplete="off"
                    value={msToken}
                    onChange={(e) => setMsToken(e.target.value)}
                  />
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    Sticky Proxy URL (Tùy chọn)
                  </span>
                  <input
                    type="password"
                    className="kt-input"
                    autoComplete="off"
                    placeholder="http://user:pass@host:port"
                    value={proxyUrl}
                    onChange={(e) => setProxyUrl(e.target.value)}
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="kt-form-label font-semibold text-mono">
                    User-Agent cố định (Tùy chọn)
                  </span>
                  <input
                    type="text"
                    className="kt-input"
                    placeholder="Mozilla/5.0..."
                    value={userAgent}
                    onChange={(e) => setUserAgent(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="kt-card-footer justify-end gap-2.5 py-3">
              <button
                type="button"
                className="kt-btn kt-btn-outline"
                onClick={() => setEditingSource(null)}
              >
                Hủy
              </button>
              <button type="submit" className="kt-btn kt-btn-primary" disabled={busy}>
                Mã hóa &amp; Lưu phiên
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
