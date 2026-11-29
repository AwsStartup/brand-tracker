(() => {
  function create({ host, onSelect = (..._a) => {
  }, onClear = (..._a) => {
  }, onState = (..._a) => {
  }, onFailure = (..._a) => {
  }, policy = {} }) {
    if (typeof ForceGraph3D !== "function") throw Error("Chưa tải được thư viện 3D.");
    const mount = document.createElement("div");
    const halo = document.createElement("span");
    const labels = document.createElement("div");
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const cache = /* @__PURE__ */ new Map();
    mount.className = "bt-graph-3d";
    halo.className = "bt-graph-3d-selection";
    labels.className = "bt-graph-3d-labels";
    halo.hidden = true;
    halo.setAttribute("aria-hidden", "true");
    labels.setAttribute("aria-hidden", "true");
    host.append(mount, halo, labels);
    host.dataset.dimension = "3d";
    let graph, timer, nodes = [], edges = [], selected = null, layout = "force";
    let disposed = false, paused = false, settled = false, touched = false, topology = "";
    let preference = policy.motion || "system";
    let highlighted = /* @__PURE__ */ new Set();
    let recommendations = [];
    try {
      const saved = localStorage.getItem("problemradar.graph.motion");
      if (["full", "system", "reduced"].includes(saved)) preference = saved;
    } catch {
    }
    const reduced = () => preference === "reduced" || preference === "system" && media.matches;
    const hidden = () => document.hidden || document.body.dataset.studioPage !== "graph" || !host.isConnected;
    const duration = () => reduced() ? 0 : 360;
    const endpoint = (value) => typeof value === "object" ? value.id : value;
    const related = (edge) => !selected || endpoint(edge.from) === selected || endpoint(edge.to) === selected;
    const baseColor = (node) => node.displayColor || "#3b82f6";
    const nodeColor = (node) => selected && !highlighted.has(node.id) ? "#68758a" : baseColor(node);
    const edgeColor = (edge) => selected && !related(edge) ? "#53617633" : edge.type === "CONTRADICTS" ? "#e16c7d" : edge.type === "SIMILAR_TO" ? "#9c88e7" : "#7893b7";
    function positionHalo() {
      if (disposed || !graph) return;
      const node = nodes.find((node2) => node2.id === selected);
      halo.hidden = !node || hidden();
      if (node) {
        const point = graph.graph2ScreenCoords(node.x || 0, node.y || 0, node.z || 0);
        halo.hidden ||= point.x < 0 || point.y < 0 || point.x > host.clientWidth || point.y > host.clientHeight;
        halo.style.transform = `translate(${point.x}px,${point.y}px)`;
      }
      const camera = graph.camera();
      const direction = camera.getWorldDirection(camera.position.clone());
      const occupied = [];
      for (const label of labels.children) {
        const item = cache.get(label.dataset.nodeId);
        if (!item) {
          label.hidden = true;
          continue;
        }
        const point = graph.graph2ScreenCoords(item.x || 0, item.y || 0, item.z || 0);
        const facing = (item.x - camera.position.x) * direction.x + (item.y - camera.position.y) * direction.y + (item.z - camera.position.z) * direction.z;
        label.hidden = hidden() || facing <= 0 || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 10 || point.y < 10 || point.x > host.clientWidth - 10 || point.y > host.clientHeight - 28;
        if (label.hidden) continue;
        const width = label.offsetWidth;
        const left = Math.max(4, Math.min(host.clientWidth - width - 4, point.x - width / 2));
        const top = point.y + 14;
        const overlaps = occupied.some((box) => left < box.right && left + width > box.left && top < box.bottom && top + 24 > box.top);
        label.hidden = overlaps;
        if (!overlaps) {
          occupied.push({ left, right: left + width, top, bottom: top + 24 });
          label.style.transform = `translate3d(${left}px,${top}px,0)`;
        }
      }
    }
    function buildLabels() {
      const byId = new Map(nodes.map((node) => [node.id, node]));
      const priority = [selected, ...highlighted, ...recommendations, ...nodes.filter((node) => node.kind === "Post").map((node) => node.id)];
      const ids = [...new Set(priority.filter((id) => byId.has(id)))].slice(0, 8);
      labels.replaceChildren();
      for (const id of ids) {
        const node = byId.get(id);
        const label = document.createElement("span");
        label.className = "bt-graph-3d-label";
        label.classList.toggle("is-selected", id === selected);
        label.dataset.nodeId = id;
        label.textContent = node.label || id;
        label.style.setProperty("--label-accent", baseColor(node));
        labels.append(label);
      }
      positionHalo();
    }
    function refreshStyle() {
      highlighted = new Set(selected ? [selected] : []);
      for (const edge of edges) if (selected && related(edge)) {
        highlighted.add(endpoint(edge.from));
        highlighted.add(endpoint(edge.to));
      }
      host.dataset.highlightedNodes = String(highlighted.size);
      graph.nodeColor(nodeColor).nodeVal((node) => node.id === selected ? Math.max(4, (node.strength || 30) / 15) : Math.max(1.3, (node.strength || 30) / 30));
      graph.linkColor(edgeColor).linkWidth((edge) => selected ? related(edge) ? 1.8 : 0.25 : edge.type === "EVIDENCE_FOR" ? 1.2 : 0.65);
      buildLabels();
    }
    function notify() {
      if (disposed) return;
      const state = hidden() ? "hidden" : reduced() ? "reduced" : paused ? "paused" : settled ? "settled" : "running";
      host.dataset.motion = state;
      host.dataset.depthExtent = String(nodes.length ? Math.max(...nodes.map((node) => node.z || 0)) - Math.min(...nodes.map((node) => node.z || 0)) : 0);
      onState({ state, paused, running: !hidden() && !reduced() && !paused && !settled, reduced: reduced(), motionPreference: preference, dimension: "3d" });
    }
    function sync() {
      if (disposed || !graph) return;
      clearTimeout(timer);
      if (hidden() || reduced()) graph.cameraPosition(graph.cameraPosition(), graph.controls().target, 0);
      graph.linkDirectionalParticles((edge) => policy.particles !== false && !reduced() && !paused && related(edge) ? 1 : 0);
      graph.cooldownTicks(reduced() || paused || settled ? 0 : 180);
      if (hidden() || paused || reduced()) graph.pauseAnimation();
      else graph.resumeAnimation();
      positionHalo();
      notify();
    }
    function renderInteraction(hold = 220) {
      if (disposed || hidden()) return;
      graph.resumeAnimation();
      positionHalo();
      clearTimeout(timer);
      if (paused || reduced()) timer = setTimeout(() => {
        if (!disposed) {
          graph.pauseAnimation();
          positionHalo();
        }
      }, typeof hold === "number" ? hold : 220);
    }
    function theme() {
      if (!graph || disposed) return;
      graph.backgroundColor(document.documentElement.dataset.theme === "dark" ? "#0b101b" : "#f8fafc");
      renderInteraction();
    }
    try {
      graph = new ForceGraph3D(mount, { controlType: "orbit", rendererConfig: { antialias: true, alpha: false, powerPreference: "low-power" } }).showNavInfo(false).numDimensions(3).nodeRelSize(4).nodeResolution(12).nodeOpacity(0.95).nodeLabel((node) => {
        const text = document.createElement("div");
        text.textContent = node.label || node.id;
        text.className = "bt-graph-3d-tooltip";
        return text;
      }).linkSource("from").linkTarget("to").linkOpacity(0.65).linkDirectionalParticleWidth(1.2).linkDirectionalParticleSpeed(4e-3).onNodeClick(onSelect).onBackgroundClick(onClear).onEngineTick(() => {
        positionHalo();
        notify();
      }).onEngineStop(() => {
        settled = true;
        positionHalo();
        notify();
      });
      graph.renderer().setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      graph.controls().enableDamping = false;
      graph.d3Force("link")?.distance(65);
      graph.d3Force("charge")?.strength(-100);
    } catch (error) {
      mount.remove();
      halo.remove();
      labels.remove();
      throw error;
    }
    const canvas = graph.renderer().domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Đồ thị bằng chứng 3D. Kéo để xoay; dùng tìm điểm để điều hướng bằng bàn phím.");
    const lost = (event) => {
      event.preventDefault();
      if (!disposed) onFailure("Kết nối đồ họa bị gián đoạn; đã chuyển sang 2D.");
    };
    canvas.addEventListener("webglcontextlost", lost);
    const resize = new ResizeObserver(() => {
      if (disposed) return;
      graph.width(Math.max(1, host.clientWidth)).height(Math.max(200, host.clientHeight));
      renderInteraction();
    });
    resize.observe(host);
    const themed = new MutationObserver(theme);
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const events = ["pointerdown", "pointermove", "pointerup", "wheel"];
    events.forEach((event) => host.addEventListener(event, renderInteraction, { passive: true }));
    const cancelCamera = () => {
      touched = true;
      graph.cameraPosition(graph.cameraPosition(), graph.controls().target, 0);
      positionHalo();
    };
    host.addEventListener("pointerdown", cancelCamera, { passive: true });
    const controlChange = () => {
      touched = true;
      positionHalo();
    };
    graph.controls().addEventListener("change", controlChange);
    const key = (event) => {
      if (event.key === "Escape") onClear();
    };
    canvas.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("brandtracker:page", sync);
    media.addEventListener("change", sync);
    theme();
    sync();
    function setLayout(value) {
      layout = value;
      nodes.forEach((node, index) => {
        if (value === "radial") {
          const angle = index * 2 * Math.PI / Math.max(1, nodes.length);
          node.fx = 90 * Math.cos(angle);
          node.fy = 90 * Math.sin(angle);
          node.fz = 35 * Math.sin(angle * 2);
        } else {
          delete node.fx;
          delete node.fy;
          delete node.fz;
        }
      });
      settled = false;
      graph.d3ReheatSimulation();
      sync();
      renderInteraction();
    }
    return {
      update(visible) {
        const nextTopology = JSON.stringify([visible.nodes.map((node) => node.id).sort(), visible.edges.map((edge) => [endpoint(edge.from), endpoint(edge.to), edge.type]).sort()]);
        const changed = nextTopology !== topology;
        const total = visible.nodes.length;
        nodes = visible.nodes.map((source, index) => {
          let node = cache.get(source.id);
          if (!node) {
            const angle = index * 2.399963, y = 1 - 2 * (index + 0.5) / Math.max(1, total), radius = Math.sqrt(1 - y * y);
            node = { x: 90 * radius * Math.cos(angle), y: 90 * y, z: 90 * radius * Math.sin(angle) };
            cache.set(source.id, node);
          }
          const position = { x: node.x, y: node.y, z: node.z, vx: node.vx, vy: node.vy, vz: node.vz };
          Object.assign(node, source, position);
          return node;
        });
        recommendations = (visible.recommendations || []).map((node) => typeof node === "string" ? node : node.id);
        if (!nodes.some((node) => node.id === selected)) selected = null;
        if (changed) {
          topology = nextTopology;
          edges = visible.edges.map((edge) => ({ ...edge, from: endpoint(edge.from), to: endpoint(edge.to) }));
          settled = false;
          graph.warmupTicks(reduced() || paused ? 0 : 20).graphData({ nodes, links: edges });
          if (layout === "radial") setLayout(layout);
          if (!touched) graph.zoomToFit(0, 50);
        }
        refreshStyle();
        sync();
        renderInteraction();
        return nodes;
      },
      fit() {
        touched = false;
        graph.zoomToFit(duration(), 45);
        renderInteraction(duration() + 60);
      },
      select(id) {
        selected = nodes.some((node) => node.id === id) ? id : null;
        refreshStyle();
        sync();
        renderInteraction();
      },
      zoomBy(factor) {
        touched = true;
        const position = graph.cameraPosition();
        graph.cameraPosition({ x: position.x / factor, y: position.y / factor, z: position.z / factor }, void 0, duration());
        renderInteraction(duration() + 60);
      },
      focusSelected() {
        const node = nodes.find((node2) => node2.id === selected);
        if (!node) return;
        touched = true;
        settled = true;
        sync();
        graph.cameraPosition({ x: node.x + 70, y: node.y + 50, z: node.z + 130 }, node, duration());
        renderInteraction(duration() + 60);
      },
      setLayout,
      setMotionPreference(value) {
        if (!["full", "system", "reduced"].includes(value)) return;
        preference = value;
        paused = false;
        if (!reduced()) {
          settled = false;
          graph.d3ReheatSimulation();
        }
        try {
          localStorage.setItem("problemradar.graph.motion", value);
        } catch {
        }
        sync();
        renderInteraction();
      },
      togglePause() {
        if (reduced()) {
          this.setMotionPreference("full");
          return;
        }
        paused = settled && !paused ? false : !paused;
        if (!paused) {
          settled = false;
          graph.d3ReheatSimulation();
        }
        sync();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        clearTimeout(timer);
        resize.disconnect();
        themed.disconnect();
        events.forEach((event) => host.removeEventListener(event, renderInteraction));
        host.removeEventListener("pointerdown", cancelCamera);
        canvas.removeEventListener("webglcontextlost", lost);
        canvas.removeEventListener("keydown", key);
        graph.controls().removeEventListener("change", controlChange);
        document.removeEventListener("visibilitychange", sync);
        window.removeEventListener("brandtracker:page", sync);
        media.removeEventListener("change", sync);
        graph.pauseAnimation();
        graph._destructor();
        graph.renderer().dispose();
        graph.renderer().forceContextLoss();
        cache.clear();
        mount.remove();
        halo.remove();
        labels.remove();
        host.dataset.motion = "disposed";
      }
    };
  }
  window.GraphMotion3D = { create };
})();
