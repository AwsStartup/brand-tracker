(() => {
  let view = null, owner = null, sequence = 0, busy = false;
  const actor = () => window.businessSession?.user?.id || null;
  async function load() {
    const current = view, ticket = ++sequence, captured = actor();
    busy = true;
    current.setBusy(true);
    current.setError("");
    try {
      const model = await api("/api/admin/collection/health");
      if (current === view && ticket === sequence && captured === actor()) current.update(SourceHealthModel.from(model));
    } finally {
      if (ticket === sequence) busy = false;
      if (current === view && ticket === sequence) current.setBusy(false);
    }
  }
  async function sync() {
    const next = actor(), admin = window.businessSession?.user?.role === "Admin";
    if (owner !== next || !admin) {
      sequence++;
      busy = false;
      view?.dispose();
      view = null;
      owner = next;
    }
    const isCollectionRoute = document.body.dataset.workspaceRoute === "sources" || document.body.dataset.workspaceRoute === "admin/collection";
    if (!admin || !isCollectionRoute) return;
    const root = document.querySelector('[data-page="sources"]');
    if (!root) return;
    if (!view) {
      view = SourceHealthView.create({ onRefresh: load });
      const slot = document.getElementById("bt-sources-health-slot");
      const heading = root.querySelector(".page-heading");
      if (slot) slot.appendChild(view.element);
      else if (heading) heading.after(view.element);
      else root.prepend(view.element);
    }
    if (busy) return;
    try {
      await load();
    } catch (error) {
      view?.setError(error.message);
    }
  }
  window.addEventListener("brandtracker:page", sync);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync, { once: true });
  else sync();
})();
