window.GraphMotion = {
  create({ host, onSelect, onClear, onState }) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const preferenceKey = "problemradar.graph.motion";
    let motionPreference = "full";
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (["full", "system", "reduced"].includes(saved)) motionPreference = saved;
    } catch {
    }
    const reduceMotion = () => motionPreference === "reduced" || motionPreference === "system" && reduced.matches;
    const cache = /* @__PURE__ */ new Map();
    let nodes = [], links = [], selected = null, hovered = null, layout = "force";
    let disposed = false, paused = false, running = false, first = true, cameraTouched = false;
    let frame = 0, pendingSettle = false, autoFrameTicks = 0;
    const canvas = d3.select(host).append("canvas").attr("class", "graph-edge-canvas").attr("aria-hidden", "true").node();
    const context = canvas.getContext("2d");
    let viewport = { width: 0, height: 0, ratio: 1 }, cameraTransform = d3.zoomIdentity, edgeBatches = [];
    const svg = d3.select(host).append("svg").attr("viewBox", "0 0 1000 700").attr("tabindex", 0).attr("aria-label", "Đồ thị bằng chứng. Kéo để di chuyển, cuộn để phóng to. Chọn nút để đọc bằng chứng.");
    const scene = svg.append("g").attr("class", "motion-scene");
    const nodeLayer = scene.append("g").attr("class", "motion-nodes");
    let points = nodeLayer.selectAll("g"), labelCandidates = [];
    const simulation = d3.forceSimulation().stop().randomSource(d3.randomLcg(0.42)).alphaDecay(0.016).velocityDecay(0.32).force("charge", d3.forceManyBody().strength((n) => n.kind === "Post" ? -190 : -95).distanceMax(550)).force("collision", d3.forceCollide((n) => n.r + 4).iterations(1));
    const active = () => host.isConnected && !document.hidden && document.body.dataset.studioPage === "graph";
    const report = () => {
      const state = disposed ? "disposed" : !active() ? "hidden" : reduceMotion() ? "reduced" : paused ? "paused" : running ? "running" : "settled";
      host.dataset.motion = state;
      host.dataset.motionPreference = motionPreference;
      host.closest(".graph-workspace")?.setAttribute("data-reduce-motion", String(reduceMotion()));
      onState?.({ state, paused, running, reduced: reduceMotion(), motionPreference, layout });
    };
    const paintEdges = () => {
      const { width, height, ratio } = viewport;
      if (disposed || !width || !height) return;
      const unit = Math.min(width / 1e3, height / 700), scale = unit * cameraTransform.k;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.translate((width - 1e3 * unit) / 2 + cameraTransform.x * unit, (height - 700 * unit) / 2 + cameraTransform.y * unit);
      context.scale(scale, scale);
      for (const batch of edgeBatches) {
        context.beginPath();
        const light = document.documentElement.dataset.theme === "light";
        context.strokeStyle = light && batch.focused ? "#16788d" : batch.color;
        context.globalAlpha = batch.opacity;
        context.lineWidth = batch.width / scale;
        context.setLineDash(batch.dashed ? [5 / scale, 4 / scale] : []);
        for (const e of batch.edges) {
          const a = e.source, b = e.target, bend = e.type === "SIMILAR_TO" ? 0.12 : 0.04;
          context.moveTo(a.x, a.y);
          context.quadraticCurveTo((a.x + b.x) / 2 - (b.y - a.y) * bend, (a.y + b.y) / 2 + (b.x - a.x) * bend, b.x, b.y);
        }
        context.stroke();
      }
      context.globalAlpha = 1;
    };
    const paint = () => {
      if (disposed) return;
      points.attr("transform", (n) => `translate(${n.x.toFixed(2)},${n.y.toFixed(2)})`);
      paintEdges();
      sizeLabels();
    };
    const sizeLabels = () => {
      const unit = Math.min(viewport.width / 1e3, viewport.height / 700);
      if (!unit) return;
      const scale = unit * cameraTransform.k, inverse = 1 / scale, occupied = [];
      for (const { node: n, element, backplate } of labelCandidates) {
        const x = (viewport.width - 1e3 * unit) / 2 + (cameraTransform.x + n.x * cameraTransform.k) * unit;
        const y = (viewport.height - 700 * unit) / 2 + (cameraTransform.y + n.y * cameraTransform.k) * unit;
        const width = element.textContent.length * (n.id === selected ? 6.5 : 5.4) + 18;
        const gap = n.r * scale + 15;
        const options = [[0, gap], [0, -gap], [width / 2 + gap, 4], [-width / 2 - gap, 4]];
        let placement = null;
        for (const [dx, dy] of options) {
          const box = { left: x + dx - width / 2, right: x + dx + width / 2, top: y + dy - 13, bottom: y + dy + 5 };
          if (box.left < 5 || box.right > viewport.width - 5 || box.top < 55 || box.bottom > viewport.height - 42) continue;
          if (occupied.some((b) => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)) continue;
          occupied.push(box);
          placement = [dx, dy];
          break;
        }
        element.style.display = placement ? "block" : "none";
        backplate.style.display = placement && n.id === selected ? "block" : "none";
        if (placement) {
          const transform = `translate(${placement[0] * inverse},${placement[1] * inverse}) scale(${inverse})`;
          element.setAttribute("y", "0");
          element.setAttribute("transform", transform);
          backplate.setAttribute("transform", transform);
          backplate.setAttribute("x", -width / 2);
          backplate.setAttribute("width", width);
        }
      }
    };
    const highlight = () => {
      const id = hovered || selected;
      const neighbors = new Set(id ? [id] : []);
      if (id) for (const e of links) {
        if (e.source.id === id) neighbors.add(e.target.id);
        if (e.target.id === id) neighbors.add(e.source.id);
      }
      points.classed("is-selected", (n) => n.id === selected).classed("is-neighbor", (n) => id && neighbors.has(n.id)).classed("is-muted", (n) => !!id && !neighbors.has(n.id)).attr("aria-pressed", (n) => String(n.id === selected));
      labelCandidates = [];
      points.select(".network-node-label").each(function(n) {
        const show = n.id === selected || neighbors.has(n.id) || !id && !this.classList.contains("label-on-focus");
        const backplate = this.previousElementSibling;
        backplate.style.display = "none";
        this.style.display = "none";
        if (show) labelCandidates.push({ node: n, element: this, backplate });
      });
      labelCandidates.sort((a, b) => Number(b.node.id === selected) - Number(a.node.id === selected));
      labelCandidates = labelCandidates.slice(0, 16);
      sizeLabels();
      const batches = /* @__PURE__ */ new Map();
      let highlighted = 0;
      const colors = { EVIDENCE_FOR: "#8b40ff", IN_TOPIC: "#00bcd4", CLASSIFIED_AS: "#aa5cf5", REQUIRES: "#22c78b", PROPOSES: "#28b89e", CONTRADICTS: "#f43f75", SIMILAR_TO: "#a05cf5" };
      for (const e of links) {
        const focused = !!id && (e.source.id === id || e.target.id === id), muted = !!id && !focused;
        if (focused) highlighted++;
        const key = e.type + (focused ? ":focus" : muted ? ":muted" : "");
        if (!batches.has(key)) batches.set(key, { edges: [], color: focused ? e.type === "CONTRADICTS" ? "#fb719b" : "#7ad9eb" : colors[e.type] || "#318bc3", opacity: focused ? 0.95 : muted ? 0.075 : e.type === "IN_THREAD" ? 0.22 : 0.58, width: focused ? 1.7 : 0.6, dashed: ["CONTRADICTS", "SIMILAR_TO"].includes(e.type), focused });
        batches.get(key).edges.push(e);
      }
      edgeBatches = [...batches.values()].sort((a, b) => Number(a.focused) - Number(b.focused));
      host.dataset.highlightedEdges = highlighted;
      host.dataset.edges = links.length;
      paintEdges();
    };
    const zoom = d3.zoom().scaleExtent([0.12, 6]).on("start.motion", (event) => {
      if (event.sourceEvent) {
        cameraTouched = true;
        svg.interrupt("camera");
      }
    }).on("zoom.motion", (event) => {
      cameraTransform = event.transform;
      scene.attr("transform", event.transform);
      host.dataset.zoom = event.transform.k.toFixed(2);
      paintEdges();
      sizeLabels();
    });
    svg.call(zoom).on("dblclick.zoom", null).on("click.clear", (event) => {
      if (!event.defaultPrevented && event.target === svg.node()) {
        selected = null;
        hovered = null;
        highlight();
        onClear?.();
      }
    });
    const camera = (transform, animate = true) => {
      svg.interrupt("camera");
      const target = animate && !reduceMotion() && active() ? svg.transition("camera").duration(600).ease(d3.easeCubicInOut) : svg;
      target.call(zoom.transform, transform);
    };
    const fit = (animate = true) => {
      if (!nodes.length || disposed) return;
      const left = Math.min(...nodes.map((n) => n.x - n.r - 45)), right = Math.max(...nodes.map((n) => n.x + n.r + 45));
      const top = Math.min(...nodes.map((n) => n.y - n.r - 30)), bottom = Math.max(...nodes.map((n) => n.y + n.r + 35));
      const unit = Math.min(viewport.width / 1e3, viewport.height / 700);
      const width = unit ? viewport.width / unit : 1e3, height = unit ? viewport.height / unit : 700;
      const scale = Math.max(0.12, Math.min(2.6, 0.82 / Math.max((right - left) / width, (bottom - top) / height)));
      camera(d3.zoomIdentity.translate(500, 350).scale(scale).translate(-(left + right) / 2, -(top + bottom) / 2), animate);
    };
    const settle = () => {
      simulation.stop().alphaTarget(0);
      pendingSettle = true;
      let ticks = 0;
      const batch = () => {
        if (disposed || !active()) {
          frame = 0;
          return;
        }
        simulation.tick(16);
        ticks += 16;
        if (simulation.alpha() > simulation.alphaMin() && ticks < 440) frame = requestAnimationFrame(batch);
        else {
          frame = 0;
          pendingSettle = false;
          paint();
          if (!cameraTouched) fit(false);
          report();
        }
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(batch);
    };
    const syncActivity = () => {
      simulation.stop();
      running = false;
      cancelAnimationFrame(frame);
      frame = 0;
      if (!active()) {
        svg.interrupt("camera");
        report();
        return;
      }
      if (reduceMotion()) {
        if (pendingSettle || simulation.alpha() > simulation.alphaMin()) settle();
      } else if (!paused && nodes.length && simulation.alpha() > simulation.alphaMin()) {
        running = true;
        simulation.restart();
      }
      report();
    };
    simulation.on("tick.motion", () => {
      paint();
      if (!cameraTouched && ++autoFrameTicks % 30 === 0) fit();
    }).on("end.motion", () => {
      running = false;
      if (!cameraTouched) fit();
      report();
    });
    const forces = () => {
      simulation.force("link", d3.forceLink(links).id((n) => n.id).distance((e) => e.type === "IN_THREAD" ? 155 : e.type === "REPLIES_TO" ? 55 : 90).strength(layout === "radial" ? 0.015 : 0.16));
      if (layout === "radial") {
        const ordered = [...nodes].sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
        ordered.forEach((n, i) => {
          const angle = i / Math.max(1, ordered.length) * Math.PI * 2 - Math.PI / 2;
          n.tx = 500 + 240 * Math.cos(angle);
          n.ty = 350 + 240 * Math.sin(angle);
        });
        simulation.force("x", d3.forceX((n) => n.tx).strength(0.3)).force("y", d3.forceY((n) => n.ty).strength(0.3));
      } else {
        simulation.force("x", d3.forceX(500).strength(0.018)).force("y", d3.forceY(350).strength(0.018));
      }
    };
    const drag = d3.drag().on("start.motion", (event, n) => {
      svg.interrupt("camera");
      cameraTouched = true;
      n.fx = n.x;
      n.fy = n.y;
      if (!reduceMotion() && !paused && active()) {
        simulation.alphaTarget(0.12).restart();
        running = true;
        report();
      }
    }).on("drag.motion", (event, n) => {
      n.fx = n.x = event.x;
      n.fy = n.y = event.y;
      paint();
    }).on("end.motion", (event, n) => {
      n.fx = null;
      n.fy = null;
      simulation.alphaTarget(0);
    });
    const update = (visible) => {
      simulation.stop();
      svg.interrupt("camera");
      cancelAnimationFrame(frame);
      frame = 0;
      nodes = visible.nodes.map((n, i) => {
        const old = cache.get(n.id), angle = i * 2.399963, radius = 35 + Math.sqrt(i) * 24;
        const value = Object.assign(old || { x: 500 + radius * Math.cos(angle), y: 350 + radius * Math.sin(angle) }, n);
        value.r = n.kind === "Post" ? 10 : ["Comment", "Problem"].includes(n.kind) ? 2.5 + Math.sqrt(Math.max(0, n.strength || 0)) * 0.52 : 5.5;
        cache.set(n.id, value);
        return value;
      });
      links = visible.edges.map((e) => ({ ...e, source: e.from, target: e.to }));
      if (!nodes.some((n) => n.id === selected)) {
        selected = null;
        onClear?.();
      }
      hovered = null;
      simulation.nodes(nodes);
      forces();
      if (first && !reduceMotion()) simulation.tick(12);
      autoFrameTicks = 0;
      const joined = nodeLayer.selectAll("g.network-node").data(nodes, (n) => n.id);
      joined.exit().remove();
      const enter = joined.enter().append("g").attr("class", "network-node");
      enter.append("circle").attr("class", "network-halo");
      enter.append("circle").attr("class", "network-dot");
      enter.append("circle").attr("class", "network-hit");
      enter.append("rect").attr("class", "network-label-backplate").attr("y", -16).attr("height", 23).attr("rx", 4).style("display", "none");
      enter.append("text").attr("class", "network-node-label").attr("text-anchor", "middle");
      enter.append("title");
      points = enter.merge(joined).attr("tabindex", 0).attr("role", "button").attr("aria-label", (n) => `${graphLabels[n.kind] || n.kind}: ${n.label}`).classed("is-context", (n) => n.contextOnly).on("click.motion", (event, n) => {
        if (event.defaultPrevented) return;
        event.stopPropagation();
        selected = n.id;
        highlight();
        onSelect(n);
      }).on("keydown.motion", (event, n) => {
        if (["Enter", " "].includes(event.key)) {
          event.preventDefault();
          selected = n.id;
          highlight();
          onSelect(n);
        }
      }).on("mouseenter.motion", (_, n) => {
        hovered = n.id;
        highlight();
      }).on("mouseleave.motion", () => {
        hovered = null;
        highlight();
      }).on("focus.motion", (_, n) => {
        hovered = n.id;
        highlight();
      }).on("blur.motion", () => {
        hovered = null;
        highlight();
      }).call(drag);
      points.select(".network-dot").attr("r", (n) => n.r).attr("fill", (n) => n.displayColor || graphColors[n.kind] || "#94a3b8");
      points.select(".network-halo").attr("r", (n) => n.r + 5).attr("stroke", (n) => n.displayColor || graphColors[n.kind] || "#94a3b8");
      points.select(".network-label-backplate").attr("stroke", (n) => n.displayColor || graphColors[n.kind] || "#94a3b8");
      points.select(".network-hit").attr("r", (n) => Math.max(14, n.r + 6));
      const prominent = new Set(visible.recommendations.slice(0, 3).map((n) => n.id));
      points.select(".network-node-label").attr("y", (n) => n.r + 18).classed("label-on-focus", (n) => nodes.length > 35 || !prominent.has(n.id) && ["Comment", "Problem"].includes(n.kind)).text((n) => {
        const label = graphTerms[n.label] || n.label;
        return label.length > 32 ? label.slice(0, 32) + "…" : label;
      });
      points.select("title").text((n) => `${graphLabels[n.kind] || n.kind} · ${n.label}`);
      if (!reduceMotion() && active()) enter.style("opacity", 0).transition("enter").duration(500).style("opacity", 1).on("end", function() {
        d3.select(this).style("opacity", null);
      });
      paint();
      highlight();
      sizeLabels();
      if (first && nodes.length) {
        fit(false);
        first = false;
      }
      simulation.alpha(nodes.length ? 0.8 : 0).alphaTarget(0);
      pendingSettle = reduceMotion();
      syncActivity();
      return nodes;
    };
    const observer = new MutationObserver(syncActivity);
    const themeChanged = () => paint();
    window.addEventListener("studio-theme-change", themeChanged);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-studio-page"] });
    document.addEventListener("visibilitychange", syncActivity);
    reduced.addEventListener("change", syncActivity);
    const resize = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect, ratio = Math.min(devicePixelRatio || 1, 2);
      viewport = { width, height, ratio };
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      if (active() && !cameraTouched) fit(false);
      else paintEdges();
      sizeLabels();
    });
    resize.observe(host);
    return {
      update,
      fit(animate = true) {
        cameraTouched = true;
        fit(animate);
      },
      select(id) {
        selected = id;
        hovered = null;
        highlight();
      },
      zoomBy(factor) {
        cameraTouched = true;
        svg.interrupt("camera");
        const t = reduceMotion() ? svg : svg.transition("camera").duration(360).ease(d3.easeCubicOut);
        t.call(zoom.scaleBy, factor);
      },
      focusSelected() {
        const n = nodes.find((n2) => n2.id === selected);
        if (!n) return;
        cameraTouched = true;
        const scale = Math.max(1.3, d3.zoomTransform(svg.node()).k);
        camera(d3.zoomIdentity.translate(500, 350).scale(scale).translate(-n.x, -n.y));
      },
      setLayout(value) {
        layout = value;
        forces();
        simulation.alpha(0.65);
        cameraTouched = false;
        pendingSettle = reduceMotion();
        syncActivity();
      },
      setMotionPreference(value) {
        if (!["full", "system", "reduced"].includes(value)) return;
        motionPreference = value;
        try {
          localStorage.setItem(preferenceKey, value);
        } catch {
        }
        paused = false;
        simulation.alpha(Math.max(0.45, simulation.alpha()));
        pendingSettle = reduceMotion();
        nodeLayer.selectAll("*").interrupt("enter").style("opacity", null);
        syncActivity();
      },
      togglePause() {
        if (reduceMotion()) {
          this.setMotionPreference("full");
          return;
        }
        paused = running || !paused && simulation.alpha() > simulation.alphaMin();
        if (!paused) simulation.alpha(Math.max(0.45, simulation.alpha()));
        syncActivity();
      },
      dispose() {
        disposed = true;
        simulation.stop();
        cancelAnimationFrame(frame);
        svg.interrupt();
        svg.interrupt("camera");
        nodeLayer.selectAll("*").interrupt().interrupt("enter");
        observer.disconnect();
        resize.disconnect();
        document.removeEventListener("visibilitychange", syncActivity);
        reduced.removeEventListener("change", syncActivity);
        window.removeEventListener("studio-theme-change", themeChanged);
        cache.clear();
        report();
      }
    };
  }
};
