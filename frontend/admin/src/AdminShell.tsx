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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AdminPage, AdminShellProps } from './contracts';
import './admin-theme.css';
import './admin-modules.css';
import './metronic-admin-shell.css';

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
        label: 'Thông số & Nội dung (CMS)',
        href: '/admin/system-config',
        groupId: 'operations',
        groupLabel: 'Cấu hình, Nội dung & AI',
        keywords: 'cau hinh du lieu ai system config chinh sach policy model crawl api cookie noi dung cms trang chu banner',
        kiClass: 'ki-setting-2',
        icon: IconSettings,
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
        keywords: 'thu vien widget demo 10 metronic m001 m175 giao dien',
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
        sidebarCollapsed ? 'bt-admin-shell--collapsed' : '',
        mobileNavOpen ? 'bt-admin-shell--mobile-open' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-admin-shell="true"
      data-theme={theme}
      data-admin-active-page={page}
    >
      {/* Mobile modal navigation backdrop */}
      {mobileNavOpen && (
        <div
          className="bt-admin-backdrop"
          onClick={() => closeMobileNav(true)}
          aria-hidden="true"
        />
      )}

      {/* Metronic v9.5.0 Demo 10 Mobile Header (#header, visible <= 960px, solid #13141c) */}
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
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={handleRefresh}
              disabled={isBusy}
              aria-label="Làm mới dữ liệu trang hiện tại"
              className="bt-v95-mobile-btn"
            >
              <IconRefresh size={15} className={isBusy ? 'bt-admin-icon-spin' : undefined} />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={onTheme}
            aria-label={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
            className="bt-v95-mobile-btn"
          >
            {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
          </Button>
          <Button
            ref={mobileMenuTriggerRef}
            type="button"
            variant="outline"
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
          </Button>
        </div>
      </header>

      {/* Metronic v9.5.0 Demo 10 Dark Obsidian Sidebar (#sidebar — fixed 270px #13141c) */}
      <aside
        id="bt-admin-sidebar"
        ref={sidebarRef}
        className="bt-admin-sidebar bt-v95-sidebar"
        aria-label="Điều hướng quản trị BrandTracker"
        aria-modal={mobileNavOpen ? 'true' : undefined}
        role={mobileNavOpen ? 'dialog' : undefined}
      >
        {/* Sidebar Header (demo10/index.html #sidebar_header) */}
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
                    <span className="bt-v95-portal-tag">Admin v9.5</span>
                  </span>
                  <span className="bt-v95-portal-arrows" aria-hidden="true">
                    <IconChevronUp size={11} />
                    <IconChevronDown size={11} />
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="bt-admin-portal bt-admin-user-menu">
                <DropdownMenuLabel className="bt-admin-user-menu-header">
                  <span className="bt-admin-user-menu-title">Phân hệ điều hành</span>
                  <Badge variant="primary" appearance="light">Metronic 9.5</Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => onNavigate('overview')}>
                    <IconHome size={15} />
                    <span>Tổng quan hệ thống</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('site-identity')}>
                    <IconFileText size={15} />
                    <span>Nội dung &amp; Banner Web (CMS)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleJumpConfig('commercial-policy')}>
                    <IconSettings size={15} />
                    <span>Chính sách Đăng ký &amp; Quota</span>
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
              <Button
                type="button"
                size="icon"
                mode="icon"
                variant="ghost"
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
              </Button>

              <Button
                type="button"
                size="icon"
                mode="icon"
                variant="ghost"
                className="bt-admin-mobile-close-btn"
                onClick={() => closeMobileNav(true)}
                aria-label="Đóng menu điều hướng"
              >
                <IconX size={18} />
              </Button>
            </div>
          </div>

          {/* Demo 10 Secondary Quick Action CTA + Search Box */}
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
            <div className="bt-metronic-admin-search">
              <IconSearch size={15} aria-hidden="true" />
              <Input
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
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  mode="icon"
                  className="bt-admin-search-clear-btn"
                  onClick={() => setNavQuery('')}
                  aria-label="Xóa từ khóa tìm điều hướng"
                >
                  <IconX size={14} aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Menu (demo10/index.html #sidebar_menu) */}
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
            <div className="bt-admin-nav-empty" role="status">
              <p className="bt-admin-nav-empty-text">
                Không tìm thấy mục điều hướng khớp với &ldquo;
                {navQuery.trim()}&rdquo;.
              </p>
              <Button type="button" size="sm" variant="ghost" onClick={() => setNavQuery('')}>
                Xóa tìm kiếm
              </Button>
            </div>
          )}

          {/* Metronic v9.5.0 Demo 10 Secondary "OUTLINE" Quick Config Shortcuts */}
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
                  <a
                    href="/#sources"
                    className="bt-v95-outline-link"
                    title={sidebarCollapsed ? 'Nguồn & thu thập' : undefined}
                    onClick={() => {
                      if (mobileNavOpen) setMobileNavOpen(false);
                    }}
                  >
                    <span className="bt-v95-outline-badge" aria-hidden="true">
                      <IconDatabase size={13} />
                    </span>
                    <span className="bt-admin-nav-text">Nguồn &amp; thu thập</span>
                    <IconExternalLink
                      size={12}
                      className="bt-admin-nav-external-icon"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              </ul>
            </div>
          )}
        </nav>

        {/* Sidebar Footer (demo10/index.html #sidebar_footer) */}
        <div className="bt-admin-sidebar-footer bt-v95-sidebar-footer" id="sidebar_footer">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" className="bt-admin-user-trigger bt-v95-user-btn">
                <Avatar className="size-8 bt-v95-avatar" aria-hidden="true">
                  <AvatarFallback>{userMonogram}</AvatarFallback>
                </Avatar>
                <span className="bt-v95-user-meta">
                  <span className="bt-admin-user-name">{resolvedUserName}</span>
                  <span className="bt-v95-user-role">Quản trị viên</span>
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="bt-admin-portal bt-admin-user-menu">
              <DropdownMenuLabel className="bt-admin-user-menu-header">
                <span className="bt-admin-user-menu-title">{resolvedUserName}</span>
                <Badge variant="primary" appearance="light">
                  Quản trị viên
                </Badge>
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
            <Button
              type="button"
              size="icon"
              mode="icon"
              variant="ghost"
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
            </Button>
            <Button
              type="button"
              size="icon"
              mode="icon"
              variant="ghost"
              onClick={onWorkspace}
              aria-label="Về Không gian Thương hiệu"
              title="Về Không gian Thương hiệu"
              className="bt-v95-rail-icon-btn"
            >
              <IconExitRight size={15} />
            </Button>
          </div>
        </div>
      </aside>

      {/* Metronic v9.5.0 Demo 10 Inset Rounded Main Panel (lg:rounded-l-xl bg-background border border-input) */}
      <div
        className="bt-admin-main-wrapper bt-v95-inset-frame"
        inert={mobileNavOpen ? true : undefined}
        aria-hidden={mobileNavOpen ? 'true' : undefined}
      >
        <div className="bt-admin-main" id="bt-admin-main-content">
          {/* Metronic v9.5.0 #toolbar */}
          <div className="bt-admin-page-header bt-v95-toolbar" id="toolbar">
            <div className="bt-admin-page-title-group">
              <div className="bt-v95-title-row">
                {sidebarCollapsed && (
                  <Button
                    type="button"
                    size="icon"
                    mode="icon"
                    variant="outline"
                    className="bt-admin-topbar-expand-btn"
                    onClick={() => setSidebarCollapsed(false)}
                    aria-label="Mở rộng thanh điều hướng"
                    aria-expanded={!sidebarCollapsed}
                    aria-controls="bt-admin-sidebar"
                  >
                    <IconLayoutSidebarLeftExpand size={15} />
                  </Button>
                )}
                <h1
                  id="bt-admin-page-heading"
                  ref={headingRef}
                  tabIndex={-1}
                  className="bt-admin-page-title"
                >
                  {resolvedPageTitle}
                </h1>
              </div>

              <nav className="bt-admin-breadcrumb" aria-label="Đường dẫn phân hệ">
                <ol className="bt-admin-breadcrumb-list">
                  <li className="bt-admin-breadcrumb-item">
                    <a
                      href="/admin"
                      className="bt-admin-breadcrumb-root"
                      onClick={(e) => handleNavLinkClick(e, 'overview')}
                    >
                      Quản trị
                    </a>
                  </li>
                  <li className="bt-admin-breadcrumb-sep" aria-hidden="true">
                    /
                  </li>
                  <li className="bt-admin-breadcrumb-item">
                    <span>{currentNavItem.groupLabel}</span>
                  </li>
                  <li className="bt-admin-breadcrumb-sep" aria-hidden="true">
                    /
                  </li>
                  <li
                    className="bt-admin-breadcrumb-item bt-admin-breadcrumb-item--current"
                    aria-current="page"
                  >
                    <strong>{currentNavItem.label}</strong>
                  </li>
                </ol>
              </nav>

              {resolvedPageDescription && (
                <p className="bt-admin-page-description">{resolvedPageDescription}</p>
              )}
            </div>

            <div className="bt-v95-toolbar-actions">
              {isBusy && (
                <Badge
                  className="bt-admin-busy-pill"
                  appearance="light"
                  variant="info"
                  role="status"
                  aria-live="polite"
                >
                  <span className="bt-admin-busy-dot" aria-hidden="true" />
                  <span>Đang xử lý...</span>
                </Badge>
              )}

              {showGlobalRefresh && (
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={handleRefresh}
                  disabled={isBusy}
                  aria-label="Làm mới dữ liệu trang hiện tại"
                  className="bt-admin-refresh-btn bt-v95-btn-outline"
                >
                  <IconRefresh
                    size={14}
                    className={isBusy ? 'bt-admin-icon-spin' : undefined}
                  />
                  <span>{isBusy ? 'Đang tải...' : 'Làm mới'}</span>
                </Button>
              )}

              {page !== 'system-config' && (
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => onNavigate('system-config')}
                  className="bt-v95-btn-outline bt-v95-hide-sm"
                >
                  <IconSettings size={14} />
                  <span>Thông số &amp; CMS</span>
                </Button>
              )}

              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={onWorkspace}
                className="bt-v95-btn-mono"
              >
                <IconBuildingSkyscraper size={14} />
                <span>Không gian Thương hiệu</span>
              </Button>
            </div>
          </div>

          {/* Inline Status & Error Banners */}
          {(effectiveError || effectiveMessage) && (
            <div className="bt-admin-feedback-stack">
              {effectiveError && (
                <div className="bt-admin-banner bt-admin-banner--error" role="alert">
                  <div className="bt-admin-banner-content">
                    <IconAlertTriangle
                      size={16}
                      className="bt-admin-banner-icon"
                      aria-hidden="true"
                    />
                    <span className="bt-admin-banner-text">{effectiveError}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={handleRefresh}
                    disabled={isBusy}
                    className="bt-admin-banner-retry"
                  >
                    <IconRefresh size={13} />
                    <span>Thử lại</span>
                  </Button>
                </div>
              )}

              {effectiveMessage && (
                <div
                  className="bt-admin-banner bt-admin-banner--status"
                  role="status"
                  aria-live="polite"
                >
                  <div className="bt-admin-banner-content">
                    <IconCircleCheck
                      size={16}
                      className="bt-admin-banner-icon"
                      aria-hidden="true"
                    />
                    <span className="bt-admin-banner-text">{effectiveMessage}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Persistent module slots for all 12 Admin pages */}
          <div className="bt-admin-slots-container">
            {ALL_ADMIN_PAGES.map((pageId) => {
              const isPageActive = page === pageId;
              return (
                <section
                  key={pageId}
                  data-admin-page={pageId}
                  hidden={!isPageActive}
                  aria-hidden={!isPageActive ? 'true' : undefined}
                  aria-labelledby="bt-admin-page-heading"
                  className="bt-admin-page-section"
                >
                  <div data-admin-slot={pageId} className="bt-admin-slot" />
                </section>
              );
            })}
          </div>

          {/* Metronic v9.5.0 Demo 10 Footer */}
          <footer className="bt-v95-footer">
            <div className="bt-v95-footer-copy">
              <span>2026 &copy;</span>
              <strong>BrandTracker Admin Console</strong>
              <span className="bt-v95-footer-sep">·</span>
              <span>Metronic v9.5.0 Tailwind Demo 10</span>
            </div>
            <div className="bt-v95-footer-links">
              <a href="/admin" onClick={(e) => handleNavLinkClick(e, 'overview')}>
                Tổng quan
              </a>
              <a href="/admin/system-config" onClick={(e) => handleNavLinkClick(e, 'system-config')}>
                Thông số &amp; CMS
              </a>
              <a href="/admin/plans" onClick={(e) => handleNavLinkClick(e, 'plans')}>
                Gói &amp; Thanh toán
              </a>
              <a href="/admin/audit" onClick={(e) => handleNavLinkClick(e, 'audit')}>
                Nhật ký quản trị
              </a>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
