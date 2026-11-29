let audienceDraft = [], researchLoadVersion = 0;
const intentLabels = { pain: "Khó khăn được nêu", needs: "Nhu cầu", solutions: "Giải pháp được nhắc", counterexamples: "Ý kiến phản biện", questions: "Câu hỏi", entities: "Sản phẩm / đối tượng" };
friendlyErrors.AudienceNotFound = "Nhóm nghiên cứu không còn tồn tại. Hãy chọn lại nhóm hoặc bỏ bộ lọc nhóm.";
function renderAudienceDraft() {
  const area = $("audience-draft");
  area.replaceChildren();
  for (const member of audienceDraft) {
    const button = el("button", `${member.source} · ${member.community} ×`, "secondary");
    button.type = "button";
    button.setAttribute("aria-label", `Bỏ ${member.source} · ${member.community} khỏi nhóm đang tạo`);
    button.onclick = () => {
      audienceDraft = audienceDraft.filter((m) => m !== member);
      renderAudienceDraft();
    };
    area.append(button);
  }
  $("audience-draft-count").textContent = `${audienceDraft.length}/30 cộng đồng đã chọn`;
}
function addAudienceMember(source, community) {
  community = community.trim();
  if (!community || community.length > 128 || /[\u0000-\u001f\u007f]/.test(community)) throw Error("Điền tên cộng đồng hoặc mã kênh hợp lệ, tối đa 128 ký tự.");
  if (audienceDraft.some((m) => m.source === source && (source === "youtube" ? m.community === community : m.community.toLowerCase() === community.toLowerCase()))) return;
  if (audienceDraft.length >= 30) throw Error("Mỗi nhóm chứa tối đa 30 cộng đồng.");
  audienceDraft.push({ source, community });
  renderAudienceDraft();
}
async function loadResearch() {
  const version = ++researchLoadVersion;
  const [audiences, catalog] = await Promise.all([api("/api/research/audiences"), api("/api/research/communities")]);
  if (version !== researchLoadVersion) return;
  const select = $("discovery-audience"), selected = select.value;
  select.replaceChildren(new Option("Tất cả cộng đồng", ""));
  audiences.forEach((a) => select.append(new Option(a.name, a.id)));
  if (selected && !audiences.some((a) => a.id === selected)) select.append(new Option("Nhóm không còn tồn tại — chọn lại", selected));
  select.value = selected;
  const savedBadge = $("bt-aud-stat-saved");
  if (savedBadge) savedBadge.textContent = `${audiences.length} nhóm đã lưu`;
  const catalogBadge = $("bt-aud-stat-catalog");
  if (catalogBadge) catalogBadge.textContent = `${catalog.items.length} cộng đồng trong kho`;
  const list = $("audience-list");
  list.replaceChildren();
  for (const a of audiences) {
    const card = el("article", null, "audience-card");
    const head = el("div", null, "d-flex align-items-center justify-content-between gap-2 mb-2");
    head.append(el("h3", a.name, "fs-6 fw-bolder mb-0 text-break"), el("span", `${a.members.length} kênh`, "badge badge-light-primary fw-bold flex-shrink-0"));
    card.append(head);
    const members = el("div", null, "tags");
    a.members.forEach((m) => members.append(el("span", `${m.source} · ${m.community}`, "tag")));
    const actions = el("div", null, "audience-actions"), use = el("button", "Nghiên cứu nhóm này →");
    use.onclick = () => {
      select.value = a.id;
      showPage("explore");
      $("discovery-query").focus();
    };
    const remove = el("button", "Xóa nhóm", "secondary");
    remove.setAttribute("aria-label", `Xóa nhóm ${a.name}`);
    remove.onclick = () => perform(async () => {
      remove.disabled = true;
      try {
        await api("/api/research/audiences/" + a.id, "DELETE");
        await loadResearch();
        $("audience-status").textContent = "Đã xóa cấu hình nhóm. Hội thoại đã thu thập vẫn được giữ.";
      } finally {
        remove.disabled = false;
      }
    });
    actions.append(use);
    if (!window.businessSession?.enabled || window.businessSession?.user?.role === "Admin") actions.append(remove);
    card.append(members, actions);
    list.append(card);
  }
  if (!audiences.length) list.append(el("p", "Chưa có nhóm. Chọn vài cộng đồng có cùng nhóm người dùng bên trái để bắt đầu.", "text-muted fs-7 mb-0 py-4 text-center"));
  const communities = $("research-communities");
  communities.replaceChildren();
  const filterVal = ($("bt-community-filter")?.value || "").trim().toLocaleLowerCase("vi-VN");
  for (const m of catalog.items) {
    const b = el("button", null, "community-choice");
    b.type = "button";
    b.dataset.searchText = `${m.source} ${m.community}`.toLocaleLowerCase("vi-VN");
    if (filterVal && !b.dataset.searchText.includes(filterVal)) b.hidden = true;
    b.append(el("strong", m.community), el("span", `${m.source} · ${m.observedPosts} bài đã lưu`, "hint"), el("span", "+", "community-plus"));
    b.setAttribute("aria-label", `Thêm ${m.source} · ${m.community}`);
    b.onclick = () => perform(async () => addAudienceMember(m.source, m.community));
    communities.append(b);
    b.disabled = !!window.businessSession?.enabled && window.businessSession?.user?.role !== "Admin";
  }
  if (!catalog.items.length) communities.append(el("p", "Chưa có cộng đồng trong dữ liệu hiện tại. Bạn vẫn có thể nhập tên ở biểu mẫu trên.", "text-muted fs-8 mb-0"));
  $("research-catalog-note").textContent = `Số bài đang còn hạn trong dữ liệu đã thu thập; chưa phản ánh toàn bộ bài của cộng đồng.${catalog.truncated ? " Hiển thị 200 cộng đồng nhiều bài nhất." : ""}`;
}
if ($("bt-community-filter")) {
  $("bt-community-filter").addEventListener("input", (event) => {
    const q = event.target.value.trim().toLocaleLowerCase("vi-VN");
    document.querySelectorAll("#research-communities .community-choice").forEach((btn) => {
      btn.hidden = Boolean(q && !(btn.dataset.searchText || "").includes(q));
    });
  });
}
$("audience-add").onclick = () => perform(async () => {
  addAudienceMember($("audience-source").value, $("audience-community").value);
  $("audience-community").value = "";
});
$("audience-form").onsubmit = (event) => {
  event.preventDefault();
  if ($("audience-save").disabled) return;
  perform(async () => {
    if (!audienceDraft.length) throw Error("Thêm ít nhất một cộng đồng vào nhóm.");
    $("audience-save").disabled = true;
    try {
      const a = await api("/api/research/audiences", "POST", { name: $("audience-name").value, members: audienceDraft });
      audienceDraft = [];
      renderAudienceDraft();
      $("audience-name").value = "";
      await loadResearch();
      $("discovery-audience").value = a.id;
      $("audience-status").textContent = `Đã lưu “${a.name}”. Chọn “Nghiên cứu nhóm này” để tìm bằng chứng.`;
    } finally {
      $("audience-save").disabled = false;
    }
  });
};
$("research-refresh").onclick = () => perform(loadResearch);
renderAudienceDraft();
function renderResearchBrief(brief, result) {
  const section = $("research-brief");
  section.replaceChildren();
  section.hidden = !brief;
  if (!brief) return;
  if (brief.dashboard) renderResearchDashboard(section, brief.dashboard, brief, result);
  for (const [title, entries] of [["Nhu cầu được nói rõ", brief.needs], ["Giải pháp được nhắc đến", brief.solutions], ["Ý kiến phản biện", brief.counterexamples]]) {
    const details = el("details");
    details.append(el("summary", `${title} · ${entries.length}`));
    entries.forEach((e) => {
      const block = el("div", null, "brief-evidence");
      block.append(el("p", e.text));
      e.evidence.forEach((span) => block.append(evidenceElement(span, e.postId)));
      details.append(block);
    });
    if (!entries.length) details.append(el("p", "Chưa thấy trong các kết quả này. Có thể thử đổi mục đích nghiên cứu hoặc thu thập thêm hội thoại.", "hint"));
    section.append(details);
  }
  const time = el("details");
  time.append(el("summary", "Thời điểm đăng bằng chứng"));
  time.append(el("p", `Có ${brief.unknownDates} nội dung thiếu ngày đăng. Số lượng theo tháng dưới đây không phải tốc độ tăng trưởng; những tháng không xuất hiện là chưa có bằng chứng trong kết quả.`, "hint"));
  for (const month of brief.publishedMonths) time.append(el("p", `${month.month}: ${month.mentions} nội dung · ${month.conversations} hội thoại`, "hint"));
  section.append(time);
  const plan = el("details");
  plan.append(el("summary", "Tiêu chí chấm cơ hội đang xây dựng"));
  const labels = { frequency: "Tần suất", growth: "Tăng trưởng", engagement: "Tương tác", painIntensity: "Mức độ khó khăn", purchaseIntent: "Ý định trả tiền", crossSource: "Đối chiếu nhiều nguồn", solutionGap: "Khoảng trống giải pháp" };
  const gaps = { frequency: "Cần xác nhận cùng một vấn đề và phạm vi lấy mẫu.", growth: "Cần các kỳ thu thập có độ bao phủ tương đương.", engagement: "Cần chuẩn hóa riêng cho từng nền tảng.", painIntensity: "Cảm xúc tiêu cực chưa cho biết thiệt hại thực tế.", purchaseIntent: "Cần lời xác nhận trả tiền; nêu nhu cầu chưa đủ.", crossSource: "Cần kiểm tra cùng vấn đề và nội dung sao chép giữa nguồn.", solutionGap: "Cần bằng chứng giải pháp thất bại; chưa nhắc giải pháp không có nghĩa chưa có giải pháp." };
  brief.dimensions.forEach((d) => {
    const row = el("div", null, "overview-row");
    row.append(el("strong", `${labels[d.key]} · ${d.weight}%`), el("span", gaps[d.key], "hint"));
    plan.append(row);
  });
  plan.append(el("p", "Trọng số là đề xuất thử nghiệm, chưa được kiểm chứng bằng kết quả kinh doanh.", "hint"));
  section.append(plan);
  const next = el("details");
  next.append(el("summary", "Câu hỏi để kiểm chứng giải pháp"));
  const questions = el("ul");
  brief.nextQuestions.forEach((q) => questions.append(el("li", q)));
  next.append(questions);
  section.append(next);
}
function renderResearchDashboard(section, data, brief, result) {
  const number = (n) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
  const pct = (rate) => rate.percent == null ? "—" : number(rate.percent) + "%";
  const fraction = (rate) => `${rate.numerator}/${rate.denominator} ${rate.unit === "source-qualified-accounts" ? "tài khoản" : "nội dung"}`;
  const labels = { negative: "Ý kiến tiêu cực", needs: "Có nêu nhu cầu", solutions: "Nhắc đến giải pháp", counterexamples: "Có ý kiến phản biện" };
  const descriptions = { negative: "Chỉ tính nhãn tiêu cực; cảm xúc pha trộn được tách riêng.", needs: "Có nhu cầu được nhắc rõ. Chưa đồng nghĩa sẵn sàng mua.", solutions: "Đã nhắc hoặc đề xuất giải pháp. Chưa chứng minh hiệu quả.", counterexamples: "Có góc nhìn phản biện theo nhãn AI." };
  function showEvidence(ids, label) {
    const matching = ids == null ? result.items : result.items.filter((i) => ids.includes(i.problem.id));
    const area = $("discovery-results");
    area.replaceChildren();
    matching.forEach((item) => area.append(problemElement(item.problem)));
    if (!matching.length) area.append(el("p", "Chưa có bằng chứng cho chỉ số này trong kết quả hiện tại.", "empty"));
    const status = $("evidence-selection");
    status.replaceChildren(el("span", `${label} · ${matching.length} thẻ bằng chứng`));
    if (ids != null) {
      const reset = el("button", "Xem lại tất cả", "secondary");
      reset.onclick = () => showEvidence(null, "Tất cả kết quả");
      status.append(reset);
    }
    status.focus();
    status.scrollIntoView({ behavior: "auto", block: "start" });
  }
  section.append(el("div", "BỨC TRANH TỪ NHỮNG GÌ ĐÃ QUAN SÁT", "eyebrow"), el("h2", "Họ đang gặp điều gì?"));
  const base = el("div", null, "dashboard-base");
  for (const [count, label] of [[data.contents, "nội dung gốc"], [data.conversations, "hội thoại"], [brief.platforms, "nền tảng"]]) {
    const item = el("span");
    item.append(el("strong", number(count)), document.createTextNode(" " + label));
    base.append(item);
  }
  section.append(base);
  const negative = data.signals.find((r) => r.key === "negative"), needs = data.signals.find((r) => r.key === "needs");
  section.append(el("p", data.contents ? `Trong ${data.contents} nội dung đang xem, ${negative.numerator} mang cảm xúc tiêu cực và ${needs.numerator} có nêu nhu cầu. Bấm vào một chỉ số để đọc bằng chứng.` : "Chưa có nội dung thực để tính tỷ lệ. Hãy thu thập, phân tích thêm hội thoại hoặc điều chỉnh bộ lọc.", "dashboard-lead"));
  const scope = el("p", `Tính trên nội dung có thẻ phân tích đang được trả về, đã bỏ nội dung trùng; không phải khảo sát toàn bộ người dùng. Nhãn do AI gán, chưa được người kiểm tra.${brief.syntheticMentions ? ` Đã loại ${brief.syntheticMentions} thẻ mô phỏng.` : ""}`, "hint");
  section.append(scope);
  const filtered = result.interpretedQuery?.researchIntent || ["category", "stance", "sentiment", "claimKind", "experience", "contextComplete"].some((k) => result.interpretedQuery?.filters?.[k] != null);
  if (filtered) {
    const note = el("div", null, "dashboard-scope");
    note.append(el("p", "Bạn đang lọc theo nhãn. Tỷ lệ phản ánh phần đã chọn; ví dụ lọc “tiêu cực” có thể cho 100% tiêu cực."));
    const reset = el("button", "So sánh mọi góc nhìn", "secondary");
    reset.onclick = () => {
      ["discovery-intent", "discovery-category", "discovery-stance", "discovery-sentiment", "discovery-claim", "discovery-experience", "discovery-context"].forEach((id) => $(id).value = "");
      $("discovery-form").requestSubmit();
    };
    note.append(reset);
    section.append(note);
  }
  const metrics = el("div", null, "signal-grid");
  data.signals.forEach((rate) => {
    const card = el("button", null, `signal-card signal-${rate.key}`);
    card.type = "button";
    card.disabled = !rate.numerator;
    card.setAttribute("aria-label", `${labels[rate.key]}: ${pct(rate)}, ${fraction(rate)}. Xem bằng chứng`);
    card.append(el("span", labels[rate.key], "signal-label"), el("strong", pct(rate), "signal-number"), el("span", fraction(rate), "signal-fraction"));
    const track = el("span", null, "signal-track"), fill = el("span");
    fill.style.width = (rate.percent || 0) + "%";
    track.append(fill);
    card.append(track, el("span", descriptions[rate.key], "hint"));
    card.onclick = () => showEvidence(rate.mentionIds, labels[rate.key]);
    metrics.append(card);
  });
  section.append(metrics, el("p", "Một nội dung có thể vừa nêu nhu cầu vừa nhắc giải pháp; các tỷ lệ trên không cộng thành 100%.", "hint"));
  const sentimentNames = { Negative: "Tiêu cực", Mixed: "Pha trộn", Positive: "Tích cực", Neutral: "Trung lập", Unknown: "Chưa rõ" };
  const sentiment = el("div", null, "sentiment-summary");
  sentiment.append(el("h3", "Cảm xúc được phân loại thế nào?"));
  const bar = el("div", null, "sentiment-bar");
  bar.setAttribute("aria-hidden", "true");
  data.sentiments.filter((r) => r.numerator).forEach((rate) => {
    const piece = el("span", null, `sentiment-${rate.key}`);
    piece.style.width = rate.percent + "%";
    bar.append(piece);
  });
  sentiment.append(bar);
  const legend = el("div", null, "sentiment-legend");
  data.sentiments.forEach((rate) => {
    const b = el("button", null, "sentiment-key");
    b.disabled = !rate.numerator;
    b.append(el("span", null, `sentiment-dot sentiment-${rate.key}`), el("span", `${sentimentNames[rate.key]} ${pct(rate)} · ${rate.numerator}/${rate.denominator}`));
    b.onclick = () => showEvidence(rate.mentionIds, sentimentNames[rate.key]);
    legend.append(b);
  });
  sentiment.append(legend);
  section.append(sentiment);
  const account = data.accountNeeds, people = el("div", null, "account-demand");
  const metric = el("div");
  metric.append(el("span", "Tài khoản tự nêu nhu cầu", "signal-label"), el("strong", pct(account), "signal-number"), el("span", fraction(account), "signal-fraction"));
  const detail = el("div");
  detail.append(el("p", `Mỗi tài khoản được tính một lần trên từng nguồn. Có ${data.contentsWithoutAccount} nội dung chưa xác định được tài khoản. Đây không phải tỷ lệ người muốn mua.`));
  if (account.numerator) {
    const b = el("button", "Đọc nhu cầu của họ →", "text-button");
    b.onclick = () => showEvidence(account.mentionIds, "Tài khoản tự nêu nhu cầu");
    detail.append(b);
  }
  people.append(metric, detail);
  section.append(people);
  const problems = el("div", null, "problem-breakdown");
  problems.append(el("h3", "Những nhóm khó khăn được nêu"));
  const categoryNames = { Cost: "Chi phí cao", Performance: "Hiệu năng chưa đáp ứng", Reliability: "Thiếu ổn định", Availability: "Khó tiếp cận", Privacy: "Lo ngại quyền riêng tư", UX: "Khó sử dụng", Safety: "Lo ngại an toàn", Workflow: "Quy trình bất tiện", Other: "Khó khăn khác" };
  data.problems.forEach((p) => {
    const row = el("article", null, "problem-meter");
    const top = el("div", null, "problem-meter-title");
    const button = el("button", categoryNames[p.category] || p.category, "text-button");
    button.onclick = () => showEvidence(p.rate.mentionIds, categoryNames[p.category] || p.category);
    top.append(button, el("strong", `${pct(p.rate)} · ${fraction(p.rate)}`));
    const track = el("div", null, "signal-track"), fill = el("span");
    fill.style.width = (p.rate.percent || 0) + "%";
    track.append(fill);
    row.append(top, track);
    if (p.examples.length) {
      const example = el("p", p.examples[0].text, "problem-example");
      example.title = p.examples[0].text;
      row.append(example);
    }
    problems.append(row);
  });
  if (!data.problems.length) problems.append(el("p", "Chưa có nội dung được gán nhãn nêu vấn đề trong tập kết quả này."));
  else problems.append(el("p", "Nhóm khó khăn có thể chồng lấp; bấm tên nhóm để đọc lời gốc. Trích đoạn giữ ngôn ngữ của nguồn.", "hint"));
  section.append(problems);
  const success = el("div", null, "success-readiness");
  success.append(el("span", "?", "success-icon"), el("h3", "Tỷ lệ thành công: chưa đo được"));
  success.append(el("p", "Chưa có dữ liệu phân biệt ai đã thử giải pháp và ai xác nhận thành công. Cảm xúc tích cực hoặc nhắc đến giải pháp chưa đủ để tính tỷ lệ này."));
  success.append(el("p", "Hiệu quả giải pháp cho thương hiệu cần được kiểm chứng bằng kết quả thực tế.", "hint"));
  section.append(success);
}
