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
    Done: { label: 'Hoàn thành', symbol: '✓', class: 'crm-action-done' }
  };

  const ACTIVITY_KINDS = {
    Note: 'Ghi chú nội bộ',
    BrandCaseCreated: 'Tạo hồ sơ vấn đề',
    CaseUpdated: 'Cập nhật vấn đề',
    StageChanged: 'Thay đổi giai đoạn',
    CaseResolved: 'Giải quyết vấn đề',
    CaseReopened: 'Mở lại vấn đề',
    ActionCreated: 'Thêm hành động',
    ActionUpdated: 'Cập nhật hành động',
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
    operationId: null
  };

  const state = {
    activeTab: 'cases', // 'cases' | 'brands'
    viewMode: 'table', // 'table' | 'board'
    filters: {
      q: '',
      brandId: '',
      stage: '',
      priority: '',
      sort: 'updated_desc',
      offset: 0,
      limit: 25
    },
    brands: [],
    cases: [],
    totalCases: null,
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
    if (attrs.value != null && 'value' in element) element.value = String(attrs.value);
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
    state.cases = [];
    state.totalCases = null;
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
    state.filters.offset = 0;
    activeNoteDraft = { caseId: null, body: '', operationId: null };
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
    if (!quiet) {
      state.loading = true;
      renderAll();
    }

    try {
      await Promise.allSettled([loadBrands(gen, actorId), loadCases(gen, actorId)]);
      if (!isMounted || gen !== currentFetchGen || actorId !== getCurrentActorId()) return;
      state.loading = false;
      renderAll();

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
      if (savedMode === 'board' || savedMode === 'table') {
        state.viewMode = savedMode;
      }
      const savedTab = localStorage.getItem(STORAGE_TAB_KEY);
      if (savedTab === 'brands' || savedTab === 'cases') {
        state.activeTab = savedTab;
      }
    } catch {}

    const container = el('div', { className: 'crm-container' },
      // Header (CRM-01)
      el('header', { className: 'crm-header' },
        el('div', { className: 'crm-header-main' },
          el('div', { className: 'crm-title-area' },
            el('div', { className: 'crm-title-row' },
              el('h1', { className: 'crm-heading' }, 'CRM thương hiệu'),
              el('span', { className: 'crm-scope-pill' }, 'Hồ sơ của tôi')
            ),
            el('p', { className: 'crm-subtitle' }, 'Hồ sơ và xử lý vấn đề')
          ),
          el('div', { className: 'crm-header-actions' },
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary',
              id: 'crm-refresh-btn',
              'aria-label': 'Làm mới toàn bộ dữ liệu CRM',
              onClick: () => refreshAll()
            },
              iconSvg('refresh'),
              el('span', {}, 'Làm mới')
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
        ),
        // Summary metrics strip (CRM-01 & Item 4)
        el('div', { className: 'crm-summary-strip', id: 'crm-summary-strip' })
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
              title: 'Xem dạng Kanban',
              onClick: () => switchViewMode('board')
            },
              iconSvg('board'),
              el('span', {}, 'Kanban')
            )
          )
        ),

        // Pagination Bar (CRM-02)
        el('div', { className: 'crm-pagination-bar', id: 'crm-pagination-bar' }),

        // Main List / Inspector Split (CRM-03 & CRM-06)
        el('div', { className: 'crm-cases-split' },
          el('div', { className: 'crm-cases-main' },
            el('div', { className: 'crm-table-wrapper', id: 'crm-table-container', hidden: state.viewMode !== 'table' }),
            el('div', { className: 'crm-board-wrapper', id: 'crm-board-container', hidden: state.viewMode !== 'board' })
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

      // View 2: Brands Directory View (CRM-04)
      el('div', {
        className: 'crm-view-brands-panel',
        id: 'crm-view-brands',
        role: 'tabpanel',
        'aria-labelledby': 'crm-tab-brands',
        tabIndex: 0,
        hidden: state.activeTab !== 'brands'
      },
        el('div', { className: 'crm-toolbar' },
          el('div', { className: 'crm-section-title' },
            el('strong', {}, 'Danh bạ thương hiệu đã theo dõi'),
            el('span', { className: 'crm-asof-note', id: 'crm-brands-count-label' }, '—')
          ),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-primary',
            onClick: () => openBrandDialog()
          },
            iconSvg('plus'),
            el('span', {}, 'Thêm thương hiệu')
          )
        ),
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
    return Boolean(state.filters.q || state.filters.brandId || state.filters.stage || state.filters.priority || state.filters.sort !== 'updated_desc');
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
    const tableContainer = document.getElementById('crm-table-container');
    const boardContainer = document.getElementById('crm-board-container');

    if (btnTable) {
      btnTable.classList.toggle('is-active', mode === 'table');
      btnTable.setAttribute('aria-checked', String(mode === 'table'));
    }
    if (btnBoard) {
      btnBoard.classList.toggle('is-active', mode === 'board');
      btnBoard.setAttribute('aria-checked', String(mode === 'board'));
    }
    if (tableContainer) tableContainer.hidden = mode !== 'table';
    if (boardContainer) boardContainer.hidden = mode !== 'board';

    renderCasesData();
  }

  function onSearchInput(query) {
    state.filters.q = query;
    state.filters.offset = 0;
    const resetBtn = document.getElementById('crm-filter-reset');
    if (resetBtn) resetBtn.hidden = !isFilterActive();

    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      const gen = ++currentFetchGen;
      const actorId = getCurrentActorId();
      loadCases(gen, actorId).then(() => {
        if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
          renderCasesData();
        }
      });
    }, 350);
  }

  function onFilterChange(field, value) {
    state.filters[field] = value;
    state.filters.offset = 0;
    const resetBtn = document.getElementById('crm-filter-reset');
    if (resetBtn) resetBtn.hidden = !isFilterActive();

    const gen = ++currentFetchGen;
    const actorId = getCurrentActorId();
    loadCases(gen, actorId).then(() => {
      if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
        renderCasesData();
      }
    });
  }

  function resetFilters() {
    state.filters.q = '';
    state.filters.brandId = '';
    state.filters.stage = '';
    state.filters.priority = '';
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

    const gen = ++currentFetchGen;
    const actorId = getCurrentActorId();
    loadCases(gen, actorId).then(() => {
      if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
        renderCasesData();
      }
    });
  }

  // --- Rendering Functions ---

  function renderAll() {
    const canCreate = !!currentActorId && currentActorId === getCurrentActorId() && !state.loading;
    const brandButton = document.getElementById('crm-new-brand-btn');
    const caseButton = document.getElementById('crm-new-case-btn');
    if (brandButton) brandButton.disabled = !canCreate;
    if (caseButton) caseButton.disabled = !canCreate || !!state.brandsError;
    ensureWorkspaceSkeleton();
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

    const kpiGrid = el('div', { className: 'crm-kpi-grid' },
      el('div', { className: `crm-kpi-card ${openCount > 0 ? 'is-info' : ''}` },
        el('span', { className: 'crm-kpi-label' }, 'Vấn đề đang mở'),
        el('span', { className: 'crm-kpi-value' }, openCasesText)
      ),
      el('div', { className: `crm-kpi-card ${overdueCount > 0 ? 'is-warning' : ''}` },
        el('span', { className: 'crm-kpi-label' }, 'Hành động quá hạn'),
        el('span', { className: 'crm-kpi-value' }, overdueActionsText)
      ),
      el('div', { className: `crm-kpi-card ${resolvedCount > 0 ? 'is-success' : ''}` },
        el('span', { className: 'crm-kpi-label' }, 'Đã giải quyết (30 ngày)'),
        el('span', { className: 'crm-kpi-value' }, resolvedCasesText)
      ),
      el('div', { className: 'crm-kpi-card' },
        el('span', { className: 'crm-kpi-label' }, 'Tổng thương hiệu'),
        el('span', { className: 'crm-kpi-value' }, totalBrandsText)
      )
    );

    const asOfDateText = summary?.asOfDate ? formatDate(summary.asOfDate) : (hasSummary ? getTodayVietnamString() : '—');
    const timeZoneText = summary?.timeZone || 'Asia/Ho_Chi_Minh';
    const note = el('p', { className: 'crm-asof-note' },
      iconSvg('clock', 12),
      el('span', {}, hasSummary
        ? `Số liệu tính đến ${asOfDateText} (${timeZoneText}) · Toàn bộ hồ sơ của bạn`
        : 'Đang kết nối số liệu tổng quan...'
      )
    );

    summaryStrip.appendChild(kpiGrid);
    summaryStrip.appendChild(note);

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

  // CRM-02 & CRM-03: Cases Data
  function renderCasesData() {
    renderPaginationBar();
    renderGlobalAlert();

    if (state.viewMode === 'table') {
      renderTable();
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

    const table = el('table', { className: 'crm-table' },
      el('caption', {}, 'Danh sách vấn đề thương hiệu'),
      el('thead', {},
        el('tr', {},
          el('th', { scope: 'col' }, 'Vấn đề'),
          el('th', { scope: 'col' }, 'Thương hiệu'),
          el('th', { scope: 'col' }, 'Giai đoạn'),
          el('th', { scope: 'col' }, 'Mức độ'),
          el('th', { scope: 'col' }, 'Hạn xử lý'),
          el('th', { scope: 'col' }, 'Tiến độ'),
          el('th', { scope: 'col' }, 'Thao tác')
        )
      )
    );

    const tbody = el('tbody', {});

    for (const item of state.cases) {
      const isSelected = item.id === state.selectedCaseId;
      const overdue = isOverdue(item.dueDate, item.stage);
      const stageInfo = STAGES[item.stage] || STAGES.New;
      const priorityInfo = PRIORITIES[item.priority] || PRIORITIES.Normal;
      const kindInfo = BRAND_KINDS[item.brandKind] || BRAND_KINDS.Business;

      const row = el('tr', {
        className: isSelected ? 'is-selected' : '',
        dataset: { caseId: item.id },
        onClick: () => loadCaseDetail(item.id)
      },
        // Col 1: Vấn đề (Title + Id)
        el('td', {},
          el('div', { className: 'crm-cell-title' },
            el('span', { className: 'crm-cell-title-text' }, item.title),
            el('span', { className: 'crm-cell-id' }, `ID: ${item.id.slice(0, 8)}`)
          )
        ),
        // Col 2: Thương hiệu
        el('td', {},
          el('div', { className: 'crm-cell-brand' },
            el('span', { style: 'font-weight: 500;' }, item.brandName || '—'),
            el('span', { className: `crm-badge crm-kind-badge` },
              iconSvg(kindInfo.icon, 11),
              el('span', {}, kindInfo.label)
            )
          )
        ),
        // Col 3: Giai đoạn
        el('td', {},
          el('span', { className: `crm-badge ${stageInfo.class}` }, `${stageInfo.symbol} ${stageInfo.label}`)
        ),
        // Col 4: Mức độ
        el('td', {},
          el('span', { className: `crm-badge ${priorityInfo.class}` }, `${priorityInfo.symbol} ${priorityInfo.label}`)
        ),
        // Col 5: Hạn xử lý
        el('td', {},
          el('span', { className: `crm-cell-due ${overdue ? 'is-overdue' : ''}` },
            overdue ? `⚠ Quá hạn: ${formatDate(item.dueDate)}` : formatDate(item.dueDate)
          )
        ),
        // Col 6: Tiến độ
        el('td', {},
          el('div', { className: 'crm-cell-progress' },
            el('span', {}, item.actionCount > 0 ? `${item.doneActions}/${item.actionCount} việc xong` : 'Chưa có việc'),
            el('span', { style: 'color: var(--bt-text-muted); font-size: 11px;' }, `${item.evidenceCount || 0} bằng chứng`)
          )
        ),
        // Col 7: Thao tác
        el('td', {},
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            'aria-label': `Mở chi tiết vấn đề: ${item.title}`,
            onClick: (e) => {
              e.stopPropagation();
              loadCaseDetail(item.id);
            }
          }, 'Mở chi tiết')
        )
      );

      tbody.appendChild(row);
    }

    table.appendChild(tbody);
    container.appendChild(table);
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

    const notice = el('div', { className: 'crm-board-notice' },
      iconSvg('alert', 13),
      el('span', {}, `Kanban hiển thị các mục trong trang hiện tại (Trang ${page} / ${totalPages} · ${state.cases.length} mục). Tổng cộng toàn bộ: ${total} vấn đề.`)
    );
    container.appendChild(notice);

    const columnsGrid = el('div', { className: 'crm-board-columns' });
    const stageKeys = ['New', 'InProgress', 'Waiting', 'Resolved'];

    for (const sKey of stageKeys) {
      const sInfo = STAGES[sKey];
      const columnItems = state.cases.filter(c => c.stage === sKey);

      const col = el('div', { className: 'crm-board-column', dataset: { stage: sKey } },
        el('div', { className: 'crm-column-header' },
          el('div', { className: 'crm-column-title' },
            el('span', { className: `crm-badge ${sInfo.class}` }, `${sInfo.symbol} ${sInfo.label}`)
          ),
          el('span', { className: 'crm-column-count' }, String(columnItems.length))
        ),
        el('div', { className: 'crm-column-cards' })
      );

      const cardsContainer = col.querySelector('.crm-column-cards');

      if (columnItems.length === 0) {
        cardsContainer.appendChild(el('div', { className: 'crm-board-empty' }, 'Không có mục nào'));
      } else {
        for (const item of columnItems) {
          const isSelected = item.id === state.selectedCaseId;
          const overdue = isOverdue(item.dueDate, item.stage);
          const priorityInfo = PRIORITIES[item.priority] || PRIORITIES.Normal;

          const card = el('div', {
            className: `crm-card ${isSelected ? 'is-selected' : ''}`,
            dataset: { caseId: item.id },
            onClick: () => loadCaseDetail(item.id)
          },
            el('div', { className: 'crm-card-top' },
              el('span', { style: 'font-size: 11px; font-weight: 600; color: var(--bt-text-secondary);' }, item.brandName || '—'),
              el('span', { className: `crm-badge ${priorityInfo.class}` }, `${priorityInfo.symbol} ${priorityInfo.label}`)
            ),
            el('h4', { className: 'crm-card-title' }, item.title),
            el('div', { className: 'crm-card-meta' },
              el('span', { className: overdue ? 'crm-cell-due is-overdue' : '' },
                item.dueDate ? (overdue ? `⚠ Quá hạn: ${formatDate(item.dueDate)}` : `Hạn: ${formatDate(item.dueDate)}`) : 'Chưa đặt hạn'
              ),
              el('span', {}, item.actionCount > 0 ? `✓ ${item.doneActions}/${item.actionCount}` : '0 việc')
            ),
            // Item 6: Stage Change selector with inline error / no alert()
            el('div', { className: 'crm-card-controls' },
              el('select', {
                className: 'crm-card-stage-select',
                'aria-label': `Chuyển giai đoạn cho vấn đề: ${item.title}`,
                value: item.stage,
                onClick: (e) => e.stopPropagation(),
                onChange: (e) => {
                  e.stopPropagation();
                  onQuickStageChange(item, e.target.value, e.target);
                }
              },
                el('option', { value: 'New' }, '● Mới'),
                el('option', { value: 'InProgress' }, '◐ Đang xử lý'),
                el('option', { value: 'Waiting' }, '◷ Chờ phản hồi'),
                el('option', { value: 'Resolved' }, '✓ Đã giải quyết')
              ),
              el('button', {
                type: 'button',
                className: 'crm-btn crm-btn-secondary crm-btn-sm',
                'aria-label': `Mở chi tiết vấn đề: ${item.title}`,
                onClick: (e) => {
                  e.stopPropagation();
                  loadCaseDetail(item.id);
                }
              }, 'Chi tiết')
            )
          );

          cardsContainer.appendChild(card);
        }
      }

      columnsGrid.appendChild(col);
    }

    container.appendChild(columnsGrid);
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

  function renderLoadingElement(text = 'Đang tải...') {
    return el('div', { className: 'crm-loading-state' },
      el('div', { className: 'crm-spinner', 'aria-hidden': 'true' }),
      el('span', {}, text)
    );
  }

  // --- Item 6: Quick Stage Change without alert() ---
  async function onQuickStageChange(caseItem, newStage, selectElement) {
    if (caseItem.stage === newStage) return;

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

  // --- CRM-04 & Item 4: Brand Directory View with error handling ---
  function renderBrandsDirectory() {
    const grid = document.getElementById('crm-brands-grid');
    const countLabel = document.getElementById('crm-brands-count-label');
    if (!grid) return;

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
      grid.appendChild(el('div', { className: 'crm-empty-state', style: 'grid-column: 1 / -1;' },
        el('span', { className: 'crm-empty-icon' }, iconSvg('building', 28)),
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

    for (const b of state.brands) {
      const kindInfo = BRAND_KINDS[b.kind] || BRAND_KINDS.Business;
      const safeWeb = sanitizeUrl(b.website);

      const card = el('div', { className: 'crm-brand-card', dataset: { brandId: b.id } },
        el('div', { className: 'crm-brand-card-top' },
          el('h3', { className: 'crm-brand-name' }, b.name),
          el('span', { className: `crm-badge crm-kind-badge` },
            iconSvg(kindInfo.icon, 11),
            el('span', {}, kindInfo.label)
          )
        ),
        safeWeb ? el('a', {
          href: safeWeb,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'crm-brand-website'
        },
          iconSvg('external', 12),
          el('span', {}, safeWeb)
        ) : null,
        b.description ? el('p', { className: 'crm-brand-desc' }, b.description) : null,
        el('div', { className: 'crm-brand-card-bottom' },
          el('span', { className: 'crm-brand-cases-stat' },
            iconSvg('folder', 12),
            el('span', {}, `${b.openCases ?? 0} vấn đề đang mở`)
          ),
          el('div', { style: 'display: flex; gap: 6px;' },
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary crm-btn-sm',
              'aria-label': `Nhận diện thương hiệu: ${b.name}`,
              onClick: () => window.BrandTrackerIdentity?.open({ id: b.id, name: b.name })
            }, 'Nhận diện'),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary crm-btn-sm',
              onClick: () => filterCasesByBrand(b.id)
            }, 'Xem vấn đề'),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary crm-btn-sm',
              onClick: () => openBrandDialog(b)
            }, 'Chỉnh sửa')
          )
        )
      );

      grid.appendChild(card);
    }
  }

  function filterCasesByBrand(brandId) {
    state.filters.brandId = brandId;
    state.filters.offset = 0;
    const brandSelect = document.getElementById('crm-filter-brand');
    if (brandSelect) brandSelect.value = brandId;
    const resetBtn = document.getElementById('crm-filter-reset');
    if (resetBtn) resetBtn.hidden = !isFilterActive();

    window.showPage?.('crm');
    switchMainTab('cases');
    const gen = ++currentFetchGen;
    const actorId = getCurrentActorId();
    loadCases(gen, actorId).then(() => {
      if (isMounted && gen === currentFetchGen && actorId === getCurrentActorId()) {
        renderCasesData();
      }
    });
  }

  // --- CRM-06 & CRM-07: Record Details Inspector Panel ---
  function renderInspector() {
    const inspector = document.getElementById('crm-case-inspector');
    if (!inspector) return;

    if (!state.selectedCaseId) {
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

    const c = detail.record;
    const brand = detail.brand;
    const stageInfo = STAGES[c.stage] || STAGES.New;
    const priorityInfo = PRIORITIES[c.priority] || PRIORITIES.Normal;
    const kindInfo = BRAND_KINDS[c.brandKind] || BRAND_KINDS.Business;
    const overdue = isOverdue(c.dueDate, c.stage);

    // Inspector Header
    const header = el('div', { className: 'crm-inspector-header' },
      el('div', { className: 'crm-inspector-nav' },
        el('div', { style: 'display: flex; gap: 6px; align-items: center;' },
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            'aria-label': 'Đóng bảng chi tiết',
            onClick: () => closeInspector()
          },
            iconSvg('close', 12),
            el('span', {}, 'Đóng')
          ),
          el('span', { className: `crm-badge ${stageInfo.class}` }, `${stageInfo.symbol} ${stageInfo.label}`),
          el('span', { className: `crm-badge ${priorityInfo.class}` }, `${priorityInfo.symbol} ${priorityInfo.label}`)
        ),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          onClick: () => openCaseDialog(c)
        }, 'Chỉnh sửa')
      ),
      el('h2', { className: 'crm-inspector-title', id: 'crm-inspector-title' }, c.title),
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
      id: 'crm-inspector-feedback',
      role: 'status',
      'aria-live': 'polite',
      hidden: true
    });

    // Properties summary bar
    const propsBar = el('div', { className: 'crm-inspector-props' },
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
        el('span', { className: 'crm-prop-label' }, 'Ngày tạo'),
        el('span', { className: 'crm-prop-value' }, formatDateTime(c.createdUtc))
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

    const inspectorTabIds = [
      'crm-insp-tab-overview',
      'crm-insp-tab-actions',
      'crm-insp-tab-evidence',
      'crm-insp-tab-activity'
    ];

    // Inspector Tabs with Arrow Navigation (Item 8)
    const tabsList = el('div', {
      className: 'crm-inspector-tabs',
      role: 'tablist',
      'aria-label': 'Nội dung chi tiết hồ sơ',
      onKeydown: (e) => handleTablistKeydown(e, inspectorTabIds)
    },
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'overview' ? 'is-active' : ''}`,
        id: 'crm-insp-tab-overview',
        role: 'tab',
        'aria-selected': state.inspectorTab === 'overview',
        tabIndex: state.inspectorTab === 'overview' ? 0 : -1,
        onClick: () => switchInspectorTab('overview')
      }, 'Tổng quan'),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'actions' ? 'is-active' : ''}`,
        id: 'crm-insp-tab-actions',
        role: 'tab',
        'aria-selected': state.inspectorTab === 'actions',
        tabIndex: state.inspectorTab === 'actions' ? 0 : -1,
        onClick: () => switchInspectorTab('actions')
      }, `Hành động (${detail.actions?.length || 0})`),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'evidence' ? 'is-active' : ''}`,
        id: 'crm-insp-tab-evidence',
        role: 'tab',
        'aria-selected': state.inspectorTab === 'evidence',
        tabIndex: state.inspectorTab === 'evidence' ? 0 : -1,
        onClick: () => switchInspectorTab('evidence')
      }, `Bằng chứng (${detail.evidence?.length || 0})`),
      el('button', {
        type: 'button',
        className: `crm-inspector-tab ${state.inspectorTab === 'activity' ? 'is-active' : ''}`,
        id: 'crm-insp-tab-activity',
        role: 'tab',
        'aria-selected': state.inspectorTab === 'activity',
        tabIndex: state.inspectorTab === 'activity' ? 0 : -1,
        onClick: () => switchInspectorTab('activity')
      }, `Hoạt động (${detail.activity?.length || 0})`)
    );

    const body = el('div', {
      className: 'crm-inspector-body',
      role: 'tabpanel',
      tabIndex: 0,
      'aria-labelledby': `crm-insp-tab-${state.inspectorTab}`
    });

    if (state.inspectorTab === 'overview') {
      renderOverviewTab(body, c, brand, detail);
    } else if (state.inspectorTab === 'actions') {
      renderActionsTab(body, c, detail.actions || []);
    } else if (state.inspectorTab === 'evidence') {
      renderEvidenceTab(body, c, detail.evidence || []);
    } else if (state.inspectorTab === 'activity') {
      renderActivityTab(body, c, detail.activity || []);
    }

    inspector.appendChild(header);
    inspector.appendChild(feedbackBanner);
    inspector.appendChild(propsBar);
    inspector.appendChild(tabsList);
    inspector.appendChild(body);
  }

  function showInspectorFeedback(message, type = 'info') {
    const fb = document.getElementById('crm-inspector-feedback');
    if (!fb) return;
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

  // 1. Overview Tab
  function renderOverviewTab(container, caseRecord, brand, detail) {
    const descSection = el('div', { className: 'crm-inspector-section' },
      el('div', { className: 'crm-inspector-section-header' },
        el('h3', {}, 'Mô tả vấn đề')
      ),
      el('p', { className: 'crm-desc-text' }, caseRecord.description || 'Chưa có mô tả chi tiết cho vấn đề này.')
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

  // 2. Actions Tab (Item 6: mutation controls disable + no alert)
  function renderActionsTab(container, caseRecord, actions) {
    const isResolved = caseRecord.stage === 'Resolved';

    const header = el('div', { className: 'crm-inspector-section-header' },
      el('h3', {}, 'Hành động cần làm'),
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        disabled: isResolved,
        title: isResolved ? 'Không thể thêm hành động khi vấn đề đã giải quyết' : 'Thêm hành động mới',
        onClick: () => openActionDialog(null, caseRecord.id)
      },
        iconSvg('plus', 12),
        el('span', {}, 'Thêm hành động')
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

    for (const act of actions) {
      const isDone = act.status === 'Done';
      const statusInfo = ACTION_STATUSES[act.status] || ACTION_STATUSES.Todo;

      const checkbox = el('input', {
        type: 'checkbox',
        checked: isDone,
        'aria-label': `Đánh dấu hoàn thành: ${act.title}`,
        onChange: (e) => toggleActionStatus(caseRecord, act, e.target.checked, checkbox)
      });

      const item = el('div', { className: `crm-action-item ${isDone ? 'is-done' : ''}` },
        el('div', { className: 'crm-action-main' },
          el('label', { className: 'crm-action-title-area' },
            checkbox,
            el('span', { className: 'crm-action-title' }, act.title)
          ),
          el('div', { style: 'display: flex; align-items: center; gap: 6px;' },
            el('span', { className: `crm-badge ${statusInfo.class}` }, `${statusInfo.symbol} ${statusInfo.label}`),
            el('button', {
              type: 'button',
              className: 'crm-btn crm-btn-secondary crm-btn-sm',
              style: 'padding: 2px 6px; min-height: 24px; font-size: 11px;',
              onClick: () => openActionDialog(act, caseRecord.id)
            }, 'Sửa')
          )
        ),
        act.notes ? el('p', { className: 'crm-action-notes' }, act.notes) : null,
        act.dueDate ? el('div', { style: 'font-size: 11px; color: var(--bt-text-muted); padding-left: 22px;' },
          `Hạn: ${formatDate(act.dueDate)}`
        ) : null
      );

      list.appendChild(item);
    }

    container.appendChild(list);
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

  // 3. Evidence Tab (CRM-07)
  function renderEvidenceTab(container, caseRecord, evidenceList) {
    const header = el('div', { className: 'crm-inspector-section-header' },
      el('h3', {}, 'Bằng chứng & Đối chiếu'),
      el('button', {
        type: 'button',
        className: 'crm-btn crm-btn-secondary crm-btn-sm',
        onClick: () => openEvidenceDialog(null, caseRecord.id)
      },
        iconSvg('plus', 12),
        el('span', {}, 'Thêm bằng chứng')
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

    for (const ev of evidenceList) {
      const safeUrl = sanitizeUrl(ev.url);

      const item = el('div', { className: 'crm-evidence-item' },
        el('div', { className: 'crm-evidence-header' },
          el('span', { className: 'crm-evidence-title' }, ev.title),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            style: 'padding: 2px 6px; min-height: 24px; font-size: 11px;',
            onClick: () => openEvidenceDialog(ev, caseRecord.id)
          }, 'Sửa')
        ),
        safeUrl ? el('a', {
          href: safeUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'crm-evidence-link'
        },
          iconSvg('external', 12),
          el('span', {}, safeUrl)
        ) : null,
        ev.note ? el('p', { className: 'crm-evidence-note' }, ev.note) : null
      );

      list.appendChild(item);
      if (ev.source) {
        const source = ev.source;
        const labels = { Fresh: 'Nguồn còn hiệu lực', Stale: 'Nguồn hoặc ngữ cảnh đã thay đổi', ReviewChanged: 'Cần duyệt lại nguồn', Unavailable: 'Nguồn không còn khả dụng hoặc mất quyền đọc' };
        item.appendChild(el('p', { className: 'crm-evidence-note' }, `${labels[source.status] || labels.Unavailable} · Bản nguồn ${source.contentVersion} · Lần duyệt ${source.reviewRevision}`));
        if (source.status === 'Fresh' && source.quote) {
          item.appendChild(el('blockquote', { className: 'crm-source-quote' }, source.quote));
          const url = sanitizeUrl(source.url);
          if (url) item.appendChild(el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Mở nguồn ↗'));
          if (source.contentId && source.postId) item.appendChild(el('button', { type: 'button', className: 'crm-btn crm-btn-secondary crm-btn-sm', onClick: () => window.ThreadEvidenceWorkspace?.openSelection(source.postId, [source.contentId], caseRecord.brandId) }, 'Mở phản hồi đã duyệt'));
        }
        if (source.contextIncomplete) item.appendChild(el('p', { className: 'crm-evidence-note' }, 'Có phần ngữ cảnh còn thiếu.'));
      }
    }

    container.appendChild(list);
  }

  // 4. Activity & Notes Tab (CRM-07 & Item 6, 7)
  function renderActivityTab(container, caseRecord, activities) {
    const feedbackEl = el('div', {
      className: 'crm-alert crm-alert-error',
      id: 'crm-note-feedback',
      style: 'font-size: 12px; margin-bottom: 6px;',
      hidden: true
    });

    const composer = el('div', { className: 'crm-note-composer' },
      el('label', { htmlFor: 'crm-note-body', style: 'font-size: 12px; font-weight: 600;' }, 'Thêm ghi chú nội bộ'),
      feedbackEl,
      el('textarea', {
        className: 'crm-form-textarea',
        id: 'crm-note-body',
        placeholder: 'Ghi chép tiến độ, nội dung trao đổi hoặc lưu ý nội bộ...',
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
          id: 'crm-submit-note-btn',
          onClick: () => submitNote(caseRecord.id)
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

    for (const act of activities) {
      const kindLabel = ACTIVITY_KINDS[act.kind] || act.kind;
      const isNote = act.kind === 'Note';

      const item = el('div', { className: 'crm-timeline-item' },
        el('div', { className: 'crm-timeline-dot' }),
        el('div', { className: 'crm-timeline-header' },
          el('span', { className: `crm-badge ${isNote ? 'crm-kind-badge' : 'crm-stage-new'}` }, kindLabel),
          el('span', { className: 'crm-timeline-actor' }, act.actorName || 'Người dùng'),
          el('span', { className: 'crm-timeline-time' }, formatDateTime(act.createdUtc))
        ),
        el('div', { className: 'crm-timeline-content' }, act.summary || '')
      );

      timeline.appendChild(item);
    }

    container.appendChild(timeline);
  }

  // Item 6 & 7: Idempotent note retry without alert()
  async function submitNote(caseId) {
    const input = document.getElementById('crm-note-body');
    const btn = document.getElementById('crm-submit-note-btn');
    const feedback = document.getElementById('crm-note-feedback');
    if (!input || !btn) return;

    const body = input.value.trim();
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

    const actorId = getCurrentActorId();

    try {
      await apiCall(`/api/crm/cases/${caseId}/notes/${activeNoteDraft.operationId}`, 'PUT', { body });
      if (!isMounted || actorId !== getCurrentActorId()) return;

      // Confirmed success: reset draft operation ID and clear input
      activeNoteDraft = { caseId: null, body: '', operationId: null };
      input.value = '';
      announce('Đã lưu ghi chú nội bộ.');
      showInspectorFeedback('Đã lưu ghi chú nội bộ thành công.', 'success');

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

  // Brand Dialog (Item 5: 409 recovery)
  function openBrandDialog(brand = null) {
    previouslyFocusedElement = document.activeElement;
    const dialog = document.getElementById('crm-brand-dialog');
    if (!dialog) return;

    clearElement(dialog);

    const isEdit = !!brand;
    let draftRevision = isEdit ? brand.revision : 0;
    const brandId = isEdit ? brand.id : generateUUID();

    const form = el('form', { method: 'dialog', onSubmit: (e) => e.preventDefault() },
      el('div', { className: 'crm-dialog-header' },
        el('h2', { id: 'crm-brand-dialog-title' }, isEdit ? 'Chỉnh sửa thương hiệu' : 'Thương hiệu mới'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          'aria-label': 'Đóng',
          onClick: () => dialog.close()
        },
          iconSvg('close', 12)
        )
      ),
      el('div', { className: 'crm-dialog-body' },
        el('div', { className: 'crm-alert crm-alert-error', id: 'crm-brand-dialog-error', hidden: true }),
        el('div', { className: 'crm-recovery-box', id: 'crm-brand-recovery-box', hidden: true },
          el('p', {}, 'Dữ liệu thương hiệu đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.'),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            onClick: async () => {
              try {
                const refreshed = await apiCall('/api/crm/brands');
                const matched = (refreshed || []).find(b => b.id === brandId);
                if (matched) {
                  draftRevision = matched.revision;
                  const errEl = document.getElementById('crm-brand-dialog-error');
                  if (errEl) {
                    errEl.className = 'crm-alert crm-alert-info';
                    errEl.textContent = `Đã cập nhật phiên bản mới (v${draftRevision}). Bạn có thể bấm "Lưu thay đổi".`;
                    errEl.hidden = false;
                  }
                  document.getElementById('crm-brand-recovery-box').hidden = true;
                }
              } catch {}
            }
          }, 'Tải phiên bản mới, giữ bản nháp')
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-b-name' }, 'Tên thương hiệu / tổ chức'),
          el('input', {
            type: 'text',
            className: 'crm-form-input',
            id: 'crm-b-name',
            required: true,
            maxLength: 120,
            value: isEdit ? brand.name : ''
          })
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-b-kind' }, 'Loại hình'),
          el('select', { className: 'crm-select', id: 'crm-b-kind' },
            el('option', { value: 'Business', selected: isEdit && brand.kind === 'Business' }, 'Doanh nghiệp'),
            el('option', { value: 'Product', selected: isEdit && brand.kind === 'Product' }, 'Sản phẩm'),
            el('option', { value: 'PublicPerson', selected: isEdit && brand.kind === 'PublicPerson' }, 'Cá nhân công chúng')
          )
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-b-website' }, 'Website chính thức'),
          el('input', {
            type: 'url',
            className: 'crm-form-input',
            id: 'crm-b-website',
            placeholder: 'https://example.com',
            maxLength: 2048,
            value: isEdit ? (brand.website || '') : ''
          }),
          el('p', { className: 'crm-form-hint' }, 'URL tuyệt đối bắt đầu bằng http:// hoặc https://.')
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-b-desc' }, 'Mô tả tóm tắt'),
          el('textarea', {
            className: 'crm-form-textarea',
            id: 'crm-b-desc',
            rows: 3,
            maxLength: 2000,
            value: isEdit ? (brand.description || '') : ''
          })
        )
      ),
      el('div', { className: 'crm-dialog-footer' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => dialog.close()
        }, 'Hủy'),
        el('button', {
          type: 'submit',
          className: 'crm-btn crm-btn-primary',
          id: 'crm-b-submit',
          onClick: () => saveBrand(brandId, () => draftRevision, dialog)
        }, isEdit ? 'Lưu thay đổi' : 'Tạo thương hiệu')
      )
    );

    dialog.appendChild(form);
    dialog.showModal();

    const nameInput = document.getElementById('crm-b-name');
    if (nameInput) nameInput.focus();

    dialog.addEventListener('close', () => {
      if (previouslyFocusedElement) previouslyFocusedElement.focus();
    }, { once: true });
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

  // Case Dialog (Item 5: 409 recovery & Item 8: accessibility)
  function openCaseDialog(caseRecord = null, targetStage = null) {
    previouslyFocusedElement = document.activeElement;
    const dialog = document.getElementById('crm-case-dialog');
    if (!dialog) return;

    clearElement(dialog);

    const isEdit = !!caseRecord;
    let draftRevision = isEdit ? caseRecord.revision : 0;
    const caseId = isEdit ? caseRecord.id : generateUUID();
    const initialStage = targetStage || (isEdit ? caseRecord.stage : 'New');

    const form = el('form', { method: 'dialog', onSubmit: (e) => e.preventDefault() },
      el('div', { className: 'crm-dialog-header' },
        el('h2', { id: 'crm-case-dialog-title' }, isEdit ? 'Chỉnh sửa hồ sơ vấn đề' : 'Tạo hồ sơ vấn đề mới'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          'aria-label': 'Đóng',
          onClick: () => dialog.close()
        },
          iconSvg('close', 12)
        )
      ),
      el('div', { className: 'crm-dialog-body' },
        el('div', { className: 'crm-alert crm-alert-error', id: 'crm-case-dialog-error', hidden: true }),

        // Item 5: 409 Revision Recovery Box
        el('div', { className: 'crm-recovery-box', id: 'crm-case-recovery-box', hidden: true },
          el('p', {}, 'Hồ sơ đã thay đổi trên máy chủ (phiên bản mới hơn). Toàn bộ nội dung bạn vừa nhập đã được giữ nguyên.'),
          el('div', { id: 'crm-case-recovery-info', style: 'font-size: 12px; margin-bottom: 4px;' }),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            onClick: async () => {
              try {
                const refreshed = await apiCall(`/api/crm/cases/${caseId}`);
                if (refreshed?.record) {
                  draftRevision = refreshed.record.revision;
                  const recoveryInfo = document.getElementById('crm-case-recovery-info');
                  if (recoveryInfo) {
                    recoveryInfo.textContent = `Máy chủ đang ở phiên bản ${draftRevision} (cập nhật ${formatDateTime(refreshed.record.updatedUtc)}). Bạn có thể xem lại bản nháp và bấm "Lưu thay đổi".`;
                  }
                  const errEl = document.getElementById('crm-case-dialog-error');
                  if (errEl) {
                    errEl.className = 'crm-alert crm-alert-info';
                    errEl.textContent = `Đã nạp phiên bản v${draftRevision} cho bản nháp. Sẵn sàng lưu.`;
                    errEl.hidden = false;
                  }
                }
              } catch (rErr) {
                const errEl = document.getElementById('crm-case-dialog-error');
                if (errEl) {
                  errEl.textContent = `Không thể tải phiên bản mới: ${rErr.message}`;
                  errEl.hidden = false;
                }
              }
            }
          }, 'Tải phiên bản mới, giữ bản nháp')
        ),

        // Brand Selector
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-c-brand' }, 'Thương hiệu'),
          state.brands.length === 0
            ? el('div', { className: 'crm-alert crm-alert-warning', style: 'font-size: 12px;' },
                'Bạn chưa có thương hiệu nào. ',
                el('button', {
                  type: 'button',
                  className: 'crm-btn crm-btn-secondary crm-btn-sm',
                  onClick: () => {
                    dialog.close();
                    openBrandDialog();
                  }
                },
                  iconSvg('plus', 11),
                  el('span', {}, 'Tạo thương hiệu trước')
                )
              )
            : el('select', { className: 'crm-select', id: 'crm-c-brand', required: true },
                state.brands.map(b => el('option', {
                  value: b.id,
                  selected: isEdit ? b.id === caseRecord.brandId : (state.filters.brandId === b.id)
                }, `${b.name} (${BRAND_KINDS[b.kind]?.label || b.kind})`))
              )
        ),

        // Title
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-c-title' }, 'Tiêu đề vấn đề'),
          el('input', {
            type: 'text',
            className: 'crm-form-input',
            id: 'crm-c-title',
            required: true,
            maxLength: 160,
            value: isEdit ? caseRecord.title : ''
          })
        ),

        // Stage & Priority Row
        el('div', { className: 'crm-form-row' },
          el('div', { className: 'crm-form-group' },
            el('label', { className: 'crm-form-label', htmlFor: 'crm-c-stage' }, 'Giai đoạn'),
            el('select', {
              className: 'crm-select',
              id: 'crm-c-stage',
              onChange: (e) => onCaseDialogStageChange(e.target.value)
            },
              el('option', { value: 'New', selected: initialStage === 'New' }, '● Mới'),
              el('option', { value: 'InProgress', selected: initialStage === 'InProgress' }, '◐ Đang xử lý'),
              el('option', { value: 'Waiting', selected: initialStage === 'Waiting' }, '◷ Chờ phản hồi'),
              el('option', { value: 'Resolved', selected: initialStage === 'Resolved' }, '✓ Đã giải quyết')
            )
          ),
          el('div', { className: 'crm-form-group' },
            el('label', { className: 'crm-form-label', htmlFor: 'crm-c-priority' }, 'Mức độ ưu tiên'),
            el('select', { className: 'crm-select', id: 'crm-c-priority' },
              el('option', { value: 'Low', selected: isEdit && caseRecord.priority === 'Low' }, '↓ Thấp'),
              el('option', { value: 'Normal', selected: !isEdit || caseRecord.priority === 'Normal' }, '→ Bình thường'),
              el('option', { value: 'High', selected: isEdit && caseRecord.priority === 'High' }, '↑ Cao'),
              el('option', { value: 'Critical', selected: isEdit && caseRecord.priority === 'Critical' }, '▲ Khẩn cấp')
            )
          )
        ),

        // Due Date
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-c-duedate' }, 'Hạn xử lý'),
          el('input', {
            type: 'date',
            className: 'crm-form-input',
            id: 'crm-c-duedate',
            value: isEdit && caseRecord.dueDate ? caseRecord.dueDate : ''
          })
        ),

        // Description
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-c-desc' }, 'Mô tả chi tiết'),
          el('textarea', {
            className: 'crm-form-textarea',
            id: 'crm-c-desc',
            rows: 3,
            maxLength: 4000,
            value: isEdit ? (caseRecord.description || '') : ''
          })
        ),

        // Resolution Text (Visible & Required when Stage is Resolved)
        el('div', {
          className: 'crm-form-group',
          id: 'crm-c-resolution-group',
          hidden: initialStage !== 'Resolved'
        },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-c-resolution' }, 'Kết quả giải quyết vấn đề'),
          el('textarea', {
            className: 'crm-form-textarea',
            id: 'crm-c-resolution',
            rows: 3,
            maxLength: 4000,
            placeholder: 'Mô tả phương án và kết quả đã xử lý (tối thiểu 10 ký tự)...',
            value: isEdit ? (caseRecord.resolution || '') : ''
          }),
          el('p', { className: 'crm-form-hint' }, 'Bắt buộc nhập ít nhất 10 ký tự và tất cả hành động phải hoàn thành.')
        )
      ),
      el('div', { className: 'crm-dialog-footer' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => dialog.close()
        }, 'Hủy'),
        el('button', {
          type: 'submit',
          className: 'crm-btn crm-btn-primary',
          id: 'crm-c-submit',
          disabled: state.brands.length === 0,
          onClick: () => saveCase(caseId, () => draftRevision, dialog, isEdit)
        }, isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ')
      )
    );

    dialog.appendChild(form);
    dialog.showModal();

    const titleInput = document.getElementById('crm-c-title');
    if (titleInput) titleInput.focus();

    dialog.addEventListener('close', () => {
      if (previouslyFocusedElement) previouslyFocusedElement.focus();
    }, { once: true });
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

  // Action Dialog (Item 5: 409 recovery & Item 8: accessibility)
  function openActionDialog(action = null, caseId) {
    previouslyFocusedElement = document.activeElement;
    const dialog = document.getElementById('crm-action-dialog');
    if (!dialog) return;

    clearElement(dialog);

    const isEdit = !!action;
    let draftRevision = isEdit ? action.revision : 0;
    const actionId = isEdit ? action.id : generateUUID();

    const form = el('form', { method: 'dialog', onSubmit: (e) => e.preventDefault() },
      el('div', { className: 'crm-dialog-header' },
        el('h2', { id: 'crm-action-dialog-title' }, isEdit ? 'Chỉnh sửa hành động' : 'Thêm hành động mới'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          'aria-label': 'Đóng',
          onClick: () => dialog.close()
        },
          iconSvg('close', 12)
        )
      ),
      el('div', { className: 'crm-dialog-body' },
        el('div', { className: 'crm-alert crm-alert-error', id: 'crm-action-dialog-error', hidden: true }),
        el('div', { className: 'crm-recovery-box', id: 'crm-action-recovery-box', hidden: true },
          el('p', {}, 'Hành động đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.'),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            onClick: async () => {
              try {
                const refreshed = await apiCall(`/api/crm/cases/${caseId}`);
                const matched = (refreshed?.actions || []).find(a => a.id === actionId);
                if (matched) {
                  draftRevision = matched.revision;
                  const errEl = document.getElementById('crm-action-dialog-error');
                  if (errEl) {
                    errEl.className = 'crm-alert crm-alert-info';
                    errEl.textContent = `Đã nạp phiên bản mới (v${draftRevision}). Bạn có thể bấm "Lưu thay đổi".`;
                    errEl.hidden = false;
                  }
                  document.getElementById('crm-action-recovery-box').hidden = true;
                }
              } catch {}
            }
          }, 'Tải phiên bản mới, giữ bản nháp')
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-act-title' }, 'Tên hành động'),
          el('input', {
            type: 'text',
            className: 'crm-form-input',
            id: 'crm-act-title',
            required: true,
            maxLength: 160,
            value: isEdit ? action.title : ''
          })
        ),
        el('div', { className: 'crm-form-row' },
          el('div', { className: 'crm-form-group' },
            el('label', { className: 'crm-form-label', htmlFor: 'crm-act-status' }, 'Trạng thái'),
            el('select', { className: 'crm-select', id: 'crm-act-status' },
              el('option', { value: 'Todo', selected: !isEdit || action.status === 'Todo' }, '○ Cần làm'),
              el('option', { value: 'InProgress', selected: isEdit && action.status === 'InProgress' }, '◐ Đang làm'),
              el('option', { value: 'Done', selected: isEdit && action.status === 'Done' }, '✓ Hoàn thành')
            )
          ),
          el('div', { className: 'crm-form-group' },
            el('label', { className: 'crm-form-label', htmlFor: 'crm-act-duedate' }, 'Hạn hoàn thành'),
            el('input', {
              type: 'date',
              className: 'crm-form-input',
              id: 'crm-act-duedate',
              value: isEdit && action.dueDate ? action.dueDate : ''
            })
          )
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-act-notes' }, 'Ghi chú / Lưu ý'),
          el('textarea', {
            className: 'crm-form-textarea',
            id: 'crm-act-notes',
            rows: 3,
            maxLength: 2000,
            value: isEdit ? (action.notes || '') : ''
          })
        )
      ),
      el('div', { className: 'crm-dialog-footer' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => dialog.close()
        }, 'Hủy'),
        el('button', {
          type: 'submit',
          className: 'crm-btn crm-btn-primary',
          id: 'crm-act-submit',
          onClick: () => saveAction(caseId, actionId, () => draftRevision, dialog)
        }, isEdit ? 'Lưu thay đổi' : 'Thêm hành động')
      )
    );

    dialog.appendChild(form);
    dialog.showModal();

    const titleInput = document.getElementById('crm-act-title');
    if (titleInput) titleInput.focus();

    dialog.addEventListener('close', () => {
      if (previouslyFocusedElement) previouslyFocusedElement.focus();
    }, { once: true });
  }

  async function saveAction(caseId, actionId, getRevision, dialog) {
    const actorId = getCurrentActorId();
    if (!isMounted || !actorId || actorId !== currentActorId) return;
    const errorEl = document.getElementById('crm-action-dialog-error');
    const recoveryBox = document.getElementById('crm-action-recovery-box');
    const submitBtn = document.getElementById('crm-act-submit');
    const title = document.getElementById('crm-act-title')?.value.trim();
    const status = document.getElementById('crm-act-status')?.value;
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

  // Evidence Dialog (Item 5: 409 recovery & Item 8: accessibility)
  function openEvidenceDialog(evidence = null, caseId) {
    previouslyFocusedElement = document.activeElement;
    const dialog = document.getElementById('crm-evidence-dialog');
    if (!dialog) return;

    clearElement(dialog);

    const isEdit = !!evidence;
    let draftRevision = isEdit ? evidence.revision : 0;
    const evidenceId = isEdit ? evidence.id : generateUUID();

    const form = el('form', { method: 'dialog', onSubmit: (e) => e.preventDefault() },
      el('div', { className: 'crm-dialog-header' },
        el('h2', { id: 'crm-evidence-dialog-title' }, isEdit ? 'Chỉnh sửa bằng chứng' : 'Thêm bằng chứng đối chiếu'),
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary crm-btn-sm',
          'aria-label': 'Đóng',
          onClick: () => dialog.close()
        },
          iconSvg('close', 12)
        )
      ),
      el('div', { className: 'crm-dialog-body' },
        el('div', { className: 'crm-alert crm-alert-error', id: 'crm-evidence-dialog-error', hidden: true }),
        el('div', { className: 'crm-recovery-box', id: 'crm-evidence-recovery-box', hidden: true },
          el('p', {}, 'Bằng chứng đã thay đổi trên máy chủ. Toàn bộ nội dung bạn nhập đã được giữ nguyên.'),
          el('button', {
            type: 'button',
            className: 'crm-btn crm-btn-secondary crm-btn-sm',
            onClick: async () => {
              try {
                const refreshed = await apiCall(`/api/crm/cases/${caseId}`);
                const matched = (refreshed?.evidence || []).find(ev => ev.id === evidenceId);
                if (matched) {
                  draftRevision = matched.revision;
                  const errEl = document.getElementById('crm-evidence-dialog-error');
                  if (errEl) {
                    errEl.className = 'crm-alert crm-alert-info';
                    errEl.textContent = `Đã nạp phiên bản mới (v${draftRevision}). Bạn có thể bấm "Lưu thay đổi".`;
                    errEl.hidden = false;
                  }
                  document.getElementById('crm-evidence-recovery-box').hidden = true;
                }
              } catch {}
            }
          }, 'Tải phiên bản mới, giữ bản nháp')
        ),
        el('div', { className: 'crm-user-supplied-tag', style: 'margin-bottom: 6px;' },
          iconSvg('evidence', 12),
          el('span', {}, 'Nguồn do bạn cung cấp · (Không phải nguồn do AI xác thực)')
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label is-required', htmlFor: 'crm-ev-title' }, 'Tiêu đề bằng chứng'),
          el('input', {
            type: 'text',
            className: 'crm-form-input',
            id: 'crm-ev-title',
            required: true,
            maxLength: 160,
            value: isEdit ? evidence.title : ''
          })
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-ev-url' }, 'URL nguồn (tùy chọn)'),
          el('input', {
            type: 'url',
            className: 'crm-form-input',
            id: 'crm-ev-url',
            placeholder: 'https://example.com/post/123',
            maxLength: 2048,
            value: isEdit ? (evidence.url || '') : ''
          }),
          el('p', { className: 'crm-form-hint' }, 'Chỉ chấp nhận URL tuyệt đối http:// hoặc https://. Không tự động tải trang.')
        ),
        el('div', { className: 'crm-form-group' },
          el('label', { className: 'crm-form-label', htmlFor: 'crm-ev-note' }, 'Nội dung trích dẫn / Ghi chú đối chiếu'),
          el('textarea', {
            className: 'crm-form-textarea',
            id: 'crm-ev-note',
            rows: 4,
            maxLength: 4000,
            value: isEdit ? (evidence.note || '') : ''
          }),
          el('p', { className: 'crm-form-hint' }, 'Bắt buộc có URL hợp lệ hoặc ghi chú có độ dài từ 10 ký tự trở lên.')
        )
      ),
      el('div', { className: 'crm-dialog-footer' },
        el('button', {
          type: 'button',
          className: 'crm-btn crm-btn-secondary',
          onClick: () => dialog.close()
        }, 'Hủy'),
        el('button', {
          type: 'submit',
          className: 'crm-btn crm-btn-primary',
          id: 'crm-ev-submit',
          onClick: () => saveEvidence(caseId, evidenceId, () => draftRevision, dialog)
        }, isEdit ? 'Lưu thay đổi' : 'Thêm bằng chứng')
      )
    );

    dialog.appendChild(form);
    dialog.showModal();

    const titleInput = document.getElementById('crm-ev-title');
    if (titleInput) titleInput.focus();

    dialog.addEventListener('close', () => {
      if (previouslyFocusedElement) previouslyFocusedElement.focus();
    }, { once: true });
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
      // Account gate active: do not run requests or display private data
      isMounted = true;
      ensureWorkspaceSkeleton();
      state.authError = !!window.businessSession;
      state.loading = !window.businessSession;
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
  window.addEventListener('brandtracker:page', (e) => {
    if (e.detail?.name === 'crm') {
      safeMount();
    } else {
      unmount();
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
    return ['#crm', '#brands'].includes(window.location.hash.split(/[?&]/)[0]);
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
