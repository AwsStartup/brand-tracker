/* A settings screen owns its requests and password buffers only while its actor is present. */
(() => {
  let host = null, view = null, actor = null, active = false, sequence = 0;
  let busy = false, groups = [], error = '', message = '', selectedKind, scheduled = false;
  const user = () => window.businessSession?.user;
  const eligible = () => user()?.role === 'Admin' && !!user()?.id &&
    document.body.dataset.workspaceRoute === 'admin/system-config' && !document.querySelector('[data-page="admin"]')?.hidden;
  const current = (ticket, owner) => ticket === sequence && owner === actor && user()?.id === owner && eligible();

  function paint() {
    if (view && eligible()) view.update({ groups, selectedKind, busy, error, message,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', onAction: act, onRefresh: load, onQualityPreview: preview });
  }

  function clear() {
    sequence++; active = false; busy = false; groups = []; error = ''; message = ''; selectedKind = undefined;
    view?.dispose(); view = null; host?.remove(); host = null;
  }

  function readGroups(model) {
    if (!model || !Array.isArray(model.groups)) throw Error('Chưa đọc được danh mục cấu hình. Hãy tải lại.');
    return model.groups;
  }

  async function load() {
    if (!eligible() || busy) return;
    const ticket = ++sequence, owner = actor;
    busy = true; error = ''; message = ''; paint();
    try {
      const model = await api('/api/admin/system-config');
      if (current(ticket, owner)) groups = readGroups(model);
    } catch (e) {
      if (current(ticket, owner)) error = e?.message || 'Chưa tải được cấu hình. Hãy thử lại.';
    } finally {
      if (current(ticket, owner)) { busy = false; paint(); }
    }
  }

  async function act(kind, action, input) {
    if (!eligible() || busy) throw Error('Phiên cấu hình chưa sẵn sàng. Hãy tải lại.');
    const ticket = ++sequence, owner = actor;
    busy = true; error = ''; message = ''; paint();
    // Any server error is kept generic for provider commands to avoid reflecting submitted credentials.
    const failure = kind === 'providers' ? 'Chưa áp dụng được cấu hình AI. Kiểm tra trường nhập hoặc tải lại khi phiên bản đã thay đổi.' : null;
    try {
      const path = kind === 'providers' ? '/api/admin/intelligence-config/' : '/api/admin/system-config/' + encodeURIComponent(kind) + '/';
      await api(path + action, 'POST', input);
      if (!current(ticket, owner)) return;
      message = { validate: 'Cấu hình hợp lệ về định dạng và ngân sách.', draft: 'Đã lưu bản nháp.',
        publish: 'Đã xuất bản. Áp dụng cho tác vụ mới.', rollback: 'Đã xuất bản phiên bản hoàn tác.' }[action];
      if (action !== 'validate') {
        try {
          const model = await api('/api/admin/system-config');
          if (current(ticket, owner)) { groups = readGroups(model); selectedKind = kind; }
        } catch {
          if (current(ticket, owner)) error = 'Thay đổi đã được lưu. Hãy làm mới để đọc phiên bản hiện tại.';
        }
      }
    } catch (e) {
      if (current(ticket, owner)) {
        error = failure || e?.message || 'Chưa lưu được cấu hình. Hãy thử lại.';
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

  function sync() {
    const owner = user()?.id || null;
    if (actor !== owner || !eligible()) {
      if (view || active || groups.length) clear();
      actor = owner;
    }
    if (!eligible() || active) return;
    const factory = window.BrandTrackerAdminUi?.createConfigurationCenter;
    const root = document.querySelector('[data-page="admin"]');
    if (!factory || !root) return;
    host = document.createElement('section'); host.id = 'system-config'; host.dataset.adminPanel = 'system-config'; root.append(host);
    view = factory(host, { groups: [], theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      busy: false, error: '', message: '', onAction: act, onRefresh: load, onQualityPreview: preview });
    active = true;
    load();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; sync(); });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true,
    attributes: true, attributeFilter: ['hidden', 'data-workspace-route'] });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('brandtracker:page', schedule);
  schedule();
})();
