(() => {
  const sessions = /* @__PURE__ */ new Set(), stageLabels = { scope: "Kiểm tra", retrieval: "Truy hồi", selection: "Sàng lọc", synthesis: "Tổng hợp", verification: "Kiểm chứng" };
  const itemLabels = { Context: "Trong ngữ cảnh", Processing: "Đang phân tích", Complete: "Đã xử lý", ReviewRequired: "Cần xem lại", Pending: "Chờ xử lý", Failed: "Chưa hoàn tất", Post: "Bài viết", Comment: "Bình luận", Discovered: "Tìm thấy", Collected: "Đã lưu bài" };
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function reveal(host, focus = false) {
    if (focus) requestAnimationFrame(() => {
      if (host.getClientRects().length && host.getBoundingClientRect().top > innerHeight * 0.65) host.scrollIntoView({ block: "start", behavior: reduced() ? "instant" : "smooth" });
    });
    if (!window.gsap || reduced() || document.hidden) return;
    const nodes = [...host.children].filter((n) => !n.hidden).slice(0, 8);
    gsap.fromTo(nodes, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, stagger: 0.045, ease: "power2.out", clearProps: "transform,opacity", overwrite: "auto" });
  }
  function create(host, { title = "Đang chuẩn bị nghiên cứu", kind = "answer", question = "", focus = false } = {}) {
    const root = el("section", null, "processing-studio");
    root.dataset.kind = kind;
    root.setAttribute("aria-label", "Tiến độ xử lý");
    root.setAttribute("aria-busy", "true");
    const head = el("div", null, "processing-head"), orb = el("div", null, "processing-orb");
    orb.setAttribute("aria-hidden", "true");
    for (const cls of ["processing-orbit", "processing-core", "processing-satellite"]) orb.append(el("i", null, cls));
    const heading = el("div", null, "processing-heading"), eyebrow = el("div", "BRANDTRACKER · LIVE", "processing-eyebrow"), label = el("h3", title), state = el("span", "Đang xử lý", "processing-state");
    label.setAttribute("role", "status");
    label.setAttribute("aria-live", "polite");
    heading.append(eyebrow, label);
    head.append(orb, heading, state);
    const query = el("p", question, "processing-question");
    query.hidden = !question;
    const steps = el("ol", null, "processing-steps");
    steps.setAttribute("aria-label", "Các bước xử lý");
    if (kind === "answer") for (const [key2, text] of Object.entries(stageLabels)) {
      const li = el("li");
      li.dataset.step = key2;
      li.append(el("i"), el("span", text));
      steps.append(li);
    }
    steps.hidden = kind !== "answer";
    const beam = el("div", null, "processing-beam");
    beam.setAttribute("aria-hidden", "true");
    beam.append(el("i"));
    const stats = el("div", null, "processing-stats"), counts = el("span", "Đang chờ tiến độ từ hệ thống"), elapsed = el("time", "0s");
    stats.append(counts, elapsed);
    const details = el("details", null, "processing-details");
    details.open = true;
    const summary = el("summary", "Nội dung trong lượt xử lý"), feed = el("div", null, "processing-feed");
    feed.setAttribute("aria-live", "off");
    details.append(summary, feed);
    details.hidden = true;
    const note = el("p", "Tiến độ cập nhật từ hệ thống · trích nguồn, không phải kết luận AI", "processing-note");
    root.append(head, query, steps, beam, stats, details, note);
    host.append(root);
    let active = true, disposed = false, visible = true, start = Date.now(), timer = null, controller = null, pollUrl = null, failedPolls = 0, loopTweens = [], tick = 0, autoFollow = true;
    const rows = /* @__PURE__ */ new Map(), tweens = /* @__PURE__ */ new Set(), typing = /* @__PURE__ */ new Map();
    const animate = (target, vars) => {
      if (!window.gsap || reduced()) return null;
      const t = gsap.to(target, { ...vars, onComplete: () => tweens.delete(t) });
      tweens.add(t);
      return t;
    };
    function syncMotion() {
      const playing = active && visible && !document.hidden && !reduced();
      root.dataset.motion = playing ? "running" : "paused";
      if (!playing) {
        loopTweens.forEach((t) => t.pause());
        return;
      }
      if (loopTweens.length) {
        loopTweens.forEach((t) => t.resume());
        return;
      }
      if (window.gsap) {
        loopTweens.push(gsap.to(orb.querySelector(".processing-orbit"), { rotation: 360, duration: 7, repeat: -1, ease: "none" }));
        loopTweens.push(gsap.fromTo(orb.querySelector(".processing-core"), { scale: 0.88, opacity: 0.65 }, { scale: 1.08, opacity: 1, duration: 1.6, repeat: -1, yoyo: true, ease: "sine.inOut" }));
        loopTweens.push(gsap.fromTo(beam.firstChild, { xPercent: -110 }, { xPercent: 330, duration: 2.3, repeat: -1, repeatDelay: 0.3, ease: "power1.inOut" }));
      }
    }
    const clearPoll = () => {
      clearTimeout(timer);
      timer = null;
    };
    async function poll() {
      clearPoll();
      if (disposed || !active || !pollUrl || document.hidden || !visible) return;
      controller = new AbortController();
      let timeout = setTimeout(() => controller?.abort(), 6e3);
      try {
        const response = await fetch(pollUrl, { signal: controller.signal, cache: "no-store", headers: typeof key !== "undefined" && key ? { "X-Api-Key": key } : {} });
        if (response.status === 404) {
          failedPolls = 0;
          return;
        }
        if (!response.ok) throw Error("ProgressUnavailable");
        const result = await response.json();
        if (disposed || !active) return;
        failedPolls = 0;
        update(result);
      } catch (e) {
        if (!disposed && active && ++failedPolls >= 3) note.textContent = "Kênh tiến độ tạm gián đoạn · yêu cầu chính vẫn đang chờ kết quả";
      } finally {
        clearTimeout(timeout);
        controller = null;
        if (active && !disposed && pollUrl && visible && !document.hidden) timer = setTimeout(poll, 1200);
      }
    }
    function followAnswer(requestKey) {
      pollUrl = "/api/research/progress?requestKey=" + encodeURIComponent(requestKey);
      clearPoll();
      poll();
    }
    function add(item) {
      if (!item?.id || !item.text) return;
      if (rows.has(item.id)) {
        rows.get(item.id).badge.textContent = itemLabels[item.state] || item.state;
        return;
      }
      details.hidden = false;
      const row = el("div", null, "processing-line"), meta = el("div", null, "processing-line-meta"), badge = el("span", itemLabels[item.state] || itemLabels[item.kind] || item.state);
      meta.append(el("span", (item.source || "Nguồn") + " · " + (itemLabels[item.kind] || item.kind || "Nội dung")), badge);
      const text = el("p", item.text);
      row.append(meta, text);
      feed.append(row);
      rows.set(item.id, { row, badge });
      while (rows.size > 6) {
        const [first, value] = rows.entries().next().value;
        typing.get(value.row)?.finish();
        value.row.remove();
        rows.delete(first);
      }
      if (window.gsap && !reduced() && visible && !document.hidden) {
        animate(row, { y: 0, opacity: 1, startAt: { y: 7, opacity: 0 }, duration: 0.3, ease: "power2.out" });
        const content = item.text, parts = typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(content)].map((s) => s.segment) : Array.from(content);
        const cursor = { length: 0 };
        text.textContent = "";
        text.setAttribute("aria-hidden", "true");
        const accessible = el("span", content, "processing-sr");
        row.append(accessible);
        const t = gsap.to(cursor, { length: parts.length, duration: Math.min(1.3, 0.25 + parts.length * 5e-3), ease: "none", onUpdate: () => {
          text.textContent = parts.slice(0, Math.floor(cursor.length)).join("");
        }, onComplete: () => {
          typing.delete(row);
          text.classList.remove("is-writing");
          if (autoFollow) feed.scrollTop = feed.scrollHeight;
        } });
        text.classList.add("is-writing");
        typing.set(row, { finish: () => {
          t.kill();
          text.textContent = content;
          text.classList.remove("is-writing");
          typing.delete(row);
        } });
      }
      if (autoFollow) feed.scrollTop = feed.scrollHeight;
    }
    function update(snapshot) {
      if (disposed || !snapshot?.stage) return;
      const stage = snapshot.stage;
      root.dataset.stage = stage;
      label.textContent = snapshot.title || title;
      const utcTime = (value) => Date.parse(typeof value === "string" && !/Z$|[+-]\d\d:\d\d$/i.test(value) ? value + "Z" : value);
      if (snapshot.startedUtc) {
        const stamp = utcTime(snapshot.startedUtc);
        if (Number.isFinite(stamp)) start = stamp;
      }
      if (snapshot.finishedUtc) {
        const end = utcTime(snapshot.finishedUtc);
        if (Number.isFinite(end)) elapsed.textContent = Math.max(0, Math.floor((end - start) / 1e3)) + "s";
      }
      const index = Object.keys(stageLabels).indexOf(stage);
      for (const li of steps.children) {
        const n = Object.keys(stageLabels).indexOf(li.dataset.step);
        li.dataset.state = n < index ? "done" : n === index ? "active" : "waiting";
        li.toggleAttribute("aria-current", n === index);
      }
      const real = [];
      if (snapshot.selected > 0) real.push(`${snapshot.processed}/${snapshot.selected} đơn vị`);
      if (snapshot.reused > 0) real.push(`${snapshot.reused} dùng cache`);
      if (snapshot.calls != null) real.push(`${snapshot.calls} lượt gọi AI`);
      if (snapshot.embeddings > 0) real.push(`${snapshot.embeddings} embedding`);
      if (snapshot.tokens > 0) real.push(`${snapshot.tokens.toLocaleString("vi-VN")} token đã ghi nhận`);
      if (real.length) counts.textContent = real.join(" · ");
      if (snapshot.summary) counts.textContent = snapshot.summary;
      (snapshot.items || []).forEach(add);
      if (["Stale", "Obsolete", "Expired"].includes(snapshot.state)) {
        typing.forEach((t) => t.finish());
        feed.replaceChildren();
        rows.clear();
        details.hidden = true;
      }
      note.textContent = "Tiến độ cập nhật từ hệ thống · trích nguồn, không phải kết luận AI";
      if (!["Running", "Queued"].includes(snapshot.state)) finish({ cached: snapshot.cached, failed: !["Complete", "Partial", "NoResults"].includes(snapshot.state), title: snapshot.title, resultLabel: snapshot.resultLabel });
    }
    function finish({ cached = false, failed = false, title: finalTitle, resultLabel } = {}) {
      if (disposed) return;
      active = false;
      clearPoll();
      controller?.abort();
      clearInterval(tick);
      loopTweens.forEach((t) => t.kill());
      loopTweens = [];
      typing.forEach((t) => t.finish());
      root.setAttribute("aria-busy", "false");
      root.dataset.motion = "paused";
      root.dataset.result = failed ? "failed" : cached ? "cache" : "complete";
      label.textContent = finalTitle || (cached ? "Cache hợp lệ · không gọi AI mới" : failed ? "Yêu cầu chưa hoàn tất" : "Kết quả đã sẵn sàng");
      state.textContent = resultLabel || (failed ? "Đã dừng" : cached ? "CACHE" : "Hoàn tất");
      if (cached) counts.textContent = "0 token mới · không trừ lượt";
      details.open = false;
      steps.hidden = true;
      beam.hidden = true;
      note.hidden = true;
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      clearPoll();
      controller?.abort();
      clearInterval(tick);
      observer?.disconnect();
      media?.revert();
      loopTweens.forEach((t) => t.kill());
      tweens.forEach((t) => t.kill());
      typing.forEach((t) => t.finish());
      sessions.delete(session);
      root.remove();
    }
    const session = { root, update, add, finish, dispose, followAnswer, sync: () => {
      syncMotion();
      if (active && pollUrl && !timer && !controller) poll();
    }, get disposed() {
      return disposed;
    } };
    sessions.add(session);
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      syncMotion();
      if (visible && active && pollUrl && !controller) poll();
      else if (!visible) clearPoll();
    }) : null;
    observer?.observe(root);
    const media = window.gsap?.matchMedia();
    media?.add({ full: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, () => {
      if (reduced()) typing.forEach((t) => t.finish());
      syncMotion();
      return () => {
        loopTweens.forEach((t) => t.kill());
        loopTweens = [];
      };
    });
    tick = setInterval(() => {
      if (active && visible && !document.hidden) elapsed.textContent = Math.max(0, Math.floor((Date.now() - start) / 1e3)) + "s";
    }, 1e3);
    feed.addEventListener("wheel", (e) => {
      if (e.deltaY < 0) autoFollow = false;
    }, { passive: true });
    feed.addEventListener("scroll", () => {
      if (feed.scrollHeight - feed.scrollTop - feed.clientHeight < 8) autoFollow = true;
    }, { passive: true });
    update({ state: "Running", stage: "scope", title });
    syncMotion();
    reveal(host);
    if (focus) requestAnimationFrame(() => {
      if (!root.isConnected) return;
      const rect = root.getBoundingClientRect();
      if (rect.top > innerHeight * 0.45 || rect.bottom > innerHeight - 32) root.scrollIntoView({ block: "center", behavior: reduced() ? "instant" : "smooth" });
    });
    return session;
  }
  window.ProcessingStudio = { create, reveal };
  document.addEventListener("visibilitychange", () => sessions.forEach((s) => s.sync()));
  new MutationObserver(() => {
    for (const s of sessions) if (!s.root.isConnected) s.dispose();
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => {
    const status = $("analysis-status");
    if (!status) return;
    let current = null, pending = false, version = 0, lastId = null;
    async function refresh() {
      if (pending) return;
      const id = typeof activeAnalysis === "undefined" ? null : activeAnalysis, postId = typeof currentThreadId === "undefined" ? null : currentThreadId;
      if (!id || !postId || status.textContent.includes("Đang kiểm tra")) return;
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      if (!current && !$("cancel-analysis").hidden) {
        current = create(status.parentElement, { kind: "analysis", title: "Đang nhận tiến độ phân tích", question: $("thread-title").textContent });
        status.after(current.root);
        lastId = id;
      }
      if (!current) return;
      if (lastId === null) lastId = id;
      else if (lastId !== id) {
        current.dispose();
        current = null;
        lastId = null;
        refresh();
        return;
      }
      pending = true;
      const ticket = ++version;
      try {
        const data = await api("/api/analyses/" + id + "/progress");
        if (ticket === version && data.postId === currentThreadId) current?.update(data);
      } catch {
        if (current) current.root.querySelector(".processing-note").textContent = "Đang chờ cập nhật tiến độ phân tích";
      } finally {
        pending = false;
      }
    }
    new MutationObserver(refresh).observe(status, { childList: true });
    new MutationObserver(() => {
      if (current && lastId && lastId !== activeAnalysis) {
        current.dispose();
        current = null;
        version++;
      }
      refresh();
    }).observe($("cancel-analysis"), { attributes: true, attributeFilter: ["hidden"] });
    $("analyze-thread").addEventListener("click", () => {
      current?.dispose();
      current = create(status.parentElement, { kind: "analysis", title: "Đang gửi yêu cầu phân tích", question: $("thread-title").textContent, focus: true });
      status.after(current.root);
      lastId = null;
    });
    new MutationObserver(() => {
      if (current && $("message").textContent && !$("analyze-thread").disabled && $("cancel-analysis").hidden) current.finish({ failed: true, title: $("message").textContent });
    }).observe($("message"), { childList: true });
    new MutationObserver(() => {
      if (current && typeof currentThreadId !== "undefined" && $("thread").hidden) {
        current.dispose();
        current = null;
        version++;
      }
    }).observe($("thread"), { attributes: true, attributeFilter: ["hidden"] });
  });
})();
