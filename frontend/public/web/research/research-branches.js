(() => {
  window.renderResearchBranchCoverage = (coverage) => {
    const b = coverage?.branches;
    if (!b) return null;
    const panel = el("details", null, "research-branch-coverage");
    panel.append(el("summary", `Ngữ cảnh theo nhánh · ${b.sampledBranches}/${b.inspectedBranches} nhánh đã khảo sát`));
    panel.append(el("p", `Đã sàng lọc ${b.inspectedComments} comment${b.scanLimited ? " trong cửa sổ giới hạn" : ""}; ${b.linkedReplies} reply được bổ sung theo liên kết cha–con. ${b.incompleteSampledComments} comment trong mẫu chưa có đủ lời cha nguyên vẹn.`, "hint"));
    if (b.unresolvedComments) panel.append(el("p", `${b.unresolvedComments} comment trong phần sàng lọc chưa nối được tới gốc nhánh. Không tự gán chúng vào một chủ đề.`, "hint"));
    const list = el("ul");
    (b.samples || []).forEach((s, index) => {
      const item = el("li"), open = el("button", `Nhánh ${index + 1}`, "text-button");
      open.type = "button";
      open.onclick = () => perform(() => openThread(s.postId, s.rootId));
      item.append(open, document.createTextNode(` · đọc ${s.sampledComments}/${s.inspectedComments} comment đã sàng lọc${s.rootIncluded ? "" : " · lời gốc chưa nằm trong mẫu"}`));
      list.append(item);
    });
    panel.append(list, el("p", "Nhánh phản hồi không đồng nghĩa với cụm chủ đề hoặc nguồn xác nhận độc lập. Mở nhánh để đối chiếu ngữ cảnh.", "hint"));
    return panel;
  };
  window.renderResearchFindingBasis = (finding) => {
    const b = finding?.basis;
    if (!b) return null;
    const panel = el("details", null, "research-finding-basis");
    panel.append(el("summary", `Cơ sở kết luận · ${b.citedComments} comment · ${b.branches} nhánh`));
    panel.append(el("p", `${b.supportingComments} comment được dẫn làm bằng chứng; ${b.counterComments} comment được dẫn làm phản chứng${b.citedPosts ? `; có trích ${b.citedPosts} bài viết` : ""}. Mỗi comment chỉ được đếm một lần trong tổng, dù có nhiều trích dẫn.`, "hint"));
    panel.append(el("p", `${b.knownAuthorHandles} tài khoản có định danh trong các comment được trích; ${b.unknownAuthorComments} comment không rõ tài khoản. Không quy đổi thành số người thật hoặc người dùng độc lập.`, "hint"));
    if (b.repeatedTextComments) panel.append(el("p", `${b.repeatedTextComments} comment trích dẫn lặp lời sau chuẩn hóa. Không tính là xác nhận độc lập.`, "hint"));
    if (b.incompleteContextComments) panel.append(el("p", `${b.incompleteContextComments} comment trích dẫn chưa có đủ lời cha nguyên vẹn; chỉ có thể dùng phát biểu tự đủ nghĩa.`, "hint"));
    return panel;
  };
})();
