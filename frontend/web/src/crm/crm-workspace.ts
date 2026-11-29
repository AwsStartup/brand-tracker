/**
 * BrandTracker CRM Workspace — Native Issue-Focused CRM
 * Repaired implementation covering items 1–8 in brandtracker-crm-gemini-repair-02.vi.md.
 * Vanilla JS, IIFE scoped, professional restrained line icons, zero browser alert(),
 * robust actor lifecycle, detail race guards, 409 draft recovery, and idempotent note retries.
 */
(() => {
  'use strict';

  // --- Constants & Enums ---
  const STORAGE_VIEW_KEY = 'bt_crm_view_mode';
  const STORAGE_TAB_KEY = 'bt_crm_active_tab';

  const STAGES = {
    New: { label: 'Mới', symbol: '●', class: 'crm-stage-new' },
    InProgress: { label: 'Đang xử lý', symbol: '◐', class: 'crm-stage-inprogress' },
    Waiting: { label: 'Chờ phản hồi', symbol: '◷', class: 'crm-stage-waiting' },
    Resolved: { label: 'Đã giải quyết', symbol: '✓', class: 'crm-stage-resolved' }
  };

  const PRIORITIES = {
    Low: { label: 'Thấp', symbol: '↓', class: 'crm-priority-low' },
    Normal: { label: 'Bình thường', symbol: '→', class: 'crm-priority-normal' },
    High: { label: 'Cao', symbol: '↑', class: 'crm-priority-high' },
    Critical: { label: 'Khẩn cấp', symbol: '▲', class: 'crm-priority-critical' }
  };

  const BRAND_KINDS = {
    Business: { label: 'Doanh nghiệp', icon: 'building', class: 'crm-kind-business' },
    Product: { label: 'Sản phẩm', icon: 'box', class: 'crm-kind-product' },
    PublicPerson: { label: 'Cá nhân công chúng', icon: 'user', class: 'crm-kind-person' }
  };

  const ACTION_STATUSES = {
    Todo: { label: 'Cần làm', symbol: '○', class: 'crm-action-todo' },
    InProgress: { label: 'Đang làm', symbol: '◐', class: 'crm-action-inprogress' },
    InReview: { label: 'Chờ duyệt', symbol: '◈', class: 'crm-action-inreview' },
    Done: { label: 'Hoàn thành', symbol: '✓', class: 'crm-action-done' }
  };

  const ACTIVITY_KINDS = {
    Note: 'Ghi chú nội bộ',
    Comment: 'Thảo luận nhóm',
    BrandCaseCreated: 'Tạo hồ sơ vấn đề',
    CaseUpdated: 'Cập nhật vấn đề',
    CaseAssigned: 'Phân công vấn đề',
    StageChanged: 'Thay đổi giai đoạn',
    CaseResolved: 'Giải quyết vấn đề',
    CaseReopened: 'Mở lại vấn đề',
    ActionCreated: 'Thêm hành động',
    ActionUpdated: 'Cập nhật hành động',
    ActionAssigned: 'Giao đầu việc',
    ActionInReview: 'Gửi chờ duyệt',
    ActionDone: 'Hoàn thành hành động',
    EvidenceAdded: 'Thêm bằng chứng',
    EvidenceUpdated: 'Cập nhật bằng chứng'
  };

  // --- State & Lifecycle Guards ---
  let isMounted = false;
  let currentActorId = null;
  let actorInitialized = false;
  let currentFetchGen = 0;
  let detailFetchGen = 0;
  let lastMountTime = 0;
  let searchDebounceTimer = null;
  let previouslyFocusedElement = null;

  // Item 7: Stable note draft operation tracker across retries
  let activeNoteDraft = {
    caseId: null,
    body: '',
    actionId: '',
    mentions: [],
    operationId: null
  };

  const state = {
    activeTab: 'cases', // 'cases' | 'brands'
    viewMode: 'table', // 'table' | 'board' | 'tasks'
    swimlane: 'none', // 'none' | 'assignee' | 'brand' | 'priority'
    filters: {
      q: '',
      brandId: '',
      stage: '',
      priority: '',
      assignee: '',
      sort: 'updated_desc',
      offset: 0,
      limit: 25
    },
    brands: [],
    brandSegment: 'all',
    brandQuery: '',
    cases: [],
    totalCases: null,
    tasks: [],
    totalTasks: 0,
    members: [],
    actorPermissions: [],
    workspaceName: '',
    summary: null,
    selectedCaseId: null,
    selectedCaseDetail: null,
    inspectorTab: 'overview', // 'overview' | 'actions' | 'evidence' | 'activity'
    loading: false,
    casesError: null,
    brandsError: null,
    authError: false
  };

  // --- Inline SVG Icon System (Item 8) ---
  function iconSvg(name, size = 14) {
    const svgs = {
      search: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`,
      refresh: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"></path><path d="M1 20v-6h6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>`,
      plus: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
      table: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="3" y1="15" x2="21" y2="15"></line><line x1="9" y1="3" x2="9" y2="21"></line></svg>`,
      board: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line><line x1="15" y1="3" x2="15" y2="21"></line></svg>`,
      folder: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`,
      building: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"></rect><line x1="9" y1="6" x2="9.01" y2="6"></line><line x1="15" y1="6" x2="15.01" y2="6"></line><line x1="9" y1="10" x2="9.01" y2="10"></line><line x1="15" y1="10" x2="15.01" y2="10"></line><line x1="9" y1="14" x2="9.01" y2="14"></line><line x1="15" y1="14" x2="15.01" y2="14"></line><line x1="9" y1="18" x2="15" y2="18"></line></svg>`,
      box: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>`,
      user: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`,
      link: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>`,
      external: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>`,
      evidence: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`,
      clock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
      check: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
      alert: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
      pencil: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
      trash: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
      expand: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`,
      more: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></svg>`,
      close: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
    };
    const t = document.createElement('template');
    t.innerHTML = (svgs[name] || svgs.alert).trim();
    const span = document.createElement('span');
    span.className = 'crm-icon-svg';
    span.appendChild(t.content.firstChild);
    return span;
  }

  // --- Security & DOM Helpers ---
  function el(tag, attrs = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (val == null) continue;
      if (key === 'className') {
        element.className = val;
      } else if (key === 'htmlFor') {
        element.htmlFor = String(val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        element.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dKey, dVal] of Object.entries(val)) {
          element.dataset[dKey] = dVal;
        }
      } else if (key === 'checked' || key === 'disabled' || key === 'selected' || key === 'required' || key === 'hidden') {
        if (val) element.setAttribute(key, '');
        element[key] = !!val;
      } else {
        element.setAttribute(key, String(val));
      }
    }
    for (const child of children) {
      if (child == null || child === false) continue;
      if (typeof child === 'string' || typeof child === 'number') {
        element.appendChild(document.createTextNode(String(child)));
      } else if (child instanceof Node) {
        element.appendChild(child);
      } else if (Array.isArray(child)) {
        for (const nested of child) {
          if (nested == null || nested === false) continue;
          if (typeof nested === 'string' || typeof nested === 'number') {
            element.appendChild(document.createTextNode(String(nested)));
          } else if (nested instanceof Node) {
            element.appendChild(nested);
          }
        }
      }
    }
    // Textarea/select initial values are properties and must be applied after options.
    if ((attrs as any)?.value != null && 'value' in element) element.value = String((attrs as any).value);
    return element;
  }

  function clearElement(element) {
    if (!element) return;
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
  }

  function generateUUID() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function sanitizeUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 2048) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  function announce(message) {
    const liveRegion = document.getElementById('crm-live-region');
    if (liveRegion) {
      liveRegion.textContent = '';
      setTimeout(() => {
        liveRegion.textContent = message;
      }, 50);
    }
  }

  // --- Dates & Timezone ---
  function getTodayVietnamString() {
    try {
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      return formatter.format(new Date()); // YYYY-MM-DD
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    } catch {
      return String(dateStr);
    }
  }

  function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return String(dateStr);
    }
  }

  function isOverdue(dueDate, stage) {
    if (!dueDate || stage === 'Resolved') return false;
    const today = getTodayVietnamString();
    return dueDate < today;
  }

  // --- Item 2: Identity & Lifecycle Management ---
  function getCurrentActorId() {
    const session = window.businessSession;
    return session?.enabled && session.user?.id ? session.user.id : null;
  }

  function clearUserData() {
    state.brands = [];
    state.brandSegment = 'all';
    state.brandQuery = '';
    state.cases = [];
    state.totalCases = null;
    state.tasks = [];
    state.totalTasks = 0;
    state.members = [];
    state.actorPermissions = [];
    state.workspaceName = '';
    state.summary = null;
    state.selectedCaseId = null;
    state.selectedCaseDetail = null;
    state.casesError = null;
    state.brandsError = null;
    state.authError = false;
    state.filters.q = '';
    state.filters.brandId = '';
    state.filters.stage = '';
    state.filters.priority = '';
    state.filters.assignee = '';
    state.filters.offset = 0;
    activeNoteDraft = { caseId: null, body: '', actionId: '', mentions: [], operationId: null };
    updateUrlCaseParam(null);
  }

  // --- Item 4: Error Message Normalizer ---
  function formatErrorMessage(err) {
    const raw = err?.message || String(err || 'Lỗi không xác định');
    if (raw.includes('401') || raw.includes('403') || raw.includes('Phiên truy cập')) {
      return {
        title: 'Phiên làm việc chưa xác thực hoặc đã hết hạn.',
        detail: raw
      };
    }
    if (raw.includes('Failed to bind') || raw.includes('HTTP 500') || raw.includes('Internal Server Error')) {
      return {
        title: 'Máy chủ phản hồi lỗi khi xử lý dữ liệu. Vui lòng thử lại.',
        detail: raw
      };
    }
    return {
      title: raw,
      detail: null
    };
  }

  // --- API Client ---
  async function apiCall(path, method = 'GET', body = undefined) {
    if (typeof window.api === 'function') {
      return await window.api(path, method, body);
    }

    const csrf = !['GET', 'HEAD'].includes(method) && typeof window.businessCsrf === 'function' ? await window.businessCsrf() : null;
    const headers = { 'Content-Type': 'application/json' };
    if (csrf) headers['X-CSRF-Token'] = csrf;

    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    if (!res.ok) {
      const problem = await res.json().catch(() => ({}));
      const reason = problem.title || problem.error || problem.message || `HTTP ${res.status}`;
      const err = new Error(reason);
      err.status = res.status;
      err.problem = problem;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  // --- Data Loading & Operations (Items 1, 3, 4) ---

  // Item 4: Do not swallow brands errors
  async function loadBrands(gen, actorId) {
    try {
      const brands = await apiCall('/api/crm/brands');
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return null;
      state.brands = Array.isArray(brands) ? brands : [];
      state.brandsError = null;
      return state.brands;
    } catch (err) {
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return null;
      state.brands = [];
      state.brandsError = formatErrorMessage(err);
      throw err;
    }
  }

  // Item 1: Omit empty q/brandId/stage/priority, always send sort/offset/limit
  async function loadCases(gen, actorId) {
    const params = new URLSearchParams({
      sort: state.filters.sort || 'updated_desc',
      offset: String(state.filters.offset || 0),
      limit: String(state.filters.limit || 25)
    });

    const q = (state.filters.q || '').trim();
    if (q) params.set('q', q);

    const brandId = (state.filters.brandId || '').trim();
    if (brandId) params.set('brandId', brandId);

    const stage = (state.filters.stage || '').trim();
    if (stage) params.set('stage', stage);

    const priority = (state.filters.priority || '').trim();
    if (priority) params.set('priority', priority);

    const assignee = (state.filters.assignee || '').trim();
    if (assignee) params.set('assignee', assignee);

    try {
      const res = await apiCall(`/api/crm/cases?${params.toString()}`);
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return null;
      state.cases = Array.isArray(res.items) ? res.items : [];
      state.totalCases = res.total ?? state.cases.length;
      state.summary = res.summary ?? state.summary;
      state.casesError = null;
      state.authError = false;
      return res;
    } catch (err) {
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return null;
      const formatted = formatErrorMessage(err);
      if (formatted.title.includes('hết hạn') || formatted.title.includes('xác thực')) {
        state.authError = true;
      }
      state.casesError = formatted;
      throw err;
    }
  }

  async function loadTasks(gen, actorId) {
    const params = new URLSearchParams();
    const q = (state.filters.q || '').trim();
    if (q) params.set('q', q);
    const brandId = (state.filters.brandId || '').trim();
    if (brandId) params.set('brandId', brandId);
    const priority = (state.filters.priority || '').trim();
    if (priority) params.set('priority', priority);
    const assignee = (state.filters.assignee || '').trim();
    if (assignee) params.set('assignee', assignee);
    try {
      const qs = params.toString();
      const res = await apiCall(`/api/crm/tasks${qs ? '?' + qs : ''}`);
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return null;
      state.tasks = Array.isArray(res?.items) ? res.items : [];
      state.totalTasks = res?.total ?? state.tasks.length;
      if (Array.isArray(res?.members)) state.members = res.members;
      if (Array.isArray(res?.actorPermissions)) state.actorPermissions = res.actorPermissions;
      if (res?.workspaceName) state.workspaceName = res.workspaceName;
      return res;
    } catch {
      return null;
    }
  }

  // Item 3: Critical detail race guard
  async function loadCaseDetail(caseId, preserveTab = false) {
    if (!isMounted || !currentActorId || currentActorId !== getCurrentActorId()) return;
    if (!caseId) {
      state.selectedCaseId = null;
      state.selectedCaseDetail = null;
      updateUrlCaseParam(null);
      renderInspector();
      return;
    }

    const isSameCase = state.selectedCaseId === caseId;
    state.selectedCaseId = caseId;
    updateUrlCaseParam(caseId);

    if (!isSameCase) {
      state.selectedCaseDetail = null; // Clear old detail immediately!
      state.inspectorTab = 'overview';
    } else if (!preserveTab) {
      state.inspectorTab = 'overview';
    }

    const detailGen = ++detailFetchGen;
    const actorId = getCurrentActorId();

    // Render loading skeleton for this new caseId without showing old case data
    renderInspector();

    try {
      const detail = await apiCall(`/api/crm/cases/${caseId}`);
      // Guards: must still be mounted, same sequence, same caseId, same actor
      if (!isMounted || detailGen !== detailFetchGen || state.selectedCaseId !== caseId || actorId !== getCurrentActorId()) {
        return;
      }
      state.selectedCaseDetail = detail;
      renderInspector();
      highlightSelectedCaseRow();
      announce(`Đã mở chi tiết vấn đề: ${detail.record?.title || ''}`);
    } catch (err) {
      if (!isMounted || detailGen !== detailFetchGen || state.selectedCaseId !== caseId || actorId !== getCurrentActorId()) {
        return;
      }
      state.selectedCaseDetail = null;
      renderInspectorError(formatErrorMessage(err));
    }
  }

  async function refreshAll(quiet = false) {
    const actorId = getCurrentActorId();
    if (!isMounted) return;
    if (actorId !== currentActorId) {
      mount();
      return;
    }
    if (!actorId) {
      state.authError = true;
      renderAll();
      return;
    }

    const gen = ++currentFetchGen;
    window.BrandTrackerReactive?.markFresh('crm');
    if (!quiet) {
      state.loading = true;
      renderAll();
    }

    try {
      await Promise.allSettled([loadBrands(gen, actorId), loadCases(gen, actorId), loadTasks(gen, actorId)]);
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return;
      state.loading = false;
      renderAll();
      if (!quiet) {
        const activeHost = state.activeTab === 'brands'
          ? document.getElementById('crm-view-brands')
          : document.getElementById('crm-view-cases');
        window.BrandTrackerSkeleton?.reveal(activeHost || document.getElementById('crm-workspace'));
      }

      const urlCaseId = getUrlCaseParam();
      const targetCaseId = state.selectedCaseId || urlCaseId;
      if (targetCaseId) {
        await loadCaseDetail(targetCaseId, true);
      }
    } catch {
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return;
      state.loading = false;
      renderAll();
    }
  }

  // --- URL Param Sync (?crmCase=<uuid>#crm) ---
  function getUrlCaseParam() {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('crmCase');
    } catch {
      return null;
    }
  }

  function updateUrlCaseParam(caseId) {
    try {
      const url = new URL(window.location.href);
      if (caseId) {
        url.searchParams.set('crmCase', caseId);
      } else {
        url.searchParams.delete('crmCase');
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore URL errors
    }
  }

  // --- Workspace DOM Setup (Item 8: Accessibility & Semantics) ---
  function ensureWorkspaceSkeleton() {
    const root = document.getElementById('crm-workspace');
    if (!root) return null;

    if (root.querySelector('.crm-container')) {
      return root;
    }

    clearElement(root);

    try {
      const savedMode = localStorage.getItem(STORAGE_VIEW_KEY);
      if (savedMode === 'board' || savedMode === 'table' || savedMode === 'tasks') {
        state.viewMode = savedMode;
      }
      const savedTab = localStorage.getItem(STORAGE_TAB_KEY);
      if (savedTab === 'brands' || savedTab === 'cases') {
        state.activeTab = savedTab;
      }
    } catch {}

    const container = el('div', { className: 'crm-container' },
      // Header (CRM-01): KPI summary strip at top + compact timestamp/action row inline below (zero wasted top bar)
      el('header', { className: 'crm-header' },
        // Summary metrics strip (CRM-01 & Item 4)
        el('div', { className: 'crm-summary-strip', id: 'crm-summary-strip' }),
        el('div', { className: 'crm-header-main' },
          el('div', { className: 'crm-title-area' },
            el('div', { className: 'crm-title-row' },
              el('h1', { className: 'crm-heading' }, 'CRM thương hiệu'),
              el('span', { className: 'crm-scope-pill' }, 'Hồ sơ của tôi')
            ),
            el('p', { className: 'crm-subtitle' }, 'Hồ sơ và xử lý vấn đề')
          ),
          el('p', { className: 'crm-asof-note', id: 'crm-asof-note' },
            iconSvg('clock', 12),
            el('span', {}, 'Đang kết nối số liệu tổng quan...')
          ),
          el('div', { className: 'crm-header-actions' },
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary bt-icon-action-btn',
              id: 'crm-refresh-btn',
              'aria-label': 'Làm mới toàn bộ dữ liệu CRM',
              title: 'Làm mới toàn bộ dữ liệu CRM',
              onClick: () => refreshAll()
            },
              iconSvg('refresh', 15)
            ),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary',
              id: 'crm-new-brand-btn',
              'aria-label': 'Tạo thương hiệu mới',
              onClick: () => openBrandDialog()
            },
              iconSvg('plus'),
              el('span', {}, 'Thương hiệu mới')
            ),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-primary',
              id: 'crm-new-case-btn',
              'aria-label': 'Tạo vấn đề mới',
              onClick: () => openCaseDialog()
            },
              iconSvg('plus'),
              el('span', {}, 'Vấn đề mới')
            )
          )
        )
      ),

      // Navigation Tabs: Cases vs Brands (Item 8: Keyboard arrow support)
      el('div', {
        className: 'crm-nav-tabs',
        role: 'tablist',
        'aria-label': 'Chế độ làm việc CRM',
        onKeydown: (e) => handleTablistKeydown(e, ['crm-tab-cases', 'crm-tab-brands'])
      },
        el('button', {
          type: 'button',
          className: `crm-nav-tab ${state.activeTab === 'cases' ? 'is-active' : ''}`,
          id: 'crm-tab-cases',
          role: 'tab',
          'aria-selected': state.activeTab === 'cases',
          'aria-controls': 'crm-view-cases',
          tabIndex: state.activeTab === 'cases' ? 0 : -1,
          onClick: () => switchMainTab('cases')
        },
          iconSvg('folder'),
          el('span', {}, 'Hồ sơ vấn đề'),
          el('span', { className: 'crm-tab-badge', id: 'crm-cases-badge' }, '—')
        ),
        el('button', {
          type: 'button',
          className: `crm-nav-tab ${state.activeTab === 'brands' ? 'is-active' : ''}`,
          id: 'crm-tab-brands',
          role: 'tab',
          'aria-selected': state.activeTab === 'brands',
          'aria-controls': 'crm-view-brands',
          tabIndex: state.activeTab === 'brands' ? 0 : -1,
          onClick: () => switchMainTab('brands')
        },
          iconSvg('building'),
          el('span', {}, 'Danh bạ thương hiệu'),
          el('span', { className: 'crm-tab-badge', id: 'crm-brands-badge' }, '—')
        )
      ),

      // Global Alert Area (Item 6: Inline feedback)
      el('div', { className: 'crm-global-alert', id: 'crm-global-alert', role: 'alert', hidden: true }),

      // Screen reader announcements
      el('div', { className: 'crm-sr-only', id: 'crm-live-region', role: 'status', 'aria-live': 'polite' }),

      // View 1: Cases View
      el('div', {
        className: 'crm-view-cases-panel',
        id: 'crm-view-cases',
        role: 'tabpanel',
        'aria-labelledby': 'crm-tab-cases',
        tabIndex: 0,
        hidden: state.activeTab !== 'cases'
      },
        // Toolbar (CRM-02)
        el('div', { className: 'crm-toolbar' },
          el('div', { className: 'crm-search-wrapper' },
            el('span', { className: 'crm-search-icon' }, iconSvg('search')),
            el('input', {
              type: 'search',
              className: 'crm-search-input',
              id: 'crm-case-search',
              name: 'bt_crm_case_search',
              autocomplete: 'off',
              'data-lpignore': 'true',
              'data-1p-ignore': 'true',
              'data-bwignore': 'true',
              'data-form-type': 'other',
              placeholder: 'Tìm theo tên vấn đề, mô tả...',
              'aria-label': 'Tìm kiếm vấn đề',
              value: state.filters.q,
              onInput: (e) => onSearchInput(e.target.value)
            })
          ),
          el('div', { className: 'crm-filter-group' },
            el('select', {
              className: 'crm-select',
              id: 'crm-filter-brand',
              'aria-label': 'Lọc theo thương hiệu',
              onChange: (e) => onFilterChange('brandId', e.target.value)
            },
              el('option', { value: '' }, 'Tất cả thương hiệu')
            ),
            el('select', {
              className: 'crm-select',
              id: 'crm-filter-stage',
              'aria-label': 'Lọc theo giai đoạn',
              value: state.filters.stage,
              onChange: (e) => onFilterChange('stage', e.target.value)
            },
              el('option', { value: '' }, 'Tất cả giai đoạn'),
              el('option', { value: 'New' }, '● Mới'),
              el('option', { value: 'InProgress' }, '◐ Đang xử lý'),
              el('option', { value: 'Waiting' }, '◷ Chờ phản hồi'),
              el('option', { value: 'Resolved' }, '✓ Đã giải quyết')
            ),
            el('select', {
              className: 'crm-select',
              id: 'crm-filter-priority',
              'aria-label': 'Lọc theo mức độ',
              value: state.filters.priority,
              onChange: (e) => onFilterChange('priority', e.target.value)
            },
              el('option', { value: '' }, 'Tất cả mức độ'),
              el('option', { value: 'Low' }, '↓ Thấp'),
              el('option', { value: 'Normal' }, '→ Bình thường'),
              el('option', { value: 'High' }, '↑ Cao'),
              el('option', { value: 'Critical' }, '▲ Khẩn cấp')
            ),
            el('select', {
              className: 'crm-select',
              id: 'crm-filter-sort',
              'aria-label': 'Sắp xếp danh sách vấn đề',
              value: state.filters.sort,
              onChange: (e) => onFilterChange('sort', e.target.value)
            },
              el('option', { value: 'updated_desc' }, 'Mới cập nhật'),
              el('option', { value: 'created_desc' }, 'Mới tạo'),
              el('option', { value: 'due_asc' }, 'Hạn gần nhất')
            ),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary crm-btn-sm',
              id: 'crm-filter-reset',
              hidden: !isFilterActive(),
              onClick: resetFilters
            }, 'Xóa bộ lọc')
          ),
          el('div', { className: 'crm-view-switcher', role: 'radiogroup', 'aria-label': 'Chế độ xem' },
            el('button', {
              type: 'button',
              className: `crm-view-btn ${state.viewMode === 'table' ? 'is-active' : ''}`,
              id: 'crm-toggle-table',
              role: 'radio',
              'aria-checked': state.viewMode === 'table',
              title: 'Xem dạng bảng',
              onClick: () => switchViewMode('table')
            },
              iconSvg('table'),
              el('span', {}, 'Bảng')
            ),
            el('button', {
              type: 'button',
              className: `crm-view-btn ${state.viewMode === 'board' ? 'is-active' : ''}`,
              id: 'crm-toggle-board',
              role: 'radio',
              'aria-checked': state.viewMode === 'board',
              title: 'Xem dạng Kanban vấn đề',
              onClick: () => switchViewMode('board')
            },
              iconSvg('board'),
              el('span', {}, 'Kanban')
            ),
            el('button', {
              type: 'button',
              className: `crm-view-btn ${state.viewMode === 'tasks' ? 'is-active' : ''}`,
              id: 'crm-toggle-tasks',
              role: 'radio',
              'aria-checked': state.viewMode === 'tasks',
              title: 'Bảng kéo thả đầu việc nhân sự (4 cột)',
              onClick: () => switchViewMode('tasks')
            },
              iconSvg('check'),
              el('span', {}, 'Đầu việc')
            )
          )
        ),

        // Jira / GitHub Projects Collaboration Quick Bar (Assignee pills + Member Avatars + Swimlanes)
        el('div', { className: 'crm-collab-bar', id: 'crm-collab-bar' }),

        // Pagination Bar (CRM-02)
        el('div', { className: 'crm-pagination-bar', id: 'crm-pagination-bar' }),

        // Main List / Inspector Split (CRM-03 & CRM-06)
        el('div', { className: 'crm-cases-split' },
          el('div', { className: 'crm-cases-main' },
            el('div', { className: 'crm-table-wrapper', id: 'crm-table-container', hidden: state.viewMode !== 'table' }),
            el('div', { className: 'crm-board-wrapper', id: 'crm-board-container', hidden: state.viewMode !== 'board' }),
            el('div', { className: 'crm-board-wrapper', id: 'crm-tasks-container', hidden: state.viewMode !== 'tasks' })
          ),
          // Inspector Panel (CRM-06)
          el('aside', {
            className: 'crm-inspector',
            id: 'crm-case-inspector',
            'aria-label': 'Chi tiết hồ sơ vấn đề',
            hidden: true
          })
        )
      ),

      // View 2: Brands Directory View (CRM-04 · pages/user-profile/projects.html & apps/projects/list.html)
      el('div', {
        className: 'crm-view-brands-panel',
        id: 'crm-view-brands',
        role: 'tabpanel',
        'aria-labelledby': 'crm-tab-brands',
        tabIndex: 0,
        hidden: state.activeTab !== 'brands'
      },
        el('div', { id: 'crm-brands-portfolio-head' }),
        el('span', { className: 'crm-sr-only', id: 'crm-brands-count-label' }, '—'),
        el('div', { className: 'crm-brands-grid', id: 'crm-brands-grid' })
      )
    );

    root.appendChild(container);
    ensureDialogs();

    return root;
  }

  // Item 8: Arrow Navigation for Tablists
  function handleTablistKeydown(e, tabIds) {
    const currentId = document.activeElement?.id;
    const currentIndex = tabIds.indexOf(currentId);
    if (currentIndex === -1) return;

    let targetIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIndex = (currentIndex + 1) % tabIds.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIndex = (currentIndex - 1 + tabIds.length) % tabIds.length;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = tabIds.length - 1;
    }

    if (targetIndex !== -1) {
      e.preventDefault();
      const targetBtn = document.getElementById(tabIds[targetIndex]);
      if (targetBtn) {
        targetBtn.focus();
        targetBtn.click();
      }
    }
  }

  function isFilterActive() {
    return Boolean(state.filters.q || state.filters.brandId || state.filters.stage || state.filters.priority || state.filters.assignee || state.filters.sort !== 'updated_desc');
  }

  function switchMainTab(tab) {
    state.activeTab = tab;
    try {
      localStorage.setItem(STORAGE_TAB_KEY, tab);
    } catch {}

    const tabCases = document.getElementById('crm-tab-cases');
    const tabBrands = document.getElementById('crm-tab-brands');
    const viewCases = document.getElementById('crm-view-cases');
    const viewBrands = document.getElementById('crm-view-brands');

    if (tabCases) {
      tabCases.classList.toggle('is-active', tab === 'cases');
      tabCases.setAttribute('aria-selected', String(tab === 'cases'));
      tabCases.tabIndex = tab === 'cases' ? 0 : -1;
    }
    if (tabBrands) {
      tabBrands.classList.toggle('is-active', tab === 'brands');
      tabBrands.setAttribute('aria-selected', String(tab === 'brands'));
      tabBrands.tabIndex = tab === 'brands' ? 0 : -1;
    }
    if (viewCases) viewCases.hidden = tab !== 'cases';
    if (viewBrands) viewBrands.hidden = tab !== 'brands';

    if (tab === 'brands') {
      renderBrandsDirectory();
    }
  }

  function switchViewMode(mode) {
    state.viewMode = mode;
    try {
      localStorage.setItem(STORAGE_VIEW_KEY, mode);
    } catch {}

    const btnTable = document.getElementById('crm-toggle-table');
    const btnBoard = document.getElementById('crm-toggle-board');
    const btnTasks = document.getElementById('crm-toggle-tasks');
    const tableContainer = document.getElementById('crm-table-container');
    const boardContainer = document.getElementById('crm-board-container');
    const tasksContainer = document.getElementById('crm-tasks-container');

    if (btnTable) {
      btnTable.classList.toggle('is-active', mode === 'table');
      btnTable.setAttribute('aria-checked', String(mode === 'table'));
    }
    if (btnBoard) {
      btnBoard.classList.toggle('is-active', mode === 'board');
      btnBoard.setAttribute('aria-checked', String(mode === 'board'));
    }
    if (btnTasks) {
      btnTasks.classList.toggle('is-active', mode === 'tasks');
      btnTasks.setAttribute('aria-checked', String(mode === 'tasks'));
    }
    if (tableContainer) tableContainer.hidden = mode !== 'table';
    if (boardContainer) boardContainer.hidden = mode !== 'board';
    if (tasksContainer) tasksContainer.hidden = mode !== 'tasks';

    renderCasesData();
  }

  function reloadFilteredItems() {
    const resetBtn = document.getElementById('crm-filter-reset');
    if (resetBtn) resetBtn.hidden = !isFilterActive();
    const gen = ++currentFetchGen;
    const actorId = getCurrentActorId();
    Promise.allSettled([loadCases(gen, actorId), loadTasks(gen, actorId)]).then(() => {
      if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
        renderCasesData();
      }
    });
  }

  function onSearchInput(query) {
    state.filters.q = query;
    state.filters.offset = 0;
    const resetBtn = document.getElementById('crm-filter-reset');
    if (resetBtn) resetBtn.hidden = !isFilterActive();

    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      reloadFilteredItems();
    }, 350);
  }

  function onFilterChange(field, value) {
    state.filters[field] = value;
    state.filters.offset = 0;
    reloadFilteredItems();
  }

  function resetFilters() {
    state.filters.q = '';
    state.filters.brandId = '';
    state.filters.stage = '';
    state.filters.priority = '';
    state.filters.assignee = '';
    state.filters.sort = 'updated_desc';
    state.filters.offset = 0;

    const searchInput = document.getElementById('crm-case-search');
    const brandSelect = document.getElementById('crm-filter-brand');
    const stageSelect = document.getElementById('crm-filter-stage');
    const prioritySelect = document.getElementById('crm-filter-priority');
    const sortSelect = document.getElementById('crm-filter-sort');
    const resetBtn = document.getElementById('crm-filter-reset');

    if (searchInput) searchInput.value = '';
    if (brandSelect) brandSelect.value = '';
    if (stageSelect) stageSelect.value = '';
    if (prioritySelect) prioritySelect.value = '';
    if (sortSelect) sortSelect.value = 'updated_desc';
    if (resetBtn) resetBtn.hidden = true;

    reloadFilteredItems();
  }

  // --- Rendering Functions ---

  function renderAll() {
    const hasCaseManage = !state.actorPermissions.length || state.actorPermissions.includes('kanban.cases.manage');
    const hasBrandManage = !state.actorPermissions.length || state.actorPermissions.includes('brands.identity');
    const canCreate = !!currentActorId && currentActorId === getCurrentActorId() && !state.loading;
    const brandButton = document.getElementById('crm-new-brand-btn');
    const caseButton = document.getElementById('crm-new-case-btn');
    if (brandButton) brandButton.disabled = !canCreate || !hasBrandManage;
    if (caseButton) caseButton.disabled = !canCreate || !!state.brandsError || !hasCaseManage;
    ensureWorkspaceSkeleton();
    const scopePill = document.querySelector('#crm-workspace .crm-scope-pill');
    if (scopePill) {
      scopePill.textContent = state.workspaceName && state.members.length > 1 ? state.workspaceName : 'Hồ sơ của tôi';
    }
    renderHeaderSummary();
    updateBrandFilterOptions();
    renderCasesData();
    renderBrandsDirectory();
    renderInspector();
  }

  // CRM-01 & Item 4: Summary Strip (never show 0 before API responds)
  function renderHeaderSummary() {
    const summaryStrip = document.getElementById('crm-summary-strip');
    if (!summaryStrip) return;

    clearElement(summaryStrip);

    const summary = state.summary;
    const hasSummary = summary !== null;

    const openCasesText = hasSummary ? String(summary.openCases ?? 0) : '—';
    const overdueActionsText = hasSummary ? String(summary.overdueActions ?? 0) : '—';
    const resolvedCasesText = hasSummary ? String(summary.resolvedCases ?? 0) : '—';
    const totalBrandsText = hasSummary ? String(summary.totalBrands ?? state.brands.length) : (state.brands.length > 0 ? String(state.brands.length) : '—');

    const overdueCount = hasSummary ? (summary.overdueActions ?? 0) : 0;
    const openCount = hasSummary ? (summary.openCases ?? 0) : 0;
    const resolvedCount = hasSummary ? (summary.resolvedCases ?? 0) : 0;

    const kpiGrid = window.BrandTrackerMetronic.statistics([
      { label: 'Vấn đề đang mở', value: openCasesText, tone: openCount > 0 ? 'is-info' : '', icon: 'flag' },
      { label: 'Hành động quá hạn', value: overdueActionsText, tone: overdueCount > 0 ? 'is-warning' : '', icon: 'time' },
      { label: 'Đã giải quyết (30 ngày)', value: resolvedCasesText, tone: resolvedCount > 0 ? 'is-success' : '', icon: 'check-circle' },
      { label: 'Tổng thương hiệu', value: totalBrandsText, tone: '', icon: 'shop' }
    ]);

    const asOfDateText = summary?.asOfDate ? formatDate(summary.asOfDate) : (hasSummary ? getTodayVietnamString() : '—');
    const timeZoneText = summary?.timeZone || 'Asia/Ho_Chi_Minh';
    const noteText = hasSummary
      ? `Số liệu tính đến ${asOfDateText} (${timeZoneText}) · ${state.workspaceName && state.members.length > 1 ? state.workspaceName : 'Toàn bộ hồ sơ của bạn'}`
      : 'Đang kết nối số liệu tổng quan...';

    summaryStrip.appendChild(kpiGrid);
    const asOfEl = document.getElementById('crm-asof-note');
    if (asOfEl) {
      clearElement(asOfEl);
      asOfEl.append(iconSvg('clock', 12), el('span', {}, noteText));
    } else {
      summaryStrip.appendChild(el('p', { className: 'crm-asof-note' }, iconSvg('clock', 12), el('span', {}, noteText)));
    }

    const badgeCases = document.getElementById('crm-cases-badge');
    if (badgeCases) badgeCases.textContent = state.totalCases != null ? String(state.totalCases) : '—';
    const badgeBrands = document.getElementById('crm-brands-badge');
    if (badgeBrands) badgeBrands.textContent = state.brands.length > 0 ? String(state.brands.length) : (hasSummary ? '0' : '—');
  }

  function updateBrandFilterOptions() {
    const brandSelect = document.getElementById('crm-filter-brand');
    if (!brandSelect) return;

    const currentVal = state.filters.brandId;
    clearElement(brandSelect);

    brandSelect.appendChild(el('option', { value: '' }, 'Tất cả thương hiệu'));
    for (const b of state.brands) {
      const opt = el('option', { value: b.id }, b.name);
      if (b.id === currentVal) opt.selected = true;
      brandSelect.appendChild(opt);
    }
  }

  function renderCollabBar() {
    const bar = document.getElementById('crm-collab-bar');
    if (!bar) return;
    clearElement(bar);

    const curAssignee = state.filters.assignee || '';
    const leftPills = el('div', { className: 'crm-collab-pills' });
    const makeFilterBtn = (val, label, titleText) => el('button', {
      type: 'button',
      className: `crm-btn ${curAssignee === val ? 'crm-btn-primary' : 'crm-btn-secondary'} crm-btn-sm`,
      'aria-pressed': String(curAssignee === val),
      title: titleText || label,
      onClick: () => onFilterChange('assignee', curAssignee === val && val !== '' ? '' : val)
    }, label);

    leftPills.append(
      makeFilterBtn('', 'Tất cả', 'Xem tất cả mục trong không gian'),
      makeFilterBtn('me', 'Việc của tôi (@me)', 'Chỉ hiển thị vấn đề hoặc đầu việc giao cho tôi'),
      makeFilterBtn('unassigned', 'Chưa giao', 'Chỉ hiển thị mục chưa có người phụ trách')
    );

    if (Array.isArray(state.members) && state.members.length > 1) {
      for (const m of state.members) {
        const active = curAssignee === m.userId;
        leftPills.appendChild(el('button', {
          type: 'button',
          className: `crm-btn ${active ? 'crm-btn-primary' : 'crm-btn-secondary'} crm-btn-sm bt-member-filter-chip`,
          'aria-pressed': String(active),
          title: `Lọc theo nhân sự: ${m.name} (${m.email})`,
          onClick: () => onFilterChange('assignee', active ? '' : m.userId)
        }, `@${m.name}`));
      }
    }
    bar.appendChild(leftPills);

    if (state.viewMode !== 'table') {
      const rightControls = el('div', { className: 'crm-collab-swimlane' },
        el('select', {
          className: 'crm-select',
          id: 'crm-swimlane-select',
          'aria-label': 'Gom nhóm thẻ Kanban',
          value: state.swimlane || 'none',
          onChange: (e) => {
            state.swimlane = e.target.value || 'none';
            renderCasesData();
          }
        },
          el('option', { value: 'none' }, 'Không gom nhóm'),
          el('option', { value: 'assignee' }, 'Gom theo Nhân sự'),
          el('option', { value: 'brand' }, 'Gom theo Thương hiệu'),
          el('option', { value: 'priority' }, 'Gom theo Mức ưu tiên')
        )
      );
      bar.appendChild(rightControls);
    }
  }

  // CRM-02 & CRM-03: Cases & Tasks Data
  function renderCasesData() {
    renderCollabBar();
    const pagBar = document.getElementById('crm-pagination-bar');
    if (pagBar) pagBar.hidden = state.viewMode === 'tasks';
    if (state.viewMode !== 'tasks') {
      renderPaginationBar();
    }
    renderGlobalAlert();

    if (state.viewMode === 'table') {
      renderTable();
    } else if (state.viewMode === 'tasks') {
      renderTasksBoard();
    } else {
      renderBoard();
    }
  }

  // Item 4 & 6: Global feedback banner without alert()
  function renderGlobalAlert() {
    const alertEl = document.getElementById('crm-global-alert');
    if (!alertEl) return;

    if (state.authError) {
      alertEl.hidden = false;
      alertEl.className = 'crm-alert crm-alert-error';
      clearElement(alertEl);
      alertEl.appendChild(el('div', {}, 'Phiên làm việc chưa xác thực hoặc đã hết hiệu lực. Vui lòng đăng nhập lại để xem và quản lý hồ sơ CRM.'));
      alertEl.appendChild(el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        onClick: () => refreshAll()
      }, 'Thử lại'));
      return;
    }

    if (state.casesError) {
      alertEl.hidden = false;
      alertEl.className = 'crm-alert crm-alert-error';
      clearElement(alertEl);
      const content = el('div', {},
        el('strong', {}, state.casesError.title)
      );
      if (state.casesError.detail) {
        content.appendChild(el('span', { className: 'crm-error-detail' }, state.casesError.detail));
      }
      alertEl.appendChild(content);
      alertEl.appendChild(el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        onClick: () => refreshAll()
      }, 'Thử lại'));
      return;
    }

    alertEl.hidden = true;
    clearElement(alertEl);
  }

  function showInlineGlobalNotification(message, type = 'info') {
    const alertEl = document.getElementById('crm-global-alert');
    if (!alertEl) return;
    alertEl.hidden = false;
    alertEl.className = `crm-alert crm-alert-${type}`;
    clearElement(alertEl);
    alertEl.appendChild(el('span', {}, message));
    alertEl.appendChild(el('button', {
      type: 'button',
      className: 'crm-btn crm-btn-secondary crm-btn-sm',
      'aria-label': 'Đóng thông báo',
      onClick: () => { alertEl.hidden = true; }
    }, '✕'));
    announce(message);
  }

  function renderPaginationBar() {
    const bar = document.getElementById('crm-pagination-bar');
    if (!bar) return;

    clearElement(bar);

    const total = state.totalCases;
    const offset = state.filters.offset;
    const limit = state.filters.limit;
    const count = state.cases.length;

    if (total == null || total === 0) {
      bar.appendChild(el('div', {}, total == null ? 'Đang tải dữ liệu...' : 'Không có vấn đề nào'));
      return;
    }

    const start = offset + 1;
    const end = Math.min(offset + count, total);

    const info = el('div', {}, `Hiển thị ${start}–${end} trên tổng số ${total} vấn đề`);

    const hasPrev = offset > 0;
    const hasNext = offset + limit < total;

    const controls = el('div', { className: 'crm-pagination-controls' },
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        disabled: !hasPrev,
        'aria-label': 'Trang trước',
        onClick: () => {
          if (hasPrev) {
            state.filters.offset = Math.max(0, offset - limit);
            const gen = ++currentFetchGen;
            const actorId = getCurrentActorId();
            loadCases(gen, actorId).then(() => {
              if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
                renderCasesData();
              }
            });
          }
        }
      }, '← Trước'),
      el('span', { className: 'crm-page-indicator' }, `Trang ${Math.floor(offset / limit) + 1} / ${Math.ceil(total / limit) || 1}`),
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        disabled: !hasNext,
        'aria-label': 'Trang sau',
        onClick: () => {
          if (hasNext) {
            state.filters.offset = offset + limit;
            const gen = ++currentFetchGen;
            const actorId = getCurrentActorId();
            loadCases(gen, actorId).then(() => {
              if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
                renderCasesData();
              }
            });
          }
        }
      }, 'Sau →')
    );

    bar.appendChild(info);
    bar.appendChild(controls);
  }

  // CRM-03: Semantic Table View
  function renderTable() {
    const container = document.getElementById('crm-table-container');
    if (!container) return;

    clearElement(container);

    if (state.loading) {
      container.appendChild(renderLoadingElement('Đang tải danh sách vấn đề...'));
      return;
    }

    if (state.cases.length === 0) {
      container.appendChild(renderEmptyCasesElement());
      return;
    }

    const rows = state.cases.map(item => {
      const overdue = isOverdue(item.dueDate, item.stage);
      const stage = STAGES[item.stage] || STAGES.New;
      const priority = PRIORITIES[item.priority] || PRIORITIES.Normal;
      const kind = BRAND_KINDS[item.brandKind] || BRAND_KINDS.Business;
      return {
        id: item.id,
        issueKey: item.issueKey || '',
        title: item.title,
        brand: item.brandName || '—',
        brandKind: kind.label,
        stage: item.stage,
        stageBadge: {label: stage.symbol + ' ' + stage.label, className: stage.class},
        priorityBadge: {label: priority.symbol + ' ' + priority.label, className: priority.class},
        due: overdue ? '⚠ Quá hạn: ' + formatDate(item.dueDate) : formatDate(item.dueDate),
        overdue,
        progress: item.actionCount > 0 ? item.doneActions + '/' + item.actionCount + ' việc xong' : 'Chưa có việc',
        evidence: (item.evidenceCount || 0) + ' bằng chứng',
        assigneeName: item.assigneeName || '',
        selected: item.id === state.selectedCaseId
      };
    });
    container.appendChild(window.BrandTrackerMetronic.caseTable({rows, open: loadCaseDetail}));
  }

  // CRM-03: Board (Kanban) View
  function renderBoard() {
    const container = document.getElementById('crm-board-container');
    if (!container) return;

    clearElement(container);

    if (state.loading) {
      container.appendChild(renderLoadingElement('Đang tải thẻ Kanban...'));
      return;
    }

    if (state.cases.length === 0) {
      container.appendChild(renderEmptyCasesElement());
      return;
    }

    const total = state.totalCases ?? state.cases.length;
    const page = Math.floor(state.filters.offset / state.filters.limit) + 1;
    const totalPages = Math.ceil(total / state.filters.limit) || 1;
    const canAssignCases = !state.actorPermissions.length || state.actorPermissions.includes('kanban.cases.manage');

    const stages = ['New', 'InProgress', 'Waiting', 'Resolved'].map(key => ({
      key, label: STAGES[key].symbol + ' ' + STAGES[key].label, badge: STAGES[key].class
    }));
    const byId = new Map(state.cases.map(item => [item.id, item]));
    const issues = state.cases.map(item => {
      const priority = PRIORITIES[item.priority] || PRIORITIES.Normal;
      const overdue = isOverdue(item.dueDate, item.stage);
      return {
        id: item.id,
        issueKey: item.issueKey || '',
        stage: item.stage,
        title: item.title,
        brand: item.brandName || '—',
        priority: priority.symbol + ' ' + priority.label,
        priorityClass: priority.class,
        selected: item.id === state.selectedCaseId,
        overdue,
        due: item.dueDate ? (overdue ? '⚠ Quá hạn: ' : 'Hạn: ') + formatDate(item.dueDate) : 'Chưa đặt hạn',
        actions: item.actionCount > 0 ? '✓ ' + item.doneActions + '/' + item.actionCount : '0 việc',
        assigneeUserId: item.assigneeUserId || null,
        assigneeName: item.assigneeName || '',
        commentCount: item.commentCount || 0,
        revision: item.revision
      };
    });
    container.appendChild(window.BrandTrackerMetronic.board({
      notice: `Kanban hiển thị các mục trong trang hiện tại (Trang ${page} / ${totalPages} · ${state.cases.length} mục). Tổng cộng toàn bộ: ${total} vấn đề.`,
      stages,
      issues,
      swimlaneMode: state.swimlane,
      members: state.members,
      onQuickAssign: canAssignCases ? (card, newUserId, sel) => onQuickCaseAssign(byId.get(card.id), newUserId, sel) : null,
      open: loadCaseDetail,
      change: (id, stage, select) => onQuickStageChange(byId.get(id), stage, select)
    }));
  }

  // Collaborative 4-Column Task Kanban View (Todo -> InProgress -> InReview -> Done)
  function renderTasksBoard() {
    const container = document.getElementById('crm-tasks-container');
    if (!container) return;
    clearElement(container);

    if (state.loading) {
      container.appendChild(renderLoadingElement('Đang tải bảng đầu việc nhân sự...'));
      return;
    }

    if (state.tasks.length === 0) {
      const hasFilter = isFilterActive();
      container.appendChild(el('div', { className: 'crm-empty-state' },
        el('span', { className: 'crm-empty-icon' }, iconSvg(hasFilter ? 'search' : 'check', 28)),
        el('h3', { className: 'crm-empty-title' }, hasFilter ? 'Không có đầu việc khớp bộ lọc' : 'Chưa có đầu việc hành động nào'),
        el('p', { className: 'crm-empty-desc' }, hasFilter
          ? 'Thử chọn lại bộ lọc nhân sự (@me / Chưa giao) hoặc thương hiệu để xem đầy đủ đầu việc.'
          : 'Mở một hồ sơ vấn đề CRM và bấm "Thêm hành động" để tạo và phân công đầu việc cho thành viên đội ngũ.'
        ),
        hasFilter
          ? el('button', { type: 'button', className: 'crm-btn crm-btn-secondary', onClick: resetFilters }, 'Xóa bộ lọc')
          : el('button', { type: 'button', className: 'crm-btn crm-btn-primary', onClick: () => switchViewMode('board') }, 'Chuyển sang Kanban vấn đề')
      ));
      return;
    }

    const stages = ['Todo', 'InProgress', 'InReview', 'Done'].map(key => ({
      key,
      label: ACTION_STATUSES[key].symbol + ' ' + ACTION_STATUSES[key].label,
      badge: ACTION_STATUSES[key].class
    }));
    const byId = new Map(state.tasks.map(t => [t.id, t]));
    const canAssignTasks = !state.actorPermissions.length || state.actorPermissions.includes('kanban.tasks.own') || state.actorPermissions.includes('kanban.cases.manage');

    const issues = state.tasks.map(t => {
      const prio = PRIORITIES[t.priority] || PRIORITIES.Normal;
      const overdue = t.dueDate && t.status !== 'Done' && t.dueDate < getTodayVietnamString();
      return {
        id: t.id,
        caseId: t.caseId,
        caseTitle: t.caseTitle || '',
        issueKey: t.issueKey || '',
        stage: t.status || 'Todo',
        title: t.title,
        brand: t.brandName || '—',
        priority: prio.symbol + ' ' + prio.label,
        priorityClass: prio.class,
        selected: t.caseId === state.selectedCaseId,
        overdue,
        due: t.dueDate ? (overdue ? '⚠ Quá hạn: ' : 'Hạn: ') + formatDate(t.dueDate) : 'Chưa đặt hạn',
        actions: STAGES[t.caseStage]?.label || t.caseStage || '',
        assigneeUserId: t.assigneeUserId || null,
        assigneeName: t.assigneeName || '',
        commentCount: t.commentCount || 0,
        revision: t.revision
      };
    });

    container.appendChild(window.BrandTrackerMetronic.board({
      notice: `Bảng Đầu việc phối hợp nhóm (${state.tasks.length} đầu việc). Kéo thả giữa Cần làm → Đang làm → Chờ duyệt → Hoàn thành hoặc bấm vào thẻ để mở trao đổi @mention.`,
      stages,
      issues,
      isTaskBoard: true,
      swimlaneMode: state.swimlane,
      members: state.members,
      onQuickAssign: canAssignTasks ? (card, newUserId, sel) => onQuickTaskAssign(byId.get(card.id), newUserId, sel) : null,
      open: (_, card) => openCaseAtInspectorTab(card.caseId, 'actions'),
      change: (taskId, nextStatus, select) => onQuickTaskStatusChange(byId.get(taskId), nextStatus, select)
    }));
  }

  async function openCaseAtInspectorTab(caseId, tabName = 'actions') {
    await loadCaseDetail(caseId, true);
    if (state.selectedCaseId === caseId) {
      switchInspectorTab(tabName);
    }
  }

  function highlightSelectedCaseRow() {
    const selectedId = state.selectedCaseId;
    document.querySelectorAll('#crm-table-container tbody tr').forEach(tr => {
      tr.classList.toggle('is-selected', tr.dataset.caseId === selectedId);
    });
    document.querySelectorAll('.crm-board-wrapper .crm-card').forEach(card => {
      card.classList.toggle('is-selected', card.dataset.caseId === selectedId);
    });
  }

  function renderEmptyCasesElement() {
    const hasFilter = isFilterActive();
    return el('div', { className: 'crm-empty-state' },
      el('span', { className: 'crm-empty-icon' }, iconSvg(hasFilter ? 'search' : 'folder', 28)),
      el('h3', { className: 'crm-empty-title' }, hasFilter ? 'Không tìm thấy vấn đề phù hợp' : 'Chưa có vấn đề nào được ghi nhận'),
      el('p', { className: 'crm-empty-desc' }, hasFilter
        ? 'Hãy thử điều chỉnh bộ lọc hoặc từ khóa tìm kiếm để xem kết quả.'
        : 'Tạo vấn đề đầu tiên để bắt đầu theo dõi tiến độ xử lý và đối chiếu bằng chứng cho thương hiệu.'
      ),
      hasFilter
        ? el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary',
            onClick: resetFilters
          }, 'Xóa bộ lọc')
        : el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-primary',
            onClick: () => openCaseDialog()
          },
            iconSvg('plus'),
            el('span', {}, 'Tạo vấn đề mới')
          )
    );
  }

  function renderLoadingElement(text = 'Đang tải...', variant = 'auto') {
    const sk = window.BrandTrackerSkeleton;
    if (sk) {
      if (variant === 'brands' || (variant === 'auto' && state.activeTab === 'brands')) {
        return sk.crmBrands(6);
      }
      if (variant === 'board' || (variant === 'auto' && state.viewMode !== 'table')) {
        return sk.crmBoard();
      }
      return sk.crmTable(5);
    }
    return el('div', { className: 'crm-loading-state' },
      el('div', { className: 'crm-spinner', 'aria-hidden': 'true' }),
      el('span', {}, text)
    );
  }

  async function onQuickCaseAssign(caseItem, newAssigneeId, selectElement) {
    if (!caseItem) return;
    if ((caseItem.assigneeUserId || null) === (newAssigneeId || null)) return;
    if (selectElement) selectElement.disabled = true;
    try {
      await apiCall(`/api/crm/cases/${caseItem.id}/assign`, 'PUT', {
        assigneeUserId: newAssigneeId || null,
        revision: caseItem.revision
      });
      announce('Đã cập nhật người phụ trách vấn đề.');
      await refreshAll(true);
      if (state.selectedCaseId === caseItem.id) {
        await loadCaseDetail(caseItem.id, true);
      }
    } catch (err) {
      showInlineGlobalNotification(`Không thể phân công vấn đề: ${err.message}`, 'error');
      if (selectElement) selectElement.value = caseItem.assigneeUserId || '';
    } finally {
      if (selectElement) selectElement.disabled = false;
    }
  }

  async function onQuickTaskAssign(taskItem, newAssigneeId, selectElement) {
    if (!taskItem) return;
    if ((taskItem.assigneeUserId || null) === (newAssigneeId || null)) return;
    if (selectElement) selectElement.disabled = true;
    try {
      await apiCall(`/api/crm/cases/${taskItem.caseId}/actions/${taskItem.id}/assign`, 'PUT', {
        assigneeUserId: newAssigneeId || null,
        revision: taskItem.revision
      });
      announce('Đã cập nhật người phụ trách đầu việc.');
      await refreshAll(true);
      if (state.selectedCaseId === taskItem.caseId) {
        await loadCaseDetail(taskItem.caseId, true);
      }
    } catch (err) {
      showInlineGlobalNotification(`Không thể giao đầu việc: ${err.message}`, 'error');
      if (selectElement) selectElement.value = taskItem.assigneeUserId || '';
    } finally {
      if (selectElement) selectElement.disabled = false;
    }
  }

  async function onQuickTaskStatusChange(taskItem, newStatus, selectElement) {
    if (!taskItem || taskItem.status === newStatus) return;
    if (selectElement) selectElement.disabled = true;
    try {
      await apiCall(`/api/crm/cases/${taskItem.caseId}/actions/${taskItem.id}`, 'PUT', {
        title: taskItem.title,
        notes: taskItem.notes || '',
        status: newStatus,
        dueDate: taskItem.dueDate || null,
        assigneeUserId: taskItem.assigneeUserId || null,
        priority: taskItem.priority || 'Normal',
        sortOrder: taskItem.sortOrder ?? 0,
        revision: taskItem.revision
      });
      announce(`Đã chuyển đầu việc sang ${ACTION_STATUSES[newStatus]?.label || newStatus}`);
      await refreshAll(true);
      if (state.selectedCaseId === taskItem.caseId) {
        await loadCaseDetail(taskItem.caseId, true);
      }
    } catch (err) {
      showInlineGlobalNotification(`Không thể chuyển trạng thái đầu việc: ${err.message}`, 'error');
      if (selectElement) selectElement.value = taskItem.status;
    } finally {
      if (selectElement) selectElement.disabled = false;
    }
  }

  // --- Item 6: Quick Stage Change without alert() ---
  async function onQuickStageChange(caseItem, newStage, selectElement) {
    if (!caseItem || caseItem.stage === newStage) return;

    if (newStage === 'Resolved') {
      if (caseItem.actionCount > caseItem.doneActions) {
        const remaining = caseItem.actionCount - caseItem.doneActions;
        showInlineGlobalNotification(`Không thể giải quyết vấn đề "${caseItem.title}": Còn ${remaining} hành động chưa hoàn thành. Cần hoàn tất tất cả hành động trước.`, 'warning');
        if (selectElement) selectElement.value = caseItem.stage;
        return;
      }
      if (!caseItem.resolution || caseItem.resolution.trim().length < 10) {
        openCaseDialog(caseItem, 'Resolved');
        if (selectElement) selectElement.value = caseItem.stage;
        return;
      }
    }

    if (selectElement) selectElement.disabled = true;

    try {
      const payload = {
        brandId: caseItem.brandId,
        title: caseItem.title,
        description: caseItem.description || '',
        stage: newStage,
        priority: caseItem.priority,
        dueDate: caseItem.dueDate || null,
        resolution: newStage === 'Resolved' ? (caseItem.resolution || '') : '',
        revision: caseItem.revision
      };

      await apiCall(`/api/crm/cases/${caseItem.id}`, 'PUT', payload);
      announce(`Đã chuyển giai đoạn vấn đề sang ${STAGES[newStage]?.label || newStage}`);

      await refreshAll(true);
      if (state.selectedCaseId === caseItem.id) {
        await loadCaseDetail(caseItem.id, true);
      }
    } catch (err) {
      showInlineGlobalNotification(`Không thể chuyển giai đoạn: ${err.message}`, 'error');
      if (selectElement) selectElement.value = caseItem.stage;
    } finally {
      if (selectElement) selectElement.disabled = false;
    }
  }

  // --- CRM-04 & Item 4: Brand Directory View (pages/user-profile/projects.html & apps/projects/list.html) ---
  function renderBrandsDirectory() {
    const grid = document.getElementById('crm-brands-grid');
    const portfolioHead = document.getElementById('crm-brands-portfolio-head');
    const countLabel = document.getElementById('crm-brands-count-label');
    if (!grid) return;

    const focusWasSearch = document.activeElement?.getAttribute('aria-label') === 'Tìm kiếm thương hiệu';
    const cursorPos = focusWasSearch ? document.activeElement.selectionStart : null;

    if (portfolioHead && window.BrandTrackerMetronic?.brandsPortfolioOverview) {
      clearElement(portfolioHead);
      portfolioHead.appendChild(window.BrandTrackerMetronic.brandsPortfolioOverview({
        brands: state.brands,
        summary: state.summary,
        activeSegment: state.brandSegment || 'all',
        searchQuery: state.brandQuery || '',
        onSegment: (seg) => {
          state.brandSegment = seg;
          renderBrandsDirectory();
        },
        onSearch: (q) => {
          state.brandQuery = q;
          renderBrandsDirectory();
        },
        onCreateBrand: () => openBrandDialog(),
        onOpenCases: () => {
          window.showPage?.('crm');
          switchMainTab('cases');
        }
      }));
      if (focusWasSearch) {
        const inp = portfolioHead.querySelector('[aria-label="Tìm kiếm thương hiệu"]');
        if (inp) {
          inp.focus();
          if (cursorPos != null) {
            try { inp.setSelectionRange(cursorPos, cursorPos); } catch {}
          }
        }
      }
    }

    clearElement(grid);

    if (countLabel) {
      countLabel.textContent = `Tổng cộng: ${state.brands.length} thương hiệu`;
    }

    if (state.brandsError) {
      grid.appendChild(el('div', { className: 'crm-empty-state', style: 'grid-column: 1 / -1;' },
        el('span', { className: 'crm-empty-icon' }, iconSvg('alert', 28)),
        el('h3', { className: 'crm-empty-title' }, 'Không thể tải danh bạ thương hiệu'),
        el('p', { className: 'crm-empty-desc' }, state.brandsError.title),
        state.brandsError.detail ? el('span', { className: 'crm-error-detail' }, state.brandsError.detail) : null,
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => refreshAll()
        }, 'Thử lại')
      ));
      return;
    }

    if (state.brands.length === 0) {
      const illuWrap = el('div', { className: 'mb-2', 'aria-hidden': 'true' });
      const illuLight = el('img', { src: '/assets/media/svg/illustrations/easy/4.svg', alt: '', className: 'h-100px' });
      illuWrap.appendChild(illuLight);
      grid.appendChild(el('div', { className: 'crm-empty-state', style: 'grid-column: 1 / -1;' },
        illuWrap,
        el('h3', { className: 'crm-empty-title' }, 'Chưa có thương hiệu nào'),
        el('p', { className: 'crm-empty-desc' }, 'Thêm thương hiệu hoặc sản phẩm để phân loại và quản lý các vấn đề liên quan.'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-primary',
          onClick: () => openBrandDialog()
        },
          iconSvg('plus'),
          el('span', {}, 'Tạo thương hiệu đầu tiên')
        )
      ));
      return;
    }

    const qNorm = String(state.brandQuery || '').trim().toLowerCase();
    const seg = state.brandSegment || 'all';
    const filteredBrands = state.brands.filter((b) => {
      if (seg === 'open_issues' && !(b.openCases > 0)) return false;
      if (['Business', 'Product', 'PublicPerson'].includes(seg) && b.kind !== seg) return false;
      if (qNorm) {
        const hay = `${b.name || ''} ${b.website || ''} ${b.description || ''}`.toLowerCase();
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    if (filteredBrands.length === 0) {
      grid.appendChild(el('div', { className: 'crm-empty-state', style: 'grid-column: 1 / -1;' },
        el('span', { className: 'crm-empty-icon' }, iconSvg('search', 28)),
        el('h3', { className: 'crm-empty-title' }, 'Không có thương hiệu khớp bộ lọc'),
        el('p', { className: 'crm-empty-desc' }, 'Thử chọn lại phân loại hoặc xóa từ khóa tìm kiếm để xem toàn bộ dự án thương hiệu.'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => {
            state.brandSegment = 'all';
            state.brandQuery = '';
            renderBrandsDirectory();
          }
        }, 'Xóa bộ lọc thương hiệu')
      ));
      return;
    }

    for (const b of filteredBrands) {
      const kindInfo = BRAND_KINDS[b.kind] || BRAND_KINDS.Business;
      const safeWeb = sanitizeUrl(b.website);

      grid.appendChild(window.BrandTrackerMetronic.brandCard({
        id: b.id, name: b.name, kind: kindInfo.label, kindKey: b.kind || 'Business', website: safeWeb,
        description: b.description, openCases: b.openCases ?? 0,
        identity: () => window.BrandTrackerIdentity?.open({ id: b.id, name: b.name }),
        cases: () => filterCasesByBrand(b.id),
        edit: () => openBrandDialog(b),
        remove: () => deleteBrand(b)
      }));
    }
  }

  function filterCasesByBrand(brandId) {
    state.filters.brandId = brandId;
    state.filters.offset = 0;
    const brandSelect = document.getElementById('crm-filter-brand');
    if (brandSelect) brandSelect.value = brandId;
    window.showPage?.('crm');
    switchMainTab('cases');
    reloadFilteredItems();
  }

  // --- CRM-06 & CRM-07: Record Details Inspector Panel & Full-View Detail Modal ---
  let inspectorTabsObserver: ResizeObserver | null = null;

  function ensureCaseDetailModal() {
    const ws = document.getElementById('crm-workspace');
    if (!ws) return null;
    let dlg = document.getElementById('crm-case-detail-modal') as HTMLDialogElement | null;
    if (!dlg) {
      dlg = el('dialog', {
        className: 'crm-dialog crm-case-detail-modal',
        id: 'crm-case-detail-modal',
        'aria-label': 'Chi tiết đầy đủ hồ sơ vấn đề'
      }) as HTMLDialogElement;
      dlg.addEventListener('click', (ev) => {
        if (ev.target === dlg) dlg?.close();
      });
      ws.appendChild(dlg);
    }
    return dlg;
  }

  function closeCaseDetailModal() {
    const dlg = document.getElementById('crm-case-detail-modal') as HTMLDialogElement | null;
    if (dlg?.open) dlg.close();
  }

  function openCaseDetailModal(targetTab?: string) {
    if (!state.selectedCaseId || !state.selectedCaseDetail) return;
    if (targetTab) {
      state.inspectorTab = targetTab;
      renderInspector();
    }
    const dlg = ensureCaseDetailModal();
    if (!dlg) return;
    renderCaseDetailModalContent(dlg, state.selectedCaseDetail);
    if (!dlg.open) dlg.showModal?.();
  }

  function renderCaseDetailModalContent(dlg: HTMLDialogElement, detail: any) {
    clearElement(dlg);
    const shell = el('div', { className: 'crm-case-detail-modal-shell' });
    buildInspectorContent(shell, detail, true, () => dlg.close());
    dlg.appendChild(shell);
  }

  function attachTabOverflowWatcher(tabsWrap: HTMLElement, tabsList: HTMLElement, moreBtn: HTMLButtonElement) {
    const syncOverflow = () => {
      const hasOverflow = tabsList.scrollWidth > tabsList.clientWidth + 2;
      tabsWrap.classList.toggle('is-overflowing', hasOverflow);
      moreBtn.hidden = !hasOverflow;
    };
    requestAnimationFrame(syncOverflow);
    if (inspectorTabsObserver) {
      inspectorTabsObserver.disconnect();
      inspectorTabsObserver = null;
    }
    if (typeof ResizeObserver !== 'undefined') {
      inspectorTabsObserver = new ResizeObserver(syncOverflow);
      inspectorTabsObserver.observe(tabsWrap);
      inspectorTabsObserver.observe(tabsList);
    }
  }

  function buildInspectorContent(host: HTMLElement, detail: any, inModal: boolean, onClose: () => void) {
    const c = detail.record;
    const brand = detail.brand;
    const stageInfo = STAGES[c.stage] || STAGES.New;
    const priorityInfo = PRIORITIES[c.priority] || PRIORITIES.Normal;
    const kindInfo = BRAND_KINDS[c.brandKind] || BRAND_KINDS.Business;
    const overdue = isOverdue(c.dueDate, c.stage);
    const prefix = inModal ? 'crm-modal' : 'crm';

    // Inspector Header
    const header = el('div', { className: 'crm-inspector-header' },
      el('div', { className: 'crm-inspector-nav' },
        el('div', { style: 'display: flex; gap: 6px; align-items: center; flex-wrap: wrap;' },
          !inModal ? el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            'aria-label': 'Đóng bảng chi tiết',
            onClick: onClose
          },
            iconSvg('close', 12),
            el('span', {}, 'Đóng')
          ) : null,
          c.issueKey ? el('span', { className: 'badge badge-light-primary fw-bold font-monospace bt-issue-key-badge' }, c.issueKey) : null,
          el('span', { className: `crm-badge ${stageInfo.class}` }, `${stageInfo.symbol} ${stageInfo.label}`),
          el('span', { className: `crm-badge ${priorityInfo.class}` }, `${priorityInfo.symbol} ${priorityInfo.label}`)
        ),
        el('div', { style: 'display: flex; gap: 6px; align-items: center; flex-shrink: 0;' },
          !inModal ? el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn',
            'aria-label': 'Mở rộng xem đầy đủ trong hộp thoại',
            title: 'Mở rộng xem đầy đủ',
            onClick: () => openCaseDetailModal(state.inspectorTab)
          }, iconSvg('expand', 14)) : null,
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn',
            'aria-label': 'Chỉnh sửa',
            title: 'Chỉnh sửa vấn đề',
            onClick: () => openCaseDialog(c)
          }, iconSvg('pencil', 14)),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn text-danger',
            'aria-label': 'Xóa vấn đề',
            title: 'Xóa vấn đề',
            onClick: () => deleteCase(c)
          }, iconSvg('trash', 14)),
          inModal ? el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn',
            'aria-label': 'Đóng hộp thoại chi tiết',
            title: 'Đóng',
            onClick: onClose
          }, iconSvg('close', 14)) : null
        )
      ),
      el('h2', { className: 'crm-inspector-title', id: inModal ? 'crm-modal-inspector-title' : 'crm-inspector-title' }, c.title),
      el('div', { className: 'crm-inspector-meta-row' },
        el('span', { style: 'font-weight: 500;' }, c.brandName || '—'),
        el('span', { className: 'crm-badge crm-kind-badge' },
          iconSvg(kindInfo.icon, 11),
          el('span', {}, kindInfo.label)
        ),
        el('span', { style: 'font-family: var(--bt-font-mono); font-size: 11px;' }, `ID: ${c.id.slice(0, 8)}`)
      )
    );

    // Feedback area inside inspector (Item 6)
    const feedbackBanner = el('div', {
      className: 'crm-inspector-feedback',
      id: inModal ? 'crm-modal-inspector-feedback' : 'crm-inspector-feedback',
      role: 'status',
      'aria-live': 'polite',
      hidden: true
    });

    // Properties summary bar
    const propsBar = el('div', { className: `crm-inspector-props${inModal ? ' is-modal-grid' : ''}` },
      el('div', { className: 'crm-prop-item' },
        el('span', { className: 'crm-prop-label' }, 'Người phụ trách'),
        el('span', { className: 'crm-prop-value fw-semibold' }, c.assigneeName || 'Chưa phân công')
      ),
      el('div', { className: 'crm-prop-item' },
        el('span', { className: 'crm-prop-label' }, 'Hạn xử lý'),
        el('span', { className: `crm-prop-value ${overdue ? 'crm-cell-due is-overdue' : ''}` },
          c.dueDate ? (overdue ? `⚠ Quá hạn: ${formatDate(c.dueDate)}` : formatDate(c.dueDate)) : 'Chưa đặt hạn'
        )
      ),
      el('div', { className: 'crm-prop-item' },
        el('span', { className: 'crm-prop-label' }, 'Cập nhật'),
        el('span', { className: 'crm-prop-value' }, formatDateTime(c.updatedUtc))
      ),
      el('div', { className: 'crm-prop-item' },
        el('span', { className: 'crm-prop-label' }, 'Tiến độ'),
        el('span', { className: 'crm-prop-value' }, `${c.doneActions || 0}/${c.actionCount || 0} việc · ${c.evidenceCount || 0} bằng chứng`)
      ),
      c.stage === 'Resolved' ? el('div', { className: 'crm-resolution-box' },
        el('div', { className: 'crm-resolution-title' },
          iconSvg('check', 12),
          el('span', {}, `Đã giải quyết (${formatDateTime(c.resolvedUtc)})`)
        ),
        el('div', { className: 'crm-resolution-text' }, c.resolution || '—')
      ) : null
    );

    const tabIdPrefix = inModal ? 'crm-modal-tab' : 'crm-insp-tab';
    const inspectorTabIds = [
      `${tabIdPrefix}-overview`,
      `${tabIdPrefix}-actions`,
      `${tabIdPrefix}-evidence`,
      `${tabIdPrefix}-activity`
    ];

    // Inspector Tabs with Arrow Navigation & Zero-Scrollbar Overflow Fade + "..." Modal Trigger
    const tabsList = el('div', {
      className: 'crm-inspector-tabs',
      role: 'tablist',
      'aria-label': 'Nội dung chi tiết hồ sơ',
      onKeydown: (e) => handleTablistKeydown(e, inspectorTabIds)
    },
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'overview' ? 'is-active' : ''}`,
        id: `${tabIdPrefix}-overview`,
        role: 'tab',
        'aria-selected': state.inspectorTab === 'overview',
        tabIndex: state.inspectorTab === 'overview' ? 0 : -1,
        onClick: () => switchInspectorTab('overview')
      }, 'Tổng quan'),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'actions' ? 'is-active' : ''}`,
        id: `${tabIdPrefix}-actions`,
        role: 'tab',
        'aria-selected': state.inspectorTab === 'actions',
        tabIndex: state.inspectorTab === 'actions' ? 0 : -1,
        onClick: () => switchInspectorTab('actions')
      }, `Hành động (${detail.actions?.length || 0})`),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'evidence' ? 'is-active' : ''}`,
        id: `${tabIdPrefix}-evidence`,
        role: 'tab',
        'aria-selected': state.inspectorTab === 'evidence',
        tabIndex: state.inspectorTab === 'evidence' ? 0 : -1,
        onClick: () => switchInspectorTab('evidence')
      }, `Bằng chứng (${detail.evidence?.length || 0})`),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'activity' ? 'is-active' : ''}`,
        id: `${tabIdPrefix}-activity`,
        role: 'tab',
        'aria-selected': state.inspectorTab === 'activity',
        tabIndex: state.inspectorTab === 'activity' ? 0 : -1,
        onClick: () => switchInspectorTab('activity')
      }, `Hoạt động (${detail.activity?.length || 0})`)
    );

    const tabsWrap = el('div', { className: 'crm-inspector-tabs-wrap' }, tabsList);
    if (!inModal) {
      const moreBtn = el('button', {
        type: 'button',
        className: 'crm-inspector-tabs-more',
        'aria-label': 'Xem thêm mục trong hộp thoại đầy đủ',
        title: 'Xem đầy đủ các mục trong hộp thoại',
        hidden: true,
        onClick: () => openCaseDetailModal(state.inspectorTab)
      }, iconSvg('more', 15));
      tabsWrap.appendChild(moreBtn);
      attachTabOverflowWatcher(tabsWrap, tabsList, moreBtn);
    }

    const body = el('div', {
      className: 'crm-inspector-body',
      role: 'tabpanel',
      tabIndex: 0,
      'aria-labelledby': `${tabIdPrefix}-${state.inspectorTab}`
    });

    if (state.inspectorTab === 'overview') {
      renderOverviewTab(body, c, brand, detail, inModal);
    } else if (state.inspectorTab === 'actions') {
      renderActionsTab(body, c, detail.actions || [], inModal);
    } else if (state.inspectorTab === 'evidence') {
      renderEvidenceTab(body, c, detail.evidence || [], inModal);
    } else if (state.inspectorTab === 'activity') {
      renderActivityTab(body, c, detail.activity || [], inModal, prefix);
    }

    host.appendChild(header);
    host.appendChild(feedbackBanner);
    host.appendChild(propsBar);
    host.appendChild(tabsWrap);
    host.appendChild(body);
  }

  function renderInspector() {
    const inspector = document.getElementById('crm-case-inspector');
    if (!inspector) return;

    if (!state.selectedCaseId) {
      if (inspectorTabsObserver) {
        inspectorTabsObserver.disconnect();
        inspectorTabsObserver = null;
      }
      closeCaseDetailModal();
      inspector.hidden = true;
      clearElement(inspector);
      return;
    }

    inspector.hidden = false;
    clearElement(inspector);

    const detail = state.selectedCaseDetail;

    if (!detail) {
      inspector.appendChild(renderLoadingElement('Đang tải chi tiết hồ sơ...'));
      return;
    }

    buildInspectorContent(inspector, detail, false, () => closeInspector());

    // Keep open full-view Case Detail modal in sync after edits/tab switches
    const modal = document.getElementById('crm-case-detail-modal') as HTMLDialogElement | null;
    if (modal?.open) {
      renderCaseDetailModalContent(modal, detail);
    }
  }

  function showInspectorFeedback(message, type = 'info') {
    for (const id of ['crm-inspector-feedback', 'crm-modal-inspector-feedback']) {
      const fb = document.getElementById(id);
      if (!fb) continue;
      fb.hidden = false;
      fb.className = `crm-inspector-feedback crm-alert-${type}`;
      clearElement(fb);
      fb.appendChild(el('span', {}, message));
      fb.appendChild(el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        style: 'padding: 1px 6px; min-height: 20px; font-size: 11px;',
        'aria-label': 'Đóng',
        onClick: () => { fb.hidden = true; }
      }, '✕'));
    }
    announce(message);
  }

  function switchInspectorTab(tab) {
    state.inspectorTab = tab;
    renderInspector();
  }

  function closeInspector() {
    state.selectedCaseId = null;
    state.selectedCaseDetail = null;
    updateUrlCaseParam(null);
    renderInspector();
    highlightSelectedCaseRow();
    announce('Đã đóng bảng chi tiết vấn đề.');
    if (previouslyFocusedElement) {
      previouslyFocusedElement.focus();
    }
  }

  function renderInspectorError(formattedErr) {
    const inspector = document.getElementById('crm-case-inspector');
    if (!inspector) return;
    clearElement(inspector);
    inspector.appendChild(el('div', { style: 'padding: 20px;' },
      el('div', { className: 'crm-alert crm-alert-error' },
        el('strong', {}, formattedErr.title),
        formattedErr.detail ? el('span', { className: 'crm-error-detail' }, formattedErr.detail) : null
      ),
      el('div', { style: 'margin-top: 12px; display: flex; gap: 8px;' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          onClick: () => closeInspector()
        }, 'Đóng'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-primary crm-btn-sm',
          onClick: () => loadCaseDetail(state.selectedCaseId, true)
        }, 'Thử lại')
      )
    ));
  }

  // Shared helper: blurred fade preview footer ("... làm mờ") + "Xem thêm" modal CTA when side inspector has dense data
  function createFadeMoreTail(peekNode: HTMLElement | null, moreLabel: string, targetTab: string) {
    const wrap = el('div', { className: 'crm-fade-list-tail' });
    if (peekNode) {
      const peek = el('div', { className: 'crm-fade-list-peek', 'aria-hidden': 'true' }, peekNode);
      wrap.appendChild(peek);
    }
    const overlay = el('div', { className: 'crm-fade-list-overlay' },
      el('button', {
        type: 'button',
        className: 'crm-fade-more-btn',
        onClick: () => openCaseDetailModal(targetTab)
      },
        iconSvg('more', 14),
        el('span', {}, moreLabel)
      )
    );
    wrap.appendChild(overlay);
    return wrap;
  }

  // 1. Overview Tab
  function renderOverviewTab(container, caseRecord, brand, detail, inModal = false) {
    const descText = caseRecord.description || 'Chưa có mô tả chi tiết cho vấn đề này.';
    const isLongDesc = !inModal && (descText.length > 220 || descText.split('\n').length > 4);
    const descNode = isLongDesc
      ? el('div', { className: 'crm-fade-preview' },
          el('div', { className: 'crm-fade-preview-clip' },
            el('p', { className: 'crm-desc-text' }, descText)
          ),
          el('div', { className: 'crm-fade-preview-foot' },
            el('button', {
              type: 'button',
              className: 'crm-fade-more-btn',
              onClick: () => openCaseDetailModal('overview')
            },
              iconSvg('more', 14),
              el('span', {}, 'Xem thêm mô tả')
            )
          )
        )
      : el('p', { className: 'crm-desc-text' }, descText);

    const descSection = el('div', { className: 'crm-inspector-section' },
      el('div', { className: 'crm-inspector-section-header' },
        el('h3', {}, 'Mô tả vấn đề')
      ),
      descNode
    );

    const safeBrandWeb = brand ? sanitizeUrl(brand.website) : null;
    const brandSection = el('div', { className: 'crm-inspector-section' },
      el('div', { className: 'crm-inspector-section-header' },
        el('h3', {}, 'Thương hiệu liên kết')
      ),
      el('div', { className: 'crm-card' },
        el('div', { style: 'font-weight: 600; font-size: 14px;' }, brand?.name || caseRecord.brandName || '—'),
        safeBrandWeb ? el('a', {
          href: safeBrandWeb,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'crm-brand-website'
        },
          iconSvg('external', 12),
          el('span', {}, safeBrandWeb)
        ) : null,
        brand?.description ? el('p', { className: 'crm-brand-desc' }, brand.description) : null
      )
    );

    const statsSection = el('div', { className: 'crm-inspector-section' },
      el('div', { className: 'crm-inspector-section-header' },
        el('h3', {}, 'Tóm tắt công việc & bằng chứng')
      ),
      el('div', { style: 'font-size: 13px; color: var(--bt-text-secondary); line-height: 1.6;' },
        el('div', {}, `• Tổng số hành động: ${detail.actions?.length || 0} (${caseRecord.doneActions || 0} đã xong)`),
        el('div', {}, `• Tổng số bằng chứng đã lưu: ${detail.evidence?.length || 0}`),
        el('div', {}, `• Trạng thái hiện tại: ${STAGES[caseRecord.stage]?.label || caseRecord.stage}`)
      )
    );

    container.appendChild(descSection);
    container.appendChild(brandSection);
    container.appendChild(statsSection);
  }

  function buildActionItemNode(caseRecord, act, interactive = true) {
    const isDone = act.status === 'Done';
    const statusInfo = ACTION_STATUSES[act.status] || ACTION_STATUSES.Todo;
    const prioInfo = PRIORITIES[act.priority] || PRIORITIES.Normal;

    const checkbox = el('input', {
      type: 'checkbox',
      checked: isDone,
      disabled: !interactive,
      tabIndex: interactive ? 0 : -1,
      'aria-label': `Đánh dấu hoàn thành: ${act.title}`,
      onChange: interactive ? (e) => toggleActionStatus(caseRecord, act, e.target.checked, checkbox) : undefined
    });

    return el('div', { className: `crm-action-item ${isDone ? 'is-done' : ''}` },
      el('div', { className: 'crm-action-main' },
        el('label', { className: 'crm-action-title-area' },
          checkbox,
          el('span', { className: 'crm-action-title' }, act.title)
        ),
        el('div', { style: 'display: flex; align-items: center; gap: 6px; flex-wrap: wrap;' },
          act.assigneeName ? el('span', { className: 'crm-badge crm-kind-badge' }, `👤 ${act.assigneeName}`) : null,
          el('span', { className: `crm-badge ${prioInfo.class}` }, `${prioInfo.symbol} ${prioInfo.label}`),
          el('span', { className: `crm-badge ${statusInfo.class}` }, `${statusInfo.symbol} ${statusInfo.label}`),
          interactive ? el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn bt-icon-action-btn--xs',
            'aria-label': 'Sửa',
            title: 'Sửa hành động',
            onClick: () => openActionDialog(act, caseRecord.id)
          }, iconSvg('pencil', 13)) : null
        )
      ),
      act.notes ? el('p', { className: 'crm-action-notes' }, act.notes) : null,
      act.dueDate ? el('div', { style: 'font-size: 11px; color: var(--bt-text-muted); padding-left: 22px;' },
        `Hạn: ${formatDate(act.dueDate)}`
      ) : null
    );
  }

  // 2. Actions Tab (Item 6: mutation controls disable + no alert)
  function renderActionsTab(container, caseRecord, actions, inModal = false) {
    const isResolved = caseRecord.stage === 'Resolved';

    const header = el('div', { className: 'crm-inspector-section-header' },
      el('h3', {}, 'Hành động cần làm'),
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn',
        disabled: isResolved,
        'aria-label': 'Thêm hành động',
        title: isResolved ? 'Không thể thêm hành động khi vấn đề đã giải quyết' : 'Thêm hành động mới',
        onClick: () => openActionDialog(null, caseRecord.id)
      },
        iconSvg('plus', 14)
      )
    );

    container.appendChild(header);

    if (isResolved) {
      container.appendChild(el('div', { className: 'crm-alert crm-alert-warning', style: 'font-size: 12px;' },
        'Vấn đề đã giải quyết. Cần mở lại vấn đề để tạo thêm hành động chưa xong.'
      ));
    }

    if (actions.length === 0) {
      container.appendChild(el('p', { style: 'color: var(--bt-text-muted); font-size: 13px;' },
        'Chưa có hành động nào. Thêm các bước xử lý để giải quyết vấn đề.'
      ));
      return;
    }

    const list = el('div', { className: 'crm-action-list' });
    const previewLimit = inModal ? actions.length : 4;
    const visibleItems = actions.slice(0, previewLimit);

    for (const act of visibleItems) {
      list.appendChild(buildActionItemNode(caseRecord, act, true));
    }

    container.appendChild(list);

    const hiddenCount = actions.length - visibleItems.length;
    if (hiddenCount > 0) {
      container.appendChild(
        createFadeMoreTail(
          buildActionItemNode(caseRecord, actions[previewLimit], false),
          `Xem thêm (+${hiddenCount} hành động)`,
          'actions'
        )
      );
    }
  }

  async function toggleActionStatus(caseRecord, action, isDone, checkbox) {
    if (checkbox) checkbox.disabled = true;
    const actorId = getCurrentActorId();
    const newStatus = isDone ? 'Done' : 'InProgress';

    try {
      const payload = {
        title: action.title,
        notes: action.notes || '',
        status: newStatus,
        dueDate: action.dueDate || null,
        assigneeUserId: action.assigneeUserId || null,
        priority: action.priority || 'Normal',
        sortOrder: action.sortOrder ?? 0,
        revision: action.revision
      };

      await apiCall(`/api/crm/cases/${caseRecord.id}/actions/${action.id}`, 'PUT', payload);
      if (!isMounted || actorId !== getCurrentActorId()) return;

      announce(`Đã cập nhật trạng thái hành động sang ${ACTION_STATUSES[newStatus]?.label || newStatus}`);
      showInspectorFeedback(`Đã cập nhật hành động sang "${ACTION_STATUSES[newStatus]?.label}"`, 'success');

      await loadCaseDetail(caseRecord.id, true);
      await refreshAll(true);
    } catch (err) {
      if (!isMounted || actorId !== getCurrentActorId()) return;
      showInspectorFeedback(`Không thể cập nhật hành động: ${err.message}`, 'error');
      await loadCaseDetail(caseRecord.id, true);
    } finally {
      if (checkbox) checkbox.disabled = false;
    }
  }

  function buildEvidenceItemNode(caseRecord, ev, interactive = true) {
    const safeUrl = sanitizeUrl(ev.url);
    const item = el('div', { className: 'crm-evidence-item' },
      el('div', { className: 'crm-evidence-header' },
        el('span', { className: 'crm-evidence-title' }, ev.title),
        interactive ? el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn bt-icon-action-btn--xs',
          'aria-label': 'Sửa',
          title: 'Sửa bằng chứng',
          onClick: () => openEvidenceDialog(ev, caseRecord.id)
        }, iconSvg('pencil', 13)) : null
      ),
      safeUrl ? el('a', {
        href: safeUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        tabIndex: interactive ? 0 : -1,
        className: 'crm-evidence-link'
      },
        iconSvg('external', 12),
        el('span', {}, safeUrl)
      ) : null,
      ev.note ? el('p', { className: 'crm-evidence-note' }, ev.note) : null
    );

    if (ev.source) {
      const source = ev.source;
      const labels = { Fresh: 'Nguồn còn hiệu lực', Stale: 'Nguồn hoặc ngữ cảnh đã thay đổi', ReviewChanged: 'Cần duyệt lại nguồn', Unavailable: 'Nguồn không còn khả dụng hoặc mất quyền đọc' };
      item.appendChild(el('p', { className: 'crm-evidence-note' }, `${labels[source.status] || labels.Unavailable} · Bản nguồn ${source.contentVersion} · Lần duyệt ${source.reviewRevision}`));
      if (source.status === 'Fresh' && source.quote) {
        item.appendChild(el('blockquote', { className: 'crm-source-quote' }, source.quote));
        const url = sanitizeUrl(source.url);
        if (url && interactive) item.appendChild(el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Mở nguồn ↗'));
        if (source.contentId && source.postId && interactive) item.appendChild(el('button', { type: 'button', className: 'crm-btn crm-btn-secondary crm-btn-sm', onClick: () => window.ThreadEvidenceWorkspace?.openSelection(source.postId, [source.contentId], caseRecord.brandId) }, 'Mở phản hồi đã duyệt'));
      }
      if (source.contextIncomplete) item.appendChild(el('p', { className: 'crm-evidence-note' }, 'Có phần ngữ cảnh còn thiếu.'));
    }
    return item;
  }

  // 3. Evidence Tab (CRM-07)
  function renderEvidenceTab(container, caseRecord, evidenceList, inModal = false) {
    const header = el('div', { className: 'crm-inspector-section-header' },
      el('h3', {}, 'Bằng chứng & Đối chiếu'),
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm bt-icon-action-btn',
        'aria-label': 'Thêm bằng chứng',
        title: 'Thêm bằng chứng',
        onClick: () => openEvidenceDialog(null, caseRecord.id)
      },
        iconSvg('plus', 14)
      )
    );

    const labelNotice = el('div', { className: 'crm-user-supplied-tag' },
      iconSvg('evidence', 12),
      el('span', {}, 'Nguồn do bạn cung cấp · (Không phải AI xác thực)')
    );

    container.appendChild(header);
    container.appendChild(labelNotice);

    if (evidenceList.length === 0) {
      container.appendChild(el('p', { style: 'color: var(--bt-text-muted); font-size: 13px;' },
        'Chưa có bằng chứng nào được lưu. Thêm URL bài viết hoặc trích dẫn để đối chiếu thực tế.'
      ));
      return;
    }

    const list = el('div', { className: 'crm-evidence-list' });
    const previewLimit = inModal ? evidenceList.length : 3;
    const visibleItems = evidenceList.slice(0, previewLimit);

    for (const ev of visibleItems) {
      list.appendChild(buildEvidenceItemNode(caseRecord, ev, true));
    }

    container.appendChild(list);

    const hiddenCount = evidenceList.length - visibleItems.length;
    if (hiddenCount > 0) {
      container.appendChild(
        createFadeMoreTail(
          buildEvidenceItemNode(caseRecord, evidenceList[previewLimit], false),
          `Xem thêm (+${hiddenCount} bằng chứng)`,
          'evidence'
        )
      );
    }
  }

  function buildActivityItemNode(act, actionMap) {
    const kindLabel = ACTIVITY_KINDS[act.kind] || act.kind;
    const isNoteOrComment = act.kind === 'Note' || act.kind === 'Comment';
    const linkedActionTitle = act.actionId ? actionMap.get(act.actionId) : null;

    return el('div', { className: 'crm-timeline-item' },
      el('div', { className: 'crm-timeline-dot' }),
      el('div', { className: 'crm-timeline-header' },
        el('span', { className: `crm-badge ${isNoteOrComment ? 'crm-kind-badge' : 'crm-stage-new'}` }, kindLabel),
        linkedActionTitle ? el('span', { className: 'crm-badge crm-action-inprogress' }, `↳ ${linkedActionTitle}`) : null,
        el('span', { className: 'crm-timeline-actor' }, act.actorName || 'Người dùng'),
        el('span', { className: 'crm-timeline-time' }, formatDateTime(act.createdUtc))
      ),
      el('div', { className: 'crm-timeline-content' }, act.summary || '')
    );
  }

  // 4. Activity, Task Discussion & @Mention Tab (CRM-07 & Item 6, 7)
  function renderActivityTab(container, caseRecord, activities, inModal = false, idPrefix = 'crm') {
    const feedbackId = `${idPrefix}-note-feedback`;
    const actionSelectId = `${idPrefix}-note-action-id`;
    const bodyInputId = `${idPrefix}-note-body`;
    const submitBtnId = `${idPrefix}-submit-note-btn`;

    const feedbackEl = el('div', {
      className: 'crm-alert crm-alert-error',
      id: feedbackId,
      style: 'font-size: 12px; margin-bottom: 6px;',
      hidden: true
    });

    const detailActions = state.selectedCaseDetail?.actions || [];
    const actionMap = new Map(detailActions.map(a => [a.id, a.title]));

    const actionLinkSelect = detailActions.length > 0 ? el('select', {
      className: 'crm-select',
      id: actionSelectId,
      'aria-label': 'Gắn bình luận vào đầu việc',
      style: 'font-size: 12px; width: 100%; margin-bottom: 6px;',
      value: activeNoteDraft.caseId === caseRecord.id ? (activeNoteDraft.actionId || '') : '',
      onChange: (e) => {
        activeNoteDraft.caseId = caseRecord.id;
        activeNoteDraft.actionId = e.target.value || '';
        activeNoteDraft.operationId = generateUUID();
      }
    },
      el('option', { value: '' }, 'Trao đổi chung về vấn đề'),
      ...detailActions.map(a => el('option', { value: a.id }, `↳ Đầu việc: ${a.title}`))
    ) : null;

    const mentionChipsWrap = state.members.length > 1 ? el('div', {
      style: 'display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-bottom: 6px;'
    },
      el('span', { style: 'font-size: 11px; color: var(--bt-text-muted);' }, 'Nhắc tên:'),
      ...state.members.map(m => el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        style: 'padding: 1px 8px; min-height: 24px; font-size: 11px;',
        onClick: () => {
          const area = document.getElementById(bodyInputId);
          if (!area) return;
          const prefix = area.value && !area.value.endsWith(' ') ? ' ' : '';
          area.value = `${area.value}${prefix}@${m.name} `;
          area.focus();
          activeNoteDraft.caseId = caseRecord.id;
          activeNoteDraft.body = area.value;
          if (!Array.isArray(activeNoteDraft.mentions)) activeNoteDraft.mentions = [];
          if (!activeNoteDraft.mentions.includes(m.userId)) activeNoteDraft.mentions.push(m.userId);
          activeNoteDraft.operationId = generateUUID();
        }
      }, `@${m.name}`))
    ) : null;

    const composer = el('div', { className: 'crm-note-composer' },
      el('label', { htmlFor: bodyInputId, style: 'font-size: 12px; font-weight: 600;' }, 'Trao đổi nhóm & Ghi chú nội bộ'),
      feedbackEl,
      actionLinkSelect,
      mentionChipsWrap,
      el('textarea', {
        className: 'crm-form-textarea',
        id: bodyInputId,
        placeholder: 'Ghi chép tiến độ, gõ @tên để thông báo đồng đội...',
        rows: 2,
        maxLength: 2000,
        value: activeNoteDraft.caseId === caseRecord.id ? activeNoteDraft.body : '',
        onInput: (e) => {
          const val = e.target.value;
          if (activeNoteDraft.caseId !== caseRecord.id || activeNoteDraft.body !== val) {
            activeNoteDraft.caseId = caseRecord.id;
            activeNoteDraft.body = val;
            activeNoteDraft.operationId = generateUUID();
          }
        }
      }),
      el('div', { style: 'display: flex; justify-content: flex-end;' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-primary crm-btn-sm',
          id: submitBtnId,
          onClick: () => submitNote(caseRecord.id, idPrefix)
        }, 'Lưu ghi chú')
      )
    );

    container.appendChild(composer);

    if (activities.length === 0) {
      container.appendChild(el('p', { style: 'color: var(--bt-text-muted); font-size: 13px;' },
        'Chưa có hoạt động nào được ghi nhận.'
      ));
      return;
    }

    const timeline = el('div', { className: 'crm-timeline' });
    const previewLimit = inModal ? activities.length : 4;
    const visibleItems = activities.slice(0, previewLimit);

    for (const act of visibleItems) {
      timeline.appendChild(buildActivityItemNode(act, actionMap));
    }

    container.appendChild(timeline);

    const hiddenCount = activities.length - visibleItems.length;
    if (hiddenCount > 0) {
      container.appendChild(
        createFadeMoreTail(
          el('div', { className: 'crm-timeline' }, buildActivityItemNode(activities[previewLimit], actionMap)),
          `Xem thêm (+${hiddenCount} hoạt động)`,
          'activity'
        )
      );
    }
  }

  // Item 6 & 7: Idempotent note / @mention comment retry without alert()
  async function submitNote(caseId, idPrefix = 'crm') {
    const input = document.getElementById(`${idPrefix}-note-body`);
    const actionSelect = document.getElementById(`${idPrefix}-note-action-id`);
    const btn = document.getElementById(`${idPrefix}-submit-note-btn`);
    const feedback = document.getElementById(`${idPrefix}-note-feedback`);
    if (!input || !btn) return;

    const body = input.value.trim();
    const actionId = actionSelect?.value || activeNoteDraft.actionId || '';
    if (!body) {
      if (feedback) {
        feedback.textContent = 'Vui lòng nhập nội dung ghi chú (1–2000 ký tự).';
        feedback.hidden = false;
      }
      return;
    }
    if (body.length > 2000) {
      if (feedback) {
        feedback.textContent = 'Ghi chú không được vượt quá 2000 ký tự.';
        feedback.hidden = false;
      }
      return;
    }

    if (feedback) feedback.hidden = true;
    btn.disabled = true;
    input.disabled = true;
    btn.textContent = 'Đang lưu...';

    // Item 7: Stable note operation ID across retries
    if (activeNoteDraft.caseId !== caseId || !activeNoteDraft.operationId) {
      activeNoteDraft.caseId = caseId;
      activeNoteDraft.body = body;
      activeNoteDraft.operationId = generateUUID();
    }

    // Detect @mentions from chips or @MemberName text
    const mentionIds = new Set(Array.isArray(activeNoteDraft.mentions) ? activeNoteDraft.mentions : []);
    const lowerBody = body.toLowerCase();
    for (const m of state.members) {
      if (m.name && lowerBody.includes('@' + m.name.toLowerCase())) {
        mentionIds.add(m.userId);
      }
    }

    const actorId = getCurrentActorId();
    const useCommentEndpoint = Boolean(actionId || mentionIds.size > 0);

    try {
      if (useCommentEndpoint) {
        await apiCall(`/api/crm/cases/${caseId}/comments/${activeNoteDraft.operationId}`, 'PUT', {
          body,
          actionId: actionId || null,
          mentionUserIds: Array.from(mentionIds)
        });
      } else {
        await apiCall(`/api/crm/cases/${caseId}/notes/${activeNoteDraft.operationId}`, 'PUT', { body });
      }
      if (!isMounted || actorId !== getCurrentActorId()) return;

      // Confirmed success: reset draft operation ID and clear input
      activeNoteDraft = { caseId: null, body: '', actionId: '', mentions: [], operationId: null };
      input.value = '';
      if (actionSelect) actionSelect.value = '';
      announce('Đã lưu trao đổi thành công.');
      showInspectorFeedback('Đã lưu trao đổi thành công.', 'success');

      // Refresh case AND list/summary so parent revision/updatedUtc is fresh
      await loadCaseDetail(caseId, true);
      await refreshAll(true);
    } catch (err) {
      if (!isMounted || actorId !== getCurrentActorId()) return;
      if (feedback) {
        feedback.textContent = `Không thể lưu ghi chú: ${err.message}. Bạn có thể bấm "Lưu ghi chú" để thử lại mà không bị trùng lặp.`;
        feedback.hidden = false;
      }
    } finally {
      btn.disabled = false;
      input.disabled = false;
      btn.textContent = 'Lưu ghi chú';
    }
  }

  // --- CRM-04 & CRM-05: Dialogs Management (Items 5 & 8) ---

  function ensureDialogs() {
    let brandDialog = document.getElementById('crm-brand-dialog');
    if (!brandDialog) {
      brandDialog = el('dialog', {
        className: 'crm-dialog',
        id: 'crm-brand-dialog',
        'aria-labelledby': 'crm-brand-dialog-title'
      });
      document.body.appendChild(brandDialog);
    }

    let caseDialog = document.getElementById('crm-case-dialog');
    if (!caseDialog) {
      caseDialog = el('dialog', {
        className: 'crm-dialog',
        id: 'crm-case-dialog',
        'aria-labelledby': 'crm-case-dialog-title'
      });
      document.body.appendChild(caseDialog);
    }

    let actionDialog = document.getElementById('crm-action-dialog');
    if (!actionDialog) {
      actionDialog = el('dialog', {
        className: 'crm-dialog',
        id: 'crm-action-dialog',
        'aria-labelledby': 'crm-action-dialog-title'
      });
      document.body.appendChild(actionDialog);
    }

    let evidenceDialog = document.getElementById('crm-evidence-dialog');
    if (!evidenceDialog) {
      evidenceDialog = el('dialog', {
        className: 'crm-dialog',
        id: 'crm-evidence-dialog',
        'aria-labelledby': 'crm-evidence-dialog-title'
      });
      document.body.appendChild(evidenceDialog);
    }
  }

  function mountCrmDialog(dialog, model, focusId) {
    const opener = document.activeElement;
    previouslyFocusedElement = opener;
    const form = window.BrandTrackerMetronic.crmDialogForm({...model, onClose: () => dialog.close()});
    dialog.replaceChildren(form);
    dialog.showModal();
    document.getElementById(focusId)?.focus();
    dialog.addEventListener('close', () => {
      if (opener?.isConnected) opener.focus();
    }, {once: true});
  }

  function recoverCrmRevision(dialog, kind, loadRecord, updateRevision) {
    return async () => {
      const form = dialog.firstElementChild;
      const actorId = getCurrentActorId();
      const error = document.getElementById('crm-' + kind + '-dialog-error');
      const box = document.getElementById('crm-' + kind + '-recovery-box');
      const button = box.querySelector('button');
      const stillOpen = () => dialog.open && dialog.firstElementChild === form && getCurrentActorId() === actorId;
      if (button.disabled) return;
      button.disabled = true;
      try {
        const record = await loadRecord();
        if (!stillOpen()) return;
        if (!record) throw new Error('Không tìm thấy dữ liệu mới nhất.');
        updateRevision(record.revision);
        error.className = 'crm-alert crm-alert-info';
        error.textContent = 'Đã cập nhật dữ liệu mới nhất. Bạn có thể bấm "Lưu thay đổi".';
        error.hidden = false;
        if (kind === 'case') {
          const info = document.getElementById('crm-case-recovery-info');
          info.textContent = 'Đã đồng bộ dữ liệu máy chủ (' + formatDateTime(record.updatedUtc) + ').';
        } else {
          box.hidden = true;
        }
      } catch (err) {
        if (!stillOpen()) return;
        error.className = 'crm-alert crm-alert-error';
        error.textContent = 'Không thể tải dữ liệu mới nhất: ' + err.message;
        error.hidden = false;
      } finally {
        button.disabled = false;
      }
    };
  }

  function crmDialogOptions(values) {
    return Object.entries(values).map(([value, {symbol, label}]) => ({value, label: symbol ? symbol + ' ' + label : label}));
  }

  function openBrandDialog(brand = null) {
    const dialog = document.getElementById('crm-brand-dialog');
    if (!dialog || dialog.open) return;

    const isEdit = !!brand;
    let draftRevision = brand?.revision ?? 0;
    const brandId = brand?.id ?? generateUUID();

    mountCrmDialog(dialog, {
      kind: 'brand',
      title: isEdit ? 'Chỉnh sửa thương hiệu' : 'Thương hiệu mới',
      rows: [
        [{id: 'crm-b-name', label: 'Tên thương hiệu / tổ chức', type: 'text', required: true, maxLength: 120, value: brand?.name}],
        [{id: 'crm-b-kind', label: 'Loại hình', type: 'select', value: brand?.kind, options: crmDialogOptions(BRAND_KINDS)}],
        [{id: 'crm-b-website', label: 'Website chính thức', type: 'url', value: brand?.website, maxLength: 2048, placeholder: 'https://example.com',
          hint: 'URL tuyệt đối bắt đầu bằng http:// hoặc https://.'}],
        [{id: 'crm-b-desc', label: 'Mô tả tóm tắt', type: 'textarea', value: brand?.description, rows: 3, maxLength: 2000}]
      ],
      submit: {id: 'crm-b-submit', label: isEdit ? 'Lưu thay đổi' : 'Tạo thương hiệu',
        action: () => saveBrand(brandId, () => draftRevision, dialog)},
      recover: {
        text: 'Dữ liệu thương hiệu đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.',
        action: recoverCrmRevision(dialog, 'brand',
          async () => (await apiCall('/api/crm/brands') || []).find(item => item.id === brandId),
          revision => { draftRevision = revision; })
      }
    }, 'crm-b-name');
  }

  async function saveBrand(brandId, getRevision, dialog) {
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const errorEl = document.getElementById('crm-brand-dialog-error');
    const recoveryBox = document.getElementById('crm-brand-recovery-box');
    const submitBtn = document.getElementById('crm-b-submit');
    const name = document.getElementById('crm-b-name')?.value.trim();
    const kind = document.getElementById('crm-b-kind')?.value;
    const website = document.getElementById('crm-b-website')?.value.trim();
    const description = document.getElementById('crm-b-desc')?.value.trim();

    if (!name) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Vui lòng nhập tên thương hiệu (1–120 ký tự).';
        errorEl.hidden = false;
      }
      return;
    }

    if (website && !sanitizeUrl(website)) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Website không hợp lệ. Phải là URL http:// hoặc https:// tuyệt đối, không chứa tài khoản.';
        errorEl.hidden = false;
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }
    if (errorEl) errorEl.hidden = true;
    if (recoveryBox) recoveryBox.hidden = true;

    try {
      const payload = {
        name,
        kind,
        website: website || '',
        description: description || '',
        revision: getRevision()
      };

      await apiCall(`/api/crm/brands/${brandId}`, 'PUT', payload);
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      announce('Đã lưu thương hiệu thành công.');

      await refreshAll(true);
      if (isMounted && actorId === getCurrentActorId()) dialog.close();
      renderBrandsDirectory();
    } catch (err) {
      const is409 = err.message?.includes('409') || err.message?.includes('thay đổi') || err.status === 409;
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = `Lỗi lưu thương hiệu: ${err.message}`;
        errorEl.hidden = false;
      }
      if (is409 && recoveryBox) {
        recoveryBox.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Lưu thay đổi';
      }
    }
  }

  async function deleteBrand(brand) {
    if (!brand?.id) return;
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const openNote = brand.openCases > 0 ? ` (và ${brand.openCases} hồ sơ vấn đề liên quan)` : '';
    if (!window.confirm(`Xóa vĩnh viễn thương hiệu “${brand.name}”${openNote}?`)) return;
    try {
      await apiCall(`/api/crm/brands/${brand.id}`, 'DELETE');
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      if (state.filters.brandId === brand.id) state.filters.brandId = '';
      if (state.selectedCaseDetail?.record?.brandId === brand.id) closeInspector();
      announce(`Đã xóa thương hiệu ${brand.name}.`);
      await refreshAll(true);
    } catch (err) {
      if (!isMounted || actorId !== getCurrentActorId()) return;
      const alertEl = document.getElementById('crm-global-alert');
      if (alertEl) {
        alertEl.className = 'crm-global-alert crm-alert crm-alert-error';
        alertEl.textContent = err?.message || 'Chưa xóa được thương hiệu.';
        alertEl.hidden = false;
      }
    }
  }

  async function deleteCase(issue) {
    if (!issue?.id) return;
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    if (!window.confirm(`Xóa vĩnh viễn hồ sơ vấn đề “${issue.title}”?`)) return;
    try {
      await apiCall(`/api/crm/cases/${issue.id}`, 'DELETE');
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      closeInspector();
      announce(`Đã xóa hồ sơ vấn đề ${issue.title}.`);
      await refreshAll(true);
    } catch (err) {
      if (!isMounted || actorId !== getCurrentActorId()) return;
      const fb = document.getElementById('crm-inspector-feedback');
      if (fb) {
        fb.className = 'crm-inspector-feedback crm-alert crm-alert-error';
        fb.textContent = err?.message || 'Chưa xóa được hồ sơ vấn đề.';
        fb.hidden = false;
      }
    }
  }

  function getMemberDialogOptions() {
    const opts = [{ value: '', label: 'Chưa phân công' }];
    for (const m of state.members) {
      opts.push({ value: m.userId, label: `${m.name} (${m.role})` });
    }
    return opts;
  }

  function openCaseDialog(caseRecord = null, targetStage = null) {
    const dialog = document.getElementById('crm-case-dialog');
    if (!dialog || dialog.open) return;

    const isEdit = !!caseRecord;
    let draftRevision = caseRecord?.revision ?? 0;
    const caseId = caseRecord?.id ?? generateUUID();
    const initialStage = targetStage || caseRecord?.stage || 'New';
    const brands = state.brands.map(brand => ({
      value: brand.id,
      label: brand.name + ' (' + (BRAND_KINDS[brand.kind]?.label || brand.kind) + ')'
    }));
    const brandField = {
      id: 'crm-c-brand', label: 'Thương hiệu', type: 'select', required: true,
      value: caseRecord?.brandId || state.filters.brandId || brands[0]?.value, options: brands
    };

    mountCrmDialog(dialog, {
      kind: 'case',
      title: isEdit ? 'Chỉnh sửa hồ sơ vấn đề' : 'Tạo hồ sơ vấn đề mới',
      rows: [
        ...(brands.length ? [[brandField]] : []),
        [{id: 'crm-c-title', label: 'Tiêu đề vấn đề', type: 'text', required: true, maxLength: 160, value: caseRecord?.title}],
        [
          {id: 'crm-c-stage', label: 'Giai đoạn', type: 'select', value: initialStage, options: crmDialogOptions(STAGES), onChange: onCaseDialogStageChange},
          {id: 'crm-c-priority', label: 'Mức độ ưu tiên', type: 'select', value: caseRecord?.priority || 'Normal', options: crmDialogOptions(PRIORITIES)}
        ],
        [
          {id: 'crm-c-assignee', label: 'Người phụ trách', type: 'select', value: caseRecord?.assigneeUserId || '', options: getMemberDialogOptions()},
          {id: 'crm-c-duedate', label: 'Hạn xử lý', type: 'date', value: caseRecord?.dueDate}
        ],
        [{id: 'crm-c-desc', label: 'Mô tả chi tiết', type: 'textarea', rows: 3, maxLength: 4000, value: caseRecord?.description}],
        [{id: 'crm-c-resolution', label: 'Kết quả giải quyết vấn đề', type: 'textarea', rows: 3, maxLength: 4000,
          required: true, groupId: 'crm-c-resolution-group', hidden: initialStage !== 'Resolved', value: caseRecord?.resolution,
          placeholder: 'Mô tả phương án và kết quả đã xử lý (tối thiểu 10 ký tự)...',
          hint: 'Bắt buộc nhập ít nhất 10 ký tự và tất cả hành động phải hoàn thành.'}]
      ],
      onCreateBrand: brands.length ? undefined : () => {
        dialog.close();
        openBrandDialog();
      },
      submit: {id: 'crm-c-submit', label: isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ', disabled: !brands.length,
        action: () => saveCase(caseId, () => draftRevision, dialog, isEdit)},
      recover: {
        text: 'Hồ sơ đã thay đổi trên máy chủ (phiên bản mới hơn). Toàn bộ nội dung bạn vừa nhập đã được giữ nguyên.',
        showRevisionDetails: true,
        action: recoverCrmRevision(dialog, 'case',
          async () => (await apiCall('/api/crm/cases/' + caseId))?.record,
          revision => { draftRevision = revision; })
      }
    }, 'crm-c-title');
  }

  function onCaseDialogStageChange(stage) {
    const resGroup = document.getElementById('crm-c-resolution-group');
    if (resGroup) {
      resGroup.hidden = stage !== 'Resolved';
    }
  }

  // Item 5: Save Case with 409 recovery preserving user drafts
  async function saveCase(caseId, getRevision, dialog, isEdit) {
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const errorEl = document.getElementById('crm-case-dialog-error');
    const recoveryBox = document.getElementById('crm-case-recovery-box');
    const submitBtn = document.getElementById('crm-c-submit');
    const brandId = document.getElementById('crm-c-brand')?.value;
    const title = document.getElementById('crm-c-title')?.value.trim();
    const stage = document.getElementById('crm-c-stage')?.value;
    const priority = document.getElementById('crm-c-priority')?.value;
    const assigneeRaw = document.getElementById('crm-c-assignee')?.value || '';
    const dueDate = document.getElementById('crm-c-duedate')?.value || null;
    const description = document.getElementById('crm-c-desc')?.value.trim();
    const resolution = document.getElementById('crm-c-resolution')?.value.trim();

    if (!brandId) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Vui lòng chọn một thương hiệu.';
        errorEl.hidden = false;
      }
      return;
    }

    if (!title || title.length > 160) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Tiêu đề vấn đề phải từ 1 đến 160 ký tự.';
        errorEl.hidden = false;
      }
      return;
    }

    if (stage === 'Resolved') {
      if (!resolution || resolution.length < 10) {
        if (errorEl) {
          errorEl.className = 'crm-alert crm-alert-error';
          errorEl.textContent = 'Khi giải quyết vấn đề, kết quả xử lý phải có ít nhất 10 ký tự.';
          errorEl.hidden = false;
        }
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }
    if (errorEl) errorEl.hidden = true;
    if (recoveryBox) recoveryBox.hidden = true;

    try {
      const payload = {
        brandId,
        title,
        description: description || '',
        stage,
        priority,
        dueDate,
        assigneeUserId: assigneeRaw || null,
        clearAssignee: !assigneeRaw,
        resolution: stage === 'Resolved' ? resolution : '',
        revision: getRevision()
      };

      await apiCall(`/api/crm/cases/${caseId}`, 'PUT', payload);
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      announce('Đã lưu vấn đề thành công.');

      await refreshAll(true);
      if (isMounted && actorId === getCurrentActorId()) dialog.close();

    } catch (err) {
      const rawMsg = err.message || '';
      const isPendingAction = rawMsg.includes('hành động') || rawMsg.includes('chưa hoàn thành') || rawMsg.includes('pending action') || rawMsg.includes('Done');
      const is409Revision = rawMsg.includes('409') || rawMsg.includes('Hồ sơ đã thay đổi') || rawMsg.includes('xung đột') || rawMsg.includes('revision');

      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        if (isPendingAction) {
          errorEl.textContent = 'Không thể giải quyết: Hồ sơ còn hành động chưa hoàn thành. Cần hoàn tất tất cả hành động hoặc chọn giai đoạn khác.';
        } else if (is409Revision) {
          errorEl.textContent = 'Xung đột phiên bản: Hồ sơ đã được cập nhật bởi một thao tác khác trên máy chủ.';
        } else {
          errorEl.textContent = `Lỗi lưu vấn đề: ${rawMsg}`;
        }
        errorEl.hidden = false;
      }

      // Show recovery button if revision conflict
      if (is409Revision && !isPendingAction && recoveryBox) {
        recoveryBox.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ';
      }
    }
  }

  function openActionDialog(action = null, caseId) {
    const dialog = document.getElementById('crm-action-dialog');
    if (!dialog || dialog.open) return;

    const isEdit = !!action;
    let draftRevision = action?.revision ?? 0;
    const actionId = action?.id ?? generateUUID();
    mountCrmDialog(dialog, {
      kind: 'action',
      title: isEdit ? 'Chỉnh sửa hành động' : 'Thêm hành động mới',
      rows: [
        [{id: 'crm-act-title', label: 'Tên hành động', type: 'text', required: true, maxLength: 160, value: action?.title}],
        [
          {id: 'crm-act-status', label: 'Trạng thái', type: 'select', value: action?.status || 'Todo', options: crmDialogOptions(ACTION_STATUSES)},
          {id: 'crm-act-priority', label: 'Mức ưu tiên', type: 'select', value: action?.priority || 'Normal', options: crmDialogOptions(PRIORITIES)}
        ],
        [
          {id: 'crm-act-assignee', label: 'Người phụ trách', type: 'select', value: action?.assigneeUserId || '', options: getMemberDialogOptions()},
          {id: 'crm-act-duedate', label: 'Hạn hoàn thành', type: 'date', value: action?.dueDate}
        ],
        [{id: 'crm-act-notes', label: 'Ghi chú / Lưu ý', type: 'textarea', rows: 3, maxLength: 2000, value: action?.notes}]
      ],
      submit: {id: 'crm-act-submit', label: isEdit ? 'Lưu thay đổi' : 'Thêm hành động',
        action: () => saveAction(caseId, actionId, () => draftRevision, dialog)},
      recover: {
        text: 'Hành động đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.',
        action: recoverCrmRevision(dialog, 'action',
          async () => ((await apiCall('/api/crm/cases/' + caseId))?.actions || []).find(item => item.id === actionId),
          revision => { draftRevision = revision; })
      }
    }, 'crm-act-title');
  }

  async function saveAction(caseId, actionId, getRevision, dialog) {
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const errorEl = document.getElementById('crm-action-dialog-error');
    const recoveryBox = document.getElementById('crm-action-recovery-box');
    const submitBtn = document.getElementById('crm-act-submit');
    const title = document.getElementById('crm-act-title')?.value.trim();
    const status = document.getElementById('crm-act-status')?.value;
    const priority = document.getElementById('crm-act-priority')?.value || 'Normal';
    const assigneeRaw = document.getElementById('crm-act-assignee')?.value || '';
    const dueDate = document.getElementById('crm-act-duedate')?.value || null;
    const notes = document.getElementById('crm-act-notes')?.value.trim();

    if (!title || title.length > 160) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Tiêu đề hành động phải từ 1 đến 160 ký tự.';
        errorEl.hidden = false;
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }
    if (errorEl) errorEl.hidden = true;
    if (recoveryBox) recoveryBox.hidden = true;

    try {
      const payload = {
        title,
        notes: notes || '',
        status,
        priority,
        assigneeUserId: assigneeRaw || null,
        clearAssignee: !assigneeRaw,
        dueDate,
        revision: getRevision()
      };

      await apiCall(`/api/crm/cases/${caseId}/actions/${actionId}`, 'PUT', payload);
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      announce('Đã lưu hành động.');

      await refreshAll(true);
      if (isMounted && actorId === getCurrentActorId()) dialog.close();
    } catch (err) {
      const is409 = err.message?.includes('409') || err.message?.includes('thay đổi') || err.status === 409;
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = `Lỗi lưu hành động: ${err.message}`;
        errorEl.hidden = false;
      }
      if (is409 && recoveryBox) {
        recoveryBox.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Lưu thay đổi';
      }
    }
  }

  function openEvidenceDialog(evidence = null, caseId) {
    const dialog = document.getElementById('crm-evidence-dialog');
    if (!dialog || dialog.open) return;

    const isEdit = !!evidence;
    let draftRevision = evidence?.revision ?? 0;
    const evidenceId = evidence?.id ?? generateUUID();
    mountCrmDialog(dialog, {
      kind: 'evidence',
      title: isEdit ? 'Chỉnh sửa bằng chứng' : 'Thêm bằng chứng đối chiếu',
      notice: 'Nguồn do bạn cung cấp · (Không phải nguồn do AI xác thực)',
      rows: [
        [{id: 'crm-ev-title', label: 'Tiêu đề bằng chứng', type: 'text', required: true, maxLength: 160, value: evidence?.title}],
        [{id: 'crm-ev-url', label: 'URL nguồn (tùy chọn)', type: 'url', value: evidence?.url, maxLength: 2048, placeholder: 'https://example.com/post/123',
          hint: 'Chỉ chấp nhận URL tuyệt đối http:// hoặc https://. Không tự động tải trang.'}],
        [{id: 'crm-ev-note', label: 'Nội dung trích dẫn / Ghi chú đối chiếu', type: 'textarea', rows: 4, maxLength: 4000, value: evidence?.note,
          hint: 'Bắt buộc có URL hợp lệ hoặc ghi chú có độ dài từ 10 ký tự trở lên.'}]
      ],
      submit: {id: 'crm-ev-submit', label: isEdit ? 'Lưu thay đổi' : 'Thêm bằng chứng',
        action: () => saveEvidence(caseId, evidenceId, () => draftRevision, dialog)},
      recover: {
        text: 'Bằng chứng đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.',
        action: recoverCrmRevision(dialog, 'evidence',
          async () => ((await apiCall('/api/crm/cases/' + caseId))?.evidence || []).find(item => item.id === evidenceId),
          revision => { draftRevision = revision; })
      }
    }, 'crm-ev-title');
  }

  async function saveEvidence(caseId, evidenceId, getRevision, dialog) {
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const errorEl = document.getElementById('crm-evidence-dialog-error');
    const recoveryBox = document.getElementById('crm-evidence-recovery-box');
    const submitBtn = document.getElementById('crm-ev-submit');
    const title = document.getElementById('crm-ev-title')?.value.trim();
    const url = document.getElementById('crm-ev-url')?.value.trim();
    const note = document.getElementById('crm-ev-note')?.value.trim();

    if (!title || title.length > 160) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Tiêu đề bằng chứng phải từ 1 đến 160 ký tự.';
        errorEl.hidden = false;
      }
      return;
    }

    if (url && !sanitizeUrl(url)) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'URL nguồn không hợp lệ. Phải là URL http:// hoặc https:// tuyệt đối, không chứa tài khoản.';
        errorEl.hidden = false;
      }
      return;
    }

    const hasValidUrl = !!url && !!sanitizeUrl(url);
    const hasValidNote = !!note && note.length >= 10;

    if (!hasValidUrl && !hasValidNote) {
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = 'Bắt buộc phải cung cấp một URL hợp lệ hoặc ghi chú có tối thiểu 10 ký tự.';
        errorEl.hidden = false;
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }
    if (errorEl) errorEl.hidden = true;
    if (recoveryBox) recoveryBox.hidden = true;

    try {
      const payload = {
        title,
        url: url || '',
        note: note || '',
        revision: getRevision()
      };

      await apiCall(`/api/crm/cases/${caseId}/evidence/${evidenceId}`, 'PUT', payload);
      if (!isMounted || actorId !== currentActorId || actorId !== getCurrentActorId()) return;
      announce('Đã lưu bằng chứng.');

      await refreshAll(true);
      if (isMounted && actorId === getCurrentActorId()) dialog.close();
    } catch (err) {
      const is409 = err.message?.includes('409') || err.message?.includes('thay đổi') || err.status === 409;
      if (errorEl) {
        errorEl.className = 'crm-alert crm-alert-error';
        errorEl.textContent = `Lỗi lưu bằng chứng: ${err.message}`;
        errorEl.hidden = false;
      }
      if (is409 && recoveryBox) {
        recoveryBox.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Lưu thay đổi';
      }
    }
  }

  // --- Integration & Lifecycle (Item 2: Critical Identity Lifecycle) ---
  function mount() {
    const root = document.getElementById('crm-workspace');
    if (!root) return;

    // Do not mount if section is hidden or router has not navigated to CRM
    if (root.hidden) return;

    const actorId = getCurrentActorId();
    if (actorInitialized && currentActorId !== actorId) {
      document.querySelectorAll('.crm-dialog').forEach(d => {
        if (d.open) d.close();
        clearElement(d);
      });
      clearUserData();
      currentFetchGen++;
      detailFetchGen++;
      clearElement(root);
    }
    currentActorId = actorId;
    actorInitialized = !!window.businessSession;
    if (!actorId) {
      // Account gate active or session still resolving: do not run requests or display private data
      const bootResolving = window.businessSession === undefined && Boolean(document.querySelector('script[src*="business.js"]'));
      isMounted = true;
      ensureWorkspaceSkeleton();
      state.authError = !bootResolving && !!window.businessSession;
      state.loading = bootResolving || !window.businessSession;
      renderAll();
      return;
    }

    isMounted = true;
    ensureWorkspaceSkeleton();
    syncNavigationSection();
    refreshAll();
  }

  function unmount() {
    isMounted = false;
    currentFetchGen++;
    detailFetchGen++;
    clearTimeout(searchDebounceTimer);
    if (inspectorTabsObserver) {
      inspectorTabsObserver.disconnect();
      inspectorTabsObserver = null;
    }

    // Close any open native dialogs safely
    document.querySelectorAll('.crm-dialog').forEach(d => {
      if (d.open) d.close();
    });
  }

  function safeMount() {
    const now = Date.now();
    // Prevent duplicate mount from both page event and hashchange in same tick
    if (isMounted && currentActorId === getCurrentActorId() && now - lastMountTime < 100) return;
    lastMountTime = now;
    mount();
  }

  function checkRouteAndMount() {
    const isCrmRoute = isCrmLocation();
    const root = document.getElementById('crm-workspace');
    if (root && (!root.hidden || isCrmRoute)) {
      safeMount();
    }
  }

  // Window Listeners
  let currentWorkspaceContextId;
  window.addEventListener('brandtracker:workspace-context', (e) => {
    const nextWsId = e.detail?.activeWorkspace?.id || null;
    if (currentWorkspaceContextId === undefined) {
      currentWorkspaceContextId = nextWsId;
      return;
    }
    if (nextWsId !== currentWorkspaceContextId) {
      currentWorkspaceContextId = nextWsId;
      if (isMounted && getCurrentActorId()) {
        state.selectedCaseId = null;
        state.selectedCaseDetail = null;
        updateUrlCaseParam(null);
        refreshAll();
      }
    }
  });

  window.addEventListener('brandtracker:page', (e) => {
    if (e.detail?.name === 'crm') {
      safeMount();
    } else {
      unmount();
    }
  });

  window.addEventListener('brandtracker:session-ready', () => {
    const root = document.getElementById('crm-workspace');
    if (root && !root.hidden) {
      lastMountTime = 0;
      mount();
    }
  });

  window.addEventListener('hashchange', () => {
    const isCrmRoute = isCrmLocation();
    if (isCrmRoute) {
      safeMount();
      const urlCase = getUrlCaseParam();
      if (urlCase && urlCase !== state.selectedCaseId) {
        loadCaseDetail(urlCase, true);
      }
    } else if (isMounted) {
      unmount();
    }
  });

  window.addEventListener('popstate', () => {
    const isCrmRoute = isCrmLocation();
    if (isCrmRoute) {
      safeMount();
      const urlCase = getUrlCaseParam();
      if (urlCase && urlCase !== state.selectedCaseId) {
        loadCaseDetail(urlCase, true);
      } else if (!urlCase && state.selectedCaseId) {
        closeInspector();
      }
    }
  });

  function isCrmLocation() {
    const h = window.location.hash.split(/[?&]/)[0];
    const p = window.location.pathname.replace(/\/+$/, '');
    return ['#crm', '#brands', '#/crm', '#/brands'].includes(h) || ['/crm', '/brands'].includes(p);
  }

  function syncNavigationSection(section = document.getElementById('crm-workspace')?.dataset.crmSection) {
    if (section === 'brands' || section === 'cases') switchMainTab(section);
  }

  // Export clean public API
  window.BrandTrackerCrm = {
    mount: safeMount,
    unmount,
    setSection: syncNavigationSection,
    reload: () => refreshAll(),
    openCase: (id) => loadCaseDetail(id, true)
  };

  // Run initial check
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkRouteAndMount);
  } else {
    checkRouteAndMount();
  }
})();
