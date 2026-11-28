import React, { useState } from 'react';
import {Button} from './AdminModuleControls';
import {CircleCheck as IconCircleCheck, Database as IconDatabase, ExternalLink as IconExternalLink, Lock as IconLock, RefreshCw as IconRefresh, Settings as IconSettings, Shield as IconShield} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Card} from '@/components/ui/card';
import {Progress} from '@/components/ui/progress';
import {Checkbox} from '@/components/ui/checkbox';
import './crawl-vault.css';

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
  const [vnPayPaymentUrl, setVnPayPaymentUrl] = useState<string>('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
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
    setVnPayPaymentUrl(billing.vnPayPaymentUrl || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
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
      <section className="bt-cv-root" data-theme={theme} aria-label="Quản lý cổng API Free Trial và Kho phiên Cookie">
        <header className="bt-cv-header">
          <div className="bt-cv-heading-group">
            <span className="bt-cv-eyebrow">HẠ TẦNG THU THẬP ĐA TẦNG · MÃ HÓA DATAPROTECTION</span>
            <h2 className="bt-cv-title">Cổng API Free Trial &amp; Kho Phiên Playwright/Cookie</h2>
            <p className="bt-cv-subtitle">
              Ưu tiên thu thập qua hệ sinh thái Official Free Tier / Trial API có bộ ngắt bảo vệ hạn mức tự động, sau đó mở rộng sang Playwright &amp; Cookie được mã hóa bền vững trong SQL.
            </p>
          </div>
          <div className="bt-cv-header-actions">
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="sm"
              startIcon={<IconRefresh size={14} />}
              disabled={busy}
              onClick={onRefresh}
            >
              Làm mới trạng thái
            </Button>
          </div>
        </header>

        <div className="bt-cv-tabs" role="tablist" aria-label="Phân hệ kết nối nguồn">
          <Button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apis'}
            className={`bt-cv-tab ${activeTab === 'apis' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('apis')}
          >
            <IconDatabase size={15} />
            <span>1. Cổng API Free Trial &amp; Quota ({providers.filter((p) => p.enabled).length}/{providers.length} bật)</span>
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cookies'}
            className={`bt-cv-tab ${activeTab === 'cookies' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('cookies')}
          >
            <IconShield size={15} />
            <span>2. Kho Cookie &amp; Playwright ({sessions.filter((s) => s.status === 'Active').length}/{sessions.length} hoạt động)</span>
          </Button>
          {billing && (
            <Button
              type="button"
              role="tab"
              aria-selected={activeTab === 'billing'}
              className={`bt-cv-tab ${activeTab === 'billing' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('billing')}
            >
              <IconLock size={15} />
              <span>
                3. Thanh toán SePay &amp; VNPay ({[billing.sepayReady, billing.vnPayReady].filter(Boolean).length}/2 sẵn sàng)
              </span>
            </Button>
          )}
        </div>

        {error && (
          <div className="bt-cv-alert bt-cv-alert-danger" role="alert">
            {error}
          </div>
        )}
        {message && !error && (
          <div className="bt-cv-alert bt-cv-alert-success" role="status">
            <IconCircleCheck size={15} />
            <span>{message}</span>
          </div>
        )}

        {activeTab === 'apis' && (
          <div className="bt-cv-grid">
            {providers.map((item) => {
              const dailyPct = Math.min(100, Math.round((item.dailyUsed * 100) / Math.max(1, item.dailyLimit)));
              const monthlyPct = Math.min(100, Math.round((item.monthlyUsed * 100) / Math.max(1, item.monthlyLimit)));
              const tone = !item.enabled
                ? 'neutral'
                : item.quotaState === 'Exhausted'
                  ? 'danger'
                  : item.quotaState === 'Warning'
                    ? 'warning'
                    : 'success';

              return (
                <Card key={item.spec.id} className={`bt-cv-card ${item.enabled ? 'is-enabled' : ''}`}>
                  <div className="bt-cv-card-top">
                    <div>
                      <div className="bt-cv-badges">
                        <span className={`bt-cv-pill bt-cv-pill-${tone}`}>
                          {!item.enabled
                            ? 'Đang tắt'
                            : item.quotaState === 'Exhausted'
                              ? 'Đã chạm trần bảo vệ'
                              : item.quotaState === 'Warning'
                                ? 'Sắp hết quota'
                                : 'Đang kích hoạt'}
                        </span>
                        <span className="bt-cv-tier-tag">{item.spec.tierLabel}</span>
                      </div>
                      <h3 className="bt-cv-card-title">{item.spec.name}</h3>
                    </div>
                    <a
                      href={item.spec.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bt-cv-doc-link"
                      title="Mở trang đăng ký API Free Trial"
                    >
                      <span>Lấy key</span>
                      <IconExternalLink size={13} />
                    </a>
                  </div>

                  <p className="bt-cv-quota-desc">{item.spec.freeQuotaSummary}</p>

                  <div className="bt-cv-capabilities">
                    {item.spec.searchSources.length > 0 && (
                      <span>
                        <strong>Discovery:</strong> {item.spec.searchSources.map((s) => SOURCE_NAMES[s] ?? s).join(', ')}
                      </span>
                    )}
                    {item.spec.fetchSources.length > 0 && (
                      <span>
                        <strong>Đọc bài &amp; bình luận:</strong> {item.spec.fetchSources.map((s) => SOURCE_NAMES[s] ?? s).join(', ')}
                      </span>
                    )}
                  </div>

                  <div className="bt-cv-meters">
                    <div className="bt-cv-meter-row">
                      <div className="bt-cv-meter-label">
                        <span>Hôm nay (UTC)</span>
                        <strong>
                          {item.dailyUsed.toLocaleString('vi-VN')} / {item.dailyLimit.toLocaleString('vi-VN')} ({dailyPct}%)
                        </strong>
                      </div>
                      <Progress value={dailyPct} aria-label="Mức sử dụng hạn ngạch hằng ngày" className="bt-cv-progress-track" indicatorClassName={`bt-cv-progress-fill is-${tone}`} />
                    </div>
                    <div className="bt-cv-meter-row">
                      <div className="bt-cv-meter-label">
                        <span>Tháng này · Ngắt tự động ở {item.cutoffPercent}%</span>
                        <strong>
                          {item.monthlyUsed.toLocaleString('vi-VN')} / {item.monthlyLimit.toLocaleString('vi-VN')} ({monthlyPct}%)
                        </strong>
                      </div>
                      <Progress value={monthlyPct} aria-label="Mức sử dụng hạn ngạch hằng tháng" className="bt-cv-progress-track" indicatorClassName={`bt-cv-progress-fill is-${tone}`} />
                    </div>
                  </div>

                  <div className="bt-cv-meta-row">
                    <span className="bt-cv-key-hint">
                      <IconLock size={12} />
                      {item.keyHint ? `Khóa: ${item.keyHint}` : item.spec.requiresKey ? 'Chưa nhập API key' : 'Không cần API key'}
                    </span>
                    {item.lastProbeState && (
                      <span className={`bt-cv-probe-tag state-${item.lastProbeState.toLowerCase()}`} title={item.lastProbeMessage ?? ''}>
                        Probe: {item.lastProbeState}
                      </span>
                    )}
                  </div>

                  <div className="bt-cv-actions">
                    <Button
                      type="button"
                      variant="outline"
                      color="neutral"
                      size="sm"
                      startIcon={<IconSettings size={14} />}
                      disabled={busy}
                      onClick={() => openApiEditor(item)}
                    >
                      {item.configured ? 'Cấu hình & Hạn mức' : 'Nhập API Key'}
                    </Button>
                    {(item.configured || !item.spec.requiresKey) && (
                      <Button
                        type="button"
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        disabled={busy || !item.enabled}
                        onClick={() => {
                          void onProbeApi(item.spec.id);
                        }}
                      >
                        Kiểm tra kết nối
                      </Button>
                    )}
                    {item.configured && item.spec.requiresKey && (
                      <Button
                        type="button"
                        className="bt-cv-danger-link"
                        disabled={busy}
                        onClick={() => {
                          void onClearApiSecrets(item.spec.id);
                        }}
                      >
                        Xóa khóa
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {activeTab === 'cookies' && (
          <div className="bt-cv-grid">
            {sessions.map((s) => {
              const tone =
                s.status === 'Active'
                  ? 'success'
                  : s.status === 'Frozen' || s.status === 'Expired'
                    ? 'danger'
                    : 'neutral';
              return (
                <Card key={s.source} className={`bt-cv-card ${s.status === 'Active' ? 'is-enabled' : ''}`}>
                  <div className="bt-cv-card-top">
                    <div>
                      <div className="bt-cv-badges">
                        <span className={`bt-cv-pill bt-cv-pill-${tone}`}>
                          {s.status === 'Active'
                            ? 'Phiên đang hoạt động'
                            : s.status === 'Frozen'
                              ? 'Đã đóng băng an toàn'
                              : s.status === 'Expired'
                                ? 'Cookie đã hết hạn'
                                : 'Chưa gắn phiên'}
                        </span>
                        {s.hasProxy && <span className="bt-cv-tier-tag">Sticky Proxy</span>}
                        {s.hasMsToken && <span className="bt-cv-tier-tag">msToken</span>}
                      </div>
                      <h3 className="bt-cv-card-title">{SOURCE_NAMES[s.source] ?? s.source.toUpperCase()}</h3>
                    </div>
                  </div>

                  <p className="bt-cv-quota-desc">
                    {s.accountHint
                      ? `${s.accountHint} · ${s.cookieCount} cookies hợp lệ`
                      : 'Dùng cho Playwright Native Search và SDK đọc bình luận chuyên sâu khi hết gói API Free Trial.'}
                  </p>

                  {s.freezeReason && (
                    <div className="bt-cv-freeze-notice">
                      Hệ thống đã tự ngắt phiên khi gặp <code>{s.freezeReason}</code> (không tự vượt CAPTCHA để bảo vệ tài khoản). Hãy đăng nhập lại và cập nhật cookie mới.
                    </div>
                  )}

                  <div className="bt-cv-meta-row">
                    <span>
                      Hạn sớm nhất:{' '}
                      <strong>
                        {s.earliestExpiryUtc ? new Date(s.earliestExpiryUtc).toLocaleDateString('vi-VN') : 'Theo phiên'}
                      </strong>
                    </span>
                    <span>Rev #{s.revision}</span>
                  </div>

                  <div className="bt-cv-actions">
                    <Button
                      type="button"
                      variant="outline"
                      color="neutral"
                      size="sm"
                      startIcon={<IconSettings size={14} />}
                      disabled={busy}
                      onClick={() => openSessionEditor(s)}
                    >
                      {s.cookieCount > 0 ? 'Cập nhật Cookie / Proxy' : 'Nhập Cookie & Proxy'}
                    </Button>
                    {s.cookieCount > 0 && (
                      <Button
                        type="button"
                        className="bt-cv-danger-link"
                        disabled={busy}
                        onClick={() => {
                          void onDeleteSession(s.source);
                        }}
                      >
                        Xóa phiên
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {activeTab === 'billing' && billing && onSaveBilling && (
          <form
            className="bt-cv-grid"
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
            <Card className={`bt-cv-card ${billing.sepayReady ? 'is-enabled' : ''}`}>
              <div className="bt-cv-card-top">
                <div>
                  <div className="bt-cv-badges">
                    <span className={`bt-cv-pill bt-cv-pill-${billing.sepayReady ? 'success' : 'neutral'}`}>
                      {billing.sepayReady ? 'SePay & VietQR sẵn sàng' : 'Chưa đủ thông tin SePay'}
                    </span>
                    <span className="bt-cv-tier-tag">VietQR Napas 24/7</span>
                  </div>
                  <h3 className="bt-cv-card-title">Chuyển khoản tự động SePay + VietQR</h3>
                </div>
              </div>
              <label className="bt-cv-check">
                <Checkbox checked={checkoutEnabled} onCheckedChange={checked => setCheckoutEnabled(checked === true)} />
                <span>Mở cổng thanh toán Gói dịch vụ cho khách hàng (Checkout Enabled)</span>
              </label>
              <label className="bt-cv-field">
                <span>Ngân hàng nhận (VD: Vietcombank, MBBank, ACB, Techcombank)</span>
                <Input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Vietcombank" />
              </label>
              <div className="bt-cv-split">
                <label className="bt-cv-field">
                  <span>Số tài khoản ngân hàng</span>
                  <Input type="text" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} placeholder="0123456789" />
                </label>
                <label className="bt-cv-field">
                  <span>Tên chủ tài khoản (Không dấu)</span>
                  <Input type="text" value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} placeholder="CONG TY BRANDTRACKER" />
                </label>
              </div>
              <label className="bt-cv-field">
                <span>SePay Webhook API Key (Tối thiểu 32 ký tự · để trống nếu giữ nguyên)</span>
                <Input
                  type="password"
                  autoComplete="off"
                  value={sePayKey}
                  onChange={(e) => setSePayKey(e.target.value)}
                  placeholder={billing.sePayKeyHint ? `Đã lưu (${billing.sePayKeyHint}) — nhập để thay thế` : 'Nhập khóa xác thực SePay Webhook…'}
                />
              </label>
              {billing.publishedPlansCount === 0 && onPublishTemplatePlans && (
                <div className="bt-cv-actions">
                  <Button
                    type="button"
                    variant="outline"
                    color="neutral"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      void onPublishTemplatePlans();
                    }}
                  >
                    Khởi tạo &amp; Mở bán ngay bộ Gói dịch vụ mẫu
                  </Button>
                </div>
              )}
            </Card>

            <Card className={`bt-cv-card ${billing.vnPayReady ? 'is-enabled' : ''}`}>
              <div className="bt-cv-card-top">
                <div>
                  <div className="bt-cv-badges">
                    <span className={`bt-cv-pill bt-cv-pill-${billing.vnPayReady ? 'success' : 'neutral'}`}>
                      {billing.vnPayReady ? 'VNPay sẵn sàng' : 'Chưa kích hoạt VNPay'}
                    </span>
                    <span className="bt-cv-tier-tag">v2.1.0 HMAC-SHA512</span>
                  </div>
                  <h3 className="bt-cv-card-title">Cổng Thanh toán VNPay (Sandbox / Production)</h3>
                </div>
              </div>
              <label className="bt-cv-check">
                <Checkbox checked={vnPayEnabled} onCheckedChange={checked => setVnPayEnabled(checked === true)} />
                <span>Bật thanh toán qua cổng VNPay (ATM / Visa / MasterCard / VNPay-QR)</span>
              </label>
              <div className="bt-cv-split">
                <label className="bt-cv-field">
                  <span>Mã Website Terminal (vnp_TmnCode)</span>
                  <Input type="text" value={vnPayTmnCode} onChange={(e) => setVnPayTmnCode(e.target.value)} placeholder="VD: DEMO2026" />
                </label>
                <label className="bt-cv-field">
                  <span>Chuỗi bí mật ký số (vnp_HashSecret · ≥ 16 ký tự)</span>
                  <Input
                    type="password"
                    autoComplete="off"
                    value={vnPaySecret}
                    onChange={(e) => setVnPaySecret(e.target.value)}
                    placeholder={billing.vnPaySecretHint ? `Đã lưu (${billing.vnPaySecretHint}) — nhập để thay thế` : 'Nhập HashSecret từ VNPay Sandbox…'}
                  />
                </label>
              </div>
              <label className="bt-cv-field">
                <span>VNPay Payment URL</span>
                <Input
                  type="url"
                  value={vnPayPaymentUrl}
                  onChange={(e) => setVnPayPaymentUrl(e.target.value)}
                  placeholder="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
                />
              </label>
              <label className="bt-cv-field">
                <span>Return URL tùy chỉnh (Để trống để tự động nhận theo domain hiện tại)</span>
                <Input
                  type="text"
                  value={vnPayReturnUrl}
                  onChange={(e) => setVnPayReturnUrl(e.target.value)}
                  placeholder="Tự động: https://<domain>/api/billing/vnpay/return"
                />
              </label>
              <div className="bt-cv-actions">
                <Button type="submit" className="bt-cv-submit-btn" disabled={busy}>
                  Lưu &amp; Áp dụng cấu hình Thanh toán tức thì
                </Button>
              </div>
            </Card>
          </form>
        )}

        {editingProvider && (
          <div className="bt-cv-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Cấu hình ${editingProvider.spec.name}`}>
            <form
              className="bt-cv-modal"
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanedSecrets: Record<string, string | null> = {};
                for (const field of editingProvider.spec.secretFields) {
                  cleanedSecrets[field] = apiSecrets[field] !== undefined && apiSecrets[field] !== '' ? apiSecrets[field] : null;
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
              <h3>Cấu hình {editingProvider.spec.name}</h3>
              <p className="bt-cv-modal-hint">
                Khóa bí mật được mã hóa bằng DataProtection trước khi lưu SQL và không bao giờ hiển thị lại dạng rõ. Để trống ô khóa nếu muốn giữ nguyên khóa đã lưu.
              </p>

              <label className="bt-cv-check">
                <Checkbox checked={apiEnabled} onCheckedChange={checked => setApiEnabled(checked === true)} />
                <span>Kích hoạt provider này trong chuỗi thu thập tự động</span>
              </label>

              {editingProvider.spec.secretFields.map((field) => (
                <label key={field} className="bt-cv-field">
                  <span>{SECRET_FIELD_LABELS[field] ?? field}</span>
                  <Input
                    type={field.toLowerCase().includes('actor') || field === 'userAgent' ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder={editingProvider.keyHint ? `Đã lưu (${editingProvider.keyHint}) — nhập để thay thế` : 'Nhập giá trị mới…'}
                    value={apiSecrets[field] ?? ''}
                    onChange={(e) => setApiSecrets((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}

              <div className="bt-cv-split">
                <label className="bt-cv-field">
                  <span>Hạn mức ngày (units/calls)</span>
                  <Input type="number" min={1} max={10000000} value={apiDaily} onChange={(e) => setApiDaily(Number(e.target.value))} required />
                </label>
                <label className="bt-cv-field">
                  <span>Hạn mức tháng (units/calls)</span>
                  <Input type="number" min={1} max={100000000} value={apiMonthly} onChange={(e) => setApiMonthly(Number(e.target.value))} required />
                </label>
              </div>

              <div className="bt-cv-split">
                <label className="bt-cv-field">
                  <span>Cảnh báo ở (%)</span>
                  <Input type="number" min={50} max={98} value={apiWarn} onChange={(e) => setApiWarn(Number(e.target.value))} required />
                </label>
                <label className="bt-cv-field">
                  <span>Ngắt bảo vệ Free Trial ở (%)</span>
                  <Input type="number" min={55} max={100} value={apiCutoff} onChange={(e) => setApiCutoff(Number(e.target.value))} required />
                </label>
              </div>

              <div className="bt-cv-modal-actions">
                <Button type="button" variant="ghost" color="neutral" size="sm" onClick={() => setEditingApiId(null)}>
                  Hủy
                </Button>
                <Button type="submit" className="bt-cv-submit-btn" disabled={busy}>
                  Lưu cấu hình mã hóa
                </Button>
              </div>
            </form>
          </div>
        )}

        {editingSession && (
          <div className="bt-cv-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Cấu hình phiên ${editingSession.source}`}>
            <form
              className="bt-cv-modal"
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
              <h3>Kho Phiên Cookie &amp; Playwright · {SOURCE_NAMES[editingSession.source] ?? editingSession.source}</h3>
              <p className="bt-cv-modal-hint">
                Hỗ trợ dán trực tiếp JSON Playwright <code>storageState</code>, mảng JSON từ Cookie-Editor hoặc định dạng Netscape <code>cookies.txt</code>. Chỉ giữ lại tên miền hợp lệ của nền tảng.
              </p>

              <label className="bt-cv-check">
                <Checkbox checked={sessionEnabled} onCheckedChange={checked => setSessionEnabled(checked === true)} />
                <span>Cho phép worker sử dụng phiên này</span>
              </label>

              <label className="bt-cv-field">
                <span>Nhãn nhận diện tài khoản vận hành (Tùy chọn)</span>
                <Input
                  type="text"
                  maxLength={120}
                  placeholder="Ví dụ: Tài khoản vận hành #1 (VN)"
                  value={accountHint}
                  onChange={(e) => setAccountHint(e.target.value)}
                />
              </label>

              <label className="bt-cv-field">
                <span>Dữ liệu Cookie (JSON hoặc Netscape · để trống nếu chỉ đổi Proxy/trạng thái)</span>
                <Textarea
                  rows={5}
                  placeholder='[{"name":"c_user","value":"...","domain":".facebook.com"}] hoặc Netscape cookies.txt'
                  value={rawCookies}
                  onChange={(e) => setRawCookies(e.target.value)}
                />
              </label>

              {editingSession.source === 'tiktok' && (
                <label className="bt-cv-field">
                  <span>TikTok msToken (Tự trích xuất từ cookie nếu có, hoặc nhập riêng)</span>
                  <Input type="password" autoComplete="off" value={msToken} onChange={(e) => setMsToken(e.target.value)} />
                </label>
              )}

              <div className="bt-cv-split">
                <label className="bt-cv-field">
                  <span>Sticky Proxy URL (http/https/socks5 — chống đổi IP bất thường)</span>
                  <Input
                    type="text"
                    placeholder="http://user:pass@proxy.example.com:8080"
                    value={proxyUrl}
                    onChange={(e) => setProxyUrl(e.target.value)}
                  />
                </label>
                <label className="bt-cv-field">
                  <span>User-Agent cố định (Tùy chọn)</span>
                  <Input
                    type="text"
                    placeholder="Mozilla/5.0 ..."
                    value={userAgent}
                    onChange={(e) => setUserAgent(e.target.value)}
                  />
                </label>
              </div>

              <div className="bt-cv-modal-actions">
                <Button type="button" variant="ghost" color="neutral" size="sm" onClick={() => setEditingSource(null)}>
                  Hủy
                </Button>
                <Button type="submit" className="bt-cv-submit-btn" disabled={busy}>
                  Mã hóa &amp; Đồng bộ phiên
                </Button>
              </div>
            </form>
          </div>
        )}
      </section>
  );
}
