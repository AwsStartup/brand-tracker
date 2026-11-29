(() => {
  const form = $("discovery-form"), panel = el("details", null, "live-research-options");
  form.classList.add("bt-collection-form");
  panel.append(el("summary", "Nâng cao · Tìm trực tiếp trên mạng xã hội"));
  const help = el("p", "Tìm bằng chức năng tìm kiếm của từng nền tảng, sau đó tải bài và bình luận. Có thể mất vài phút; một số nguồn cần phiên đăng nhập trên server.", "hint");
  const platforms = el("div", null, "live-platforms");
  const names = { facebook: "Facebook", threads: "Threads", tiktok: "TikTok", youtube: "YouTube", reddit: "Reddit" };
  const sortInputs = {}, timeInputs = {}, setupHints = {}, gateHints = {}, sortLabels = { relevance: "Liên quan · nền tảng xếp hạng", recent: "Mới nhất", top: "Top · điểm Reddit", popular: "Phổ biến · YouTube" };
  const timeLabels = { all: "Không giới hạn thời gian", hour: "Giờ gần đây", day: "Ngày gần đây", week: "Tuần gần đây", month: "Tháng gần đây", year: "Năm gần đây" };
  const platformIcons = {
    facebook: '<img src="/assets/media/svg/social-logos/facebook.svg" width="16" height="16" alt="" />',
    youtube: '<img src="/assets/media/svg/social-logos/youtube.svg" width="16" height="16" alt="" />',
    tiktok: '<span class="bt-plat-chip is-tt">TT</span>',
    threads: '<span class="bt-plat-chip is-th">@</span>',
    reddit: '<span class="bt-plat-chip is-rd">r/</span>'
  };
  for (const [id, name] of Object.entries(names)) {
    const choice = el("div", null, "live-platform-choice"), label = el("label", "d-flex align-items-center gap-1"), input = el("input");
    input.type = "checkbox";
    input.value = id;
    input.checked = true;
    label.className = "d-flex align-items-center gap-1";
    label.textContent = "";
    const ico = el("span", null, "bt-plat-ico d-inline-flex align-items-center justify-content-center flex-shrink-0");
    ico.setAttribute("aria-hidden", "true");
    ico.innerHTML = platformIcons[id] || "";
    label.append(input, ico, el("span", name));
    const sort = el("select");
    sort.id = "live-sort-" + id;
    sort.setAttribute("aria-label", "Thứ tự tìm trên " + name);
    sort.hidden = true;
    sortInputs[id] = sort;
    const time = el("select");
    time.id = "live-time-" + id;
    time.setAttribute("aria-label", "Thời gian bài đăng trên " + name);
    time.hidden = true;
    timeInputs[id] = time;
    const setup = el("small", null, "hint");
    setup.hidden = true;
    setupHints[id] = setup;
    const gateHint = SourceGateHint.create();
    gateHints[id] = gateHint;
    choice.append(label, sort, time, setup, gateHint.element);
    platforms.append(choice);
  }
  const controls = el("div", null, "live-options-row"), all = el("button", "Chọn tất cả", "secondary");
  all.type = "button";
  all.onclick = () => {
    platforms.querySelectorAll("input:not(:disabled)").forEach((i) => i.checked = true);
    updateComposer();
  };
  const modeLabel = el("label", "Cách thu thập"), mode = el("select", null, "form-select form-select-sm form-select-solid");
  mode.id = "live-collection-mode";
  for (const [value, text] of [["", "Tìm trên nền tảng"], ["public-web", "Tìm liên kết công khai"], ["urls", "Nhập URL bài viết"]]) mode.append(new Option(text, value));
  modeLabel.append(mode);
  const keywordLabel = el("label", "Từ khóa phụ"), keyword = el("input");
  keyword.id = "live-search-query";
  keyword.type = "text";
  keyword.maxLength = 650;
  keyword.placeholder = "Để trống: dùng ô Vấn đề";
  keywordLabel.append(keyword);
  const searchOptions = CollectionSearchOptions.create("live");
  const resultLabel = el("label", "Kết quả / kênh"), resultLimit = el("select");
  resultLimit.id = "live-result-limit";
  for (const value of [5, 10, 20]) {
    const option = el("option", String(value));
    option.value = value;
    option.selected = value === 10;
    resultLimit.append(option);
  }
  resultLabel.append(resultLimit);
  const countLabel = el("label", "Số bài tải / nguồn"), count = el("select");
  count.id = "live-post-limit";
  countLabel.append(count);
  function setPostChoices(max = 5) {
    const previous = Number(count.value) || 1;
    count.replaceChildren(...CollectionSearchOptions.postChoices(max).map(([value, text]) => new Option(text, String(value))));
    count.value = String(Math.min(previous, max));
  }
  setPostChoices();
  const aiLabel = el("label", null, "live-ai-option"), ai = el("input");
  ai.type = "checkbox";
  ai.id = "live-use-ai";
  aiLabel.append(ai, el("span", "Tổng hợp AI (+1 lượt)"));
  controls.append(all, countLabel, aiLabel);
  const extra = el("details");
  extra.append(el("summary", "Dán danh sách URL"));
  const urlLabel = el("label", null, "d-grid gap-1"), urlText = el("span", "URL bổ sung"), urls = el("textarea", null, "form-control form-control-solid");
  urls.id = "live-seed-urls";
  urls.rows = 3;
  urls.placeholder = "Mỗi dòng một URL bài viết công khai";
  urlLabel.append(urlText, urls);
  extra.append(urlLabel);
  const info = el("p", "1 lượt tìm trực tiếp · tối đa 50 bình luận/bài · không tìm được bài khả dụng sẽ hoàn lượt. Bật AI sẽ dùng thêm tối đa 1 lượt nghiên cứu.", "hint");
  info.hidden = true;
  const launch = el("button", "Tìm trực tiếp trên nền tảng", "primary");
  launch.type = "button";
  launch.id = "live-search-start";
  const launchTop = el("button", "Bắt đầu tìm kiếm", "primary");
  launchTop.type = "button";
  launchTop.id = "live-search-start-top";
  launchTop.disabled = true;
  const actionStatus = el("p", "Nhập tên thương hiệu", "hint");
  actionStatus.id = "live-search-status-top";
  launchTop.setAttribute("aria-describedby", actionStatus.id);
  launchTop.onclick = () => launch.click();
  const feedback = el("div", null, "live-search-feedback");
  feedback.hidden = true;
  const feedbackText = el("p", null, "hint");
  feedbackText.id = "live-search-feedback";
  feedbackText.tabIndex = -1;
  feedbackText.setAttribute("role", "status");
  const manual = el("button", "Tìm bằng tên thương hiệu", "secondary");
  manual.type = "button";
  manual.hidden = true;
  feedback.append(feedbackText, manual);
  launch.setAttribute("aria-describedby", feedbackText.id);
  controls.prepend(resultLabel);
  const composer = CollectionWorkspaceView.create();
  composer.slots.actions.append(actionStatus, launchTop);
  composer.slots.query.append(modeLabel, help, keywordLabel, searchOptions.host);
  composer.slots.sources.append(platforms);
  composer.slots.limits.append(controls);
  composer.slots.advanced.append(extra);
  composer.slots.footer.append(feedback, info, launch);
  panel.append(composer.element);
  form.append(panel);
  let identityLabel = "Nhập tên thương hiệu", identityPhase = "Manual", identityMessage = "", searchAvailable = false, checkingSources = true, sourceCapabilities = [], modeChosen = false;
  function enteredUrls() {
    return [...new Set(urls.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
  }
  function urlSource(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.port || value.length > 2048) return null;
      const host = url.hostname;
      if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(host)) return "youtube";
      if (["facebook.com", "www.facebook.com", "m.facebook.com"].includes(host)) return "facebook";
      if (["threads.com", "www.threads.com", "threads.net", "www.threads.net"].includes(host)) return "threads";
      if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) return "tiktok";
      if (["reddit.com", "www.reddit.com", "old.reddit.com", "redd.it"].includes(host)) return "reddit";
    } catch {
    }
    return null;
  }
  function applyCollectionMode() {
    const urlOnly = mode.value === "urls";
    const { publishedWindow, newestFirst, engagementPriority } = searchOptions.values();
    for (const p of sourceCapabilities) {
      const input = platforms.querySelector('input[value="' + p.id + '"]'), enabled = mode.value === "urls" ? p.fetchEnabled ?? p.enabled : mode.value === "public-web" ? p.publicSearchEnabled === true : p.enabled;
      const wasDisabled = input.disabled;
      input.disabled = urlOnly || !enabled;
      if (!enabled) input.checked = false;
      else if (wasDisabled) input.checked = true;
      sortInputs[p.id].disabled = !enabled || !!mode.value || newestFirst || !!engagementPriority || sortInputs[p.id].options.length < 2;
      timeInputs[p.id].disabled = !enabled || !!mode.value || !!publishedWindow || timeInputs[p.id].options.length < 2;
      sortInputs[p.id].hidden = newestFirst || !!engagementPriority || !!mode.value;
      timeInputs[p.id].hidden = !!publishedWindow || !!mode.value || timeInputs[p.id].options.length < 2;
      setupHints[p.id].textContent = mode.value === "urls" ? "Đọc trực tiếp URL" : mode.value === "public-web" ? "Chỉ mục công khai" : setupHints[p.id].dataset.nativeText || "";
    }
    searchAvailable = sourceCapabilities.some((p) => mode.value === "urls" ? p.fetchEnabled ?? p.enabled : mode.value === "public-web" ? p.publicSearchEnabled === true : p.enabled);
    keywordLabel.hidden = resultLabel.hidden = countLabel.hidden = all.hidden = searchOptions.host.hidden = urlOnly;
    composer.element.dataset.collectionMode = mode.value || "native";
    urlText.textContent = urlOnly ? "URL bài viết" : "URL bổ sung";
    const urlHost = urlOnly ? composer.slots.query : extra;
    if (urlLabel.parentElement !== urlHost) urlHost.append(urlLabel);
    help.textContent = urlOnly ? "Tối đa 10 URL HTTPS, mỗi nguồn tối đa 5 bài. Nền tảng được xác định từ URL." : mode.value === "public-web" ? "Tìm qua chỉ mục công khai. Bộ lọc ngày và ưu tiên áp dụng trên mẫu nhận được." : "Bộ lọc Ngày đăng và Ưu tiên tải áp dụng chung. Tùy chọn riêng từng nguồn xuất hiện khi chưa đặt bộ lọc tương ứng.";
  }
  function selectedPlatforms() {
    const selector = mode.value === "urls" ? "input:checked" : "input:checked:not(:disabled)";
    return [...platforms.querySelectorAll(selector)].map((input) => input.value);
  }
  function showFeedback(message, allowManual = false, focusMessage = false) {
    feedbackText.textContent = message;
    feedback.hidden = !message;
    manual.hidden = !allowManual;
    if (focusMessage) {
      feedback.scrollIntoView({ block: "nearest" });
      feedbackText.focus({ preventScroll: true });
    }
  }
  function updateComposer() {
    const urlOnly = mode.value === "urls", links = urlOnly ? enteredUrls() : [], urlSources = links.map(urlSource);
    const activeSources = new Set(sourceCapabilities.filter((p) => p.fetchEnabled ?? p.enabled).map((p) => p.id));
    const invalidUrl = urlSources.includes(null), unavailableUrl = urlSources.some((source) => source && !activeSources.has(source));
    const urlIssue = !links.length ? "Dán ít nhất một URL bài viết." : links.length > 10 ? "Nhập tối đa 10 URL trong một lượt." : invalidUrl ? "Dùng URL HTTPS của Facebook, Threads, TikTok, YouTube hoặc Reddit." : unavailableUrl ? "Có URL thuộc nguồn chưa khả dụng. Kiểm tra nguồn hoặc bỏ URL đó." : "";
    if (urlOnly) for (const input of platforms.querySelectorAll("input")) input.checked = activeSources.has(input.value) && urlSources.includes(input.value);
    const selected = selectedPlatforms().length;
    const focus = $("research-focus").value.trim(), question = $("discovery-query").value.trim();
    const statusLabel = identityPhase === "Loading" ? "Đang tải hồ sơ" : identityPhase === "Blocked" ? "Hồ sơ chưa sẵn sàng" : checkingSources ? "Đang kiểm tra nguồn" : !searchAvailable ? "Nguồn chưa sẵn sàng" : !focus ? "Nhập tên thương hiệu" : urlOnly && urlIssue ? "Kiểm tra URL" : !urlOnly && !question ? "Nhập câu hỏi thu thập" : !selected ? "Chọn nền tảng thu thập" : "Sẵn sàng";
    const ready = statusLabel === "Sẵn sàng";
    launch.disabled = busy || !ready;
    launchTop.disabled = launch.disabled;
    launch.textContent = mode.value === "urls" ? "Thu thập từ URL" : mode.value === "public-web" ? "Tìm liên kết công khai" : "Tìm trực tiếp trên nền tảng";
    launchTop.textContent = busy ? "Đang thu thập…" : urlOnly ? "Thu thập từ URL" : "Bắt đầu thu thập";
    actionStatus.textContent = (identityPhase === "Manual" ? focus || "Thu thập phản hồi" : identityLabel) + " · " + (busy ? "Đang xử lý" : statusLabel);
    composer.update({ platforms: selected, enteredUrls: urlOnly ? links.length : null, resultsPerPlatform: Number(resultLimit.value), postsPerPlatform: Number(count.value), identityLabel: identityPhase === "Manual" ? focus || "Chưa chọn" : identityLabel, statusLabel, ready, busy });
    if (!busy) showFeedback(identityPhase === "Blocked" || identityPhase === "Loading" ? identityMessage : checkingSources ? "Đang kiểm tra các nguồn tìm kiếm…" : !searchAvailable ? "Nguồn tìm kiếm chưa sẵn sàng. Chọn Cập nhật trạng thái nguồn để thử lại." : !focus ? "Nhập tên thương hiệu để bắt đầu thu thập." : urlOnly ? urlIssue : !question ? "Nhập câu hỏi thu thập để bắt đầu tìm kiếm." : !selected ? "Chọn ít nhất một nền tảng đang bật để tìm kiếm." : "", identityPhase === "Blocked" || identityPhase === "Loading");
  }
  panel.addEventListener("change", updateComposer);
  searchOptions.host.addEventListener("change", applyCollectionMode);
  form.addEventListener("input", updateComposer);
  const output = el("section", null, "live-research-output");
  output.hidden = true;
  $("discovery-results").after(output);
  const motionHost = el("div", null, "live-processing-host");
  output.before(motionHost);
  let motion = null;
  const notice = el("div", null, "live-collection-notice");
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  notice.hidden = true;
  output.before(notice);
  let timer = null, busy = false, current = null, signature = "", requestKey = "", configured = false, terminal = false, viewVersion = 0;
  let announcedRun = null, launchedRun = null, notification = null, pollFailures = 0;
  let pollSequence = 0;
  const actor = () => window.businessSession?.user?.id || "local";
  let viewActor = actor();
  const identity = CollectionIdentity.mount({ host: composer.slots.scope, focus: $("research-focus"), keyword, urls, onChange: (value, phase, message) => {
    identityLabel = value;
    identityPhase = phase;
    identityMessage = message;
    updateComposer();
  } });
  mode.addEventListener("change", () => {
    modeChosen = true;
    identity.setCollectionMode(mode.value || null);
    applyCollectionMode();
    updateComposer();
    if (mode.value === "urls") urls.focus();
  });
  manual.onclick = async () => {
    await identity.useManual();
    updateComposer();
    ($("discovery-query").value.trim() ? launch : $("discovery-query")).focus();
  };
  function createResultView() {
    return CollectionResultView.create({
      onCancel: async (id) => {
        await api("/api/research/live/" + id + "/cancel", "POST", {});
        if (viewActor === actor()) await poll();
      },
      onOpenThread: (id) => perform(() => openThread(id)),
      onOpenComment: (postId, id) => perform(() => openThread(postId, id))
    });
  }
  let resultView = createResultView();
  window.addEventListener("brandtracker:page", (ev) => {
    if (viewActor !== actor()) {
      viewActor = actor();
      viewVersion++;
      clearTimeout(timer);
      current = null;
      busy = false;
      signature = "";
      requestKey = "";
      configured = false;
      motion?.dispose();
      motion = null;
      resultView.dispose();
      resultView = createResultView();
      output.replaceChildren();
      output.hidden = true;
      launch.disabled = false;
      window.showInlineLiveResults?.(false);
      notice.hidden = true;
      notice.replaceChildren();
      notification?.remove();
      announcedRun = launchedRun = null;
      updateComposer();
    }
    if ((ev?.detail?.mode === "collect" || panel.open) && (!configured || Date.now() - capabilitiesLoadedAt >= 5e3)) {
      void capabilities(true);
    }
  });
  window.addEventListener("brandtracker:session-ready", () => {
    if (panel.open || document.body.dataset.workspaceMode === "collect") void capabilities(false);
  });
  const storageKey = () => "problemradar.live." + (window.businessSession?.user?.id || "local");
  const labels = { Stopped: "Đã dừng", Waiting: "Chờ", Searching: "Đang tìm trên nền tảng", Collecting: "Đang tải bài và bình luận", Collected: "Đã thu thập", Partial: "Đã thu thập một phần", Unavailable: "Chưa lưu được bài", Queued: "Đang chờ", Running: "Đang thực hiện", Complete: "Hoàn tất", NoResults: "Chưa lưu được bài nào", Failed: "Lượt thu thập gặp lỗi", Cancelled: "Đã dừng", Expired: "Kết quả hết hiệu lực" };
  const reasons = { BrandScopeRequired: "Lượt cũ thiếu đối tượng thương hiệu đã dừng và hoàn lượt thu thập.", NativeSearchPageUnavailable: "Trang tìm kiếm chưa khả dụng cho phiên này.", NativeSearchPlatformError: "Nền tảng báo lỗi khi tìm kiếm.", AiSynthesisRunning: "Đang tổng hợp AI từ các bài vừa thu thập.", NativeBrowserNotInstalled: "Server chưa cài trình duyệt tìm kiếm.", NativeSearchLoginRequired: "Nền tảng yêu cầu đăng nhập.", NativeSearchChallenge: "Nền tảng yêu cầu xác minh. Đã dừng.", NativeSearchAccessDenied: "Nền tảng từ chối truy cập.", NativeSearchTimeout: "Nền tảng phản hồi quá lâu.", NativeSearchUnavailable: "Chưa truy cập được tìm kiếm.", NativeSearchNoVisibleResults: "Chưa thấy kết quả bài viết trên trang tìm kiếm.", NoSupportedPostUrls: "Có kết quả nhưng URL chưa được bộ thu thập hỗ trợ.", SourceDisabled: "Nguồn chưa bật.", CommentBudget: "Đạt giới hạn 50 bình luận.", RequestBudget: "Đạt giới hạn lượt tải.", LiveResearchTimeLimit: "Đạt giới hạn thời gian.", LiveResearchInterrupted: "Lượt tìm bị gián đoạn; tạo lượt mới để tiếp tục.", AiSynthesisUnavailable: "AI chưa tổng hợp được; bằng chứng vẫn có bên dưới.", "AiUnavailable:402": "Đã có bằng chứng; không đủ lượt để tổng hợp AI." };
  Object.assign(reasons, { NativeSessionInvalid: "Phiên trên server không hợp lệ; quản trị viên cần tạo lại.", NativeSessionExpired: "Phiên đã hết hiệu lực; cần đăng nhập lại trên server.", NativeSessionHostMismatch: "URL nằm ngoài phạm vi phiên của nền tảng.", SearchRateLimited: "Nền tảng đang giới hạn lượt tìm kiếm." });
  const reason = (code) => reasons[code] || friendlyErrors[code] || code;
  Object.assign(reasons, SourceHealthModel.labels);
  Object.assign(reasons, { GatewaySampleLimit: "Đạt giới hạn mẫu; còn bình luận hoặc reply chưa thu thập.", GatewayRequestBudget: "Đã giữ dữ liệu lấy được trong giới hạn lượt tải.", GatewayCoverageUnverified: "Đã lưu dữ liệu quan sát; chưa xác minh đủ bình luận và reply.", SearchRequestBudget: "Nguồn đã dừng khi hết giới hạn lượt tìm." });
  Object.assign(reasons, {
    PublishedOutsideWindow: "Bài nằm ngoài khoảng ngày đăng đã chọn.",
    PublicationDateUnavailable: "Nguồn không cung cấp ngày đăng để đối chiếu.",
    CollectionPartial: "Đã lưu bài; phiên tải bình luận chưa hoàn tất.",
    YouTubeVideoUnavailable: "YouTube không trả nội dung video cho phiên này.",
    YouTubeLayoutChanged: "Chưa đọc được cấu trúc trang YouTube.",
    YouTubeCommentsUnavailable: "Đã đọc video; YouTube chưa trả bình luận.",
    PostMetadataOnly: "Đã lưu thông tin bài nguồn; chưa tải được bình luận.",
    FacebookLoginRequired: "Facebook yêu cầu đăng nhập để mở bài.",
    FacebookUrlUnresolved: "Chưa xác định được bài từ liên kết Facebook.",
    CollectedPostUnavailable: "Chưa lưu được bài vào không gian của bạn.",
    GatewayDiscoveryOnly: "Liên kết tìm được qua chỉ mục công khai."
  });
  window.collectionSourceReason = reason;
  function showNotice(text, tone, retry = false) {
    notice.className = "live-collection-notice alert alert-" + tone + " d-flex align-items-center flex-wrap gap-2";
    notice.hidden = false;
    const icon = el("i", null, "ki-duotone ki-information-5 fs-2");
    icon.setAttribute("aria-hidden", "true");
    icon.append(el("span", null, "path1"), el("span", null, "path2"));
    notice.replaceChildren(icon, el("span", text, "flex-grow-1"));
    if (retry) {
      const button = el("button", "Kiểm tra lại", "btn btn-sm btn-light");
      button.type = "button";
      button.onclick = () => void poll();
      notice.append(button);
    }
  }
  function notifyCompletion(result, text) {
    if (launchedRun !== result.id || announcedRun === result.id) return;
    announcedRun = result.id;
    if (document.body.dataset.workspaceRoute === "collect") return;
    notification?.remove();
    const alert = el("div", null, "bt-live-collection-notification alert alert-light-primary shadow d-flex flex-wrap align-items-center gap-2");
    alert.setAttribute("role", "status");
    const view = el("button", "Xem lượt thu thập", "btn btn-sm btn-primary");
    view.type = "button";
    const close = el("button", "Đóng", "btn btn-sm btn-light");
    close.type = "button";
    view.onclick = () => {
      alert.remove();
      window.openLiveResearchHistory(result.id);
    };
    close.onclick = () => alert.remove();
    alert.append(el("strong", text), view, close);
    document.body.append(alert);
    notification = alert;
  }
  function render(result) {
    const running = ["Queued", "Running"].includes(result.state);
    const progress = result.progress || [], found = progress.reduce((n, p) => n + (p.found || 0), 0), saved = progress.reduce((n, p) => n + (p.collected || 0), 0), urlOnly = result.collectionMode === "urls";
    const active = progress.find((p) => p.state === "Collecting");
    const outcome = result.state === "NoResults" ? urlOnly ? "Chưa lưu được bài từ URL đã nhập. Xem lý do ở từng nguồn." : found ? `Đã tìm thấy ${found} liên kết nhưng chưa lưu được bài nào. Xem lý do ở từng nguồn.` : "Chưa tìm thấy liên kết có thể thu thập." : ["Complete", "Partial"].includes(result.state) ? `Đã lưu ${saved} bài${result.state === "Partial" ? " · Một số nguồn tải chưa đầy đủ." : "."}` : labels[result.state] || result.state;
    const scope = CollectionSearchOptions.label(result.publishedWindow);
    if (running && (!motion || motion.disposed)) motion = window.ProcessingStudio?.create(motionHost, { kind: "live", title: "Đang nhận tiến độ từ các nền tảng" });
    if (motion) {
      const items = [];
      for (const p of progress) for (const hit of p.search?.hits || []) if (hit.title || hit.snippet) items.push({ id: hit.url, kind: "Post", source: names[p.source] || p.source, text: (hit.title || hit.snippet).slice(0, 240), state: p.collectedUrls?.includes(hit.url) ? "Collected" : "Discovered" });
      for (const e of result.evidence || []) for (const c of e.comments || []) if (c.body) items.push({ id: c.id, kind: "Comment", source: e.post.source, text: c.body.slice(0, 240), state: "Complete" });
      const title = !running ? labels[result.state] || result.state : result.errorCode === "AiSynthesisRunning" ? reasons.AiSynthesisRunning : active ? `${names[active.source] || active.source} · ${active.postFetched ? "Đang đọc bình luận" : "Đang tải bài"}` : progress.some((p) => p.state === "Searching") ? "Đang tìm liên kết trên các nguồn" : result.state === "Queued" ? "Đang chờ worker thu thập" : "Đang chuẩn bị tải dữ liệu";
      const summary = [
        `${found} ${urlOnly ? "URL đã nhập" : "liên kết tìm thấy"}`,
        `${saved} bài đã lưu`,
        active?.attempted ? `Liên kết ${active.attempted}/${active.attemptLimit}` : "",
        active?.postFetched ? `${active.observedComments || 0} bình luận đã đọc ở nguồn này` : "",
        active?.requests ? `${active.requests} lượt đọc nguồn` : "",
        scope
      ].filter(Boolean).join(" · ");
      motion.update({
        state: result.state,
        stage: running ? "live" : ["Complete", "Partial", "NoResults"].includes(result.state) ? "complete" : "failed",
        title,
        summary,
        items,
        startedUtc: result.createdUtc,
        finishedUtc: running ? void 0 : result.updatedUtc,
        resultLabel: running ? void 0 : labels[result.state]
      });
    }
    if (running) notice.hidden = true;
    else {
      const message = [outcome, result.usageRefunded ? "Đã hoàn lượt thu thập." : "", result.errorCode ? reason(result.errorCode) : ""].filter(Boolean).join(" ");
      showNotice(message, result.state === "Complete" ? "success" : result.state === "Failed" ? "danger" : "warning");
      notifyCompletion(result, outcome);
    }
    output.hidden = false;
    window.showInlineLiveResults?.(true);
    if (!resultView.element.isConnected) output.replaceChildren(resultView.element);
    resultView.update(CollectionResultModel.from(result, { names, labels, reason, timeLabels }));
    updateComposer();
    const discRes = $("discovery-results");
    if (result.answer) {
      window.renderResearchAnswer?.(result.answer);
      discRes?.classList.add("has-live-inline-answer");
    } else {
      discRes?.classList.remove("has-live-inline-answer");
    }
    window.dispatchEvent(new CustomEvent("brandtracker:live-result-rendered", { detail: { id: result.id, answer: result.answer || null } }));
  }
  async function poll() {
    clearTimeout(timer);
    if (!current || viewActor !== actor()) return;
    const ticket = viewVersion, capturedActor = actor(), sequence = ++pollSequence;
    try {
      const result = await api("/api/research/live/" + current);
      if (ticket !== viewVersion || capturedActor !== actor() || sequence !== pollSequence) return;
      pollFailures = 0;
      busy = ["Queued", "Running"].includes(result.state);
      render(result);
      launch.disabled = busy;
      updateComposer();
      if (busy) timer = setTimeout(poll, 2e3);
      else {
        terminal = true;
        $("discovery-status").textContent = labels[result.state] || result.state;
        launch.textContent = "Tạo lượt tìm trực tiếp mới";
      }
    } catch (e) {
      if (ticket !== viewVersion || capturedActor !== actor() || sequence !== pollSequence) return;
      showNotice(`Chưa cập nhật được tiến trình. ${e.message}`, "warning", true);
      if (busy && ++pollFailures <= 3) timer = setTimeout(poll, 4e3);
      else {
        busy = false;
        updateComposer();
      }
    }
  }
  let capabilitiesLoadedAt = 0;
  async function capabilities(force = false) {
    if (window.businessSession === void 0 && document.querySelector('script[src*="business.js"]')) return;
    if (window.businessSession?.enabled && !window.businessSession?.user) {
      checkingSources = false;
      searchAvailable = false;
      updateComposer();
      return;
    }
    if (configured && !force) return;
    checkingSources = true;
    updateComposer();
    try {
      const result = await api("/api/research/live/capabilities");
      configured = true;
      capabilitiesLoadedAt = Date.now();
      checkingSources = false;
      searchAvailable = result.enabled === true;
      const setupLabels = { ApiConfigured: "API sẵn sàng", ApiNotConfigured: "Chưa cấu hình API", Disabled: "Đang tắt", ScriptMissing: "Chưa sẵn sàng", NodeMissing: "Chưa sẵn sàng", RuntimeProbeMissing: "Cần cập nhật bộ tìm", BrowserMissing: "Chưa cài trình duyệt", BrowserLaunchFailed: "Lỗi trình duyệt", RuntimeProbeTimeout: "Quá hạn kiểm tra", SessionPresentUnverified: "Có phiên lưu", SessionMissing: "Chưa có phiên trên server", AnonymousUnverified: "Phiên ẩn danh" };
      setupLabels.GatewayConfiguredUnverified = "Nguồn dự phòng";
      sourceCapabilities = result.platforms;
      setPostChoices(Math.max(1, Math.min(5, Number(result.maxPostsPerPlatform) || 5)));
      for (const p of result.platforms) {
        const input = platforms.querySelector(`input[value="${p.id}"]`);
        if (input) {
          const wasDisabled = input.disabled;
          input.disabled = !p.enabled;
          if (!p.enabled) input.checked = false;
          else if (wasDisabled) input.checked = true;
          input.closest("label").title = p.enabled ? "" : "Nguồn chưa bật trên server";
        }
        const sort = sortInputs[p.id];
        if (sort) {
          const previous = sort.value, values = p.sorts || ["relevance"];
          sort.replaceChildren();
          for (const value of values) {
            const option = el("option", p.id === "threads" && value === "relevance" ? "Top · Threads" : sortLabels[value] || value);
            option.value = value;
            sort.append(option);
          }
          if (values.includes(previous)) sort.value = previous;
          sort.hidden = false;
        }
        const time = timeInputs[p.id];
        if (time) {
          const previous = time.value, values = p.timeRanges || ["all"];
          time.replaceChildren();
          for (const value of values) {
            const option = el("option", timeLabels[value] || value);
            option.value = value;
            time.append(option);
          }
          if (values.includes(previous)) time.value = previous;
          time.hidden = time.options.length < 2;
        }
        const setup = setupHints[p.id];
        if (setup && p.setup) {
          setup.textContent = setupLabels[p.setup] || p.setup;
          setup.dataset.nativeText = setup.textContent;
          setup.hidden = false;
        }
        gateHints[p.id]?.update(SourceHealthModel.gate(p.gate));
      }
      if (!modeChosen && sourceCapabilities.some((p) => p.publicSearchEnabled)) {
        mode.value = "public-web";
        modeChosen = true;
        identity.setCollectionMode("public-web");
      }
      applyCollectionMode();
      updateComposer();
      if (!searchAvailable) {
        launch.disabled = true;
        help.textContent = result.configured === true ? "Cách thu thập đã chọn chưa sẵn sàng. Cập nhật nguồn hoặc chọn đọc URL công khai." : "Thu thập trực tiếp chưa bật trên server.";
      }
    } catch (e) {
      checkingSources = false;
      searchAvailable = false;
      updateComposer();
      help.textContent = e.message;
      showFeedback(e.message);
    }
  }
  panel.addEventListener("toggle", () => {
    if (panel.open) capabilities();
  });
  const refreshSources = el("button", null, "secondary bt-icon-action-btn");
  refreshSources.type = "button";
  refreshSources.id = "live-source-status-refresh";
  refreshSources.setAttribute("aria-label", "Cập nhật trạng thái nguồn");
  refreshSources.title = "Cập nhật trạng thái nguồn";
  refreshSources.innerHTML = '<i class="ki-duotone ki-arrows-circle fs-4" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
  refreshSources.onclick = async () => {
    refreshSources.disabled = true;
    try {
      await capabilities(true);
    } finally {
      refreshSources.disabled = false;
    }
  };
  composer.slots.sources.prepend(refreshSources);
  launch.onclick = async () => {
    if (busy || launch.disabled) return;
    let selection;
    try {
      selection = identity.selection();
    } catch (error) {
      showFeedback(error.message, true, true);
      return;
    }
    const urlOnly = mode.value === "urls", focus = $("research-focus").value.trim();
    const q = $("discovery-query").value.trim() || (urlOnly && focus ? `Phản hồi về ${focus}` : "");
    const selected = selectedPlatforms();
    if (!q || !$("research-focus")?.value.trim() || !selected.length) {
      showFeedback("Nhập đối tượng thương hiệu, câu hỏi và chọn ít nhất một nền tảng đang bật.", false, true);
      return;
    }
    const request = { q, platforms: selected, sorts: Object.fromEntries(selected.map((id) => [id, !sortInputs[id].disabled ? sortInputs[id].value || "relevance" : "relevance"])), timeRanges: Object.fromEntries(selected.map((id) => [id, !timeInputs[id].disabled ? timeInputs[id].value || "all" : "all"])), synthesize: ai.checked, postsPerPlatform: Number(count.value), searchLimit: Number(resultLimit.value), searchQuery: keyword.value.trim() || null, seedUrls: urls.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean), focus: $("research-focus")?.value.trim() || null };
    if (mode.value) {
      request.collectionMode = mode.value;
      request.sorts = {};
      request.timeRanges = {};
    }
    if (urlOnly) {
      request.seedUrls = enteredUrls();
      request.searchQuery = null;
      request.postsPerPlatform = 1;
      request.searchLimit = 10;
    }
    if (mode.value !== "urls") Object.assign(request, searchOptions.values());
    if (selection) {
      delete request.focus;
      delete request.searchQuery;
      if (mode.value !== "urls") request.seedUrls = [];
      request.identity = selection;
    }
    const capturedActor = actor();
    viewActor = capturedActor;
    const next = JSON.stringify(request);
    if (signature !== next || !requestKey || terminal) {
      signature = next;
      requestKey = crypto.randomUUID();
    }
    terminal = false;
    viewVersion++;
    try {
      sessionStorage.setItem(storageKey() + ".request", JSON.stringify({ signature, requestKey }));
    } catch {
    }
    busy = true;
    pollFailures = 0;
    notice.hidden = true;
    launch.disabled = true;
    updateComposer();
    clearTimeout(timer);
    if (document.body.dataset.workspaceRoute !== "collect") showPage("collect");
    window.showInlineLiveResults?.(true);
    $("discovery-title").textContent = q;
    $("discovery-results").replaceChildren();
    $("discovery-results").classList.remove("has-live-inline-answer");
    $("discovery-overview").hidden = true;
    $("research-brief").hidden = true;
    window.setDiscoveryNetworkItems?.(null);
    motion?.dispose();
    motion = window.ProcessingStudio?.create(motionHost, { kind: "live", question: q, title: "Đang gửi yêu cầu tìm trực tiếp", focus: true });
    output.hidden = false;
    output.replaceChildren(el("p", "Đang tạo lượt tìm kiếm trực tiếp…", "hint"));
    try {
      const result = await api("/api/research/live", "POST", { ...request, requestKey });
      if (capturedActor !== actor()) return;
      current = result.id;
      launchedRun = current;
      try {
        sessionStorage.setItem(storageKey() + ".id", current);
      } catch {
      }
      await poll();
    } catch (e) {
      if (capturedActor !== actor()) return;
      busy = false;
      launch.disabled = false;
      updateComposer();
      motion?.finish({ failed: true, title: "Chưa tạo được lượt tìm" });
      output.replaceChildren(el("p", e.message, "comment-error"));
    }
  };
  window.openNativeResearch = () => {
    showPage("collect");
    panel.open = true;
    launch.focus();
  };
  window.openLiveResearchHistory = (id) => {
    if (current !== id) {
      motion?.dispose();
      motion = null;
    }
    current = id;
    viewVersion++;
    pollFailures = 0;
    notice.hidden = true;
    clearTimeout(timer);
    if (document.body.dataset.workspaceRoute !== "collect") showPage("collect");
    window.showInlineLiveResults?.(true);
    poll();
  };
  const resume = el("button", "Xem lượt tìm gần nhất", "secondary");
  resume.type = "button";
  resume.onclick = () => {
    let saved, id;
    try {
      id = sessionStorage.getItem(storageKey() + ".id");
      saved = JSON.parse(sessionStorage.getItem(storageKey() + ".request") || "null");
    } catch {
    }
    if (saved) {
      signature = saved.signature;
      requestKey = saved.requestKey;
    }
    if (!id) {
      showFeedback("Chưa có lượt tìm đã lưu trong tab này.");
      return;
    }
    window.openLiveResearchHistory(id);
  };
  composer.slots.footer.append(resume);
  const discInputRow = document.querySelector("#discovery-form .discovery-input");
  const scopeRow = document.querySelector("#discovery-form .research-scope");
  if (discInputRow && scopeRow && !document.getElementById("bt-collect-focal-hero")) {
    const focalHero = el("div", null, "bt-collect-focal-hero");
    focalHero.id = "bt-collect-focal-hero";
    const queryCol = el("div", null, "bt-collect-query-col");
    const queryLbl = el("label", "Vấn đề", "bt-collect-query-label bt-collect-only-bar");
    queryLbl.setAttribute("for", "discovery-query");
    form.insertBefore(focalHero, discInputRow);
    focalHero.appendChild(scopeRow);
    queryCol.appendChild(queryLbl);
    queryCol.appendChild(discInputRow);
    focalHero.appendChild(queryCol);
  }
  if (discInputRow && !document.getElementById("bt-collect-template-btn")) {
    const tplBtn = el("button", "Mẫu sẵn", "secondary bt-collect-only-bar flex-shrink-0");
    tplBtn.type = "button";
    tplBtn.id = "bt-collect-template-btn";
    discInputRow.appendChild(tplBtn);
    const dlg = el("dialog", null, "bt-auto-modal bt-collect-tpl-dialog");
    dlg.id = "bt-collect-templates-modal";
    dlg.setAttribute("aria-label", "Chọn mẫu vấn đề cần thu thập");
    const inner = el("div", null, "bt-auto-modal-box bt-collect-tpl-box");
    const mHead = el("div", null, "bt-collect-tpl-head");
    const mTitleWrap = el("div", null, "min-w-0");
    mTitleWrap.append(
      el("h3", "Chọn mẫu vấn đề", "fs-5 fw-bolder mb-1"),
      el("p", "Tự động gắn tên thương hiệu đang chọn vào câu hỏi.", "bt-collect-tpl-sub mb-0")
    );
    const mClose = el("button", "✕ Đóng", "bt-modal-close-btn");
    mClose.type = "button";
    mClose.onclick = () => dlg.close();
    mHead.append(mTitleWrap, mClose);
    const grid = el("div", null, "bt-collect-tpl-grid");
    const templates = [
      ["CHẤT LƯỢNG SẢN PHẨM", "Chất lượng sản phẩm & dịch vụ", "Khách hàng đang phản ánh vấn đề gì về chất lượng sản phẩm/dịch vụ của {brand} và cần cải thiện điểm nào?"],
      ["CSKH & BẢO HÀNH", "Chăm sóc khách hàng & bảo hành", "Người dùng phàn nàn gì về khâu hỗ trợ, bảo hành hoặc xử lý khiếu nại của {brand}?"],
      ["GIÁ & THANH TOÁN", "Giá bán, chi phí & thanh toán", "Khách hàng nhận xét thế nào về mức giá, chi phí phát sinh hoặc lỗi thanh toán của {brand}?"],
      ["KỸ THUẬT & SỰ CỐ", "Lỗi kỹ thuật & gián đoạn", "Người dùng gặp lỗi kỹ thuật, chập chờn hoặc sự cố vận hành nào khi sử dụng {brand}?"],
      ["GIAO NHẬN & MUA HÀNG", "Giao nhận & trải nghiệm mua hàng", "Khách hàng phản hồi gì về thời gian giao hàng, đóng gói hoặc quy trình đặt mua tại {brand}?"],
      ["UY TÍN & TRUYỀN THÔNG", "Uy tín thương hiệu & khủng hoảng", "Có thông tin tiêu cực, tranh cãi hoặc hiểu lầm nào đang lan truyền công khai về {brand}?"]
    ];
    for (const [badgeTxt, title, pattern] of templates) {
      const item = el("button", null, "bt-collect-tpl-card");
      item.type = "button";
      item.append(
        el("span", badgeTxt, "bt-collect-tpl-badge"),
        el("strong", title, "bt-collect-tpl-title"),
        el("span", pattern.replace("{brand}", "thương hiệu"), "bt-collect-tpl-desc")
      );
      item.onclick = () => {
        const brandName = $("research-focus")?.value.trim() || ($("collection-brand")?.selectedOptions?.[0]?.value ? $("collection-brand").selectedOptions[0].textContent.trim() : "") || "thương hiệu này";
        $("discovery-query").value = pattern.replace("{brand}", brandName);
        dlg.close();
        updateComposer();
        $("discovery-query").focus();
      };
      grid.appendChild(item);
    }
    inner.append(mHead, grid);
    dlg.appendChild(inner);
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) dlg.close();
    });
    document.body.appendChild(dlg);
    tplBtn.onclick = () => dlg.showModal();
  }
  form.addEventListener("submit", () => {
    viewVersion++;
    clearTimeout(timer);
    motion?.dispose();
    motion = null;
    notice.hidden = true;
    output.hidden = true;
    busy = false;
    updateComposer();
  });
  const more = el("button", "Tìm thêm trực tiếp trên mạng xã hội", "secondary live-search-more");
  more.type = "button";
  more.onclick = window.openNativeResearch;
  $("discovery-results").after(more);
})();
