import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Building2 as IconBuildingSkyscraper,
  ChartColumn as IconChartBar,
  ChevronDown as IconChevronDown,
  ChevronUp as IconChevronUp,
  CircleCheck as IconCircleCheck,
  Cpu as IconCpu,
  CreditCard as IconCreditCard,
  Database as IconDatabase,
  ExternalLink as IconExternalLink,
  FileText as IconFileText,
  House as IconHome,
  List as IconList,
  LogOut as IconExitRight,
  Mail as IconMail,
  Moon as IconMoon,
  PanelLeftClose as IconLayoutSidebarLeftCollapse,
  PanelLeftOpen as IconLayoutSidebarLeftExpand,
  Plus as IconPlus,
  RefreshCw as IconRefresh,
  Search as IconSearch,
  Settings as IconSettings,
  Shield as IconShield,
  ShoppingBag as IconShoppingBag,
  Sparkles as IconSparkles,
  Sun as IconSun,
  Tag as IconTag,
  TriangleAlert as IconAlertTriangle,
  User as IconUser,
  Users as IconUsers,
  Wallet as IconWallet,
  X as IconX,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { AdminPage, AdminShellProps } from '../records/contracts';
import { AdminTemplateShowcase } from './AdminTemplateShowcase';

interface NavItemConfig {
  id: AdminPage;
  label: string;
  href: string;
  groupId: string;
  groupLabel: string;
  keywords: string;
  kiClass: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
}

interface NavGroupConfig {
  id: string;
  label: string;
  items: readonly NavItemConfig[];
}

export const ALL_ADMIN_PAGES: readonly AdminPage[] = [
  'overview',
  'customers',
  'plans',
  'orders',
  'payments',
  'audit',
  'operations',
  'system-config',
  'collection',
  'measurement',
  'ai-calls',
  'email',
  'widgets',
];

const GLOBAL_REFRESH_PAGES: ReadonlySet<AdminPage> = new Set<AdminPage>([
  'overview',
  'customers',
  'plans',
  'orders',
  'payments',
  'audit',
]);

const NAV_GROUPS: readonly NavGroupConfig[] = [
  {
    id: 'overview',
    label: 'Điều hành',
    items: [
      {
        id: 'overview',
        label: 'Tổng quan',
        href: '/admin',
        groupId: 'overview',
        groupLabel: 'Điều hành',
        keywords: 'tong quan overview dashboard kpi chi so he thong',
        kiClass: 'ki-home-3',
        icon: IconHome,
      },
    ],
  },
  {
    id: 'commercial',
    label: 'Kinh doanh & Thanh toán',
    items: [
      {
        id: 'customers',
        label: 'Khách hàng',
        href: '/admin/customers',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh & Thanh toán',
        keywords: 'khach hang tai khoan user customers quyen truy cap',
        kiClass: 'ki-users',
        icon: IconUsers,
      },
      {
        id: 'plans',
        label: 'Gói dịch vụ & Cổng thanh toán',
        href: '/admin/plans',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh & Thanh toán',
        keywords: 'goi dich vu uu dai plans pricing discount ma giam gia han muc vnpay vietqr',
        kiClass: 'ki-tag',
        icon: IconTag,
      },
      {
        id: 'orders',
        label: 'Đơn hàng',
        href: '/admin/orders',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh & Thanh toán',
        keywords: 'don hang orders thoi han su dung mua goi',
        kiClass: 'ki-handcart',
        icon: IconShoppingBag,
      },
      {
        id: 'payments',
        label: 'Đối soát thanh toán',
        href: '/admin/payments',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh & Thanh toán',
        keywords: 'doi soat thanh toan payments sepay giao dich chuyen khoan',
        kiClass: 'ki-wallet',
        icon: IconCreditCard,
      },
    ],
  },
  {
    id: 'operations',
    label: 'Cấu hình, Nội dung & AI',
    items: [
      {
        id: 'system-config',
        label: 'Cấu hình, AWS & Nội dung',
        href: '/admin/system-config',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'cau hinh du lieu ai system config chinh sach policy model noi dung cms trang chu banner bedrock aws cloudfront waf ecs fargate crawl rds s3 ses sns cloudwatch budgets kms cloudtrail oauth google github pipeline onnx pheu 5 tang tinh nang co ban nang cao feature catalog an hien',
        kiClass: 'ki-setting-2',
        icon: IconSettings,
      },
      {
        id: 'collection',
        label: 'Thu thập, Nguồn & Cookie',
        href: '/admin/collection',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'thu thap nguon cookie crawl api url batch lich quet khoi phuc sources playwright free trial',
        kiClass: 'ki-cloud-download',
        icon: IconDatabase,
      },
      {
        id: 'ai-calls',
        label: 'Nhật ký AI',
        href: '/admin/ai-calls',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'nhat ky ai provider calls llm token latency',
        kiClass: 'ki-technology-4',
        icon: IconCpu,
      },
      {
        id: 'measurement',
        label: 'Đánh giá & chi phí',
        href: '/admin/measurement',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'danh gia chi phi measurement evaluation cost chat luong',
        kiClass: 'ki-chart-simple-2',
        icon: IconChartBar,
      },
      {
        id: 'email',
        label: 'Email thông báo',
        href: '/admin/email',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'email thong bao outbox gui thu hang doi',
        kiClass: 'ki-sms',
        icon: IconMail,
      },
    ],
  },
  {
    id: 'governance',
    label: 'Quản trị & Kiểm định',
    items: [
      {
        id: 'audit',
        label: 'Nhật ký quản trị',
        href: '/admin/audit',
        groupId: 'governance',
        groupLabel: 'Quản trị & Kiểm định',
        keywords: 'nhat ky quan tri audit log lich su thao tac bao mat',
        kiClass: 'ki-shield-tick',
        icon: IconShield,
      },
      {
        id: 'operations',
        label: 'Mô phỏng giá gói',
        href: '/admin/operations',
        groupId: 'governance',
        groupLabel: 'Quản trị & Kiểm định',
        keywords: 'mo phong gia goi operations unit economics chi phi bien',
        kiClass: 'ki-rocket',
        icon: IconSparkles,
      },
      {
        id: 'widgets',
        label: 'Thư viện Mẫu Giao diện',
        href: '/admin/widgets',
        groupId: 'governance',
        groupLabel: 'Quản trị & Kiểm định',
        keywords: 'thu vien widget demo 10 metronic v9.5 kt-card kt-table giao dien',
        kiClass: 'ki-element-11',
        icon: IconList,
      },
    ],
  },
];

const NAV_ITEM_BY_ID: ReadonlyMap<AdminPage, NavItemConfig> = new Map(
  NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item])),
);

function normalizeVietnamese(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function dispatchConfigJump(kind: string): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __btAdminConfigKind?: string }).__btAdminConfigKind = kind;
  window.dispatchEvent(new CustomEvent('brandtracker:admin-select-config', { detail: { kind } }));
}

export function AdminShell(props: AdminShellProps): React.ReactElement {
  const {
    page,
    title,
    description,
    userName,
    theme,
    busy,
    message,
    error,
    onNavigate,
    onWorkspace,
    onAccount,
    onTheme,
    onRefresh,
    onSlotsReady,
  } = props;

  const [navQuery, setNavQuery] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [refreshPending, setRefreshPending] = useState<boolean>(false);
  const [refreshError, setRefreshError] = useState<string>('');

  const slotsReadyCalledRef = useRef<boolean>(false);
  const onSlotsReadyRef = useRef<() => void>(onSlotsReady);
  onSlotsReadyRef.current = onSlotsReady;

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const prevPageRef = useRef<AdminPage>(page);
  const activePageRef = useRef<AdminPage>(page);
  activePageRef.current = page;
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!slotsReadyCalledRef.current) {
      slotsReadyCalledRef.current = true;
      onSlotsReadyRef.current();
    }
  }, []);

  useEffect(() => {
    setRefreshError('');
  }, [page, error]);

  useEffect(() => {
    if (prevPageRef.current !== page) {
      prevPageRef.current = page;
      const activeElement =
        typeof document !== 'undefined' ? document.activeElement : null;
      const isEditableControl =
        activeElement instanceof HTMLElement &&
        (activeElement.tagName === 'INPUT' ||
          activeElement.tagName === 'TEXTAREA' ||
          activeElement.tagName === 'SELECT' ||
          activeElement.isContentEditable);

      if (!isEditableControl) {
        headingRef.current?.focus({ preventScroll: true });
      }
    }
  }, [page]);

  const closeMobileNav = useCallback((returnFocus = true) => {
    setMobileNavOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => {
        mobileMenuTriggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) {
      return;
    }

    const sidebarEl = sidebarRef.current;
    const firstFocusable = sidebarEl?.querySelector<HTMLElement>(
      'input, button, a[href], [tabindex]:not([tabindex="-1"])',
    );
    firstFocusable?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileNav(true);
        return;
      }

      if (event.key === 'Tab' && sidebarEl) {
        const focusableNodes = Array.from(
          sidebarEl.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((node) => node.offsetParent !== null);

        if (focusableNodes.length === 0) {
          return;
        }

        const firstNode = focusableNodes[0];
        const lastNode = focusableNodes[focusableNodes.length - 1];

        if (event.shiftKey && document.activeElement === firstNode) {
          event.preventDefault();
          lastNode.focus();
        } else if (!event.shiftKey && document.activeElement === lastNode) {
          event.preventDefault();
          firstNode.focus();
        }
      }
    };

    const handleResize = () => {
      if (window.innerWidth > 960) {
        setMobileNavOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileNavOpen, closeMobileNav]);

  const normalizedNavQuery = useMemo(
    () => normalizeVietnamese(navQuery),
    [navQuery],
  );

  const filteredGroups = useMemo(() => {
    if (!normalizedNavQuery) {
      return NAV_GROUPS;
    }
    return NAV_GROUPS.map((group) => {
      const matchingItems = group.items.filter((item) => {
        const haystack = normalizeVietnamese(
          `${item.label} ${item.groupLabel} ${item.id} ${item.keywords}`,
        );
        return haystack.includes(normalizedNavQuery);
      });
      return {
        ...group,
        items: matchingItems,
      };
    }).filter((group) => group.items.length > 0);
  }, [normalizedNavQuery]);

  const currentNavItem =
    NAV_ITEM_BY_ID.get(page) ?? NAV_GROUPS[0].items[0];
  const resolvedPageTitle =
    title && title.trim().length > 0 ? title.trim() : currentNavItem.label;
  const resolvedPageDescription =
    description && description.trim().length > 0 ? description.trim() : '';
  const resolvedUserName =
    userName && userName.trim().length > 0 ? userName.trim() : 'Quản trị viên';
  const userMonogram =
    Array.from(resolvedUserName)[0]?.toLocaleUpperCase('vi-VN') || 'A';

  const isBusy = Boolean(busy || refreshPending);
  const showGlobalRefresh = GLOBAL_REFRESH_PAGES.has(page);
  const effectiveError =
    error && error.trim().length > 0 ? error.trim() : refreshError.trim();
  const effectiveMessage =
    message && message.trim().length > 0 ? message.trim() : '';

  const handleRefresh = useCallback(async () => {
    if (busy || refreshPending) {
      return;
    }
    setRefreshPending(true);
    setRefreshError('');
    try {
      await Promise.resolve(onRefresh());
    } catch (caughtError: unknown) {
      const errorText =
        caughtError instanceof Error && caughtError.message.trim().length > 0
          ? caughtError.message.trim()
          : 'Không thể làm mới dữ liệu quản trị. Vui lòng thử lại.';
      if (activePageRef.current === page) setRefreshError(errorText);
    } finally {
      setRefreshPending(false);
    }
  }, [busy, refreshPending, onRefresh, page]);

  const handleNavLinkClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, targetPage: AdminPage) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      event.preventDefault();
      if (mobileNavOpen) {
        setMobileNavOpen(false);
      }
      onNavigate(targetPage);
    },
    [mobileNavOpen, onNavigate],
  );

  const handleJumpConfig = useCallback(
    (kind: string) => {
      if (mobileNavOpen) setMobileNavOpen(false);
      dispatchConfigJump(kind);
      onNavigate('system-config');
    },
    [mobileNavOpen, onNavigate],
  );

  const handleJumpGateways = useCallback(() => {
    if (mobileNavOpen) setMobileNavOpen(false);
    onNavigate('plans');
    window.setTimeout(() => {
      document.getElementById('admin-billing-gateways-panel')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 100);
  }, [mobileNavOpen, onNavigate]);

  const handleToggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  return (
    <div
      className={[
        'bt-admin-shell',
        'bt-metronic-admin',
        'bt-v95-demo10',
        theme === 'dark' ? 'dark' : '',
        sidebarCollapsed ? 'bt-admin-shell--collapsed' : '',
        mobileNavOpen ? 'bt-admin-shell--mobile-open' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-admin-shell="true"
      data-theme={theme}
      data-admin-active-page={page}
    >
      {mobileNavOpen && (
        <div
          className="bt-admin-backdrop"
          onClick={() => closeMobileNav(true)}
          aria-hidden="true"
        />
      )}

      {/* Metronic v9.5.0 Demo 10 Mobile Header (#header) */}
      <header
        className="bt-v95-mobile-header"
        inert={mobileNavOpen ? true : undefined}
        aria-hidden={mobileNavOpen ? 'true' : undefined}
      >
        <div className="bt-v95-mobile-brand">
          <img
            src="/admin-v95/media/app/mini-logo-circle-success.svg"
            width={32}
            height={32}
            alt=""
            aria-hidden="true"
          />
          <span className="bt-v95-mobile-brand-title">BrandTracker Admin</span>
        </div>

        <div className="bt-v95-mobile-actions">
          {showGlobalRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isBusy}
              aria-label="Làm mới dữ liệu trang hiện tại"
              className="bt-v95-mobile-btn"
            >
              <IconRefresh size={15} className={isBusy ? 'bt-admin-icon-spin' : undefined} />
            </button>
          )}
          <button
            type="button"
            onClick={onTheme}
            aria-label={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
            className="bt-v95-mobile-btn"
          >
            {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
          </button>
          <button
            ref={mobileMenuTriggerRef}
            type="button"
            className="bt-admin-mobile-trigger bt-v95-mobile-drawer-btn"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-expanded={mobileNavOpen}
            aria-controls="bt-admin-sidebar"
            aria-label={
              mobileNavOpen
                ? 'Đóng điều hướng quản trị'
                : 'Mở điều hướng quản trị'
            }
          >
            <IconList size={18} aria-hidden="true" />
            <span className="bt-admin-mobile-trigger-label">Danh mục</span>
          </button>
        </div>
      </header>

      {/* Metronic v9.5.0 Demo 10 Dark Obsidian Sidebar (#sidebar) */}
      <aside
        id="bt-admin-sidebar"
        ref={sidebarRef}
        className="bt-admin-sidebar bt-v95-sidebar"
        aria-label="Điều hướng quản trị BrandTracker"
        aria-modal={mobileNavOpen ? 'true' : undefined}
        role={mobileNavOpen ? 'dialog' : undefined}
      >
        <div className="bt-v95-sidebar-header" id="sidebar_header">
          <div className="bt-v95-sidebar-brand-row">
            <a
              href="/admin"
              className="bt-v95-logo-link"
              aria-label="BrandTracker Quản trị hệ thống"
              onClick={(e) => handleNavLinkClick(e, 'overview')}
            >
              <img
                src="/admin-v95/media/app/mini-logo-circle-success.svg"
                width={34}
                height={34}
                alt=""
              />
            </a>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="bt-v95-portal-switcher"
                  aria-label="Chuyển đổi phân hệ Quản trị BrandTracker"
                >
                  <span className="bt-v95-portal-copy">
                    <strong className="bt-v95-portal-name">BrandTracker</strong>
                    <span className="bt-v95-portal-tag">Metronic 9.5</span>
                  </span>
                  <span className="bt-v95-portal-arrows" aria-hidden="true">
                    <IconChevronUp size={11} />
                    <IconChevronDown size={11} />
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className={`bt-admin-portal bt-admin-user-menu ${theme === 'dark' ? 'dark' : ''}`}
                data-theme={theme}
              >
                <DropdownMenuLabel className="bt-admin-user-menu-header">
                  <span className="bt-admin-user-menu-title">Phân hệ điều hành</span>
                  <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary">Demo 10</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => onNavigate('overview')}>
                    <IconHome size={15} />
                    <span>Tổng quan hệ thống</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('aws-service-hub')}>
                    <IconCpu size={15} />
                    <span>Kiến trúc AWS &amp; Công tắc Dịch vụ</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('ui-feature-catalog')}>
                    <IconList size={15} />
                    <span>Phân loại &amp; Ẩn/Hiện Tính năng</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('site-identity')}>
                    <IconFileText size={15} />
                    <span>Nội dung &amp; Banner Web (CMS)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('commercial-policy')}>
                    <IconSettings size={15} />
                    <span>Chính sách Đăng ký &amp; Quota</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onNavigate('collection')}>
                    <IconDatabase size={15} />
                    <span>Thu thập, Nguồn &amp; Kho Cookie</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={handleJumpGateways}>
                    <IconWallet size={15} />
                    <span>Cổng VietQR SePay &amp; VNPay</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onWorkspace}>
                  <IconBuildingSkyscraper size={15} />
                  <span>Về Không gian Thương hiệu ↗</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="bt-admin-sidebar-header-actions">
              <button
                type="button"
                className="bt-admin-collapse-btn"
                onClick={handleToggleDesktopSidebar}
                aria-label={
                  sidebarCollapsed
                    ? 'Mở rộng thanh điều hướng'
                    : 'Thu gọn thanh điều hướng'
                }
                aria-expanded={!sidebarCollapsed}
                aria-controls="bt-admin-sidebar"
              >
                {sidebarCollapsed ? (
                  <IconLayoutSidebarLeftExpand size={15} />
                ) : (
                  <IconLayoutSidebarLeftCollapse size={15} />
                )}
              </button>

              <button
                type="button"
                className="bt-admin-mobile-close-btn"
                onClick={() => closeMobileNav(true)}
                aria-label="Đóng menu điều hướng"
              >
                <IconX size={18} />
              </button>
            </div>
          </div>

          <div className="bt-v95-sidebar-quick-row">
            <button
              type="button"
              className="bt-v95-quick-cta"
              onClick={() => handleJumpConfig('site-identity')}
              title="Cấu hình thông số & chỉnh sửa nội dung hệ thống"
            >
              <IconPlus size={15} aria-hidden="true" />
              <span className="bt-v95-quick-cta-text">Cấu hình &amp; CMS</span>
            </button>
          </div>

          <div className="bt-admin-sidebar-search">
            <form
              role="search"
              autoComplete="off"
              onSubmit={(e) => e.preventDefault()}
              className="bt-metronic-admin-search"
            >
              <IconSearch size={15} aria-hidden="true" />
              <input
                id="bt-admin-nav-filter"
                name="bt_admin_nav_filter"
                type="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={navQuery}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  setNavQuery(event.target.value);
                  if (sidebarCollapsed && event.target.value.trim().length > 0) {
                    setSidebarCollapsed(false);
                  }
                }}
                placeholder="Tìm phân hệ quản trị..."
                aria-label="Tìm mục điều hướng quản trị"
                className="bt-admin-nav-search-input"
              />
              {navQuery.length > 0 && (
                <button
                  type="button"
                  className="bt-admin-search-clear-btn"
                  onClick={() => setNavQuery('')}
                  aria-label="Xóa từ khóa tìm điều hướng"
                >
                  <IconX size={14} aria-hidden="true" />
                </button>
              )}
            </form>
          </div>
        </div>

        <nav className="bt-admin-nav" id="sidebar_menu" aria-label="Danh mục phân hệ quản trị">
          {filteredGroups.length > 0 ? (
            filteredGroups.map((group) => (
              <div
                key={group.id}
                className="bt-admin-nav-group"
                role="group"
                aria-labelledby={`bt-nav-group-${group.id}`}
              >
                <div
                  id={`bt-nav-group-${group.id}`}
                  className="bt-admin-nav-group-label"
                >
                  <span>{group.label}</span>
                </div>
                <ul className="bt-admin-nav-list">
                  {group.items.map((item) => {
                    const ItemIcon = item.icon;
                    const isActive = page === item.id;
                    return (
                      <li key={item.id} className="bt-admin-nav-item">
                        <a
                          href={item.href}
                          className={`bt-admin-nav-link ${isActive ? 'is-active' : ''}`}
                          aria-current={isActive ? 'page' : undefined}
                          title={sidebarCollapsed ? item.label : undefined}
                          onClick={(event) => handleNavLinkClick(event, item.id)}
                        >
                          <span className="bt-admin-nav-icon" aria-hidden="true">
                            <i className={`ki-filled ${item.kiClass} bt-v95-ki`} />
                            <ItemIcon size={16} className="bt-v95-fallback-svg" />
                          </span>
                          <span className="bt-admin-nav-text">{item.label}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          ) : (
            <div className="p-3 rounded-lg bg-[#1b1d28] text-xs text-slate-300" role="status">
              <p>Không tìm thấy mục khớp với &ldquo;{navQuery.trim()}&rdquo;.</p>
              <button
                type="button"
                className="mt-2 px-2.5 py-1 rounded bg-[#262938] text-white font-medium cursor-pointer"
                onClick={() => setNavQuery('')}
              >
                Xóa tìm kiếm
              </button>
            </div>
          )}

          {!normalizedNavQuery && (
            <div
              className="bt-admin-nav-group bt-v95-outline-group"
              role="group"
              aria-label="Lối tắt cấu hình nhanh"
            >
              <div className="bt-admin-nav-group-label">
                <span>Lối tắt cấu hình</span>
              </div>
              <ul className="bt-admin-nav-list">
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Amazon Bedrock & Kết nối AI' : undefined}
                    onClick={() => handleJumpConfig('providers')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconCpu size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Amazon Bedrock &amp; AI</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Phễu 5 tầng Pre-AI & ONNX' : undefined}
                    onClick={() => handleJumpConfig('pipeline')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconSparkles size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Phễu 5 tầng Pre-AI</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Cổng OAuth Google & GitHub' : undefined}
                    onClick={() => handleJumpConfig('oauth-gateways')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconShield size={13} />
                    </span>
                    <span className="bt-admin-nav-text">OAuth Google &amp; GitHub</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Nội dung Trang chủ & Banner' : undefined}
                    onClick={() => handleJumpConfig('landing-content')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconFileText size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Nội dung Trang chủ</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Chính sách Đăng ký & Hạn mức' : undefined}
                    onClick={() => handleJumpConfig('commercial-policy')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconSettings size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Đăng ký &amp; Hạn mức</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Phân loại & Ẩn/Hiện Tính năng (Core / Advanced)' : undefined}
                    onClick={() => handleJumpConfig('ui-feature-catalog')}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconTag size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Phân loại Tính năng</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Cổng VietQR SePay & VNPay' : undefined}
                    onClick={handleJumpGateways}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconWallet size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Cổng VietQR &amp; VNPay</span>
                  </button>
                </li>
                <li className="bt-admin-nav-item">
                  <button
                    type="button"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Thu thập, Nguồn & Cookie' : undefined}
                    onClick={() => {
                      if (mobileNavOpen) setMobileNavOpen(false);
                      onNavigate('collection');
                    }}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconDatabase size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Thu thập &amp; Kho Cookie</span>
                  </button>
                </li>
              </ul>
            </div>
          )}
        </nav>

        <div className="bt-admin-sidebar-footer bt-v95-sidebar-footer" id="sidebar_footer">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="bt-admin-user-trigger bt-v95-user-btn">
                <span className="bt-v95-avatar-circle" aria-hidden="true">
                  {userMonogram}
                </span>
                <span className="bt-v95-user-meta">
                  <span className="bt-admin-user-name">{resolvedUserName}</span>
                  <span className="bt-v95-user-role">Quản trị viên</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              side="top"
              className={`bt-admin-portal bt-admin-user-menu ${theme === 'dark' ? 'dark' : ''}`}
              data-theme={theme}
            >
              <DropdownMenuLabel className="bt-admin-user-menu-header">
                <span className="bt-admin-user-menu-title">{resolvedUserName}</span>
                <span className="kt-badge kt-badge-xs kt-badge-outline kt-badge-primary">
                  Quản trị viên
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={onAccount}>
                  <IconUser size={15} />
                  <span>Tài khoản &amp; bảo mật</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onWorkspace}>
                  <IconBuildingSkyscraper size={15} />
                  <span>Không gian Thương hiệu</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onTheme}>
                  {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
                  <span>{theme === 'dark' ? 'Giao diện: Sáng' : 'Giao diện: Tối'}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="bt-v95-footer-icons">
            <button
              type="button"
              onClick={onTheme}
              aria-label={
                theme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
              }
              title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="bt-v95-rail-icon-btn"
            >
              {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
            </button>
            <button
              type="button"
              onClick={onWorkspace}
              aria-label="Về Không gian Thương hiệu"
              title="Về Không gian Thương hiệu"
              className="bt-v95-rail-icon-btn"
            >
              <IconExitRight size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Metronic v9.5.0 Demo 10 Inset Rounded Main Panel (demo10/index.html:2905) */}
      <div
        className="bt-admin-main-wrapper bt-v95-inset-frame"
        inert={mobileNavOpen ? true : undefined}
        aria-hidden={mobileNavOpen ? 'true' : undefined}
      >
        <div className="bt-admin-main" id="bt-admin-main-content">
          {/* Metronic v9.5.0 Demo 10 #toolbar */}
          <div
            className="flex flex-wrap items-center lg:items-end justify-between gap-4 pb-3.5 border-b border-border"
            id="toolbar"
          >
            <div className="flex flex-col justify-center gap-1 min-w-0">
              <div className="flex items-center gap-2.5">
                {sidebarCollapsed && (
                  <button
                    type="button"
                    className="kt-btn kt-btn-sm kt-btn-icon kt-btn-outline"
                    onClick={() => setSidebarCollapsed(false)}
                    aria-label="Mở rộng thanh điều hướng"
                    aria-expanded={!sidebarCollapsed}
                    aria-controls="bt-admin-sidebar"
                  >
                    <IconLayoutSidebarLeftExpand size={15} />
                  </button>
                )}
                <h1
                  id="bt-admin-page-heading"
                  ref={headingRef}
                  tabIndex={-1}
                  className="text-2xl font-bold leading-tight tracking-tight text-mono outline-none"
                >
                  {resolvedPageTitle}
                </h1>
              </div>

              <nav aria-label="Đường dẫn phân hệ">
                <ol className="flex items-center flex-wrap gap-1.5 text-xs font-normal text-muted-foreground">
                  <li>
                    <a
                      href="/admin"
                      className="text-secondary-foreground hover:text-primary font-medium"
                      onClick={(e) => handleNavLinkClick(e, 'overview')}
                    >
                      Quản trị
                    </a>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li>{currentNavItem.groupLabel}</li>
                  <li aria-hidden="true">/</li>
                  <li aria-current="page" className="text-mono font-semibold">
                    {currentNavItem.label}
                  </li>
                </ol>
              </nav>

              {resolvedPageDescription && (
                <p className="text-xs text-secondary-foreground mt-0.5">{resolvedPageDescription}</p>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2.5">
              {isBusy && (
                <span
                  data-slot="badge"
                  className="kt-badge kt-badge-outline kt-badge-primary"
                  role="status"
                  aria-live="polite"
                >
                  <span className="kt-badge-dot" aria-hidden="true" />
                  <span>Đang xử lý...</span>
                </span>
              )}

              {showGlobalRefresh && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isBusy}
                  aria-label="Làm mới dữ liệu trang hiện tại"
                  title={isBusy ? 'Đang tải lại dữ liệu...' : 'Làm mới dữ liệu trang hiện tại'}
                  className="kt-btn kt-btn-icon kt-btn-outline bg-background"
                >
                  <IconRefresh
                    size={15}
                    aria-hidden="true"
                    className={isBusy ? 'bt-admin-icon-spin' : undefined}
                  />
                </button>
              )}

              {page !== 'system-config' && (
                <button
                  type="button"
                  onClick={() => onNavigate('system-config')}
                  className="kt-btn kt-btn-outline bg-background bt-v95-hide-sm"
                >
                  <IconSettings size={14} />
                  <span>Thông số &amp; CMS</span>
                </button>
              )}

              <button
                type="button"
                onClick={onWorkspace}
                className="kt-btn kt-btn-mono"
              >
                <IconBuildingSkyscraper size={14} />
                <span>Không gian Thương hiệu</span>
              </button>
            </div>
          </div>

          {/* Inline Status & Error Callout Cards */}
          {(effectiveError || effectiveMessage) && (
            <div className="grid gap-3">
              {effectiveError && (
                <div
                  className="kt-card border-destructive/40 bg-red-50/70 dark:bg-red-950/30"
                  role="alert"
                >
                  <div className="kt-card-content py-3 px-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm font-medium text-red-800 dark:text-red-200">
                      <IconAlertTriangle size={16} aria-hidden="true" className="shrink-0" />
                      <span>{effectiveError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={isBusy}
                      className="kt-btn kt-btn-sm kt-btn-outline bg-background"
                    >
                      <IconRefresh size={13} />
                      <span>Thử lại</span>
                    </button>
                  </div>
                </div>
              )}

              {effectiveMessage && (
                <div
                  className="kt-card border-green-500/40 bg-green-50/70 dark:bg-green-950/30"
                  role="status"
                  aria-live="polite"
                >
                  <div className="kt-card-content py-3 px-4 flex items-center gap-2.5 text-sm font-medium text-green-800 dark:text-green-200">
                    <IconCircleCheck size={16} aria-hidden="true" className="shrink-0" />
                    <span>{effectiveMessage}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Persistent module slots for all 12 Admin pages */}
          <div className="flex-1 min-w-0">
            {ALL_ADMIN_PAGES.map((pageId) => {
              const isPageActive = page === pageId;
              return (
                <section
                  key={pageId}
                  data-admin-page={pageId}
                  hidden={!isPageActive}
                  aria-hidden={!isPageActive ? 'true' : undefined}
                  aria-labelledby="bt-admin-page-heading"
                  className={`min-w-0 ${isPageActive ? 'bt-v95-fade-in' : ''}`}
                >
                  {pageId === 'widgets' ? (
                    <AdminTemplateShowcase onNavigate={onNavigate} />
                  ) : null}
                  <div data-admin-slot={pageId} className="grid gap-5 lg:gap-6 min-w-0" />
                </section>
              );
            })}
          </div>

          {/* Metronic v9.5.0 Demo 10 Footer (demo10/index.html footer.footer) */}
          <footer className="footer pt-4 mt-auto border-t border-border">
            <div className="flex flex-col md:flex-row justify-center md:justify-between items-center gap-3 py-2">
              <div className="flex order-2 md:order-1 gap-2 font-normal text-sm">
                <span className="text-muted-foreground">2026 &copy;</span>
                <span className="text-secondary-foreground font-semibold">
                  BrandTracker Admin Console
                </span>
                <span className="text-muted-foreground">· Metronic v9.5.0 Demo 10</span>
              </div>
              <nav className="flex order-1 md:order-2 gap-4 font-normal text-sm text-secondary-foreground">
                <a
                  className="hover:text-primary"
                  href="/admin"
                  onClick={(e) => handleNavLinkClick(e, 'overview')}
                >
                  Tổng quan
                </a>
                <a
                  className="hover:text-primary"
                  href="/admin/system-config"
                  onClick={(e) => handleNavLinkClick(e, 'system-config')}
                >
                  Thông số &amp; CMS
                </a>
                <a
                  className="hover:text-primary"
                  href="/admin/collection"
                  onClick={(e) => handleNavLinkClick(e, 'collection')}
                >
                  Thu thập &amp; Cookie
                </a>
                <a
                  className="hover:text-primary"
                  href="/admin/plans"
                  onClick={(e) => handleNavLinkClick(e, 'plans')}
                >
                  Gói &amp; Thanh toán
                </a>
                <a
                  className="hover:text-primary"
                  href="/admin/audit"
                  onClick={(e) => handleNavLinkClick(e, 'audit')}
                >
                  Nhật ký quản trị
                </a>
              </nav>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
