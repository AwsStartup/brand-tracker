(() => {
  let ticket = 0, actor = null, panel, workspace, preview, busy = false, operation, signature;
  const active = () => document.body.dataset.workspaceRoute === "conversations" && window.businessSession?.user?.role === "Admin";
  const valid = () => active() && window.businessSession?.user?.id === actor;
  function reset() {
    ticket++;
    panel?.remove();
    panel = null;
    workspace = null;
    preview = null;
    busy = false;
    operation = null;
    signature = null;
  }
  function mount() {
    const host = document.querySelector('[data-page="conversations"]');
    if (!host) return;
    panel = el("section", null, "panel legacy-review-panel");
    panel.id = "legacy-content-review";
    panel.hidden = true;
    panel.append(el("h2", "Dữ liệu crawl cũ chưa gắn không gian"), el("p", "Nội dung vẫn còn trong kho. Quản trị viên có thể tiếp nhận phần chưa thuộc không gian nào sau khi xác nhận quyền xử lý dữ liệu. Lịch sử crawl và lời gốc được giữ nguyên.", "hint"));
    const status = el("p", "Đang kiểm tra…", "hint");
    status.id = "legacy-review-status";
    status.setAttribute("role", "status");
    panel.append(status);
    const form = el("form");
    form.id = "legacy-review-form";
    const label = el("label", "Lý do tiếp nhận");
    const reason = el("textarea");
    reason.id = "legacy-review-reason";
    reason.required = true;
    reason.minLength = 10;
    reason.maxLength = 500;
    reason.rows = 2;
    label.append(reason);
    const confirm = el("label", null, "legacy-review-confirm"), check = el("input");
    check.type = "checkbox";
    check.id = "legacy-review-rights";
    confirm.append(check, document.createTextNode("Tôi xác nhận có quyền xử lý kho dữ liệu cũ này trong không gian của mình."));
    const button = el("button", "Tiếp nhận dữ liệu cũ");
    button.id = "legacy-review-submit";
    button.disabled = true;
    const refresh = el("button", "Kiểm tra lại", "secondary");
    refresh.type = "button";
    refresh.onclick = load;
    const update = () => {
      button.disabled = busy || !preview?.eligibleRoots || !check.checked || reason.value.trim().length < 10;
    };
    check.onchange = update;
    reason.oninput = update;
    form.append(label, confirm, button, refresh);
    panel.append(form);
    host.querySelector(".page-heading")?.after(panel);
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (busy || !valid() || !workspace || !preview?.eligibleRoots || !check.checked || !form.reportValidity()) return;
      const payload = { workspaceId: workspace.id, expectedRoots: preview.eligibleRoots, reason: reason.value.trim(), rightsConfirmed: true };
      const next = JSON.stringify(payload);
      if (next !== signature) {
        signature = next;
        operation = crypto.randomUUID();
      }
      const version = ticket, sourcePanel = panel;
      busy = true;
      update();
      refresh.disabled = true;
      status.textContent = "Đang gắn quyền dữ liệu vào không gian…";
      try {
        const result = await api("/api/admin/content-access/legacy-import", "POST", { ...payload, operationId: operation });
        if (version !== ticket || !valid()) return;
        panel.querySelector("h2").textContent = "Đã khôi phục quyền truy cập dữ liệu cũ";
        status.textContent = `Đã tiếp nhận ${result.importedRoots} bài viết cùng các bình luận đã lưu. Lịch sử crawl giữ nguyên.`;
        preview.eligibleRoots = 0;
        form.hidden = true;
        await perform(search);
      } catch (error) {
        if (version === ticket && valid()) status.textContent = error.message;
      } finally {
        if (panel === sourcePanel) {
          busy = false;
          refresh.disabled = false;
          if (version === ticket) update();
          else if (valid()) {
            await load();
            await perform(search);
          }
        }
      }
    };
  }
  async function load() {
    const user = window.businessSession?.user;
    if (user?.id !== actor) {
      reset();
      actor = user?.id ?? null;
    }
    if (!active()) {
      if (panel) panel.hidden = true;
      ticket++;
      return;
    }
    if (!panel) mount();
    if (!panel) return;
    const version = ++ticket;
    try {
      const workspaces = await api("/api/account/workspaces");
      if (version !== ticket || !valid()) return;
      workspace = workspaces.find((w) => w.role === "Owner");
      if (!workspace) {
        panel.hidden = true;
        return;
      }
      const result = await api("/api/admin/content-access/legacy-preview?workspaceId=" + encodeURIComponent(workspace.id));
      if (version !== ticket || !valid()) return;
      preview = result;
      panel.hidden = !result.eligibleRoots;
      panel.querySelector("#legacy-review-status").textContent = `${result.eligibleRoots} bài chưa gắn không gian · ${(result.sources || []).map((s) => s.source + ": " + s.roots).join(" · ")}`;
      panel.querySelector("form").hidden = false;
      panel.querySelector("#legacy-review-submit").disabled = busy || !panel.querySelector("#legacy-review-rights").checked || panel.querySelector("#legacy-review-reason").value.trim().length < 10;
    } catch (error) {
      if (version === ticket && valid()) {
        panel.hidden = false;
        panel.querySelector("#legacy-review-status").textContent = error.message;
      }
    }
  }
  window.addEventListener("brandtracker:page", load);
  window.addEventListener("hashchange", () => {
    if (!active()) ticket++;
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-native-search]")) window.openNativeResearch?.();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load, { once: true });
  else load();
})();
