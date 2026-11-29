import React, { useEffect, useId, useState } from 'react';
import {
  Check as IconCheck,
  Copy as IconCopy,
  Globe as IconGlobe,
  KeyRound as IconKeyRound,
  Lock as IconLock,
  Save as IconSave,
} from 'lucide-react';
import type { OAuthGatewayStatus, OAuthGatewayUpdateInput } from './configuration-contracts';
import { V95HexBadge } from '../shell/V95HexBadge';

export interface OAuthGatewaysPanelProps {
  status: OAuthGatewayStatus;
  busy: boolean;
  onSave: (input: OAuthGatewayUpdateInput) => Promise<OAuthGatewayStatus>;
}

/* Metronic v9.5.0 Demo 10 OAuth Integrations Panel (account/integrations.html, ZERO <details>) */
export function OAuthGatewaysPanel(props: OAuthGatewaysPanelProps) {
  const { status, busy, onSave } = props;
  const baseId = useId();

  const [publicBaseUrl, setPublicBaseUrl] = useState(status.publicBaseUrl || '');
  const [googleEnabled, setGoogleEnabled] = useState(Boolean(status.googleEnabled));
  const [googleClientId, setGoogleClientId] = useState(status.googleClientId || '');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [clearGoogleClientSecret, setClearGoogleClientSecret] = useState(false);

  const [gitHubEnabled, setGitHubEnabled] = useState(Boolean(status.gitHubEnabled));
  const [gitHubClientId, setGitHubClientId] = useState(status.gitHubClientId || '');
  const [gitHubClientSecret, setGitHubClientSecret] = useState('');
  const [clearGitHubClientSecret, setClearGitHubClientSecret] = useState(false);

  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localNotice, setLocalNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState<'google' | 'github' | null>(null);

  useEffect(() => {
    setPublicBaseUrl(status.publicBaseUrl || '');
    setGoogleEnabled(Boolean(status.googleEnabled));
    setGoogleClientId(status.googleClientId || '');
    setGoogleClientSecret('');
    setClearGoogleClientSecret(false);
    setGitHubEnabled(Boolean(status.gitHubEnabled));
    setGitHubClientId(status.gitHubClientId || '');
    setGitHubClientSecret('');
    setClearGitHubClientSecret(false);
  }, [
    status.revision,
    status.publicBaseUrl,
    status.googleEnabled,
    status.googleClientId,
    status.gitHubEnabled,
    status.gitHubClientId,
  ]);

  const isBusy = busy || saving;

  const copyCallback = async (provider: 'google' | 'github', value: string) => {
    setLocalError('');
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Trình duyệt chưa hỗ trợ sao chép nhanh. Vui lòng chọn và sao chép URL hiển thị.');
      }
      await navigator.clipboard.writeText(value);
      setCopiedKey(provider);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === provider ? null : prev));
      }, 2200);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Không thể sao chép Callback URL.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setLocalError('');
    setLocalNotice('');

    const trimmedGoogleId = googleClientId.trim();
    const trimmedGitHubId = gitHubClientId.trim();
    const willHaveGoogleSecret =
      !clearGoogleClientSecret && (googleClientSecret.trim().length > 0 || status.hasGoogleClientSecret);
    const willHaveGitHubSecret =
      !clearGitHubClientSecret && (gitHubClientSecret.trim().length > 0 || status.hasGitHubClientSecret);

    if (googleEnabled && (!trimmedGoogleId || !willHaveGoogleSecret)) {
      setLocalError('Cần nhập đủ Google Client ID và Client Secret trước khi bật đăng nhập Google.');
      return;
    }
    if (gitHubEnabled && (!trimmedGitHubId || !willHaveGitHubSecret)) {
      setLocalError('Cần nhập đủ GitHub Client ID và Client Secret trước khi bật đăng nhập GitHub.');
      return;
    }

    setSaving(true);
    try {
      const updated = await onSave({
        publicBaseUrl: publicBaseUrl.trim(),
        googleEnabled,
        googleClientId: trimmedGoogleId,
        googleClientSecret: clearGoogleClientSecret ? '' : googleClientSecret.trim(),
        clearGoogleClientSecret,
        gitHubEnabled,
        gitHubClientId: trimmedGitHubId,
        gitHubClientSecret: clearGitHubClientSecret ? '' : gitHubClientSecret.trim(),
        clearGitHubClientSecret,
      });
      setGoogleClientSecret('');
      setGitHubClientSecret('');
      setClearGoogleClientSecret(false);
      setClearGitHubClientSecret(false);
      setLocalNotice(
        `Đã lưu cấu hình OAuth. Google: ${
          updated.googleReady ? 'Sẵn sàng' : 'Chưa bật'
        } · GitHub: ${updated.gitHubReady ? 'Sẵn sàng' : 'Chưa bật'}.`,
      );
    } catch (err) {
      setLocalError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu cấu hình cổng OAuth. Vui lòng kiểm tra thông số và thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} autoComplete="off" className="grid" noValidate>
      <div className="kt-card-content grid gap-5">
        {/* Status Summary Strip */}
        <div className="rounded-xl border border-border bg-muted/30 p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <V95HexBadge iconClass="ki-shield-tick" tone="primary" size="md" />
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h3 className="text-sm font-bold text-mono">
                  Cổng Đăng nhập OAuth 2.0 + PKCE S256 (Google &amp; GitHub)
                </h3>
              </div>
              <p className="text-xs text-secondary-foreground mt-0.5">
                Sao chép Callback URL bên dưới vào Google Cloud Console / GitHub OAuth Apps. Client Secret được mã hóa DataProtection trên SQL.
              </p>
            </div>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            <span
              data-slot="badge"
              className={`kt-badge kt-badge-sm kt-badge-outline ${
                status.googleReady ? 'kt-badge-success' : 'kt-badge-secondary'
              }`}
            >
              Google: {status.googleReady ? 'Sẵn sàng' : status.googleEnabled ? 'Thiếu khóa' : 'Đang tắt'}
            </span>
            <span
              data-slot="badge"
              className={`kt-badge kt-badge-sm kt-badge-outline ${
                status.gitHubReady ? 'kt-badge-success' : 'kt-badge-secondary'
              }`}
            >
              GitHub: {status.gitHubReady ? 'Sẵn sàng' : status.gitHubEnabled ? 'Thiếu khóa' : 'Đang tắt'}
            </span>
          </div>
        </div>

        {localError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-xs font-medium text-red-800 dark:text-red-200"
          >
            {localError}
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

        {/* Public Base URL Override */}
        <div className="rounded-xl border border-border bg-background p-4 grid gap-2">
          <label
            htmlFor={`${baseId}-base-url`}
            className="kt-form-label font-semibold text-mono flex items-center gap-1.5"
          >
            <IconGlobe size={14} className="text-primary" aria-hidden />
            <span>Public Base URL cho Callback OAuth (tùy chọn)</span>
          </label>
          <p className="text-xs text-secondary-foreground">
            Để trống để tự động nhận theo tên miền truy cập hiện tại. Nhập rõ địa chỉ HTTP(S) khi chạy sau Reverse Proxy hoặc Load Balancer (VD: https://app.brandtracker.vn).
          </p>
          <input
            id={`${baseId}-base-url`}
            name="bt_oauth_public_base_url"
            type="url"
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            className="kt-input"
            maxLength={240}
            disabled={isBusy}
            value={publicBaseUrl}
            onChange={(e) => setPublicBaseUrl(e.target.value)}
            placeholder="https://app.brandtracker.vn (để trống dùng miền hiện tại)"
          />
        </div>

        {/* 2-Column Provider Integration Cards (Metronic v9.5 account/integrations.html) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Google OAuth 2.0 Card */}
          <section className="kt-card bg-muted/30" aria-label="Cấu hình Google OAuth 2.0">
            <div className="kt-card-header py-3.5 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center size-9 rounded-lg bg-background border border-border shrink-0">
                  <img
                    src="/admin-v95/media/brand-logos/google.svg"
                    width={20}
                    height={20}
                    alt=""
                  />
                </span>
                <div>
                  <h4 className="text-sm font-bold text-mono">Google OAuth 2.0</h4>
                  <span className="text-xs text-secondary-foreground">OpenID Connect · PKCE S256</span>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  id={`${baseId}-google-enabled`}
                  type="checkbox"
                  className="kt-switch"
                  checked={googleEnabled}
                  disabled={isBusy}
                  onChange={(e) => setGoogleEnabled(e.target.checked)}
                />
                <span className="text-xs font-semibold text-foreground">
                  {googleEnabled ? 'Đang bật' : 'Đang tắt'}
                </span>
              </label>
            </div>

            <div className="kt-card-content grid gap-3.5 py-4">
              <div className="grid gap-1.5">
                <label
                  htmlFor={`${baseId}-google-callback`}
                  className="kt-form-label text-xs font-semibold text-mono"
                >
                  Google Authorized Redirect URI (Callback URL)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`${baseId}-google-callback`}
                    type="text"
                    readOnly
                    className="kt-input font-mono text-xs bg-muted/40 grow"
                    value={status.googleCallbackUrl}
                  />
                  <button
                    type="button"
                    className="kt-btn kt-btn-sm kt-btn-outline shrink-0"
                    onClick={() => void copyCallback('google', status.googleCallbackUrl)}
                  >
                    {copiedKey === 'google' ? (
                      <>
                        <IconCheck size={14} aria-hidden className="text-green-600" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <IconCopy size={14} aria-hidden />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid gap-1.5">
                <label
                  htmlFor={`${baseId}-google-client-id`}
                  className="kt-form-label text-xs font-semibold text-mono flex items-center gap-1.5"
                >
                  <IconKeyRound size={13} aria-hidden className="text-primary" />
                  <span>Google Client ID</span>
                </label>
                <input
                  id={`${baseId}-google-client-id`}
                  name="bt_oauth_google_client_id"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className="kt-input font-mono text-xs"
                  maxLength={200}
                  disabled={isBusy}
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="123456-abc.apps.googleusercontent.com"
                />
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <label
                    htmlFor={`${baseId}-google-secret`}
                    className="kt-form-label text-xs font-semibold text-mono flex items-center gap-1.5"
                  >
                    <IconLock size={13} aria-hidden className="text-primary" />
                    <span>Google Client Secret</span>
                  </label>
                  <span
                    data-slot="badge"
                    className={`kt-badge kt-badge-xs kt-badge-outline ${
                      status.hasGoogleClientSecret ? 'kt-badge-success' : 'kt-badge-secondary'
                    }`}
                  >
                    {status.hasGoogleClientSecret
                      ? `Đã lưu (${status.googleSecretHint || '••••'})`
                      : 'Chưa lưu'}
                  </span>
                </div>
                <input
                  id={`${baseId}-google-secret`}
                  name="bt_oauth_google_client_secret"
                  type="password"
                  className="kt-input"
                  autoComplete="new-password"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  maxLength={512}
                  disabled={isBusy || clearGoogleClientSecret}
                  value={googleClientSecret}
                  onChange={(e) => setGoogleClientSecret(e.target.value)}
                  onCopy={(e) => e.preventDefault()}
                  onCut={(e) => e.preventDefault()}
                  placeholder={
                    status.hasGoogleClientSecret
                      ? 'Để trống nếu giữ nguyên Client Secret hiện tại'
                      : 'Nhập GOCSPX-... từ Google Cloud Console'
                  }
                />
                {status.hasGoogleClientSecret && (
                  <label className="inline-flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer mt-1">
                    <input
                      type="checkbox"
                      className="kt-checkbox"
                      checked={clearGoogleClientSecret}
                      disabled={isBusy}
                      onChange={(e) => {
                        setClearGoogleClientSecret(e.target.checked);
                        if (e.target.checked) setGoogleClientSecret('');
                      }}
                    />
                    <span>Xóa Google Client Secret đã lưu</span>
                  </label>
                )}
              </div>
            </div>
          </section>

          {/* GitHub OAuth Card */}
          <section className="kt-card bg-muted/30" aria-label="Cấu hình GitHub OAuth">
            <div className="kt-card-header py-3.5 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <span
                  className="inline-flex items-center justify-center size-9 rounded-lg bg-background border border-border text-mono shrink-0"
                  aria-hidden="true"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.01-.02-1.98-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.96 10.96 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.06.79 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                  </svg>
                </span>
                <div>
                  <h4 className="text-sm font-bold text-mono">GitHub OAuth App</h4>
                  <span className="text-xs text-secondary-foreground">read:user · user:email · PKCE S256</span>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  id={`${baseId}-github-enabled`}
                  type="checkbox"
                  className="kt-switch"
                  checked={gitHubEnabled}
                  disabled={isBusy}
                  onChange={(e) => setGitHubEnabled(e.target.checked)}
                />
                <span className="text-xs font-semibold text-foreground">
                  {gitHubEnabled ? 'Đang bật' : 'Đang tắt'}
                </span>
              </label>
            </div>

            <div className="kt-card-content grid gap-3.5 py-4">
              <div className="grid gap-1.5">
                <label
                  htmlFor={`${baseId}-github-callback`}
                  className="kt-form-label text-xs font-semibold text-mono"
                >
                  GitHub Authorization Callback URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`${baseId}-github-callback`}
                    type="text"
                    readOnly
                    className="kt-input font-mono text-xs bg-muted/40 grow"
                    value={status.gitHubCallbackUrl}
                  />
                  <button
                    type="button"
                    className="kt-btn kt-btn-sm kt-btn-outline shrink-0"
                    onClick={() => void copyCallback('github', status.gitHubCallbackUrl)}
                  >
                    {copiedKey === 'github' ? (
                      <>
                        <IconCheck size={14} aria-hidden className="text-green-600" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <IconCopy size={14} aria-hidden />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid gap-1.5">
                <label
                  htmlFor={`${baseId}-github-client-id`}
                  className="kt-form-label text-xs font-semibold text-mono flex items-center gap-1.5"
                >
                  <IconKeyRound size={13} aria-hidden className="text-primary" />
                  <span>GitHub Client ID</span>
                </label>
                <input
                  id={`${baseId}-github-client-id`}
                  name="bt_oauth_github_client_id"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className="kt-input font-mono text-xs"
                  maxLength={200}
                  disabled={isBusy}
                  value={gitHubClientId}
                  onChange={(e) => setGitHubClientId(e.target.value)}
                  placeholder="Ov23li... hoặc Iv1...."
                />
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <label
                    htmlFor={`${baseId}-github-secret`}
                    className="kt-form-label text-xs font-semibold text-mono flex items-center gap-1.5"
                  >
                    <IconLock size={13} aria-hidden className="text-primary" />
                    <span>GitHub Client Secret</span>
                  </label>
                  <span
                    data-slot="badge"
                    className={`kt-badge kt-badge-xs kt-badge-outline ${
                      status.hasGitHubClientSecret ? 'kt-badge-success' : 'kt-badge-secondary'
                    }`}
                  >
                    {status.hasGitHubClientSecret
                      ? `Đã lưu (${status.gitHubSecretHint || '••••'})`
                      : 'Chưa lưu'}
                  </span>
                </div>
                <input
                  id={`${baseId}-github-secret`}
                  name="bt_oauth_github_client_secret"
                  type="password"
                  className="kt-input"
                  autoComplete="new-password"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  maxLength={512}
                  disabled={isBusy || clearGitHubClientSecret}
                  value={gitHubClientSecret}
                  onChange={(e) => setGitHubClientSecret(e.target.value)}
                  onCopy={(e) => e.preventDefault()}
                  onCut={(e) => e.preventDefault()}
                  placeholder={
                    status.hasGitHubClientSecret
                      ? 'Để trống nếu giữ nguyên Client Secret hiện tại'
                      : 'Nhập Client Secret từ GitHub Developer Settings'
                  }
                />
                {status.hasGitHubClientSecret && (
                  <label className="inline-flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer mt-1">
                    <input
                      type="checkbox"
                      className="kt-checkbox"
                      checked={clearGitHubClientSecret}
                      disabled={isBusy}
                      onChange={(e) => {
                        setClearGitHubClientSecret(e.target.checked);
                        if (e.target.checked) setGitHubClientSecret('');
                      }}
                    />
                    <span>Xóa GitHub Client Secret đã lưu</span>
                  </label>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="kt-card-footer justify-end flex-wrap gap-2.5">
        <button type="submit" className="kt-btn kt-btn-primary" disabled={isBusy}>
          <IconSave size={14} aria-hidden />
          <span>{saving ? 'Đang lưu cấu hình OAuth...' : 'Lưu cấu hình OAuth'}</span>
        </button>
      </div>
    </form>
  );
}
