/* ==========================================================================
   BrandTracker · Billing, Payment & Invoice 1 View + Transaction History
   Faithful Metronic v8.2.0 Demo 10 adaptation of apps/invoices/view/invoice-1.html
   Connects live APIs:
   - GET  /api/billing/orders           (Transaction History)
   - GET  /api/billing/orders/{id}      (Full Invoice + Bank/VietQR + Gateways)
   - POST /api/billing/orders/{id}/vnpay
   - POST /api/billing/orders/{id}/cancel
   - GET  /api/billing/subscription
   All user/server values escaped before DOM insertion (zero XSS).
   ========================================================================== */
(() => {
  'use strict';

  const STATE_META: Record<string, { label: string; badge: string; dot: string; sidebarLabel: string }> = {
    Paid: { label: 'Đã thanh toán', badge: 'badge-light-success', dot: 'bg-success', sidebarLabel: 'Đã xác nhận' },
    Pending: { label: 'Chờ thanh toán', badge: 'badge-light-warning', dot: 'bg-warning', sidebarLabel: 'Chờ thanh toán' },
    Expired: { label: 'Hết hạn', badge: 'badge-light-danger', dot: 'bg-danger', sidebarLabel: 'Hết hạn thanh toán' },
    Cancelled: { label: 'Đã hủy', badge: 'badge-light', dot: 'bg-secondary', sidebarLabel: 'Đã hủy đơn' },
    Revoked: { label: 'Đã thu hồi', badge: 'badge-light-danger', dot: 'bg-danger', sidebarLabel: 'Đã thu hồi quyền' },
    Review: { label: 'Cần đối soát', badge: 'badge-light-info', dot: 'bg-info', sidebarLabel: 'Đang đối soát' }
  };

  let orders: any[] = [];
  let subscription: any = null;
  let selectedOrderId: string | null = null;
  let selectedDetail: any = null;
  let loadingList = false;
  let loadingDetail = false;
  let filterState = 'all';
  let searchQuery = '';
  let statusNotice = '';
  let errorNotice = '';
  let pollTimer: any = null;
  let loadSeq = 0;
  let detailSeq = 0;
  let issuerName = 'BrandTracker';
  let issuerEmail = 'support@brandtracker.local';

  function esc(v: any): string {
    return String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
  }

  function ki(name: string, cls = 'fs-4', paths = 2): string {
    let spans = '';
    for (let i = 1; i <= paths; i += 1) spans += `<span class="path${i}"></span>`;
    return `<i class="ki-duotone ki-${name} ${cls}" aria-hidden="true">${spans}</i>`;
  }

  function fmtVnd(v: any): string {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v) || 0);
  }

  function fmtDateTime(v: any): string {
    if (!v) return '—';
    const raw = String(v);
    const dt = new Date(raw.endsWith('Z') ? raw : raw + 'Z');
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function fmtDateShort(v: any): string {
    if (!v) return '—';
    const raw = String(v);
    const dt = new Date(raw.endsWith('Z') ? raw : raw + 'Z');
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function stateOf(o: any): string {
    if (!o) return 'Pending';
    if (o.state === 'Pending' && o.expiresUtc) {
      const exp = new Date(String(o.expiresUtc).endsWith('Z') ? o.expiresUtc : o.expiresUtc + 'Z').getTime();
      if (!Number.isNaN(exp) && exp <= Date.now()) return 'Expired';
    }
    return o.state || 'Pending';
  }

  function stopPoll() {
    clearTimeout(pollTimer);
    pollTimer = null;
  }

  function schedulePoll() {
    stopPoll();
    const isBillingRoute = document.body.dataset.workspaceRoute === 'billing';
    const cur = selectedDetail?.order;
    if (!isBillingRoute || document.hidden || !cur || stateOf(cur) !== 'Pending') return;
    pollTimer = setTimeout(() => {
      void pollSelectedPendingOrder(false);
    }, 7000);
  }

  async function pollSelectedPendingOrder(manual: boolean) {
    const id = selectedDetail?.order?.id;
    if (!id || document.body.dataset.workspaceRoute !== 'billing') return;
    try {
      const fresh = await api('/api/billing/orders/' + encodeURIComponent(id));
      if (selectedOrderId !== id) return;
      const prevState = stateOf(selectedDetail?.order);
      selectedDetail = fresh;
      const nextState = stateOf(fresh?.order);
      if (nextState !== prevState) {
        statusNotice = nextState === 'Paid'
          ? 'Thanh toán đã được xác nhận thành công! Gói dịch vụ của bạn đã kích hoạt.'
          : `Trạng thái đơn ${fresh?.order?.code || ''} đã cập nhật: ${(STATE_META[nextState] || STATE_META.Pending).label}.`;
        await refreshBillingData(id, true);
        if (typeof window.refreshAccount === 'function') await window.refreshAccount().catch(() => {});
        return;
      }
      statusNotice = 'Chưa nhận xác nhận giao dịch mới. Hệ thống tiếp tục kiểm tra tự động mỗi 7 giây.';
      updateStatusLine();
    } catch (err: any) {
      statusNotice = manual
        ? (err?.message || 'Chưa thể kiểm tra trạng thái thanh toán.')
        : 'Tạm gián đoạn kết nối kiểm tra tự động. Bạn không cần chuyển khoản lại.';
      updateStatusLine();
    } finally {
      schedulePoll();
    }
  }

  function updateStatusLine() {
    const node = document.getElementById('bt-invoice-live-status');
    if (node) node.textContent = statusNotice;
  }

  async function copyValue(label: string, val: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Trình duyệt không hỗ trợ sao chép nhanh.');
      await navigator.clipboard.writeText(String(val || ''));
      statusNotice = `Đã sao chép ${label}: ${val}`;
      updateStatusLine();
      const msg = document.getElementById('message');
      if (msg) msg.textContent = `Đã sao chép ${label}.`;
    } catch (err: any) {
      statusNotice = err?.message || 'Không thể sao chép tự động.';
      updateStatusLine();
    }
  }

  async function loadOrderDetail(orderId: string, opts: { scroll?: boolean; updateUrl?: boolean } = {}) {
    if (!orderId) return;
    selectedOrderId = orderId;
    const seq = ++detailSeq;
    loadingDetail = true;
    errorNotice = '';
    statusNotice = '';
    renderPage();

    if (opts.updateUrl && location.protocol !== 'file:') {
      const nextPath = '/invoices/' + encodeURIComponent(orderId);
      if (location.pathname !== nextPath) {
        try { history.replaceState({ route: 'billing', path: nextPath }, '', nextPath); } catch {}
      }
    }

    try {
      const detail = await api('/api/billing/orders/' + encodeURIComponent(orderId));
      if (seq !== detailSeq) return;
      selectedDetail = detail;
      loadingDetail = false;
      const st = stateOf(detail?.order);
      statusNotice = st === 'Pending'
        ? 'Đơn đang chờ xác nhận tự động (SePay VietQR / VNPay). Tự kiểm tra mỗi 7 giây.'
        : '';
      renderPage();
      schedulePoll();
      if (opts.scroll) {
        document.getElementById('bt-invoice-view')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err: any) {
      if (seq !== detailSeq) return;
      loadingDetail = false;
      const fallback = orders.find((o) => o.id === orderId) || null;
      selectedDetail = fallback ? { order: fallback, bank: {}, gateways: {} } : null;
      errorNotice = err?.message || 'Không tải được chi tiết hóa đơn.';
      renderPage();
    }
  }

  async function refreshBillingData(preferredOrderId?: string | null, silent = false) {
    const root = document.getElementById('demo10-billing-page');
    if (!root) return;
    const session = window.businessSession;
    if (session?.enabled && !session?.user) {
      orders = [];
      subscription = null;
      selectedOrderId = null;
      selectedDetail = null;
      renderPage();
      return;
    }

    const seq = ++loadSeq;
    if (!silent) {
      loadingList = true;
      errorNotice = '';
      renderPage();
    }

    try {
      const [ordersRes, subRes, pubCfg] = await Promise.all([
        api('/api/billing/orders').catch(() => []),
        session?.user && session.user.role !== 'Admin'
          ? api('/api/billing/subscription').catch(() => null)
          : Promise.resolve(null),
        fetch('/api/config/public', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      ]);
      if (seq !== loadSeq) return;

      if (pubCfg?.identity?.brandName) issuerName = String(pubCfg.identity.brandName);
      if (pubCfg?.identity?.supportEmail) issuerEmail = String(pubCfg.identity.supportEmail);

      orders = Array.isArray(ordersRes) ? ordersRes : [];
      subscription = subRes;
      loadingList = false;

      const wantedId = preferredOrderId || selectedOrderId || orders[0]?.id || null;
      const validWanted = wantedId && orders.some((o) => o.id === wantedId) ? wantedId : (orders[0]?.id || null);

      if (validWanted) {
        await loadOrderDetail(validWanted, { scroll: false, updateUrl: false });
      } else {
        selectedOrderId = null;
        selectedDetail = null;
        stopPoll();
        renderPage();
      }
      window.BrandTrackerSkeleton?.reveal(root);
    } catch (err: any) {
      if (seq !== loadSeq) return;
      loadingList = false;
      errorNotice = err?.message || 'Chưa tải được lịch sử thanh toán & hóa đơn.';
      renderPage();
    }
  }

  function filteredOrders() {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const st = stateOf(o);
      if (filterState === 'paid' && st !== 'Paid') return false;
      if (filterState === 'pending' && st !== 'Pending') return false;
      if (filterState === 'closed' && !['Expired', 'Cancelled', 'Revoked'].includes(st)) return false;
      if (!q) return true;
      const hay = `${o.code || ''} ${o.planName || ''} ${o.discountCode || ''} ${st}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function buildKpiStrip(): string {
    const session = window.businessSession;
    const ent = subscription?.current || session?.entitlement || null;
    const planName = ent?.plan || 'Free';
    const used = Number(ent?.used || 0);
    const limit = Number(ent?.limit || 0);
    const paidOrders = orders.filter((o) => stateOf(o) === 'Paid');
    const pendingOrders = orders.filter((o) => stateOf(o) === 'Pending');
    const totalPaidVnd = paidOrders.reduce((acc, o) => acc + (Number(o.amountVnd) || 0), 0);

    return `
      <div class="row g-4 mb-6 d-print-none">
        <div class="col-sm-6 col-xl-3">
          <div class="bt-billing-kpi-card">
            <div class="min-w-0">
              <div class="bt-billing-kpi-num text-truncate">${esc(planName)}</div>
              <div class="bt-billing-kpi-label">Gói đang sử dụng</div>
              <div class="bt-billing-kpi-sub bt-tnum">${limit > 0 ? `Đã dùng ${used}/${limit} lượt` : 'Hạn mức đang hoạt động'}</div>
            </div>
            <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-primary text-primary">${ki('crown', 'fs-2 text-primary', 2)}</span>
            </span>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="bt-billing-kpi-card">
            <div class="min-w-0">
              <div class="bt-billing-kpi-num">${esc(fmtVnd(totalPaidVnd))}</div>
              <div class="bt-billing-kpi-label">Tổng đã thanh toán</div>
              <div class="bt-billing-kpi-sub bt-tnum">${paidOrders.length} hóa đơn đã xác nhận</div>
            </div>
            <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-success text-success">${ki('wallet', 'fs-2 text-success', 4)}</span>
            </span>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="bt-billing-kpi-card">
            <div class="min-w-0">
              <div class="bt-billing-kpi-num">${pendingOrders.length}</div>
              <div class="bt-billing-kpi-label">Đơn chờ thanh toán</div>
              <div class="bt-billing-kpi-sub">${pendingOrders.length > 0 ? 'Bấm xem để lấy mã VietQR' : 'Không có đơn tồn đọng'}</div>
            </div>
            <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-warning text-warning">${ki('time', 'fs-2 text-warning', 2)}</span>
            </span>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="bt-billing-kpi-card">
            <div class="min-w-0">
              <div class="bt-billing-kpi-num">${orders.length}</div>
              <div class="bt-billing-kpi-label">Tổng số hóa đơn</div>
              <div class="bt-billing-kpi-sub">Lưu trữ minh bạch theo tài khoản</div>
            </div>
            <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-info text-info">${ki('bill', 'fs-2 text-info', 6)}</span>
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function buildInvoice1Card(): string {
    if (loadingDetail && !selectedDetail) {
      return `
        <div class="card bt-invoice1-card mb-6" id="bt-invoice-view">
          <div class="card-body">
            <div class="d-flex align-items-center gap-3 text-muted py-6">
              <span class="spinner-border spinner-border-sm text-primary" aria-hidden="true"></span>
              <span>Đang tải chi tiết hóa đơn…</span>
            </div>
          </div>
        </div>
      `;
    }

    const detail = selectedDetail;
    const o = detail?.order;
    if (!o) {
      return `
        <div class="card bt-invoice1-card mb-6" id="bt-invoice-view">
          <div class="card-body text-center py-10">
            <img src="/assets/media/svg/illustrations/easy/1.svg" class="w-150px mb-5" alt="" />
            <h2 class="fs-3 fw-bolder mb-2">Chưa có hóa đơn thanh toán nào</h2>
            <p class="text-muted fs-6 mx-auto mb-6" style="max-width: 520px;">
              Tài khoản của bạn hiện đang sử dụng hạn mức miễn phí. Khi chọn gói trả trước, hóa đơn điện tử chuẩn và mã thanh toán VietQR / VNPay sẽ hiển thị trực tiếp tại đây.
            </p>
            <div class="d-flex flex-wrap justify-content-center gap-3">
              <a href="/pricing" data-nav="pricing" class="btn btn-primary fw-bold">${ki('wallet', 'fs-4 text-white me-1', 4)}Chọn gói dịch vụ ngay →</a>
              <a href="/account" data-nav="account" class="secondary">Xem hạn mức hiện tại</a>
            </div>
          </div>
        </div>
      `;
    }

    const u = window.businessSession?.user || { name: 'Khách hàng', email: '' };
    const ws = window.businessSession?.activeWorkspace || null;
    const bank = detail?.bank || {};
    const gateways = detail?.gateways || { sepay: Boolean(bank.bankAccount), vnpay: false };
    const st = stateOf(o);
    const meta = STATE_META[st] || STATE_META.Pending;
    const isPending = st === 'Pending';
    const isPaid = st === 'Paid';
    const listPrice = Number(o.listPriceVnd ?? o.amountVnd) || 0;
    const discountVnd = Number(o.discountVnd) || 0;
    const amountVnd = Number(o.amountVnd) || 0;
    const isSeatAddon = o.orderKind === 'SeatAddon';
    const seatsCount = Number(o.seatsCount) || 1;
    const isFreeDiscount = amountVnd === 0 && discountVnd > 0;
    const methodLabel = isFreeDiscount
      ? 'Kích hoạt miễn phí 100% qua mã ưu đãi'
      : gateways.sepay && gateways.vnpay
        ? 'VietQR (SePay) / VNPay'
        : gateways.vnpay
          ? 'Cổng thanh toán VNPay'
          : 'Chuyển khoản ngân hàng VietQR (SePay)';

    return `
      <!--begin::Invoice 1 main (template-dashboard/demo10/dist/apps/invoices/view/invoice-1.html)-->
      <div class="card bt-invoice1-card mb-6" id="bt-invoice-view">
        <div class="card-body">
          <div class="bt-invoice1-layout">
            <!--begin::Invoice 1 Printable Content-->
            <div class="bt-invoice1-main">
              <div class="d-flex flex-stack flex-wrap gap-3 pb-8">
                <a href="/dashboard" data-nav="dashboard" class="bt-invoice1-brand">
                  <img src="/brandtracker.svg" width="38" height="38" alt="" />
                  <div>
                    <div class="bt-invoice1-brand-name">${esc(issuerName)}</div>
                    <div class="bt-invoice1-brand-tag">Hóa đơn dịch vụ điện tử</div>
                  </div>
                </a>
                <div class="d-flex flex-wrap align-items-center gap-2 d-print-none">
                  ${isPending ? `
                    <button type="button" class="btn btn-sm btn-success fw-bold" id="bt-invoice-pay-now-btn">
                      ${ki('credit-cart', 'fs-4 text-white me-1', 2)}Thanh toán ngay
                    </button>
                  ` : `
                    <a href="/pricing" data-nav="pricing" class="secondary">Mua kỳ mới</a>
                  `}
                  <button type="button" class="btn btn-sm btn-primary fw-bold" id="bt-invoice-print-btn">
                    ${ki('printer', 'fs-4 text-white me-1', 5)}In hóa đơn
                  </button>
                </div>
              </div>

              <div class="d-flex flex-wrap align-items-center gap-3 mb-7">
                <h2 class="fw-bolder fs-2 mb-0 bt-tnum">Hóa đơn #${esc(o.code)}</h2>
                <span class="badge ${meta.badge} fw-bold px-3 py-2">${esc(meta.label)}</span>
              </div>

              <!-- Row 1: Issue Date & Due / Paid Date -->
              <div class="row g-5 mb-8">
                <div class="col-sm-6">
                  <div class="fw-semibold fs-7 text-muted mb-1">Ngày phát hành:</div>
                  <div class="fw-bold fs-6 bt-tnum">${esc(fmtDateTime(o.createdUtc))}</div>
                </div>
                <div class="col-sm-6">
                  <div class="fw-semibold fs-7 text-muted mb-1">${isPaid ? 'Ngày xác nhận thanh toán:' : 'Hạn thanh toán:'}</div>
                  <div class="fw-bold fs-6 d-flex align-items-center flex-wrap gap-2 bt-tnum">
                    <span>${esc(fmtDateTime(isPaid ? o.paidUtc : o.expiresUtc))}</span>
                    ${isPending ? `
                      <span class="fs-7 fw-semibold d-inline-flex align-items-center bt-billing-status-danger">
                        <span class="bullet bullet-dot bg-danger me-2"></span>Cần thanh toán trước hạn
                      </span>
                    ` : isPaid ? `
                      <span class="fs-7 fw-semibold d-inline-flex align-items-center bt-billing-status-success">
                        <span class="bullet bullet-dot bg-success me-2"></span>Đã đối soát tự động
                      </span>
                    ` : ''}
                  </div>
                </div>
              </div>

              <!-- Row 2: Issue For & Issued By -->
              <div class="row g-5 mb-9">
                <div class="col-sm-6">
                  <div class="fw-semibold fs-7 text-muted mb-1">Xuất cho khách hàng:</div>
                  <div class="fw-bold fs-6">${esc(u.name || 'Khách hàng BrandTracker')}</div>
                  <div class="fw-semibold fs-7 text-muted">
                    ${esc(u.email || '')}
                    ${ws?.name ? `<br />Không gian: ${esc(ws.name)}` : ''}
                  </div>
                </div>
                <div class="col-sm-6">
                  <div class="fw-semibold fs-7 text-muted mb-1">Đơn vị phát hành:</div>
                  <div class="fw-bold fs-6">${esc(issuerName)}</div>
                  <div class="fw-semibold fs-7 text-muted">
                    Nền tảng Theo dõi Vấn đề &amp; Cải thiện Thương hiệu
                    <br />${esc(issuerEmail)}
                  </div>
                </div>
              </div>

              <!-- Itemized Services Table -->
              <div class="table-responsive border-bottom mb-7">
                <table class="table mb-2 bt-invoice1-table">
                  <thead>
                    <tr>
                      <th class="min-w-200px">Mô tả dịch vụ</th>
                      <th class="min-w-90px text-end">Thời hạn</th>
                      <th class="min-w-100px text-end">Hạn mức</th>
                      <th class="min-w-120px text-end">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr class="fw-semibold fs-6 text-end">
                      <td class="text-start">
                        <div class="d-flex align-items-center gap-3">
                          <span class="bt-invoice1-dot bg-primary"></span>
                          <div>
                            <div class="fw-bold">${esc(isSeatAddon ? `Bổ sung ${seatsCount} ghế thành viên (${o.planName})` : `Gói dịch vụ ${o.planName}`)}</div>
                            <div class="fs-8 text-muted">Gói trả trước theo kỳ · không tự động gia hạn</div>
                          </div>
                        </div>
                      </td>
                      <td>${Number(o.durationDays || 0)} ngày</td>
                      <td>${isSeatAddon ? `${seatsCount} ghế` : `${Number(o.searchLimit || 0).toLocaleString('vi-VN')} lượt`}</td>
                      <td class="fw-bolder">${esc(fmtVnd(listPrice))}</td>
                    </tr>
                    ${discountVnd > 0 ? `
                      <tr class="fw-semibold fs-6 text-end">
                        <td class="text-start">
                          <div class="d-flex align-items-center gap-3">
                            <span class="bt-invoice1-dot bg-success"></span>
                            <div>
                              <div class="fw-bold">Ưu đãi áp dụng${o.discountCode ? ` (${esc(o.discountCode)})` : ''}</div>
                              <div class="fs-8 text-muted">Giảm giá trực tiếp trên kỳ thanh toán, giữ nguyên hạn mức</div>
                            </div>
                          </div>
                        </td>
                        <td>1 kỳ</td>
                        <td>—</td>
                        <td class="fw-bolder bt-billing-status-success">−${esc(fmtVnd(discountVnd))}</td>
                      </tr>
                    ` : ''}
                    ${!isSeatAddon && seatsCount > 1 ? `
                      <tr class="fw-semibold fs-6 text-end">
                        <td class="text-start">
                          <div class="d-flex align-items-center gap-3">
                            <span class="bt-invoice1-dot bg-info"></span>
                            <div>
                              <div class="fw-bold">Quyền cộng tác không gian làm việc (${seatsCount} thành viên)</div>
                              <div class="fs-8 text-muted">Bao gồm phân quyền RBAC theo nhóm công việc</div>
                            </div>
                          </div>
                        </td>
                        <td>${Number(o.durationDays || 0)} ngày</td>
                        <td>${seatsCount} ghế</td>
                        <td class="fw-bold text-muted">Đã bao gồm</td>
                      </tr>
                    ` : ''}
                  </tbody>
                </table>
              </div>

              <!-- Totals Summary -->
              <div class="d-flex justify-content-end">
                <div class="bt-invoice1-totals">
                  <div class="d-flex flex-stack">
                    <span class="fw-semibold text-muted fs-7">Tạm tính:</span>
                    <span class="fw-bold fs-6 bt-tnum">${esc(fmtVnd(listPrice))}</span>
                  </div>
                  ${discountVnd > 0 ? `
                    <div class="d-flex flex-stack">
                      <span class="fw-semibold text-muted fs-7">Ưu đãi (${esc(o.discountCode || 'Mã giảm giá')}):</span>
                      <span class="fw-bold fs-6 bt-tnum bt-billing-status-success">−${esc(fmtVnd(discountVnd))}</span>
                    </div>
                  ` : ''}
                  <div class="d-flex flex-stack">
                    <span class="fw-semibold text-muted fs-7">Thuế GTGT (VAT 0%):</span>
                    <span class="fw-bold fs-6 bt-tnum">${esc(fmtVnd(0))}</span>
                  </div>
                  <div class="d-flex flex-stack bt-invoice1-total-grand">
                    <span class="fw-bold fs-6">Tổng thanh toán:</span>
                    <span class="fw-bolder fs-3 bt-tnum">${esc(fmtVnd(amountVnd))}</span>
                  </div>
                </div>
              </div>
            </div>
            <!--end::Invoice 1 Printable Content-->

            <!--begin::Invoice 1 Dashed Right Sidebar-->
            <aside class="bt-invoice1-sidebar d-print-none" id="bt-invoice-payment-sidebar" aria-label="Chi tiết thanh toán và gói dịch vụ">
              <div>
                <div class="d-flex flex-wrap gap-2 mb-6">
                  <span class="badge ${meta.badge} fw-bold">${esc(meta.sidebarLabel)}</span>
                  <span class="badge badge-light-primary fw-semibold">Trả trước theo kỳ</span>
                </div>

                <h3 class="bt-invoice1-sidebar-heading">Chi tiết thanh toán</h3>

                <div class="mb-5">
                  <div class="fw-semibold text-muted fs-7 mb-1">Cổng thanh toán:</div>
                  <div class="fw-bold fs-6">${esc(methodLabel)}</div>
                </div>

                ${!isFreeDiscount && bank.bankAccount ? `
                  <div class="mb-5">
                    <div class="fw-semibold text-muted fs-7 mb-1">Tài khoản nhận chuyển khoản:</div>
                    <div class="fw-bold fs-7 mb-2">${esc(bank.bankName || 'Ngân hàng thụ hưởng')}${bank.bankAccountName ? ` · ${esc(bank.bankAccountName)}` : ''}</div>
                    <div class="bt-invoice1-copy-row mb-2">
                      <span class="bt-invoice1-copy-val">${esc(bank.bankAccount)}</span>
                      <button type="button" class="secondary bt-icon-action-btn" data-copy-label="số tài khoản" data-copy-val="${esc(bank.bankAccount)}" aria-label="Sao chép số tài khoản" title="Sao chép số tài khoản">${ki('copy', 'fs-4', 0)}</button>
                    </div>
                    <div class="fw-semibold text-muted fs-8 mb-1">Nội dung chuyển khoản (bắt buộc đúng mã):</div>
                    <div class="bt-invoice1-copy-row">
                      <span class="bt-invoice1-copy-val">${esc(o.code)}</span>
                      <button type="button" class="secondary bt-icon-action-btn" data-copy-label="mã đơn hàng" data-copy-val="${esc(o.code)}" aria-label="Sao chép mã đơn hàng" title="Sao chép mã đơn hàng">${ki('copy', 'fs-4', 0)}</button>
                    </div>
                  </div>
                ` : `
                  <div class="mb-5">
                    <div class="fw-semibold text-muted fs-7 mb-1">Mã tham chiếu giao dịch:</div>
                    <div class="bt-invoice1-copy-row">
                      <span class="bt-invoice1-copy-val">${esc(o.code)}</span>
                      <button type="button" class="secondary bt-icon-action-btn" data-copy-label="mã hóa đơn" data-copy-val="${esc(o.code)}" aria-label="Sao chép mã hóa đơn" title="Sao chép mã hóa đơn">${ki('copy', 'fs-4', 0)}</button>
                    </div>
                  </div>
                `}

                ${isPending && bank.vietQrUrl ? `
                  <div class="mb-5 text-center">
                    <div class="bt-invoice1-qr-box">
                      <img src="${esc(bank.vietQrUrl)}" width="168" height="168" alt="Mã VietQR thanh toán hóa đơn ${esc(o.code)}" />
                      <span class="fs-8 fw-semibold" style="color:#475569">Quét VietQR · ${esc(fmtVnd(amountVnd))}</span>
                    </div>
                  </div>
                ` : ''}

                ${isPending ? `
                  <div class="d-grid gap-2 mb-6">
                    ${gateways.vnpay ? `
                      <button type="button" class="btn btn-sm btn-primary fw-bold" id="bt-invoice-vnpay-btn">Thanh toán trực tuyến VNPay →</button>
                    ` : ''}
                    <div class="d-flex flex-wrap gap-2">
                      <button type="button" class="secondary flex-grow-1" id="bt-invoice-check-btn">Kiểm tra thanh toán</button>
                      <button type="button" class="secondary" id="bt-invoice-cancel-btn">Hủy đơn</button>
                    </div>
                  </div>
                ` : ''}

                <div class="mb-6">
                  <div class="fw-semibold text-muted fs-7 mb-1">Trạng thái xử lý:</div>
                  <div class="fw-bold fs-7 d-flex align-items-center flex-wrap gap-2">
                    <span class="bullet bullet-dot ${meta.dot}"></span>
                    <span>${esc(isPaid ? `Đã hoàn tất lúc ${fmtDateTime(o.paidUtc)}` : isPending ? `Hạn thanh toán ${fmtDateTime(o.expiresUtc)}` : (o.resolutionNote || meta.label))}</span>
                  </div>
                  <p id="bt-invoice-live-status" class="text-muted fs-8 mt-2 mb-0" role="status">${esc(statusNotice)}</p>
                </div>

                <div class="separator separator-dashed my-5"></div>

                <h3 class="bt-invoice1-sidebar-heading">Tổng quan gói dịch vụ</h3>

                <div class="mb-4">
                  <div class="fw-semibold text-muted fs-7 mb-1">Gói đăng ký:</div>
                  <div class="fw-bold fs-6 d-flex flex-wrap align-items-center gap-2">
                    <span>${esc(o.planName)}</span>
                    <a href="/pricing" data-nav="pricing" class="fs-7 fw-semibold text-decoration-none">Đổi gói →</a>
                  </div>
                </div>

                <div class="mb-4">
                  <div class="fw-semibold text-muted fs-7 mb-1">Thời gian hiệu lực:</div>
                  <div class="fw-bold fs-7 bt-tnum">
                    ${o.startsUtc && o.endsUtc ? `${esc(fmtDateShort(o.startsUtc))} → ${esc(fmtDateShort(o.endsUtc))}` : (isPending ? 'Kích hoạt ngay sau khi đối soát' : 'Chưa kích hoạt')}
                  </div>
                </div>

                <div class="m-0">
                  <div class="fw-semibold text-muted fs-7 mb-1">Hạn mức &amp; Chu kỳ:</div>
                  <div class="fw-bold fs-7 d-flex align-items-center flex-wrap gap-2 bt-tnum">
                    <span>${Number(o.searchLimit || 0).toLocaleString('vi-VN')} lượt</span>
                    <span class="fs-8 fw-semibold d-inline-flex align-items-center bt-billing-status-success">
                      <span class="bullet bullet-dot bg-success me-2"></span>${Number(o.durationDays || 0)} ngày
                    </span>
                  </div>
                </div>
              </div>
            </aside>
            <!--end::Invoice 1 Dashed Right Sidebar-->
          </div>
        </div>
      </div>
      <!--end::Invoice 1 main-->
    `;
  }

  function buildHistoryCard(): string {
    const list = filteredOrders();
    const filterItems: Array<[string, string]> = [
      ['all', `Tất cả (${orders.length})`],
      ['paid', `Đã thanh toán (${orders.filter((o) => stateOf(o) === 'Paid').length})`],
      ['pending', `Chờ thanh toán (${orders.filter((o) => stateOf(o) === 'Pending').length})`],
      ['closed', `Hết hạn / Hủy (${orders.filter((o) => ['Expired', 'Cancelled', 'Revoked'].includes(stateOf(o))).length})`]
    ];

    return `
      <div class="card card-flush d-print-none" id="bt-billing-history-card">
        <div class="card-header py-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="d-flex align-items-center gap-3 min-w-0">
            <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-primary text-primary">${ki('cheque', 'fs-3 text-primary', 7)}</span>
            </span>
            <div class="min-w-0">
              <h2 class="card-title fs-4 fw-bold mb-0">Lịch sử giao dịch &amp; Hóa đơn</h2>
              <span class="text-muted fs-8 d-block">Bấm vào bất kỳ giao dịch nào để mở chi tiết hóa đơn hoặc in bản lưu PDF</span>
            </div>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <a href="/pricing" data-nav="pricing" class="btn btn-sm btn-primary fw-bold">${ki('plus-square', 'fs-4 text-white me-1', 3)}Tạo đơn mới</a>
            <button type="button" class="secondary bt-icon-action-btn" id="bt-billing-refresh-btn" aria-label="Làm mới lịch sử giao dịch" title="Làm mới lịch sử giao dịch" ${loadingList ? 'disabled' : ''}>
              ${ki('arrows-circle', 'fs-4', 2)}
            </button>
          </div>
        </div>

        <div class="card-body d-grid gap-4">
          <div class="bt-billing-filter-bar">
            <div class="bt-billing-filter-chips" role="group" aria-label="Lọc trạng thái giao dịch">
              ${filterItems.map(([key, label]) => `
                <button type="button" class="bt-billing-chip ${filterState === key ? 'is-active' : ''}" data-billing-filter="${key}" aria-pressed="${filterState === key}">
                  ${esc(label)}
                </button>
              `).join('')}
            </div>

            <form class="bt-billing-search-form" autocomplete="off" id="bt-billing-search-form">
              <span class="bt-billing-search-icon" aria-hidden="true">${ki('magnifier', 'fs-4', 2)}</span>
              <input
                type="search"
                id="bt-billing-search-input"
                name="bt-billing-history-search"
                class="bt-billing-search-input"
                value="${esc(searchQuery)}"
                placeholder="Tìm mã hóa đơn, tên gói…"
                aria-label="Tìm kiếm trong lịch sử giao dịch"
                autocomplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
              />
            </form>
          </div>

          ${list.length ? `
            <div class="table-responsive">
              <table class="table table-row-dashed align-middle gy-4 mb-0 bt-billing-history-table">
                <thead>
                  <tr class="text-muted fw-bold fs-7 text-uppercase">
                    <th scope="col" class="text-nowrap">Mã hóa đơn</th>
                    <th scope="col" class="text-nowrap">Gói dịch vụ</th>
                    <th scope="col" class="text-nowrap">Ngày tạo</th>
                    <th scope="col" class="text-nowrap">Hiệu lực</th>
                    <th scope="col" class="text-end text-nowrap">Số tiền</th>
                    <th scope="col" class="text-nowrap">Trạng thái</th>
                    <th scope="col" class="text-end text-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  ${list.map((o) => {
                    const st = stateOf(o);
                    const meta = STATE_META[st] || STATE_META.Pending;
                    const isSelected = o.id === selectedOrderId;
                    return `
                      <tr class="${isSelected ? 'is-selected' : ''}" data-invoice-row="${esc(o.id)}">
                        <td class="text-nowrap">
                          <span class="fw-bold font-monospace">#${esc(o.code)}</span>
                        </td>
                        <td>
                          <div class="fw-bold">${esc(o.planName)}</div>
                          <div class="text-muted fs-8 bt-tnum">${Number(o.durationDays || 0)} ngày · ${Number(o.searchLimit || 0).toLocaleString('vi-VN')} lượt</div>
                        </td>
                        <td class="text-nowrap bt-tnum text-muted fs-7">${esc(fmtDateTime(o.createdUtc))}</td>
                        <td class="text-nowrap bt-tnum fs-7">
                          ${o.startsUtc && o.endsUtc ? `${esc(fmtDateShort(o.startsUtc))} → ${esc(fmtDateShort(o.endsUtc))}` : '<span class="text-muted">—</span>'}
                        </td>
                        <td class="text-end text-nowrap fw-bolder bt-tnum">${esc(fmtVnd(o.amountVnd))}</td>
                        <td class="text-nowrap"><span class="badge ${meta.badge} fw-bold">${esc(meta.label)}</span></td>
                        <td class="text-end text-nowrap">
                          <div class="d-inline-flex align-items-center gap-2">
                            <button type="button" class="secondary bt-icon-action-btn" data-view-invoice="${esc(o.id)}" aria-label="Xem hóa đơn ${esc(o.code)}" title="Xem chi tiết hóa đơn">${ki('eye', 'fs-4', 3)}</button>
                            <button type="button" class="secondary bt-icon-action-btn" data-print-invoice="${esc(o.id)}" aria-label="In hóa đơn ${esc(o.code)}" title="In hóa đơn">${ki('printer', 'fs-4', 5)}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="border border-dashed rounded p-6 text-center text-muted">
              ${orders.length ? 'Không có giao dịch nào khớp với bộ lọc hiện tại.' : 'Chưa có giao dịch nào trong lịch sử tài khoản của bạn.'}
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderPage() {
    const root = document.getElementById('demo10-billing-page');
    if (!root) return;

    if (loadingList && !orders.length) {
      root.replaceChildren();
      if (window.BrandTrackerSkeleton) {
        root.append(window.BrandTrackerSkeleton.adminMetrics(4, 5));
      } else {
        root.innerHTML = `<div class="card card-flush"><div class="card-body py-8 text-center text-muted">Đang tải thông tin thanh toán và hóa đơn…</div></div>`;
      }
      return;
    }

    root.innerHTML = `
      ${errorNotice ? `<div class="alert alert-danger mb-5 d-print-none" role="alert">${esc(errorNotice)}</div>` : ''}
      ${buildKpiStrip()}
      ${buildInvoice1Card()}
      ${buildHistoryCard()}
    `;

    bindEvents(root);
  }

  function bindEvents(root: HTMLElement) {
    root.querySelector('#bt-invoice-print-btn')?.addEventListener('click', () => {
      window.print();
    });

    root.querySelector('#bt-invoice-pay-now-btn')?.addEventListener('click', () => {
      const vnpayBtn = root.querySelector('#bt-invoice-vnpay-btn') as HTMLButtonElement | null;
      if (vnpayBtn) {
        vnpayBtn.focus();
        vnpayBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        root.querySelector('#bt-invoice-payment-sidebar')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    root.querySelector('#bt-invoice-vnpay-btn')?.addEventListener('click', () => {
      const id = selectedDetail?.order?.id;
      if (!id) return;
      perform(async () => {
        const res = await api('/api/billing/orders/' + encodeURIComponent(id) + '/vnpay', 'POST', {});
        if (res?.paymentUrl) location.assign(res.paymentUrl);
      });
    });

    root.querySelector('#bt-invoice-check-btn')?.addEventListener('click', () => {
      void pollSelectedPendingOrder(true);
    });

    root.querySelector('#bt-invoice-cancel-btn')?.addEventListener('click', () => {
      const id = selectedDetail?.order?.id;
      if (!id) return;
      perform(async () => {
        stopPoll();
        await api('/api/billing/orders/' + encodeURIComponent(id) + '/cancel', 'POST', {});
        await refreshBillingData(id, false);
        if (typeof window.refreshAccount === 'function') await window.refreshAccount().catch(() => {});
        if (typeof window.loadPlans === 'function') await window.loadPlans().catch(() => {});
      });
    });

    root.querySelectorAll('[data-copy-val]').forEach((btn: any) => {
      btn.addEventListener('click', () => {
        void copyValue(btn.dataset.copyLabel || 'thông tin', btn.dataset.copyVal || '');
      });
    });

    root.querySelector('#bt-billing-refresh-btn')?.addEventListener('click', () => {
      void refreshBillingData(selectedOrderId, false);
    });

    root.querySelectorAll('[data-billing-filter]').forEach((btn: any) => {
      btn.addEventListener('click', () => {
        filterState = btn.dataset.billingFilter || 'all';
        renderPage();
      });
    });

    const searchForm = root.querySelector('#bt-billing-search-form');
    searchForm?.addEventListener('submit', (ev: Event) => ev.preventDefault());

    const searchInp = root.querySelector('#bt-billing-search-input') as HTMLInputElement | null;
    searchInp?.addEventListener('input', () => {
      const pos = searchInp.selectionStart;
      searchQuery = searchInp.value;
      renderPage();
      const freshInp = document.getElementById('bt-billing-search-input') as HTMLInputElement | null;
      if (freshInp) {
        freshInp.focus();
        if (typeof pos === 'number') freshInp.setSelectionRange(pos, pos);
      }
    });

    root.querySelectorAll('[data-view-invoice]').forEach((btn: any) => {
      btn.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const id = btn.dataset.viewInvoice;
        if (id) void loadOrderDetail(id, { scroll: true, updateUrl: true });
      });
    });

    root.querySelectorAll('[data-print-invoice]').forEach((btn: any) => {
      btn.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const id = btn.dataset.printInvoice;
        if (!id) return;
        if (id === selectedOrderId && selectedDetail?.order?.id === id) {
          window.print();
        } else {
          void loadOrderDetail(id, { scroll: false, updateUrl: true }).then(() => {
            setTimeout(() => window.print(), 120);
          });
        }
      });
    });

    root.querySelectorAll('tr[data-invoice-row]').forEach((row: any) => {
      row.addEventListener('click', (ev: Event) => {
        if ((ev.target as HTMLElement)?.closest('button,a')) return;
        const id = row.dataset.invoiceRow;
        if (id) void loadOrderDetail(id, { scroll: true, updateUrl: true });
      });
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPoll();
    else schedulePoll();
  });

  window.addEventListener('brandtracker:page', (ev: any) => {
    const detail = ev?.detail || {};
    if (detail.page === 'billing' || detail.route === 'billing') {
      void refreshBillingData(detail.orderId || null, false);
    } else {
      stopPoll();
    }
  });

  window.addEventListener('brandtracker:session-changed', () => {
    orders = [];
    subscription = null;
    selectedOrderId = null;
    selectedDetail = null;
    stopPoll();
    if (document.body.dataset.workspaceRoute === 'billing') {
      void refreshBillingData(null, false);
    }
  });

  window.BrandTrackerBilling = Object.freeze({
    reload: (orderId?: string | null) => refreshBillingData(orderId || selectedOrderId, false),
    openInvoice: (orderId: string) => {
      if (typeof showPage === 'function') showPage('/invoices/' + encodeURIComponent(orderId));
      else void loadOrderDetail(orderId, { scroll: true, updateUrl: true });
    }
  });
})();
