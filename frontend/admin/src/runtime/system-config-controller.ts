/* A settings screen owns its requests and password buffers only while its actor is present. */
(() => {
  const SITE_SETTINGS_KINDS = new Set([
    'site-identity',
    'landing-content',
    'pricing-auth-content',
    'commercial-policy',
    'workspace-limits'
  ]);
  const ARCH_CONFIG_KINDS = new Set(['jobs-schedule', 'security-policy']);
  let host = null, view = null, actor = null, active = false, sequence = 0;
  let busy = false, groups = [], error = '', message = '', selectedKind, scheduled = false;
  let bedrockCatalog = null, pipelineRuntime = null, oauthGateways = null, featureCatalog = null, architectureStatus = null, awsServiceHub = null;
  const user = () => window.businessSession?.user;
  const eligible = () => user()?.role === 'Admin' && !!user()?.id &&
    document.body.dataset.workspaceRoute === 'admin/system-config' && !document.querySelector('[data-page="admin"]')?.hidden;
  const current = (ticket, owner) => ticket === sequence && owner === actor && user()?.id === owner && eligible();

  function consumePendingJump() {
    if (window.__btAdminConfigKind) {
      selectedKind = window.__btAdminConfigKind;
      delete window.__btAdminConfigKind;
    } else if (/^\/?admin\/cloud\/?$/i.test(location.pathname) && !selectedKind) {
      selectedKind = 'aws-service-hub';
    }
  }

  function paint() {
    if (view && eligible()) {
      view.update({
        groups,
        selectedKind,
        busy,
        error,
        message,
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        onAction: act,
        onRefresh: load,
        onQualityPreview: preview,
        bedrockCatalog,
        onProbeIntelligence: probeIntelligence,
        pipelineRuntime,
        onPipelinePreview: previewPipeline,
        oauthGateways,
        onSaveOAuthGateways: saveOAuthGateways,
        featureCatalog,
        onSaveFeatureCatalog: saveFeatureCatalog,
        onResetFeatureCatalog: resetFeatureCatalog,
        onRollbackFeatureCatalog: rollbackFeatureCatalog,
        architectureStatus,
        onTriggerCronJob: triggerCronJob,
        awsServiceHub,
        onToggleAwsService: toggleAwsService,
        onSaveAwsService: saveAwsService,
        onProbeAwsService: probeAwsService,
        onCreateArchitectureSnapshot: createArchitectureSnapshot,
        onNavigateAdminRoute: (routeId) => window.BrandTrackerAdmin?.navigate?.(routeId)
      });
    }
  }

  function clear() {
    sequence++; active = false; busy = false; groups = []; error = ''; message = ''; selectedKind = undefined;
    bedrockCatalog = null; pipelineRuntime = null; oauthGateways = null; featureCatalog = null; architectureStatus = null; awsServiceHub = null;
    view?.dispose(); view = null; host?.remove(); host = null;
  }

  function readGroups(model) {
    if (Array.isArray(model)) return [];
    if (!model || !Array.isArray(model.groups)) throw Error('Chưa đọc được danh mục cấu hình. Hãy tải lại.');
    return model.groups;
  }

  function makeFeatureCatalogGroup(fc) {
    return {
      kind: 'ui-feature-catalog',
      title: 'Phân loại & Ẩn/Hiện Tính năng',
      description: 'Xếp loại 23 tính năng Web Product theo Cơ bản (Core) / Nâng cao (Advanced), bật/tắt tức thì và khóa công tắc chế độ trên Header.',
      applyMode: 'Immediate',
      status: 'Available',
      revision: Number(fc.revision || 0),
      hash: String(fc.hash || ''),
      fields: [],
      history: Array.isArray(fc.history) ? fc.history : []
    };
  }

  function makeOAuthGroup(gw) {
    return {
      kind: 'oauth-gateways',
      title: 'Cổng đăng nhập OAuth (Google & GitHub)',
      description: 'Cấu hình Google OAuth 2.0 và GitHub OAuth App (PKCE S256), sao chép Callback URL và quản lý Client Secret mã hóa DataProtection.',
      applyMode: 'Immediate',
      status: 'Available',
      revision: Number(gw.revision || 0),
      hash: '',
      fields: [],
      history: []
    };
  }

  function makeAwsServiceHubGroup(hub) {
    return {
      kind: 'aws-service-hub',
      title: 'Kiến trúc AWS & Công tắc Dịch vụ',
      description: 'Điều khiển bật/tắt tức thì, cấu hình thông số mã hóa và kiểm tra kết nối trực tiếp cho toàn bộ 15 dịch vụ AWS & hệ thống.',
      applyMode: 'Immediate',
      status: 'Available',
      revision: Number(hub.revision || 0),
      hash: '',
      fields: [],
      history: []
    };
  }

  function mergeAllGroups(sysModel, siteModel, pipeModel, oauthModel, featureModel, archModel, awsHubModel) {
    const base = readGroups(sysModel);
    const leading = [];
    if (awsHubModel && !Array.isArray(awsHubModel) && Array.isArray(awsHubModel.services)) {
      leading.push(makeAwsServiceHubGroup(awsHubModel));
    }
    const extra = [];
    if (featureModel && !Array.isArray(featureModel) && Array.isArray(featureModel.items) && featureModel.items.length > 0) {
      extra.push(makeFeatureCatalogGroup(featureModel));
    }
    if (siteModel && !Array.isArray(siteModel) && Array.isArray(siteModel.groups)) {
      extra.push(...siteModel.groups);
    }
    if (pipeModel && !Array.isArray(pipeModel) && pipeModel.group && typeof pipeModel.group.kind === 'string') {
      extra.push(pipeModel.group);
    }
    if (oauthModel && !Array.isArray(oauthModel) && typeof oauthModel.googleCallbackUrl === 'string') {
      extra.push(makeOAuthGroup(oauthModel));
    }
    if (archModel && !Array.isArray(archModel) && Array.isArray(archModel.groups)) {
      extra.push(...archModel.groups);
    }
    if (!leading.length && !extra.length) return base;
    const seen = new Set();
    const merged = [];
    for (const g of [...leading, ...base, ...extra]) {
      if (g && typeof g.kind === 'string' && !seen.has(g.kind)) {
        seen.add(g.kind);
        merged.push(g);
      }
    }
    return merged;
  }

  async function fetchAllData() {
    if (!window.BrandTrackerAdmin && !window.BrandTrackerRoutes) {
      const model = await api('/api/admin/system-config');
      return {
        groups: readGroups(model),
        bedrockCatalog: null,
        pipelineRuntime: null,
        oauthGateways: null,
        featureCatalog: null,
        architectureStatus: null,
        awsServiceHub: null
      };
    }
    const [sysModel, siteModel, pipeModel, oauthModel, catalogModel, featureModel, archModel, awsModel] = await Promise.all([
      api('/api/admin/system-config'),
      api('/api/admin/site-settings').catch(() => null),
      api('/api/admin/pipeline-config').catch(() => null),
      api('/api/admin/oauth-gateways').catch(() => null),
      api('/api/admin/bedrock/catalog').catch(() => null),
      api('/api/admin/feature-catalog').catch(() => null),
      api('/api/admin/architecture-config').catch(() => null),
      api('/api/admin/aws-services').catch(() => null)
    ]);
    const validCatalog =
      catalogModel && !Array.isArray(catalogModel) && Array.isArray(catalogModel.extractionModels)
        ? catalogModel
        : null;
    const validRuntime =
      pipeModel && !Array.isArray(pipeModel) && pipeModel.runtime && typeof pipeModel.runtime === 'object'
        ? pipeModel.runtime
        : null;
    const validOAuth =
      oauthModel && !Array.isArray(oauthModel) && typeof oauthModel.googleCallbackUrl === 'string'
        ? oauthModel
        : null;
    const validFeatures =
      featureModel && !Array.isArray(featureModel) && Array.isArray(featureModel.items) && featureModel.items.length > 0
        ? featureModel
        : null;
    const validArchStatus =
      archModel && !Array.isArray(archModel) && archModel.status && Array.isArray(archModel.status.cronJobs)
        ? archModel.status
        : null;
    const validAwsHub =
      awsModel && !Array.isArray(awsModel) && Array.isArray(awsModel.services)
        ? awsModel
        : null;
    return {
      groups: mergeAllGroups(sysModel, siteModel, pipeModel, validOAuth, validFeatures, archModel, validAwsHub),
      bedrockCatalog: validCatalog,
      pipelineRuntime: validRuntime,
      oauthGateways: validOAuth,
      featureCatalog: validFeatures,
      architectureStatus: validArchStatus,
      awsServiceHub: validAwsHub
    };
  }

  async function load() {
    if (!eligible() || busy) return;
    consumePendingJump();
    const ticket = ++sequence, owner = actor;
    busy = true; error = ''; message = ''; paint();
    try {
      const next = await fetchAllData();
      if (current(ticket, owner)) {
        groups = next.groups;
        bedrockCatalog = next.bedrockCatalog;
        pipelineRuntime = next.pipelineRuntime;
        oauthGateways = next.oauthGateways;
        featureCatalog = next.featureCatalog;
        architectureStatus = next.architectureStatus;
        awsServiceHub = next.awsServiceHub;
      }
    } catch (e) {
      if (current(ticket, owner)) error = e?.message || 'Chưa tải được cấu hình. Hãy thử lại.';
    } finally {
      if (current(ticket, owner)) { busy = false; paint(); }
    }
  }

  function isSafeProviderMessage(msg) {
    if (typeof msg !== 'string' || !msg) return false;
    return /^(Cần |Chọn |Khóa API |Mô hình|Inference Profile |Phiên bản|Cấu hình AI đã thay đổi|Chỉ quản trị viên|Giá trị cấu hình|Chưa tìm thấy biến|OpenAI |Google |Bedrock )/.test(msg);
  }

  async function act(kind, action, input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const ticket = ++sequence, owner = actor;
    busy = true; error = ''; message = ''; paint();
    const isSiteSetting = SITE_SETTINGS_KINDS.has(kind);
    const isArchConfig = ARCH_CONFIG_KINDS.has(kind);
    const isPipeline = kind === 'pipeline';
    // Keep unknown/raw server errors generic for provider commands to avoid reflecting submitted credentials,
    // while surfacing explicit Vietnamese validation diagnostics.
    const defaultProviderFailure = 'Chưa áp dụng được cấu hình AI. Kiểm tra trường nhập hoặc tải lại khi phiên bản đã thay đổi.';
    try {
      const path = kind === 'providers'
        ? '/api/admin/intelligence-config/'
        : isPipeline
          ? '/api/admin/pipeline-config/'
          : isArchConfig
            ? '/api/admin/architecture-config/' + encodeURIComponent(kind) + '/'
            : isSiteSetting
              ? '/api/admin/site-settings/' + encodeURIComponent(kind) + '/'
              : '/api/admin/system-config/' + encodeURIComponent(kind) + '/';
      await api(path + action, 'POST', input);
      if (!current(ticket, owner)) return;
      message = {
        validate: 'Cấu hình hợp lệ về định dạng và ngân sách.',
        draft: 'Đã lưu cấu hình.',
        publish: isSiteSetting || isArchConfig ? 'Đã lưu và áp dụng trực tiếp lên toàn hệ thống.' : 'Đã lưu cấu hình. Áp dụng cho tác vụ mới.',
        rollback: 'Đã khôi phục cấu hình.'
      }[action];
      if (isSiteSetting && (action === 'publish' || action === 'rollback')) {
        window.dispatchEvent(new CustomEvent('brandtracker:site-config-updated', { detail: { kind, action } }));
      }
      if (action !== 'validate') {
        try {
          const next = await fetchAllData();
          if (current(ticket, owner)) {
            groups = next.groups;
            bedrockCatalog = next.bedrockCatalog;
            pipelineRuntime = next.pipelineRuntime;
            oauthGateways = next.oauthGateways;
            featureCatalog = next.featureCatalog;
            architectureStatus = next.architectureStatus;
            awsServiceHub = next.awsServiceHub;
            selectedKind = kind;
          }
        } catch {
          if (current(ticket, owner)) error = 'Thay đổi đã được lưu. Hãy làm mới để đọc phiên bản hiện tại.';
        }
      }
    } catch (e) {
      if (current(ticket, owner)) {
        const rawMsg = e?.message || '';
        error = kind === 'providers'
          ? (isSafeProviderMessage(rawMsg) ? rawMsg : defaultProviderFailure)
          : (rawMsg || 'Chưa lưu được cấu hình. Hãy thử lại.');
        throw Error(error);
      }
    } finally {
      if (current(ticket, owner)) { busy = false; paint(); }
    }
  }

  async function preview(input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const result = await api('/api/admin/quality-policy/preview', 'POST', input);
    if (!current(ticket, owner)) throw Error('Phiên so sánh đã thay đổi. Hãy thử lại.');
    return result;
  }

  async function probeIntelligence(input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const result = await api('/api/admin/intelligence-config/probe', 'POST', input);
    if (!current(ticket, owner)) throw Error('Phiên kiểm tra kết nối đã thay đổi. Hãy thử lại.');
    return result;
  }

  async function previewPipeline(input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const result = await api('/api/admin/pipeline-config/preview', 'POST', input);
    if (!current(ticket, owner)) throw Error('Phiên mô phỏng đã thay đổi. Hãy thử lại.');
    return result;
  }

  async function saveOAuthGateways(input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const updated = await api('/api/admin/oauth-gateways', 'PUT', input);
    if (!current(ticket, owner)) throw Error('Phiên cấu hình OAuth đã thay đổi. Hãy thử lại.');
    oauthGateways = updated;
    groups = groups.map((g) => (g.kind === 'oauth-gateways' ? makeOAuthGroup(updated) : g));
    selectedKind = 'oauth-gateways';
    paint();
    window.dispatchEvent(new CustomEvent('brandtracker:site-config-updated', { detail: { kind: 'oauth-gateways', action: 'publish' } }));
    return updated;
  }

  async function refreshFeatureCatalogAfterMutation(owner, ticket, action) {
    const fresh = await api('/api/admin/feature-catalog');
    if (!current(ticket, owner)) throw Error('Phiên quản trị danh mục tính năng đã thay đổi. Hãy tải lại.');
    featureCatalog = fresh;
    groups = groups.map((g) => (g.kind === 'ui-feature-catalog' ? makeFeatureCatalogGroup(fresh) : g));
    selectedKind = 'ui-feature-catalog';
    paint();
    window.dispatchEvent(new CustomEvent('brandtracker:site-config-updated', { detail: { kind: 'ui-feature-catalog', action } }));
    return fresh;
  }

  async function saveFeatureCatalog(input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    await api('/api/admin/feature-catalog', 'PUT', input);
    return refreshFeatureCatalogAfterMutation(owner, ticket, 'publish');
  }

  async function resetFeatureCatalog(expectedRevision) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    await api('/api/admin/feature-catalog/reset', 'POST', { expectedRevision });
    return refreshFeatureCatalogAfterMutation(owner, ticket, 'reset');
  }

  async function rollbackFeatureCatalog(expectedRevision, targetRevision) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    await api('/api/admin/feature-catalog/rollback', 'POST', { expectedRevision, targetRevision });
    return refreshFeatureCatalogAfterMutation(owner, ticket, 'rollback');
  }

  async function triggerCronJob(jobId) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const status = await api('/api/admin/architecture/jobs/' + encodeURIComponent(jobId) + '/trigger', 'POST', {});
    if (!current(ticket, owner)) throw Error('Phiên quản trị đã thay đổi. Hãy tải lại.');
    architectureStatus = status;
    paint();
    return status;
  }

  async function refreshAwsHubState(owner, ticket, updated) {
    if (!current(ticket, owner)) throw Error('Phiên quản trị đã thay đổi. Hãy tải lại.');
    awsServiceHub = updated;
    groups = groups.map((g) => (g.kind === 'aws-service-hub' ? makeAwsServiceHubGroup(updated) : g));
    selectedKind = 'aws-service-hub';
    paint();
    return updated;
  }

  async function toggleAwsService(serviceId, enabled) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const updated = await api('/api/admin/aws-services/' + encodeURIComponent(serviceId) + '/toggle', 'POST', { enabled });
    return refreshAwsHubState(owner, ticket, updated);
  }

  async function saveAwsService(serviceId, input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const updated = await api('/api/admin/aws-services/' + encodeURIComponent(serviceId), 'PUT', input);
    return refreshAwsHubState(owner, ticket, updated);
  }

  async function probeAwsService(serviceId, input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const res = await api('/api/admin/aws-services/' + encodeURIComponent(serviceId) + '/probe', 'POST', input || {});
    if (!current(ticket, owner)) throw Error('Phiên kiểm tra kết nối đã thay đổi. Hãy thử lại.');
    return res;
  }

  async function createArchitectureSnapshot() {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const owner = actor, ticket = sequence;
    const snap = await api('/api/admin/artifacts/snapshot', 'POST', {});
    const freshHub = await api('/api/admin/aws-services').catch(() => null);
    if (current(ticket, owner) && freshHub && Array.isArray(freshHub.services)) {
      awsServiceHub = freshHub;
      groups = groups.map((g) => (g.kind === 'aws-service-hub' ? makeAwsServiceHubGroup(freshHub) : g));
      paint();
    }
    return snap;
  }

  function sync() {
    const owner = user()?.id || null;
    if (actor !== owner || !eligible()) {
      if (view || active || groups.length) clear();
      actor = owner;
    }
    if (!eligible()) return;
    if (active) {
      if (window.__btAdminConfigKind) {
        consumePendingJump();
        paint();
      }
      return;
    }
    const factory = window.BrandTrackerAdminUi?.createConfigurationCenter;
    const root = document.querySelector('[data-page="admin"]');
    if (!factory || !root) return;
    consumePendingJump();
    const slot = root.querySelector('[data-admin-slot="system-config"]') || root;
    host = document.createElement('section'); host.id = 'system-config'; host.dataset.adminPanel = 'system-config'; slot.append(host);
    view = factory(host, {
      groups: [],
      selectedKind,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      busy: false,
      error: '',
      message: '',
      onAction: act,
      onRefresh: load,
      onQualityPreview: preview,
      bedrockCatalog,
      onProbeIntelligence: probeIntelligence,
      pipelineRuntime,
      onPipelinePreview: previewPipeline,
      oauthGateways,
      onSaveOAuthGateways: saveOAuthGateways,
      featureCatalog,
      onSaveFeatureCatalog: saveFeatureCatalog,
      onResetFeatureCatalog: resetFeatureCatalog,
      onRollbackFeatureCatalog: rollbackFeatureCatalog,
      architectureStatus,
      onTriggerCronJob: triggerCronJob
    });
    active = true;
    load();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; sync(); });
  }
  window.addEventListener('brandtracker:admin-select-config', (ev) => {
    if (ev?.detail?.kind) {
      selectedKind = ev.detail.kind;
      delete window.__btAdminConfigKind;
      paint();
    }
  });
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true,
    attributes: true, attributeFilter: ['hidden', 'data-workspace-route'] });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('brandtracker:page', schedule);
  window.addEventListener('brandtracker:admin-ready', schedule);
  schedule();
})();
