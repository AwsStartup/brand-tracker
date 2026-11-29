/* BrandTracker Feature Catalog — Core / Advanced Tiering & Runtime Visibility Engine
   Hydrated from GET /api/config/public (publicConfig.featureCatalog) or GET /api/feature-catalog.
   Backwards-compatible: when /api/config/public returns no valid featureCatalog (e.g. static test mocks),
   isLoaded() stays false so legacy E2E flows keep their default surfaces untouched. */
(() => {
  'use strict';

  let catalog = null;
  const itemMap = new Map();
  let readyResolved = false;
  let resolveReady;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });

  function markReady() {
    if (readyResolved) return;
    readyResolved = true;
    resolveReady(Boolean(catalog));
  }

  // Safety timeout so callers awaiting BrandTrackerFeatures.ready can never hang
  setTimeout(markReady, 2500);

  function isValidCatalog(raw) {
    return Boolean(
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      Array.isArray(raw.items) &&
      raw.items.length > 0
    );
  }

  function getModePolicy() {
    const mp = catalog?.modePolicy;
    return {
      defaultMode: mp?.defaultMode === 'advanced' ? 'advanced' : 'basic',
      allowUserModeSwitch: mp?.allowUserModeSwitch !== false
    };
  }

  function getUserStoredMode() {
    const uid = window.businessSession?.user?.id;
    if (!uid) return null;
    try {
      const val = localStorage.getItem('brandtracker.workspace-mode.v1.' + uid);
      return val === 'advanced' || val === 'basic' ? val : null;
    } catch {
      return null;
    }
  }

  function getEffectiveMode(currentMode?: string) {
    const policy = getModePolicy();
    if (policy.allowUserModeSwitch === false) {
      return policy.defaultMode;
    }
    const candidate = currentMode || window.BrandTrackerMode?.get?.() || document.documentElement.dataset.metronicMode;
    if (candidate === 'advanced' || candidate === 'basic') return candidate;
    return policy.defaultMode;
  }

  /**
   * Canonical visibility rule matching docs/architecture/brandtracker-feature-tiering-quick-insight-api.v1.md
   */
  function isFeatureVisible(itemOrKey: any, currentMode?: string, modePolicyOverride?: any) {
    if (typeof itemOrKey === 'string') {
      if (!catalog) return true;
      const item = itemMap.get(itemOrKey);
      if (!item) return true;
      return isFeatureVisible(item, currentMode, modePolicyOverride || getModePolicy());
    }
    const item = itemOrKey;
    const policy = modePolicyOverride || getModePolicy();
    if (!item || !item.enabled) return false;
    const effective = policy?.allowUserModeSwitch === false
      ? (policy?.defaultMode || 'basic')
      : (currentMode || getEffectiveMode() || policy?.defaultMode || 'basic');
    return effective === 'advanced' ? true : item.tier === 'core';
  }

  function syncModeWithPolicy() {
    if (!catalog) return;
    const policy = getModePolicy();
    const switchEl = document.querySelector('#kt_header .bt-header-mode-switch');
    if (switchEl) {
      switchEl.hidden = policy.allowUserModeSwitch === false;
    }
    const acctSel = document.getElementById('bt-account-mode-select');
    if (acctSel) {
      acctSel.disabled = policy.allowUserModeSwitch === false;
      const note = document.getElementById('bt-account-mode-lock-note');
      if (note) note.hidden = policy.allowUserModeSwitch !== false;
    }

    const desiredMode = policy.allowUserModeSwitch === false
      ? policy.defaultMode
      : (getUserStoredMode() || policy.defaultMode);

    const curDomMode = document.documentElement.dataset.metronicMode;
    if (curDomMode !== desiredMode) {
      window.BrandTrackerMode?.applyPolicyMode?.(desiredMode);
    }
    if (acctSel && acctSel.value !== desiredMode) {
      acctSel.value = desiredMode;
    }
  }

  function applyDomVisibility() {
    if (!catalog) {
      delete document.documentElement.dataset.btCatalogLoaded;
      delete document.documentElement.dataset.btFeatAnalysisScope;
      delete document.documentElement.dataset.btFeatAnalysisDiagnostics;
      delete document.documentElement.dataset.btFeatAnalysisPlaybook;
      delete document.documentElement.dataset.btFeatThreadQuality;
      delete document.documentElement.dataset.btFeatBrandAdvanced;
      delete document.documentElement.dataset.btFeatCollectAdvanced;
      return;
    }

    document.documentElement.dataset.btCatalogLoaded = 'true';
    const policy = getModePolicy();
    const mode = getEffectiveMode();

    const switchEl = document.querySelector('#kt_header .bt-header-mode-switch');
    if (switchEl) {
      switchEl.hidden = policy.allowUserModeSwitch === false;
    }

    // Set root feature state flags for context-scoped CSS rules (e.g. /explore vs /collect sharing #discovery-form)
    document.documentElement.dataset.btFeatAnalysisScope =
      isFeatureVisible('analysis.scopeDateSourceFilters', mode, policy) ? 'on' : 'off';
    document.documentElement.dataset.btFeatAnalysisDiagnostics =
      isFeatureVisible('analysis.technicalDiagnostics', mode, policy) ? 'on' : 'off';
    document.documentElement.dataset.btFeatAnalysisPlaybook =
      isFeatureVisible('analysis.problemLocationAndPlaybook', mode, policy) ? 'on' : 'off';
    document.documentElement.dataset.btFeatThreadQuality =
      isFeatureVisible('thread.qualityMatrixDetail', mode, policy) ? 'on' : 'off';
    document.documentElement.dataset.btFeatBrandAdvanced =
      isFeatureVisible('brands.advancedIdentityRules', mode, policy) ? 'on' : 'off';
    document.documentElement.dataset.btFeatCollectAdvanced =
      isFeatureVisible('collect.scheduledWatchAndBatch', mode, policy) ? 'on' : 'off';

    // Update all declarative [data-bt-feature] nodes (preserving RBAC hidden flags when present)
    const session = window.businessSession;
    const isAdmin = session?.user?.role === 'Admin';
    const isAdminOrLocal = isAdmin || session?.enabled === false;
    const isLocalOnly = session?.enabled === false;

    document.querySelectorAll('[data-bt-feature]').forEach((node) => {
      const featKey = node.dataset.btFeature;
      if (!featKey) return;
      // Never hide Admin collection tools mounted inside /admin/collection
      if (node.closest('[data-admin-slot="collection"]') || node.closest('[data-page="admin"]')) {
        return;
      }
      let visible = isFeatureVisible(featKey, mode, policy);
      if (node.dataset.btAdminSub === 'true' && !isAdminOrLocal) visible = false;
      if (node.dataset.btLocalOnly === 'true' && !isLocalOnly) visible = false;
      if (node.dataset.btRbacHidden === 'true') visible = false;
      node.hidden = !visible;
    });

    // Also keep #comment-quality aligned with thread.qualityMatrixDetail
    const commentQuality = document.getElementById('comment-quality');
    if (commentQuality) {
      commentQuality.hidden = !isFeatureVisible('thread.qualityMatrixDetail', mode, policy);
    }

    // Keep #bt-explore-history-slot aligned with analysis.technicalDiagnostics
    const historySlot = document.getElementById('bt-explore-history-slot');
    if (historySlot) {
      historySlot.hidden = !isFeatureVisible('analysis.technicalDiagnostics', mode, policy);
    }
  }

  function emitChange() {
    window.dispatchEvent(new CustomEvent('brandtracker:feature-catalog-changed', {
      detail: {
        loaded: Boolean(catalog),
        mode: getEffectiveMode(),
        modePolicy: getModePolicy(),
        revision: catalog?.revision ?? 0
      }
    }));
  }

  function apply(rawCatalog) {
    if (!isValidCatalog(rawCatalog)) {
      markReady();
      return false;
    }
    catalog = {
      revision: Number(rawCatalog.revision || 0),
      hash: String(rawCatalog.hash || ''),
      modePolicy: {
        defaultMode: rawCatalog.modePolicy?.defaultMode === 'advanced' ? 'advanced' : 'basic',
        allowUserModeSwitch: rawCatalog.modePolicy?.allowUserModeSwitch !== false
      },
      sections: Array.isArray(rawCatalog.sections) ? rawCatalog.sections : [],
      items: rawCatalog.items,
      summary: rawCatalog.summary || null
    };
    itemMap.clear();
    for (const item of catalog.items) {
      if (item && typeof item.key === 'string') {
        itemMap.set(item.key, item);
      }
    }
    syncModeWithPolicy();
    applyDomVisibility();
    markReady();
    emitChange();
    return true;
  }

  async function refresh() {
    try {
      const res = await fetch('/api/feature-catalog', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) return false;
      const data = await res.json();
      return apply(data);
    } catch {
      return false;
    }
  }

  window.addEventListener('brandtracker:mode-change', () => {
    if (!catalog) return;
    const policy = getModePolicy();
    if (policy.allowUserModeSwitch === false) {
      const enforced = policy.defaultMode;
      if (document.documentElement.dataset.metronicMode !== enforced) {
        window.BrandTrackerMode?.applyPolicyMode?.(enforced);
      }
    }
    applyDomVisibility();
    emitChange();
  });

  window.addEventListener('brandtracker:session-changed', () => {
    if (!catalog) return;
    syncModeWithPolicy();
    applyDomVisibility();
    emitChange();
  });

  window.addEventListener('brandtracker:page', () => {
    if (!catalog) return;
    applyDomVisibility();
  });

  window.BrandTrackerFeatures = Object.freeze({
    apply,
    refresh,
    markReady,
    ready: readyPromise,
    isLoaded: () => Boolean(catalog),
    getCatalog: () => catalog,
    getItem: (key) => itemMap.get(key) || null,
    getModePolicy,
    getEffectiveMode,
    isFeatureVisible,
    isVisible: (key) => isFeatureVisible(key),
    applyDomVisibility
  });
})();
