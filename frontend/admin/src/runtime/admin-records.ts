/* Metronic v9.5.0 Admin records, KPIs, plans, promotions, orders, payments & audit controllers. */
(() => {
  let adminUsersPage = 1, adminOrdersPage = 1, adminAuditPage = 1, adminPaymentsPage = 1;
  const paymentReason: Record<string, string> = {
    OutgoingTransfer: 'Giao dịch chuyển ra',
    WrongAccount: 'Không đúng tài khoản nhận',
    UnknownOrder: 'Chưa xác định được đơn hàng',
    OrderNotPending: 'Đơn không còn chờ thanh toán',
    ExpiredOrder: 'Chuyển tiền sau hạn đơn',
    AmountMismatch: 'Số tiền không khớp',
    DifferentActivePlan: 'Khách còn gói khác đang hiệu lực',
    DisabledAccount: 'Tài khoản khách đang khóa',
    ReferenceAlreadyConfirmed: 'Mã giao dịch đã được xác nhận thủ công',
  };
  const orderState: Record<string, string> = {
    Pending: 'Chờ chuyển khoản',
    Paid: 'Đã thanh toán',
    Expired: 'Hết hạn thanh toán',
    Cancelled: 'Đã hủy',
    Revoked: 'Đã thu hồi quyền',
    Review: 'Cần đối soát',
    Reviewed: 'Đã đối soát',
    Applied: 'Đã kích hoạt',
  };
  const auditAction: Record<string, string> = {
    AdminOrderCompleted: 'Xác nhận thanh toán',
    AdminOrderCancelled: 'Hủy đơn chờ',
    AdminPlanGranted: 'Cấp gói cho khách hàng',
  };
  const sessionUser = () => window.businessSession?.user;
  const isAdmin = () => sessionUser()?.role === 'Admin';
  const fields = (form: HTMLFormElement) => Object.fromEntries(new FormData(form) as any);
  const fmtMoney = (v: number) => typeof money === 'function' ? money(v) : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(v);
  const fmtDate = (v: any) => typeof businessDate === 'function' ? businessDate(v) : (v ? new Date(String(v).endsWith('Z') ? v : v + 'Z').toLocaleString('vi-VN') : '—');

  function adminButton(label: string, work: () => Promise<any> | any, cls = 'kt-btn kt-btn-sm kt-btn-outline') {
    const b = el('button', label, cls);
    b.type = 'button';
    b.onclick = () => perform(async () => {
      b.disabled = true;
      try { await work(); }
      finally { b.disabled = false; }
    });
    return b;
  }

  function bindAdminForm(id: string, work: (data: Record<string, any>, form: any) => Promise<any>) {
    const form = $(id);
    if (!form) return;
    form.onsubmit = (e: Event) => {
      e.preventDefault();
      const target = e.currentTarget as HTMLFormElement;
      const submit = (target.querySelector('button:not([type="button"])') || target.querySelector('button')) as HTMLButtonElement | null;
      perform(async () => {
        if (submit) submit.disabled = true;
        try { await work(fields(target), target); }
        finally { if (submit) submit.disabled = false; }
      });
    };
  }

  function adminPanel(name: string) {
    if (window.BrandTrackerAdmin?.navigate(name)) return;
    document.querySelectorAll<HTMLElement>('[data-admin-panel]').forEach((n) => { n.hidden = n.dataset.adminPanel !== name; });
    document.querySelectorAll<HTMLElement>('[data-admin-tab]').forEach((n) => { n.setAttribute('aria-pressed', String(n.dataset.adminTab === name)); });
  }

  async function loadAdminBillingGateways() {
    const f = $('billing-gateways-form');
    if (!f) return;
    const g = await api('/api/admin/billing-gateways').catch(() => null);
    if (!g || Array.isArray(g) || typeof g.checkoutEnabled !== 'boolean') return;
    f.elements.checkoutEnabled.checked = Boolean(g.checkoutEnabled);
    f.elements.bankName.value = g.bankName || '';
    f.elements.bankAccount.value = g.bankAccount || '';
    f.elements.bankAccountName.value = g.bankAccountName || '';
    f.elements.sePayWebhookKey.value = '';
    f.elements.sePayWebhookKey.placeholder = g.hasSePayWebhookKey ? `Đang lưu khóa (${g.sePayKeyHint || '••••'}) · Nhập để thay` : 'Nhập Webhook Key ≥ 32 ký tự';
    f.elements.vnPayEnabled.checked = Boolean(g.vnPayEnabled);
    f.elements.vnPayTmnCode.value = g.vnPayTmnCode || '';
    f.elements.vnPayHashSecret.value = '';
    f.elements.vnPayHashSecret.placeholder = g.hasVnPayHashSecret ? `Đang lưu khóa (${g.vnPaySecretHint || '••••'}) · Nhập để thay` : 'Nhập HashSecret ≥ 16 ký tự';
    f.elements.vnPayPaymentUrl.value = g.vnPayPaymentUrl || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
    f.elements.vnPayReturnUrl.value = g.vnPayReturnUrl || '';
    const sum = $('billing-gateways-summary');
    if (sum) sum.textContent = `VietQR SePay: ${g.sePayReady ? 'Sẵn sàng' : 'Chưa đủ khóa/STK'} · VNPay: ${g.vnPayReady ? 'Sẵn sàng' : 'Chưa kích hoạt'} · ${g.publishedPlansCount || 0} gói đang mở bán.`;
  }

  async function loadAdminOverviewOnly() {
    if (!isAdmin()) return;
    const root = $('business-kpis');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminMetrics(4, 2));
    const d = await api('/api/admin/overview');
    if (!d || Array.isArray(d) || typeof d !== 'object') return;
    root.replaceChildren();
    const kpiDefs = [
      ['Khách hàng', d.customers, 'ki-users', 'bg-primary/10 text-primary'],
      ['Gói đang hiệu lực', d.activeSubscriptions, 'ki-verify', 'bg-green-500/10 text-green-600'],
      ['Tiền đơn đã nhận', fmtMoney(d.collectedVnd), 'ki-wallet', 'bg-primary/10 text-primary'],
      ['Đơn chờ thanh toán', d.pendingOrders, 'ki-time', 'bg-yellow-500/15 text-yellow-700'],
      ['Thu trong tháng UTC', fmtMoney(d.collectedThisMonthVnd), 'ki-chart-line-up-2', 'bg-green-500/10 text-green-600'],
      ['Giao dịch cần đối soát', d.paymentsToReview, 'ki-shield-search', 'bg-yellow-500/15 text-yellow-700'],
      ['Lượt tìm trong tháng UTC', d.searchesThisMonth, 'ki-magnifier', 'bg-violet-500/10 text-violet-600'],
      ['Crawl đang chạy / chờ', d.crawlBacklog, 'ki-cloud-download', 'bg-primary/10 text-primary'],
    ];
    for (const [label, value, kiCls, chipCls] of kpiDefs) {
      const card = el('article', null, 'kt-card p-4 flex flex-col justify-between gap-3');
      const head = el('div', null, 'flex items-center justify-between gap-2');
      const lbl = el('span', label, 'text-xs font-semibold text-secondary-foreground');
      const iconBox = el('div', null, `inline-flex items-center justify-center size-9 rounded-lg shrink-0 ${chipCls}`);
      iconBox.setAttribute('aria-hidden', 'true');
      iconBox.append(el('i', null, `ki-filled ${kiCls} text-base`));
      head.append(lbl, iconBox);
      const val = el('strong', String(value), 'text-xl font-bold text-mono tabular-nums');
      card.append(head, val);
      root.append(card);
    }
    window.BrandTrackerSkeleton?.reveal(root);

    const hlTotal = $('bt-v95-highlight-total');
    if (hlTotal) hlTotal.textContent = fmtMoney(d.collectedVnd || 0);
    const hlMonth = $('bt-v95-highlight-month');
    if (hlMonth) hlMonth.textContent = `Tháng UTC: ${fmtMoney(d.collectedThisMonthVnd || 0)}`;
    const hlRows = $('bt-v95-highlight-rows');
    if (hlRows) {
      hlRows.replaceChildren();
      for (const [icon, title, val] of [
        ['ki-users', 'Khách hàng & Gói hiệu lực', `${d.activeSubscriptions || 0}/${d.customers || 0} tài khoản`],
        ['ki-magnifier', 'Nghiên cứu tháng UTC', `${d.searchesThisMonth || 0} lượt`],
        ['ki-shield-search', 'Đối soát & Hàng đợi Crawl', `${d.paymentsToReview || 0} đối soát · ${d.crawlBacklog || 0} crawl`],
      ]) {
        const tile = el('div', null, 'border border-dashed border-input rounded-lg p-3 bg-muted/30 flex items-center justify-content-between flex-wrap gap-2.5');
        const ic = el('span', null, 'inline-flex items-center justify-center size-8 rounded-md bg-background border border-border text-primary shrink-0');
        ic.setAttribute('aria-hidden', 'true');
        ic.append(el('i', null, `ki-filled ${icon} text-sm`));
        const meta = el('div', null, 'min-w-0 grid gap-0.5 flex-1');
        meta.append(el('span', title, 'text-xs text-secondary-foreground truncate'), el('strong', val, 'text-sm font-bold text-mono tabular-nums'));
        tile.append(ic, meta);
        hlRows.append(tile);
      }
    }

    const pillsHost = $('bt-v95-readiness-pills');
    if (pillsHost) {
      pillsHost.replaceChildren();
      const sepayOk = Boolean(d.sepayConfigured ?? d.paymentConfigured);
      for (const [txt, ok] of [
        [`SePay: ${sepayOk ? 'Sẵn sàng' : 'Chưa cấu hình'}`, sepayOk],
        [`VNPay: ${d.vnpayConfigured ? 'Sẵn sàng' : 'Chưa cấu hình'}`, Boolean(d.vnpayConfigured)],
        [`Checkout: ${d.checkoutEnabled ? 'Đang mở' : 'Đang đóng'}`, Boolean(d.checkoutEnabled)],
        [`Đăng ký: ${d.registrationEnabled ? 'Đang mở' : 'Tạm đóng'}`, Boolean(d.registrationEnabled)],
      ] as Array<[string, boolean]>) {
        pillsHost.append(el('span', txt, `kt-badge kt-badge-xs kt-badge-outline ${ok ? 'kt-badge-success' : 'kt-badge-warning'}`));
      }
    }
    const readiness = $('admin-readiness');
    if (readiness) {
      readiness.textContent = `SePay: ${d.sepayConfigured ?? d.paymentConfigured ? 'đã cấu hình' : 'chưa cấu hình'} · VNPay: ${d.vnpayConfigured ? 'đã cấu hình' : 'chưa cấu hình'} · Checkout: ${d.checkoutEnabled ? 'đã bật' : 'chưa mở bán'} · Đăng ký: ${d.registrationEnabled ? 'đang mở' : 'đang đóng'}.`;
    }
  }

  function clearAdminRecordTable(root: HTMLElement) {
    window.BrandTrackerAdminUi?.clearTable(root);
    root.replaceChildren();
  }

  function v95Badge(text: string, tone: string) {
    const map: Record<string, string> = {
      success: 'kt-badge-success',
      warning: 'kt-badge-warning',
      primary: 'kt-badge-primary',
      danger: 'kt-badge-destructive',
      neutral: 'kt-badge-secondary',
    };
    const node = el('span', text, `kt-badge kt-badge-sm kt-badge-outline ${map[tone] || 'kt-badge-secondary'}`);
    node.dataset.slot = 'badge';
    return node;
  }

  function v95Detail(card: HTMLElement, label: string) {
    const node = el('details', null, 'group');
    const sum = el('summary', label, 'kt-btn kt-btn-xs kt-btn-outline cursor-pointer list-none inline-flex items-center gap-1.5');
    card.className = 'mt-2.5 p-3 rounded-lg border border-dashed border-input bg-muted/30 grid gap-2.5 min-w-[240px]';
    node.append(sum, card);
    return node;
  }

  function renderCustomerService(user: any) {
    const root = el('div', null, 'grid gap-3 min-w-0');
    const status = el('p', null, 'text-xs text-muted-foreground');
    status.setAttribute('role', 'status');
    const history = el('div', null, 'grid gap-2');
    const planHost = el('div', null, 'grid gap-2');
    const path = '/api/admin/users/' + user.id;
    const labels: Record<string, string> = { Collection: 'Thu thập trực tiếp', Analysis: 'Phân tích', Usage: 'Lượt sử dụng' };

    async function readHistory(page = 1) {
      const result = await api(path + '/usage?page=' + page);
      const periods = el('div', null, 'grid gap-1 text-xs');
      periods.append(el('strong', 'Gói hiện tại và kỳ đã lên lịch', 'text-sm text-mono'));
      if (!result.periods.length) periods.append(el('span', 'Chưa có kỳ gói được cấp.'));
      for (const period of result.periods) {
        periods.append(el('span', `${period.planName} · ${period.searchLimit} lượt · ${fmtDate(period.startsUtc)} – ${fmtDate(period.endsUtc)}`));
      }

      const title = el('strong', 'Lịch sử sử dụng', 'text-sm text-mono');
      const list = el('ul', null, 'grid gap-1 max-h-64 overflow-y-auto');
      for (const entry of result.items) {
        const line = el('li', null, 'flex flex-wrap items-center gap-2 py-1 text-xs');
        line.append(el('span', `${fmtDate(entry.createdUtc)} · ${labels[entry.kind] || labels.Usage} · ${entry.planName || 'Gói miễn phí'}`),
          v95Badge(entry.refunded ? 'Đã hoàn lượt' : 'Đã tính lượt', entry.refunded ? 'neutral' : 'primary'));
        list.append(line);
      }
      const pager = el('div', null, 'flex flex-wrap items-center gap-2');
      const prev = adminButton('Trang trước', () => readHistory(page - 1));
      const next = adminButton('Trang sau', () => readHistory(page + 1));
      prev.disabled = page <= 1;
      next.disabled = page * result.pageSize >= result.total;
      pager.append(prev, el('span', `Trang ${page} · ${result.total} lượt`, 'text-xs'), next);
      history.replaceChildren(periods, title, result.items.length ? list : el('p', 'Chưa ghi nhận lượt sử dụng.', 'text-xs'), pager);
    }

    async function loadPlans() {
      const plans = (await api('/api/admin/plans')).filter((plan: any) => plan.published);
      if (!plans.length) {
        planHost.replaceChildren(el('p', 'Chưa có gói đang mở bán.', 'text-xs'));
        return;
      }
      const select = el('select', null, 'kt-select kt-select-sm w-full') as HTMLSelectElement;
      select.setAttribute('aria-label', 'Gói cấp cho ' + user.email);
      for (const plan of plans) {
        const option = el('option', `${plan.name} · ${plan.durationDays} ngày · ${plan.searchLimit} lượt`);
        option.value = plan.id;
        select.append(option);
      }
      const note = el('textarea', null, 'kt-textarea p-2 text-xs') as HTMLTextAreaElement;
      note.setAttribute('aria-label', 'Lý do cấp gói ' + user.email);
      note.placeholder = 'Lý do cấp gói (10–800 ký tự)';
      note.maxLength = 800;
      let attempt: { operationId: string; planId: string; note: string } | undefined;
      const submit = adminButton('Xác nhận cấp gói', async () => {
        if (note.value.trim().length < 10) { note.focus(); throw Error('Nhập lý do cấp gói từ 10 đến 800 ký tự.'); }
        if (!window.confirm(`Cấp ${select.selectedOptions[0].textContent} cho ${user.email} với số tiền 0 ₫?`)) return;
        if (attempt?.planId !== select.value || attempt.note !== note.value.trim())
          attempt = { operationId: crypto.randomUUID(), planId: select.value, note: note.value.trim() };
        const order = await api(path + '/grant-plan', 'POST', attempt);
        attempt = undefined;
        planHost.replaceChildren();
        status.textContent = `Đã cấp ${order.planName} · Bắt đầu ${fmtDate(order.startsUtc)}.`;
        await readHistory();
      }, 'kt-btn kt-btn-sm kt-btn-primary');
      planHost.replaceChildren(select, note,
        el('p', 'Cấp gói 0 ₫. Kỳ mới bắt đầu sau các kỳ đã được cấp.', 'text-xs text-muted-foreground'), submit);
    }

    const controls = el('div', null, 'flex flex-wrap gap-2');
    controls.append(adminButton('Lịch sử sử dụng', () => readHistory()));
    if (user.role === 'Member' && !user.disabled) controls.append(adminButton('Nâng gói', loadPlans));
    root.append(controls, status, history, planHost);
    return root;
  }

  function showAdminRecordTable(root: HTMLElement, kind: 'users' | 'orders' | 'payments' | 'audit', items: any[]) {
    if (!window.BrandTrackerAdminUi) return;
    const cards = [...root.querySelectorAll<HTMLElement>(':scope>.business-row')];
    const labels = {
      users: ['Khách hàng', ['Khách hàng', 'Vai trò', 'Trạng thái', 'Quản lý']] as const,
      orders: ['Đơn hàng', ['Đơn hàng', 'Khách hàng', 'Giá trị', 'Trạng thái', 'Chi tiết']] as const,
      payments: ['Giao dịch thanh toán', ['Giao dịch', 'Số tiền', 'Trạng thái', 'Đối soát']] as const,
      audit: ['Nhật ký quản trị', ['Thời gian', 'Hành động', 'Nội dung', 'Người thực hiện', 'Đối tượng']] as const,
    };
    const rows = items.map((item, index) => {
      const card = cards[index];
      let cells: any[];
      if (kind === 'users') {
        const cellWrap = el('div', null, 'flex items-center gap-3 min-w-[190px]');
        const mono = el('span', (String(item.name || item.email || 'U').trim()[0] || 'U').toLocaleUpperCase('vi-VN'), 'bt-v95-user-monogram inline-flex items-center justify-center size-9 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold text-xs shrink-0');
        mono.setAttribute('aria-hidden', 'true');
        const h3 = card.querySelector('h3'); if (h3) h3.className = 'text-sm font-semibold text-mono';
        const p = card.querySelector('p'); if (p) p.className = 'text-xs text-muted-foreground';
        const identity = el('div', null, 'grid gap-0.5 min-w-0'); identity.append(h3, p);
        cellWrap.append(mono, identity);
        card.querySelector('small')?.remove();
        const rolePill = v95Badge(item.role === 'Admin' ? 'Quản trị viên' : 'Khách hàng', item.role === 'Admin' ? 'primary' : 'neutral');
        let statusNode: HTMLElement;
        if (item.id !== sessionUser()?.id) {
          const swWrap = el('label', null, 'inline-flex items-center gap-2 cursor-pointer');
          const sw = el('input', null, 'kt-switch') as HTMLInputElement;
          sw.type = 'checkbox';
          sw.checked = !item.disabled;
          sw.setAttribute('aria-label', `${item.disabled ? 'Mở khóa' : 'Khóa'} tài khoản ${item.email}`);
          sw.onchange = () => perform(async () => {
            sw.disabled = true;
            try {
              await api('/api/admin/users/' + item.id, 'POST', { role: item.role, disabled: !sw.checked });
              await loadAdminUsers();
            } catch (err) {
              sw.checked = !sw.checked;
              throw err;
            } finally {
              sw.disabled = false;
            }
          });
          swWrap.append(sw, el('span', item.disabled ? 'Đã khóa' : 'Hoạt động', 'text-xs font-semibold text-foreground whitespace-nowrap'));
          statusNode = swWrap;
        } else {
          statusNode = v95Badge(item.disabled ? 'Đã khóa' : 'Đang hoạt động', item.disabled ? 'warning' : 'success');
        }
        cells = [
          cellWrap,
          rolePill,
          statusNode,
          card.children.length ? v95Detail(card, 'Quản lý tài khoản') : el('span', 'Tài khoản của bạn', 'text-xs text-muted-foreground'),
        ];
      } else if (kind === 'orders') {
        const identity = card.querySelector('h3')!; identity.remove(); identity.className = 'text-sm font-semibold text-mono';
        card.querySelector('p')?.remove(); card.querySelector('p')?.remove();
        const customer = el('div', null, 'grid gap-0.5');
        customer.append(el('strong', item.customerName, 'text-sm font-semibold text-mono'), el('small', item.customerEmail, 'text-xs text-muted-foreground'));
        const amt = el('span', fmtMoney(item.amountVnd), 'font-semibold text-sm text-mono tabular-nums');
        cells = [
          identity,
          customer,
          amt,
          v95Badge(orderState[item.state] || item.state, item.state === 'Paid' ? 'success' : item.state === 'Pending' ? 'warning' : 'neutral'),
          v95Detail(card, 'Chi tiết & xử lý'),
        ];
      } else if (kind === 'payments') {
        card.querySelector('h3')?.remove(); card.querySelector('p')?.remove();
        const txId = el('span', 'SePay ' + item.id, 'font-mono font-semibold text-xs text-mono');
        const amt = el('span', fmtMoney(item.amountVnd), 'font-semibold text-sm text-mono tabular-nums');
        cells = [
          txId,
          amt,
          v95Badge(orderState[item.state] || item.state, item.state === 'Review' ? 'warning' : item.state === 'Applied' ? 'success' : 'neutral'),
          v95Detail(card, 'Xem dữ liệu & đối soát'),
        ];
      } else {
        cells = [
          el('span', fmtDate(item.createdUtc), 'text-xs text-secondary-foreground tabular-nums'),
          v95Badge(auditAction[item.action] || item.action, 'primary'),
          item.note || item.target,
          el('span', item.actorName || item.actorEmail || item.actorId || 'Hệ thống', 'text-xs font-medium text-mono'),
          el('span', item.target || '—', 'font-mono text-xs text-muted-foreground'),
        ];
      }
      return { id: String(item.id || index), cells };
    });
    const [caption, columns] = labels[kind];
    window.BrandTrackerAdminUi.renderTable(root, { caption, columns, rows, emptyText: 'Không có dữ liệu phù hợp với bộ lọc.' });
  }

  async function loadAdminUsers() {
    const root = $('admin-users');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminTable(5, 4));
    const q = $('admin-user-search')?.elements?.q?.value || '';
    const d = await api('/api/admin/users?' + new URLSearchParams({ q, page: String(adminUsersPage) }));
    const items = Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : []), total = d?.total ?? items.length;
    const currentId = sessionUser()?.id;
    clearAdminRecordTable(root);
    for (const u of items) {
      const row = el('article', null, 'business-row');
      row.append(el('h3', u.name), el('p', u.email), el('small', `${u.role === 'Admin' ? 'Quản trị viên' : 'Khách hàng'} · ${u.disabled ? 'Đã khóa' : 'Đang hoạt động'} · ${u.id}`));
      row.append(renderCustomerService(u));
      if (u.id !== currentId) {
        const actions = el('div', null, 'flex flex-wrap items-center gap-2');
        const role = el('select', null, 'kt-select kt-select-sm w-40');
        role.setAttribute('aria-label', 'Vai trò của ' + u.email);
        for (const [value, label] of [['Member', 'Khách hàng'], ['Admin', 'Quản trị viên']]) { const option = el('option', label); option.value = value; role.append(option); }
        role.value = u.role;
        actions.append(role, adminButton('Lưu quyền', async () => { await api('/api/admin/users/' + u.id, 'POST', { role: role.value, disabled: u.disabled }); await loadAdminUsers(); }, 'kt-btn kt-btn-sm kt-btn-primary'));
        if (u.role === 'Member') {
          actions.append(adminButton('Tạo mã khôi phục', async () => {
            const result = await api('/api/admin/users/' + u.id + '/reset', 'POST', {});
            const code = el('div', null, 'business-secret mt-2 p-2.5 rounded-lg border border-primary/30 bg-primary/5 grid gap-1');
            code.append(el('p', 'Chỉ gửi riêng cho chủ tài khoản sau khi xác minh. Mã hết hạn sau 30 phút:', 'text-xs text-secondary-foreground'), el('code', result.token, 'font-mono text-xs font-bold text-primary'));
            row.append(code);
          }));
        }
        row.append(actions);
      }
      root.append(row);
    }
    showAdminRecordTable(root, 'users', items);
    window.BrandTrackerSkeleton?.reveal(root);
    if ($('users-page')) $('users-page').textContent = `Trang ${adminUsersPage} · ${total} tài khoản`;
    if ($('users-prev')) $('users-prev').disabled = adminUsersPage <= 1;
    if ($('users-next')) $('users-next').disabled = adminUsersPage * 50 >= total;
  }

  function syncPlanTierFields() {
    const f = $('plan-form'); if (!f) return;
    const tierSel = f.elements.planTier;
    const bizWrap = $('plan-business-fields');
    if (bizWrap && tierSel) bizWrap.hidden = tierSel.value !== 'Business';
  }

  function editPlan(p: any) {
    const f = $('plan-form'); if (!f) return;
    for (const k of ['id', 'name', 'description', 'priceVnd', 'durationDays', 'searchLimit']) f.elements[k].value = p[k];
    const isBiz = p.planTier === 'Business' || (p.includedSeats || 1) > 1;
    if (f.elements.planTier) f.elements.planTier.value = isBiz ? 'Business' : 'Personal';
    if (f.elements.includedSeats) f.elements.includedSeats.value = p.includedSeats || (isBiz ? 5 : 1);
    if (f.elements.maxSeats) f.elements.maxSeats.value = p.maxSeats || (isBiz ? 50 : 1);
    if (f.elements.extraSeatPriceVnd) f.elements.extraSeatPriceVnd.value = p.extraSeatPriceVnd ?? (isBiz ? 99000 : 0);
    f.elements.published.checked = p.published;
    syncPlanTierFields();
    if ($('plan-form-title')) $('plan-form-title').textContent = 'Chỉnh sửa ' + p.name;
  }

  async function loadAdminPlans() {
    const root = $('admin-plans');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.crmBrands(3));
    const raw = await api('/api/admin/plans'), plans = Array.isArray(raw) ? raw : (raw?.items || []);
    root.replaceChildren();
    for (const p of plans) {
      const isBiz = p.planTier === 'Business' || (p.includedSeats || 1) > 1;
      const card = el('article', null, 'kt-card justify-between bg-muted/20');
      const head = el('div', null, 'kt-card-header py-3 flex-wrap gap-2');
      const left = el('div', null, 'flex items-center gap-2 min-w-0');
      const ic = el('span', null, 'inline-flex items-center justify-center size-8 rounded-lg bg-primary/10 text-primary shrink-0');
      ic.setAttribute('aria-hidden', 'true');
      ic.append(el('i', null, `ki-filled ${isBiz ? 'ki-users' : 'ki-tag'} text-sm`));
      left.append(ic, el('h3', p.name, 'text-sm font-bold text-mono truncate'));
      const headRight = el('div', null, 'flex items-center gap-2 shrink-0');
      const pubWrap = el('label', null, 'inline-flex items-center gap-1.5 cursor-pointer');
      const pubSw = el('input', null, 'kt-switch') as HTMLInputElement;
      pubSw.type = 'checkbox';
      pubSw.checked = Boolean(p.published);
      pubSw.setAttribute('aria-label', `${p.published ? 'Tắt mở bán' : 'Mở bán'} gói ${p.name}`);
      pubSw.title = p.published ? 'Đang mở bán (gạt để tắt)' : 'Đang tắt (gạt để mở bán)';
      pubSw.onchange = () => perform(async () => {
        pubSw.disabled = true;
        try {
          await api('/api/admin/plans/' + p.id + '/state', 'POST', { published: pubSw.checked });
          await loadAdminPlans();
          if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
        } catch (err) {
          pubSw.checked = !pubSw.checked;
          throw err;
        } finally {
          pubSw.disabled = false;
        }
      });
      pubWrap.append(pubSw, el('span', p.published ? 'Mở bán' : 'Đang tắt', 'text-xs font-semibold text-secondary-foreground whitespace-nowrap'));

      const editBtn = el('button', null, 'kt-btn kt-btn-sm kt-btn-icon kt-btn-outline');
      editBtn.type = 'button';
      editBtn.setAttribute('aria-label', 'Chỉnh sửa ' + p.name);
      editBtn.title = `Chỉnh sửa ${p.name}`;
      const editIc = el('i', null, 'ki-filled ki-notepad-edit text-sm');
      editIc.setAttribute('aria-hidden', 'true');
      editBtn.append(editIc);
      editBtn.onclick = () => editPlan(p);

      const delBtn = el('button', null, 'kt-btn kt-btn-sm kt-btn-icon kt-btn-ghost kt-btn-destructive');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Xóa gói ' + p.name);
      delBtn.title = `Xóa gói ${p.name}`;
      const delIc = el('i', null, 'ki-filled ki-trash text-sm');
      delIc.setAttribute('aria-hidden', 'true');
      delBtn.append(delIc);
      delBtn.onclick = () => {
        if (!window.confirm(`Xóa gói “${p.name}”?`)) return;
        perform(async () => {
          delBtn.disabled = true;
          try {
            await api('/api/admin/plans/' + p.id, 'DELETE');
            if ($('message')) $('message').textContent = `Đã xóa gói “${p.name}”.`;
            await loadAdminPlans();
            if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
          } finally {
            delBtn.disabled = false;
          }
        });
      };

      headRight.append(pubWrap, editBtn, delBtn);
      head.append(left, headRight);

      const body = el('div', null, 'kt-card-content grid gap-3 py-4');
      const priceRow = el('div', null, 'flex items-baseline gap-1.5');
      priceRow.append(el('strong', fmtMoney(p.priceVnd), 'text-xl font-bold text-mono tabular-nums'), el('span', `/ ${p.durationDays} ngày`, 'text-xs text-muted-foreground'));
      const desc = el('p', p.description || '', 'text-xs text-secondary-foreground line-clamp-2');
      const stats = el('div', null, 'grid grid-cols-2 gap-2');
      const s1 = el('div', null, 'border border-dashed border-input rounded-md px-2.5 py-1.5 bg-background');
      s1.append(el('div', `${p.searchLimit} lượt`, 'text-xs font-bold text-mono tabular-nums'), el('div', 'Hạn mức / kỳ', 'text-2xs text-muted-foreground'));
      const s2 = el('div', null, 'border border-dashed border-input rounded-md px-2.5 py-1.5 bg-background');
      s2.append(el('div', isBiz ? `${p.includedSeats || 5}–${p.maxSeats || 50} ghế` : '1 tài khoản', 'text-xs font-bold text-mono tabular-nums'), el('div', isBiz ? (p.extraSeatPriceVnd > 0 ? `+${fmtMoney(p.extraSeatPriceVnd)}/ghế` : 'Business Team') : 'Gói cá nhân', 'text-2xs text-muted-foreground'));
      stats.append(s1, s2);
      body.append(priceRow, desc, stats);

      card.append(head, body);
      root.append(card);
    }
    if (!plans.length) {
      const empty = el('div', null, 'md:col-span-2 xl:col-span-3 rounded-xl border border-dashed border-input p-6 text-center text-sm text-secondary-foreground');
      empty.textContent = 'Chưa có gói bán nào. Tạo gói mới ở biểu mẫu bên dưới hoặc dùng nút thêm mẫu ở trên.';
      root.append(empty);
    }
    window.BrandTrackerSkeleton?.reveal(root);
  }

  async function loadDiscounts() {
    const root = $('admin-discounts');
    if (!root) return;
    const raw = await api('/api/admin/discounts'), items = Array.isArray(raw) ? raw : (raw?.items || []);
    root.replaceChildren();
    if (!items.length) {
      root.append(el('div', 'Chưa có mã ưu đãi nào. Tạo mã bên dưới và gạt công tắc Bật khi cần áp dụng.', 'rounded-xl border border-dashed border-input p-4 text-center text-xs text-secondary-foreground'));
      return;
    }
    for (const d of items) {
      const row = el('article', null, 'rounded-xl border border-border bg-muted/20 p-3.5 flex flex-wrap items-center justify-between gap-3');
      const info = el('div', null, 'grid gap-1 min-w-0');
      const enabled = Boolean(d.enabled ?? d.active);
      const pct = d.percent ?? d.percentOff ?? 0;
      const top = el('div', null, 'flex items-center flex-wrap gap-2');
      top.append(
        el('strong', d.code || '—', 'font-mono text-sm font-bold text-mono'),
        el('span', `−${pct}%`, 'kt-badge kt-badge-xs kt-badge-outline kt-badge-primary'),
        el('span', enabled ? 'Đang bật' : 'Đang tắt', `kt-badge kt-badge-xs kt-badge-outline ${enabled ? 'kt-badge-success' : 'kt-badge-secondary'}`),
      );
      info.append(
        top,
        el('p', `${d.name || d.code || 'Chiến dịch ưu đãi'} · ${d.paid ?? d.redeemedCount ?? 0} đã thanh toán · ${d.reserved ?? 0} giữ chỗ / ${d.maxRedemptions ?? 0} lượt`, 'text-xs text-foreground'),
        el('small', `${fmtDate(d.startsUtc || d.createdUtc)} → ${fmtDate(d.endsUtc || d.expiresUtc)} · ${d.firstPurchaseOnly ? 'Chỉ lần mua đầu' : 'Cho phép khách đã mua'}${d.eligibleEmail ? ' · ' + d.eligibleEmail : ''}`, 'text-xs text-muted-foreground tabular-nums'),
      );
      const controls = el('div', null, 'flex items-center gap-2 shrink-0');
      const swWrap = el('label', null, 'inline-flex items-center gap-2 cursor-pointer');
      const sw = el('input', null, 'kt-switch') as HTMLInputElement;
      sw.type = 'checkbox';
      sw.checked = enabled;
      sw.setAttribute('aria-label', `${enabled ? 'Tắt' : 'Bật'} mã ưu đãi ${d.code}`);
      sw.onchange = () => perform(async () => {
        sw.disabled = true;
        try {
          await api('/api/admin/discounts/' + d.id + '/state', 'POST', { enabled: sw.checked });
          await loadDiscounts();
        } catch (err) {
          sw.checked = !sw.checked;
          throw err;
        } finally {
          sw.disabled = false;
        }
      });
      swWrap.append(sw, el('span', enabled ? 'Bật' : 'Tắt', 'text-xs font-semibold text-foreground whitespace-nowrap'));

      const delBtn = el('button', null, 'kt-btn kt-btn-sm kt-btn-icon kt-btn-ghost kt-btn-destructive');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Xóa mã ưu đãi ' + d.code);
      delBtn.title = `Xóa mã ${d.code}`;
      const delIc = el('i', null, 'ki-filled ki-trash text-sm');
      delIc.setAttribute('aria-hidden', 'true');
      delBtn.append(delIc);
      delBtn.onclick = () => {
        if (!window.confirm(`Xóa mã ưu đãi “${d.code}”?`)) return;
        perform(async () => {
          delBtn.disabled = true;
          try {
            await api('/api/admin/discounts/' + d.id, 'DELETE');
            if ($('message')) $('message').textContent = `Đã xóa mã ưu đãi “${d.code}”.`;
            await loadDiscounts();
          } finally {
            delBtn.disabled = false;
          }
        });
      };

      controls.append(swWrap, delBtn);
      row.append(info, controls);
      root.append(row);
    }
  }

  function billingParams(formId: string, page: number) {
    const form = $(formId);
    const data = form ? fields(form) : {};
    const params = new URLSearchParams({ page: String(page) });
    for (const k of ['q', 'state', 'from', 'to']) if (data[k]) params.set(k, String(data[k]));
    return params;
  }

  async function loadAdminOrders() {
    const root = $('admin-orders');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminTable(5, 5));
    const d = await api('/api/admin/orders?' + billingParams('orders-filter', adminOrdersPage));
    const items = Array.isArray(d?.items) ? d.items : (Array.isArray(d) ? d : []), total = d?.total ?? items.length;
    clearAdminRecordTable(root);
    for (const o of items) {
      const row = el('article', null, 'business-row');
      row.append(el('h3', o.code + ' · ' + o.planName), el('p', `${fmtMoney(o.amountVnd)} · ${orderState[o.state] || o.state}`), el('p', `${o.customerName} · ${o.customerEmail}`), el('small', `Tạo lúc ${fmtDate(o.createdUtc)}`, 'text-xs text-muted-foreground block'));
      if (o.paidUtc) row.append(el('p', `Hiệu lực: ${fmtDate(o.startsUtc)} → ${fmtDate(o.endsUtc)}`, 'text-xs font-medium text-foreground'));
      if (o.state === 'Pending') {
        const note = el('textarea', null, 'kt-textarea p-2 text-xs') as HTMLTextAreaElement;
        note.setAttribute('aria-label', 'Ghi chú xử lý ' + o.code);
        note.placeholder = 'Căn cứ xử lý (10–800 ký tự)';
        note.maxLength = 800;
        const reference = el('input', null, 'kt-input kt-input-sm') as HTMLInputElement;
        reference.setAttribute('aria-label', 'Mã giao dịch ' + o.code);
        reference.placeholder = 'Mã giao dịch khi hoàn thành';
        reference.maxLength = 120;
        const actions = el('div', null, 'flex flex-wrap gap-2');
        const resolve = async (complete: boolean) => {
          if (note.value.trim().length < 10) { note.focus(); throw Error('Nhập ghi chú xử lý từ 10 đến 800 ký tự.'); }
          if (complete && !reference.value.trim()) { reference.focus(); throw Error('Nhập mã giao dịch đã xác minh.'); }
          const prompt = complete
            ? `Xác nhận đã nhận ${fmtMoney(o.amountVnd)} cho đơn ${o.code} và cấp quyền theo đơn này?`
            : `Hủy đơn chờ thanh toán ${o.code}?`;
          if (!window.confirm(prompt)) return;
          const payload = complete ? { note: note.value, reference: reference.value } : { note: note.value };
          await api('/api/admin/orders/' + o.id + (complete ? '/complete' : '/cancel'), 'POST', payload);
          const message = $('message');
          if (message) message.textContent = complete ? `Đã hoàn thành đơn ${o.code}.` : `Đã hủy đơn ${o.code}.`;
          await loadAdminOrders();
        };
        actions.append(adminButton('Hoàn thành đơn', () => resolve(true), 'kt-btn kt-btn-sm kt-btn-primary'),
          adminButton('Hủy đơn', () => resolve(false), 'kt-btn kt-btn-sm kt-btn-outline'));
        row.append(el('p', 'Hoàn thành đơn sau khi xác minh đã nhận đủ tiền.', 'text-xs text-muted-foreground'), reference, note, actions);
      }
      if (o.state === 'Paid') {
        const note = el('textarea', null, 'kt-textarea p-2 text-xs');
        note.placeholder = 'Lý do thu hồi quyền sử dụng';
        note.setAttribute('aria-label', 'Lý do thu hồi ' + o.code);
        note.maxLength = 1000;
        row.append(note, adminButton('Thu hồi quyền (không hoàn tiền)', async () => { await api('/api/admin/orders/' + o.id + '/revoke', 'POST', { note: note.value }); await loadAdmin(); }, 'kt-btn kt-btn-sm kt-btn-destructive'));
      }
      if (o.resolutionNote) row.append(el('p', o.resolutionNote, 'text-xs text-secondary-foreground'));
      root.append(row);
    }
    showAdminRecordTable(root, 'orders', items);
    window.BrandTrackerSkeleton?.reveal(root);
    if (!items.length && !window.BrandTrackerAdminUi) root.append(el('p', 'Không có đơn phù hợp với bộ lọc.', 'text-xs text-secondary-foreground'));
    if ($('orders-filter-summary')) $('orders-filter-summary').textContent = `${total} đơn · Đã xác nhận: ${fmtMoney(d?.confirmedGrossVnd || 0)}`;
    if ($('admin-orders-page')) $('admin-orders-page').textContent = `Trang ${adminOrdersPage} · ${total} đơn`;
    if ($('admin-orders-prev')) $('admin-orders-prev').disabled = adminOrdersPage <= 1;
    if ($('admin-orders-next')) $('admin-orders-next').disabled = adminOrdersPage * 50 >= total;
  }

  function renderPaymentActions(row: HTMLElement, p: any) {
    const note = el('textarea', null, 'kt-textarea p-2 text-xs');
    note.placeholder = 'Căn cứ xác minh khách hàng hoặc kết quả xử lý bên ngoài (10–800 ký tự)';
    note.setAttribute('aria-label', 'Ghi chú đối soát ' + p.id);
    note.maxLength = 800;
    row.append(note);
    const preview = el('div', null, 'kt-card p-3 bg-background grid gap-1.5');
    preview.hidden = true;
    if (p.receiverVerified && p.transferType === 'in') {
      const label = el('label', 'Mã đơn cần khớp', 'grid gap-1 text-xs font-semibold text-mono'), code = el('input', null, 'kt-input kt-input-sm font-mono uppercase');
      code.name = 'bt_pay_match_code_' + p.id; code.autocomplete = 'off'; code.setAttribute('data-lpignore', 'true'); code.setAttribute('data-1p-ignore', 'true'); code.setAttribute('data-form-type', 'other');
      code.value = p.orderCode || ''; code.maxLength = 12; code.setAttribute('aria-label', 'Mã đơn đối soát ' + p.id); label.append(code); row.append(label);
      code.oninput = () => { preview.hidden = true; preview.replaceChildren(); };
      row.append(adminButton('Xem trước quyền sẽ cấp', async () => {
        preview.hidden = true; preview.replaceChildren(); const codeValue = code.value.trim().toUpperCase();
        const d = await api('/api/admin/payments/' + p.id + '/preview?' + new URLSearchParams({ orderCode: codeValue }));
        preview.append(
          el('h3', 'Kiểm tra trước khi cấp quyền', 'text-xs font-bold text-mono'),
          el('p', `${d.customer.name} · ${d.customer.email}`, 'text-xs text-foreground'),
          el('p', `${d.orderCode} · ${d.planName} · ${fmtMoney(d.amountVnd)} · ${d.searchLimit} lượt`, 'text-xs font-semibold text-primary'),
          el('p', `${fmtDate(d.expectedStartsUtc)} → ${fmtDate(d.expectedEndsUtc)}`, 'text-xs text-secondary-foreground tabular-nums'),
          el('p', 'Chỉ xác nhận sau khi đã đối chiếu chủ đơn với người chuyển tiền.', 'text-xs text-muted-foreground'),
        );
        preview.append(adminButton('Xác nhận khớp tiền và cấp quyền', async () => { await api('/api/admin/payments/' + p.id + '/apply', 'POST', { orderCode: d.orderCode, note: note.value }); await loadAdmin(); if ($('message')) $('message').textContent = 'Đã đối soát và cấp quyền. Nhật ký đã lưu.'; }, 'kt-btn kt-btn-sm kt-btn-primary'));
        preview.hidden = false;
      }, 'kt-btn kt-btn-sm kt-btn-outline'));
    }
    row.append(preview, adminButton('Ghi nhận đã xử lý bên ngoài (không cấp quyền)', async () => { await api('/api/admin/payments/' + p.id + '/review', 'POST', { note: note.value }); await loadAdmin(); }));
  }

  async function loadPayments() {
    const root = $('admin-payments');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminTable(4, 4));
    const data = await api('/api/admin/payments?' + billingParams('payments-filter', adminPaymentsPage));
    const items = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []), total = data?.total ?? items.length;
    clearAdminRecordTable(root);
    for (const p of items) {
      const row = el('article', null, 'business-row');
      row.append(el('h3', `SePay ${p.id} · ${fmtMoney(p.amountVnd)}`), el('p', orderState[p.state] || p.state), el('small', `${p.reference || 'Không có mã tham chiếu'} · nhận lúc ${fmtDate(p.receivedUtc)}`, 'text-xs text-muted-foreground block'));
      if (p.reason) row.append(el('p', `${p.state === 'Review' ? 'Lý do cần đối soát' : 'Lý do cần đối soát ban đầu'}: ${paymentReason[p.reason] || p.reason}`, 'text-xs font-medium text-yellow-800 dark:text-yellow-300'));
      row.append(el('p', p.orderCode ? `${p.orderCode} · ${p.customerName} · ${p.customerEmail}` : 'Chưa gắn với đơn hàng', 'text-xs text-foreground'), el('p', p.receiverVerified ? `Đã xác minh tài khoản nhận, đuôi ${p.accountSuffix}` : 'Chưa có xác minh tài khoản nhận', 'text-xs text-secondary-foreground'));
      if (p.transferContent) row.append(el('blockquote', p.transferContent, 'border-l-2 border-primary pl-2.5 py-1 text-xs font-mono text-mono bg-background rounded-r'));
      if (p.resolvedUtc) row.append(el('p', `Xử lý lúc ${fmtDate(p.resolvedUtc)} · ${p.resolvedByName || 'Hệ thống'}`, 'text-xs text-muted-foreground'));
      if (p.resolutionNote) row.append(el('p', p.resolutionNote, 'text-xs text-secondary-foreground'));
      if (p.state === 'Review') renderPaymentActions(row, p);
      root.append(row);
    }
    showAdminRecordTable(root, 'payments', items);
    window.BrandTrackerSkeleton?.reveal(root);
    if (!items.length && !window.BrandTrackerAdminUi) root.append(el('p', 'Không có giao dịch phù hợp với bộ lọc.', 'text-xs text-secondary-foreground'));
    if ($('payments-page')) $('payments-page').textContent = `Trang ${adminPaymentsPage} · ${total} giao dịch`;
    if ($('payments-prev')) $('payments-prev').disabled = adminPaymentsPage <= 1;
    if ($('payments-next')) $('payments-next').disabled = adminPaymentsPage * 50 >= total;
  }

  async function loadAudit() {
    const root = $('admin-audit');
    if (!root) return;
    if (!root.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(root, window.BrandTrackerSkeleton.adminTable(5, 5));
    const q = $('audit-filter')?.elements?.q?.value || '';
    const raw = await api('/api/admin/audit?' + new URLSearchParams({ page: String(adminAuditPage), q }));
    const rows = Array.isArray(raw) ? raw : (raw?.items || []);
    clearAdminRecordTable(root);
    for (const a of rows) {
      const row = el('article', null, 'business-row');
      row.append(el('strong', a.action), el('p', a.note || a.target), el('small', `${fmtDate(a.createdUtc)} · ${a.actorId || 'Hệ thống'} · ${a.target}`));
      root.append(row);
    }
    showAdminRecordTable(root, 'audit', rows);
    window.BrandTrackerSkeleton?.reveal(root);
    if ($('audit-page')) $('audit-page').textContent = 'Trang ' + adminAuditPage;
    if ($('audit-prev')) $('audit-prev').disabled = adminAuditPage <= 1;
    if ($('audit-next')) $('audit-next').disabled = rows.length < 50;
  }

  async function loadAdminSection(section: string) {
    if (!isAdmin()) return;
    if (section === 'overview') await loadAdminOverviewOnly();
    else if (section === 'customers') await loadAdminUsers();
    else if (section === 'plans') await Promise.all([loadAdminPlans(), loadDiscounts(), loadAdminBillingGateways()]);
    else if (section === 'orders') await loadAdminOrders();
    else if (section === 'payments') await loadPayments();
    else if (section === 'audit') await loadAudit();
    else if (section === 'collection') await Promise.allSettled([typeof refreshRuns === 'function' ? refreshRuns() : null, typeof loadSchedules === 'function' ? loadSchedules() : null]);
  }

  async function loadAdmin() {
    if (!isAdmin()) return;
    await loadAdminOverviewOnly();
    await Promise.all([loadAdminUsers(), loadAdminPlans(), loadAdminOrders(), loadPayments(), loadAudit(), loadDiscounts(), loadAdminBillingGateways()]);
    window.BrandTrackerReactive?.markFresh('admin');
  }

  function setupAdminRecords() {
    const root = document.querySelector<HTMLElement>('[data-page="admin"]');
    if (!root || root.dataset.btAdminRecordsBound === '1') return;
    root.dataset.btAdminRecordsBound = '1';

    $('bt-overview-open-aws')?.addEventListener('click', () => { window.__btAdminConfigKind = 'aws-service-hub'; adminPanel('system-config'); });
    $('bt-overview-open-cms')?.addEventListener('click', () => { window.__btAdminConfigKind = 'site-identity'; adminPanel('system-config'); });
    $('bt-overview-open-gateways')?.addEventListener('click', () => { adminPanel('plans'); setTimeout(() => document.getElementById('admin-billing-gateways-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); });

    if ($('billing-gateways-form')) bindAdminForm('billing-gateways-form', async (data, form) => {
      await api('/api/admin/billing-gateways', 'PUT', {
        checkoutEnabled: form.elements.checkoutEnabled.checked,
        bankName: data.bankName || '',
        bankAccount: data.bankAccount || '',
        bankAccountName: data.bankAccountName || '',
        sePayWebhookKey: data.sePayWebhookKey || null,
        clearSePayWebhookKey: false,
        vnPayEnabled: form.elements.vnPayEnabled.checked,
        vnPayTmnCode: data.vnPayTmnCode || '',
        vnPayHashSecret: data.vnPayHashSecret || null,
        clearVnPayHashSecret: false,
        vnPayPaymentUrl: data.vnPayPaymentUrl || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
        vnPayReturnUrl: data.vnPayReturnUrl || '',
      });
      await loadAdmin();
      if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
      if ($('message')) $('message').textContent = 'Đã lưu cấu hình cổng thanh toán VietQR / VNPay.';
    });

    if ($('admin-refresh')) $('admin-refresh').onclick = () => perform(loadAdmin);
    document.querySelectorAll<HTMLElement>('[data-admin-tab]').forEach((b) => { b.onclick = () => adminPanel(b.dataset.adminTab || 'customers'); });
    document.querySelectorAll<HTMLElement>('[data-admin-panel]').forEach((n) => { n.hidden = n.dataset.adminPanel !== 'customers'; });
    document.querySelectorAll<HTMLElement>('[data-admin-tab]').forEach((n) => { n.setAttribute('aria-pressed', String(n.dataset.adminTab === 'customers')); });

    bindAdminForm('admin-user-search', async () => { adminUsersPage = 1; await loadAdminUsers(); });
    bindAdminForm('orders-filter', async () => { adminOrdersPage = 1; await loadAdminOrders(); });
    bindAdminForm('audit-filter', async () => { adminAuditPage = 1; await loadAudit(); });
    bindAdminForm('payments-filter', async () => { adminPaymentsPage = 1; await loadPayments(); });

    if ($('payments-prev')) $('payments-prev').onclick = () => perform(async () => { adminPaymentsPage--; await loadPayments(); });
    if ($('payments-next')) $('payments-next').onclick = () => perform(async () => { adminPaymentsPage++; await loadPayments(); });
    for (const [id, work] of [
      ['users-prev', () => { adminUsersPage--; return loadAdminUsers(); }],
      ['users-next', () => { adminUsersPage++; return loadAdminUsers(); }],
      ['admin-orders-prev', () => { adminOrdersPage--; return loadAdminOrders(); }],
      ['admin-orders-next', () => { adminOrdersPage++; return loadAdminOrders(); }],
      ['audit-prev', () => { adminAuditPage--; return loadAudit(); }],
      ['audit-next', () => { adminAuditPage++; return loadAudit(); }],
    ] as Array<[string, () => Promise<any>]>) {
      const btn = $(id);
      if (btn) btn.onclick = () => perform(work);
    }

    $('plan-tier-select')?.addEventListener('change', () => {
      const f = $('plan-form');
      if (f?.elements.planTier?.value === 'Business' && Number(f.elements.includedSeats.value) <= 1) {
        f.elements.includedSeats.value = '5';
        f.elements.maxSeats.value = '50';
        if (!Number(f.elements.extraSeatPriceVnd.value)) f.elements.extraSeatPriceVnd.value = '99000';
      }
      syncPlanTierFields();
    });

    const installBizBtn = $('install-business-template');
    if (installBizBtn) installBizBtn.onclick = () => perform(async () => {
      await api('/api/admin/plans/install-business-template', 'POST', {});
      await loadAdminPlans();
      if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
      if ($('message')) $('message').textContent = 'Đã thêm mẫu gói Business Team (5 ghế). Gạt công tắc trên thẻ gói để mở bán ngay khi sẵn sàng.';
    });

    bindAdminForm('plan-form', async (data, form) => {
      const isBiz = data.planTier === 'Business';
      const input = {
        name: data.name,
        description: data.description,
        priceVnd: Number(data.priceVnd),
        durationDays: Number(data.durationDays),
        searchLimit: Number(data.searchLimit),
        published: form.elements.published.checked,
        planTier: isBiz ? 'Business' : 'Personal',
        includedSeats: isBiz ? Number(data.includedSeats || 5) : 1,
        maxSeats: isBiz ? Number(data.maxSeats || 50) : 1,
        extraSeatPriceVnd: isBiz ? Number(data.extraSeatPriceVnd || 0) : 0,
      };
      await api('/api/admin/plans' + (data.id ? '/' + data.id : ''), data.id ? 'PUT' : 'POST', input);
      form.reset(); form.elements.id.value = ''; syncPlanTierFields();
      if ($('plan-form-title')) $('plan-form-title').textContent = 'Tạo gói mới';
      await loadAdminPlans();
      if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
    });

    if ($('plan-new')) $('plan-new').onclick = () => {
      const f = $('plan-form'); if (!f) return;
      f.reset(); f.elements.id.value = ''; syncPlanTierFields();
      if ($('plan-form-title')) $('plan-form-title').textContent = 'Tạo gói mới';
    };

    if ($('install-plan-templates')) $('install-plan-templates').onclick = () => perform(async () => {
      const button = $('install-plan-templates');
      button.disabled = true;
      try {
        const r = await api('/api/admin/plan-templates', 'POST', {});
        if ($('message')) $('message').textContent = `Đã tạo ${r.created} gói đề xuất. Gạt công tắc trên từng gói để mở bán.`;
        await loadAdminPlans();
      } finally {
        button.disabled = false;
      }
    });

    if ($('discount-launch-preset')) $('discount-launch-preset').onclick = () => {
      const f = $('discount-form'); if (!f) return;
      f.elements.code.value = 'LAUNCH20';
      f.elements.name.value = 'Ưu đãi ra mắt · lần mua đầu';
      f.elements.percent.value = 20;
      f.elements.maxRedemptions.value = 100;
      f.elements.firstPurchaseOnly.checked = true;
      const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16), now = new Date();
      f.elements.starts.value = local(now);
      f.elements.ends.value = local(new Date(now.getTime() + 30 * 86400000));
    };

    bindAdminForm('discount-form', async (data, form) => {
      const starts = new Date(data.starts), ends = new Date(data.ends);
      if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime())) throw Error('Chọn thời gian bắt đầu và kết thúc.');
      await api('/api/admin/discounts', 'POST', {
        code: data.code,
        name: data.name,
        percent: Number(data.percent),
        maxRedemptions: Number(data.maxRedemptions),
        startsUtc: starts.toISOString(),
        endsUtc: ends.toISOString(),
        firstPurchaseOnly: form.elements.firstPurchaseOnly.checked,
        eligibleEmail: data.eligibleEmail || null,
        planId: data.planId || null,
      });
      form.reset();
      if ($('message')) $('message').textContent = 'Đã lưu ưu đãi ở trạng thái tắt. Kiểm tra điều kiện trước khi bật.';
      await loadDiscounts();
    });
  }

  Object.assign(window, {
    adminPanel,
    loadAdminBillingGateways,
    loadAdminOverviewOnly,
    loadAdminSection,
    loadAdmin,
    loadAdminUsers,
    loadAdminPlans,
    loadDiscounts,
    loadAdminOrders,
    loadPayments,
    loadAudit,
    setupAdminRecords,
  });
})();
