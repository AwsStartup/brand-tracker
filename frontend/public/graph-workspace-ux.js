window.GraphWorkspace = { mount({ root, shell, filters, main, side, toolbar, legend, activeClass, onSelect }) {
  filters.setAttribute("aria-label", "Bộ lọc đồ thị");
  side.setAttribute("aria-label", "Chi tiết nút đang chọn");
  toolbar.setAttribute("aria-label", "Công cụ đồ thị");
  const analytics = root.querySelector(".graph-analytics"), picker = document.querySelector(".graph-post-picker");
  const home = document.getElementById("graph-post-picker"), drawers = el("div", null, "graph-drawers");
  toolbar.append(drawers);
  const panels = [analytics, picker].filter(Boolean), listeners = [];
  const closeDrawers = (restoreFocus = false) => {
    const open = panels.filter((p) => p.open);
    for (const p of open) p.open = false;
    if (restoreFocus) open[0]?.querySelector("summary")?.focus();
    return open.length > 0;
  };
  for (const panel of panels) {
    panel.open = false;
    drawers.append(panel);
    const contents = el("div", null, "graph-drawer-body");
    for (const child of [...panel.children].slice(1)) contents.append(child);
    panel.append(contents);
    const toggle = () => {
      if (panel.open) {
        for (const other of panels) if (other !== panel) other.open = false;
        if (matchMedia("(max-width:960px)").matches) {
          filters.hidden = true;
          toolbar.querySelector(".graph-filter-toggle")?.setAttribute("aria-expanded", "false");
        }
      }
    };
    panel.addEventListener("toggle", toggle);
    listeners.push(() => panel.removeEventListener("toggle", toggle));
  }
  if (picker) {
    picker.querySelector("summary").textContent = "Chọn bài";
    picker.querySelector("summary").title = "Chọn tối đa 8 bài để phân tích chung";
  }
  const advanced = el("details", null, "graph-advanced"), advancedTitle = el("summary", "Lọc nâng cao");
  advanced.append(advancedTitle);
  const advancedKeys = ["Chủ đề", "Loại vấn đề", "Nhóm người dùng", "Góc nhìn", "Cảm xúc", "Dấu hiệu theo quy tắc", "Nguồn trong sơ đồ", "Điểm / lượt thích tối thiểu"];
  for (const label of [...filters.querySelectorAll(":scope > label")]) if (advancedKeys.includes(label.querySelector("input,select")?.getAttribute("aria-label"))) advanced.append(label);
  filters.querySelector("fieldset").before(advanced);
  filters.querySelector("h3").textContent = "Khám phá dữ liệu";
  filters.querySelector(".eyebrow").remove();
  const closeFilter = el("button", "×", "graph-filter-close");
  closeFilter.type = "button";
  closeFilter.setAttribute("aria-label", "Đóng bộ lọc");
  closeFilter.onclick = () => {
    filters.hidden = true;
    const button = toolbar.querySelector(".graph-filter-toggle");
    button.setAttribute("aria-expanded", "false");
    button.focus();
  };
  filters.prepend(closeFilter);
  const legendDetails = el("details", null, "graph-legend-details");
  legendDetails.append(el("summary", "Chú giải màu"), legend, el("p", "Đường nối thể hiện liên hệ, chưa xác nhận quan hệ nhân quả.", "hint"));
  main.append(legendDetails);
  const chips = el("div", null, "graph-filter-chips");
  chips.setAttribute("aria-label", "Bộ lọc đang áp dụng");
  chips.hidden = true;
  toolbar.after(chips);
  main.querySelector(".network-canvas").append(toolbar.querySelector(".graph-count"));
  const query = filters.querySelector("input[type=search]"), results = el("div", null, "graph-search-results");
  results.hidden = true;
  query.closest("label").after(results);
  const layerDefaults = new Map([...filters.querySelectorAll("fieldset input[type=checkbox]")].map((control) => [control, control.checked]));
  const excluded = ["Màu điểm theo", "Ưu tiên hiển thị", "Số điểm chính tối đa"];
  const chip = (text, remove) => {
    const b = el("button", text + " ×", "secondary");
    b.type = "button";
    b.setAttribute("aria-label", "Bỏ lọc: " + text);
    b.onclick = remove;
    chips.append(b);
  };
  const update = (visible) => {
    if (analytics) {
      const title = analytics.querySelector("summary");
      title.title = title.textContent;
      title.textContent = "Thống kê";
    }
    advancedTitle.textContent = "Lọc nâng cao" + ([...advanced.querySelectorAll("input,select")].some((x) => x.type === "number" ? Number(x.value) > 0 : !!x.value) ? " •" : "");
    const focusedChip = [...chips.children].indexOf(document.activeElement);
    chips.replaceChildren();
    for (const control of filters.querySelectorAll("input:not([type=checkbox]),select")) {
      const label = control.getAttribute("aria-label") || control.labels?.[0]?.textContent?.trim();
      if (!label || excluded.includes(label) || !control.value.trim() || control.type === "number" && Number(control.value) === 0) continue;
      const text = control.tagName === "SELECT" ? control.selectedOptions[0].textContent : control.value.trim();
      chip(label + ": " + text, () => {
        control.value = control.type === "number" ? "0" : "";
        control.dispatchEvent(new Event(control === query ? "input" : "change", { bubbles: true }));
      });
    }
    for (const [control, initial] of layerDefaults) {
      if (control.checked === initial) continue;
      chip((control.checked ? "Hiện: " : "Ẩn: ") + control.closest("label").textContent.trim(), () => {
        control.checked = initial;
        control.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }
    if (activeClass && !activeClass.hidden) chip("Phân loại: " + activeClass.textContent.replace(/ · Bỏ lọc ×$/, ""), () => activeClass.click());
    chips.hidden = !chips.children.length;
    if (focusedChip >= 0) (chips.children[Math.min(focusedChip, chips.children.length - 1)] || toolbar.querySelector(".graph-filter-toggle")).focus({ preventScroll: true });
    results.replaceChildren();
    results.hidden = !query.value.trim();
    if (!results.hidden && visible) {
      const matches = visible.nodes.filter((n) => !n.contextOnly && ["Comment", "Problem"].includes(n.kind));
      const note = el("p", matches.length ? `${matches.length} comment/vấn đề đang hiển thị · chọn để xem` : "Không có comment/vấn đề khớp trong phần đang hiển thị.", "hint");
      note.setAttribute("role", "status");
      results.append(note);
      for (const n of matches.slice(0, 8)) {
        const b = el("button", n.label, "secondary");
        b.type = "button";
        b.title = n.label;
        b.onclick = () => onSelect(n);
        results.append(b);
      }
      if (matches.length > 8) results.append(el("p", "8 kết quả đầu; thu hẹp từ khóa hoặc tăng giới hạn số điểm để tìm tiếp.", "hint"));
    }
  };
  const outside = (event) => {
    if (!drawers.contains(event.target)) closeDrawers();
  };
  shell.addEventListener("pointerdown", outside);
  return { update, closeDrawers, dispose() {
    listeners.forEach((fn) => fn());
    shell.removeEventListener("pointerdown", outside);
    if (picker) {
      picker.open = false;
      const body = picker.querySelector(".graph-drawer-body");
      if (body) {
        for (const child of [...body.children]) picker.append(child);
        body.remove();
      }
      picker.querySelector("summary").textContent = "Chọn bài để phân tích chung";
      home.append(picker);
    }
  } };
} };
