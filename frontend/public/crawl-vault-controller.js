(() => {
  "use strict";
  const bundleVersion = "20261128-metronic95-demo10-v3";
  let host = null, view = null, actor = null, activeSurface = null, seq = 0;
  let busy = false, providers = [], sessions = [], billing = null, message = "", error = "", loadingBundle = null, scheduled = false;
  const user = () => window.businessSession?.user;
  const isAdmin = () => !window.businessSession?.enabled || user()?.role === "Admin";
  function targetSurface() {
    if (!isAdmin()) return null;
    const route = document.body.dataset.workspaceRoute || "";
    if (route === "admin/collection" && !document.querySelector('[data-page="admin"]')?.hidden) return "admin-collection";
    if (route === "sources" && window.businessSession?.enabled === false && !document.querySelector('[data-page="sources"]')?.hidden) return "sources-local";
    return null;
  }
  function ensureBundle() {
    if (window.BrandTrackerAdminUi?.createCrawlVaultCenter) return Promise.resolve();
    if (window.__btAdminUiBundlePromise) return window.__btAdminUiBundlePromise;
    if (loadingBundle) return loadingBundle;
    loadingBundle = new Promise((resolve, reject) => {
      const hasCss = document.querySelector('link[href^="/admin/admin.css"]');
      let cssDone = !!hasCss, jsDone = false;
      const check = () => {
        if (cssDone && jsDone && window.BrandTrackerAdminUi?.createCrawlVaultCenter) resolve();
      };
      if (!hasCss) {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "/admin/admin.css?v=" + bundleVersion;
        css.onload = () => {
          cssDone = true;
          check();
        };
        css.onerror = () => {
          loadingBundle = null;
          reject(new Error("Bundle CSS load failed"));
        };
        document.head.appendChild(css);
      }
      const script = document.createElement("script");
      script.src = "/admin/admin.js?v=" + bundleVersion;
      script.onload = () => {
        jsDone = true;
        check();
      };
      script.onerror = () => {
        loadingBundle = null;
        reject(new Error("Bundle JS load failed"));
      };
      document.head.appendChild(script);
    });
    return loadingBundle;
  }
  function currentProps() {
    return {
      providers,
      sessions,
      billing,
      theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      busy,
      message,
      error,
      onRefresh: () => {
        void load();
      },
      onSaveApi: saveApi,
      onClearApiSecrets: clearApiSecrets,
      onProbeApi: probeApi,
      onSaveSession: saveSession,
      onDeleteSession: deleteSession,
      onSaveBilling: saveBilling,
      onPublishTemplatePlans: publishTemplatePlans
    };
  }
  function paint() {
    if (view && targetSurface()) view.update(currentProps());
  }
  function disposeView() {
    seq++;
    busy = false;
    providers = [];
    sessions = [];
    billing = null;
    message = "";
    error = "";
    activeSurface = null;
    view?.dispose();
    view = null;
    host?.remove();
    host = null;
  }
  async function load() {
    const surface = targetSurface();
    if (!surface || busy) return;
    const ticket = ++seq, capturedActor = actor;
    busy = true;
    error = "";
    paint();
    try {
      const [apiRes, sesRes, billRes] = await Promise.all([
        api("/api/admin/crawl-apis").catch(() => null),
        api("/api/admin/crawl-sessions").catch(() => null),
        surface.startsWith("admin-") ? api("/api/admin/billing-gateways").catch(() => null) : Promise.resolve(null)
      ]);
      if (ticket !== seq || capturedActor !== actor || !targetSurface()) return;
      providers = apiRes && !Array.isArray(apiRes) && Array.isArray(apiRes.providers) ? apiRes.providers : [];
      sessions = sesRes && !Array.isArray(sesRes) && Array.isArray(sesRes.sessions) ? sesRes.sessions : [];
      billing = billRes && !Array.isArray(billRes) && typeof billRes.checkoutEnabled === "boolean" ? billRes : null;
    } catch (e) {
      if (ticket === seq && capturedActor === actor) error = e?.message || "Chưa tải được trạng thái cổng thu thập.";
    } finally {
      if (ticket === seq && capturedActor === actor) {
        busy = false;
        paint();
      }
    }
  }
  async function saveApi(providerId, payload) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      await api("/api/admin/crawl-apis/" + encodeURIComponent(providerId), "PUT", payload);
      message = "Đã lưu cấu hình mã hóa và cập nhật hạn mức bảo vệ.";
      busy = false;
      await load();
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể lưu cấu hình API.";
      paint();
    }
  }
  async function clearApiSecrets(providerId) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      await api("/api/admin/crawl-apis/" + encodeURIComponent(providerId) + "/secrets", "DELETE");
      message = "Đã xóa khóa bí mật và tắt provider.";
      busy = false;
      await load();
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể xóa khóa.";
      paint();
    }
  }
  async function probeApi(providerId) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      const res = await api("/api/admin/crawl-apis/" + encodeURIComponent(providerId) + "/probe", "POST", {});
      if (res?.state === "Ready") message = res.message || "Kiểm tra kết nối thành công.";
      else error = res?.message || "Kiểm tra kết nối chưa đạt.";
      busy = false;
      await load();
    } catch (e) {
      busy = false;
      error = e?.message || "Lỗi khi kiểm tra kết nối.";
      paint();
    }
  }
  async function saveSession(source, payload) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      await api("/api/admin/crawl-sessions/" + encodeURIComponent(source), "PUT", payload);
      message = `Đã mã hóa và đồng bộ phiên ${source.toUpperCase()} xuống bộ thu thập.`;
      busy = false;
      await load();
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể nhập phiên cookie.";
      paint();
    }
  }
  async function deleteSession(source) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      await api("/api/admin/crawl-sessions/" + encodeURIComponent(source), "DELETE");
      message = `Đã xóa phiên cookie của ${source.toUpperCase()}.`;
      busy = false;
      await load();
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể xóa phiên.";
      paint();
    }
  }
  async function saveBilling(payload) {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      billing = await api("/api/admin/billing-gateways", "PUT", payload);
      message = "Đã lưu cấu hình cổng thanh toán SePay VietQR & VNPay. Thay đổi có hiệu lực ngay lập tức.";
      busy = false;
      if (typeof window.loadPlans === "function") void window.loadPlans().catch(() => {
      });
      paint();
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể lưu cấu hình thanh toán.";
      paint();
    }
  }
  async function publishTemplatePlans() {
    busy = true;
    error = "";
    message = "";
    paint();
    try {
      const res = await api("/api/admin/billing-gateways/publish-templates", "POST", {});
      message = `Đã mở bán ${res?.published ?? 0} gói dịch vụ mẫu thành công.`;
      busy = false;
      await load();
      if (typeof window.loadPlans === "function") void window.loadPlans().catch(() => {
      });
    } catch (e) {
      busy = false;
      error = e?.message || "Không thể khởi tạo gói dịch vụ mẫu.";
      paint();
    }
  }
  async function sync() {
    const currentOwner = user()?.id || "local";
    const surface = targetSurface();
    if (actor !== currentOwner || !surface || activeSurface && activeSurface !== surface) {
      if (view || host) disposeView();
      actor = currentOwner;
    }
    if (!surface || view) return;
    try {
      await ensureBundle();
    } catch {
      return;
    }
    if (targetSurface() !== surface || view) return;
    const factory = window.BrandTrackerAdminUi?.createCrawlVaultCenter;
    if (!factory) return;
    host = document.createElement("div");
    host.id = "crawl-vault-center";
    if (surface === "admin-collection") {
      host.dataset.adminPanel = "collection";
      const adminRoot = document.querySelector('[data-page="admin"]');
      const slot = adminRoot?.querySelector('[data-admin-slot="collection"]') || adminRoot;
      if (!slot) {
        host = null;
        return;
      }
      slot.prepend(host);
    } else if (surface === "admin-config") {
      host.dataset.adminPanel = "system-config";
      const adminRoot = document.querySelector('[data-page="admin"]');
      const slot = adminRoot?.querySelector('[data-admin-slot="system-config"]') || adminRoot;
      if (!slot) {
        host = null;
        return;
      }
      slot.appendChild(host);
    } else {
      const sourcesRoot = document.querySelector('[data-page="sources"]');
      const heading = sourcesRoot?.querySelector(".page-heading");
      if (!sourcesRoot) {
        host = null;
        return;
      }
      if (heading) heading.after(host);
      else sourcesRoot.prepend(host);
    }
    activeSurface = surface;
    view = factory(host, currentProps());
    await load();
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      sync().catch(() => {
      });
    });
  }
  new MutationObserver(schedule).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden", "data-workspace-route"]
  });
  new MutationObserver(paint).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });
  window.addEventListener("brandtracker:page", schedule);
  window.addEventListener("brandtracker:admin-ready", schedule);
  schedule();
})();
