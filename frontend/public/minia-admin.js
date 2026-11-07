/* Native Minia shell around the existing authorized BrandTracker admin modules. */
(() => {
  const version = "20261107-minia2";
  const styles = [
    "/minia/assets/css/bootstrap.min.css",
    "/minia/assets/css/icons.min.css",
    "/minia/assets/css/app.min.css",
    "/minia-admin.css",
  ];
  const vendors = [
    "/minia/assets/libs/bootstrap/js/bootstrap.bundle.min.js",
    "/minia/assets/libs/simplebar/simplebar.min.js",
  ];
  let root,
    ready = null,
    links = [],
    previousAttributes = null,
    lastMessage = "",
    active = false;
  const scripts = new Map();
  const attributes = [
    "data-layout-mode",
    "data-sidebar-size",
    "data-topbar",
    "data-sidebar",
  ];
  const modulePages = {
    "business-operations": "operations",
    "research-measurement": "measurement",
    "provider-calls": "ai-calls",
    "admin-email-outbox": "email",
  };
  let content,
    currentPage = null;
  const pageContainers = new Map();
  function isAdmin() {
    return (
      root && !root.hidden && window.businessSession?.user?.role === "Admin"
    );
  }
  function loadScript(src) {
    if (scripts.has(src)) return scripts.get(src);
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        scripts.delete(src);
        script.remove();
        reject(Error("Không tải được thành phần Minia."));
      };
      document.head.append(script);
    });
    scripts.set(src, pending);
    return pending;
  }
  function closeSidebar() {
    document.body.classList.remove("sidebar-enable");
    const backdrop = root.querySelector("#minia-sidebar-backdrop");
    if (backdrop) backdrop.hidden = true;
    root
      .querySelector("#minia-menu-toggle")
      ?.setAttribute("aria-expanded", String(innerWidth >= 992));
  }
  function setTheme() {
    if (active)
      document.body.setAttribute(
        "data-layout-mode",
        document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      );
  }
  function enhance(node) {
    if (!(node instanceof HTMLElement)) return;
    const controls = node.matches("button,input,select,textarea") ? [node] : [];
    controls.push(...node.querySelectorAll("button,input,select,textarea"));
    for (const control of controls) {
      if (control.closest("#page-topbar,.vertical-menu,.offcanvas,.toast"))
        continue;
      if (control.matches("button") && !control.classList.contains("btn"))
        control.classList.add(
          "btn",
          control.classList.contains("secondary") ? "btn-light" : "btn-primary",
        );
      if (control.matches("select")) control.classList.add("form-select");
      if (
        control.matches(
          "textarea,input:not([type=checkbox]):not([type=radio]):not([type=hidden])",
        )
      )
        control.classList.add("form-control");
      if (control.matches("input[type=checkbox],input[type=radio]"))
        control.classList.add("form-check-input");
    }
  }
  function navigate(page) {
    if (!pageContainers.has(page)) return false;
    showPage(page === "overview" ? "admin" : "admin/" + page);
    return true;
  }
  function collectPages() {
    // Modules may finish mounting after the shell. Move each node once and keep its handlers.
    for (const node of [...root.children, ...content.children]) {
      if (
        node.matches(
          "#layout-wrapper,.offcanvas,.toast-container,[data-minia-page]",
        )
      )
        continue;
      let page = modulePages[node.id];
      if (node.matches("[data-admin-panel]")) page = node.dataset.adminPanel;
      if (
        node.matches(
          "#studio-analytics,#admin-readiness,#business-kpis,.analytics-management-heading",
        )
      )
        page = "overview";
      const destination = pageContainers.get(page);
      if (destination && node.parentElement !== destination)
        destination.append(node);
    }
  }
  function showAdminPage() {
    if (!content || !isAdmin()) return;
    const route = BrandTrackerRoutes.resolve(
      document.body.dataset.workspaceRoute,
    );
    const page = route.adminPage || "overview";
    const changed = currentPage !== page;
    currentPage = page;
    for (const [name, container] of pageContainers)
      container.hidden = name !== page;
    // Keep the original tab API usable by existing callers and controls.
    for (const panel of root.querySelectorAll("[data-admin-panel]"))
      panel.hidden = panel.dataset.adminPanel !== page;
    for (const tab of root.querySelectorAll("[data-admin-tab]"))
      tab.setAttribute("aria-pressed", String(tab.dataset.adminTab === page));
    for (const link of root.querySelectorAll(
      ".minia-nav-link[data-admin-page]",
    )) {
      const selected = link.dataset.adminPage === page;
      link.classList.toggle("active", selected);
      if (selected) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const heading = root.querySelector("#minia-page-title");
    if (heading.textContent !== route.title) heading.textContent = route.title;
    const breadcrumb = root.querySelector("#minia-page-breadcrumb");
    const label = page === "overview" ? "Tổng quan" : route.title;
    if (breadcrumb.textContent !== label) breadcrumb.textContent = label;
    for (const detail of pageContainers
      .get(page)
      .querySelectorAll(":scope > details"))
      detail.open = true;
    if (changed) {
      closeSidebar();
      window.scrollTo({ top: 0, behavior: "instant" });
      heading.focus({ preventScroll: true });
    }
  }
  async function mount() {
    links = styles.map((href) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href + "?v=" + version;
      link.dataset.miniaAdminStyle = "";
      document.head.append(link);
      return link;
    });
    const stylesReady = Promise.all(
      links.map(
        (link) =>
          new Promise((resolve, reject) => {
            link.onload = resolve;
            link.onerror = () =>
              reject(Error("Không tải được giao diện Minia."));
          }),
      ),
    );
    const response = await fetch("/minia-admin-shell.html?v=" + version);
    if (!response.ok) throw Error("Không tải được khung quản trị.");
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    await Promise.all([stylesReady, ...vendors.map(loadScript)]);
    content = template.content.querySelector(".minia-admin-content");
    content.append(...root.childNodes);
    root.append(template.content);
    root.id = "minia-admin-workspace";
    for (const link of root.querySelectorAll(
      ".minia-nav-link[data-admin-page]",
    )) {
      const section = document.createElement("section");
      section.className = "minia-admin-page";
      section.dataset.miniaPage = link.dataset.adminPage;
      section.setAttribute(
        "aria-label",
        link.querySelector("span").textContent,
      );
      section.hidden = true;
      pageContainers.set(link.dataset.adminPage, section);
      content.append(section);
    }
    collectPages();
    window.BrandTrackerAdmin = Object.freeze({ navigate });
    root.querySelector("#minia-footer-year").textContent =
      new Date().getFullYear();
    root.querySelector("#minia-menu-toggle").onclick = () => {
      if (innerWidth < 992) {
        const open = document.body.classList.toggle("sidebar-enable");
        root.querySelector("#minia-sidebar-backdrop").hidden = !open;
        root
          .querySelector("#minia-menu-toggle")
          .setAttribute("aria-expanded", String(open));
      } else {
        const compact =
          document.body.getAttribute("data-sidebar-size") === "sm";
        document.body.setAttribute("data-sidebar-size", compact ? "lg" : "sm");
        localStorage.setItem(
          "brandtracker-minia-sidebar",
          compact ? "lg" : "sm",
        );
      }
    };
    root.querySelector("#minia-sidebar-backdrop").onclick = closeSidebar;
    root.querySelector("#minia-theme-toggle").onclick = () =>
      document.getElementById("theme-toggle").click();
    root.querySelector("#minia-sidebar-density").value =
      localStorage.getItem("brandtracker-minia-sidebar") === "sm" ? "sm" : "lg";
    root.querySelector("#minia-sidebar-density").onchange = (event) => {
      document.body.setAttribute("data-sidebar-size", event.target.value);
      localStorage.setItem("brandtracker-minia-sidebar", event.target.value);
    };
    root.querySelectorAll(".minia-nav-link[data-admin-page]").forEach(
      (link) =>
        (link.onclick = (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          navigate(link.dataset.adminPage);
        }),
    );
    root.querySelector("#minia-nav-search").onsubmit = (event) =>
      event.preventDefault();
    root.querySelector("#minia-search-input").oninput = (event) => {
      let found = 0;
      for (const link of root.querySelectorAll(".minia-nav-link")) {
        link.parentElement.hidden = !link.textContent
          .toLocaleLowerCase("vi")
          .includes(event.target.value.toLocaleLowerCase("vi").trim());
        if (!link.parentElement.hidden) found++;
      }
      root.querySelector(".minia-nav-empty").hidden = !!found;
    };
    new SimpleBar(root.querySelector("#minia-sidebar-scroll"));
    enhance(content);
    new MutationObserver((records) => {
      let added = false;
      for (const record of records)
        for (const node of record.addedNodes) {
          enhance(node);
          added = true;
        }
      if (added) {
        collectPages();
        showAdminPage();
      }
    }).observe(root, { childList: true, subtree: true });
    root.dataset.miniaReady = "true";
  }
  async function sync() {
    if (!isAdmin()) {
      if (active) {
        for (const element of root.querySelectorAll(
          ".offcanvas.show,.offcanvas.showing",
        ))
          bootstrap.Offcanvas.getInstance(element)?.hide();
        for (const element of root.querySelectorAll(
          "[data-bs-toggle=dropdown]",
        ))
          window.bootstrap?.Dropdown.getInstance(element)?.hide();
        closeSidebar();
        document.body.classList.remove("minia-admin-active");
        for (const [name, value] of Object.entries(previousAttributes))
          value === null
            ? document.body.removeAttribute(name)
            : document.body.setAttribute(name, value);
        active = false;
      }
      for (const link of links) link.disabled = true;
      return;
    }
    if (!active) {
      previousAttributes = Object.fromEntries(
        attributes.map((name) => [name, document.body.getAttribute(name)]),
      );
      active = true;
      document.body.classList.add("minia-admin-active");
      document.body.setAttribute(
        "data-sidebar-size",
        localStorage.getItem("brandtracker-minia-sidebar") === "sm"
          ? "sm"
          : "lg",
      );
      setTheme();
    }
    if (!ready)
      ready = mount().catch((error) => {
        ready = null;
        root.dataset.miniaError = error.message;
        for (const link of links) link.remove();
        links = [];
        throw error;
      });
    try {
      await ready;
    } catch (error) {
      document.getElementById("message").textContent = error.message;
      return;
    }
    if (!isAdmin()) {
      sync();
      return;
    }
    for (const link of links) link.disabled = false;
    root.querySelector("#minia-admin-name").textContent =
      window.businessSession.user.name || "Quản trị viên";
    collectPages();
    showAdminPage();
    closeSidebar();
    window.dispatchEvent(new Event("resize"));
  }
  function boot() {
    root = document.querySelector('[data-page="admin"]');
    if (!root) return false;
    new MutationObserver(sync).observe(root, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    new MutationObserver(setTheme).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const message = document.getElementById("message");
    new MutationObserver(() => {
      const text = message.textContent.trim();
      if (!active || !window.bootstrap || !text || text === lastMessage) return;
      lastMessage = text;
      const toast = root.querySelector("#minia-admin-toast");
      if (toast) {
        toast.querySelector(".toast-body").textContent = text;
        bootstrap.Toast.getOrCreateInstance(toast, { delay: 7000 }).show();
      }
    }).observe(message, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener("brandtracker:page", sync);
    window.addEventListener("resize", () => {
      if (active) closeSidebar();
    });
    document.addEventListener("keydown", (event) => {
      if (active && event.key === "Escape") {
        closeSidebar();
        root.querySelector("#minia-menu-toggle")?.focus();
      }
    });
    sync();
    return true;
  }
  if (!boot()) {
    const observer = new MutationObserver(() => {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
