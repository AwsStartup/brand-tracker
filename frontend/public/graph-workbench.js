(() => {
  function mount({ shell, host, onPick, onFocus, onFit }) {
    let disposed = false;
    let visible = [];
    let selected = null;
    let query = "";
    let phase = "";
    let dimension = "2d";
    let cursor = -1;
    let navigating = false;
    const history = [];
    const view = GraphWorkbenchView.create({
      onQuery(value) {
        query = value;
        paint();
      },
      onPick: pick,
      onBack: () => travel(-1),
      onForward: () => travel(1),
      onFocus,
      onFit
    });
    shell.classList.add("bt-premium-workbench");
    host.prepend(view.element);
    const toolbar = host.querySelector(".network-toolbar");
    const resize = new ResizeObserver(() => {
      shell.style.setProperty("--bt-workbench-height", view.element.offsetHeight + "px");
      shell.style.setProperty("--bt-workbench-tools", (toolbar?.offsetHeight || 44) + "px");
    });
    resize.observe(view.element);
    if (toolbar) resize.observe(toolbar);
    function paint() {
      if (disposed) return;
      const needle = query.trim().toLocaleLowerCase("vi");
      const results = needle ? visible.filter((node2) => [node2.label, node2.author, graphLabels[node2.kind] || node2.kind].join(" ").toLocaleLowerCase("vi").includes(needle)) : [];
      const node = visible.find((item) => item.id === selected);
      view.update({
        query,
        results: results.slice(0, 8).map((node2) => ({ ...node2, kind: graphLabels[node2.kind] || node2.kind })),
        total: results.length,
        selectedLabel: node?.label || "",
        canBack: nextHistory(-1) >= 0,
        canForward: nextHistory(1) >= 0,
        phase,
        dimension
      });
    }
    function nextHistory(direction) {
      const ids = new Set(visible.map((node) => node.id));
      for (let index = cursor + direction; index >= 0 && index < history.length; index += direction) {
        if (ids.has(history[index])) return index;
      }
      return -1;
    }
    function pick(id) {
      const node = visible.find((item) => item.id === id);
      if (!node || disposed) return;
      onPick(node);
      onFocus();
    }
    function travel(direction) {
      const index = nextHistory(direction);
      if (index < 0) return;
      cursor = index;
      navigating = true;
      try {
        pick(history[cursor]);
      } finally {
        navigating = false;
      }
      paint();
    }
    function record(id) {
      selected = id;
      if (id && !navigating && history[cursor] !== id) {
        history.splice(cursor + 1);
        history.push(id);
        if (history.length > 40) history.shift();
        cursor = history.length - 1;
      }
      paint();
    }
    function shortcut(event) {
      if (event.defaultPrevented || document.body.dataset.studioPage !== "graph" || event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        view.focusSearch();
      }
    }
    window.addEventListener("keydown", shortcut);
    paint();
    return {
      update(data) {
        visible = data.nodes;
        paint();
      },
      select: record,
      motion(state) {
        const nextPhase = { running: "Đang sắp xếp", paused: "Đã tạm dừng", settled: "Bố cục ổn định", reduced: "Đã giảm chuyển động", hidden: "" }[state.state] || "";
        const nextDimension = state.dimension || dimension;
        if (phase === nextPhase && dimension === nextDimension) return;
        phase = nextPhase;
        dimension = nextDimension;
        paint();
      },
      dispose() {
        disposed = true;
        window.removeEventListener("keydown", shortcut);
        resize.disconnect();
        shell.style.removeProperty("--bt-workbench-height");
        shell.style.removeProperty("--bt-workbench-tools");
        view.dispose();
        history.length = 0;
        shell.classList.remove("bt-premium-workbench");
      }
    };
  }
  window.GraphWorkbench = { mount };
})();
