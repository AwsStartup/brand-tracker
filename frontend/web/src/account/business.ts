/* Web Product account session, workspace RBAC, plans, subscriptions & checkout controller. */
let accountState: any = null, csrfToken: string | null = null, checkoutTimer: any = null;
let subscriptionState: any = null, checkoutOrder: any = null, latestPlansCatalog: any = null, businessReady = false, checkoutRequest = 0;

const money = (v: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(v);
const businessDate = (v: any) => v ? new Date(v.endsWith('Z') ? v : v + 'Z').toLocaleString('vi-VN') : '—';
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

async function businessCsrf() {
  if (accountState?.enabled === false) return null;
  if (!csrfToken) {
    const r = await fetch('/api/account/csrf');
    if (!r.ok) throw Error('Chưa kết nối được phiên bảo mật. Hãy tải lại trang.');
    csrfToken = (await r.json()).token;
  }
  return csrfToken;
}

const fields = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));
function businessButton(label: string, work: () => Promise<any>, cls = 'kt-btn kt-btn-sm kt-btn-outline') {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = () => perform(async () => {
    b.disabled = true;
    try { await work(); }
    finally { b.disabled = false; }
  });
  return b;
}
function bindForm(id: string, work: (data: Record<string, any>, form: any) => Promise<any>) {
  const node = $(id);
  if (!node) return;
  node.onsubmit = (e: Event) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const submit = form.querySelector('button:not([type="button"])') || form.querySelector('button');
    perform(async () => {
      if (submit) submit.disabled = true;
      try { await work(fields(form), form); }
      finally { if (submit) submit.disabled = false; }
    });
  };
}

function applyWorkspaceRbacNav(ws: any, enabled: boolean, admin: boolean) {
  const isMember = Boolean(enabled && !admin && ws && !ws.isOwner);
  const perms = new Set(ws?.permissions || []);
  const canAnalysis = !isMember || perms.has('analysis.run');
  const canManual = !isMember || perms.has('collection.manual');
  const canSchedule = !isMember || perms.has('collection.schedule');
  const canEvidence = !isMember || perms.has('evidence.read');
  document.querySelectorAll('[data-bt-accordion="analysis"]').forEach((n) => { n.hidden = !canAnalysis; });
  document.querySelectorAll('[data-nav="collect"]').forEach((n) => { const item = n.closest('.menu-item'); if (item) item.hidden = !canManual; else n.hidden = !canManual; });
  document.querySelectorAll('[data-nav="research"]').forEach((n) => { const item = n.closest('.menu-item'); if (item) item.hidden = !canSchedule; });
  document.querySelectorAll('[data-bt-accordion="collection"]').forEach((n) => { n.hidden = !canManual && !canSchedule; });
  document.querySelectorAll('[data-route="conversations"]').forEach((n) => { const item = n.closest('.menu-item'); if (item) item.hidden = !canEvidence; });
  const secBtn = $('bt-toolbar-secondary'); if (secBtn) secBtn.hidden = !canManual;
}

async function refreshAccount() {
  accountState = await api('/api/account/me');
  const u = accountState.user, admin = u?.role === 'Admin';
  const previousOwner = window.businessSession?.user?.id;
  window.businessSession = accountState;
  const accLabel = $('account-nav-label') || $('account-nav');
  if (accLabel) accLabel.textContent = u ? 'Tài khoản & thông báo' : 'Đăng nhập';
  if ($('admin-nav')) $('admin-nav').hidden = !admin;
  const userGuideButton = $('bt-open-user-guide');
  if (userGuideButton) userGuideButton.hidden = !u;
  if (previousOwner !== u?.id) {
    subscriptionState = null;
    checkoutOrder = null;
    checkoutRequest++;
    clearTimeout(checkoutTimer);
    window.BrandTrackerAccountUi.publish({ entitlement: null, orders: [], checkout: null, quote: null, checkoutStatus: '' });
  }
  for (const node of document.querySelectorAll('[data-nav="sources"],[data-route="sources"]')) node.hidden = Boolean(accountState.enabled);
  for (const node of document.querySelectorAll('.analysis-controls')) node.hidden = accountState.enabled && !admin;
  const audPanel = $('audience-form')?.closest('.panel');
  if (audPanel) audPanel.hidden = accountState.enabled && !admin;
  document.querySelectorAll('[data-nav="audiences"]').forEach((node) => { node.hidden = accountState.enabled && !admin; });
  const ws = accountState.activeWorkspace || null;
  applyWorkspaceRbacNav(ws, accountState.enabled, admin);
  const wsRoleMap: Record<string, string> = {
    Owner: 'Chủ không gian',
    Manager: 'Quản lý đội ngũ',
    Analyst: 'Chuyên viên phân tích',
    Responder: 'Nhân sự xử lý Kanban',
    Viewer: 'Thành viên xem báo cáo',
  };
  const e = accountState.entitlement;
  window.BrandTrackerAccountUi.publish({
    activeWorkspace: ws,
    workspaces: accountState.workspaces || [],
    profile: u
      ? {
          id: u.id,
          name: u.name,
          email: u.email,
          role: admin ? 'Quản trị viên' : (ws && !ws.isOwner ? `${wsRoleMap[ws.role] || ws.role} · ${ws.name}` : 'Tài khoản nghiên cứu'),
          entitlement: admin ? 'Admin vận hành thư viện; không tính vào hạn mức khách hàng.' : (e ? `${e.plan} · đã dùng ${e.used}/${e.limit} lượt · kỳ kết thúc ${businessDate(e.end)}` : ''),
          pricing: { title: 'Xem gói dịch vụ', run: () => showPage('pricing') },
          signOut: {
            title: 'Đăng xuất',
            run: () => perform(async () => {
              await api('/api/account/logout', 'POST', {});
              await transitionSessionState('account');
            }),
          },
        }
      : null,
  });
  window.dispatchEvent(new CustomEvent('brandtracker:workspace-context', { detail: { user: u, activeWorkspace: ws, workspaces: accountState.workspaces || [] } }));
  if (u && !admin) {
    const subscription = await api('/api/billing/subscription');
    if (accountState.user?.id === u.id) {
      subscriptionState = subscription;
      renderSubscription(subscription);
    }
  } else {
    subscriptionState = null;
    window.BrandTrackerAccountUi.publish({ entitlement: null });
  }
  return accountState;
}

function renderSubscription(s: any) {
  const e = s.current, p = s.pendingOrder;
  const quotaNote = !s.remaining
    ? 'Bạn đã hết lượt trong kỳ này. Các kỳ mua trước chỉ mở lượt khi đến ngày bắt đầu; gia hạn không cộng lượt vào kỳ hiện tại.'
    : e.limit && s.remaining / e.limit <= 0.2 ? 'Bạn còn tối đa 20% lượt trong kỳ. Hãy ưu tiên những câu hỏi cần nghiên cứu.' : '';
  const endsSoon = e.orderId && new Date(e.end.endsWith('Z') ? e.end : e.end + 'Z').getTime() - Date.now() < 3 * 86400000;
  window.BrandTrackerAccountUi.publish({
    entitlement: {
      plan: e.plan,
      remaining: s.remaining,
      used: e.used,
      limit: e.limit,
      period: `${e.orderId ? 'Gói có hiệu lực đến' : 'Kỳ miễn phí kết thúc'} ${businessDate(e.end)}.`,
      quotaNote,
      expiryNote: endsSoon ? (s.upcomingCount ? 'Gói hiện tại sắp hết hạn. Kỳ đã mua sẽ bắt đầu theo lịch bên dưới.' : 'Gói sắp hết hạn. Sau đó tài khoản trở về phần miễn phí còn lại trong tháng.') : '',
      upcomingCount: s.upcomingCount,
      upcomingPeriods: (s.upcoming || []).map((period: any) => ({
        code: period.code,
        name: `${period.planName} · ${period.searchLimit} lượt`,
        period: `${businessDate(period.startsUtc)} → ${businessDate(period.endsUtc)}`,
      })),
      pendingOrder: p
        ? {
            label: `Đơn ${p.code} đang chờ chuyển khoản ${money(p.amountVnd)}. Hạn ${businessDate(p.expiresUtc)}.`,
            action: { title: 'Tiếp tục thanh toán', run: () => perform(async () => renderCheckout(await api('/api/billing/orders/' + p.id))) },
          }
        : undefined,
      refresh: { title: 'Cập nhật lượt sử dụng', run: () => perform(refreshAccount) },
    },
  });
}

async function loadPlans() {
  const result = await api('/api/billing/plans');
  const pricingNote = result.checkoutEnabled
    ? (result.vnpayEnabled && result.sepayEnabled
        ? 'Hỗ trợ VietQR & VNPay tự động.'
        : result.vnpayEnabled
          ? 'Hỗ trợ thanh toán VNPay tự động.'
          : 'Hỗ trợ chuyển khoản VietQR tự động.')
    : 'Đang mở dùng thử miễn phí.';
  const plans: any[] = [{
    id: 'free',
    label: 'Dùng thử',
    name: 'Free',
    price: 'Miễn phí',
    description: 'Dùng thử cá nhân',
    descriptionInfo: 'Đặt câu hỏi theo thương hiệu và kiểm tra bằng chứng gốc miễn phí mỗi tháng.',
    quota: `${result.freeSearchLimit} lượt / tháng`,
    quotaInfo: 'Làm mới tự động vào đầu mỗi tháng theo múi giờ quốc tế (UTC).',
    seats: '1 thành viên',
    seatsInfo: '',
    isBusiness: false,
    action: {
      title: accountState?.user ? 'Bắt đầu ngay' : 'Dùng miễn phí',
      run: () => showPage(accountState?.user ? 'explore' : 'account'),
    },
  }];
  const proposed = !result.plans.length;
  const sourcePlans = proposed ? [...(result.proposals || []), ...(result.businessProposal ? [result.businessProposal] : [])] : result.plans;
  latestPlansCatalog = {
    plans: sourcePlans,
    proposed,
    checkoutEnabled: Boolean(result.checkoutEnabled),
    sepayEnabled: Boolean(result.checkoutEnabled) && result.sepayEnabled !== false,
    vnpayEnabled: Boolean(result.checkoutEnabled && result.vnpayEnabled),
    reservedPlanId: subscriptionState?.reservedPlanId || null,
  };
  for (const p of sourcePlans) {
    const recommended = p.recommended || (result.proposals || []).some((x: any) => x.id === p.id && x.recommended);
    const reserved = subscriptionState?.reservedPlanId, otherPlan = reserved && reserved !== p.id;
    const pendingOrder = subscriptionState?.pendingOrder, samePending = pendingOrder?.planId === p.id;
    const isBiz = p.planTier === 'Business' || (p.includedSeats || 1) > 1;
    const incSeats = p.includedSeats || 1, maxSeats = p.maxSeats || incSeats, extraPrice = p.extraSeatPriceVnd || 0;
    const seatsText = isBiz ? `${incSeats} thành viên` : '1 thành viên';
    const seatsInfo = isBiz && maxSeats > incSeats
      ? `Có thể mở rộng tối đa ${maxSeats} thành viên${extraPrice > 0 ? ` (+${money(extraPrice)}/ghế)` : ''}.`
      : '';
    plans.push({
      id: p.id,
      label: proposed ? 'Dự kiến' : isBiz ? 'Đội ngũ' : recommended ? 'Phổ biến' : `${p.durationDays} ngày`,
      name: p.name,
      price: money(p.priceVnd),
      term: `/ ${p.durationDays} ngày`,
      description: p.description,
      quota: `${p.searchLimit} lượt / kỳ`,
      quotaInfo: isBiz ? 'Tổng lượt dùng chung cho tất cả thành viên trong nhóm.' : '',
      seats: seatsText,
      seatsInfo,
      isBusiness: isBiz,
      includedSeats: incSeats,
      maxSeats,
      extraSeatPriceVnd: extraPrice,
      featured: recommended,
      note: reserved === p.id
        ? `Nối tiếp sau ${businessDate(subscriptionState.paidUntilUtc)}`
        : otherPlan ? 'Đang dùng gói khác' : '',
      noteInfo: reserved === p.id
        ? `Kỳ mới tự bắt đầu sau ${businessDate(subscriptionState.paidUntilUtc)}, không cộng dồn lượt vào kỳ hiện tại.`
        : otherPlan ? 'Bạn đang có gói khác còn hiệu lực. Có thể đổi gói sau khi kỳ hiện tại kết thúc.' : '',
      action: {
        title: proposed ? 'Chưa mở bán' : samePending ? 'Thanh toán tiếp' : reserved === p.id ? 'Mua kỳ tiếp' : 'Chọn gói',
        disabled: !!(proposed || otherPlan),
        run: () => perform(async () => {
          if (samePending && accountState?.user) renderCheckout(await api('/api/billing/orders/' + pendingOrder.id));
          else await reviewPurchase(p, latestPlansCatalog);
        }),
      },
    });
  }
  window.BrandTrackerAccountUi.publish({ plans, pricingNote });
}

function copyTransfer(title: string, value: any) {
  return {
    title,
    run: () => perform(async () => {
      if (!navigator.clipboard?.writeText) throw Error('Trình duyệt chưa hỗ trợ sao chép tại địa chỉ này. Hãy chọn và sao chép giá trị hiển thị.');
      await navigator.clipboard.writeText(String(value));
      $('message').textContent = 'Đã sao chép. Hãy kiểm tra lại trong ứng dụng ngân hàng trước khi chuyển.';
    }),
  };
}

function businessPageChanged(name: string) {
  clearTimeout(checkoutTimer);
  if (businessReady && name === 'account') perform(async () => { await refreshAccount(); if (accountState?.user) await loadMyOrders(); });
  if (businessReady && name === 'pricing') { perform(async () => { await refreshAccount(); await loadPlans(); if (accountState?.user) await loadMyOrders(); }); scheduleCheckout(); }
}

function scheduleCheckout() {
  clearTimeout(checkoutTimer);
  if (checkoutOrder?.state === 'Pending' && activePage === 'pricing' && !document.hidden) {
    checkoutTimer = setTimeout(() => updateCheckout(false), 7000);
  }
}

async function updateCheckout(manual: boolean) {
  const id = checkoutOrder?.id;
  if (!id) return;
  const request = ++checkoutRequest;
  try {
    const fresh = await api('/api/billing/orders/' + id);
    if (request !== checkoutRequest || checkoutOrder?.id !== id || activePage !== 'pricing') return;
    if (fresh.order.state !== checkoutOrder.state) {
      renderCheckout(fresh);
      await refreshAccount();
      await loadMyOrders();
      await loadPlans();
    } else {
      window.BrandTrackerAccountUi.publish({ checkoutStatus: 'Chưa nhận xác nhận thanh toán. Hệ thống sẽ kiểm tra tiếp tự động.' });
    }
  } catch (error: any) {
    if (request === checkoutRequest && checkoutOrder?.id === id && activePage === 'pricing') {
      window.BrandTrackerAccountUi.publish({ checkoutStatus: manual ? error.message : 'Chưa kết nối được. Hệ thống sẽ thử lại; bạn không cần chuyển khoản lần nữa.' });
    }
  } finally {
    if (request === checkoutRequest) scheduleCheckout();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(checkoutTimer);
  else scheduleCheckout();
});

function renderCheckout(data: any) {
  clearTimeout(checkoutTimer);
  checkoutRequest++;
  const o = data.order, b = data.bank || {}, gateways = data.gateways || { sepay: Boolean(b.bankAccount), vnpay: false };
  checkoutOrder = o;
  const query = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const gatewayResult = query.get('gateway') === 'vnpay' ? query.get('result') : null;
  const notices: Record<string, string> = {
    paid: 'Giao dịch VNPay thành công! Gói dịch vụ đã được kích hoạt tự động.',
    cancelled: 'Bạn đã hủy giao dịch trên cổng VNPay. Đơn hàng vẫn còn hiệu lực để thanh toán lại.',
    review: 'Giao dịch VNPay đã ghi nhận và đang chờ đối soát bảo vệ.',
  };
  const pending = o.state === 'Pending';
  const bank = pending && (gateways.sepay || b.bankAccount)
    ? {
        name: `${b.bankName || ''} · Chủ tài khoản: ${b.bankAccountName || ''}`,
        account: b.bankAccount || '',
        code: o.code,
        qr: b.vietQrUrl,
        copyActions: [
          copyTransfer('Sao chép tài khoản', b.bankAccount),
          copyTransfer('Sao chép số tiền', o.amountVnd),
          copyTransfer('Sao chép nội dung', o.code),
        ],
      }
    : undefined;
  const vnPay = pending && gateways.vnpay
    ? {
        title: 'Thanh toán qua VNPay →',
        run: () => perform(async () => {
          const response = await api('/api/billing/orders/' + o.id + '/vnpay', 'POST', {});
          if (response?.paymentUrl) location.assign(response.paymentUrl);
        }),
      }
    : undefined;
  const actions = pending
    ? [
        { title: 'Kiểm tra thanh toán', run: () => updateCheckout(true) },
        {
          title: 'Hủy đơn',
          run: () => perform(async () => {
            const owner = accountState?.user?.id;
            checkoutRequest++;
            await api('/api/billing/orders/' + o.id + '/cancel', 'POST', {});
            const fresh = await api('/api/billing/orders/' + o.id);
            if (owner !== accountState?.user?.id || checkoutOrder?.id !== o.id) return;
            renderCheckout(fresh);
            await refreshAccount();
            await loadPlans();
            await loadMyOrders();
          }),
        },
      ]
    : undefined;
  window.BrandTrackerAccountUi.publish({
    quote: null,
    checkoutStatus: pending ? 'Đang chờ xác nhận thanh toán tự động (SePay / VNPay). Tự kiểm tra mỗi 7 giây.' : '',
    checkout: {
      status: orderState[o.state] || o.state,
      title: `${o.planName} · ${money(o.amountVnd)}`,
      discount: o.discountVnd > 0 ? `Giá gốc ${money(o.listPriceVnd)} · Ưu đãi ${o.discountCode}: −${money(o.discountVnd)}` : '',
      gatewayNotice: query.get('gateway') === 'vnpay'
        ? (gatewayResult && Object.hasOwn(notices, gatewayResult) ? notices[gatewayResult] : 'Giao dịch VNPay chưa hoàn tất. Bạn có thể thử lại hoặc quét mã VietQR.')
        : (o.state === 'Paid' && Number(o.amountVnd) === 0 && o.discountCode
          ? 'Ưu đãi 100% đã được áp dụng — gói dịch vụ đã kích hoạt miễn phí ngay lập tức.'
          : ''),
      bank,
      vnPay,
      actions,
      close() {
        clearTimeout(checkoutTimer);
        checkoutOrder = null;
        checkoutRequest++;
        window.BrandTrackerAccountUi.publish({ checkout: null, quote: null, checkoutStatus: '' });
      },
      invoiceAction: o.id ? { title: 'Mở hóa đơn đầy đủ →', run: () => showPage('/invoices/' + o.id) } : undefined,
      note: pending
        ? `Hạn thanh toán: ${businessDate(o.expiresUtc)}`
        : o.state === 'Paid'
          ? `Quyền sử dụng từ ${businessDate(o.startsUtc)} đến ${businessDate(o.endsUtc)}.`
          : 'Đơn không còn nhận thanh toán tự động. Nếu đã chuyển tiền, hãy liên hệ quản trị viên kèm mã đơn.',
    },
  });
  if (activePage !== 'pricing') showPage('pricing');
  scheduleCheckout();
}

async function loadMyOrders() {
  const owner = accountState?.user?.id;
  if (!owner) return;
  const orders = await api('/api/billing/orders');
  if (accountState?.user?.id !== owner) return;
  window.BrandTrackerAccountUi.publish({
    orders: orders.map((o: any) => ({
      code: o.code,
      title: o.planName,
      amount: money(o.amountVnd),
      status: orderState[o.state] || o.state,
      created: businessDate(o.createdUtc),
      action: { title: 'Xem đơn', run: () => perform(async () => renderCheckout(await api('/api/billing/orders/' + o.id))) },
    })),
  });
}

function finishBootGate(state: any) {
  if (typeof window === 'undefined') return;
  window.btSessionReady = true;
  document.documentElement?.removeAttribute?.('data-bt-boot-pending');
  if (state?.user?.role !== 'Admin') {
    document.documentElement?.removeAttribute?.('data-bt-boot-surface');
  }
  window.dispatchEvent?.(new CustomEvent('brandtracker:session-ready', { detail: state }));
}

function canBootEvidence(state: any) {
  const ws = state?.activeWorkspace;
  if (!state?.enabled || state?.user?.role === 'Admin' || !ws || ws.isOwner) return true;
  return new Set(ws.permissions || []).has('evidence.read');
}

function markBootScopesFresh(isAdmin: boolean) {
  const rx = window.BrandTrackerReactive;
  if (!rx) return;
  for (const s of ['account', 'plans', 'orders', 'status', 'conversations', 'research']) rx.markFresh(s);
  if (isAdmin) {
    for (const s of ['runs', 'schedules']) rx.markFresh(s);
    if (typeof window.loadAdmin === 'function') rx.markFresh('admin');
  }
}

async function transitionSessionState(targetRoute?: string) {
  csrfToken = null; checkoutOrder = null; clearTimeout(checkoutTimer);
  await refreshAccount();
  await loadPlans();
  if (accountState.user) {
    const runStatus = (globalThis as any).status;
    const tasks = [typeof runStatus === 'function' ? runStatus() : Promise.resolve(), loadResearch(), loadMyOrders()];
    if (canBootEvidence(accountState)) tasks.push(search());
    await Promise.allSettled(tasks);
    if (accountState.user.role === 'Admin') {
      const adminTasks = [refreshRuns(), loadSchedules()];
      if (typeof window.loadAdmin === 'function') adminTasks.push(window.loadAdmin());
      await Promise.allSettled(adminTasks);
    }
    markBootScopesFresh(accountState.user.role === 'Admin');
  } else {
    $('status').textContent = 'Đăng nhập để khám phá thư viện nghiên cứu';
    $('results')?.replaceChildren();
    $('home-recent')?.replaceChildren();
  }
  finishBootGate(accountState);
  window.dispatchEvent(new CustomEvent('brandtracker:session-changed', { detail: accountState }));
  showPage(targetRoute || (accountState.user ? 'dashboard' : 'landing'));
}

async function startBusiness() {
  const entryPathname = location.pathname, entryHash = location.hash;
  const hasExplicitEntry = (entryPathname && entryPathname !== '/' && entryPathname !== '/index.html') || (entryHash && !entryHash.startsWith('#comment-') && entryHash !== '#main');
  const entryResolved = hasExplicitEntry ? BrandTrackerRoutes.resolveLocation({ pathname: entryPathname, hash: entryHash }) : null;

  bindForm('login-form', async (data, form) => { await api('/api/account/login', 'POST', data); form.reset(); await transitionSessionState('dashboard'); });
  bindForm('register-form', async (data, form) => { await api('/api/account/register', 'POST', data); form.reset(); await transitionSessionState('dashboard'); (window as any).BrandTrackerUserGuide?.open({ welcome: true }); });
  bindForm('password-form', async (data, form) => { await api('/api/account/password', 'POST', data); form.reset(); $('message').textContent = 'Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.'; await transitionSessionState('account'); });
  bindForm('reset-form', async (data, form) => { await api('/api/account/reset', 'POST', data); form.reset(); $('message').textContent = 'Đã đổi mật khẩu. Bạn có thể đăng nhập.'; });
  if ($('orders-refresh')) $('orders-refresh').onclick = () => perform(async () => { await refreshAccount(); await loadMyOrders(); });

  const me = await fetch('/api/account/me');
  if (me.status === 503) {
    accountState = { enabled: false, user: null };
    window.businessSession = accountState;
    finishBootGate(accountState);
    const runStatus503 = (globalThis as any).status;
    await Promise.allSettled([typeof runStatus503 === 'function' ? runStatus503() : Promise.resolve(), search(), refreshRuns(), loadResearch(), loadSchedules()]);
    markBootScopesFresh(true);
    if (window.businessSession !== accountState) return;
    const latest503 = (location.pathname !== entryPathname || location.hash !== entryHash) ? BrandTrackerRoutes.resolveLocation({ pathname: location.pathname, hash: location.hash }) : entryResolved;
    const target = latest503 ? (latest503.path || latest503.route) : 'explore';
    if (latest503?.threadId) { if (currentThreadId !== latest503.threadId) await openThread(latest503.threadId); }
    else if (!(document.body.dataset.studioPage === 'thread' && currentThreadId)) showPage(target, false);
    return;
  }

  await refreshAccount();
  finishBootGate(accountState);

  const activeEntryEarly = (location.pathname !== entryPathname || location.hash !== entryHash) ? BrandTrackerRoutes.resolveLocation({ pathname: location.pathname, hash: location.hash }) : entryResolved;
  if (activeEntryEarly?.page === 'admin' && accountState.user?.role === 'Admin') {
    window.ensureLegacyAdminBridge?.();
    if (window.__btLegacyAdminBridgePromise) await window.__btLegacyAdminBridgePromise.catch(() => {});
    showPage(activeEntryEarly.path || activeEntryEarly.route, false);
  }

  await loadPlans().catch(() => {});
  if (accountState.user) {
    const runStatusBoot = (globalThis as any).status;
    const bootTasks = [typeof runStatusBoot === 'function' ? runStatusBoot() : Promise.resolve(), loadResearch(), loadMyOrders()];
    if (canBootEvidence(accountState)) bootTasks.push(search());
    await Promise.allSettled(bootTasks);
    if (accountState.user.role === 'Admin') {
      const adminBootTasks = [refreshRuns(), loadSchedules()];
      if (typeof window.loadAdmin === 'function') adminBootTasks.push(window.loadAdmin());
      await Promise.allSettled(adminBootTasks);
    }
    markBootScopesFresh(accountState.user.role === 'Admin');
  } else {
    $('status').textContent = 'Đăng nhập để khám phá thư viện nghiên cứu';
  }
  businessReady = true;
  window.BrandTrackerReactive?.syncRealtimeStream();

  const activeEntry = (location.pathname !== entryPathname || location.hash !== entryHash) ? BrandTrackerRoutes.resolveLocation({ pathname: location.pathname, hash: location.hash }) : entryResolved;
  let preferredHome = 'dashboard';
  if (accountState?.activeWorkspace && !accountState.activeWorkspace.isOwner && !(accountState.activeWorkspace.permissions || []).includes('analysis.run')) preferredHome = 'crm';
  if (accountState?.user?.id) {
    try {
      const savedHome = localStorage.getItem('brandtracker.pref.default-route.v1.' + accountState.user.id);
      if (savedHome && ['dashboard', 'brands', 'crm', 'explore', 'research', 'collect', 'conversations'].includes(savedHome)) preferredHome = savedHome;
    } catch {}
  }
  const hasInviteParam = new URLSearchParams(location.search).has('invite');
  const requested = hasInviteParam ? 'account' : activeEntry ? activeEntry.route : (accountState.enabled ? (accountState.user ? preferredHome : 'landing') : 'explore');
  const resolvedTarget = hasInviteParam
    ? 'account'
    : accountState.enabled && accountState.user && (requested === 'landing' || activeEntry?.authView)
      ? preferredHome
      : accountState.enabled && !accountState.user && !['pricing', 'account', 'landing'].includes(requested)
        ? 'account'
        : requested.startsWith('admin') && accountState.user?.role !== 'Admin'
          ? 'account'
          : (activeEntry?.path || requested);

  if (activeEntry?.threadId && accountState.user) {
    if (currentThreadId !== activeEntry.threadId) await openThread(activeEntry.threadId);
  } else if (activeEntry?.route === 'billing' && accountState.user) {
    showPage(resolvedTarget, false);
  } else if (activeEntry?.orderId && accountState.user) {
    showPage(resolvedTarget, false);
    try { renderCheckout(await api('/api/billing/orders/' + activeEntry.orderId)); } catch {}
  } else if (!(document.body.dataset.studioPage === 'thread' && currentThreadId)) {
    showPage(resolvedTarget, false);
  }
}

if (typeof window !== 'undefined' && typeof document?.getElementById === 'function') {
  Object.assign(window, { refreshAccount, loadPlans, loadMyOrders });
  perform(async () => {
    try { await startBusiness(); }
    finally {
      document.documentElement?.removeAttribute?.('data-bt-boot-pending');
      const staysAdmin = accountState?.user?.role === 'Admin' && String(document.body?.dataset?.workspaceRoute || '').startsWith('admin');
      if (!staysAdmin) document.documentElement?.removeAttribute?.('data-bt-boot-surface');
    }
  });
}
