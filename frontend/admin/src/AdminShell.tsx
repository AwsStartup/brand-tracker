import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Avatar,
  Badge,
  Button,
  Dropdown,
  IconAlertTriangle,
  IconBuildingSkyscraper,
  IconChartBar,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconCpu,
  IconCreditCard,
  IconDatabase,
  IconExternalLink,
  IconFileText,
  IconHome,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconList,
  IconMail,
  IconMoon,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconShield,
  IconShoppingBag,
  IconSparkles,
  IconSun,
  IconTag,
  IconUser,
  IconUsers,
  IconX,
  IconButton,
  LightButton,
  SearchInput,
  Tag,
  ThemeProvider,
  Tooltip,
} from 'twenty-ui';
import type { AdminPage, AdminShellProps } from './contracts';
import './admin-theme.css';
import './admin-modules.css';

interface NavItemConfig {
  id: AdminPage;
  label: string;
  href: string;
  groupId: string;
  groupLabel: string;
  keywords: string;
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
    label: 'Tổng quan',
    items: [
      {
        id: 'overview',
        label: 'Tổng quan',
        href: '/admin',
        groupId: 'overview',
        groupLabel: 'Tổng quan',
        keywords: 'tong quan overview dashboard kpi chi so he thong',
        icon: IconHome,
      },
    ],
  },
  {
    id: 'commercial',
    label: 'Kinh doanh',
    items: [
      {
        id: 'customers',
        label: 'Khách hàng',
        href: '/admin/customers',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh',
        keywords: 'khach hang tai khoan user customers quyen truy cap',
        icon: IconUsers,
      },
      {
        id: 'plans',
        label: 'Gói dịch vụ & ưu đãi',
        href: '/admin/plans',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh',
        keywords: 'goi dich vu uu dai plans pricing discount ma giam gia han muc',
        icon: IconTag,
      },
      {
        id: 'orders',
        label: 'Đơn hàng',
        href: '/admin/orders',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh',
        keywords: 'don hang orders thoi han su dung mua goi',
        icon: IconShoppingBag,
      },
      {
        id: 'payments',
        label: 'Đối soát thanh toán',
        href: '/admin/payments',
        groupId: 'commercial',
        groupLabel: 'Kinh doanh',
        keywords: 'doi soat thanh toan payments sepay vnpay giao dich chuyen khoan',
        icon: IconCreditCard,
      },
    ],
  },
  {
    id: 'operations',
    label: 'Vận hành',
    items: [
      {
        id: 'system-config',
        label: 'Cấu hình dữ liệu & AI',
        href: '/admin/system-config',
        groupId: 'operations',
        groupLabel: 'Vận hành',
        keywords: 'cau hinh du lieu ai system config chinh sach policy model crawl api cookie',
        icon: IconSettings,
      },
      {
        id: 'ai-calls',
        label: 'Nhật ký AI',
        href: '/admin/ai-calls',
        groupId: 'operations',
        groupLabel: 'Vận hành',
        keywords: 'nhat ky ai provider calls llm token latency',
        icon: IconCpu,
      },
      {
        id: 'measurement',
        label: 'Đánh giá & chi phí',
        href: '/admin/measurement',
        groupId: 'operations',
        groupLabel: 'Vận hành',
        keywords: 'danh gia chi phi measurement evaluation cost chat luong',
        icon: IconChartBar,
      },
      {
        id: 'email',
        label: 'Email thông báo',
        href: '/admin/email',
        groupId: 'operations',
        groupLabel: 'Vận hành',
        keywords: 'email thong bao outbox gui thu hang doi',
        icon: IconMail,
      },
    ],
  },
  {
    id: 'governance',
    label: 'Quản trị',
    items: [
      {
        id: 'audit',
        label: 'Nhật ký quản trị',
        href: '/admin/audit',
        groupId: 'governance',
        groupLabel: 'Quản trị',
        keywords: 'nhat ky quan tri audit log lich su thao tac bao mat',
        icon: IconShield,
      },
      {
        id: 'operations',
        label: 'Mô phỏng giá gói',
        href: '/admin/operations',
        groupId: 'governance',
        groupLabel: 'Quản trị',
        keywords: 'mo phong gia goi operations unit economics chi phi biên',
        icon: IconSparkles,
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

  // T03: Call onSlotsReady exactly once after persistent module slots mount
  useEffect(() => {
    if (!slotsReadyCalledRef.current) {
      slotsReadyCalledRef.current = true;
      onSlotsReadyRef.current();
    }
  }, []);

  // Clear local refresh error when external error prop updates or page changes
  useEffect(() => {
    setRefreshError('');
  }, [page, error]);

  // T03: Move focus to page heading only after actual page navigation and without stealing from inputs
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

  // T03: Mobile modal navigation keyboard handling (Escape + focus trap) and viewport resize reset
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

  const showExternalSourcesLink = useMemo(() => {
    if (!normalizedNavQuery) {
      return true;
    }
    return normalizeVietnamese(
      'Nguồn & thu thập sources crawl thu thap du lieu',
    ).includes(normalizedNavQuery);
  }, [normalizedNavQuery]);

  const currentNavItem =
    NAV_ITEM_BY_ID.get(page) ?? NAV_GROUPS[0].items[0];
  const resolvedPageTitle =
    title && title.trim().length > 0 ? title.trim() : currentNavItem.label;
  const resolvedPageDescription =
    description && description.trim().length > 0 ? description.trim() : '';
  const resolvedUserName =
    userName && userName.trim().length > 0 ? userName.trim() : 'Quản trị viên';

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

  const handleToggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  return (
    <ThemeProvider
      colorScheme={theme === 'dark' ? 'dark' : 'light'}
      applyToRoot={false}
    >
      <div
        className={[
          'bt-admin-shell',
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

        {/* Sidebar Navigation (232px desktop, modal drawer on mobile) */}
        <aside
          id="bt-admin-sidebar"
          ref={sidebarRef}
          className="bt-admin-sidebar"
          aria-label="Điều hướng quản trị BrandTracker"
          aria-modal={mobileNavOpen ? 'true' : undefined}
          role={mobileNavOpen ? 'dialog' : undefined}
        >
          <div className="bt-admin-sidebar-header">
            <button
              type="button"
              className="bt-admin-workspace-switch"
              onClick={onWorkspace}
              title="Chuyển sang Không gian Thương hiệu"
              aria-label="BrandTracker — Chuyển sang Không gian Thương hiệu"
            >
              <span className="bt-admin-brand-mark" aria-hidden="true">
                <IconBuildingSkyscraper size={16} />
              </span>
              <span className="bt-admin-brand-copy">
                <strong className="bt-admin-brand-name">BrandTracker</strong>
                <span className="bt-admin-brand-sub">
                  Vận hành &amp; Quản trị B2B
                </span>
              </span>
              <IconChevronRight
                size={14}
                className="bt-admin-brand-chevron"
                aria-hidden="true"
              />
            </button>

            <div className="bt-admin-sidebar-header-actions">
              <Tooltip
                content={
                  sidebarCollapsed
                    ? 'Mở rộng thanh điều hướng'
                    : 'Thu gọn thanh điều hướng'
                }
              >
                <IconButton
                  size="sm"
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
                    <IconLayoutSidebarLeftExpand size={16} />
                  ) : (
                    <IconLayoutSidebarLeftCollapse size={16} />
                  )}
                </IconButton>
              </Tooltip>

              <IconButton
                size="sm"
                variant="ghost"
                className="bt-admin-mobile-close-btn"
                onClick={() => closeMobileNav(true)}
                aria-label="Đóng menu điều hướng"
              >
                <IconX size={18} />
              </IconButton>
            </div>
          </div>

          <div className="bt-admin-sidebar-search">
            <SearchInput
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
              actions={
                navQuery.length > 0 ? (
                  <button
                    type="button"
                    className="bt-admin-search-clear-btn"
                    onClick={() => setNavQuery('')}
                    aria-label="Xóa từ khóa tìm điều hướng"
                  >
                    <IconX size={14} aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </div>

          <nav
            className="bt-admin-nav"
            aria-label="Danh mục phân hệ quản trị"
          >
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
                            className={`bt-admin-nav-link ${
                              isActive ? 'is-active' : ''
                            }`}
                            aria-current={isActive ? 'page' : undefined}
                            title={sidebarCollapsed ? item.label : undefined}
                            onClick={(event) =>
                              handleNavLinkClick(event, item.id)
                            }
                          >
                            <span
                              className="bt-admin-nav-icon"
                              aria-hidden="true"
                            >
                              <ItemIcon size={16} />
                            </span>
                            <span className="bt-admin-nav-text">
                              {item.label}
                            </span>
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
                <LightButton size="sm" onClick={() => setNavQuery('')}>
                  Xóa tìm kiếm
                </LightButton>
              </div>
            )}

            {showExternalSourcesLink && (
              <div
                className="bt-admin-nav-group bt-admin-nav-group--external"
                role="group"
                aria-label="Liên kết không gian dữ liệu"
              >
                <div className="bt-admin-nav-group-label">
                  <span>Không gian liên kết</span>
                </div>
                <ul className="bt-admin-nav-list">
                  <li className="bt-admin-nav-item">
                    <a
                      href="/#sources"
                      className="bt-admin-nav-link bt-admin-nav-link--external"
                      title={
                        sidebarCollapsed ? 'Nguồn & thu thập' : undefined
                      }
                      onClick={() => {
                        if (mobileNavOpen) {
                          setMobileNavOpen(false);
                        }
                      }}
                    >
                      <span className="bt-admin-nav-icon" aria-hidden="true">
                        <IconDatabase size={16} />
                      </span>
                      <span className="bt-admin-nav-text">
                        Nguồn &amp; thu thập
                      </span>
                      <IconExternalLink
                        size={13}
                        className="bt-admin-nav-external-icon"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                </ul>
              </div>
            )}
          </nav>

          <div className="bt-admin-sidebar-footer">
            <button
              type="button"
              className="bt-admin-workspace-return"
              onClick={onWorkspace}
              title={
                sidebarCollapsed
                  ? 'Chuyển sang Không gian Thương hiệu'
                  : undefined
              }
            >
              <IconBuildingSkyscraper size={15} aria-hidden="true" />
              <span className="bt-admin-workspace-return-text">
                Không gian Thương hiệu
              </span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Container */}
        <div
          className="bt-admin-main-wrapper"
          inert={mobileNavOpen ? true : undefined}
          aria-hidden={mobileNavOpen ? 'true' : undefined}
        >
          {/* Compact Top Header Bar */}
          <header className="bt-admin-topbar">
            <div className="bt-admin-topbar-start">
              <button
                ref={mobileMenuTriggerRef}
                type="button"
                className="bt-admin-mobile-trigger"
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

              {sidebarCollapsed && (
                <IconButton
                  size="sm"
                  variant="ghost"
                  className="bt-admin-topbar-expand-btn"
                  onClick={() => setSidebarCollapsed(false)}
                  aria-label="Mở rộng thanh điều hướng"
                  aria-expanded={!sidebarCollapsed}
                  aria-controls="bt-admin-sidebar"
                >
                  <IconLayoutSidebarLeftExpand size={16} />
                </IconButton>
              )}

              <nav
                className="bt-admin-breadcrumb"
                aria-label="Đường dẫn phân hệ"
              >
                <ol className="bt-admin-breadcrumb-list">
                  <li className="bt-admin-breadcrumb-item">
                    <span className="bt-admin-breadcrumb-root">Quản trị</span>
                  </li>
                  <li
                    className="bt-admin-breadcrumb-sep"
                    aria-hidden="true"
                  >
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
            </div>

            <div className="bt-admin-topbar-end">
              {isBusy && (
                <div
                  className="bt-admin-busy-pill"
                  role="status"
                  aria-live="polite"
                >
                  <span
                    className="bt-admin-busy-dot"
                    aria-hidden="true"
                  />
                  <span>Đang xử lý...</span>
                </div>
              )}

              {showGlobalRefresh && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRefresh}
                  disabled={isBusy}
                  aria-label="Làm mới dữ liệu trang hiện tại"
                  className="bt-admin-refresh-btn"
                >
                  <IconRefresh
                    size={14}
                    className={
                      isBusy ? 'bt-admin-icon-spin' : undefined
                    }
                  />
                  <span>{isBusy ? 'Đang tải...' : 'Làm mới'}</span>
                </Button>
              )}

              <Tooltip
                content={
                  theme === 'dark'
                    ? 'Chuyển sang giao diện sáng'
                    : 'Chuyển sang giao diện tối'
                }
              >
                <IconButton
                  size="sm"
                  variant="ghost"
                  onClick={onTheme}
                  aria-label={
                    theme === 'dark'
                      ? 'Chuyển sang giao diện sáng'
                      : 'Chuyển sang giao diện tối'
                  }
                  className="bt-admin-theme-btn"
                >
                  {theme === 'dark' ? (
                    <IconSun size={16} />
                  ) : (
                    <IconMoon size={16} />
                  )}
                </IconButton>
              </Tooltip>

              <Dropdown.Root type="menu">
                <Dropdown.Trigger className="bt-admin-user-trigger">
                  <Avatar name={resolvedUserName} size="sm" />
                  <span className="bt-admin-user-name">
                    {resolvedUserName}
                  </span>
                  <IconChevronDown
                    size={14}
                    className="bt-admin-user-caret"
                    aria-hidden="true"
                  />
                </Dropdown.Trigger>
                <Dropdown.Content className="bt-admin-portal bt-admin-user-menu">
                  <Dropdown.Header className="bt-admin-user-menu-header">
                    <Dropdown.Title className="bt-admin-user-menu-title">
                      {resolvedUserName}
                    </Dropdown.Title>
                    <Tag color="blue" variant="solid">
                      Quản trị viên
                    </Tag>
                  </Dropdown.Header>
                  <Dropdown.Separator />
                  <Dropdown.Section>
                    <Dropdown.ActionItem onClick={onAccount}>
                      <IconUser size={15} />
                      <span>Tài khoản &amp; bảo mật</span>
                    </Dropdown.ActionItem>
                    <Dropdown.ActionItem onClick={onWorkspace}>
                      <IconBuildingSkyscraper size={15} />
                      <span>Không gian Thương hiệu</span>
                    </Dropdown.ActionItem>
                    <Dropdown.ActionItem onClick={onTheme}>
                      {theme === 'dark' ? (
                        <IconSun size={15} />
                      ) : (
                        <IconMoon size={15} />
                      )}
                      <span>
                        {theme === 'dark'
                          ? 'Giao diện: Sáng'
                          : 'Giao diện: Tối'}
                      </span>
                    </Dropdown.ActionItem>
                  </Dropdown.Section>
                </Dropdown.Content>
              </Dropdown.Root>
            </div>
          </header>

          {/* Main Content Area */}
          <div className="bt-admin-main" id="bt-admin-main-content">
            <div className="bt-admin-page-header">
              <div className="bt-admin-page-title-group">
                <h1
                  id="bt-admin-page-heading"
                  ref={headingRef}
                  tabIndex={-1}
                  className="bt-admin-page-title"
                >
                  {resolvedPageTitle}
                </h1>
                {resolvedPageDescription && (
                  <p className="bt-admin-page-description">
                    {resolvedPageDescription}
                  </p>
                )}
              </div>
            </div>

            {/* Inline Status & Error Banners (T06: hidden when absent) */}
            {(effectiveError || effectiveMessage) && (
              <div className="bt-admin-feedback-stack">
                {effectiveError && (
                  <div
                    className="bt-admin-banner bt-admin-banner--error"
                    role="alert"
                  >
                    <div className="bt-admin-banner-content">
                      <IconAlertTriangle
                        size={16}
                        className="bt-admin-banner-icon"
                        aria-hidden="true"
                      />
                      <span className="bt-admin-banner-text">
                        {effectiveError}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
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
                      <span className="bt-admin-banner-text">
                        {effectiveMessage}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* T03: Persistent module slots for all 11 pages.
                Each section[data-admin-page=ID] is hidden when page !== ID,
                and contains div[data-admin-slot=ID] with NO React children. */}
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
                    <div
                      data-admin-slot={pageId}
                      className="bt-admin-slot"
                    />
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </ThemeProvider>
  );
}
