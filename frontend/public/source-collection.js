window.SourceCollection = {
  busy: false,
  attempts: /* @__PURE__ */ new Map(),
  async submit(mode) {
    if (this.busy || window.CrawlUrlImport?.busy) return;
    const source = selectedSource();
    if (!sourceStatus?.sources.some((s) => (source === "auto" || s.id === source) && s.enabled)) throw Error("Nguồn chưa được bật trên server.");
    const body = {
      source,
      urls: mode === "single" ? [$("url").value.trim()] : batchUrls(),
      topic: $("topic").value.trim() || null,
      maxComments: Number($("max-comments").value),
      maxRequests: Number($("max-requests").value)
    };
    if (!body.urls.length || body.urls.length > 50 || body.urls.some((url) => !url)) throw Error("Nhập từ 1 đến 50 URL bài viết.");
    if (!Number.isInteger(body.maxComments) || body.maxComments < 1 || body.maxComments > 5e3) throw Error("Giới hạn bình luận phải là số nguyên từ 1 đến 5.000.");
    if (!Number.isInteger(body.maxRequests) || body.maxRequests < 1 || body.maxRequests > 500) throw Error("Giới hạn lượt tải phải là số nguyên từ 1 đến 500.");
    if (body.topic?.length > 250) throw Error("Chủ đề tối đa 250 ký tự.");
    const signature = JSON.stringify(body);
    let attempt = this.attempts.get(mode);
    if (attempt?.signature !== signature) {
      attempt = { signature, key: crypto.randomUUID() };
      this.attempts.set(mode, attempt);
    }
    const target = $(mode === "single" ? "run" : "batch-result");
    const controls = ["crawl-source", "url", "batch-urls", "topic", "max-comments", "max-requests", "crawl-button", "batch-button", "discover-button", "discover-next", "crawl-url-file", "crawl-import-button", "crawl-preview-button"].map($).filter(Boolean);
    const disabled = controls.map((control) => control.disabled);
    this.busy = true;
    controls.forEach((control) => control.disabled = true);
    target.setAttribute("aria-busy", "true");
    target.setAttribute("role", "status");
    target.textContent = "Đang gửi yêu cầu thu thập…";
    let result, submitted = false;
    try {
      const csrf = typeof businessCsrf === "function" ? await businessCsrf() : null;
      if (source === "auto") {
        const preview = await api("/api/crawl-import/preview", "POST", body);
        window.renderCrawlPreview?.(preview, mode);
        if (preview.invalid) throw Error("Sửa các dòng URL lỗi hoặc nguồn chưa bật trong danh sách kiểm tra.");
      }
      submitted = true;
      const response = await fetch(source === "auto" ? "/api/crawl-import/submit" : `/api/sources/${source}/threads/batch`, { method: "POST", headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": attempt.key,
        ...csrf ? { "X-CSRF-Token": csrf } : {},
        ...key ? { "X-Api-Key": key } : {}
      }, body: signature });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const reason = data?.title || data?.error;
        throw Error(friendlyErrors[reason] || reason || `Không gửi được yêu cầu (HTTP ${response.status}).`);
      }
      if (!data || !Array.isArray(data.runIds) || !data.runIds.length || !Number.isInteger(data.submitted) || data.submitted < 1)
        throw Error("Chưa đọc được xác nhận của server. Thử lại với cùng dữ liệu để kiểm tra yêu cầu đã gửi.");
      result = data;
      this.attempts.delete(mode);
      target.textContent = `${data.submitted} hội thoại đã vào hàng đợi${data.duplicatesRemoved ? " · bỏ " + data.duplicatesRemoved + " URL trùng" : ""}${data.replayed ? " · khôi phục yêu cầu đã gửi" : ""}.`;
      try {
        if (mode === "single") {
          if (source !== "auto") $("source").value = source;
          page = 1;
        }
        await refreshRuns();
        if (mode === "single") await trackRun(result.runIds[0]);
      } catch {
        target.textContent = "Đã đưa " + result.submitted + " hội thoại vào hàng đợi. Chưa tải được tiến độ; bấm “Cập nhật” ở hàng đợi để xem.";
      }
    } catch (e) {
      target.textContent = submitted ? "Chưa xác nhận được yêu cầu. Thử lại cùng dữ liệu sẽ dùng lại khóa chống tạo lượt thu thập trùng." : "Chưa gửi yêu cầu thu thập. Kiểm tra thông báo lỗi và danh sách URL.";
      throw e;
    } finally {
      this.busy = false;
      controls.forEach((control, index) => control.disabled = disabled[index]);
      target.removeAttribute("aria-busy");
      updateSource();
    }
    return result;
  }
};
