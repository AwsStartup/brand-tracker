(() => {
  let active = null;
  const button = (text, action, cls = "secondary") => {
    const b = el("button", text, cls);
    b.type = "button";
    b.onclick = action;
    return b;
  };
  window.prepareTopicSynthesis = async (topic, answerIds) => {
    if (!topic || active?.open) return;
    const origin = document.activeElement, dialog = el("dialog", null, "topic-dialog topic-synthesis-dialog"), heading = el("div", null, "topic-dialog-head"), body = el("div"), status = el("p");
    active = dialog;
    status.setAttribute("role", "status");
    const title = el("h2", "Tổng hợp chủ đề bằng AI");
    title.id = "topic-synthesis-title";
    dialog.setAttribute("aria-labelledby", title.id);
    heading.append(title, button("Đóng", () => dialog.close()));
    dialog.append(heading, body, status);
    document.body.append(dialog);
    dialog.showModal();
    let processing = null;
    dialog.addEventListener("close", () => {
      processing?.dispose();
      dialog.remove();
      if (active === dialog) active = null;
      if (origin?.isConnected) origin.focus();
    });
    const path = "/api/account/research-topics/" + topic.id + "/synthesis", selection = { answerIds, revision: topic.revision };
    status.textContent = "Đang kiểm tra bằng chứng và phạm vi…";
    try {
      const preview = await api(path + "/preview", "POST", selection);
      if (!dialog.open) return;
      status.textContent = "Bản chuẩn bị không gọi AI và không trừ lượt.";
      body.append(el("p", preview.question.q, "topic-synthesis-question"));
      const grid = el("div", null, "topic-kpis");
      for (const [label, value, tone] of [["Kết quả nguồn", preview.results, "violet"], ["Nội dung & ngữ cảnh", preview.contents, "blue"], ["Bài viết", preview.posts, "teal"], ["Ký tự nguồn", preview.textCharacters, "amber"]]) {
        const card = el("div", null, "topic-kpi " + tone);
        card.append(el("span", label), el("strong", Number(value).toLocaleString("vi-VN")));
        grid.append(card);
      }
      body.append(grid);
      body.append(el("p", `Lượt mới dùng tối đa ${preview.maxResearchCredits} lượt nghiên cứu theo gói; cache hợp lệ không trừ lượt. Tối đa ${preview.maxCalls} lần gọi model, mỗi lần tối đa ${preview.maxOutputTokensPerCall.toLocaleString("vi-VN")} token đầu ra.`, "topic-synthesis-cost"));
      for (const text of preview.warnings) body.append(el("p", text, "hint"));
      body.append(el("p", "Kết quả được lưu vào Lịch sử. Đóng cửa sổ chỉ ẩn tiến độ; không hủy yêu cầu đã gửi.", "hint"));
      const storageKey = "topic-synthesis:" + topic.id + ":" + preview.fingerprint;
      let requestKey;
      try {
        requestKey = sessionStorage.getItem(storageKey);
      } catch {
      }
      requestKey ||= crypto.randomUUID();
      const remember = () => {
        try {
          sessionStorage.setItem(storageKey, requestKey);
        } catch {
        }
      };
      remember();
      const actions = el("div", null, "topic-actions"), progressHost = el("div");
      let busy = false;
      const submit = button("Tổng hợp · tối đa 1 lượt", () => run(), "topic-primary");
      const fresh = button("Tạo lượt mới", () => {
        requestKey = crypto.randomUUID();
        remember();
        fresh.hidden = true;
        submit.disabled = false;
        submit.textContent = "Tổng hợp · tối đa 1 lượt";
        status.textContent = "Đã chuẩn bị mã lượt mới. Bấm Tổng hợp để chạy; nếu đang có lượt chạy, hệ thống sẽ chặn.";
      });
      fresh.hidden = true;
      actions.append(submit, fresh);
      body.append(actions, progressHost);
      async function run() {
        if (busy) return;
        busy = true;
        submit.disabled = true;
        fresh.hidden = true;
        processing?.dispose();
        status.textContent = "Đang kiểm tra cache và hạn mức…";
        processing = window.ProcessingStudio?.create(progressHost, { question: preview.question.q, title: "Kiểm tra cache & tổng hợp bằng chứng" });
        processing?.followAnswer("topic:" + requestKey);
        try {
          const answer = await api(path, "POST", { ...selection, fingerprint: preview.fingerprint, requestKey });
          if (!dialog.open) return;
          processing?.finish({ cached: !!answer.cache?.hit, title: answer.cache?.hit ? "Đã dùng cache hợp lệ" : "Đã lưu kết quả tổng hợp" });
          status.textContent = answer.cache?.hit ? "Dùng cache · không có lượt AI mới." : "Đã lưu vào Lịch sử · " + answer.usage.calls + " lần gọi model.";
          actions.replaceChildren();
          const result = el("section", null, "topic-synthesis-result");
          result.append(el("h3", answer.overview));
          for (const finding of answer.findings) {
            const card = el("article", null, "topic-finding");
            card.append(el("h3", finding.title));
            for (const [label, text, tone] of [["Quan sát", finding.observation, "blue"], ["Suy luận", finding.inference, "violet"], ["Giả thuyết", finding.hypothesis, "amber"], ["Kiểm chứng", finding.validationStep, "teal"]]) if (text) {
              const claim = el("div", null, "topic-claim " + tone);
              claim.append(el("span", label), el("p", text));
              card.append(claim);
            }
            const inspect = button("Đối chiếu bằng chứng", () => {
              dialog.close();
              window.inspectResearchFinding?.(finding);
            });
            card.append(inspect);
            result.append(card);
          }
          for (const gap of answer.dataGaps || []) result.append(el("p", gap, "hint"));
          const save = button("Lưu vào chủ đề & mở dashboard", async () => {
            save.disabled = true;
            try {
              await api("/api/account/research-topics/" + topic.id + "/answers", "POST", { runId: answer.id });
              dialog.close();
              window.dispatchEvent(new CustomEvent("topic-synthesis-saved", { detail: { topicId: topic.id, answerId: answer.id } }));
            } catch (e) {
              status.textContent = "Kết quả vẫn còn trong Lịch sử. Chưa gắn vào chủ đề: " + e.message;
              save.disabled = false;
            }
          }, "topic-primary");
          result.append(save);
          body.append(result);
        } catch (e) {
          if (dialog.open) {
            processing?.finish({ failed: true, title: "Chưa hoàn tất tổng hợp" });
            status.textContent = e.message + " · Thử lại cùng yêu cầu sẽ không tự chạy lại một lượt đã thất bại. Nếu mất kết nối, kiểm tra Lịch sử trước khi tạo lượt mới.";
            submit.disabled = false;
            submit.textContent = "Thử lại cùng yêu cầu";
            fresh.hidden = false;
          }
        } finally {
          busy = false;
        }
      }
    } catch (e) {
      if (dialog.open) status.textContent = e.message;
    }
  };
})();
