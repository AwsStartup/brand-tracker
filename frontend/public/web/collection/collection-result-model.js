(() => {
  function from(result, { names, labels, reason, timeLabels }) {
    const date = (value) => {
      const parsed = new Date(value);
      return value && Number.isFinite(parsed.getTime()) ? parsed.toLocaleString("vi-VN") : "";
    };
    const rankings = {
      "platform-relevance": "Liên quan",
      "platform-top": "Top của nền tảng",
      "platform-recent": "Mới nhất",
      "platform-popular": "Phổ biến · YouTube",
      "gateway-discovery": "Kết quả tìm kiếm bổ sung",
      "sample-most-views": "Theo lượt xem trong mẫu",
      "sample-most-comments": "Theo bình luận trong mẫu",
      "sample-newest": "Theo ngày đăng trong mẫu",
      "provided-urls": "URL công khai đã chọn"
    };
    return {
      id: result.id,
      state: result.state,
      stateLabel: labels[result.state] || result.state,
      collectionMode: result.collectionMode,
      coverage: [
        result.publishedWindow ? `Ngày đăng: ${CollectionSearchOptions.label(result.publishedWindow)} (giờ Việt Nam).` : "",
        result.newestFirst ? "Ưu tiên thứ tự mới nhất của nền tảng hoặc ngày đăng có thể xác định trong mẫu." : "",
        result.engagementPriority ? "Ưu tiên bài có số liệu trong các kết quả tìm được. Bài thiếu số liệu xếp sau theo thứ tự nguồn." : "",
        result.coverage || ""
      ].filter(Boolean).join(" "),
      error: result.errorCode ? reason(result.errorCode) : "",
      platforms: (result.progress || []).map((platform) => {
        const search = platform.search;
        return {
          id: platform.source,
          name: names[platform.source] || platform.source,
          state: platform.state,
          stateLabel: labels[platform.state] || platform.state,
          found: platform.found || 0,
          collected: platform.collected || 0,
          detail: [
            platform.detail ? reason(platform.detail) : "",
            platform.attempted ? `Đã thử ${platform.attempted} liên kết` : "",
            platform.state === "Collecting" && platform.postFetched ? `${platform.observedComments || 0} bình luận đã đọc` : "",
            date(search?.retryAfterUtc) ? "Có thể thử lại sau " + date(search.retryAfterUtc) : ""
          ].filter(Boolean).join(" · "),
          search: search ? {
            query: search.query || "",
            searchUrl: search.searchUrl,
            rankingLabel: result.engagementPriority && !String(search.ranking).startsWith("sample-") ? "Theo thứ tự nguồn · Chưa có số liệu để xếp hạng" : result.newestFirst && !["platform-recent", "sample-newest"].includes(search.ranking) ? "Theo thứ tự nguồn · Chưa xác định được ngày đăng" : rankings[search.ranking] || "Thứ tự trong phần kết quả đã nhận",
            timeLabel: timeLabels[search.timeRange || "all"] || "Chưa rõ",
            observedLabel: date(search.observedUtc),
            authLabel: search.contextMode === "url-only" ? "Đọc URL · không tìm kiếm" : typeof search.contextMode === "string" && search.contextMode.startsWith("public-web:") ? "Chỉ mục công khai" : typeof search.contextMode === "string" && search.contextMode.startsWith("gateway:") ? "Qua nguồn tìm kiếm bổ sung" : { anonymous: "Phiên ẩn danh", "saved-session": "Phiên truy cập đã lưu trên server" }[search.contextMode] || "Chưa ghi ngữ cảnh phiên",
            limitation: [search.limitation ? reason(search.limitation) : "", date(search.retryAfterUtc) ? "Có thể thử lại sau " + date(search.retryAfterUtc) : ""].filter(Boolean).join(" · "),
            hits: (search.urls || []).map((url, index) => {
              const hit = search.hits?.find((item) => item.url === url);
              const observed = Number.isInteger(hit?.nativePosition) && hit.nativePosition > 0 && Number.isInteger(hit.observationBatch) && hit.observationBatch > 0 && ["visible-organic-links", "native-response-items"].includes(hit.positionScope);
              return {
                url,
                title: hit?.title || url,
                snippet: hit?.snippet || "",
                rank: index + 1,
                positionLabel: observed ? "Vị trí " + hit.nativePosition + " · lô " + hit.observationBatch : "Chưa ghi vị trí quan sát",
                methodLabel: { "visible-organic-links": "Liên kết quan sát trên trang", "native-response-items": "Mục trong phản hồi tìm kiếm" }[hit?.positionScope] || "",
                scoreLabel: [hit?.community ? "r/" + hit.community : "", hit?.score == null ? "" : hit.score + (platform.source === "tiktok" ? " lượt thích" : " điểm nguồn")].filter(Boolean).join(" · "),
                commentsLabel: hit?.reportedComments == null ? "" : hit.reportedComments + " bình luận",
                viewsLabel: hit?.viewCount == null ? "" : Number(hit.viewCount).toLocaleString("vi-VN") + " lượt xem",
                dateLabel: date(hit?.publishedUtc) || (result.publishedWindow && !platform.collectedUrls?.includes(url) ? "Chưa xác minh ngày đăng" : ""),
                loaded: platform.collectedUrls?.includes(url) ?? (result.evidence || []).some((item) => item.post.permalink === url)
              };
            })
          } : null
        };
      }),
      evidence: result.evidence || []
    };
  }
  window.CollectionResultModel = { from };
})();
