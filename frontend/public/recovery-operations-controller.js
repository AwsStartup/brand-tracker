(() => {
  let host = null, view = null, actor = null, active = false, sequence = 0, busy = false, snapshot = null, error = "", scheduled = false;
  const user = () => window.businessSession?.user;
  const permitted = () => user()?.role === "Admin" && !!user()?.id;
  function isRecoveryTabActive() {
    const sysCfg = document.getElementById("system-config");
    const selectedTabs = [...document.querySelectorAll('#system-config [role="tab"][aria-selected="true"]')];
    if (!selectedTabs.length) return sysCfg?.dataset?.adminPanel !== "system-config";
    return selectedTabs.some((node) => node.id === "bt-tab-recovery" || node.id === "recovery-tab" || node.textContent.includes("Khôi phục thu thập"));
  }
  const eligible = () => permitted() && document.body.dataset.workspaceRoute === "admin/system-config" && !document.querySelector('[data-page="admin"]')?.hidden && isRecoveryTabActive();
  const current = (ticket, owner) => ticket === sequence && actor === owner && user()?.id === owner && eligible();
  function paint() {
    if (view && eligible()) view.update({ snapshot, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light", busy, error, onRefresh: load, onConfigure: configure });
  }
  function clear() {
    sequence++;
    active = false;
    busy = false;
    snapshot = null;
    error = "";
    view?.dispose();
    view = null;
    host?.remove();
    host = null;
  }
  async function load() {
    if (!eligible() || busy) return;
    const owner = actor, ticket = ++sequence;
    busy = true;
    error = "";
    paint();
    try {
      const value = await api("/api/admin/collection/recovery");
      if (!current(ticket, owner)) return;
      if (!value || typeof value !== "object" || Array.isArray(value) || !value.totals || !Array.isArray(value.sources) || !value.policy) throw Error("Số liệu khôi phục chưa đúng định dạng. Hãy thử làm mới.");
      snapshot = value;
    } catch (e) {
      if (current(ticket, owner)) error = e?.message || "Chưa tải được số liệu khôi phục. Hãy thử lại.";
    } finally {
      if (current(ticket, owner)) {
        busy = false;
        paint();
      }
    }
  }
  function configure() {
    if (!eligible()) return;
    const tab = [...document.querySelectorAll('#system-config [role="tab"]')].find((node) => node.textContent.includes("Khôi phục thu thập"));
    if (tab) {
      tab.click();
      tab.focus();
      tab.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else {
      error = "Chưa mở được cấu hình khôi phục. Hãy tải lại trang cấu hình.";
      paint();
    }
  }
  function sync() {
    const owner = user()?.id || null;
    if (actor !== owner || !eligible()) {
      if (view || active || snapshot) clear();
      actor = owner;
    }
    if (!eligible() || active) return;
    const factory = window.BrandTrackerAdminUi?.createRecoveryOperations;
    const root = document.querySelector('[data-page="admin"]');
    if (!factory || !root) return;
    const slot = root.querySelector('[data-admin-slot="system-config"]') || root;
    host = document.createElement("section");
    host.id = "recovery-operations";
    host.dataset.adminPanel = "system-config";
    slot.append(host);
    view = factory(host, { snapshot: null, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light", busy: false, error: "", onRefresh: load, onConfigure: configure });
    active = true;
    load();
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      sync();
    });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "data-workspace-route", "aria-selected"] });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("brandtracker:page", schedule);
  schedule();
})();
