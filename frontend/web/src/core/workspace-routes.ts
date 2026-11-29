/* One navigation home for each workflow; clean pathname URLs with full legacy #hash compatibility. */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrandTrackerRoutes = api;
})(typeof window === 'undefined' ? null : window, () => {
  'use strict';
  const definitions = {
    landing: ['landing', 'landing', 'Trang chủ', 'landing'],
    dashboard: ['dashboard', 'dashboard', 'Tổng quan thương hiệu', 'dashboard'],
    launcher: ['launcher', 'dashboard', 'Trung tâm khởi chạy', 'launcher'],
    brands: ['crm', 'brands', 'Thương hiệu', 'brands', 'brands'],
    crm: ['crm', 'cases', 'Vấn đề & hành động', 'cases', 'cases'],
    research: ['research', 'collection', 'Theo dõi thương hiệu', 'monitor'],
    collect: ['explore', 'collection', 'Thu thập phản hồi', 'collect'],
    sources: ['sources', 'collection', 'Nguồn & vận hành', 'sources'],
    audiences: ['audiences', 'collection', 'Nhóm nguồn nâng cao', 'groups'],
    conversations: ['conversations', 'feedback', 'Phản hồi đã thu thập', 'feedback'],
    thread: ['thread', 'feedback', 'Chi tiết hội thoại', 'thread'],
    explore: ['explore', 'analysis', 'Phân tích phản hồi', 'analysis'],
    graph: ['graph', 'analysis', 'Đồ thị bằng chứng', 'graph'],
    account: ['account', 'account', 'Tài khoản & thông báo', 'account'],
    pricing: ['pricing', 'account', 'Gói & hạn mức', 'pricing'],
    billing: ['billing', 'account', 'Thanh toán & Hóa đơn', 'billing'],
    admin: ['admin', 'admin', 'Tổng quan quản trị', 'admin'],
    'admin/customers': ['admin', 'admin', 'Khách hàng', 'admin-customers'],
    'admin/plans': ['admin', 'admin', 'Gói dịch vụ & ưu đãi', 'admin-plans'],
    'admin/orders': ['admin', 'admin', 'Đơn hàng', 'admin-orders'],
    'admin/payments': ['admin', 'admin', 'Đối soát thanh toán', 'admin-payments'],
    'admin/audit': ['admin', 'admin', 'Nhật ký quản trị', 'admin-audit'],
    'admin/operations': ['admin', 'admin', 'Mô phỏng giá gói', 'admin-operations'],
    'admin/system-config': ['admin', 'admin', 'Cấu hình dữ liệu & AI', 'admin-system-config'],
    'admin/collection': ['admin', 'admin', 'Thu thập, Nguồn & Kho Cookie', 'admin-collection'],
    'admin/measurement': ['admin', 'admin', 'Đánh giá & chi phí', 'admin-measurement'],
    'admin/ai-calls': ['admin', 'admin', 'Nhật ký AI', 'admin-ai-calls'],
    'admin/email': ['admin', 'admin', 'Email thông báo', 'admin-email'],
    'admin/widgets': ['admin', 'admin', 'Thư viện Widget Demo 10', 'admin-widgets']
  };

  const aliases = {
    'home': 'dashboard',
    'overview': 'dashboard',
    'widgets': 'admin/widgets',
    'admin/cloud': 'admin/system-config',
    'cases': 'crm',
    'crm/cases': 'crm',
    'crm/brands': 'brands',
    'feedback': 'conversations',
    'collection': 'research',
    'collected': 'collect',
    'collect/results': 'collect',
    'collect/sources': 'sources',
    'collect/groups': 'audiences',
    'analysis': 'explore',
    'problems': 'explore',
    'analysis/results': 'explore',
    'analysis/graph': 'graph',
    'threads': 'thread',
    'login': 'account',
    'sign-in': 'account',
    'register': 'account',
    'sign-up': 'account',
    'invoices': 'billing',
    'payments': 'billing',
    'orders': 'billing',
    'transactions': 'billing'
  };

  const primary = Object.freeze([
    {route:'brands', path:'/brands', section:'brands', title:'Thương hiệu'},
    {route:'research', path:'/research', section:'collection', title:'Theo dõi & thu thập'},
    {route:'conversations', path:'/conversations', section:'feedback', title:'Phản hồi'},
    {route:'explore', path:'/explore', section:'analysis', title:'Phân tích'},
    {route:'crm', path:'/crm', section:'cases', title:'Vấn đề & hành động'}
  ].map(Object.freeze));

  function buildInfo(route: string, extra: Record<string, any> = {}) {
    const [page, section, title, mode, crmTab] = definitions[route];
    const path = extra.path || ('/' + route);
    return {
      route,
      path,
      page,
      section,
      title,
      mode,
      ...(crmTab ? {crmTab} : {}),
      ...(page === 'admin' ? {adminPage: route.split('/')[1] || 'overview'} : {}),
      ...extra
    };
  }

  function safeParam(raw, maxLen = 180) {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const decoded = decodeURIComponent(raw);
      if (!decoded || decoded.length > maxLen || /[<>"'\r\n\0]/.test(decoded) || decoded === '__proto__' || decoded === 'constructor') return null;
      return decoded;
    } catch {
      return null;
    }
  }

  function resolve(value) {
    const raw = String(value || '');
    if (!raw || raw.includes('?') || /[<>"'\s]/.test(raw)) return buildInfo('brands');
    const cleaned = raw.replace(/^(?:#\/?|\/+)/, '').replace(/\/+$/, '');
    if (!cleaned || cleaned === 'index.html') return buildInfo('brands');

    if (Object.hasOwn(definitions, cleaned)) return buildInfo(cleaned);
    if (cleaned === 'sign-up' || cleaned === 'register') return buildInfo('account', { authView: 'signup', path: '/sign-up' });
    if (cleaned === 'sign-in' || cleaned === 'login') return buildInfo('account', { authView: 'signin', path: '/sign-in' });
    if (Object.hasOwn(aliases, cleaned)) return buildInfo(aliases[cleaned]);

    // Parameterized entity routes: /threads/:threadId, /feedback/threads/:threadId
    let m = /^(?:feedback\/)?threads\/([^/]+)$/.exec(cleaned);
    if (m) {
      const threadId = safeParam(m[1], 180);
      if (threadId && /^[a-z0-9][a-z0-9_-]*(?::[A-Za-z0-9_.-]+)?$/i.test(threadId)) {
        return buildInfo('thread', { threadId, path: '/threads/' + encodeURIComponent(threadId) });
      }
      return buildInfo('conversations');
    }

    // Parameterized CRM case route: /crm/cases/:caseId or /cases/:caseId
    m = /^(?:crm\/)?cases\/([0-9a-fA-F-]{36})$/.exec(cleaned);
    if (m) {
      return buildInfo('crm', { caseId: m[1].toLowerCase(), path: '/crm/cases/' + m[1].toLowerCase() });
    }

    // Parameterized Checkout route: /checkout/:orderId
    m = /^checkout\/([0-9a-fA-F-]{36})$/.exec(cleaned);
    if (m) {
      return buildInfo('pricing', { orderId: m[1].toLowerCase(), path: '/checkout/' + m[1].toLowerCase() });
    }

    // Parameterized Invoice route: /invoices/:orderId or /billing/:orderId
    m = /^(?:invoices|billing)\/([0-9a-fA-F-]{36})$/.exec(cleaned);
    if (m) {
      return buildInfo('billing', { orderId: m[1].toLowerCase(), path: '/invoices/' + m[1].toLowerCase() });
    }

    return buildInfo('brands');
  }

  function resolveLocation(loc) {
    if (!loc) return buildInfo('brands');
    const pathname = String(loc.pathname || '/');
    const hash = String(loc.hash || '');
    if (pathname && pathname !== '/' && pathname !== '/index.html') {
      return resolve(pathname);
    }
    if (hash && !hash.startsWith('#comment-') && hash !== '#main') {
      return resolve(hash);
    }
    return buildInfo('brands');
  }

  function href(routeOrPath, params) {
    if (routeOrPath === 'thread' && params?.threadId) {
      return '/threads/' + encodeURIComponent(params.threadId);
    }
    if (routeOrPath === 'crm' && params?.caseId) {
      return '/crm/cases/' + encodeURIComponent(params.caseId);
    }
    if (routeOrPath === 'pricing' && params?.orderId) {
      return '/checkout/' + encodeURIComponent(params.orderId);
    }
    if (routeOrPath === 'billing' && params?.orderId) {
      return '/invoices/' + encodeURIComponent(params.orderId);
    }
    const resolved = resolve(routeOrPath);
    return resolved.path;
  }

  return Object.freeze({
    resolve,
    resolveLocation,
    href,
    primary,
    routes: Object.freeze(Object.keys(definitions))
  });
});
