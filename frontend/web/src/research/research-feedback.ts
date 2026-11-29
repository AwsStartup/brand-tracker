/* Web Product research answer helpfulness feedback disclosure (never triggers AI or deducts quota). */
(() => {
  const reasons: Record<string, string> = {
    Relevant: 'Đúng trọng tâm',
    Actionable: 'Giúp chọn bước tiếp theo',
    OffTopic: 'Lạc đề',
    Shallow: 'Còn chung chung',
    WeakEvidence: 'Bằng chứng chưa thuyết phục',
    MissingContext: 'Thiếu ngữ cảnh',
  };

  window.createResearchFeedback = (id: string) => {
    if (!id || !window.businessSession?.enabled || !window.businessSession?.user) return null;
    const panel = el('details', null, 'research-feedback');
    panel.append(el('summary', 'Kết quả này có giúp ích cho bạn?'));
    const root = el('div');
    panel.append(root);
    let loaded = false, busy = false;
    const endpoint = '/api/account/research-feedback/' + encodeURIComponent(id);
    panel.addEventListener('toggle', async () => {
      if (!panel.open || loaded || busy) return;
      busy = true;
      root.textContent = 'Đang tải đánh giá…';
      try {
        const saved = await api(endpoint);
        if (!panel.isConnected) return;
        root.replaceChildren();
        const form = el('form', null, 'feedback-form');
        const ratingLabel = el('label', 'Mức hữu ích'), rating = el('select');
        rating.required = true;
        rating.setAttribute('aria-label', 'Mức hữu ích');
        for (const [key, label] of [['', 'Chọn đánh giá'], ['Useful', 'Hữu ích'], ['Partial', 'Một phần'], ['NotUseful', 'Chưa hữu ích']]) {
          rating.append(new Option(label, key));
        }
        rating.value = saved.rating || '';
        ratingLabel.append(rating);

        const reasonLabel = el('label', 'Lý do · tùy chọn'), reason = el('select');
        reason.setAttribute('aria-label', 'Lý do · tùy chọn');
        reason.append(new Option('Không chọn lý do', ''));
        for (const [key, label] of Object.entries(reasons)) reason.append(new Option(label, key));
        reason.value = saved.reason || '';
        reasonLabel.append(reason);

        const save = el('button', 'Lưu đánh giá'), remove = el('button', 'Gỡ đánh giá', 'secondary');
        remove.type = 'button';
        remove.hidden = !saved.rating;
        const status = el('p', null, 'hint');
        status.setAttribute('role', 'status');
        const controls = el('div', null, 'business-inline');
        controls.append(save, remove);
        form.append(ratingLabel, reasonLabel, controls, status);
        root.append(form, el('p', 'Không gọi AI hoặc trừ lượt. Cache dùng chung một đánh giá với kết quả gốc; bạn có thể sửa hoặc gỡ.', 'hint'));

        async function write(deleting: boolean) {
          if (busy) return;
          busy = true;
          [rating, reason, save, remove].forEach((n) => { n.disabled = true; });
          status.textContent = 'Đang lưu…';
          try {
            await api(endpoint, deleting ? 'DELETE' : 'PUT', deleting ? undefined : { rating: rating.value, reason: reason.value || null });
            if (deleting) { rating.value = ''; reason.value = ''; }
            remove.hidden = deleting;
            status.textContent = deleting ? 'Đã gỡ đánh giá.' : 'Đã lưu đánh giá. Cảm ơn bạn đã phản hồi.';
          } catch (e: any) {
            status.textContent = e.message;
          } finally {
            busy = false;
            [rating, reason, save, remove].forEach((n) => { n.disabled = false; });
          }
        }
        form.onsubmit = (e: Event) => { e.preventDefault(); write(false); };
        remove.onclick = () => write(true);
        loaded = true;
      } catch (e: any) {
        root.textContent = e.message + ' Đóng và mở lại để thử lại.';
      } finally {
        busy = false;
      }
    });
    return panel;
  };
})();
