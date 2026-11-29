(() => {
  const names = { facebook: "Facebook", threads: "Threads", tiktok: "TikTok", youtube: "YouTube", hackernews: "Hacker News", "reddit-archive": "Reddit Archive" };
  const labels = { Success: "Đã nhận phản hồi", NoResults: "Chưa có kết quả", RateLimited: "Nền tảng giới hạn truy cập", AccessDenied: "Nền tảng từ chối truy cập", Challenge: "Nền tảng yêu cầu xác minh", LoginRequired: "Cần kiểm tra đăng nhập", SessionInvalid: "Phiên cần được kiểm tra lại", Timeout: "Quá thời gian chờ", Unavailable: "Chưa nhận được phản hồi khả dụng", SourcePacing: "Đang giữ nhịp truy cập", SourceBusy: "Một tác vụ khác đang dùng nguồn", SourceCoolingDown: "Nguồn đang tạm nghỉ. Kiểm tra trạng thái nguồn trước khi tạo lượt mới.", SourceGovernorUnavailable: "Bộ điều phối chưa sẵn sàng. Chưa gửi yêu cầu tới nền tảng." };
  const gate = (value) => value ? { state: value.state, notBeforeUtc: value.notBeforeUtc, reasonLabel: labels[value.reason] || "Chưa có mô tả trạng thái" } : null;
  function from(model) {
    return { serverUtc: model.serverUtc, policyRevision: model.policyRevision, rows: (model.rows || []).map((row) => ({
      source: row.source,
      name: names[row.source] || row.source,
      state: row.state,
      notBeforeUtc: row.notBeforeUtc,
      reasonLabel: row.reason ? labels[row.reason] || "Chưa có mô tả trạng thái" : "",
      lastObservedUtc: row.lastObservedUtc,
      lastOutcomeLabel: row.lastOutcome ? labels[row.lastOutcome] || "Chưa có mô tả kết quả" : "Chưa ghi nhận",
      observedOperations: row.observedOperations,
      rateLimitedOperations: row.rateLimitedOperations,
      deniedOperations: row.deniedOperations,
      challengeOperations: row.challengeOperations
    })) };
  }
  window.SourceHealthModel = { from, gate, labels };
})();
