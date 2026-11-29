let analysisTimer, activeAnalysis, analysisVersion = 0, discoveryVersion = 0;
Object.assign(friendlyErrors, {
  JevUnavailable: "Jev chưa có API key riêng. Cấu hình Jev hoặc tắt lớp phân loại Jev để dùng AI hiện tại.",
  JevLowConfidence: "Jev chưa đủ chắc chắn về góc nhìn người viết. Nội dung được giữ lại để xem xét.",
  JevHttp401: "API key TypeSafe chưa hợp lệ.",
  JevHttp403: "Tài khoản TypeSafe chưa có quyền truy cập model.",
  JevHttp429: "TypeSafe giới hạn tốc độ hoặc quota. Lượt phân tích đã dừng.",
  JevHttp529: "TypeSafe đang quá tải. Tiến độ đã được giữ lại; hãy thử lại sau.",
  JevTimeout: "TypeSafe hết thời gian chờ. Tiến độ đã hoàn thành được giữ lại.",
  JevTransportFailure: "Chưa kết nối được TypeSafe.",
  InvalidJevResponse: "Kết quả TypeSafe không đúng cấu trúc yêu cầu.",
  AnalysisUnavailable: "AI chưa được cấu hình. Điền provider, model và API key trong cấu hình server, rồi bật Intelligence:Enabled.",
  AnalysisConfigurationChanged: "Cấu hình AI đã thay đổi. Hãy tạo lượt phân tích mới.",
  ThreadUnavailable: "Thread không còn khả dụng hoặc đã hết hạn.",
  AnchorEvidenceRequired: "AI không trích dẫn đúng comment đang phân tích. Output đã bị loại.",
  ParentEvidenceRequired: "Reply ngắn thiếu bằng chứng từ parent. Output đã bị loại.",
  InvalidEvidence: "Trích dẫn AI không khớp nội dung nguồn. Output đã bị loại.",
  InvalidEvidenceReference: "AI chọn đoạn bằng chứng không tồn tại. Cần xem lại.",
  InsufficientContext: "Chưa đủ ngữ cảnh để diễn giải comment này.",
  UncertainStance: "Chưa xác định được thái độ của người viết. Cần xem lại.",
  InconsistentAnnotation: "Nhãn AI không nhất quán với bằng chứng. Cần xem lại.",
  UnsupportedInterpretation: "Bằng chứng chưa đủ để tạo diễn giải. Cần xem lại.",
  ExtractiveScopeTooLarge: "Nội dung dài hơn giới hạn trích xuất MVP (700 ký tự hoặc 6 đoạn). Cần xem lại.",
  EvidenceScopeTooLarge: "Ngữ cảnh có quá nhiều đoạn bằng chứng. Cần xem lại.",
  AnchorContextTruncated: "Nội dung vượt ngân sách ngữ cảnh. Chưa phân tích đủ; cần tăng ngân sách hoặc chia nội dung.",
  ClaimActMismatch: "Loại claim không phù hợp với hành vi hội thoại. Kết quả cần xem lại.",
  VectorScopeTooLarge: "Corpus vượt giới hạn 10.000 mentions. Hãy thu hẹp nguồn hoặc thời gian.",
  AiHttp401: "API key AI chưa hợp lệ.",
  AiHttp403: "Provider từ chối quyền truy cập model.",
  AiHttp429: "Provider giới hạn tốc độ hoặc quota. Lượt phân tích đã dừng.",
  AiTimeout: "Provider AI hết thời gian chờ. Dữ liệu đã hoàn thành được giữ lại."
});
function evidenceElement(e, postId) {
  const block = el("blockquote");
  block.append(el("p", e.quote));
  const link = el("button", "Xem ngữ cảnh →", "secondary");
  link.onclick = () => perform(() => openThread(postId, e.contentId));
  block.append(link, el("span", e.field === "title" ? " Trích từ tiêu đề gốc" : " Trích từ nội dung gốc", "hint"));
  if (e.permalink) block.append(document.createTextNode(" · "), sourceLink(e.permalink, "Nguồn ↗"));
  return block;
}
function problemElement(p) {
  const card = el("article", null, "problem-card");
  const labels = { Cost: "Chi phí", Performance: "Hiệu năng", Reliability: "Độ ổn định", Availability: "Khả năng tiếp cận", Privacy: "Quyền riêng tư", UX: "Trải nghiệm sử dụng", Safety: "An toàn", Workflow: "Quy trình", Other: "Khác", ReportsProblem: "Nêu vấn đề / nhu cầu", Agrees: "Đồng tình", Contradicts: "Phản biện", SuggestsSolution: "Đề xuất giải pháp", Asks: "Đặt câu hỏi", Unknown: "Chưa rõ", Negative: "Tiêu cực", Neutral: "Trung lập", Positive: "Tích cực", Mixed: "Nhiều cảm xúc", Need: "Nhu cầu", Solution: "Giải pháp", Impact: "Ảnh hưởng", Entity: "Đối tượng" };
  const meta = el("div", null, "meta");
  [p.source === "fixture" ? "Mô phỏng" : p.source, p.category, p.stance, p.sentiment].forEach((v) => meta.append(el("span", labels[v] || v)));
  meta.append(el("span", p.publishedUtc ? `Đăng ngày ${p.publishedUtc.slice(0, 10)}` : "Chưa rõ ngày đăng"));
  card.append(meta, el("h3", p.pain));
  const contextLabels = [
    p.topic,
    p.community,
    p.kind === "Post" ? "Bài viết" : p.kind === "Comment" ? "Bình luận / phản hồi" : null,
    p.contextComplete === false ? "Còn thiếu ngữ cảnh" : null
  ].filter(Boolean);
  if (contextLabels.length) card.append(el("p", contextLabels.join(" · "), "hint"));
  const attributes = [p.industry, p.audience, p.job].filter(Boolean);
  if (attributes.length) card.append(el("p", attributes.join(" · ")));
  card.append(el("p", p.textMode === "source-excerpt" ? "Thẻ hiển thị trích đoạn lời gốc; xem bằng chứng để đọc đầy đủ. Nhãn AI chưa được người đánh giá xác nhận." : "Trích dẫn đã đối chiếu với nội dung. Diễn giải AI chưa được người đánh giá xác nhận.", "hint"));
  if (p.evidence.length) card.append(evidenceElement(p.evidence[0], p.postId));
  if (p.evidence.length > 1) {
    const details = el("details");
    details.append(el("summary", `Xem thêm ${p.evidence.length - 1} trích dẫn`));
    p.evidence.slice(1).forEach((e) => details.append(evidenceElement(e, p.postId)));
    card.append(details);
  }
  for (const c of p.claims) {
    const details = el("details");
    details.append(el("summary", `${labels[c.kind] || c.kind}: ${c.text}`));
    c.evidence.forEach((e) => details.append(evidenceElement(e, p.postId)));
    card.append(details);
  }
  const inspect = el("button", "Xem bằng chứng", "inspect-problem secondary");
  inspect.type = "button";
  inspect.setAttribute("aria-expanded", "false");
  inspect.onclick = () => window.studioInspectProblem?.(p, card, inspect);
  card.append(inspect);
  return card;
}
async function loadIntelligence(id) {
  clearTimeout(analysisTimer);
  const version = ++analysisVersion;
  $("analysis-results").replaceChildren();
  $("analysis-metrics").replaceChildren();
  $("problem-graph").replaceChildren();
  $("graph-empty").hidden = false;
  $("graph-context").textContent = $("thread-title").textContent;
  $("analysis-status").textContent = "Đang kiểm tra phân tích…";
  $("ai-ready").textContent = sourceStatus?.intelligence?.configured ? `Trích xuất: ${sourceStatus.intelligence.provider} / ${sourceStatus.intelligence.model}. Phân loại: ${sourceStatus.intelligence.triageProvider || sourceStatus.intelligence.provider} / ${sourceStatus.intelligence.triageModel || sourceStatus.intelligence.model}. ${sourceStatus.intelligence.embeddingConfigured ? "Tìm theo ngữ nghĩa đã cấu hình." : "Chưa cấu hình tìm theo ngữ nghĩa; vẫn phân tích hội thoại được."}` : "Cấu hình AI chưa đầy đủ. Kiểm tra mô hình và khóa API OpenAI / Google Gemini / AWS Bedrock trong Trung tâm cấu hình AI.";
  $("analyze-thread").disabled = !sourceStatus?.intelligence?.configured;
  $("cancel-analysis").hidden = true;
  let data;
  try {
    data = await api("/api/threads/" + encodeURIComponent(id) + "/intelligence");
  } catch (error) {
    if (error.message !== "ThreadScopeTooLarge") throw error;
    data = { status: "ScopeLimited", problems: [], run: null };
  }
  const member = !!window.businessSession?.enabled && window.businessSession?.user?.role !== "Admin";
  $("ai-ready").hidden = member;
  $("analysis-metrics").hidden = member;
  if (currentThreadId !== id || version !== analysisVersion) return;
  window.loadCommentQuality?.(id);
  activeAnalysis = data.run?.id;
  $("analysis-status").textContent = data.status === "NotAnalyzed" ? "Thread chưa được phân tích." : data.status === "Obsolete" ? "Nội dung đã thay đổi hoặc hết hạn. Cần phân tích lại." : `${data.status} · ${data.problems.length} diễn giải vấn đề${data.run?.errorCode ? " · " + (friendlyErrors[data.run.errorCode] || data.run.errorCode) : ""}`;
  if (data.run) {
    for (const [label, value] of [
      ["Đã quan sát", data.run.observed],
      ["Đủ điều kiện", data.run.eligible],
      ["Trong budget", data.run.selected],
      ["Đã xử lý", data.run.processed],
      ["Tái sử dụng", data.run.reused || 0],
      ["Cần xem lại", data.run.rejected],
      ["Lượt gọi AI", data.run.providerCalls],
      ["Lượt embedding", data.run.embeddingCalls]
    ]) {
      const box = el("div", null, "metric");
      box.append(el("strong", value), el("span", label));
      $("analysis-metrics").append(box);
    }
    $("analysis-metrics").append(el("p", `Usage trích xuất: ${data.run.inputTokens} input / ${data.run.outputTokens} output tokens${data.run.usageIncomplete ? " · chưa đầy đủ" : ""}. Không gồm embedding.`, "hint"));
    if (data.run.reused) $("analysis-metrics").append(el("p", `${data.run.reused} đơn vị dùng lại kết quả có bằng chứng và ngữ cảnh còn khớp; không gọi lại AI hoặc embedding cho các đơn vị này. Kết luận toàn bài vẫn cần tổng hợp lại khi hội thoại thay đổi.`, "hint"));
  }
  data.problems.forEach((p) => $("analysis-results").append(problemElement(p)));
  if (!data.problems.length && data.status === "Complete") $("analysis-results").append(el("p", "Không tìm thấy vấn đề có trích dẫn hợp lệ trong phần đã phân tích."));
  const running = ["Queued", "Running"].includes(data.status);
  $("analyze-thread").disabled ||= running;
  $("cancel-analysis").hidden = member || !running;
  {
    const graph = await api("/api/threads/" + encodeURIComponent(id) + "/problem-graph");
    if (currentThreadId !== id || version !== analysisVersion) return;
    $("graph-empty").hidden = graph.nodes.length > 0;
    renderEvidenceGraph(graph, id);
  }
  if (running) analysisTimer = setTimeout(() => perform(() => loadIntelligence(id)), 3e3);
}
$("analyze-thread").onclick = () => perform(async () => {
  const id = currentThreadId;
  if (!id) return;
  $("analyze-thread").disabled = true;
  try {
    await api("/api/threads/" + encodeURIComponent(id) + "/analyses", "POST", { maxUnits: Number($("analysis-budget").value) });
    if (currentThreadId === id) await loadIntelligence(id);
  } catch (error) {
    if (currentThreadId === id) $("analyze-thread").disabled = !sourceStatus?.intelligence?.configured;
    throw error;
  }
});
$("cancel-analysis").onclick = () => perform(async () => {
  const id = currentThreadId;
  if (!activeAnalysis) return;
  await api("/api/analyses/" + activeAnalysis + "/cancel", "POST", {});
  if (currentThreadId === id) await loadIntelligence(id);
});
$("discovery-form").onsubmit = (e) => {
  e.preventDefault();
  if ($("discovery-submit").disabled) return;
  if (window.submitResearchQuestion) {
    perform(window.submitResearchQuestion);
    return;
  }
  perform(async () => {
    if (document.body.dataset.workspaceRoute !== "explore") showPage("explore");
    window.showInlineAnalysisResults?.(true);
    $("discovery-submit").disabled = true;
    $("discovery-submit").textContent = "Đang tìm…";
    try {
      const version = ++discoveryVersion;
      $("discovery-status").textContent = "Đang tìm trong bằng chứng đã phân tích…";
      setDiscoveryNetworkItems(null);
      ["found-count", "indexed-count", "vector-count"].forEach((id) => $(id).textContent = "—");
      $("discovery-overview").hidden = true;
      $("research-brief").hidden = true;
      $("evidence-selection").replaceChildren();
      $("discovery-results").replaceChildren(el("div", "Đang đối chiếu câu hỏi với các bằng chứng đã lưu…", "empty"));
      const result = await api("/api/discovery/search", "POST", {
        q: $("discovery-query").value,
        source: $("discovery-source").value || null,
        audienceId: $("discovery-audience").value || null,
        intent: $("discovery-intent").value || null,
        category: $("discovery-category").value || null,
        stance: $("discovery-stance").value || null,
        sentiment: $("discovery-sentiment").value || null,
        claimKind: $("discovery-claim").value || null,
        topic: $("discovery-topic").value.trim() || null,
        community: $("discovery-community").value.trim() || null,
        kind: $("discovery-kind").value || null,
        experience: $("discovery-experience").value || null,
        contextComplete: $("discovery-context").value === "" ? null : $("discovery-context").value === "true",
        from: $("discovery-from").value ? $("discovery-from").value + "T00:00:00Z" : null,
        to: $("discovery-to").value ? $("discovery-to").value + "T00:00:00Z" : null,
        limit: 10
      });
      if (version !== discoveryVersion) return;
      $("discovery-results").replaceChildren();
      const q = result.interpretedQuery;
      updateDiscoverySummary(result);
      setDiscoveryNetworkItems(result);
      renderResearchBrief(result.brief, result);
      const modes = { "hybrid-sql-exact-rrf": "Kết hợp từ khóa và ngữ nghĩa", "lexical-mentions": "Tìm theo từ khóa trong bằng chứng" };
      const reasons = { NoEmbeddingsInScope: "Phạm vi này chưa có dữ liệu ngữ nghĩa.", EmbeddingNotConfigured: "Tìm theo ngữ nghĩa chưa được cấu hình." };
      $("discovery-status").textContent = `${q.audience ? "Nhóm: " + q.audience.name + ". " : ""}${q.researchIntent ? "Góc nhìn: " + intentLabels[q.researchIntent] + ". " : ""}${modes[result.mode] || result.mode}. Có ${result.indexedMentions} đoạn phân tích trong phạm vi${q.from ? " · bằng chứng từ " + q.from.slice(0, 10) : ""}${q.toExclusive ? " đến trước " + q.toExclusive.slice(0, 10) : ""}.${result.degradedReason ? " " + (reasons[result.degradedReason] || friendlyErrors[result.degradedReason] || "Tạm thời chỉ tìm được theo từ khóa.") : ""}`;
      result.items.forEach((item) => $("discovery-results").append(problemElement(item.problem)));
      if (!result.items.length) $("discovery-results").append(el("div", "Chưa có bằng chứng phù hợp. Hãy phân tích các hội thoại liên quan hoặc điều chỉnh bộ lọc và khoảng thời gian.", "empty"));
    } catch (error) {
      $("discovery-status").textContent = "Chưa hoàn tất tìm kiếm. Bạn có thể thử lại.";
      $("discovery-results").replaceChildren(el("div", error.message, "empty"));
      throw error;
    } finally {
      $("discovery-submit").disabled = false;
      $("discovery-submit").textContent = "Tìm kiếm";
    }
  });
};
