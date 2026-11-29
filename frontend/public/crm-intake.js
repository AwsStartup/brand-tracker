(() => {
  "use strict";
  let active = null;
  const node = (tag, text = null, cls = null) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const actor = () => window.businessSession?.user?.id || null;
  async function request(path, method = "GET", payload) {
    const csrf = method !== "GET" && typeof businessCsrf === "function" ? await businessCsrf() : null;
    const response = await fetch(path, { method, headers: { "Content-Type": "application/json", ...csrf ? { "X-CSRF-Token": csrf } : {}, ...typeof key !== "undefined" && key ? { "X-Api-Key": key } : {} }, body: payload === void 0 ? void 0 : JSON.stringify(payload) });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = Error(body.title || body.error || "HTTP " + response.status);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  async function open(options) {
    active?.close();
    const owner = actor(), returnFocus = document.activeElement;
    const dialog = node("dialog", null, "crm-dialog crm-intake-dialog");
    dialog.id = "crm-intake-dialog";
    dialog.setAttribute("aria-labelledby", "crm-intake-title");
    const heading = node("h2", "Chuyển phản hồi thành vấn đề");
    heading.id = "crm-intake-title";
    const cancel = node("button", "Đóng", "crm-btn crm-btn-secondary");
    cancel.type = "button";
    const status = node("p");
    status.setAttribute("role", "status");
    const form = node("form"), target = node("select"), title = node("input"), description = node("textarea"), priority = node("select"), action = node("input"), notes = node("textarea"), due = node("input");
    title.maxLength = action.maxLength = 160;
    description.maxLength = 4e3;
    notes.maxLength = 2e3;
    due.type = "date";
    const duplicate = node("input"), gaps = node("input");
    duplicate.type = gaps.type = "checkbox";
    const sourceArea = node("div", null, "crm-intake-sources"), duplicateLabel = field("Phản hồi đã có ở vấn đề khác; tôi xác nhận liên kết thêm.", duplicate), gapsLabel = field("Tôi đã đọc và chấp nhận phần ngữ cảnh còn thiếu.", gaps);
    const submit = node("button", "Xác nhận chuyển", "crm-btn crm-btn-primary");
    submit.type = "submit";
    submit.disabled = true;
    const reload = node("button", "Xem trước lại", "crm-btn crm-btn-secondary");
    reload.type = "button";
    target.append(new Option("Tạo vấn đề mới", ""));
    [["Normal", "Bình thường"], ["Low", "Thấp"], ["High", "Cao"], ["Critical", "Khẩn cấp"]].forEach(([value, label]) => priority.append(new Option(label, value)));
    form.append(
      field("Chuyển vào", target),
      field("Tên vấn đề", title),
      field("Mô tả", description),
      field("Ưu tiên", priority),
      sourceArea,
      duplicateLabel,
      gapsLabel,
      field("Hành động đầu tiên (tùy chọn)", action),
      field("Ghi chú hành động", notes),
      field("Hạn hành động", due),
      status,
      reload,
      submit,
      cancel
    );
    dialog.append(heading, form);
    document.body.append(dialog);
    let preview = null, busy = false, requestVersion = 0, closed = false, receipt = null;
    const scope = () => !closed && owner && actor() === owner && (!options.scopeValid || options.scopeValid());
    const state = { close };
    active = state;
    function close() {
      if (closed) return;
      closed = true;
      requestVersion++;
      clearInterval(timer);
      dialog.close();
      dialog.remove();
      if (active === state) active = null;
      returnFocus?.isConnected && returnFocus.focus();
    }
    function field(label, input) {
      const n = node("label", null, "crm-intake-field");
      input.setAttribute("aria-label", label);
      n.append(node("span", label), input);
      return n;
    }
    function selection() {
      return { brandId: options.brandId, postId: options.postId, contentIds: [...options.contentIds], existingCaseId: target.value || null };
    }
    function controls() {
      const frozen = busy || !!receipt;
      for (const input of form.querySelectorAll("input,select,textarea")) input.disabled = frozen;
      title.disabled = description.disabled = priority.disabled = frozen || !!target.value;
      submit.disabled = busy || !preview || !scope();
      reload.disabled = busy || !!receipt;
      cancel.disabled = busy;
      title.required = !target.value;
    }
    async function load() {
      if (!scope()) return close();
      const version = ++requestVersion;
      preview = null;
      busy = true;
      status.textContent = "Đang kiểm tra nguồn và các vấn đề đã liên kết…";
      controls();
      try {
        const data = await request("/api/crm/intakes/preview", "POST", selection());
        if (!scope()) return close();
        if (version !== requestVersion) return;
        if (!data || typeof data.hash !== "string" || !Array.isArray(data.evidence) || !Array.isArray(data.duplicates)) throw Error("Dữ liệu xem trước chưa hợp lệ.");
        preview = data;
        sourceArea.replaceChildren();
        heading.textContent = "Chuyển phản hồi · " + data.brandName;
        for (const item of data.evidence) {
          const card = node("section");
          card.append(node("p", "Bản nguồn " + item.contentVersion + " · Lần duyệt " + item.reviewRevision), node("blockquote", item.quote));
          for (const parent of item.context || []) card.append(node("p", "Ngữ cảnh: " + parent.text));
          if (item.truncated) card.append(node("p", "Đang hiển thị một phần phản hồi."));
          if (item.contextIncomplete) card.append(node("p", "Thiếu một phần ngữ cảnh hội thoại."));
          sourceArea.append(card);
        }
        duplicate.checked = gaps.checked = false;
        duplicateLabel.hidden = !data.duplicates.some((x) => x.id !== target.value);
        gapsLabel.hidden = !data.evidence.some((x) => x.contextIncomplete);
        for (const candidate of data.duplicates) if (![...target.options].some((x) => x.value === candidate.id)) target.append(new Option(candidate.title + " · Đã liên kết " + candidate.matchingEvidence + " phản hồi", candidate.id));
        status.textContent = data.target ? "Ghép bằng chứng vào vấn đề đã chọn. Nội dung vấn đề giữ nguyên." : "Đọc nguồn, đặt tên vấn đề và xác nhận.";
      } catch (e) {
        if (scope() && version === requestVersion) status.textContent = e.message;
      } finally {
        if (scope() && version === requestVersion) {
          busy = false;
          controls();
        }
      }
    }
    target.addEventListener("change", load);
    reload.addEventListener("click", load);
    cancel.addEventListener("click", close);
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (!busy) close();
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy || !preview || !scope()) return;
      if (!duplicateLabel.hidden && !duplicate.checked) {
        status.textContent = "Chọn ghép vào vấn đề cũ hoặc xác nhận liên kết thêm.";
        return;
      }
      if (!gapsLabel.hidden && !gaps.checked) {
        status.textContent = "Cần xác nhận ngữ cảnh còn thiếu.";
        return;
      }
      if (!receipt) receipt = { id: crypto.randomUUID(), payload: {
        selection: selection(),
        previewHash: preview.hash,
        title: title.value,
        description: description.value,
        priority: priority.value,
        actionTitle: action.value,
        actionNotes: notes.value,
        actionDueDate: due.value || null,
        confirmDuplicate: duplicate.checked,
        confirmContextGaps: gaps.checked
      } };
      busy = true;
      status.textContent = "Đang lưu vấn đề và liên kết nguồn…";
      controls();
      try {
        const saved = await request("/api/crm/intakes/" + receipt.id, "PUT", receipt.payload);
        if (!scope()) return close();
        if (!saved?.caseId) throw Error("Chưa xác nhận được kết quả lưu.");
        const id = saved.caseId;
        close();
        window.showPage?.("crm");
        await window.BrandTrackerCrm?.openCase(id);
      } catch (error) {
        if (!scope()) return close();
        status.textContent = error.message + " Có thể gửi lại cùng lượt bằng nút xác nhận.";
        if (error.status === 401 || error.status === 403) return close();
        if (error.status && error.status < 500) {
          receipt = null;
          preview = null;
          sourceArea.replaceChildren();
          status.textContent = error.message + " Bấm “Xem trước lại” để cập nhật.";
        }
      } finally {
        busy = false;
        if (scope()) controls();
      }
    });
    const timer = setInterval(() => {
      if (!scope()) close();
    }, 200);
    dialog.showModal();
    await load();
    if (!scope()) return close();
    try {
      const cases = await request("/api/crm/cases?brandId=" + encodeURIComponent(options.brandId) + "&limit=100");
      if (!scope()) return close();
      for (const item of cases?.items || []) if (![...target.options].some((x) => x.value === item.id)) target.append(new Option(item.title, item.id));
    } catch {
    }
  }
  window.BrandTrackerCrmIntake = { open, close: () => active?.close() };
})();
