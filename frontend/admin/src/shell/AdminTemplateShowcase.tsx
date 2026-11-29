import React from 'react';
import type { AdminPage } from '../records/contracts';
import { V95HexBadge } from './V95HexBadge';

const TEMPLATE_MAP: ReadonlyArray<{
  page: AdminPage;
  title: string;
  templateFile: string;
  icon: string;
  illustration: string;
  summary: string;
}> = [
  {
    page: 'overview',
    title: 'Tổng quan & Highlights',
    templateFile: 'demo10/index.html',
    icon: 'ki-home-3',
    illustration: '32',
    summary: 'Hero Callout 32.svg, Highlights multi-segment bar, 8 KPI Cards & ECharts.',
  },
  {
    page: 'customers',
    title: 'Bảng Khách hàng SaaS',
    templateFile: 'network/user-table/saas-users.html',
    icon: 'ki-users',
    illustration: '29',
    summary: 'kt-card-grid datatable, thanh lọc nhanh, huy hiệu trạng thái & khôi phục quyền.',
  },
  {
    page: 'plans',
    title: 'Gói dịch vụ & Cổng Thanh toán',
    templateFile: 'account/billing/enterprise.html',
    icon: 'ki-tag',
    illustration: '33',
    summary: 'Danh mục gói đa ghế Business, form cấu hình VietQR SePay & VNPay và mã ưu đãi.',
  },
  {
    page: 'system-config',
    title: 'Thông số Hệ thống & CMS',
    templateFile: 'account/home/settings-sidebar.html',
    icon: 'ki-setting-2',
    illustration: '19',
    summary: 'Thanh danh mục dọc, kt-tabs-line, kt-switch, mã hóa khóa & áp dụng trực tiếp.',
  },
  {
    page: 'email',
    title: 'Hàng đợi Email & Kênh SMTP',
    templateFile: 'account/notifications.html',
    icon: 'ki-sms',
    illustration: '21',
    summary: 'Danh sách kt-card-group kèm huy hiệu lục giác 50px và đối chiếu trạng thái gửi.',
  },
  {
    page: 'audit',
    title: 'Nhật ký Quản trị & Bảo mật',
    templateFile: 'account/security/security-log.html',
    icon: 'ki-shield-tick',
    illustration: '10',
    summary: 'Truy vết lịch sử cập nhật cấu hình, cấp quyền thanh toán và thao tác tài khoản.',
  },
];

export function AdminTemplateShowcase({
  onNavigate,
}: {
  onNavigate: (page: AdminPage) => void;
}): React.ReactElement {
  return (
    <div className="grid gap-5 lg:gap-7.5">
      {/* Banner Callout (settings-enterprise.html) */}
      <div className="kt-card">
        <div className="flex items-center flex-wrap sm:flex-nowrap justify-between grow gap-4 p-5 upgrade-bg">
          <div className="flex items-start gap-4 min-w-0">
            <V95HexBadge iconClass="ki-element-11" tone="primary" />
            <div className="grid gap-1 min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base font-bold text-mono">
                  Chuẩn Thiết kế Admin Portal — Metronic v9.5.0 Tailwind CSS v4 (Demo 10)
                </h2>
                <span className="kt-badge kt-badge-outline kt-badge-primary kt-badge-sm" data-slot="badge">
                  74 HTML Pages · kt-* Primitives
                </span>
              </div>
              <p className="text-2sm text-secondary-foreground">
                Toàn bộ phân hệ Quản trị sử dụng độc lập bộ thành phần{' '}
                <code className="font-mono text-xs">kt-card</code>,{' '}
                <code className="font-mono text-xs">kt-table</code>,{' '}
                <code className="font-mono text-xs">kt-tabs-line</code>,{' '}
                <code className="font-mono text-xs">kt-switch</code>,{' '}
                <code className="font-mono text-xs">kt-badge-outline</code> của Metronic v9.5.0 Demo
                10, tách biệt hoàn toàn với giao diện Web Product.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="kt-btn kt-btn-primary shrink-0"
            onClick={() => onNavigate('system-config')}
          >
            Mở Trung tâm CMS
          </button>
        </div>
      </div>

      {/* Template Mapping Cards Grid (account/appearance.html + index.html illustrations) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {TEMPLATE_MAP.map((item) => (
          <article key={item.page} className="kt-card justify-between">
            <div className="kt-card-header py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <V95HexBadge iconClass={item.icon} tone="primary" size="md" />
                <div className="min-w-0">
                  <h3 className="kt-card-title text-sm font-semibold text-mono truncate">
                    {item.title}
                  </h3>
                  <span className="text-xs font-mono text-muted-foreground">
                    {item.templateFile}
                  </span>
                </div>
              </div>
            </div>
            <div className="kt-card-content flex items-center gap-4">
              <div className="shrink-0 w-20 flex items-center justify-center" aria-hidden="true">
                <img
                  src={`/admin-v95/media/illustrations/${item.illustration}.svg`}
                  className="dark:hidden max-h-16 w-auto"
                  alt=""
                />
                <img
                  src={`/admin-v95/media/illustrations/${item.illustration}-dark.svg`}
                  className="hidden dark:block max-h-16 w-auto"
                  alt=""
                />
              </div>
              <p className="text-2sm text-secondary-foreground leading-relaxed">{item.summary}</p>
            </div>
            <div className="kt-card-footer justify-between py-3">
              <span className="kt-badge kt-badge-outline kt-badge-sm" data-slot="badge">
                Metronic v9.5
              </span>
              <button
                type="button"
                className="kt-btn kt-btn-outline kt-btn-sm"
                onClick={() => onNavigate(item.page)}
              >
                Mở phân hệ →
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Live Component Reference Strip (kt-badge, kt-btn, kt-switch, kt-input) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="kt-card">
          <div className="kt-card-header py-3.5">
            <h3 className="kt-card-title text-sm font-semibold text-mono">
              Hệ thống Nút lệnh &amp; Huy hiệu Chuẩn (kt-btn / kt-badge-outline)
            </h3>
          </div>
          <div className="kt-card-content grid gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" className="kt-btn kt-btn-primary">
                kt-btn-primary
              </button>
              <button type="button" className="kt-btn kt-btn-mono">
                kt-btn-mono
              </button>
              <button type="button" className="kt-btn kt-btn-outline">
                kt-btn-outline
              </button>
              <button type="button" className="kt-btn kt-btn-secondary">
                kt-btn-secondary
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="kt-badge kt-badge-outline kt-badge-primary" data-slot="badge">
                Đang áp dụng
              </span>
              <span className="kt-badge kt-badge-outline kt-badge-success" data-slot="badge">
                Sẵn sàng
              </span>
              <span className="kt-badge kt-badge-outline kt-badge-warning" data-slot="badge">
                Cần đối soát
              </span>
              <span className="kt-badge kt-badge-outline kt-badge-destructive" data-slot="badge">
                Đã chạm trần
              </span>
              <span className="kt-badge kt-badge-outline kt-badge-info" data-slot="badge">
                SHA-256
              </span>
            </div>
          </div>
        </div>

        <div className="kt-card">
          <div className="kt-card-header py-3.5">
            <h3 className="kt-card-title text-sm font-semibold text-mono">
              Mẫu Dòng Cấu hình Lục giác (account/notifications.html kt-card-group)
            </h3>
          </div>
          <div className="kt-card-group flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3.5">
              <V95HexBadge iconClass="ki-shield-tick" tone="success" size="md" />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-mono">
                  Bảo vệ hạn mức API Free Trial tự động
                </span>
                <span className="text-xs text-muted-foreground">
                  Tự động chuyển sang Playwright khi đạt ngưỡng 95% hạn mức ngày
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              className="kt-switch"
              defaultChecked
              aria-label="Minh họa công tắc bảo vệ hạn mức"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
