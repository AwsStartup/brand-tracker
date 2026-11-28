/**
 * BrandTracker Brand Identity Profile — Scoped Dialog & Matching Controller
 * Implements tasks 1–8 in docs/design/brandtracker-gemini-keyword-batch-04.vi.md
 * and QC repairs in docs/design/brandtracker-gemini-keyword-repair-04.vi.md.
 *
 * Scoped strictly to #brand-identity-dialog / .bi-*
 * Zero localStorage usage.
 * Strict actor lifecycle & race generation guards across all async boundaries.
 * Full 409 Conflict draft preservation, side-by-side server comparison & explicit ACK.
 */
(() => {
  'use strict';

  // --- Constants & Limits (per v1 contract) ---
  const MAX_CANONICAL_LEN = 120;
  const MAX_ALIASES = 40;
  const MAX_ALIAS_LEN = 120;
  const MAX_CONTEXT_TERMS = 30;
  const MAX_CONTEXT_TERM_LEN = 80;
  const MAX_EXCLUSIONS = 30;
  const MAX_EXCLUSION_LEN = 80;
  const MAX_DOMAINS = 20;
  const MAX_SAMPLE_TEXT_LEN = 12000;
  const MAX_SAMPLE_URL_LEN = 2048;
  const DEFAULT_QUERY_BUDGET = 6;
  const MAX_QUERY_BUDGET = 10;

  const ALIAS_KINDS = [
    { value: 'Alias', label: 'Bí danh (Alias)' },
    { value: 'Product', label: 'Sản phẩm (Product)' },
    { value: 'Handle', label: 'Tài khoản (Handle @)' },
    { value: 'Hashtag', label: 'Thẻ chủ đề (Hashtag #)' }
  ];

  const ALIAS_STATUSES = [
    { value: 'Candidate', label: 'Chờ duyệt (Candidate)' },
    { value: 'Approved', label: 'Đã duyệt (Approved)' }
  ];

  const SETUP_LABELS = {
    ApiConfigured: 'API đã cấu hình',
    ApiNotConfigured: 'Chưa cấu hình API',
    SessionPresentUnverified: 'Phiên đăng nhập có sẵn (chưa đối soát)',
    SessionMissing: 'Chưa có phiên đăng nhập',
    AnonymousUnverified: 'Chế độ ẩn danh (không xác thực)',
    LiveDisabled: 'Thu thập trực tiếp đang tắt',
    ScriptMissing: 'Thiếu script thu thập'
  };

  const REASON_LABELS = {
    ConfirmedIdentity: 'Khớp tên đã duyệt hoặc tên miền chính thức của thương hiệu.',
    MultipleTargets: 'Nội dung nhắc đến đối tượng hoặc tín hiệu loại trừ khác; không tự động gán nhận diện.',
    ExcludedContext: 'Chỉ có ngữ cảnh đối tượng loại trừ, chưa đủ định danh cho thương hiệu này.',
    CandidateAlias: 'Tên gọi còn ở trạng thái chờ duyệt (Candidate), chưa tự động nhận diện.',
    ContextRequired: 'Tên ngắn hoặc từ đa nghĩa, bắt buộc phải có thêm từ khóa ngữ cảnh.',
    ProductOnly: 'Chỉ có tên sản phẩm riêng lẻ, chưa đủ để xác định thương hiệu.',
    NoIdentity: 'Chưa thấy định danh thương hiệu trong phần nội dung mẫu này.',
    InheritedParent: 'Kế thừa nhận diện từ bài viết cha (Parent) có đối tượng duy nhất được xác nhận.',
    ParentNeedsReview: 'Bài viết cha có nhiều đối tượng hoặc chưa đủ căn cứ; không tự động kế thừa.'
  };

  // --- Component State (in-memory only, zero localStorage) ---
  let isOpen = false;
  let activeTab = 'profile'; // 'profile' | 'preview' | 'queries' | 'history'
  let currentBrand = null; // { id, name }
  let currentActorId = null;
  let currentFetchGen = 0;
  let currentSaveGen = 0;
  let currentPreviewGen = 0;
  let currentQueryGen = 0;
  let currentHistoryGen = 0;
  let draftEditGen = 0;
  let previouslyFocusedElement = null;

  let currentRevision = 0;
  let isDirty = false;
  let isSaving = false;
  let profileLoading = false;
  let profileLoaded = false;
  let profileError = null;

  // Active Draft
  let activeDraft = {
    canonicalName: '',
    canonicalRequiresContext: false,
    reviewStatus: 'Draft',
    aliases: [],
    contextTerms: [],
    exclusions: [],
    domains: []
  };

  // Raw textarea strings to preserve user's exact inputs without silent truncation (Item 5)
  let rawTextareas = {
    contextTerms: '',
    exclusions: '',
    domains: ''
  };

  // Preview tab state
  let previewState = {
    text: '',
    url: '',
    parentText: '',
    parentUrl: '',
    isLoading: false,
    result: null,
    error: null
  };

  // Queries tab state
  let queriesState = {
    platforms: ['facebook', 'tiktok', 'youtube'],
    budget: DEFAULT_QUERY_BUDGET,
    isLoading: false,
    result: null,
    error: null
  };

  // History tab state
  let historyState = {
    isLoading: false,
    records: null,
    error: null
  };

  // Seed templates from /brand-identity-seeds.json (Item 6: No fallback templates)
  let seedTemplates = null;
  let seedTemplatesLoading = false;
  let seedTemplatesError = null;
  let selectedTemplateId = '';

  // 409 Server View for side-by-side comparison (Item 7)
  let conflictServerView = null;

  // --- SVG Icon Helper ---
  function biIcon(name, size = 14) {
    const svgs = {
      close: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
      refresh: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"></path><path d="M1 20v-6h6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>`,
      trash: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
      plus: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
      check: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
      alert: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
      info: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`
    };
    const span = document.createElement('span');
    span.className = 'bi-icon-wrap';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = svgs[name] || '';
    return span;
  }

  // --- DOM Element Construction Helper (Item 1: Map htmlFor to label.htmlFor and attribute for) ---
  function biEl(tag, attrs = {}, ...children) {
    const element = document.createElement(tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) {
        if (val == null || val === false) continue;
        if (key === 'className' || key === 'class') {
          element.className = String(val);
        } else if (key === 'textContent' || key === 'text') {
          element.textContent = String(val);
        } else if (key === 'htmlFor' || key === 'for') {
          element.htmlFor = String(val);
          element.setAttribute('for', String(val));
        } else if (key.startsWith('on') && typeof val === 'function') {
          element.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key === 'checked') {
          element.checked = Boolean(val);
        } else if (key === 'disabled') {
          element.disabled = Boolean(val);
        } else if (key === 'value') {
          element.value = String(val);
        } else if (key === 'hidden') {
          element.hidden = Boolean(val);
        } else {
          element.setAttribute(key, String(val));
        }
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
    if (attrs?.value != null && 'value' in element) {
      element.value = String(attrs.value);
    }
    return element;
  }

  function clearElement(element) {
    if (!element) return;
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
  }

  function announce(message) {
    const liveRegion = document.getElementById('bi-live-status');
    if (liveRegion) {
      liveRegion.textContent = '';
      setTimeout(() => {
        liveRegion.textContent = message;
      }, 50);
    }
  }

  // --- Session & Actor Lifecycle (Task 2 & Item 2) ---
  function getCurrentActorId() {
    const session = window.businessSession;
    return session?.enabled && session.user?.id && !session.user?.disabled ? session.user.id : null;
  }

  function checkActorOrWipe() {
    const actorId = getCurrentActorId();
    if (currentActorId !== null && actorId !== currentActorId) {
      forceCloseAndWipeAll();
      return false;
    }
    return true;
  }

  function forceCloseAndWipeAll() {
    const dialog = document.getElementById('brand-identity-dialog');
    if (dialog && typeof dialog.close === 'function' && dialog.open) {
      try { dialog.close(); } catch {}
    }
    isOpen = false;
    currentBrand = null;
    currentActorId = null;
    currentFetchGen++;
    currentSaveGen++;
    currentPreviewGen++;
    currentQueryGen++;
    currentHistoryGen++;
    draftEditGen++;
    isDirty = false;
    isSaving = false;
    profileLoading = false;
    profileLoaded = false;
    profileError = null;
    conflictServerView = null;

    activeDraft = {
      canonicalName: '',
      canonicalRequiresContext: false,
      reviewStatus: 'Draft',
      aliases: [],
      contextTerms: [],
      exclusions: [],
      domains: []
    };

    rawTextareas = { contextTerms: '', exclusions: '', domains: '' };
    previewState = { text: '', url: '', parentText: '', parentUrl: '', isLoading: false, result: null, error: null };
    queriesState = { platforms: ['facebook', 'tiktok', 'youtube'], budget: DEFAULT_QUERY_BUDGET, isLoading: false, result: null, error: null };
    historyState = { isLoading: false, records: null, error: null };

    if (dialog) clearElement(dialog);
  }

  // Monitor actor change via page route events and hashchange (No continuous polling loop)
  window.addEventListener('brandtracker:page', () => {
    checkActorOrWipe();
  });
  window.addEventListener('hashchange', () => {
    checkActorOrWipe();
  });
  window.addEventListener('popstate', () => {
    checkActorOrWipe();
  });
  window.addEventListener('brandtracker:feature-catalog-changed', () => {
    if (!isOpen) return;
    const allowAdv = !window.BrandTrackerFeatures?.isLoaded?.() || window.BrandTrackerFeatures.isVisible('brands.advancedIdentityRules');
    if (!allowAdv && activeTab !== 'profile') {
      switchTab('profile');
    }
  });

  // --- CSRF & API Client (Task 5 & Item 2: Double actor check & 401 handling) ---
  async function biApiCall(path, method = 'GET', body = undefined) {
    if (!checkActorOrWipe()) {
      throw new Error('Phiên làm việc đã thay đổi. Vui lòng đăng nhập lại.');
    }
    const callActor = currentActorId;
    const callBrand = currentBrand?.id;
    const callGeneration = currentFetchGen;
    const ensureCurrent = () => {
      if (!isOpen || !callActor || currentActorId !== callActor || getCurrentActorId() !== callActor || currentBrand?.id !== callBrand || currentFetchGen !== callGeneration) {
        checkActorOrWipe();
        throw new Error('Yêu cầu thuộc phiên hoặc thương hiệu trước đó.');
      }
    };
    ensureCurrent();

    let csrf = null;
    if (!['GET', 'HEAD'].includes(method)) {
      if (typeof window.businessCsrf === 'function') {
        csrf = await window.businessCsrf();
      } else if (typeof window.csrfToken === 'string') {
        csrf = window.csrfToken;
      }
    }

    // Item 2: Check actor AGAIN after await CSRF before calling fetch!
    ensureCurrent();

    const headers = { 'Content-Type': 'application/json' };
    if (csrf) headers['X-CSRF-Token'] = csrf;

    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    ensureCurrent();

    // Item 2: 401 Unauthorized handling
    if (res.status === 401) {
      forceCloseAndWipeAll();
      const message = document.getElementById('message');
      if (message) message.textContent = 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.';
      const err = new Error('Phiên làm việc chưa xác thực hoặc đã hết hạn.');
      err.status = 401;
      throw err;
    }

    if (!res.ok) {
      const problem = await res.json().catch(() => ({}));
      ensureCurrent();
      const reason = problem.title || problem.error || problem.message || `HTTP ${res.status}`;
      const err = new Error(reason);
      err.status = res.status;
      err.problem = problem;
      throw err;
    }

    const result = res.status === 204 ? null : await res.json();
    ensureCurrent();
    return result;
  }

  // --- Seed Templates Loader (Item 6: Only /brand-identity-seeds.json, No fallback templates) ---
  async function loadTemplates(force = false) {
    if (seedTemplates && !force) return seedTemplates;
    seedTemplatesLoading = true;
    seedTemplatesError = null;

    try {
      const res = await fetch('/brand-identity-seeds.json');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data && Array.isArray(data.templates) && data.templates.length > 0) {
        seedTemplates = data.templates;
        seedTemplatesLoading = false;
        seedTemplatesError = null;
        return seedTemplates;
      } else {
        throw new Error('Tệp mẫu cấu hình không đúng định dạng.');
      }
    } catch (err) {
      seedTemplatesLoading = false;
      seedTemplates = null;
      seedTemplatesError = `Không thể tải mẫu tham khảo: ${err.message || 'Lỗi mạng'}. Bạn vẫn có thể nhập cấu hình thủ công.`;
      return null;
    }
  }

  // Pre-load templates early so options are available immediately
  loadTemplates().catch(() => {});

  // --- Normalization & Unicode / Domain Rules (Matching Server Exact Rules) ---
  function normalizeString(val) {
    if (!val || typeof val !== 'string') return '';
    return val.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  function normalizeWhitespace(val) {
    if (!val || typeof val !== 'string') return '';
    return val.normalize('NFC').replace(/\s+/g, ' ').trim();
  }

  function linesToArray(text) {
    if (!text || typeof text !== 'string') return [];
    return text
      .split('\n')
      .map(s => normalizeWhitespace(s))
      .filter(Boolean);
  }

  function isTermRequiringContext(val, kind = 'Alias') {
    if (kind === 'Product') return true;
    const clean = normalizeString(val).replace(/[^a-z0-9]/g, '');
    return clean.length > 0 && clean.length <= 3;
  }

  function isValidDnsHost(host) {
    if (!host || typeof host !== 'string') return false;
    const trimmed = host.trim().toLowerCase();
    if (!trimmed || trimmed.length > 253) return false;
    if (trimmed.includes('://') || trimmed.includes('/') || trimmed.includes(':') || trimmed.includes('@') || trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('*')) {
      return false;
    }
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed)) return false;
    if (trimmed.includes('[') || trimmed.includes(']')) return false;
    if (trimmed.endsWith('.localhost') || trimmed.endsWith('.local')) return false;
    if (!trimmed.includes('.')) return false;
    const labels = trimmed.split('.');
    for (const label of labels) {
      if (!label || label.length > 63) return false;
      if (label.startsWith('-') || label.endsWith('-')) return false;
      if (/\s/.test(label)) return false;
    }
    return true;
  }

  function formatDateTimeUtc(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr.endsWith?.('Z') ? dateStr : (dateStr + 'Z'));
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return String(dateStr);
    }
  }

  // --- Strict Definition Validation (Item 5: No silent slice, full error reporting) ---
  function validateDefinition(def) {
    const errors = [];
    if (!def) {
      errors.push('Hồ sơ nhận diện không được để trống.');
      return { isValid: false, errors };
    }

    const rawName = normalizeWhitespace(def.canonicalName);
    if (!rawName || rawName.length > MAX_CANONICAL_LEN) {
      errors.push(`Tên chuẩn thương hiệu phải từ 1 đến ${MAX_CANONICAL_LEN} ký tự.`);
    } else if (/[\p{Cc}\p{Cf}]/u.test(rawName)) {
      errors.push('Tên chuẩn chứa ký tự điều khiển không hợp lệ.');
    } else if (normalizeString(rawName).length === 0) {
      errors.push('Tên chuẩn cần chứa ít nhất một chữ cái hoặc số.');
    }

    const normCanonical = normalizeString(rawName);

    if (def.reviewStatus !== 'Draft' && def.reviewStatus !== 'Approved') {
      errors.push('Trạng thái duyệt không hợp lệ (phải là Draft hoặc Approved).');
    }

    const aliases = def.aliases || [];
    if (aliases.length > MAX_ALIASES) {
      errors.push(`Tối đa ${MAX_ALIASES} biến thể tên gọi (hiện có ${aliases.length} biến thể).`);
    }

    const seenAliases = new Set();
    aliases.forEach((a, idx) => {
      const rawVal = normalizeWhitespace(a.value);
      if (!rawVal || rawVal.length > MAX_ALIAS_LEN) {
        errors.push(`Biến thể hàng ${idx + 1} phải từ 1 đến ${MAX_ALIAS_LEN} ký tự.`);
      } else if (/[\p{Cc}\p{Cf}]/u.test(rawVal)) {
        errors.push(`Biến thể hàng ${idx + 1} chứa ký tự điều khiển không hợp lệ.`);
      } else {
        const normVal = normalizeString(rawVal);
        if (normVal.length === 0) {
          errors.push(`Biến thể hàng ${idx + 1} cần chứa ít nhất một chữ cái hoặc số.`);
        } else if (normVal === normCanonical) {
          errors.push(`Biến thể "${rawVal}" trùng với tên chuẩn của thương hiệu. Chỉ giữ một quy tắc cho mỗi tên.`);
        } else if (seenAliases.has(normVal)) {
          errors.push(`Biến thể "${rawVal}" bị trùng lặp. Chỉ giữ một quy tắc cho mỗi tên.`);
        } else {
          seenAliases.add(normVal);
        }
      }

      if (!['Alias', 'Product', 'Handle', 'Hashtag'].includes(a.kind)) {
        errors.push(`Loại biến thể hàng ${idx + 1} không hợp lệ.`);
      }
      if (!['Candidate', 'Approved'].includes(a.status)) {
        errors.push(`Trạng thái biến thể hàng ${idx + 1} không hợp lệ.`);
      }
    });

    const contextTerms = def.contextTerms || [];
    if (contextTerms.length > MAX_CONTEXT_TERMS) {
      errors.push(`Từ khóa ngữ cảnh tối đa ${MAX_CONTEXT_TERMS} mục (hiện có ${contextTerms.length} mục). Hãy rút gọn danh sách.`);
    }
    contextTerms.forEach((term, idx) => {
      const t = normalizeWhitespace(term);
      if (t.length > MAX_CONTEXT_TERM_LEN) {
        errors.push(`Từ khóa ngữ cảnh mục ${idx + 1} ("${t.slice(0, 20)}...") vượt quá ${MAX_CONTEXT_TERM_LEN} ký tự.`);
      } else if (/[\p{Cc}\p{Cf}]/u.test(t)) {
        errors.push(`Từ khóa ngữ cảnh mục ${idx + 1} chứa ký tự điều khiển không hợp lệ.`);
      } else if (normalizeString(t).length === 0) {
        errors.push(`Từ khóa ngữ cảnh mục ${idx + 1} cần có ít nhất một chữ hoặc số.`);
      }
    });

    const exclusions = def.exclusions || [];
    if (exclusions.length > MAX_EXCLUSIONS) {
      errors.push(`Từ khóa loại trừ tối đa ${MAX_EXCLUSIONS} mục (hiện có ${exclusions.length} mục). Hãy rút gọn danh sách.`);
    }
    exclusions.forEach((term, idx) => {
      const t = normalizeWhitespace(term);
      if (t.length > MAX_EXCLUSION_LEN) {
        errors.push(`Từ khóa loại trừ mục ${idx + 1} ("${t.slice(0, 20)}...") vượt quá ${MAX_EXCLUSION_LEN} ký tự.`);
      } else if (/[\p{Cc}\p{Cf}]/u.test(t)) {
        errors.push(`Từ khóa loại trừ mục ${idx + 1} chứa ký tự điều khiển không hợp lệ.`);
      } else if (normalizeString(t).length === 0) {
        errors.push(`Từ khóa loại trừ mục ${idx + 1} cần có ít nhất một chữ hoặc số.`);
      }
    });

    const domains = def.domains || [];
    if (domains.length > MAX_DOMAINS) {
      errors.push(`Tên miền chính thức tối đa ${MAX_DOMAINS} mục (hiện có ${domains.length} mục).`);
    }
    domains.forEach((d) => {
      const clean = d.trim().toLowerCase();
      if (!isValidDnsHost(clean)) {
        errors.push(`Tên miền "${d}" không hợp lệ. Chỉ nhập DNS host hợp lệ (không có http://, https://, đường dẫn, cổng, ký tự đại diện * hoặc địa chỉ IP).`);
      }
    });

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  // --- Invalidation & Draft Tracking (Item 3) ---
  function onDraftChanged() {
    isDirty = true;
    draftEditGen++;
    // Invalidate previous preview and query results and increment generations
    previewState.result = null;
    previewState.error = null;
    previewState.isLoading = false;
    currentPreviewGen++;
    queriesState.result = null;
    queriesState.error = null;
    queriesState.isLoading = false;
    currentQueryGen++;

    if (activeTab === 'preview') renderPreviewTab();
    if (activeTab === 'queries') renderQueriesTab();
    syncProjectNavbarStats();
  }

  function computeSetupMetrics() {
    const hasCanonical = Boolean(activeDraft.canonicalName && activeDraft.canonicalName.trim());
    const totalAliases = activeDraft.aliases.length;
    const approvedAliases = activeDraft.aliases.filter((a) => a.status === 'Approved' && a.value && a.value.trim()).length;
    const ctxCount = activeDraft.contextTerms.length;
    const exclCount = activeDraft.exclusions.length;
    const domCount = activeDraft.domains.length;
    let score = 0;
    if (hasCanonical) score += 30;
    if (activeDraft.reviewStatus === 'Approved') score += 25;
    if (approvedAliases > 0) score += 20;
    if (ctxCount + exclCount > 0) score += 15;
    if (domCount > 0) score += 10;
    return {
      hasCanonical,
      totalAliases,
      approvedAliases,
      ctxCount,
      exclCount,
      domCount,
      totalRules: ctxCount + exclCount + domCount,
      score: Math.min(100, score)
    };
  }

  function syncProjectNavbarStats() {
    const m = computeSetupMetrics();
    const revEl = document.getElementById('bi-stat-rev');
    const aliasEl = document.getElementById('bi-stat-aliases');
    const rulesEl = document.getElementById('bi-stat-rules');
    const statusBadge = document.getElementById('bi-header-status-badge');
    if (revEl) revEl.textContent = currentRevision > 0 ? `v${currentRevision}` : 'Chưa lưu (v0)';
    if (aliasEl) aliasEl.textContent = `${m.approvedAliases} / ${m.totalAliases} đã duyệt`;
    if (rulesEl) rulesEl.textContent = `${m.totalRules} quy tắc`;
    if (statusBadge) {
      const approved = activeDraft.reviewStatus === 'Approved';
      statusBadge.className = `bi-badge ${approved ? 'bi-badge-success' : 'bi-badge-warning'}`;
      statusBadge.textContent = approved ? 'Đã duyệt (Approved)' : 'Bản nháp (Draft)';
    }
  }

  // --- Dialog Lifecycle & Navigation (Task 1 & Item 4) ---
  function ensureDialog() {
    let dialog = document.getElementById('brand-identity-dialog');
    if (!dialog) {
      dialog = biEl('dialog', {
        id: 'brand-identity-dialog',
        className: 'bi-dialog',
        'aria-labelledby': 'bi-dialog-title',
        'aria-modal': 'true'
      });
      document.body.appendChild(dialog);

      dialog.addEventListener('cancel', (e) => {
        e.preventDefault();
        attemptClose();
      });

      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) {
          attemptClose();
        }
      });
    }
    return dialog;
  }

  function attemptClose() {
    if (isDirty) {
      const ok = window.confirm('Bản nháp hiện tại có thay đổi chưa lưu. Bạn có chắc chắn muốn đóng và hủy thay đổi?');
      if (!ok) return;
    }
    closeDialog();
  }

  function closeDialog() {
    const dialog = document.getElementById('brand-identity-dialog');
    if (dialog && typeof dialog.close === 'function') {
      try { dialog.close(); } catch {}
    }
    // Item 4: Cancel all pending async callbacks by invalidating generations
    isOpen = false;
    currentFetchGen++;
    currentSaveGen++;
    currentPreviewGen++;
    currentQueryGen++;
    currentHistoryGen++;
    isDirty = false;
    isSaving = false;

    if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === 'function') {
      try { previouslyFocusedElement.focus(); } catch {}
    }
  }

  function renderDialogShell() {
    const dialog = ensureDialog();
    clearElement(dialog);

    const brandName = currentBrand?.name || 'Thương hiệu';
    const monogram = (String(brandName).match(/[\p{L}\p{N}]/u)?.[0] || 'B').toLocaleUpperCase('vi');

    // Authentic Metronic Demo 10 Project Detail Shell (apps/projects/project.html lines 5134-5404)
    // Strictly zero <img> elements inside #brand-identity-dialog per security/DOM contract.
    const shell = biEl('div', { className: 'bi-shell' },
      biEl('header', { className: 'bi-project-navbar' },
        biEl('div', { className: 'bi-project-top' },
          biEl('div', { className: 'bi-project-emblem', 'aria-hidden': 'true' },
            biEl('span', { className: 'bi-project-monogram' }, monogram)
          ),
          biEl('div', { className: 'bi-project-info' },
            biEl('div', { className: 'bi-project-headbar' },
              biEl('div', { className: 'bi-title-group' },
                biEl('span', { className: 'bi-eyebrow' }, 'DỰ ÁN THƯƠNG HIỆU · THIẾT LẬP NHẬN DIỆN & TRUY VẤN'),
                biEl('div', { className: 'bi-title-row' },
                  biEl('h2', { id: 'bi-dialog-title', className: 'bi-title' }, `Cấu hình nhận diện: ${brandName}`),
                  biEl('span', {
                    id: 'bi-header-status-badge',
                    className: `bi-badge ${activeDraft.reviewStatus === 'Approved' ? 'bi-badge-success' : 'bi-badge-warning'}`
                  }, activeDraft.reviewStatus === 'Approved' ? 'Đã duyệt (Approved)' : 'Bản nháp (Draft)')
                ),
                biEl('p', { className: 'bi-subtitle' }, 'Thiết lập tên chuẩn, biến thể sản phẩm, từ khóa ngữ cảnh/loại trừ và kiểm thử kế hoạch truy vấn đa nền tảng.')
              ),
              biEl('div', { className: 'bi-project-actions' },
                biEl('button', {
                  type: 'button',
                  className: 'bi-btn bi-btn-secondary bi-btn-sm',
                  onClick: () => {
                    if (!currentBrand) return;
                    const b = { id: currentBrand.id, name: activeDraft.canonicalName || currentBrand.name };
                    attemptClose();
                    if (!isOpen) window.BrandTrackerGoldenFlow?.setupAutoWatch(b);
                  }
                }, 'Cài tự động'),
                biEl('button', {
                  type: 'button',
                  className: 'bi-btn bi-btn-primary bi-btn-sm',
                  onClick: () => {
                    if (!currentBrand) return;
                    const b = { id: currentBrand.id, name: activeDraft.canonicalName || currentBrand.name };
                    attemptClose();
                    if (!isOpen) window.BrandTrackerGoldenFlow?.collectManual(b);
                  }
                }, 'Thu thập ngay'),
                biEl('button', {
                  type: 'button',
                  className: 'bi-btn-close',
                  'aria-label': 'Đóng',
                  id: 'bi-dialog-close-btn',
                  onClick: () => attemptClose()
                }, biIcon('close', 16))
              )
            ),

            // 3 Dashed Project Stat Boxes + Channel Badges (apps/projects/project.html lines 5260-5355)
            biEl('div', { className: 'bi-project-stats-row' },
              biEl('div', { className: 'bi-dashed-stat' },
                biEl('div', { className: 'bi-dashed-stat-val', id: 'bi-stat-rev' }, currentRevision > 0 ? `v${currentRevision}` : 'Chưa lưu (v0)'),
                biEl('div', { className: 'bi-dashed-stat-lbl' }, 'Phiên bản cấu hình')
              ),
              biEl('div', { className: 'bi-dashed-stat' },
                biEl('div', { className: 'bi-dashed-stat-val', id: 'bi-stat-aliases' }, '0 / 0 đã duyệt'),
                biEl('div', { className: 'bi-dashed-stat-lbl' }, 'Biến thể & Sản phẩm')
              ),
              biEl('div', { className: 'bi-dashed-stat' },
                biEl('div', { className: 'bi-dashed-stat-val', id: 'bi-stat-rules' }, '0 quy tắc'),
                biEl('div', { className: 'bi-dashed-stat-lbl' }, 'Ngữ cảnh · Loại trừ · Domain')
              ),
              biEl('div', { className: 'bi-channel-pills', 'aria-hidden': 'true' },
                biEl('span', { className: 'bi-channel-dot bi-ch-fb', title: 'Facebook' }, 'FB'),
                biEl('span', { className: 'bi-channel-dot bi-ch-tt', title: 'TikTok' }, 'TT'),
                biEl('span', { className: 'bi-channel-dot bi-ch-yt', title: 'YouTube' }, 'YT'),
                biEl('span', { className: 'bi-channel-dot bi-ch-th', title: 'Threads' }, 'TH'),
                biEl('span', { className: 'bi-channel-dot bi-ch-rd', title: 'Reddit' }, 'RD')
              )
            )
          )
        ),

        biEl('nav', {
          className: 'bi-tabs-nav',
          role: 'tablist',
          'aria-label': 'Phân hệ nhận diện thương hiệu'
        },
          biEl('button', {
            type: 'button',
            role: 'tab',
            id: 'bi-tab-btn-profile',
          className: `bi-tab-btn ${activeTab === 'profile' ? 'is-active' : ''}`,
          'aria-selected': activeTab === 'profile' ? 'true' : 'false',
          'aria-controls': 'bi-tab-panel-profile',
          tabIndex: activeTab === 'profile' ? 0 : -1,
          onClick: () => switchTab('profile')
        }, 'Hồ sơ'),
        biEl('button', {
          type: 'button',
          role: 'tab',
          id: 'bi-tab-btn-preview',
          'data-bt-feature': 'brands.advancedIdentityRules',
          hidden: Boolean(window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible('brands.advancedIdentityRules')),
          className: `bi-tab-btn ${activeTab === 'preview' ? 'is-active' : ''}`,
          'aria-selected': activeTab === 'preview' ? 'true' : 'false',
          'aria-controls': 'bi-tab-panel-preview',
          tabIndex: activeTab === 'preview' ? 0 : -1,
          onClick: () => switchTab('preview')
        }, 'Kiểm tra'),
        biEl('button', {
          type: 'button',
          role: 'tab',
          id: 'bi-tab-btn-queries',
          'data-bt-feature': 'brands.advancedIdentityRules',
          hidden: Boolean(window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible('brands.advancedIdentityRules')),
          className: `bi-tab-btn ${activeTab === 'queries' ? 'is-active' : ''}`,
          'aria-selected': activeTab === 'queries' ? 'true' : 'false',
          'aria-controls': 'bi-tab-panel-queries',
          tabIndex: activeTab === 'queries' ? 0 : -1,
          onClick: () => switchTab('queries')
        }, 'Truy vấn'),
        biEl('button', {
          type: 'button',
          role: 'tab',
          id: 'bi-tab-btn-history',
          'data-bt-feature': 'brands.advancedIdentityRules',
          hidden: Boolean(window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible('brands.advancedIdentityRules')),
          className: `bi-tab-btn ${activeTab === 'history' ? 'is-active' : ''}`,
          'aria-selected': activeTab === 'history' ? 'true' : 'false',
          'aria-controls': 'bi-tab-panel-history',
          tabIndex: activeTab === 'history' ? 0 : -1,
          onClick: () => switchTab('history')
        }, 'Lịch sử')
      )
      ),

      biEl('div', { id: 'bi-live-status', className: 'bi-sr-only', role: 'status', 'aria-live': 'polite' }),

      biEl('div', { className: 'bi-content-area' },
        biEl('div', {
          role: 'tabpanel',
          id: 'bi-tab-panel-profile',
          'aria-labelledby': 'bi-tab-btn-profile',
          className: 'bi-tabpanel',
          hidden: activeTab !== 'profile'
        }),
        biEl('div', {
          role: 'tabpanel',
          id: 'bi-tab-panel-preview',
          'aria-labelledby': 'bi-tab-btn-preview',
          className: 'bi-tabpanel',
          hidden: activeTab !== 'preview'
        }),
        biEl('div', {
          role: 'tabpanel',
          id: 'bi-tab-panel-queries',
          'aria-labelledby': 'bi-tab-btn-queries',
          className: 'bi-tabpanel',
          hidden: activeTab !== 'queries'
        }),
        biEl('div', {
          role: 'tabpanel',
          id: 'bi-tab-panel-history',
          'aria-labelledby': 'bi-tab-btn-history',
          className: 'bi-tabpanel',
          hidden: activeTab !== 'history'
        })
      )
    );

    const tablist = shell.querySelector('.bi-tabs-nav');
    tablist.addEventListener('keydown', (e) => {
      const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;

      let nextIdx = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = (idx + 1) % tabs.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx = (idx - 1 + tabs.length) % tabs.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = tabs.length - 1;
      }

      if (nextIdx !== null) {
        e.preventDefault();
        tabs[nextIdx].focus();
        tabs[nextIdx].click();
      }
    });

    dialog.appendChild(shell);
  }

  function switchTab(newTab) {
    activeTab = newTab;
    const tabBtns = document.querySelectorAll('.bi-tab-btn');
    tabBtns.forEach(btn => {
      const isTarget = btn.id === `bi-tab-btn-${newTab}`;
      btn.className = `bi-tab-btn ${isTarget ? 'is-active' : ''}`;
      btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
      btn.tabIndex = isTarget ? 0 : -1;
    });

    const panels = document.querySelectorAll('.bi-tabpanel');
    panels.forEach(p => {
      p.hidden = p.id !== `bi-tab-panel-${newTab}`;
    });

    if (newTab === 'profile') {
      renderProfileTab();
    } else if (newTab === 'preview') {
      renderPreviewTab();
    } else if (newTab === 'queries') {
      renderQueriesTab();
    } else if (newTab === 'history') {
      renderHistoryTab();
      if (!historyState.isLoading && profileLoaded) {
        loadHistory();
      }
    }
  }

  // --- Task 2: Data Loading & Concurrency ---
  async function loadIdentityProfile(brandId, gen, actorId) {
    profileLoading = true;
    profileLoaded = false;
    profileError = null;
    conflictServerView = null;
    renderProfileTab();

    try {
      const res = await biApiCall(`/api/crm/brands/${brandId}/identity`, 'GET');
      if (!isOpen || gen !== currentFetchGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;

      currentRevision = typeof res.revision === 'number' ? res.revision : 0;
      applyDefinition(res.definition || {}, false);

      profileLoading = false;
      profileLoaded = true;
      profileError = null;
      renderProfileTab();
      if (activeTab === 'preview') renderPreviewTab();
      if (activeTab === 'queries') renderQueriesTab();
      announce('Đã tải cấu hình nhận diện thương hiệu.');
    } catch (err) {
      if (!isOpen || gen !== currentFetchGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;
      profileLoading = false;
      profileLoaded = false;
      profileError = err.message || 'Lỗi khi tải cấu hình nhận diện.';
      renderProfileTab();
    }
  }

  function applyDefinition(def, markDirty = false) {
    activeDraft = {
      canonicalName: def.canonicalName || currentBrand?.name || '',
      canonicalRequiresContext: Boolean(def.canonicalRequiresContext || isTermRequiringContext(def.canonicalName || currentBrand?.name)),
      reviewStatus: def.reviewStatus === 'Approved' ? 'Approved' : 'Draft',
      aliases: Array.isArray(def.aliases) ? def.aliases.map(a => ({
        value: a.value || '',
        kind: a.kind || 'Alias',
        requiresContext: Boolean(a.requiresContext || isTermRequiringContext(a.value, a.kind)),
        status: a.status === 'Approved' ? 'Approved' : 'Candidate'
      })) : [],
      contextTerms: Array.isArray(def.contextTerms) ? [...def.contextTerms] : [],
      exclusions: Array.isArray(def.exclusions) ? [...def.exclusions] : [],
      domains: Array.isArray(def.domains) ? [...def.domains] : []
    };

    rawTextareas = {
      contextTerms: activeDraft.contextTerms.join('\n'),
      exclusions: activeDraft.exclusions.join('\n'),
      domains: activeDraft.domains.join('\n')
    };

    if (markDirty) {
      onDraftChanged();
    } else {
      isDirty = false;
    }
  }

  function definitionComparison(definition) {
    const fields = [
      ['Tên chuẩn', definition.canonicalName || '—'],
      ['Trạng thái', definition.reviewStatus === 'Approved' ? 'Đã duyệt' : 'Bản nháp'],
      ['Tên chuẩn cần ngữ cảnh', definition.canonicalRequiresContext ? 'Có' : 'Không'],
      ['Biến thể', (definition.aliases || []).map(a => `${a.value} · ${ALIAS_KINDS.find(k => k.value === a.kind)?.label || a.kind} · ${a.status === 'Approved' ? 'Đã duyệt' : 'Chờ duyệt'} · ${a.requiresContext ? 'Cần ngữ cảnh' : 'Không cần ngữ cảnh'}`).join('\n') || '—'],
      ['Ngữ cảnh', (definition.contextTerms || []).join('\n') || '—'],
      ['Loại trừ', (definition.exclusions || []).join('\n') || '—'],
      ['Tên miền', (definition.domains || []).join('\n') || '—']
    ];
    return biEl('dl', { className: 'bi-definition-comparison' }, fields.map(([label, value]) => [
      biEl('dt', {}, label), biEl('dd', {}, value)
    ]).flat());
  }

  // --- Task 3, 4, 5, 7: Tab 1 (Hồ sơ Editor) ---
  function renderProfileTab() {
    const container = document.getElementById('bi-tab-panel-profile');
    if (!container) return;
    clearElement(container);

    if (profileLoading && !profileLoaded) {
      container.appendChild(
        biEl('div', { className: 'bi-alert bi-alert-info' },
          biIcon('info', 16),
          biEl('span', {}, 'Đang tải cấu hình nhận diện thương hiệu từ máy chủ...')
        )
      );
      return;
    }

    if (profileError) {
      container.appendChild(
        biEl('div', { className: 'bi-alert bi-alert-error' },
          biIcon('alert', 16),
          biEl('div', {},
            biEl('strong', {}, 'Không thể tải cấu hình nhận diện: '),
            profileError
          ),
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-secondary bi-btn-sm',
            onClick: () => loadIdentityProfile(currentBrand.id, ++currentFetchGen, currentActorId)
          }, 'Thử lại')
        )
      );
      return;
    }

    // 409 Conflict Box with side-by-side comparison (Item 7)
    if (conflictServerView) {
      const conflictBox = biEl('div', {
        className: 'bi-recovery-box',
        id: 'bi-profile-conflict-box'
      },
        biEl('p', {}, 'Xung đột phiên bản (409): Cấu hình trên máy chủ đã được cập nhật bởi một phiên làm việc khác. Toàn bộ nội dung bạn đang nhập được giữ nguyên bên dưới.'),
        biEl('div', { className: 'bi-recovery-compare' },
          biEl('div', {},
            biEl('strong', {}, `Cấu hình trên máy chủ (v${conflictServerView.revision}):`),
            definitionComparison(conflictServerView.definition || {})
          ),
          biEl('div', {},
            biEl('strong', {}, 'Bản nháp đang nhập của bạn:'),
            definitionComparison(activeDraft)
          )
        ),
        biEl('div', { className: 'bi-recovery-actions' },
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-secondary bi-btn-sm',
            onClick: () => {
              const sRev = conflictServerView.revision;
              const ok = window.confirm(`Bạn có chắc chắn muốn giữ nguyên toàn bộ bản nháp đang nhập và nâng phiên bản cơ sở lên v${sRev} để lưu đè lên máy chủ?`);
              if (!ok) return;
              currentRevision = sRev;
              conflictServerView = null;
              renderProfileTab();
              showProfileNotice('info', `Đã cập nhật phiên bản cơ sở lên v${currentRevision}. Bạn có thể bấm "Lưu cấu hình nhận diện" để lưu đè.`);
            }
          }, `Giữ bản nháp & áp dụng phiên bản v${conflictServerView.revision} để lưu đè`),
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-danger-ghost bi-btn-sm',
            onClick: () => {
              const ok = window.confirm('Thao tác này sẽ hủy các chỉnh sửa chưa lưu trong bản nháp và thay thế bằng cấu hình mới nhất từ máy chủ. Tiếp tục?');
              if (!ok) return;
              currentRevision = conflictServerView.revision;
              applyDefinition(conflictServerView.definition || {}, false);
              conflictServerView = null;
              renderProfileTab();
              showProfileNotice('info', `Đã nạp lại cấu hình từ máy chủ (v${currentRevision}).`);
            }
          }, 'Hủy bản nháp và nạp lại từ máy chủ')
        )
      );
      container.appendChild(conflictBox);
    } else {
      // Hidden container placeholder for conflict detection
      container.appendChild(
        biEl('div', { id: 'bi-profile-conflict-box', className: 'bi-recovery-box', hidden: true })
      );
    }

    // Profile Notice Area
    const noticeArea = biEl('div', { id: 'bi-profile-notice', hidden: true });
    container.appendChild(noticeArea);

    syncProjectNavbarStats();
    const metrics = computeSetupMetrics();
    const radius = 38;
    const circumference = +(2 * Math.PI * radius).toFixed(1);
    const dashOffset = +((circumference * (100 - metrics.score)) / 100).toFixed(1);

    // Overview Summary Grid (apps/projects/project.html Tasks Summary + apps/projects/files.html Seed Templates)
    const overviewGrid = biEl('div', { className: 'bi-overview-grid' },
      // Col 1: Setup Readiness Summary Card (project.html lines 5410-5490)
      biEl('section', { className: 'bi-card bi-summary-card' },
        biEl('div', { className: 'bi-card-header' },
          biEl('div', {},
            biEl('h3', { className: 'bi-card-title' }, 'Mức độ hoàn thiện nhận diện'),
            biEl('p', { className: 'bi-card-desc' }, 'Tổng hợp các thành phần định danh đang có trong bản nháp')
          ),
          biEl('span', { id: 'bi-meta-revision-label', className: 'bi-badge bi-badge-info' }, currentRevision > 0 ? `v${currentRevision}` : 'Chưa lưu (v0)')
        ),
        biEl('div', { className: 'bi-readiness-wrap' },
          (() => {
            const ringWrap = biEl('div', { className: 'bi-readiness-ring', 'aria-hidden': 'true' });
            ringWrap.innerHTML = `<svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="${radius}" fill="none" stroke="rgba(148,163,184,0.25)" stroke-width="8"></circle><circle cx="48" cy="48" r="${radius}" fill="none" stroke="#1d4ed8" stroke-width="8" stroke-linecap="round" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 48 48)"></circle></svg>`;
            ringWrap.appendChild(biEl('div', { className: 'bi-readiness-center' },
              biEl('strong', {}, `${metrics.score}%`),
              biEl('span', {}, 'Sẵn sàng')
            ));
            return ringWrap;
          })(),
          biEl('div', { className: 'bi-readiness-legend' },
            biEl('div', { className: 'bi-legend-row' },
              biEl('span', { className: 'bi-legend-dot bi-dot-primary' }),
              biEl('span', { className: 'bi-legend-lbl' }, 'Tên chuẩn thương hiệu'),
              biEl('strong', {}, metrics.hasCanonical ? 'Đã khai báo' : 'Thiếu')
            ),
            biEl('div', { className: 'bi-legend-row' },
              biEl('span', { className: 'bi-legend-dot bi-dot-success' }),
              biEl('span', { className: 'bi-legend-lbl' }, 'Biến thể đã duyệt'),
              biEl('strong', {}, `${metrics.approvedAliases} / ${metrics.totalAliases}`)
            ),
            biEl('div', { className: 'bi-legend-row' },
              biEl('span', { className: 'bi-legend-dot bi-dot-warning' }),
              biEl('span', { className: 'bi-legend-lbl' }, 'Ngữ cảnh & Loại trừ'),
              biEl('strong', {}, `${metrics.ctxCount + metrics.exclCount}`)
            ),
            biEl('div', { className: 'bi-legend-row' },
              biEl('span', { className: 'bi-legend-dot bi-dot-info' }),
              biEl('span', { className: 'bi-legend-lbl' }, 'Tên miền chính thức'),
              biEl('strong', {}, `${metrics.domCount}`)
            )
          )
        ),
        biEl('div', { className: 'bi-dashed-notice' },
          biIcon('info', 15),
          biEl('span', {}, 'Hồ sơ và biến thể cần được chuyển sang trạng thái Đã duyệt (Approved) trước khi đưa vào kế hoạch truy vấn.')
        )
      ),

      // Col 2: Seed Templates & Quick-Start Card (apps/projects/files.html + Template Picker)
      biEl('section', { className: 'bi-card bi-template-section' },
        biEl('div', { className: 'bi-card-header' },
          biEl('div', {},
            biEl('h3', { className: 'bi-card-title' }, 'Mẫu cấu hình khởi tạo nhanh'),
            biEl('p', { className: 'bi-card-desc' }, 'Nạp bộ từ khóa mẫu vào bản nháp để tùy biến nhanh (không tự động lưu đè SQL).')
          ),
          biEl('span', { className: 'bi-badge bi-badge-neutral' }, 'Bản nháp')
        ),
        biEl('div', { className: 'bi-template-controls', id: 'bi-template-controls-area' }),
        biEl('div', { className: 'bi-seed-files-grid', id: 'bi-seed-files-grid' })
      )
    );
    container.appendChild(overviewGrid);

    // Render template controls & file cards depending on loading/error/success
    renderTemplateControls();

    // Form Section: Canonical Name & Basic Settings (Item 8: "Thông tin định danh chuẩn")
    const basicCard = biEl('section', { className: 'bi-card' },
      biEl('div', { className: 'bi-card-header' },
        biEl('h3', { className: 'bi-card-title' }, 'Thông tin định danh chuẩn'),
        biEl('span', { className: 'bi-hint' }, 'Tên chính thức và trạng thái phê duyệt')
      ),
      biEl('div', { className: 'bi-form-grid' },
        // Canonical Name
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label bi-label-required', htmlFor: 'bi-canonical-name' }, 'Tên chuẩn của thương hiệu'),
          biEl('input', {
            type: 'text',
            className: 'bi-input',
            id: 'bi-canonical-name',
            required: true,
            maxLength: MAX_CANONICAL_LEN,
            value: activeDraft.canonicalName,
            onInput: (e) => {
              activeDraft.canonicalName = e.target.value;
              syncCanonicalContextLock();
              onDraftChanged();
            }
          }),
          biEl('p', { className: 'bi-hint' }, 'Tên chính thức của tổ chức / thương hiệu (1–120 ký tự).')
        ),

        // Review Status
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-review-status' }, 'Trạng thái hồ sơ'),
          biEl('select', {
            className: 'bi-select',
            id: 'bi-review-status',
            value: activeDraft.reviewStatus,
            onChange: (e) => {
              activeDraft.reviewStatus = e.target.value;
              onDraftChanged();
            }
          },
            biEl('option', { value: 'Draft', selected: activeDraft.reviewStatus === 'Draft' }, 'Bản nháp (Draft)'),
            biEl('option', { value: 'Approved', selected: activeDraft.reviewStatus === 'Approved' }, 'Đã duyệt (Approved)')
          ),
          biEl('p', { className: 'bi-hint' }, 'Hồ sơ cần duyệt trước khi các tên gọi có thể dùng trong truy vấn.')
        ),

        // Canonical Requires Context
        biEl('div', { className: 'bi-form-group bi-full-width' },
          biEl('label', { className: 'bi-checkbox-label', htmlFor: 'bi-canonical-requires-context' },
            biEl('input', {
              type: 'checkbox',
              className: 'bi-checkbox',
              id: 'bi-canonical-requires-context',
              checked: activeDraft.canonicalRequiresContext,
              disabled: isTermRequiringContext(activeDraft.canonicalName),
              onChange: (e) => {
                activeDraft.canonicalRequiresContext = e.target.checked;
                onDraftChanged();
              }
            }),
            biEl('span', {}, 'Tên chuẩn bắt buộc kèm từ khóa ngữ cảnh')
          ),
          biEl('p', { className: 'bi-hint', id: 'bi-canonical-context-hint' },
            isTermRequiringContext(activeDraft.canonicalName)
              ? 'Tên có ≤ 3 ký tự luôn bắt buộc phải kèm ngữ cảnh để tránh nhận diện sai.'
              : 'Bật nếu tên chuẩn dễ trùng với từ thông dụng.'
          )
        )
      )
    );
    container.appendChild(basicCard);

    // Aliases Section (Task 3)
    const aliasesCard = biEl('section', { className: 'bi-card' },
      biEl('div', { className: 'bi-card-header' },
        biEl('div', {},
          biEl('h3', { className: 'bi-card-title' }, 'Danh sách biến thể tên gọi (Tối đa 40)'),
          biEl('p', { className: 'bi-card-desc' }, 'Bí danh, tên sản phẩm, tài khoản mạng xã hội hoặc hashtag liên quan.')
        ),
        biEl('span', {
          className: 'bi-badge bi-badge-neutral',
          id: 'bi-aliases-counter'
        }, `${activeDraft.aliases.length} / ${MAX_ALIASES}`)
      ),

      biEl('div', { className: 'bi-alert bi-alert-info' },
        biIcon('info', 14),
        biEl('span', {}, 'Tên ≤ 3 ký tự hoặc loại Sản phẩm (Product) luôn bắt buộc phải có ngữ cảnh kèm theo. Tên sản phẩm riêng lẻ chưa đủ để xác định thương hiệu. Lưu hồ sơ không tự động duyệt các biến thể; trạng thái Đã duyệt phải được người vận hành chọn rõ ràng.')
      ),

      // Aliases Table Wrapper
      biEl('div', { className: 'bi-alias-table-wrap' },
        biEl('table', { className: 'bi-alias-table', 'aria-label': 'Bảng danh sách biến thể' },
          biEl('thead', {},
            biEl('tr', {},
              biEl('th', { style: 'width: 35%;' }, 'Tên / Giá trị'),
              biEl('th', { style: 'width: 20%;' }, 'Loại hình'),
              biEl('th', { style: 'width: 20%;' }, 'Ngữ cảnh'),
              biEl('th', { style: 'width: 15%;' }, 'Trạng thái'),
              biEl('th', { style: 'width: 10%; text-align: center;' }, 'Xóa')
            )
          ),
          biEl('tbody', { id: 'bi-alias-tbody' })
        )
      ),

      // Add alias button
      biEl('div', {},
        biEl('button', {
          type: 'button',
          className: 'bi-btn bi-btn-secondary bi-btn-sm',
          id: 'bi-add-alias-btn',
          disabled: activeDraft.aliases.length >= MAX_ALIASES,
          onClick: () => addAliasRow()
        }, biIcon('plus', 12), 'Thêm biến thể tên gọi')
      )
    );
    container.appendChild(aliasesCard);

    // Multi-line Arrays Section (Item 5: Không cắt dòng âm thầm, giữ nguyên người dùng nhập)
    const showAdvancedIdentity = !window.BrandTrackerFeatures?.isLoaded?.() || window.BrandTrackerFeatures.isVisible('brands.advancedIdentityRules');
    const multiCard = biEl('section', {
      id: 'brand-advanced-identity',
      className: 'bi-card',
      'data-bt-feature': 'brands.advancedIdentityRules',
      hidden: !showAdvancedIdentity
    },
      biEl('div', { className: 'bi-card-header' },
        biEl('h3', { className: 'bi-card-title' }, 'Từ khóa ngữ cảnh, loại trừ & Tên miền'),
        biEl('p', { className: 'bi-card-desc' }, 'Mỗi mục trên một dòng. Hệ thống sẽ kiểm tra và báo lỗi nếu vượt quá giới hạn hợp đồng.')
      ),

      biEl('div', { className: 'bi-form-grid' },
        // Context Terms
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-context-terms' }, 'Từ khóa ngữ cảnh (Tối đa 30, mỗi mục ≤ 80 ký tự)'),
          biEl('textarea', {
            className: 'bi-textarea',
            id: 'bi-context-terms',
            rows: 5,
            placeholder: 'cloud\nEC2\nbilling',
            value: rawTextareas.contextTerms,
            onInput: (e) => {
              rawTextareas.contextTerms = e.target.value;
              activeDraft.contextTerms = linesToArray(e.target.value);
              onDraftChanged();
            }
          }),
          biEl('p', { className: 'bi-hint' }, 'Từ khóa xuất hiện cùng tên gọi để xác nhận bài viết đang nói về thương hiệu.')
        ),

        // Exclusions
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-exclusions' }, 'Từ khóa loại trừ (Tối đa 30, mỗi mục ≤ 80 ký tự)'),
          biEl('textarea', {
            className: 'bi-textarea',
            id: 'bi-exclusions',
            rows: 5,
            placeholder: 'American Welding Society\ntổ chức hàn',
            value: rawTextareas.exclusions,
            onInput: (e) => {
              rawTextareas.exclusions = e.target.value;
              activeDraft.exclusions = linesToArray(e.target.value);
              onDraftChanged();
            }
          }),
          biEl('p', { className: 'bi-hint' }, 'Tín hiệu phân biệt để tránh nhận diện sai đối tượng đồng âm; không nhằm mục đích xóa bài viết so sánh đối đầu.')
        ),

        // Domains (Item 6: placeholder aws.amazon.com/docs.aws.amazon.com)
        biEl('div', { className: 'bi-form-group bi-full-width' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-domains' }, 'Tên miền chính thức (Tối đa 20 tên miền)'),
          biEl('textarea', {
            className: 'bi-textarea',
            id: 'bi-domains',
            rows: 3,
            placeholder: 'aws.amazon.com\ndocs.aws.amazon.com',
            value: rawTextareas.domains,
            onInput: (e) => {
              rawTextareas.domains = e.target.value;
              activeDraft.domains = linesToArray(e.target.value);
              onDraftChanged();
            }
          }),
          biEl('p', { className: 'bi-hint' }, 'Chỉ nhập DNS host (ví dụ: aws.amazon.com, docs.aws.amazon.com). Tên miền do người vận hành tự khai báo, không được hệ thống xác minh pháp lý bên ngoài.')
        )
      )
    );
    container.appendChild(multiCard);

    // Footer Actions
    const footer = biEl('footer', { className: 'bi-footer' },
      biEl('button', {
        type: 'button',
        className: 'bi-btn bi-btn-secondary',
        onClick: () => attemptClose()
      }, 'Đóng'),
      biEl('button', {
        type: 'button',
        className: 'bi-btn bi-btn-secondary',
        id: 'bi-quick-approve-btn',
        disabled: isSaving,
        title: 'Duyệt toàn bộ bí danh hợp lệ và đặt trạng thái Hồ sơ thành Đã duyệt để dùng ngay cho Thu thập',
        onClick: () => {
          activeDraft.reviewStatus = 'Approved';
          activeDraft.aliases.forEach((a) => { if (a.value && a.value.trim()) a.status = 'Approved'; });
          onDraftChanged();
          saveProfile();
        }
      }, 'Lưu & Duyệt nhanh'),
      biEl('button', {
        type: 'button',
        className: 'bi-btn bi-btn-primary',
        id: 'bi-save-btn',
        disabled: isSaving,
        onClick: () => saveProfile()
      }, isSaving ? 'Đang lưu...' : 'Lưu cấu hình nhận diện')
    );
    container.appendChild(footer);

    if (activeDraft.reviewStatus === 'Approved' && currentRevision > 0 && currentBrand) {
      const nextStepBar = biEl('div', { className: 'bi-alert bi-alert-success', style: 'margin-top: 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;' },
        biEl('span', {}, 'Hồ sơ nhận diện đã sẵn sàng! Chọn bước tiếp theo để thu gom phản hồi:'),
        biEl('div', { style: 'display: flex; flex-wrap: wrap; gap: 8px;' },
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-secondary bi-btn-sm',
            onClick: () => {
              const b = { id: currentBrand.id, name: activeDraft.canonicalName || currentBrand.name };
              closeDialog();
              window.BrandTrackerGoldenFlow?.setupAutoWatch(b);
            }
          }, 'Cài thu gom tự động →'),
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-primary bi-btn-sm',
            onClick: () => {
              const b = { id: currentBrand.id, name: activeDraft.canonicalName || currentBrand.name };
              closeDialog();
              window.BrandTrackerGoldenFlow?.collectManual(b);
            }
          }, 'Thu gom thủ công ngay →')
        )
      );
      container.appendChild(nextStepBar);
    }

    renderAliasRows();
  }

  function renderTemplateControls() {
    const area = document.getElementById('bi-template-controls-area');
    if (!area) return;
    clearElement(area);

    if (seedTemplatesLoading) {
      area.appendChild(biEl('span', { className: 'bi-hint' }, 'Đang tải mẫu cấu hình tham khảo...'));
      return;
    }

    if (seedTemplatesError) {
      area.appendChild(
        biEl('div', { style: 'display: flex; gap: 8px; align-items: center;' },
          biEl('span', { className: 'bi-hint', style: 'color: var(--bt-status-warning);' }, seedTemplatesError),
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-secondary bi-btn-sm',
            onClick: async () => {
              await loadTemplates(true);
              renderTemplateControls();
            }
          }, 'Thử lại tải mẫu')
        )
      );
      return;
    }

    if (!seedTemplates) {
      loadTemplates().then(() => renderTemplateControls());
      return;
    }

    area.appendChild(
      biEl('label', { className: 'bi-sr-only', htmlFor: 'bi-seed-template-select' }, 'Chọn mẫu nhận diện tham khảo')
    );
    const select = biEl('select', {
      className: 'bi-select bi-template-select',
      id: 'bi-seed-template-select',
      value: selectedTemplateId,
      onChange: (event) => {
        selectedTemplateId = event.currentTarget.value;
        const button = document.getElementById('bi-apply-template-btn');
        if (button) button.disabled = !selectedTemplateId;
      }
    },
      biEl('option', { value: '' }, 'Chọn mẫu phù hợp với thương hiệu…'),
      ...seedTemplates.map(t => biEl('option', { value: t.id }, t.name))
    );
    area.appendChild(select);

    const applyBtn = biEl('button', {
      type: 'button',
      className: 'bi-btn bi-btn-secondary',
      id: 'bi-apply-template-btn',
      disabled: !selectedTemplateId,
      onClick: () => {
        const t = seedTemplates.find(item => item.id === selectedTemplateId);
        if (!t) return;

        if (isDirty) {
          const proceed = window.confirm('Bản nháp hiện tại đã có thay đổi chưa lưu. Áp dụng mẫu tham khảo sẽ ghi đè các trường trong bản nháp. Bạn có muốn tiếp tục?');
          if (!proceed) return;
        }

        applySeedTemplate(t);
      }
    }, 'Áp dụng mẫu');
    area.appendChild(applyBtn);

    // Render Project Files-style quick preset cards (apps/projects/files.html)
    const filesGrid = document.getElementById('bi-seed-files-grid');
    if (filesGrid && Array.isArray(seedTemplates)) {
      clearElement(filesGrid);
      for (const t of seedTemplates) {
        const aliasCnt = t.definition?.aliases?.length || 0;
        const isSel = selectedTemplateId === t.id;
        const fCard = biEl('button', {
          type: 'button',
          className: `bi-seed-file-card ${isSel ? 'is-selected' : ''}`,
          onClick: () => {
            selectedTemplateId = t.id;
            select.value = t.id;
            applyBtn.disabled = false;
            filesGrid.querySelectorAll('.bi-seed-file-card').forEach((n) => n.classList.remove('is-selected'));
            fCard.classList.add('is-selected');
          }
        },
          biEl('span', { className: 'bi-seed-file-icon', 'aria-hidden': 'true' }, biIcon('info', 16)),
          biEl('span', { className: 'bi-seed-file-text' },
            biEl('strong', {}, t.name),
            biEl('small', {}, `${aliasCnt} biến thể mẫu`)
          )
        );
        filesGrid.appendChild(fCard);
      }
    }
  }

  function syncCanonicalContextLock() {
    const cb = document.getElementById('bi-canonical-requires-context');
    const hint = document.getElementById('bi-canonical-context-hint');
    if (!cb) return;

    const locked = isTermRequiringContext(activeDraft.canonicalName);
    if (locked) {
      cb.checked = true;
      cb.disabled = true;
      activeDraft.canonicalRequiresContext = true;
      if (hint) hint.textContent = 'Tên có ≤ 3 ký tự luôn bắt buộc phải kèm ngữ cảnh để tránh nhận diện sai.';
    } else {
      cb.disabled = false;
      if (hint) hint.textContent = 'Bật nếu tên chuẩn dễ trùng với từ thông dụng.';
    }
  }

  function applySeedTemplate(template) {
    if (!template?.definition) return;
    const def = template.definition;

    activeDraft.canonicalName = def.canonicalName || currentBrand?.name || '';
    activeDraft.canonicalRequiresContext = Boolean(def.canonicalRequiresContext || isTermRequiringContext(activeDraft.canonicalName));
    activeDraft.reviewStatus = 'Draft'; // Item 6: Always Draft on seed apply

    activeDraft.aliases = (def.aliases || []).map(a => ({
      value: a.value || '',
      kind: a.kind || 'Alias',
      requiresContext: Boolean(a.requiresContext || isTermRequiringContext(a.value, a.kind)),
      status: 'Candidate' // Item 6: Explicit Candidate
    }));

    activeDraft.contextTerms = Array.isArray(def.contextTerms) ? [...def.contextTerms] : [];
    activeDraft.exclusions = Array.isArray(def.exclusions) ? [...def.exclusions] : [];
    activeDraft.domains = Array.isArray(def.domains) ? [...def.domains] : [];

    rawTextareas = {
      contextTerms: activeDraft.contextTerms.join('\n'),
      exclusions: activeDraft.exclusions.join('\n'),
      domains: activeDraft.domains.join('\n')
    };

    onDraftChanged();
    renderProfileTab();
    showProfileNotice('info', 'Đã áp dụng mẫu cấu hình vào bản nháp. Tất cả biến thể đang ở trạng thái Chờ duyệt (Candidate) và hồ sơ là Bản nháp (Draft). Hãy rà soát kỹ trước khi lưu.');
  }

  function showProfileNotice(type, message) {
    const box = document.getElementById('bi-profile-notice');
    if (!box) return;
    box.className = `bi-alert bi-alert-${type}`;
    clearElement(box);
    box.appendChild(biIcon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info', 16));
    box.appendChild(biEl('div', {}, message));
    box.hidden = false;
    announce(message);
  }

  function renderAliasRows() {
    const tbody = document.getElementById('bi-alias-tbody');
    const counter = document.getElementById('bi-aliases-counter');
    const addBtn = document.getElementById('bi-add-alias-btn');
    if (!tbody) return;

    clearElement(tbody);

    if (counter) counter.textContent = `${activeDraft.aliases.length} / ${MAX_ALIASES}`;
    if (addBtn) addBtn.disabled = activeDraft.aliases.length >= MAX_ALIASES;

    if (activeDraft.aliases.length === 0) {
      tbody.appendChild(
        biEl('tr', { className: 'bi-alias-row' },
          biEl('td', { colSpan: 5, style: 'text-align: center; color: var(--bt-text-secondary); padding: 20px;' },
            'Chưa có biến thể tên gọi nào. Bấm "Thêm biến thể tên gọi" để bổ sung.'
          )
        )
      );
      return;
    }

    activeDraft.aliases.forEach((alias, idx) => {
      const lockedContext = isTermRequiringContext(alias.value, alias.kind);
      if (lockedContext) alias.requiresContext = true;

      const row = biEl('tr', { className: 'bi-alias-row' },
        // Value Input
        biEl('td', { className: 'bi-alias-val-cell' },
          biEl('input', {
            type: 'text',
            className: 'bi-input',
            id: `bi-alias-val-${idx}`,
            maxLength: MAX_ALIAS_LEN,
            placeholder: 'Tên biến thể / bí danh',
            'aria-label': `Tên biến thể hàng ${idx + 1}`,
            value: alias.value,
            onInput: (e) => {
              alias.value = e.target.value;
              const nowLocked = isTermRequiringContext(alias.value, alias.kind);
              const cb = document.getElementById(`bi-alias-ctx-${idx}`);
              if (cb) {
                if (nowLocked) {
                  cb.checked = true;
                  cb.disabled = true;
                  alias.requiresContext = true;
                } else if (alias.kind !== 'Product') {
                  cb.disabled = false;
                }
              }
              onDraftChanged();
            }
          })
        ),

        // Kind Select
        biEl('td', { className: 'bi-alias-kind-cell' },
          biEl('select', {
            className: 'bi-select',
            id: `bi-alias-kind-${idx}`,
            'aria-label': `Loại biến thể hàng ${idx + 1}`,
            value: alias.kind,
            onChange: (e) => {
              alias.kind = e.target.value;
              const nowLocked = isTermRequiringContext(alias.value, alias.kind);
              const cb = document.getElementById(`bi-alias-ctx-${idx}`);
              if (cb) {
                if (nowLocked) {
                  cb.checked = true;
                  cb.disabled = true;
                  alias.requiresContext = true;
                } else {
                  cb.disabled = false;
                }
              }
              onDraftChanged();
            }
          },
            ...ALIAS_KINDS.map(k => biEl('option', { value: k.value, selected: alias.kind === k.value }, k.label))
          )
        ),

        // Requires Context Checkbox
        biEl('td', { className: 'bi-alias-ctx-cell' },
          biEl('label', { className: 'bi-checkbox-label', htmlFor: `bi-alias-ctx-${idx}` },
            biEl('input', {
              type: 'checkbox',
              className: 'bi-checkbox',
              id: `bi-alias-ctx-${idx}`,
              checked: alias.requiresContext,
              disabled: lockedContext,
              onChange: (e) => {
                alias.requiresContext = e.target.checked;
                onDraftChanged();
              }
            }),
            biEl('span', { className: 'bi-hint' }, lockedContext ? 'Bắt buộc' : 'Ngữ cảnh')
          )
        ),

        // Status Select
        biEl('td', { className: 'bi-alias-status-cell' },
          biEl('select', {
            className: 'bi-select',
            id: `bi-alias-status-${idx}`,
            'aria-label': `Trạng thái biến thể hàng ${idx + 1}`,
            value: alias.status,
            onChange: (e) => {
              alias.status = e.target.value;
              onDraftChanged();
            }
          },
            ...ALIAS_STATUSES.map(s => biEl('option', { value: s.value, selected: alias.status === s.value }, s.label))
          )
        ),

        // Remove Row Button
        biEl('td', { style: 'text-align: center;' },
          biEl('button', {
            type: 'button',
            className: 'bi-btn bi-btn-danger-ghost bi-btn-sm',
            'aria-label': `Xóa biến thể hàng ${idx + 1}`,
            onClick: () => removeAliasRow(idx)
          }, biIcon('trash', 14))
        )
      );

      tbody.appendChild(row);
    });
  }

  function addAliasRow() {
    if (activeDraft.aliases.length >= MAX_ALIASES) return;
    activeDraft.aliases.push({
      value: '',
      kind: 'Alias',
      requiresContext: false,
      status: 'Candidate'
    });
    onDraftChanged();
    renderAliasRows();
  }

  function removeAliasRow(idx) {
    if (idx < 0 || idx >= activeDraft.aliases.length) return;
    activeDraft.aliases.splice(idx, 1);
    onDraftChanged();
    renderAliasRows();
  }

  // --- Task 5, Item 2, 3, 5, 7: Save Profile with Strict Guards & 409 Resolution ---
  async function saveProfile() {
    if (isSaving || !profileLoaded || profileLoading) return;

    // Read current form values into activeDraft
    const canonicalInput = document.getElementById('bi-canonical-name');
    if (canonicalInput) activeDraft.canonicalName = canonicalInput.value;

    // Strict validation
    const valResult = validateDefinition(activeDraft);
    if (!valResult.isValid) {
      showProfileNotice('error', valResult.errors.join(' | '));
      return;
    }

    const definition = {
      canonicalName: normalizeWhitespace(activeDraft.canonicalName),
      canonicalRequiresContext: Boolean(activeDraft.canonicalRequiresContext || isTermRequiringContext(activeDraft.canonicalName)),
      reviewStatus: activeDraft.reviewStatus,
      aliases: activeDraft.aliases.map(a => ({
        value: normalizeWhitespace(a.value),
        kind: a.kind,
        requiresContext: Boolean(a.requiresContext || isTermRequiringContext(a.value, a.kind)),
        status: a.status
      })),
      contextTerms: activeDraft.contextTerms.map(normalizeWhitespace).filter(Boolean),
      exclusions: activeDraft.exclusions.map(normalizeWhitespace).filter(Boolean),
      domains: activeDraft.domains.map(d => d.trim().toLowerCase()).filter(Boolean)
    };

    // Item 2 & Item 3: Capture generation, brand, actor, and edit generation before save
    const saveGen = ++currentSaveGen;
    const capturedBrandId = currentBrand?.id;
    const capturedActorId = currentActorId;
    const capturedFetchGen = currentFetchGen;
    const savedEditGen = draftEditGen;

    isSaving = true;
    const saveBtn = document.getElementById('bi-save-btn');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';
    }

    try {
      const res = await biApiCall(`/api/crm/brands/${capturedBrandId}/identity`, 'PUT', {
        definition,
        revision: currentRevision
      });

      // Guard check after await
      if (!isOpen || saveGen !== currentSaveGen || capturedBrandId !== currentBrand?.id || capturedActorId !== getCurrentActorId() || capturedFetchGen !== currentFetchGen) {
        return;
      }

      currentRevision = res.revision;

      // Item 3: If no new edits happened during save, sync normalization and clear isDirty
      if (draftEditGen === savedEditGen) {
        if (res.definition) {
          applyDefinition(res.definition, false);
          renderProfileTab();
        }
        isDirty = false;
      } else {
        // User made edits while save was in flight: keep dirty!
        isDirty = true;
      }

      const metaRev = document.getElementById('bi-meta-revision-label');
      if (metaRev) metaRev.textContent = `v${currentRevision}`;

      conflictServerView = null;
      showProfileNotice('success', `Đã lưu cấu hình nhận diện thành công (v${currentRevision}).`);
      announce(`Lưu thành công phiên bản ${currentRevision}.`);
    } catch (err) {
      // Guard check after await
      if (!isOpen || saveGen !== currentSaveGen || capturedBrandId !== currentBrand?.id || capturedActorId !== getCurrentActorId() || capturedFetchGen !== currentFetchGen) {
        return;
      }

      if (err.status === 409) {
        // Item 7: Fetch current server definition to display for side-by-side comparison
        try {
          const sView = await biApiCall(`/api/crm/brands/${capturedBrandId}/identity`, 'GET');
          if (!isOpen || saveGen !== currentSaveGen || capturedBrandId !== currentBrand?.id || capturedActorId !== getCurrentActorId() || capturedFetchGen !== currentFetchGen) {
            return;
          }
          conflictServerView = sView;
          renderProfileTab();
          showProfileNotice('warning', 'Xung đột phiên bản (409): Cấu hình trên máy chủ đã thay đổi. Toàn bộ bản nháp của bạn được giữ nguyên.');
        } catch {
          if (isOpen && saveGen === currentSaveGen && capturedBrandId === currentBrand?.id && capturedActorId === getCurrentActorId() && capturedFetchGen === currentFetchGen) {
            showProfileNotice('warning', 'Xung đột phiên bản (409): Cấu hình trên máy chủ đã thay đổi.');
          }
        }
      } else {
        showProfileNotice('error', `Lỗi khi lưu cấu hình: ${err.message}`);
      }
    } finally {
      if (saveGen === currentSaveGen && capturedBrandId === currentBrand?.id && capturedActorId === getCurrentActorId()) {
        isSaving = false;
        const currentButton = document.getElementById('bi-save-btn');
        if (currentButton) {
          currentButton.disabled = false;
          currentButton.textContent = 'Lưu cấu hình nhận diện';
        }
      }
    }
  }

  // Invalidate the rendered result without replacing the input being edited.
  function invalidateSample() {
    previewState.result = null;
    previewState.error = null;
    previewState.isLoading = false;
    currentPreviewGen++;
    document.querySelector('#bi-tab-panel-preview .bi-preview-result')?.remove();
    document.getElementById('bi-preview-error')?.remove();
    const button = document.getElementById('bi-execute-preview-btn');
    if (button) {
      button.disabled = !profileLoaded || profileLoading;
      button.textContent = 'Kiểm tra nhận diện';
    }
  }

  function invalidateQueryControls() {
    queriesState.result = null;
    queriesState.error = null;
    queriesState.isLoading = false;
    currentQueryGen++;
    document.getElementById('bi-query-results')?.remove();
    document.getElementById('bi-query-error')?.remove();
    const button = document.getElementById('bi-execute-queries-btn');
    if (button) {
      button.disabled = !profileLoaded || profileLoading;
      button.textContent = 'Xem trước kế hoạch truy vấn';
    }
  }

  // --- Task 6 & Item 5, 8: Tab 2 (Kiểm tra / Preview Sample) ---
  function renderPreviewTab() {
    const container = document.getElementById('bi-tab-panel-preview');
    if (!container) return;
    clearElement(container);

    const card = biEl('section', { className: 'bi-card' },
      biEl('div', { className: 'bi-card-header' },
        biEl('div', {},
          biEl('h3', { className: 'bi-card-title' }, 'Kiểm tra mẫu nhận diện'),
          biEl('p', { className: 'bi-card-desc' }, 'Đối chiếu văn bản hoặc URL mẫu với tiêu chí nhận diện trong bản nháp hiện tại. Kết quả kiểm tra mẫu chỉ đối chiếu dựa trên quy tắc cấu hình, không thay thế dữ liệu thực tế, không gọi crawler và không phân tích cảm xúc.')
        )
      ),

      // Input form
      biEl('div', { className: 'bi-form-grid' },
        biEl('div', { className: 'bi-form-group bi-full-width' },
          biEl('label', { className: 'bi-label bi-label-required', htmlFor: 'bi-prev-text' }, 'Nội dung văn bản cần kiểm tra'),
          biEl('textarea', {
            className: 'bi-textarea',
            id: 'bi-prev-text',
            rows: 4,
            maxLength: MAX_SAMPLE_TEXT_LEN,
            placeholder: 'Dán đoạn bài viết hoặc bình luận mẫu cần đối chiếu...',
            value: previewState.text,
            onInput: (e) => {
              previewState.text = e.target.value;
              invalidateSample();
            }
          })
        ),

        biEl('div', { className: 'bi-form-group bi-full-width' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-prev-url' }, 'URL bài viết (tùy chọn)'),
          biEl('input', {
            type: 'url',
            className: 'bi-input',
            id: 'bi-prev-url',
            maxLength: MAX_SAMPLE_URL_LEN,
            placeholder: 'https://example.com/post/123',
            value: previewState.url,
            onInput: (e) => {
              previewState.url = e.target.value;
              invalidateSample();
            }
          })
        ),

        // Collapsible parent context
        biEl('details', { className: 'bi-full-width' },
          biEl('summary', { style: 'cursor: pointer; font-size: var(--bt-font-size-sm); color: var(--bt-accent-text); font-weight: 500;' },
            '＋ Thêm ngữ cảnh bài viết cha / Parent (nếu là bình luận trả lời)'
          ),
          biEl('div', { className: 'bi-form-grid', style: 'margin-top: 10px;' },
            biEl('div', { className: 'bi-form-group bi-full-width' },
              biEl('label', { className: 'bi-label', htmlFor: 'bi-prev-parent-text' }, 'Nội dung bài viết cha (tối đa 12.000 ký tự)'),
              biEl('textarea', {
                className: 'bi-textarea',
                id: 'bi-prev-parent-text',
                rows: 3,
                maxLength: MAX_SAMPLE_TEXT_LEN,
                placeholder: 'Nội dung bài viết gốc của luồng thảo luận...',
                value: previewState.parentText,
                onInput: (e) => {
                  previewState.parentText = e.target.value;
                  invalidateSample();
                }
              })
            ),
            biEl('div', { className: 'bi-form-group bi-full-width' },
              biEl('label', { className: 'bi-label', htmlFor: 'bi-prev-parent-url' }, 'URL bài viết cha (tùy chọn)'),
              biEl('input', {
                type: 'url',
                className: 'bi-input',
                id: 'bi-prev-parent-url',
                maxLength: MAX_SAMPLE_URL_LEN,
                placeholder: 'https://example.com/thread/1',
                value: previewState.parentUrl,
                onInput: (e) => {
                  previewState.parentUrl = e.target.value;
                  invalidateSample();
                }
              })
            )
          )
        )
      ),

      // Explicit Button
      biEl('div', {},
        biEl('button', {
          type: 'button',
          className: 'bi-btn bi-btn-primary',
          id: 'bi-execute-preview-btn',
          disabled: previewState.isLoading || !profileLoaded || profileLoading,
          onClick: () => executePreview()
        }, previewState.isLoading ? 'Đang đối chiếu mẫu...' : 'Kiểm tra nhận diện')
      ),

      // Preview Error Alert
      previewState.error ? biEl('div', { id: 'bi-preview-error', className: 'bi-alert bi-alert-error' },
        biIcon('alert', 16),
        biEl('span', {}, previewState.error)
      ) : null,

      // Results Display
      previewState.result ? renderPreviewResult(previewState.result) : null
    );

    container.appendChild(card);
  }

  async function executePreview() {
    if (!profileLoaded || profileLoading || previewState.isLoading) return;
    // Item 5: Draft MUST pass validation before preview can run
    const valResult = validateDefinition(activeDraft);
    if (!valResult.isValid) {
      previewState.error = `Bản nháp cấu hình chưa hợp lệ: ${valResult.errors.join(' | ')}. Hãy chỉnh sửa tại tab Hồ sơ trước khi kiểm tra.`;
      renderPreviewTab();
      return;
    }

    const text = (previewState.text || '').trim();
    const url = (previewState.url || '').trim();
    const parentText = (previewState.parentText || '').trim();
    const parentUrl = (previewState.parentUrl || '').trim();

    if (!text && !url) {
      previewState.error = 'Vui lòng nhập nội dung văn bản hoặc URL mẫu để đối chiếu.';
      renderPreviewTab();
      return;
    }

    previewState.isLoading = true;
    previewState.error = null;
    previewState.result = null;
    renderPreviewTab();

    const gen = ++currentPreviewGen;
    const actorId = getCurrentActorId();
    const brandId = currentBrand.id;

    try {
      const payload = {
        text,
        url: url || undefined,
        parentText: parentText || undefined,
        parentUrl: parentUrl || undefined,
        draft: activeDraft,
        expectedRevision: currentRevision
      };

      const res = await biApiCall(`/api/crm/brands/${brandId}/identity/preview`, 'POST', payload);
      if (!isOpen || gen !== currentPreviewGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;

      previewState.isLoading = false;
      previewState.result = res;
      renderPreviewTab();
      announce('Đã hoàn thành kiểm tra mẫu.');
    } catch (err) {
      if (!isOpen || gen !== currentPreviewGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;
      previewState.isLoading = false;
      previewState.error = err.message || 'Lỗi khi kiểm tra nhận diện mẫu.';
      renderPreviewTab();
    }
  }

  function renderPreviewResult(result) {
    const decision = result.decision || {};
    const status = decision.status || 'Unrelated';

    let statusBadgeClass = 'bi-badge-neutral';
    let statusLabel = 'Không liên quan (Unrelated)';
    if (status === 'Related') {
      statusBadgeClass = 'bi-badge-success';
      statusLabel = 'Liên quan (Related)';
    } else if (status === 'Ambiguous') {
      statusBadgeClass = 'bi-badge-warning';
      statusLabel = 'Chưa rõ ràng / Cần thêm ngữ cảnh (Ambiguous)';
    }

    const KIND_LABELS = {
      CanonicalName: 'Tên chuẩn',
      Product: 'Sản phẩm',
      Alias: 'Bí danh',
      Handle: 'Tài khoản @',
      Hashtag: 'Thẻ #',
      Domain: 'Tên miền'
    };

    return biEl('div', { className: 'bi-preview-result', style: 'display: flex; flex-direction: column; gap: 14px; margin-top: 14px;' },
      // Status header
      biEl('div', { className: 'bi-meta-bar' },
        biEl('strong', {}, 'Kết quả đối chiếu: '),
        biEl('span', { className: `bi-badge ${statusBadgeClass}` }, statusLabel),
        decision.inherited ? biEl('span', { className: 'bi-badge bi-badge-info' }, 'Kế thừa từ bài cha') : null,
        decision.multipleTargets ? biEl('span', { className: 'bi-badge bi-badge-warning' }, 'Nhiều đối tượng / Loại trừ') : null
      ),

      // Reasons (Item 8: Vietnamese copy, human friendly)
      biEl('div', { className: 'bi-card' },
        biEl('h4', { className: 'bi-card-title' }, 'Căn cứ nhận diện theo quy tắc'),
        biEl('ul', { className: 'bi-reason-list' },
          ...(decision.reasons || []).map(r =>
            biEl('li', { className: 'bi-reason-item' },
              biEl('span', { className: 'bi-reason-main' }, REASON_LABELS[r.code] || r.message || r.code),
              r.code ? biEl('small', { className: 'bi-reason-sub' }, `(Mã kỹ thuật: ${r.code})`) : null
            )
          )
        )
      ),

      // Matches
      (decision.matches && decision.matches.length > 0) ? biEl('div', { className: 'bi-card' },
        biEl('h4', { className: 'bi-card-title' }, 'Các tín hiệu nhận diện đã khớp'),
        biEl('div', { className: 'bi-alias-table-wrap' },
          biEl('table', { className: 'bi-alias-table' },
            biEl('thead', {},
              biEl('tr', {},
                biEl('th', {}, 'Giá trị khớp'),
                biEl('th', {}, 'Loại tín hiệu'),
                biEl('th', {}, 'Nguồn gốc')
              )
            ),
            biEl('tbody', {},
              ...decision.matches.map(m =>
                biEl('tr', { className: 'bi-alias-row' },
                  biEl('td', {}, biEl('code', {}, m.value)),
                  biEl('td', {}, KIND_LABELS[m.kind] || m.kind),
                  biEl('td', {}, m.origin === 'text' ? 'Văn bản' : m.origin === 'url' ? 'Đường dẫn URL' : m.origin === 'parent' ? 'Bài viết cha' : m.origin)
                )
              )
            )
          )
        )
      ) : null,

      // Context & Exclusion term matches
      biEl('div', { className: 'bi-meta-bar' },
        biEl('div', { className: 'bi-meta-item' },
          biEl('strong', {}, 'Từ khóa ngữ cảnh khớp: '),
          biEl('span', {}, (decision.contextMatches && decision.contextMatches.length > 0) ? decision.contextMatches.join(', ') : 'Không có')
        ),
        biEl('div', { className: 'bi-meta-divider' }),
        biEl('div', { className: 'bi-meta-item' },
          biEl('strong', {}, 'Từ khóa loại trừ khớp: '),
          biEl('span', {}, (decision.exclusionMatches && decision.exclusionMatches.length > 0) ? decision.exclusionMatches.join(', ') : 'Không có')
        )
      ),

      // Warnings
      (result.warnings && result.warnings.length > 0) ? biEl('div', { className: 'bi-alert bi-alert-warning' },
        biIcon('alert', 16),
        biEl('ul', { style: 'margin: 0; padding-left: 18px;' },
          ...result.warnings.map(w => biEl('li', {}, w))
        )
      ) : null,

      // Mandatory Disclaimer & Clarifications (Item 8)
      biEl('div', { className: 'bi-card', style: 'background-color: var(--bt-surface-subtle);' },
        biEl('p', { className: 'bi-hint', style: 'margin-bottom: 4px;' },
          '• Kết quả kiểm tra mẫu chỉ đối chiếu dựa trên quy tắc cấu hình, không thay thế dữ liệu thực tế, không sử dụng AI dự đoán và không có tỷ lệ tin cậy phần trăm.'
        ),
        biEl('p', { className: 'bi-hint', style: 'margin-bottom: 4px;' },
          '• Tên sản phẩm riêng lẻ chưa đủ để định danh thương hiệu; cần có tên đối tượng hoặc tên miền chính thức đi kèm.'
        ),
        biEl('p', { className: 'bi-hint' },
          '• Tên miền và danh sách định danh do người vận hành tự khai báo, không được hệ thống xác minh pháp lý độc lập bên ngoài.'
        )
      )
    );
  }

  // --- Task 7 & Item 5, 8: Tab 3 (Truy vấn / Query Preview) ---
  function renderQueriesTab() {
    const container = document.getElementById('bi-tab-panel-queries');
    if (!container) return;
    clearElement(container);

    const card = biEl('section', { className: 'bi-card' },
      biEl('div', { className: 'bi-card-header' },
        biEl('div', {},
          biEl('h3', { className: 'bi-card-title' }, 'Kế hoạch truy vấn mạng xã hội'),
          biEl('p', { className: 'bi-card-desc' }, 'Xem trước các cú pháp tìm kiếm sinh ra cho các nền tảng từ cấu hình nhận diện. Bản xem trước không thể thực thi trực tiếp tại đây.')
        ),
        biEl('span', { className: 'bi-badge bi-badge-neutral' }, 'Chỉ xem trước')
      ),

      // Controls
      biEl('div', { className: 'bi-form-grid' },
        // Platform Selection
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label' }, 'Nền tảng tìm kiếm'),
          biEl('div', { style: 'display: flex; gap: 14px; flex-wrap: wrap; margin-top: 4px;' },
            ['facebook', 'tiktok', 'youtube'].map(p => {
              const label = p === 'facebook' ? 'Facebook' : p === 'tiktok' ? 'TikTok' : 'YouTube';
              return biEl('label', { className: 'bi-checkbox-label', htmlFor: `bi-query-platform-${p}` },
                biEl('input', {
                  type: 'checkbox',
                  className: 'bi-checkbox',
                  id: `bi-query-platform-${p}`,
                  checked: queriesState.platforms.includes(p),
                  onChange: (e) => {
                    if (e.target.checked) {
                      if (!queriesState.platforms.includes(p)) queriesState.platforms.push(p);
                    } else {
                      queriesState.platforms = queriesState.platforms.filter(x => x !== p);
                    }
                    invalidateQueryControls();
                  }
                }),
                biEl('span', {}, label)
              );
            })
          )
        ),

        // Budget per platform
        biEl('div', { className: 'bi-form-group' },
          biEl('label', { className: 'bi-label', htmlFor: 'bi-query-budget' }, 'Số truy vấn tối đa mỗi nền tảng'),
          biEl('input', {
            type: 'number',
            className: 'bi-input',
            id: 'bi-query-budget',
            min: 1,
            max: MAX_QUERY_BUDGET,
            value: queriesState.budget,
            onChange: (e) => {
              const val = parseInt(e.target.value, 10);
              queriesState.budget = isNaN(val) ? DEFAULT_QUERY_BUDGET : Math.min(MAX_QUERY_BUDGET, Math.max(1, val));
              invalidateQueryControls();
            }
          }),
          biEl('p', { className: 'bi-hint' }, 'Từ 1 đến 10 truy vấn mỗi nền tảng (mặc định: 6).')
        )
      ),

      // Action Button
      biEl('div', {},
        biEl('button', {
          type: 'button',
          className: 'bi-btn bi-btn-primary',
          id: 'bi-execute-queries-btn',
          disabled: queriesState.isLoading || !profileLoaded || profileLoading,
          onClick: () => executeQueriesPreview()
        }, queriesState.isLoading ? 'Đang tạo kế hoạch truy vấn...' : 'Xem trước kế hoạch truy vấn')
      ),

      queriesState.error ? biEl('div', { id: 'bi-query-error', className: 'bi-alert bi-alert-error' },
        biIcon('alert', 16),
        biEl('span', {}, queriesState.error)
      ) : null,

      queriesState.result ? biEl('div', { id: 'bi-query-results' }, renderQueriesResult(queriesState.result)) : null
    );

    container.appendChild(card);
  }

  async function executeQueriesPreview() {
    if (!profileLoaded || profileLoading || queriesState.isLoading) return;
    // Item 5: Draft MUST pass validation before queries can run
    const valResult = validateDefinition(activeDraft);
    if (!valResult.isValid) {
      queriesState.error = `Bản nháp cấu hình chưa hợp lệ: ${valResult.errors.join(' | ')}. Hãy chỉnh sửa tại tab Hồ sơ trước khi xem trước truy vấn.`;
      renderQueriesTab();
      return;
    }

    if (queriesState.platforms.length === 0) {
      queriesState.error = 'Vui lòng chọn ít nhất một nền tảng tìm kiếm.';
      renderQueriesTab();
      return;
    }

    queriesState.isLoading = true;
    queriesState.error = null;
    queriesState.result = null;
    renderQueriesTab();

    const gen = ++currentQueryGen;
    const actorId = getCurrentActorId();
    const brandId = currentBrand.id;

    try {
      const payload = {
        draft: activeDraft,
        expectedRevision: currentRevision,
        platforms: queriesState.platforms,
        maxQueriesPerPlatform: queriesState.budget
      };

      const res = await biApiCall(`/api/crm/brands/${brandId}/identity/queries`, 'POST', payload);
      if (!isOpen || gen !== currentQueryGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;

      queriesState.isLoading = false;
      queriesState.result = res;
      renderQueriesTab();
      announce('Đã tạo kế hoạch truy vấn.');
    } catch (err) {
      if (!isOpen || gen !== currentQueryGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;
      queriesState.isLoading = false;
      queriesState.error = err.message || 'Lỗi khi tạo kế hoạch truy vấn.';
      renderQueriesTab();
    }
  }

  function renderQueriesResult(result) {
    const queries = result.queries || [];
    const omittedSeeds = result.omittedSeeds;
    const warnings = result.warnings || [];

    return biEl('div', { style: 'display: flex; flex-direction: column; gap: 14px; margin-top: 14px;' },
      biEl('div', { className: 'bi-alert bi-alert-info' },
        biIcon('info', 16),
        biEl('span', {},
          'Đây là bản xem trước từ hồ sơ nhận diện. Các truy vấn chưa được gửi đến nền tảng để thu thập.'
        )
      ),

      biEl('div', { className: 'bi-query-list' },
        queries.length === 0 ? biEl('div', { className: 'bi-empty-state' }, 'Không sinh được truy vấn nào từ cấu hình hiện tại.') :
        queries.map(q => {
          const platformLabel = q.platform === 'facebook' ? 'Facebook' : q.platform === 'tiktok' ? 'TikTok' : q.platform === 'youtube' ? 'YouTube' : q.platform;
          const setupDesc = SETUP_LABELS[q.setup] || q.setup;
          const originLabel = q.origin === 'CanonicalName' ? 'Tên chuẩn' : ALIAS_KINDS.find(k => k.value === q.origin)?.label || q.origin;

          return biEl('div', { className: 'bi-query-card' },
            biEl('div', { style: 'display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;' },
              biEl('span', { className: 'bi-badge bi-badge-info' }, platformLabel),
              biEl('div', { style: 'display: flex; flex-wrap: wrap; gap: 8px;' },
                biEl('span', { className: 'bi-badge bi-badge-neutral' }, `Từ: ${originLabel}`),
                biEl('span', { className: `bi-badge ${q.sourceEnabled ? 'bi-badge-success' : 'bi-badge-neutral'}` },
                  q.sourceEnabled ? 'Nguồn đang bật' : 'Nguồn chưa bật'
                )
              )
            ),
            biEl('pre', { className: 'bi-query-code' }, q.query),
            biEl('div', { style: 'display: flex; justify-content: space-between; font-size: var(--bt-font-size-xs); color: var(--bt-text-secondary); flex-wrap: wrap; gap: 6px;' },
              biEl('span', {}, `Thiết lập: ${setupDesc}`),
              biEl('span', {}, `Sắp xếp: ${q.sort === 'relevance' ? 'Liên quan' : q.sort} · Thời gian: ${q.timeRange === 'all' ? 'Tất cả' : q.timeRange}`)
            )
          );
        })
      ),

      (typeof omittedSeeds === 'number' && omittedSeeds > 0) ? biEl('div', { className: 'bi-alert bi-alert-warning' },
        biIcon('alert', 16),
        biEl('span', {}, `Có ${omittedSeeds} từ khóa/hạt truy vấn bị lược bỏ do vượt quá ngân sách hoặc tên ứng viên chưa được duyệt.`)
      ) : Array.isArray(omittedSeeds) && omittedSeeds.length > 0 ? biEl('div', { className: 'bi-alert bi-alert-warning' },
        biIcon('alert', 16),
        biEl('div', {},
          biEl('strong', {}, 'Từ khóa bị lược bỏ khỏi truy vấn: '),
          biEl('ul', { style: 'margin: 4px 0 0; padding-left: 18px;' },
            ...omittedSeeds.map(s => biEl('li', {}, typeof s === 'string' ? s : `${s.term || s.query || JSON.stringify(s)}`))
          )
        )
      ) : null,

      warnings.length > 0 ? biEl('div', { className: 'bi-alert bi-alert-warning' },
        biIcon('alert', 16),
        biEl('ul', { style: 'margin: 0; padding-left: 18px;' },
          ...warnings.map(w => biEl('li', {}, w))
        )
      ) : null
    );
  }

  // --- Task 7: Tab 4 (Lịch sử / History) ---
  function renderHistoryTab() {
    const container = document.getElementById('bi-tab-panel-history');
    if (!container) return;
    clearElement(container);

    const card = biEl('section', { className: 'bi-card' },
      biEl('div', { className: 'bi-card-header' },
        biEl('div', {},
          biEl('h3', { className: 'bi-card-title' }, 'Lịch sử phiên bản nhận diện'),
          biEl('p', { className: 'bi-card-desc' }, 'Danh sách 50 phiên bản cấu hình gần nhất được lưu trữ bất biến trên hệ thống.')
        ),
        biEl('button', {
          type: 'button',
          className: 'bi-btn bi-btn-secondary bi-btn-sm',
          disabled: historyState.isLoading,
          onClick: () => loadHistory()
        }, biIcon('refresh', 12), 'Làm mới lịch sử')
      ),

      historyState.isLoading ? biEl('div', { className: 'bi-loading-box' },
        biEl('div', { className: 'bi-spinner' }),
        biEl('p', {}, 'Đang tải lịch sử phiên bản...')
      ) : null,

      historyState.error ? biEl('div', { className: 'bi-alert bi-alert-error' },
        biIcon('alert', 16),
        biEl('span', {}, historyState.error)
      ) : null,

      (historyState.records && historyState.records.length > 0) ? biEl('div', { className: 'bi-activity-timeline' },
        ...historyState.records.slice(0, 6).map((rec) =>
          biEl('div', { className: 'bi-activity-item' },
            biEl('div', { className: 'bi-activity-dot', 'aria-hidden': 'true' }, biIcon('check', 12)),
            biEl('div', { className: 'bi-activity-body' },
              biEl('div', { className: 'bi-activity-head' },
                biEl('strong', {}, `Phiên bản v${rec.revision}`),
                biEl('span', {
                  className: `bi-badge ${rec.reviewStatus === 'Approved' ? 'bi-badge-success' : 'bi-badge-neutral'}`
                }, rec.reviewStatus === 'Approved' ? 'Đã duyệt' : 'Bản nháp')
              ),
              biEl('div', { className: 'bi-activity-meta' }, `${formatDateTimeUtc(rec.createdUtc)} · Lưu bởi ${rec.actorName || 'Hệ thống'}`)
            )
          )
        )
      ) : null,

      renderHistoryTable(historyState.records || [])
    );

    container.appendChild(card);
  }

  async function loadHistory() {
    historyState.isLoading = true;
    historyState.error = null;
    renderHistoryTab();

    const gen = ++currentHistoryGen;
    const actorId = getCurrentActorId();
    const brandId = currentBrand.id;

    try {
      const records = await biApiCall(`/api/crm/brands/${brandId}/identity/history`, 'GET');
      if (!isOpen || gen !== currentHistoryGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;

      historyState.isLoading = false;
      historyState.records = Array.isArray(records) ? records : [];
      renderHistoryTab();
      announce('Đã tải lịch sử phiên bản.');
    } catch (err) {
      if (!isOpen || gen !== currentHistoryGen || actorId !== getCurrentActorId() || currentBrand?.id !== brandId) return;
      historyState.isLoading = false;
      historyState.error = err.message || 'Lỗi khi tải lịch sử nhận diện.';
      renderHistoryTab();
    }
  }

  function renderHistoryTable(records) {
    const tbody = biEl('tbody', {});

    if (!records || records.length === 0) {
      tbody.appendChild(
        biEl('tr', {},
          biEl('td', { colSpan: 4, style: 'text-align: center; color: var(--bt-text-secondary); padding: 20px;' },
            'Chưa có phiên bản lịch sử nào được ghi nhận.'
          )
        )
      );
    } else {
      for (const rec of records) {
        tbody.appendChild(
          biEl('tr', {},
            biEl('td', {}, biEl('strong', {}, `v${rec.revision}`)),
            biEl('td', {},
              biEl('span', {
                className: `bi-badge ${rec.reviewStatus === 'Approved' ? 'bi-badge-success' : 'bi-badge-neutral'}`
              }, rec.reviewStatus === 'Approved' ? 'Đã duyệt (Approved)' : 'Bản nháp (Draft)')
            ),
            biEl('td', {}, formatDateTimeUtc(rec.createdUtc)),
            biEl('td', {}, rec.actorName || '—')
          )
        );
      }
    }

    return biEl('div', { className: 'bi-history-table-wrap' },
      biEl('table', { className: 'bi-history-table', 'aria-label': 'Bảng lịch sử phiên bản' },
        biEl('thead', {},
          biEl('tr', {},
            biEl('th', { style: 'width: 15%;' }, 'Phiên bản'),
            biEl('th', { style: 'width: 25%;' }, 'Trạng thái duyệt'),
            biEl('th', { style: 'width: 35%;' }, 'Thời gian lưu (UTC+7)'),
            biEl('th', { style: 'width: 25%;' }, 'Người thực hiện')
          )
        ),
        tbody
      )
    );
  }

  // --- Public API Export (Task 1 & Item 4: Reset Lifecycle & Draft Protection) ---
  function openIdentity({ id, name }) {
    if (!id || typeof id !== 'string') {
      console.error('[BrandTrackerIdentity] Thiếu BrandId hợp lệ khi mở nhận diện thương hiệu.');
      return;
    }

    const actorId = getCurrentActorId();
    if (!actorId) {
      alert('Vui lòng đăng nhập với tài khoản hợp lệ để cấu hình nhận diện thương hiệu.');
      return;
    }

    // Item 4: If dialog is already open with dirty draft for another brand, confirm before switching
    if (isOpen && isDirty && currentBrand?.id !== id) {
      const ok = window.confirm('Bản nháp của thương hiệu hiện tại có thay đổi chưa lưu. Bạn có chắc chắn muốn chuyển sang thương hiệu khác và hủy bản nháp?');
      if (!ok) return;
    }

    // Complete state reset for brand switch
    currentBrand = { id, name: name || '' };
    currentActorId = actorId;
    previouslyFocusedElement = document.activeElement;

    activeTab = 'profile';
    isDirty = false;
    isSaving = false;
    draftEditGen = 0;
    currentRevision = 0;
    selectedTemplateId = '';
    profileLoading = true;
    profileLoaded = false;
    profileError = null;
    conflictServerView = null;

    currentFetchGen++;
    currentSaveGen++;
    currentPreviewGen++;
    currentQueryGen++;
    currentHistoryGen++;

    activeDraft = {
      canonicalName: name || '',
      canonicalRequiresContext: isTermRequiringContext(name || ''),
      reviewStatus: 'Draft',
      aliases: [],
      contextTerms: [],
      exclusions: [],
      domains: []
    };

    rawTextareas = { contextTerms: '', exclusions: '', domains: '' };
    previewState = { text: '', url: '', parentText: '', parentUrl: '', isLoading: false, result: null, error: null };
    queriesState = { platforms: ['facebook', 'tiktok', 'youtube'], budget: DEFAULT_QUERY_BUDGET, isLoading: false, result: null, error: null };
    historyState = { isLoading: false, records: null, error: null };

    renderDialogShell();
    renderProfileTab();

    const dialog = ensureDialog();
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); }
    } else {
      dialog.setAttribute('open', '');
    }
    isOpen = true;

    const closeBtn = document.getElementById('bi-dialog-close-btn');
    if (closeBtn) closeBtn.focus();

    // Trigger profile fetch
    loadIdentityProfile(id, currentFetchGen, actorId);
  }

  window.BrandTrackerIdentity = {
    open: openIdentity,
    close: closeDialog
  };
})();
