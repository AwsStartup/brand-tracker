(() => {
  const host = $("crawl-import-tools"), preview = $("crawl-url-preview");
  let version = 0, importing = false;
  window.CrawlUrlImport = { busy: false };
  const names = { facebook: "Facebook", threads: "Threads", tiktok: "TikTok", youtube: "YouTube", reddit: "Reddit live", "reddit-archive": "Reddit archive", hackernews: "Hacker News" };
  const label = el("label", "Nhập từ file"), file = el("input");
  file.type = "file";
  file.id = "crawl-url-file";
  file.accept = ".txt,.xlsx";
  label.append(file);
  const actions = el("div", null, "audience-actions"), importButton = el("button", "Nhập danh sách", "secondary"), template = el("button", "Tải mẫu Excel", "secondary");
  importButton.id = "crawl-import-button";
  importButton.type = template.type = "button";
  actions.append(importButton, template);
  const hint = el("p", "TXT UTF-8: mỗi dòng một URL. Excel .xlsx: một sheet, A1 = URL, dữ liệu từ A2; dùng văn bản, không dùng công thức. Tối đa 1 MB / 50 URL. Thay các URL minh họa trong file mẫu trước khi nhập.", "hint");
  const notice = el("p", null, "hint");
  notice.setAttribute("role", "status");
  host.append(label, actions, hint, notice);
  const headers = async () => {
    const csrf = typeof businessCsrf === "function" ? await businessCsrf() : null;
    return { ...csrf ? { "X-CSRF-Token": csrf } : {}, ...key ? { "X-Api-Key": key } : {} };
  };
  async function result(response) {
    const value = await response.json().catch(() => null);
    if (!response.ok) throw Error(value?.title || value?.error || `Không đọc được file (HTTP ${response.status}).`);
    return value;
  }
  window.renderCrawlPreview = (data, mode = "batch") => {
    preview.replaceChildren();
    preview.append(el("h3", mode === "single" ? "Kiểm tra URL bài viết" : "Kiểm tra danh sách"), el("p", `${data.ready} sẵn sàng · ${data.duplicates} trùng · ${data.invalid} cần sửa`, "hint"));
    const list = el("ol", null, "crawl-preview-list");
    for (const row of data.rows) {
      const item = el("li", null, "crawl-preview-row " + row.state.toLowerCase());
      item.append(el("strong", `${row.row}. ${names[row.source] || "Chưa nhận diện"} · ${{ Ready: "Sẵn sàng", Duplicate: "Trùng", Invalid: "URL lỗi", Disabled: "Nguồn chưa bật" }[row.state] || row.state}`), el("span", row.url));
      if (row.message) item.append(el("small", row.message));
      list.append(item);
    }
    preview.append(list);
  };
  async function check() {
    const ticket = ++version, urls = batchUrls();
    if (!urls.length) throw Error("Nhập danh sách URL trước.");
    const data = await api("/api/crawl-import/preview", "POST", { urls });
    if (ticket === version) window.renderCrawlPreview(data);
  }
  $("crawl-preview-button").onclick = () => perform(async () => {
    $("crawl-source").value = "auto";
    updateSource();
    await check();
  });
  $("batch-urls").addEventListener("input", () => {
    version++;
    preview.replaceChildren();
    notice.textContent = "Danh sách đã thay đổi. Bấm Kiểm tra danh sách để cập nhật.";
  });
  importButton.onclick = () => perform(async () => {
    if (importing || SourceCollection.busy) return;
    const selected = file.files[0];
    if (!selected) throw Error("Chọn TXT hoặc Excel .xlsx trước.");
    const format = selected.name.split(".").at(-1).toLowerCase();
    if (!["txt", "xlsx"].includes(format)) throw Error("Chỉ nhận .txt và .xlsx; lưu .xls thành .xlsx trước.");
    if (selected.size > 1e6) throw Error("File tối đa 1 MB.");
    importing = true;
    window.CrawlUrlImport.busy = true;
    const ticket = ++version;
    importButton.disabled = true;
    notice.textContent = "Đang đọc file và nhận diện URL…";
    try {
      const data = await result(await fetch("/api/crawl-import/file?format=" + format, { method: "POST", headers: { ...await headers(), "Content-Type": "application/octet-stream" }, body: selected }));
      if (ticket !== version) return;
      const combined = [...batchUrls(), ...data.urls];
      if (combined.length > 50) throw Error("Danh sách sau khi nhập vượt 50 URL. Rút gọn danh sách hiện tại hoặc file trước.");
      $("batch-urls").value = combined.join("\n");
      $("crawl-source").value = "auto";
      updateSource();
      await check();
      notice.textContent = `Đã thêm ${data.urls.length} URL từ file. Kiểm tra danh sách rồi đưa vào hàng đợi.`;
    } catch (e) {
      notice.textContent = "Chưa nhập file. Danh sách hiện tại được giữ lại.";
      throw e;
    } finally {
      importing = false;
      window.CrawlUrlImport.busy = false;
      importButton.disabled = false;
    }
  });
  template.onclick = () => perform(async () => {
    const response = await fetch("/api/crawl-import/template", { headers: await headers() });
    if (!response.ok) throw Error("Không tải được file mẫu.");
    const url = URL.createObjectURL(await response.blob()), a = el("a");
    a.href = url;
    a.download = "brandtracker-urls.xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  });
})();
