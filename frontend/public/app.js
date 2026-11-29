const $ = (id, ...rest) => typeof id === "string" && (rest.length === 0 || typeof rest[0] === "number" && Array.isArray(rest[1])) && !/^[.#\[<]/.test(id) ? document.getElementById(id) : window.jQuery ? window.jQuery(id, ...rest) : null;
if (typeof window !== "undefined" && window.jQuery) Object.assign($, window.jQuery);
let page = 1, key = "", runTimer, queueTimer, discoveryCursor = null, discoveryScope = "", currentThreadId;
let sourceStatus, searchVersion = 0;
const selectedSource = () => $("crawl-source").value;
const friendlyErrors = {
  GatewayDiscoveryOnly: "Kết quả tìm kiếm bổ sung; nội dung và bình luận cần được thu thập để đối chiếu.",
  GatewayQuotaExhausted: "Đã chạm ngưỡng bảo vệ hạn mức API Free Trial (95%); hệ thống đã tự chuyển sang cổng dự phòng để không phát sinh phí.",
  NativeSearchChallenge: "Nền tảng yêu cầu xác minh (CAPTCHA); hệ thống đã tự ngắt và đóng băng phiên an toàn để bảo vệ tài khoản.",
  NativeSearchLoginRequired: "Nền tảng yêu cầu đăng nhập; quản trị viên có thể cấu hình API Free Trial hoặc nhập phiên Cookie mới.",
  GatewayCommentsUnavailable: "Đã lưu thông tin bài; nguồn bổ sung chưa cung cấp bình luận.",
  GatewayCoverageUnverified: "Đã lưu phần dữ liệu nhận được; chưa xác nhận đủ hội thoại.",
  GatewayUnavailable: "Nguồn bổ sung hiện chưa khả dụng. Tiến độ đã được giữ.",
  GatewayCircuitOpen: "Nguồn bổ sung đang tạm nghỉ sau lỗi; có thể thử lại sau.",
  GatewayTransportFailure: "Chưa kết nối được nguồn bổ sung.",
  GatewayTimeout: "Nguồn bổ sung phản hồi quá thời gian chờ.",
  GatewayNotInstalled: "Nguồn bổ sung chưa sẵn sàng trên server.",
  GatewayInvalidPayload: "Dữ liệu từ nguồn bổ sung chưa hợp lệ; đã dừng nhập để kiểm tra.",
  GatewayPayloadTooLarge: "Phản hồi từ nguồn bổ sung vượt giới hạn xử lý.",
  GatewayUnsupportedScope: "Nguồn bổ sung chưa hỗ trợ bộ lọc hoặc thao tác đã chọn.",
  NativeSessionInvalid: "Phiên truy cập trên server không hợp lệ. Quản trị viên cần tạo lại phiên.",
  NativeSessionExpired: "Phiên truy cập đã hết hiệu lực. Quản trị viên cần đăng nhập lại trên nền tảng.",
  NativeSessionHostMismatch: "URL không thuộc phạm vi phiên của nền tảng; đã dừng tải.",
  SourceAccessDenied: "Nguồn từ chối truy cập. Job đã dừng và giữ tiến độ.",
  SourceRateLimited: "Nguồn yêu cầu giảm tốc độ. Tiến độ đã được lưu; hãy tiếp tục sau.",
  ArchivePostNotFound: "Chưa tìm thấy bài viết trong archive. Thử bài cũ hơn hoặc nguồn Reddit live.",
  ArchiveItemsMissing: "Một số comment chưa có trong archive; dữ liệu hiện có đã được lưu.",
  YouTubeCommentsUnavailable: "Chưa truy cập được comment: có thể bị tắt, cần consent hoặc trang đã thay đổi. Đã lưu thông tin video.",
  YouTubeLayoutChanged: "YouTube trả cấu trúc khác dự kiến; job dừng để tránh báo lấy đủ sai.",
  YouTubeVideoUnavailable: "Không truy cập được thông tin video công khai.",
  TikTokCommentsUnavailable: "TikTok chưa trả comment công khai: có thể bị giới hạn truy cập, video không khả dụng hoặc comment bị tắt. Đã giữ tiến độ; thử tiếp tục sau.",
  TikTokLayoutChanged: "Cấu trúc dữ liệu TikTok đã thay đổi. Job dừng để tránh báo hoàn tất sai.",
  TikTokCursorStalled: "Phân trang TikTok không tiến triển. Tiến độ đã lưu; có thể thử tiếp tục sau.",
  TikTokRepliesUnverified: "Đã tải phần nguồn trả về nhưng chưa xác định đủ các nhánh reply.",
  TikTokTreeTooLarge: "Cây comment TikTok vượt giới hạn xử lý an toàn.",
  ThreadsSessionUnavailable: "Chưa lấy được phiên truy cập Threads công khai. Hãy thử tiếp tục sau.",
  ThreadsCommentsUnavailable: "Threads chưa trả dữ liệu hội thoại công khai. Tiến độ đã được giữ.",
  ThreadsQueryFailed: "Threads báo lỗi truy vấn. Chưa thể xác nhận đủ dữ liệu.",
  ThreadsLayoutChanged: "Cấu trúc dữ liệu Threads đã thay đổi. Job dừng để tránh nhập sai dữ liệu.",
  ThreadsPostUnavailable: "Chưa xác nhận được bài Threads trong phản hồi nguồn.",
  ThreadsPaginationUnavailable: "Threads báo còn reply nhưng không cung cấp cursor hợp lệ. Đã lưu phần lấy được; chưa phải toàn bộ hội thoại.",
  ThreadsRepliesUnverified: "Đã lấy phần Threads trả về, nhưng chưa xác nhận đủ các nhánh reply.",
  ThreadsCursorStalled: "Phân trang Threads trả lại trang cũ. Job đã dừng và giữ tiến độ.",
  ThreadsTreeTooLarge: "Cây reply Threads vượt giới hạn xử lý an toàn.",
  FacebookPublicCoverageLimited: "Đã lấy phần bình luận Facebook công khai trả về. Nguồn có thể lọc bình luận; chưa xác nhận đầy đủ hội thoại.",
  FacebookRepliesUnverified: "Đã giữ bình luận lấy được; còn nhánh reply chưa xác nhận tải đủ.",
  FacebookQueryFailed: "Facebook từ chối truy vấn công khai hoặc giao thức đã thay đổi.",
  FacebookPostUnavailable: "Chưa xác nhận được bài Facebook công khai từ nguồn.",
  FacebookLayoutChanged: "Cấu trúc Facebook đã thay đổi; dừng để tránh nhập sai dữ liệu.",
  FacebookCursorStalled: "Phân trang Facebook không tiến triển. Đã giữ dữ liệu lấy được.",
  FacebookUrlUnresolved: "Chưa xác định được ID bài từ link Facebook. Thử link bài gốc có ID số.",
  FacebookUrlAmbiguous: "Facebook trả nhiều ID khác nhau; job dừng để tránh lấy nhầm bài.",
  FacebookLoginRequired: "Facebook yêu cầu đăng nhập để đọc link này. Chưa lấy được dữ liệu công khai.",
  FacebookRedirectRejected: "Link Facebook chuyển tới địa chỉ không được hỗ trợ.",
  FacebookRedirectLoop: "Link Facebook chuyển hướng lặp lại. Thử link bài gốc.",
  FacebookRedirectLimit: "Link Facebook chuyển hướng quá nhiều lần. Thử link bài gốc.",
  FacebookUrlResolutionUnavailable: "Chưa thể phân giải link Facebook trong job này.",
  SourceDisabled: "Nguồn chưa được bật trên server.",
  PublicJsonAccessDenied: "Reddit từ chối truy cập Public JSON (401/403). Job đã dừng; không tự chuyển host hoặc thử vượt chặn.",
  UnexpectedSourcePayload: "Nguồn không trả về JSON mong đợi. Phần chưa tải vẫn được giữ để kiểm tra hoặc tiếp tục.",
  SourceTransportFailure: "Không kết nối được nguồn hoặc kết nối hết thời gian chờ.",
  RedditAccessNotConfigured: "Chưa bật nguồn Reddit hoặc cấu hình chế độ truy cập chưa đủ."
};
const el = (tag, text = null, cls = null) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
async function api(path, method = "GET", body) {
  const csrf = !["GET", "HEAD"].includes(method) && typeof businessCsrf === "function" ? await businessCsrf() : null;
  const response = await fetch(path, { method, headers: { "Content-Type": "application/json", ...csrf ? { "X-CSRF-Token": csrf } : {}, ...key ? { "X-Api-Key": key } : {} }, body: body === void 0 ? void 0 : JSON.stringify(body) });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const reason = problem.title || problem.error;
    throw Error(friendlyErrors[reason] || reason || `HTTP ${response.status}`);
  }
  const data = response.status === 204 ? null : await response.json();
  window.BrandTrackerReactive?.invalidateForMutation(path, method);
  return data;
}
async function perform(work) {
  $("message").textContent = "";
  try {
    await work();
  } catch (e) {
    $("message").textContent = e.message;
  }
}
async function loadSourceStatus() {
  sourceStatus = await api("/api/status");
  $("status").textContent = `${sourceStatus.sources.filter((s) => s.enabled).length} nguồn đã bật · Tìm trong dữ liệu đã thu thập`;
  const semantic = sourceStatus.localSemantic;
  if (semantic) {
    const labels = {
      Ready: "Ngữ nghĩa cục bộ sẵn sàng",
      Disabled: "Ngữ nghĩa cục bộ chưa bật",
      Unauthorized: "Ngữ nghĩa cục bộ lỗi xác thực · dùng các đường tìm kiếm còn khả dụng",
      ModelMismatch: "Ngữ nghĩa cục bộ sai phiên bản · dùng các đường tìm kiếm còn khả dụng",
      Starting: "Ngữ nghĩa cục bộ đang khởi động · dùng các đường tìm kiếm còn khả dụng"
    };
    $("status").textContent += ` · ${labels[semantic.state] || "Ngữ nghĩa cục bộ chưa sẵn sàng · dùng các đường tìm kiếm còn khả dụng"}`;
    $("status").title = "Kiểm tra dịch vụ, không xác nhận toàn bộ kho đã được lập chỉ mục. " + (semantic.checkedUtc ? `Lần kiểm tra: ${new Date(semantic.checkedUtc).toLocaleString("vi-VN")}.` : "");
    $("status").closest(".connection")?.setAttribute("data-semantic", semantic.ready ? "ready" : semantic.configured ? "degraded" : "disabled");
  }
  updateSource();
}
Object.defineProperty(globalThis, "status", { value: loadSourceStatus, configurable: true, writable: true });
function updateSource() {
  const source = selectedSource();
  const enabled = source === "auto" ? sourceStatus?.sources.some((s) => s.enabled) : sourceStatus?.sources.find((s) => s.id === source)?.enabled;
  $("crawl-button").disabled = $("batch-button").disabled = !enabled || !!window.SourceCollection?.busy;
  $("discover-button").disabled = !enabled || !["reddit", "reddit-archive"].includes(source);
  $("discover-next").disabled = true;
  discoveryCursor = null;
  discoveryScope = "";
  $("discover-sort").disabled = $("discover-time").disabled = source !== "reddit";
  $("url").placeholder = source === "facebook" ? "https://www.facebook.com/page/posts/123456789/" : source === "threads" ? "https://www.threads.com/@username/post/…" : source === "tiktok" ? "https://www.tiktok.com/@username/video/…" : source === "hackernews" ? "https://news.ycombinator.com/item?id=…" : source === "youtube" ? "https://www.youtube.com/watch?v=…" : "https://www.reddit.com/comments/…/";
  $("crawl-help").textContent = source === "facebook" ? "Dán link bài công khai, kể cả bài trong group (/groups/…/posts/… hoặc /permalink/…). Link pfbid và /share/p/ được phân giải khi Facebook cho truy cập. Lấy comment, reply và tương tác trong ngân sách; dữ liệu chưa xác nhận đầy đủ được đánh dấu Partial. Dùng link từng bài, chưa quét toàn bộ group." : source === "threads" ? "Dán URL bài Threads công khai đầy đủ (.com hoặc .net). Giữ lời gốc, lượt thích và reply; lưu tiến độ theo ngân sách. Phiên công khai có thể không cung cấp đủ trang: dữ liệu thiếu sẽ được đánh dấu Partial. Tìm bài theo từ khóa tại Khám phá → Nâng cao → Tìm trực tiếp. Chưa đọc nội dung ảnh/video." : source === "tiktok" ? "Dán URL video TikTok công khai đầy đủ (không dùng link rút gọn). Tải comment và reply theo trang, giữ cây trả lời và lượt thích; có thể dừng/tiếp tục theo ngân sách. Phụ thuộc khả năng truy cập của TikTok, không đảm bảo lấy toàn bộ comment. Chưa đọc nội dung hình/âm thanh video." : source === "hackernews" ? "API chính thức, không cần OAuth · 1 lượt tải cho mỗi bài hoặc bình luận. Dừng theo ngân sách và có thể tiếp tục. Dùng URL bài viết, không dùng URL bình luận." : source === "reddit-archive" ? "Không cần OAuth · dữ liệu lịch sử từ Arctic Shift. Lưu riêng với Reddit live; Complete chỉ là đã xử lý phần nguồn trả về." : source === "youtube" ? "Không cần OAuth · dán URL video, Shorts hoặc livestream công khai. Comment được lấy theo thứ tự nguồn trả về; có thể thiếu reply." : "Reddit live · khả năng truy cập phụ thuộc nguồn. Nếu gặp 403, chọn Reddit archive để thu thập dữ liệu lịch sử.";
  if (sourceStatus?.contentStorage) {
    const storage = sourceStatus.contentStorage;
    $("crawl-help").textContent += " " + (storage.autoExpireContent ? `Tự xóa nội dung sau ${source === "reddit" ? storage.redditRetentionHours : storage.otherSourcesRetentionHours} giờ kể từ lần thu thập.` : "Lưu không thời hạn · không tự xóa bài viết, bình luận và reply do hết hạn.");
  }
  if (source === "auto") {
    $("url").placeholder = "Dán URL Facebook, Threads, TikTok, YouTube, Reddit…";
    $("crawl-help").textContent = "Tự nhận diện nền tảng từ URL. Danh sách và file có thể trộn nhiều nền tảng. Reddit ưu tiên live khi đã cấu hình, nếu chưa thì dùng archive. Kiểm tra URL không xác nhận bài còn công khai hoặc phiên truy cập còn hiệu lực.";
  }
}
$("crawl-source").onchange = updateSource;
function sourceLink(url, label) {
  const a = el("a", label);
  if (url && /^https:\/\/(www\.(reddit|youtube|tiktok|threads|facebook)\.com\/|news\.ycombinator\.com\/item\?id=[0-9]+$)/.test(url)) {
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}
function syncConversationUrlFromControls() {
  if (typeof history === "undefined" || typeof location === "undefined" || location.protocol === "file:") return;
  if (document.body.dataset.workspaceRoute !== "conversations") return;
  const qp = new URLSearchParams();
  if ($("query")?.value) qp.set("q", $("query").value);
  if ($("source")?.value) qp.set("source", $("source").value);
  if ($("kind")?.value) qp.set("kind", $("kind").value);
  if ($("community")?.value) qp.set("community", $("community").value);
  if ($("topic-filter")?.value) qp.set("topic", $("topic-filter").value);
  if ($("conversation-sort")?.value && $("conversation-sort").value !== "newest") qp.set("sort", $("conversation-sort").value);
  if (page > 1) qp.set("page", String(page));
  const nextUrl = "/conversations" + (qp.toString() ? "?" + qp.toString() : "");
  if (location.pathname + location.search !== nextUrl) {
    try {
      history.replaceState(history.state, "", nextUrl);
    } catch {
    }
  }
}
window.addEventListener("brandtracker:page", (e) => {
  if (e.detail?.route === "conversations" && typeof location !== "undefined" && location.search) {
    const qp = new URLSearchParams(location.search);
    let changed = false;
    for (const [param, id] of [["q", "query"], ["source", "source"], ["kind", "kind"], ["community", "community"], ["topic", "topic-filter"], ["sort", "conversation-sort"]]) {
      if (qp.has(param) && $(id) && $(id).value !== qp.get(param)) {
        $(id).value = qp.get(param);
        changed = true;
      }
    }
    const urlPage = Number(qp.get("page") || 1);
    if (Number.isInteger(urlPage) && urlPage >= 1 && urlPage !== page) {
      page = urlPage;
      changed = true;
    }
    if (changed) perform(search);
  }
});
async function search() {
  const version = ++searchVersion;
  syncConversationUrlFromControls();
  const resHost = $("results");
  if (resHost && !resHost.children.length && window.BrandTrackerSkeleton) {
    window.BrandTrackerSkeleton.mount(resHost, window.BrandTrackerSkeleton.conversationList(4));
  }
  const motion = document.body.dataset.workspaceRoute === "conversations" ? window.BrandTrackerMotion?.begin($("feedback-search-motion"), { title: "Đang tìm phản hồi", description: "Tìm trong bài viết và bình luận đã thu thập.", kind: "search" }) : null;
  const params = new URLSearchParams({ q: $("query").value, page: String(page), pageSize: "20", groupThreads: "true", sort: $("conversation-sort").value });
  for (const [field, id] of [["source", "source"], ["kind", "kind"], ["community", "community"], ["topic", "topic-filter"]]) if ($(id).value) params.set(field, $(id).value);
  try {
    const data = await api("/api/search?" + params);
    if (version !== searchVersion) return;
    window.BrandTrackerReactive?.markFresh("conversations");
    renderHomeRecent(data.items);
    renderConversationResults(data.items);
    $("result-count").textContent = `${data.total} bài viết`;
    $("prev").disabled = page <= 1;
    $("next").disabled = page * 20 >= data.total;
    $("page-label").textContent = `Trang ${page}`;
    motion?.finish({ state: "complete" });
    if (document.body.dataset.workspaceRoute === "conversations") {
      window.BrandTrackerMotion?.reveal(resHost);
      window.BrandTrackerSkeleton?.reveal(resHost);
    }
  } catch (e) {
    if (version === searchVersion) {
      resHost?.querySelector(".bt-skeleton-screen")?.remove();
      motion?.finish({ state: "error", title: "Chưa tải được kết quả" });
    }
    throw e;
  } finally {
    motion?.dispose();
  }
}
let threadOpenVersion = 0, threadReader;
async function openThread(id, focus = null) {
  const version = ++threadOpenVersion;
  currentThreadId = id;
  threadReader?.dispose();
  clearTimeout(analysisTimer);
  analysisVersion++;
  showPage("/threads/" + encodeURIComponent(id));
  $("thread-title").textContent = "Đang tải bài viết…";
  $("thread-body").textContent = "";
  window.ThreadEvidenceWorkspace?.begin(id);
  window.BrandTrackerQuickInsight?.onThreadOpen?.(id);
  $("thread-coverage").textContent = "";
  $("metrics").replaceChildren();
  const cmtHost = $("thread-comments");
  if (cmtHost && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(cmtHost, window.BrandTrackerSkeleton.threadDetail());
  else cmtHost?.replaceChildren();
  $("analysis-results").replaceChildren();
  $("analysis-status").textContent = "";
  const motion = window.BrandTrackerMotion?.begin($("thread-loading-motion"), { title: "Đang mở hội thoại", description: "Tải bài viết, bình luận và ngữ cảnh đã lưu.", kind: "reader" });
  try {
    const t = await ThreadReader.fetch(id, 0, focus === id ? null : focus);
    if (version !== threadOpenVersion || currentThreadId !== id) return;
    renderThreadOverview(t, id);
    window.ThreadEvidenceWorkspace?.overview(t);
    threadReader = ThreadReader.mount(cmtHost, id, t);
    window.BrandTrackerSkeleton?.reveal(cmtHost);
    motion?.finish({ state: "complete" });
    if (document.body.dataset.studioPage === "thread") {
      if (focus && focus !== id) await threadReader.focus(focus);
      else {
        $("thread-title").tabIndex = -1;
        $("thread-title").focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    }
    await loadIntelligence(id);
  } catch (e) {
    if (version === threadOpenVersion) motion?.finish({ state: "error", title: "Chưa mở được hội thoại" });
    throw e;
  } finally {
    motion?.dispose();
  }
}
async function trackRun(id) {
  clearTimeout(runTimer);
  if (window.CrawlRecovery) return window.CrawlRecovery.track(id);
  const r = await api("/api/runs/" + id);
  $("run").replaceChildren(el("p", `${r.state} · ${r.observedComments} comments · ${r.requestCount}/${r.maxRequests} requests · pending ${r.pending} · unresolved ${r.unresolved}${r.errorCode ? " · " + r.errorCode : ""}`));
  if (friendlyErrors[r.errorCode]) $("run").append(el("p", friendlyErrors[r.errorCode], "hint"));
  if (["Queued", "Running"].includes(r.state)) {
    const cancel = el("button", "Dừng", "secondary");
    cancel.onclick = () => perform(async () => {
      await api(`/api/runs/${id}/cancel`, "POST", {});
    });
    $("run").append(cancel);
    runTimer = setTimeout(() => perform(() => trackRun(id)), 2e3);
  } else {
    const view = el("button", "Mở thread", "secondary");
    view.onclick = () => perform(() => openThread(r.postId));
    $("run").append(view);
    if (["Partial", "Failed", "Cancelled"].includes(r.state)) {
      const resume = el("button", "Tiếp tục với budget hiện tại trên form", "secondary");
      resume.onclick = () => perform(async () => {
        await api(`/api/runs/${id}/resume`, "POST", { maxComments: Number($("max-comments").value), maxRequests: Number($("max-requests").value) });
        await trackRun(id);
      });
      $("run").append(resume);
    }
    await search();
  }
}
$("search-form").onsubmit = (e) => {
  e.preventDefault();
  page = 1;
  perform(search);
};
$("prev").onclick = () => {
  page--;
  perform(search);
};
$("next").onclick = () => {
  page++;
  perform(search);
};
$("demo").onclick = () => perform(async () => {
  const d = await api("/api/demo/seed", "POST", {});
  page = 1;
  $("query").value = "";
  $("source").value = "fixture";
  await search();
  await openThread(d.postId);
});
$("crawl-form").onsubmit = (e) => {
  e.preventDefault();
  perform(() => SourceCollection.submit("single"));
};
async function importFile(save) {
  const file = $("import-file").files[0];
  if (!file) throw Error("Chọn file NDJSON trước.");
  if (file.size > 5e6) throw Error("File tối đa 5 MB.");
  const result = await api("/api/imports/legacy" + (save ? "" : "/preview"), "POST", { ndjson: await file.text(), rightsConfirmed: $("rights").checked });
  $("import-result").textContent = JSON.stringify(result, null, 2);
  if (save) {
    page = 1;
    await search();
  }
}
$("import-preview").onclick = () => perform(() => importFile(false));
$("import-save").onclick = () => perform(() => importFile(true));
$("close-thread").onclick = () => {
  clearTimeout(analysisTimer);
  currentThreadId = null;
  showPage(returnPage === "thread" ? "conversations" : returnPage);
};
$("connect").onclick = () => perform(async () => {
  key = $("api-key").value;
  await loadSourceStatus();
  await search();
  await refreshRuns();
  await loadResearch();
  await loadSchedules();
});
function batchUrls() {
  return $("batch-urls").value.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));
}
$("batch-button").onclick = () => perform(() => SourceCollection.submit("batch"));
async function discover(next) {
  const scope = JSON.stringify([$("discover-community").value.trim(), $("discover-sort").value, $("discover-time").value]);
  const [subreddit, sort, time] = JSON.parse(scope);
  const params = new URLSearchParams({ subreddit, sort, time, limit: "25" });
  if (next && discoveryCursor && scope === discoveryScope) params.set("after", discoveryCursor);
  const archive = selectedSource() === "reddit-archive";
  if (archive && params.has("after")) {
    params.set("before", params.get("after"));
    params.delete("after");
  }
  const data = await api((archive ? "/api/archive/discover?" : "/api/reddit/discover?") + params);
  const urls = [.../* @__PURE__ */ new Set([...batchUrls(), ...data.posts.map((p) => p.url)])];
  if (urls.length > 50) throw Error("Danh sách sẽ vượt 50 URL. Gửi hoặc sửa danh sách hiện tại trước khi lấy thêm.");
  $("batch-urls").value = urls.join("\n");
  discoveryCursor = data.after;
  discoveryScope = scope;
  $("discover-next").disabled = !data.after;
  $("discover-result").textContent = `${data.posts.length} bài từ ${selectedSource()} · ${data.requestsUsed} requests · ${urls.length} URL trong danh sách. Bấm đưa vào hàng đợi để tải comment/reply.`;
}
$("discover-button").onclick = () => perform(() => discover(false));
$("discover-next").onclick = () => perform(() => discover(true));
async function refreshRuns() {
  clearTimeout(queueTimer);
  const runs = await api("/api/runs");
  if (window.CrawlRecovery) {
    window.CrawlRecovery.render(runs);
    return;
  }
  $("run-list").replaceChildren();
  if (!runs.length) $("run-list").append(el("p", "Chưa có job thu thập.", "hint"));
  for (const r of runs) {
    const row = el("div", null, "queue-row");
    row.append(el("span", `${r.source} · ${r.postExternalId} · ${r.state} · ${r.observedComments} comments`, "hint"));
    const view = el("button", "Chi tiết", "secondary");
    view.onclick = () => perform(() => trackRun(r.id));
    row.append(view);
    $("run-list").append(row);
  }
  if (runs.some((r) => ["Queued", "Running"].includes(r.state))) queueTimer = setTimeout(() => perform(refreshRuns), 5e3);
}
$("refresh-runs").onclick = () => perform(refreshRuns);
$("export-thread").onclick = () => perform(async () => {
  if (!currentThreadId) return;
  const response = await fetch("/api/threads/" + encodeURIComponent(currentThreadId) + "/export", { headers: key ? { "X-Api-Key": key } : {} });
  if (!response.ok) throw Error(`Không tải được hội thoại: HTTP ${response.status}`);
  const url = URL.createObjectURL(await response.blob()), link = el("a");
  link.href = url;
  link.download = "thread-" + currentThreadId.replace(":", "_") + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
});
