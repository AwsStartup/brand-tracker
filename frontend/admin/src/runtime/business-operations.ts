/* Metronic v9.5.0 Demo 10 Admin business operations & SMTP email outbox. */
(() => {
  let mounted = false, opsLoadedAt = 0, mailLoadedAt = 0, opsBusy = false, mailBusy = false;
  const statuses: Record<string, string> = {
    Pending: 'Chờ gửi',
    Sending: 'Đang gửi',
    Sent: 'SMTP đã nhận',
    Failed: 'Gửi thất bại',
    Unknown: 'Chưa xác định đã gửi',
    Cancelled: 'Đã hủy',
    Expired: 'Hết hạn',
  };
  async function guarded(button: HTMLButtonElement, action: () => Promise<any>) {
    button.disabled = true;
    try { await action(); }
    catch (e: any) { const m = $('message'); if (m) m.textContent = e.message; }
    finally { button.disabled = false; }
  }
  function mount() {
    const admin = document.querySelector('[data-page="admin"]');
    if (mounted || !admin) return;
    mounted = true;
    const operations = el('div', null, 'grid gap-5');
    operations.id = 'business-operations';
    operations.addEventListener('bt:admin-panel-activate', () => {
      if (!opsBusy && (!opsLoadedAt || Date.now() - opsLoadedAt >= 1200)) {
        loadOperations(operations).catch((e) => {
          opsLoadedAt = 0;
          if (!operations.querySelector('form')) operations.textContent = e.message;
        });
      }
    });
    const emails = el('div', null, 'grid gap-5');
    emails.id = 'admin-email-outbox';
    emails.addEventListener('bt:admin-panel-activate', () => {
      if (!mailBusy && (!mailLoadedAt || Date.now() - mailLoadedAt >= 1200)) {
        loadMailLog(emails).catch((e) => {
          mailLoadedAt = 0;
          emails.textContent = e.message;
        });
      }
    });
    admin.append(operations, emails);
  }
  function renderEmails(root: HTMLElement, rows: any[]) {
    root.replaceChildren();
    if (!rows.length) {
      root.append(el('p', 'Chưa có email thông báo nào trong hàng đợi.', 'px-5 py-6 text-center text-sm text-muted-foreground'));
      return;
    }
    for (const n of rows) {
      const row = el('article', null, 'kt-card-group flex flex-wrap items-center justify-between gap-3 py-3.5');
      const left = el('div', null, 'flex items-center gap-3 min-w-0');
      const chip = el('span', null, 'inline-flex items-center justify-center size-10 rounded-xl bg-primary/10 text-primary shrink-0');
      chip.setAttribute('aria-hidden', 'true');
      chip.append(el('i', null, 'ki-filled ki-sms text-lg'));
      const copy = el('div', null, 'flex flex-col gap-0.5 min-w-0');
      const st = n.state || n.status || 'Pending';
      copy.append(
        el('strong', n.subject || n.kind || 'Thông báo hệ thống', 'text-sm font-semibold text-mono truncate'),
        el('span', `${businessDate(n.createdUtc)}${n.recipient ? ' · ' + n.recipient : ''}${n.errorCode ? ' · ' + n.errorCode : ''}`, 'text-xs text-muted-foreground'),
      );
      left.append(chip, copy);
      const tone = st === 'Sent' ? 'kt-badge-success' : st === 'Failed' ? 'kt-badge-destructive' : st === 'Pending' || st === 'Sending' ? 'kt-badge-warning' : 'kt-badge-secondary';
      row.append(left, el('span', statuses[st] || st, `kt-badge kt-badge-outline kt-badge-sm ${tone}`));
      root.append(row);
    }
  }
  async function loadMailLog(root: HTMLElement) {
    if (mailBusy) return;
    mailBusy = true;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminTable(4, 3));
    try {
      const d = await api('/api/admin/notifications');
      const card = el('section', null, 'kt-card');
      const head = el('div', null, 'kt-card-header flex-wrap gap-3 py-4 upgrade-bg');
      const lead = el('div', null, 'flex items-center gap-3 min-w-0');
      const icon = el('span', null, 'inline-flex items-center justify-center size-10 rounded-xl bg-primary/10 text-primary shrink-0');
      icon.setAttribute('aria-hidden', 'true');
      icon.append(el('i', null, 'ki-filled ki-sms text-xl'));
      const title = el('div', null, 'min-w-0');
      title.append(
        el('h2', 'Hàng đợi Email thông báo & Trạng thái SMTP', 'kt-card-title text-base font-bold text-mono'),
        el('p', 'SMTP đã nhận chưa chứng minh thư đến inbox. Lượt không xác định không tự gửi lại để tránh thư trùng.', 'text-xs text-secondary-foreground mt-0.5'),
      );
      lead.append(icon, title);
      const refresh = el('button', null, 'kt-btn kt-btn-outline kt-btn-sm kt-btn-icon');
      refresh.type = 'button';
      refresh.setAttribute('aria-label', 'Cập nhật email');
      refresh.title = 'Cập nhật email';
      const refreshIcon = el('i', null, 'ki-filled ki-arrows-circle text-base');
      refreshIcon.setAttribute('aria-hidden', 'true');
      refresh.append(refreshIcon);
      refresh.onclick = () => guarded(refresh, () => loadMailLog(root));
      head.append(lead, refresh);

      const summary = el('div', null, 'kt-card-content grid grid-cols-1 sm:grid-cols-3 gap-3.5 border-b border-border bg-muted/20');
      for (const [lbl, val, ok] of [
        ['Kết nối máy chủ SMTP', d.ready ? 'Đã cấu hình' : 'Chưa sẵn sàng', d.ready],
        ['Đang chờ gửi', String(d.pending ?? 0), true],
        ['Chưa xác định trạng thái', String(d.uncertain ?? 0), (d.uncertain ?? 0) === 0],
      ] as Array<[string, string, boolean]>) {
        const tile = el('div', null, 'rounded-lg border border-dashed border-border bg-card p-3.5 flex items-center justify-between gap-2');
        tile.append(el('span', lbl, 'text-xs font-medium text-secondary-foreground'), el('strong', val, `kt-badge kt-badge-outline kt-badge-sm ${ok ? 'kt-badge-success' : 'kt-badge-warning'}`));
        summary.append(tile);
      }
      const list = el('div', null, 'divide-y divide-border');
      renderEmails(list, Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : []));
      card.append(head, summary, list);
      mailLoadedAt = Date.now();
      root.replaceChildren(card);
      window.BrandTrackerSkeleton?.reveal(root);
    } finally {
      mailBusy = false;
    }
  }
  function buildHealthCard(d: any) {
    const healthCard = el('section', null, 'kt-card');
    healthCard.dataset.opsHealth = '';
    const head = el('div', null, 'kt-card-header flex-wrap gap-3 py-4 upgrade-bg');
    const lead = el('div', null, 'flex items-center gap-3 min-w-0');
    const icon = el('span', null, 'inline-flex items-center justify-center size-10 rounded-xl bg-primary/10 text-primary shrink-0');
    icon.setAttribute('aria-hidden', 'true');
    icon.append(el('i', null, 'ki-filled ki-rocket text-xl'));
    const title = el('div', null, 'min-w-0');
    title.append(
      el('h2', 'Hiệu quả 30 ngày gần nhất & Sẵn sàng Thương mại', 'kt-card-title text-base font-bold text-mono'),
      el('p', 'Tiền thu theo ngày thanh toán, không phải MRR hoặc lợi nhuận. Gia hạn chỉ đếm kỳ nối tiếp liền nhau.', 'text-xs text-secondary-foreground mt-0.5'),
    );
    lead.append(icon, title);
    head.append(lead);

    const body = el('div', null, 'kt-card-content grid gap-4');
    const grid = el('div', null, 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3');
    for (const [label, value] of [
      ['Tiền đã thu', money(d.collectedVnd)],
      ['Giảm giá', money(d.discountVnd)],
      ['Khách mới trả phí', `${d.converted}/${d.registered}`],
      ['Kỳ đã gia hạn', `${d.renewedPeriods}/${d.renewalEligiblePeriods}`],
      ['Lượt đã tính', d.chargedActions],
      ['Lượt đã hoàn', d.refundedActions],
      ['Câu trả lời cache', `${d.cachedAnswers}/${d.answerRuns}`],
    ]) {
      const item = el('article', null, 'rounded-xl border border-dashed border-border bg-muted/40 p-3 flex flex-col justify-between gap-1');
      item.append(el('span', label, 'text-xs text-muted-foreground'), el('strong', String(value), 'text-base font-bold text-mono tabular-nums'));
      grid.append(item);
    }
    const rdy = d.readiness || d || {};
    const rdyRow = el('div', null, 'flex flex-wrap items-center gap-2');
    for (const [lbl, ok] of [
      [`Thanh toán: ${rdy.paymentConfigured ? 'Đã cấu hình' : 'Chưa cấu hình'}`, rdy.paymentConfigured],
      [`Checkout: ${rdy.checkoutEnabled ? 'Đang bật' : 'Đang tắt'}`, rdy.checkoutEnabled],
      [`Email: ${rdy.emailReady ? 'Sẵn sàng' : 'Chưa cấu hình'}`, rdy.emailReady],
      [`${rdy.publishedPlans ?? 0} gói đang mở bán`, (rdy.publishedPlans ?? 0) > 0],
    ] as Array<[string, boolean]>) {
      rdyRow.append(el('span', lbl, `kt-badge kt-badge-outline kt-badge-sm ${ok ? 'kt-badge-success' : 'kt-badge-secondary'}`));
    }
    body.append(grid, rdyRow, el('p', d.costStatus, 'text-xs text-muted-foreground'));
    healthCard.append(head, body);
    return healthCard;
  }
  async function loadOperations(root: HTMLElement) {
    if (opsBusy) return;
    opsBusy = true;
    const existingHealth = root.querySelector('[data-ops-health]');
    if (!existingHealth && !root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminMetrics(4, 3));
    try {
      const d = await api('/api/admin/business/health');
      const healthCard = buildHealthCard(d);
      opsLoadedAt = Date.now();
      if (existingHealth && root.querySelector('form')) {
        existingHealth.replaceWith(healthCard);
        window.BrandTrackerSkeleton?.reveal(healthCard);
        return;
      }

      const simCard = el('section', null, 'kt-card');
      const simForm = el('form', null, 'flex flex-col');
      const simHead = el('div', null, 'kt-card-header flex-wrap gap-3 py-3.5');
      simHead.append(el('div', null, 'flex flex-col gap-0.5'));
      simHead.firstChild.append(
        el('h3', 'Mô phỏng biên đóng góp (Unit Economics Simulator)', 'kt-card-title text-base font-bold text-mono'),
        el('p', 'Giả định thiết kế giá & ưu đãi; chưa gồm thuế, CAC, chi phí hạ tầng cố định hoặc hoàn tiền.', 'text-xs text-secondary-foreground'),
      );
      const presets = el('select', null, 'kt-select kt-select-sm w-44');
      presets.setAttribute('aria-label', 'Gói mô phỏng');
      for (const [name, price, credits] of [['Explorer (149k)', 149000, 30], ['Founder (399k)', 399000, 100], ['Research Pro (999k)', 999000, 300]] as Array<[string, number, number]>) {
        presets.append(new Option(name, JSON.stringify({ priceVnd: price, credits })));
      }
      simHead.append(presets);

      const simBody = el('div', null, 'kt-card-content grid gap-4');
      const fields = el('div', null, 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'), inputs: Record<string, any> = {};
      for (const [name, label, value, min, max] of [
        ['priceVnd', 'Giá gói (VND)', 149000, 1000, 100000000],
        ['credits', 'Lượt / kỳ', 30, 1, 100000],
        ['discountPercent', 'Giảm giá (%)', 20, 0, 40],
        ['utilizationPercent', 'Dùng hạn mức (%)', 100, 1, 100],
        ['costPerCreditVnd', 'Chi phí / lượt (VND)', 1000, 0, 1000000],
        ['paymentFeePercent', 'Phí thu tiền (%)', 2, 0, 20],
        ['supportCostVnd', 'Hỗ trợ / kỳ (VND)', 10000, 0, 100000000],
        ['targetMarginPercent', 'Biên mục tiêu (%)', 70, 0, 99],
      ] as Array<[string, string, number, number, number]>) {
        const l = el('label', null, 'flex flex-col gap-1.5'), sp = el('span', label, 'kt-form-label text-xs font-semibold text-mono'), i = el('input', null, 'kt-input');
        i.type = 'number'; i.name = name; i.value = value; i.min = min; i.max = max; i.required = true;
        l.append(sp, i); fields.append(l); inputs[name] = i;
      }
      presets.onchange = () => { const p = JSON.parse(presets.value); inputs.priceVnd.value = p.priceVnd; inputs.credits.value = p.credits; };
      const result = el('div', null, 'rounded-xl border border-dashed border-border bg-muted/40 p-4 grid gap-1.5');
      result.setAttribute('role', 'status');
      result.append(el('span', 'Nhấn Tính kịch bản để mô phỏng biên đóng góp trên mỗi chu kỳ gói.', 'text-xs text-muted-foreground'));
      simBody.append(fields, result);
      const simFoot = el('div', null, 'kt-card-footer justify-end py-3.5');
      const calc = el('button', 'Tính kịch bản', 'kt-btn kt-btn-primary');
      simFoot.append(calc);
      simForm.append(simHead, simBody, simFoot);
      simForm.onsubmit = (e: Event) => {
        e.preventDefault();
        guarded(calc, async () => {
          const bodyPayload = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, Number(v.value)]));
          const r = await api('/api/admin/business/economics', 'POST', bodyPayload);
          result.replaceChildren(
            el('strong', `${r.marginPercent}% biên đóng góp · ${r.meetsTarget ? 'Đạt' : 'Chưa đạt'} mục tiêu`, 'text-base font-bold text-mono'),
            el('p', `Giá sau giảm: ${money(r.netRevenueVnd)} · Chi phí biến đổi: ${money(r.variableCostVnd)} · Đóng góp ròng: ${money(r.contributionVnd)}`, 'text-2sm text-foreground'),
            el('p', `Trần chi phí mỗi lượt để đạt mục tiêu: ${money(r.maximumCostPerCreditVnd)}.`, 'text-xs text-secondary-foreground'),
          );
        });
      };
      simCard.append(simForm);
      root.replaceChildren(healthCard, simCard);
      window.BrandTrackerSkeleton?.reveal(root);
    } finally {
      opsBusy = false;
    }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  mount();
})();
