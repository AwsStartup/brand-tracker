(() => {
  const make = (tag, text = null, cls = null) => el(tag, text, cls), num = (n) => n.toLocaleString("vi-VN");
  const date = (v) => new Date(v.endsWith("Z") ? v : v + "Z").toLocaleString("vi-VN");
  window.renderTopicComparison = (panel, entries, topic) => {
    panel.replaceChildren();
    const heading = make("div", null, "topic-compare-heading");
    heading.append(make("h3", "Đối chiếu các lần nghiên cứu"), make("p", "Chọn 2–5 kết quả. So sánh bằng chứng miễn lượt; tổng hợp AI có bước xem trước chi phí.", "hint"));
    panel.append(heading);
    const choices = make("fieldset", null, "topic-compare-choices");
    choices.append(make("legend", "Kết quả trong chủ đề"));
    const selected = /* @__PURE__ */ new Set(), controls = [], status = make("p", null, "topic-status"), output = make("div", null, "topic-comparison-output");
    status.setAttribute("role", "status");
    let version = 0;
    const run = make("button", "So sánh đã chọn", "topic-primary");
    run.type = "button";
    run.disabled = true;
    const synthesis = make("button", "Chuẩn bị tổng hợp AI", "secondary");
    synthesis.type = "button";
    synthesis.disabled = true;
    synthesis.onclick = () => window.prepareTopicSynthesis?.(topic, [...selected]);
    for (const entry of entries) {
      const label = make("label", null, "topic-compare-choice"), input = make("input");
      input.type = "checkbox";
      input.value = entry.id;
      input.disabled = !entry.canOpen;
      input.setAttribute("aria-label", "Chọn " + entry.question + " · " + date(entry.createdUtc));
      const body = make("span");
      body.append(make("strong", entry.question), make("small", `${date(entry.createdUtc)} · ${entry.canOpen ? "Có thể chọn" : "Chưa có kết quả để mở"}`));
      label.append(input, body);
      choices.append(label);
      controls.push(input);
      input.onchange = () => {
        ++version;
        output.replaceChildren();
        selected[input.checked ? "add" : "delete"](entry.id);
        for (const control of controls) control.disabled = !entries.find((e) => e.id === control.value).canOpen || !control.checked && selected.size >= 5;
        run.disabled = selected.size < 2;
        synthesis.disabled = selected.size < 2 || !topic;
        status.textContent = `Đã chọn ${selected.size}/5 kết quả`;
      };
    }
    if (!entries.length) choices.append(make("p", "Thêm kết quả vào chủ đề trước khi so sánh.", "hint"));
    const actions = make("div", null, "topic-actions");
    actions.append(run, synthesis);
    panel.append(choices, actions, status, output);
    run.onclick = async () => {
      const ticket = ++version, ids = [...selected], current = () => ticket === version && run.isConnected && !panel.closest("[data-page=research]").hidden;
      run.disabled = true;
      output.replaceChildren();
      status.textContent = "Đang kiểm tra hiệu lực từng kết quả…";
      try {
        const answers = [];
        for (const id of ids) {
          if (!current()) return;
          answers.push(await api("/api/research/answers/" + id));
        }
        if (!current()) return;
        const model = window.TopicComparisonData.compare(answers);
        render(output, model);
        status.textContent = `Đã đối chiếu ${model.rows.length} kết quả · không có lượt AI mới`;
      } catch (e) {
        if (current()) {
          output.replaceChildren();
          status.textContent = `Không thể công bố so sánh: ${e.message}. Bỏ chọn kết quả không còn hiệu lực hoặc thử lại.`;
        }
      } finally {
        if (current()) run.disabled = selected.size < 2;
      }
    };
  };
  function render(root, data) {
    const warnings = make("div", null, "topic-compare-notes");
    warnings.append(make("p", "Số liệu dưới đây chỉ là những nội dung được trích dẫn. Thay đổi trích dẫn không chứng minh vấn đề tăng/giảm hay nội dung đã bị xóa."));
    if (data.differentScopes) warnings.append(make("p", "Khác câu hỏi hoặc phạm vi nguồn/thời gian. Chỉ đối chiếu bằng chứng; không xem chênh lệch là tăng trưởng.", "topic-compare-warning"));
    if (data.sameTime) warnings.append(make("p", "Các kết quả có cùng mốc thời gian; thứ tự được cố định theo mã kết quả, không thể suy ra trước/sau.", "topic-compare-warning"));
    root.append(warnings);
    const kpis = make("div", null, "topic-kpis");
    for (const [label, value, tone] of [["Nội dung không trùng", data.uniqueContents, "blue"], ["Bài có trích dẫn", data.uniquePosts, "teal"], ["Nội dung lặp giữa các lượt", data.repeatedContents, "violet"], ["Kết quả được so sánh", data.rows.length, "amber"]]) {
      const card = make("div", null, "topic-kpi " + tone);
      card.append(make("span", label), make("strong", num(value)));
      kpis.append(card);
    }
    root.append(kpis);
    const columns = make("div", null, "topic-compare-grid"), changes = make("section", null, "topic-card"), sources = make("section", null, "topic-card");
    changes.append(make("h3", "Từ kết quả sớm nhất → mới nhất"), make("p", `${date(data.rows[0].at)} → ${date(data.rows.at(-1).at)}`, "hint"));
    for (const [label, value, cls] of [["Mới được trích dẫn", data.added, "added"], ["Tiếp tục xuất hiện", data.shared, "shared"], ["Không có trong kết quả mới", data.absent, "absent"]]) {
      const row = make("div", null, "topic-compare-stat " + cls);
      row.append(make("span", label), make("strong", num(value)));
      changes.append(row);
    }
    if (data.intermediate) changes.append(make("p", `${data.intermediate} nội dung chỉ xuất hiện ở các lượt trung gian.`, "hint"));
    sources.append(make("h3", "Nguồn của tập bằng chứng"));
    const max = Math.max(1, ...data.sources.map((s) => s.count));
    for (const s of data.sources) {
      const row = make("div", null, "topic-coverage");
      row.append(make("span", s.source), make("strong", num(s.count)));
      const meter = make("div", null, "topic-meter"), fill = make("span");
      fill.style.width = 100 * s.count / max + "%";
      meter.append(fill);
      sources.append(row, meter);
    }
    if (!data.sources.length) sources.append(make("p", "Các kết quả chưa có trích dẫn."));
    columns.append(changes, sources);
    root.append(columns);
    const wrap = make("div", null, "topic-compare-table"), table = make("table");
    table.append(make("caption", "Phạm vi từng kết quả · không cộng số bình luận đã đọc giữa các lượt"));
    const head = make("thead"), hr = make("tr");
    for (const t of ["Thời điểm", "Câu hỏi / phạm vi", "Phát hiện", "Nội dung dẫn chứng", "Bài dẫn chứng"]) {
      const th = make("th", t);
      th.scope = "col";
      hr.append(th);
    }
    head.append(hr);
    table.append(head);
    const body = make("tbody");
    for (const r of data.rows) {
      const row = make("tr"), question = make("td", r.question), s = r.scope;
      question.append(make("small", s ? `${s.mode === "feedback" ? "Thương hiệu" : "Dữ liệu cũ"} · ${s.focus || "Chưa rõ lĩnh vực"} · ${s.source || "Mọi nguồn"} · ${s.community || "Mọi cộng đồng"} · ${s.from || "Không giới hạn đầu"} → ${s.to || "Không giới hạn cuối"}${s.postIds?.length ? " · " + s.postIds.length + " bài chỉ định" : ""}` : "Chưa rõ phạm vi"));
      row.append(make("td", date(r.at)), question, make("td", num(r.findings)), make("td", num(r.contents)), make("td", num(r.posts)));
      body.append(row);
    }
    table.append(body);
    wrap.append(table);
    root.append(wrap);
    const evidence = make("section", null, "topic-compare-evidence"), toolbar = make("div", null, "topic-actions"), select = make("select");
    select.setAttribute("aria-label", "Lọc bằng chứng so sánh");
    for (const [id, label] of [["all", "Tất cả bằng chứng"], ["added", "Mới được trích dẫn"], ["shared", "Tiếp tục xuất hiện"], ["absent", "Không có trong kết quả mới"], ["intermediate", "Chỉ ở lượt trung gian"]]) select.append(new Option(label, id));
    toolbar.append(make("h3", "Bằng chứng không trùng"), select);
    const list = make("div"), count = make("p", null, "hint"), more = make("button", "Xem thêm 25 nội dung", "secondary");
    more.type = "button";
    let limit = 25;
    function draw() {
      const rows = data.evidence.filter((e) => select.value === "all" || e.change === select.value);
      list.replaceChildren();
      for (const e of rows.slice(0, limit)) {
        const card = make("article", null, "topic-citation");
        card.append(make("span", `${e.source} · ${e.runs.length}/${data.rows.length} kết quả`, "topic-kind"), make("blockquote", e.quotes[0].quote));
        if (e.quotes.length > 1) card.append(make("p", `${e.quotes.length} đoạn trích cho cùng nội dung; đã gộp số đếm. Không suy thành số phiên bản nội dung.`, "hint"));
        if (e.roles.length > 1) card.append(make("p", "Được dùng ở cả vai trò bằng chứng và phản chứng; cần đối chiếu ngữ cảnh.", "hint"));
        const open = make("button", "Đối chiếu trích dẫn", "secondary");
        open.type = "button";
        open.onclick = () => window.inspectResearchFinding({ title: "Đối chiếu nội dung · " + e.source, evidence: e.quotes.filter((q) => q.roles.includes("evidence")), counterEvidence: e.quotes.filter((q) => q.roles.includes("counter")) });
        card.append(open);
        list.append(card);
      }
      count.textContent = `Hiển thị ${Math.min(limit, rows.length)}/${rows.length} nội dung`;
      more.hidden = limit >= rows.length;
    }
    select.onchange = () => {
      limit = 25;
      draw();
    };
    more.onclick = () => {
      limit += 25;
      draw();
    };
    evidence.append(toolbar, count, list, more);
    root.append(evidence);
    draw();
  }
})();
