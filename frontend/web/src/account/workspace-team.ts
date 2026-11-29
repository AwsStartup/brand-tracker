/**
 * BrandTracker · Business Multi-Seat, Shared Quota, Invite-Link Onboarding & Granular RBAC Hub
 * Template-First reuse of Metronic Demo 10:
 *  - apps/user-management/users/list.html (#kt_table_users, avatar symbol chips, role badges)
 *  - apps/user-management/roles/list.html (#kt_modal_add_role permission matrix)
 *  - apps/projects/targets.html (.border-dashed KPI stat tiles & symbol-group)
 */
(() => {
  'use strict';

  const ROLE_SPECS = {
    Owner: { label: 'Chủ sở hữu', badge: 'badge-light-primary', desc: 'Toàn quyền quản trị không gian, thanh toán, ghế và phân quyền.' },
    Manager: { label: 'Quản lý (Manager)', badge: 'badge-light-success', desc: 'Quản lý thương hiệu, giao việc Kanban, nghiệm thu đóng vấn đề & phân tích.' },
    Analyst: { label: 'Phân tích (Analyst)', badge: 'badge-light-info', desc: 'Chạy phân tích AI, thu thập dữ liệu, duyệt bằng chứng & tạo vấn đề.' },
    Responder: { label: 'Thực thi Kanban (Responder)', badge: 'badge-light-warning', desc: 'Chỉ xử lý các đầu việc Kanban được giao, đọc bằng chứng & trao đổi nội bộ (0 tốn Quota).' },
    Viewer: { label: 'Chỉ xem (Viewer)', badge: 'badge-light', desc: 'Chỉ đọc bài viết gốc, bằng chứng và theo dõi tiến độ báo cáo.' }
  };

  const PERMISSION_MODULES = [
    { key: 'kanban.tasks.own', short: 'Kanban cá nhân', title: 'Xử lý task Kanban & trao đổi @mention', desc: 'Xem bảng Kanban, nhận việc, kéo thả trạng thái task được giao và bình luận.' },
    { key: 'kanban.cases.manage', short: 'Quản lý & Giao việc', title: 'Tạo vấn đề & giao việc cho thành viên', desc: 'Tạo/sửa hồ sơ vấn đề, chia đầu việc và gán người phụ trách trên Kanban.' },
    { key: 'crm.cases.resolve', short: 'Nghiệm thu đóng Case', title: 'Nghiệm thu & đóng vấn đề (Resolved)', desc: 'Duyệt kết quả xử lý cuối cùng và chuyển vấn đề sang Đã giải quyết / Mở lại.' },
    { key: 'evidence.read', short: 'Đọc bằng chứng', title: 'Đọc bài viết & bình luận gốc (0 tốn lượt)', desc: 'Mở kho Hội thoại, cây bình luận và trích dẫn liên kết với vấn đề.' },
    { key: 'evidence.curate', short: 'Duyệt bằng chứng', title: 'Sàng lọc & gắn bằng chứng vào CRM', desc: 'Duyệt nhãn phản hồi ở tab Sàng lọc và chuyển vào hồ sơ vấn đề.' },
    { key: 'analysis.run', short: 'Phân tích AI', title: 'Chạy Phân tích vấn đề AI (dùng Quota chung)', desc: 'Đặt câu hỏi tổng hợp vấn đề & giải pháp trên trang Phân tích.' },
    { key: 'collection.manual', short: 'Thu thập thủ công', title: 'Chạy Thu thập trực tiếp (dùng Quota chung)', desc: 'Tìm kiếm và tải bình luận trực tiếp từ mạng xã hội trên trang Thu thập.' },
    { key: 'collection.schedule', short: 'Lịch tự động', title: 'Cấu hình Lịch thu thập tự động', desc: 'Tạo, bật/tắt chu kỳ theo dõi tự động định kỳ cho thương hiệu.' },
    { key: 'brands.identity', short: 'Hồ sơ thương hiệu', title: 'Thêm/sửa Thương hiệu & Từ khóa nhận diện', desc: 'Cập nhật danh bạ thương hiệu và duyệt bộ quy tắc nhận diện.' }
  ];

  const ROLE_PRESETS = {
    Manager: ['kanban.tasks.own', 'kanban.cases.manage', 'crm.cases.resolve', 'evidence.read', 'evidence.curate', 'analysis.run', 'collection.manual', 'collection.schedule', 'brands.identity'],
    Analyst: ['kanban.tasks.own', 'kanban.cases.manage', 'evidence.read', 'evidence.curate', 'analysis.run', 'collection.manual', 'collection.schedule'],
    Responder: ['kanban.tasks.own', 'evidence.read'],
    Viewer: ['evidence.read']
  };

  let teamOverviewCache = null;
  let loadingTeam = false;
  let lastCreatedInviteUrl = '';
  let pendingInviteToken = null;
  let invitePreviewData = null;

  function ki(name, cls = 'fs-3', paths = 2) {
    let s = '';
    for (let i = 1; i <= paths; i++) s += `<span class="path${i}"></span>`;
    return `<i class="ki-duotone ki-${name} ${cls}" aria-hidden="true">${s}</i>`;
  }

  function el(tag: string, className: any = '', text: any = null): any {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatVnd(v) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v || 0));
  }

  function formatTime(iso) {
    if (!iso) return '—';
    const s = String(iso);
    const d = new Date(s.endsWith('Z') ? s : s + 'Z');
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function callApi(path, method = 'GET', body = undefined) {
    if (typeof window.api === 'function') return await window.api(path, method, body);
    const headers = { 'Content-Type': 'application/json' };
    if (method !== 'GET' && typeof window.businessCsrf === 'function') {
      const token = await window.businessCsrf();
      if (token) headers['X-CSRF-Token'] = token;
    }
    const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    if (!res.ok) {
      const prob = await res.json().catch(() => ({}));
      throw new Error(prob.title || prob.message || `HTTP ${res.status}`);
    }
    return res.status === 204 ? null : res.json();
  }

  function initNativePopovers(root) {
    if (!root || !window.bootstrap?.Popover) return;
    root.querySelectorAll('[data-bs-toggle="popover"]').forEach((node) => {
      if (!window.bootstrap.Popover.getInstance(node)) {
        new window.bootstrap.Popover(node, { container: 'body' });
      }
    });
  }

  function makeTechInfoIcon(content) {
    const btn = el('button', 'btn btn-link btn-sm p-0 ms-1 align-middle text-decoration-none bt-tech-popover-btn');
    btn.type = 'button';
    btn.setAttribute('data-bs-toggle', 'popover');
    btn.setAttribute('data-bs-trigger', 'hover focus');
    btn.setAttribute('data-bs-placement', 'top');
    btn.setAttribute('data-bs-content', content);
    btn.setAttribute('aria-label', 'Giải thích thông số kỹ thuật');
    btn.innerHTML = ki('information-5', 'text-gray-500 fs-6', 3);
    return btn;
  }

  // ---------------------------------------------------------------------------
  // 1. Header Active Workspace Switcher (#kt_header)
  // ---------------------------------------------------------------------------
  function renderHeaderWorkspaceSwitcher(detail) {
    const headerActions = document.querySelector('#kt_header .toolbar-actions');
    if (!headerActions) return;
    let host = document.getElementById('bt-header-ws-switcher');
    const user = detail?.user;
    const workspaces = Array.isArray(detail?.workspaces) ? detail.workspaces : [];
    const active = detail?.activeWorkspace;

    if (!user || workspaces.length === 0 || (workspaces.length <= 1 && active?.isOwner)) {
      if (host) host.hidden = true;
      return;
    }

    if (!host) {
      host = el('div', 'bt-header-ws-switcher d-flex align-items-center gap-1');
      host.id = 'bt-header-ws-switcher';
      headerActions.prepend(host);
    }
    host.hidden = false;
    host.replaceChildren();

    const iconWrap = el('span', 'd-inline-flex align-items-center ps-2');
    iconWrap.innerHTML = ki('briefcase', 'fs-4 text-white', 2);
    const select = el('select', 'bt-header-ws-select');
    select.setAttribute('aria-label', 'Chuyển không gian làm việc');
    for (const ws of workspaces) {
      const roleShort = ROLE_SPECS[ws.role]?.label || ws.role;
      const opt = new Option(`${ws.name} · ${ws.isOwner ? 'Của tôi' : roleShort}`, ws.id);
      opt.selected = !!ws.isActive;
      select.appendChild(opt);
    }
    select.onchange = async () => {
      select.disabled = true;
      try {
        await callApi('/api/account/workspaces/select', 'POST', { workspaceId: select.value });
        if (typeof window.refreshAccount === 'function') await window.refreshAccount();
        window.dispatchEvent(new CustomEvent('brandtracker:session-changed', { detail: window.businessSession }));
        const msg = document.getElementById('message');
        if (msg) msg.textContent = 'Đã chuyển không gian làm việc.';
      } catch (err) {
        const msg = document.getElementById('message');
        if (msg) msg.textContent = err?.message || 'Không thể chuyển không gian.';
      } finally {
        select.disabled = false;
      }
    };
    host.append(iconWrap, select);
  }

  // ---------------------------------------------------------------------------
  // 2. Cryptographic Invite-Link Onboarding Banner (/account?invite=<token>)
  // ---------------------------------------------------------------------------
  function readUrlInviteToken() {
    try {
      const q = new URLSearchParams(window.location.search);
      const t = q.get('invite');
      if (t && t.length >= 16) return t.trim();
    } catch {}
    try {
      return sessionStorage.getItem('bt_pending_invite_token') || null;
    } catch {
      return null;
    }
  }

  function clearStoredInviteToken() {
    pendingInviteToken = null;
    invitePreviewData = null;
    try { sessionStorage.removeItem('bt_pending_invite_token'); } catch {}
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('invite')) {
        url.searchParams.delete('invite');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {}
    const b1 = document.getElementById('bt-auth-invite-banner');
    const b2 = document.getElementById('bt-signed-invite-banner');
    if (b1) { b1.hidden = true; b1.replaceChildren(); }
    if (b2) { b2.hidden = true; b2.replaceChildren(); }
  }

  async function inspectInviteFromUrl() {
    const token = readUrlInviteToken();
    if (!token) return;
    pendingInviteToken = token;
    try { sessionStorage.setItem('bt_pending_invite_token', token); } catch {}
    try {
      invitePreviewData = await callApi('/api/account/invites/' + encodeURIComponent(token));
    } catch (err) {
      invitePreviewData = { valid: false, workspaceName: 'BrandTracker', reason: err?.message || 'Link mời không hợp lệ.' };
    }
    renderInviteBanners();
  }

  function buildInviteBannerCard(isSignedIn) {
    if (!pendingInviteToken || !invitePreviewData) return null;
    const p = invitePreviewData;
    const card = el('div', `card card-flush mb-4 ${p.valid ? 'bt-focal-primary-card' : 'border-danger'}`);
    const body = el('div', 'card-body p-5 d-flex flex-wrap align-items-center justify-content-between gap-4');

    const left = el('div', 'd-flex align-items-start gap-3 min-w-0 flex-grow-1');
    const sym = el('span', 'symbol symbol-45px flex-shrink-0');
    sym.innerHTML = `<span class="symbol-label ${p.valid ? 'bg-light-primary text-primary' : 'bg-light-danger text-danger'}">${ki(p.valid ? 'people' : 'information-5', 'fs-2', p.valid ? 5 : 3)}</span>`;
    const info = el('div', 'd-grid gap-1 min-w-0');

    if (!p.valid) {
      info.append(
        el('h3', 'fs-5 fw-bolder mb-0', 'Link mời không còn hiệu lực'),
        el('p', 'text-muted fs-7 mb-0', p.reason || 'Hãy liên hệ chủ không gian làm việc để nhận link mời mới.')
      );
    } else {
      const roleLabel = ROLE_SPECS[p.role]?.label || p.role;
      info.append(
        el('h3', 'fs-5 fw-bolder mb-0', `Lời mời tham gia không gian: ${p.workspaceName}`),
        el('p', 'text-muted fs-7 mb-0', `Người mời: ${p.inviterName || 'Chủ không gian'} · Vai trò cấp phát: ${roleLabel} · Hết hạn: ${formatTime(p.expiresUtc)}`)
      );
      if (!isSignedIn) {
        info.appendChild(el('span', 'badge badge-light-primary fw-bold w-fit mt-1', 'Đăng nhập hoặc Tạo tài khoản bên dưới để nhận ghế ngay'));
      }
    }
    left.append(sym, info);

    const actions = el('div', 'd-flex flex-wrap align-items-center gap-2');
    if (p.valid && isSignedIn) {
      const acceptBtn = el('button', 'btn btn-primary fw-bold', 'Nhận ghế & Mở Không gian →');
      acceptBtn.type = 'button';
      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        acceptBtn.textContent = 'Đang kết nối…';
        try {
          const res = await callApi('/api/account/invites/' + encodeURIComponent(pendingInviteToken) + '/accept', 'POST', {});
          clearStoredInviteToken();
          if (typeof window.refreshAccount === 'function') await window.refreshAccount();
          window.dispatchEvent(new CustomEvent('brandtracker:session-changed', { detail: window.businessSession }));
          const msg = document.getElementById('message');
          if (msg) msg.textContent = `Đã tham gia không gian "${res.workspaceName}" với vai trò ${ROLE_SPECS[res.role]?.label || res.role}.`;
          const perms = window.businessSession?.activeWorkspace?.permissions || [];
          window.showPage?.(perms.includes('analysis.run') ? 'dashboard' : 'crm');
        } catch (err) {
          acceptBtn.disabled = false;
          acceptBtn.textContent = 'Nhận ghế & Mở Không gian →';
          const msg = document.getElementById('message');
          if (msg) msg.textContent = err?.message || 'Không thể nhận lời mời.';
        }
      };
      actions.appendChild(acceptBtn);
    }
    const dismissBtn = el('button', 'secondary bt-compact-btn', 'Bỏ qua');
    dismissBtn.type = 'button';
    dismissBtn.onclick = clearStoredInviteToken;
    actions.appendChild(dismissBtn);

    body.append(left, actions);
    card.appendChild(body);
    return card;
  }

  function renderInviteBanners() {
    const signedIn = Boolean(window.businessSession?.user);
    const anonHost = document.getElementById('bt-auth-invite-banner');
    const signedHost = document.getElementById('bt-signed-invite-banner');
    if (anonHost) {
      anonHost.replaceChildren();
      const node = !signedIn ? buildInviteBannerCard(false) : null;
      anonHost.hidden = !node;
      if (node) anonHost.appendChild(node);
    }
    if (signedHost) {
      signedHost.replaceChildren();
      const node = signedIn ? buildInviteBannerCard(true) : null;
      signedHost.hidden = !node;
      if (node) signedHost.appendChild(node);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Team, Seats, Shared Quota & Granular RBAC Hub (#bt-account-team-hub)
  // ---------------------------------------------------------------------------
  async function loadAndRenderTeamHub(force = false) {
    const host = document.getElementById('bt-account-team-hub');
    if (!host) return;
    const ws = window.businessSession?.activeWorkspace;
    if (!ws?.id) {
      host.replaceChildren(el('div', 'card card-flush p-6 text-muted', 'Chưa tìm thấy không gian làm việc đang hoạt động.'));
      return;
    }
    if (loadingTeam) return;
    if (!force && teamOverviewCache && teamOverviewCache.workspaceId === ws.id) {
      renderTeamHubDom(host, teamOverviewCache);
      return;
    }
    loadingTeam = true;
    host.replaceChildren(el('div', 'card card-flush p-6 text-muted', 'Đang đồng bộ danh sách thành viên, ghế và bể hạn mức…'));
    try {
      teamOverviewCache = await callApi(`/api/workspaces/${ws.id}/team`);
      renderTeamHubDom(host, teamOverviewCache);
    } catch (err) {
      const errCard = el('div', 'card card-flush p-6 d-grid gap-3');
      errCard.append(
        el('div', 'alert alert-danger mb-0', err?.message || 'Không tải được dữ liệu đội ngũ.'),
        (() => {
          const retry = el('button', 'secondary w-fit', 'Thử lại');
          retry.type = 'button';
          retry.onclick = () => loadAndRenderTeamHub(true);
          return retry;
        })()
      );
      host.replaceChildren(errCard);
    } finally {
      loadingTeam = false;
    }
  }

  function renderTeamHubDom(host, data) {
    host.replaceChildren();
    const wrap = el('div', 'd-grid gap-4');
    const seats = data.seats || {};
    const quota = data.quotaPool || {};
    const canManage = Boolean(data.isOwner || (data.actorPermissions || []).includes('workspace.members'));
    const isBusiness = seats.planTier === 'Business' || (seats.totalSeats || 1) > 1;

    // A. Top Summary Card (Seats + Shared Quota Pool + Primary Invite-Link CTA)
    const topCard = el('div', 'card card-flush');
    const topHead = el('div', 'card-header py-4 px-6 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-3');
    const hLeft = el('div', 'd-flex align-items-center gap-3');
    const sym = el('span', 'symbol symbol-40px flex-shrink-0');
    sym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${ki('people', 'fs-2 text-primary', 5)}</span>`;
    const hTitles = el('div');
    hTitles.append(
      el('h3', 'fs-5 fw-bolder mb-0', `Đội ngũ & Phân quyền · ${data.workspaceName}`),
      el('span', 'text-muted fs-8 fw-semibold', isBusiness
        ? `Gói ${seats.planName} · Dùng chung bể hạn mức & cộng tác Kanban nhóm`
        : 'Đang dùng chế độ Cá nhân (1 ghế) · Nâng cấp gói Business để mở ghế nhân sự & phân quyền RBAC')
    );
    hLeft.append(sym, hTitles);

    const hRight = el('div', 'd-flex flex-wrap align-items-center gap-2');
    const refreshBtn = el('button', 'secondary bt-compact-btn bt-icon-action-btn');
    refreshBtn.type = 'button';
    refreshBtn.setAttribute('aria-label', 'Làm mới');
    refreshBtn.title = 'Làm mới danh sách thành viên';
    refreshBtn.innerHTML = '<i class="ki-duotone ki-arrows-circle fs-4" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
    refreshBtn.onclick = () => loadAndRenderTeamHub(true);
    hRight.appendChild(refreshBtn);

    if (canManage) {
      if (seats.canBuyAddonSeats) {
        const buySeatBtn = el('button', 'secondary bt-compact-btn fw-bold', '+ Mua thêm ghế');
        buySeatBtn.type = 'button';
        buySeatBtn.onclick = () => openAddonSeatsDialog(data);
        hRight.appendChild(buySeatBtn);
      } else if (!isBusiness) {
        const upgBtn = el('button', 'secondary bt-compact-btn fw-bold', 'Mở gói Business (5+ ghế) →');
        upgBtn.type = 'button';
        upgBtn.onclick = () => window.showPage?.('pricing');
        hRight.appendChild(upgBtn);
      }

      const inviteBtn = el('button', 'btn btn-sm btn-primary fw-bold d-inline-flex align-items-center gap-2');
      inviteBtn.type = 'button';
      inviteBtn.id = 'bt-open-invite-link-modal';
      inviteBtn.disabled = !seats.canInvite;
      inviteBtn.title = seats.canInvite ? 'Tạo link mời một lần để gửi cho nhân sự' : 'Cần nâng cấp gói Business hoặc mua thêm ghế trước khi tạo link mời';
      inviteBtn.innerHTML = `${ki('share', 'fs-4 text-white', 2)}<span>Tạo link mời nhân sự</span>`;
      inviteBtn.onclick = () => openCreateInviteDialog(data);
      hRight.appendChild(inviteBtn);
    }
    topHead.append(hLeft, hRight);

    const topBody = el('div', 'card-body p-6 d-grid gap-4');
    const kpiRow = el('div', 'row g-3');
    const kpis = [
      {
        icon: 'profile-user', paths: 4, tone: 'primary',
        val: `${seats.usedSeats || 1} / ${seats.totalSeats || 1} ghế`,
        lbl: isBusiness ? `Bao gồm ${seats.includedSeats} ghế gốc${seats.addonSeats ? ` + ${seats.addonSeats} mua thêm` : ''} (tối đa ${seats.maxSeats})` : 'Gói cá nhân (1 ghế chủ sở hữu)'
      },
      {
        icon: 'chart-pie-simple', paths: 2, tone: 'success',
        val: `${quota.used || 0} / ${quota.limit || 0} lượt`,
        lbl: `Bể Quota dùng chung toàn đội · Còn ${quota.remaining ?? 0} lượt`
      },
      {
        icon: 'shield-tick', paths: 2, tone: 'info',
        val: `${(data.members || []).filter((m) => m.status === 'Active').length} thành viên`,
        lbl: canManage ? `${(data.invites || []).length} link mời đang chờ nhận ghế` : `Vai trò của bạn: ${ROLE_SPECS[data.actorRole]?.label || data.actorRole}`
      }
    ];
    for (const k of kpis) {
      const col = el('div', 'col-md-4');
      const tile = el('div', 'border border-dashed rounded p-4 h-100 d-flex align-items-center gap-3 bt-acct-subwell');
      const kSym = el('span', 'symbol symbol-40px flex-shrink-0');
      kSym.innerHTML = `<span class="symbol-label bg-light-${k.tone} text-${k.tone}">${ki(k.icon, `fs-2 text-${k.tone}`, k.paths)}</span>`;
      const kTxt = el('div', 'min-w-0');
      kTxt.append(el('div', 'fs-4 fw-bolder lh-sm', k.val), el('div', 'fs-8 text-muted fw-semibold', k.lbl));
      tile.append(kSym, kTxt);
      col.appendChild(tile);
      kpiRow.appendChild(col);
    }
    topBody.appendChild(kpiRow);

    if (lastCreatedInviteUrl && canManage) {
      const linkAlert = el('div', 'notice d-flex flex-wrap align-items-center justify-content-between gap-3 bg-light-primary border border-primary border-dashed rounded p-4');
      const lInfo = el('div', 'd-grid gap-1 min-w-0 flex-grow-1');
      lInfo.append(
        el('strong', 'fs-6', 'Link mời nhân sự vừa tạo (chỉ hiển thị một lần — hãy sao chép gửi cho nhân viên):'),
        el('code', 'fs-7 text-break p-2 rounded bg-body border', lastCreatedInviteUrl)
      );
      const copyBtn = el('button', 'btn btn-sm btn-primary fw-bold', 'Sao chép link mời');
      copyBtn.type = 'button';
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(lastCreatedInviteUrl);
          copyBtn.textContent = '✓ Đã sao chép!';
        } catch {
          copyBtn.textContent = 'Hãy bôi đen và copy';
        }
      };
      linkAlert.append(lInfo, copyBtn);
      topBody.appendChild(linkAlert);
    }

    // Active Pending Invite Links (Owner view)
    if (canManage && Array.isArray(data.invites) && data.invites.length > 0) {
      const invWrap = el('div', 'd-grid gap-2');
      invWrap.appendChild(el('div', 'fw-bold fs-7 text-muted', 'Link mời đang mở hiệu lực:'));
      for (const inv of data.invites) {
        const row = el('div', 'border border-dashed rounded px-4 py-3 d-flex flex-wrap align-items-center justify-content-between gap-2');
        const left = el('div', 'd-flex flex-wrap align-items-center gap-2');
        const rSpec = ROLE_SPECS[inv.role] || ROLE_SPECS.Responder;
        left.append(
          el('span', `badge ${rSpec.badge} fw-bold`, rSpec.label),
          el('span', 'fs-7 fw-semibold', inv.note || 'Link mời nhân sự'),
          el('span', 'text-muted fs-8', `Đã nhận ${inv.usedCount}/${inv.maxUses} · Hết hạn ${formatTime(inv.expiresUtc)}${inv.quotaCapPerPeriod != null ? ` · Trần ${inv.quotaCapPerPeriod} lượt` : ''}`)
        );
        const revBtn = el('button', 'secondary bt-compact-btn', 'Thu hồi link');
        revBtn.type = 'button';
        revBtn.onclick = async () => {
          revBtn.disabled = true;
          try {
            await callApi(`/api/workspaces/${data.workspaceId}/invites/${inv.id}`, 'DELETE');
            lastCreatedInviteUrl = '';
            await loadAndRenderTeamHub(true);
          } catch (err) {
            revBtn.disabled = false;
            const msg = document.getElementById('message');
            if (msg) msg.textContent = err?.message || 'Không thể thu hồi link mời.';
          }
        };
        row.append(left, revBtn);
        invWrap.appendChild(row);
      }
      topBody.appendChild(invWrap);
    }

    topCard.append(topHead, topBody);
    wrap.appendChild(topCard);

    // B. Metronic Users & Granular RBAC Table (apps/user-management/users/list.html)
    const tableCard = el('div', 'card card-flush');
    const tHead = el('div', 'card-header py-4 px-6 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2');
    const tLeft = el('div', 'd-flex align-items-center gap-3');
    const tSym = el('span', 'symbol symbol-35px flex-shrink-0');
    tSym.innerHTML = `<span class="symbol-label bg-light-info text-info">${ki('security-user', 'fs-3 text-info', 2)}</span>`;
    tLeft.append(tSym, el('h3', 'fs-5 fw-bold mb-0', 'Danh sách tài khoản thành viên & Ma trận quyền'));
    tHead.append(tLeft, el('span', 'badge badge-light fw-semibold', 'Thu hồi quyền có hiệu lực tức thì qua SSE'));

    const tBody = el('div', 'card-body p-0');
    const resp = el('div', 'table-responsive');
    const table = el('table', 'table align-middle table-row-dashed fs-7 gy-4 mb-0 px-6');
    table.id = 'bt-team-members-table';
    const thead = el('thead');
    const hr = el('tr', 'text-start text-muted fw-bold fs-8 text-uppercase');
    for (const c of ['Thành viên', 'Vai trò', 'Quyền chức năng được bật', 'Quota kỳ này', 'Trạng thái', ...(canManage ? ['Cấu hình'] : [])]) {
      const th = el('th', 'px-4 py-3', c);
      hr.appendChild(th);
    }
    thead.appendChild(hr);

    const tbody = el('tbody', 'fw-semibold');
    for (const m of data.members || []) {
      const tr = el('tr');
      tr.dataset.memberId = m.userId;

      // 1. User Avatar + Name + Email
      const tdUser = el('td', 'px-4');
      const uFlex = el('div', 'd-flex align-items-center gap-3');
      const mono = (String(m.name || 'U').match(/[\p{L}\p{N}]/u)?.[0] || 'U').toUpperCase();
      const av = el('div', 'symbol symbol-circle symbol-40px flex-shrink-0');
      av.innerHTML = `<span class="symbol-label ${m.isOwner ? 'bg-light-primary text-primary' : 'bg-light-info text-info'} fw-bolder fs-6">${mono}</span>`;
      const uCol = el('div', 'd-flex flex-column min-w-0');
      uCol.append(el('span', 'fw-bold fs-6 text-break', m.name), el('span', 'text-muted fs-8 text-break', m.email));
      uFlex.append(av, uCol);
      tdUser.appendChild(uFlex);

      // 2. Role badge
      const tdRole = el('td', 'px-4');
      const rSpec = ROLE_SPECS[m.role] || ROLE_SPECS.Responder;
      tdRole.appendChild(el('span', `badge ${rSpec.badge} fw-bold`, rSpec.label));
      if (m.hasCustomPermissions) {
        tdRole.appendChild(el('span', 'badge badge-light ms-1 fs-8', 'Tùy chỉnh'));
      }

      // 3. Active Module Permissions chips + Brand Scope
      const tdPerms = el('td', 'px-4');
      const chipWrap = el('div', 'd-flex flex-wrap gap-1');
      if (m.isOwner) {
        chipWrap.appendChild(el('span', 'badge badge-light-primary fw-semibold', 'Toàn quyền không gian & Thanh toán'));
      } else {
        const pSet = new Set(m.permissions || []);
        for (const mod of PERMISSION_MODULES) {
          if (pSet.has(mod.key)) {
            chipWrap.appendChild(el('span', 'badge badge-light fw-semibold', mod.short));
          }
        }
        if (m.brandScopeMode === 'Selected') {
          chipWrap.appendChild(el('span', 'badge badge-light-warning fw-semibold', `Giới hạn ${m.brandIds?.length || 0} thương hiệu`));
        }
      }
      tdPerms.appendChild(chipWrap);

      // 4. Quota Usage / Cap
      const tdQuota = el('td', 'px-4');
      const capLabel = m.isOwner || m.quotaCapPerPeriod == null
        ? `${m.quotaUsedInPeriod || 0} lượt (dùng chung bể)`
        : `${m.quotaUsedInPeriod || 0} / ${m.quotaCapPerPeriod} lượt`;
      tdQuota.appendChild(el('span', 'fw-bold font-monospace', capLabel));

      // 5. Status
      const tdStatus = el('td', 'px-4');
      const isAct = m.status === 'Active';
      tdStatus.appendChild(el('span', `badge ${isAct ? 'badge-light-success' : 'badge-light-danger'} fw-bold`, isAct ? 'Đang hoạt động' : 'Tạm khóa ghế'));

      tr.append(tdUser, tdRole, tdPerms, tdQuota, tdStatus);

      if (canManage) {
        const tdAct = el('td', 'px-4 text-end');
        if (m.isOwner) {
          tdAct.appendChild(el('span', 'text-muted fs-8', 'Chủ không gian'));
        } else {
          const editBtn = el('button', 'secondary bt-compact-btn', 'Phân quyền');
          editBtn.type = 'button';
          editBtn.setAttribute('aria-label', 'Phân quyền cho ' + m.name);
          editBtn.onclick = () => openEditMemberDialog(data, m);
          tdAct.appendChild(editBtn);
        }
        tr.appendChild(tdAct);
      }
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    resp.appendChild(table);
    tBody.appendChild(resp);
    tableCard.append(tHead, tBody);
    wrap.appendChild(tableCard);

    host.appendChild(wrap);
    initNativePopovers(host);
  }

  // ---------------------------------------------------------------------------
  // 4. Dialogs: Invite-Link Generator, Member RBAC Matrix & Prorated Add-on Seats
  // ---------------------------------------------------------------------------
  function ensureDialog(id, label) {
    let dlg = document.getElementById(id);
    if (!dlg) {
      dlg = el('dialog', 'crm-dialog bt-team-dialog');
      dlg.id = id;
      dlg.setAttribute('aria-label', label);
      document.body.appendChild(dlg);
    }
    return dlg;
  }

  function buildRbacMatrixEditor({ initialRole, initialPerms, initialBrandMode, initialBrandIds, initialQuotaCap, brands }) {
    let selectedRole = initialRole || 'Responder';
    const checkedPerms = new Set(initialPerms || ROLE_PRESETS[selectedRole] || ROLE_PRESETS.Responder);
    const checkedBrands = new Set(initialBrandIds || []);

    const root = el('div', 'd-grid gap-3');

    // Role preset selector
    const roleGroup = el('div', 'd-grid gap-1');
    const roleLbl = el('label', 'fw-bold fs-7', 'Vai trò gốc (Preset nhanh)');
    const roleSel = el('select', 'form-select form-select-sm form-select-solid');
    roleSel.name = 'role';
    for (const rKey of ['Responder', 'Analyst', 'Manager', 'Viewer']) {
      const opt = new Option(`${ROLE_SPECS[rKey].label} — ${ROLE_SPECS[rKey].desc}`, rKey);
      opt.selected = rKey === selectedRole;
      roleSel.appendChild(opt);
    }
    roleGroup.append(roleLbl, roleSel);
    root.appendChild(roleGroup);

    // Granular Module Checkboxes (Metronic roles/list.html matrix style)
    const matrixBox = el('div', 'border rounded p-3 d-grid gap-2 bt-acct-subwell');
    matrixBox.appendChild(el('div', 'fw-bold fs-7', 'Quyền sử dụng chi tiết theo chức năng (Bật/tắt tùy ý cho nhân viên):'));
    const permInputs = new Map();

    for (const mod of PERMISSION_MODULES) {
      const row = el('label', 'd-flex align-items-start gap-2 py-1 cursor-pointer');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'form-check-input mt-1 flex-shrink-0';
      cb.value = mod.key;
      cb.checked = checkedPerms.has(mod.key);
      permInputs.set(mod.key, cb);
      const txt = el('div', 'd-grid');
      txt.append(el('span', 'fw-bold fs-7', mod.title), el('span', 'text-muted fs-8', mod.desc));
      row.append(cb, txt);
      matrixBox.appendChild(row);
    }
    root.appendChild(matrixBox);

    roleSel.onchange = () => {
      selectedRole = roleSel.value;
      const preset = new Set(ROLE_PRESETS[selectedRole] || []);
      for (const [k, cb] of permInputs.entries()) {
        cb.checked = preset.has(k);
      }
    };

    // Brand Scope + Personal Quota Cap row
    const twoCol = el('div', 'row g-3');
    const colScope = el('div', 'col-md-6 d-grid gap-2');
    const scopeLbl = el('label', 'fw-bold fs-7', 'Phạm vi thương hiệu được thấy');
    const scopeSel = el('select', 'form-select form-select-sm form-select-solid');
    scopeSel.append(
      new Option('Tất cả thương hiệu trong không gian', 'All', initialBrandMode !== 'Selected', initialBrandMode !== 'Selected'),
      new Option('Chỉ các thương hiệu được chỉ định', 'Selected', initialBrandMode === 'Selected', initialBrandMode === 'Selected')
    );
    const brandCheckList = el('div', 'border border-dashed rounded p-2 d-grid gap-1');
    brandCheckList.hidden = scopeSel.value !== 'Selected';
    const brandCbs = [];
    if ((brands || []).length === 0) {
      brandCheckList.appendChild(el('span', 'text-muted fs-8', 'Chưa có thương hiệu nào. Hãy tạo thương hiệu trước khi giới hạn phạm vi.'));
    } else {
      for (const b of brands) {
        const bl = el('label', 'd-flex align-items-center gap-2 fs-7');
        const bcb = document.createElement('input');
        bcb.type = 'checkbox';
        bcb.value = b.id;
        bcb.checked = checkedBrands.has(b.id);
        brandCbs.push(bcb);
        bl.append(bcb, el('span', null, b.name));
        brandCheckList.appendChild(bl);
      }
    }
    scopeSel.onchange = () => { brandCheckList.hidden = scopeSel.value !== 'Selected'; };
    colScope.append(scopeLbl, scopeSel, brandCheckList);

    const colCap = el('div', 'col-md-6 d-grid gap-1 align-content-start');
    const capLbl = el('label', 'fw-bold fs-7 d-inline-flex align-items-center', 'Trần Quota cá nhân / kỳ');
    capLbl.appendChild(makeTechInfoIcon('Để trống nếu cho phép dùng chung toàn bộ bể hạn mức của công ty. Đặt 0 nếu chỉ cho làm Kanban không tiêu tốn lượt AI/thu thập.'));
    const capInp = el('input', 'form-control form-control-sm form-control-solid');
    capInp.type = 'number';
    capInp.min = '0';
    capInp.max = '100000';
    capInp.placeholder = 'Để trống = dùng chung bể';
    capInp.value = initialQuotaCap != null ? String(initialQuotaCap) : '';
    colCap.append(capLbl, capInp);

    twoCol.append(colScope, colCap);
    root.appendChild(twoCol);

    return {
      root,
      readValues() {
        const perms = [];
        for (const [k, cb] of permInputs.entries()) if (cb.checked) perms.push(k);
        const brandMode = scopeSel.value;
        const brandIds = brandMode === 'Selected' ? brandCbs.filter((c) => c.checked).map((c) => c.value) : [];
        const rawCap = capInp.value.trim();
        const quotaCapPerPeriod = rawCap === '' ? null : Number(rawCap);
        return { role: roleSel.value, permissions: perms, brandScopeMode: brandMode, brandIds, quotaCapPerPeriod };
      }
    };
  }

  function openCreateInviteDialog(teamData) {
    const dlg = ensureDialog('bt-invite-modal', 'Tạo link mời nhân sự tham gia không gian làm việc');
    dlg.replaceChildren();
    const form = el('form', 'd-grid gap-3 p-1');

    const head = el('div', 'd-flex align-items-center justify-content-between pb-3 border-bottom');
    head.append(el('h2', 'fs-4 fw-bolder mb-0', 'Tạo link mời nhân sự tham gia'), (() => {
      const x = el('button', 'secondary bt-compact-btn', '✕');
      x.type = 'button';
      x.onclick = () => dlg.close();
      return x;
    })());

    const errBox = el('div', 'alert alert-danger mb-0');
    errBox.hidden = true;

    const editor = buildRbacMatrixEditor({
      initialRole: 'Responder',
      initialPerms: ROLE_PRESETS.Responder,
      initialBrandMode: 'All',
      initialBrandIds: [],
      initialQuotaCap: 0,
      brands: teamData.brands || []
    });

    const metaRow = el('div', 'row g-3');
    const noteCol = el('div', 'col-md-8');
    const noteLbl = el('label', 'fw-bold fs-7 d-block', 'Ghi chú gợi nhớ (ví dụ: Team CSKH ca sáng)');
    const noteInp = el('input', 'form-control form-control-sm form-control-solid mt-1');
    noteInp.maxLength = 240;
    noteInp.placeholder = 'Tùy chọn ghi chú nội bộ cho link mời này…';
    noteLbl.appendChild(noteInp);
    noteCol.appendChild(noteLbl);

    const expCol = el('div', 'col-md-4');
    const expLbl = el('label', 'fw-bold fs-7 d-block', 'Hiệu lực link (giờ)');
    const expInp = el('input', 'form-control form-control-sm form-control-solid mt-1');
    expInp.type = 'number';
    expInp.min = '1';
    expInp.max = '720';
    expInp.value = '72';
    expLbl.appendChild(expInp);
    expCol.appendChild(expLbl);
    metaRow.append(noteCol, expCol);

    const foot = el('div', 'd-flex justify-content-end gap-2 pt-3 border-top');
    const cancelBtn = el('button', 'secondary', 'Đóng');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => dlg.close();
    const submitBtn = el('button', 'btn btn-primary fw-bold', 'Tạo link mời ngay');
    submitBtn.type = 'submit';
    foot.append(cancelBtn, submitBtn);

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      errBox.hidden = true;
      submitBtn.disabled = true;
      try {
        const vals = editor.readValues();
        const res = await callApi(`/api/workspaces/${teamData.workspaceId}/invites`, 'POST', {
          ...vals,
          expiresInHours: Number(expInp.value || 72),
          maxUses: 1,
          note: noteInp.value.trim()
        });
        lastCreatedInviteUrl = `${window.location.origin}${res.invitePath}`;
        try { await navigator.clipboard?.writeText(lastCreatedInviteUrl); } catch {}
        dlg.close();
        await loadAndRenderTeamHub(true);
      } catch (err) {
        errBox.textContent = err?.message || 'Không tạo được link mời.';
        errBox.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    };

    form.append(head, errBox, editor.root, metaRow, foot);
    dlg.appendChild(form);
    initNativePopovers(dlg);
    dlg.showModal();
  }

  function openEditMemberDialog(teamData, member) {
    const dlg = ensureDialog('bt-member-rbac-modal', 'Chỉnh sửa phân quyền thành viên');
    dlg.replaceChildren();
    const form = el('form', 'd-grid gap-3 p-1');

    const head = el('div', 'd-flex align-items-center justify-content-between pb-3 border-bottom');
    head.append(el('h2', 'fs-4 fw-bolder mb-0', `Phân quyền: ${member.name}`), (() => {
      const x = el('button', 'secondary bt-compact-btn', '✕');
      x.type = 'button';
      x.onclick = () => dlg.close();
      return x;
    })());

    const errBox = el('div', 'alert alert-danger mb-0');
    errBox.hidden = true;

    const editor = buildRbacMatrixEditor({
      initialRole: member.role,
      initialPerms: member.permissions,
      initialBrandMode: member.brandScopeMode,
      initialBrandIds: member.brandIds,
      initialQuotaCap: member.quotaCapPerPeriod,
      brands: teamData.brands || []
    });

    const statusGrp = el('div', 'd-grid gap-1');
    const stLbl = el('label', 'fw-bold fs-7', 'Trạng thái ghế thành viên');
    const stSel = el('select', 'form-select form-select-sm form-select-solid');
    for (const [val, txt] of [
      ['Active', 'Đang hoạt động · Giữ ghế trong không gian'],
      ['Suspended', 'Tạm dừng · Khóa quyền truy cập ngay & giải phóng ghế'],
      ['Revoked', 'Thu hồi vĩnh viễn · Xóa khỏi đội ngũ']
    ]) {
      const o = new Option(txt, val);
      o.selected = member.status === val;
      stSel.appendChild(o);
    }
    statusGrp.append(stLbl, stSel);

    const foot = el('div', 'd-flex justify-content-end gap-2 pt-3 border-top');
    const cancelBtn = el('button', 'secondary', 'Hủy');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => dlg.close();
    const saveBtn = el('button', 'btn btn-primary fw-bold', 'Lưu phân quyền');
    saveBtn.type = 'submit';
    foot.append(cancelBtn, saveBtn);

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      errBox.hidden = true;
      saveBtn.disabled = true;
      try {
        const vals = editor.readValues();
        await callApi(`/api/workspaces/${teamData.workspaceId}/members/${member.userId}`, 'PUT', {
          ...vals,
          status: stSel.value,
          revision: member.revision
        });
        dlg.close();
        await loadAndRenderTeamHub(true);
      } catch (err) {
        errBox.textContent = err?.message || 'Không lưu được phân quyền.';
        errBox.hidden = false;
      } finally {
        saveBtn.disabled = false;
      }
    };

    form.append(head, errBox, editor.root, statusGrp, foot);
    dlg.appendChild(form);
    initNativePopovers(dlg);
    dlg.showModal();
  }

  function openAddonSeatsDialog(teamData) {
    const dlg = ensureDialog('bt-addon-seats-modal', 'Mua thêm ghế thành viên');
    dlg.replaceChildren();
    const form = el('form', 'd-grid gap-3 p-1');
    const seats = teamData.seats || {};
    const maxAdd = Math.max(1, (seats.maxSeats || 50) - (seats.totalSeats || 1));

    const head = el('div', 'd-flex align-items-center justify-content-between pb-3 border-bottom');
    head.append(el('h2', 'fs-4 fw-bolder mb-0', 'Mua thêm ghế thành viên (Tính theo ngày còn lại)'), (() => {
      const x = el('button', 'secondary bt-compact-btn', '✕');
      x.type = 'button';
      x.onclick = () => dlg.close();
      return x;
    })());

    const errBox = el('div', 'alert alert-danger mb-0');
    errBox.hidden = true;

    const countLbl = el('label', 'fw-bold fs-7 d-block', `Số ghế muốn mở thêm (tối đa thêm ${maxAdd} ghế)`);
    const countInp = el('input', 'form-control form-control-solid mt-1');
    countInp.type = 'number';
    countInp.min = '1';
    countInp.max = String(maxAdd);
    countInp.value = '2';
    countLbl.appendChild(countInp);

    const quoteBox = el('div', 'border border-dashed rounded p-4 d-grid gap-1 bt-acct-subwell');
    quoteBox.textContent = 'Đang tính chi phí theo số ngày còn lại của kỳ gói…';

    const updateQuote = async () => {
      const n = Math.max(1, Math.min(maxAdd, Number(countInp.value || 1)));
      try {
        const q = await callApi('/api/billing/seats/quote', 'POST', { seatsToAdd: n });
        quoteBox.replaceChildren(
          el('div', 'fs-5 fw-bolder text-primary', `Thành tiền trả trước: ${formatVnd(q.amountVnd)}`),
          el('div', 'fs-7 text-muted', `+${q.seatsToAdd} ghế × ${formatVnd(q.extraSeatPriceVnd)}/kỳ × (${q.remainingDays}/${q.planDurationDays} ngày còn lại)`),
          el('div', 'fs-8 fw-semibold', `Tổng ghế sau khi kích hoạt: ${q.currentSeats + q.seatsToAdd}/${q.maxSeats} ghế · Đồng bộ hạn đến ${formatTime(q.endsUtc)}`)
        );
      } catch (err) {
        quoteBox.textContent = err?.message || 'Chưa tính được báo giá ghế.';
      }
    };
    countInp.oninput = () => { void updateQuote(); };
    void updateQuote();

    const foot = el('div', 'd-flex justify-content-end gap-2 pt-3 border-top');
    const cancelBtn = el('button', 'secondary', 'Đóng');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => dlg.close();
    const payBtn = el('button', 'btn btn-primary fw-bold', 'Tạo đơn thanh toán VietQR / VNPay →');
    payBtn.type = 'submit';
    foot.append(cancelBtn, payBtn);

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      payBtn.disabled = true;
      errBox.hidden = true;
      try {
        const res = await callApi('/api/billing/seats/orders', 'POST', { seatsToAdd: Number(countInp.value || 1) });
        dlg.close();
        if (typeof window.renderCheckout === 'function') window.renderCheckout(res);
        else window.showPage?.('pricing');
      } catch (err) {
        errBox.textContent = err?.message || 'Không thể tạo đơn mua thêm ghế.';
        errBox.hidden = false;
      } finally {
        payBtn.disabled = false;
      }
    };

    form.append(head, errBox, countLbl, quoteBox, foot);
    dlg.appendChild(form);
    dlg.showModal();
  }

  window.addEventListener('brandtracker:workspace-context', (ev) => {
    renderHeaderWorkspaceSwitcher(ev.detail);
    renderInviteBanners();
    const teamCol = document.getElementById('bt-team-col');
    if (teamCol && !teamCol.hidden) void loadAndRenderTeamHub(true);
  });

  window.addEventListener('DOMContentLoaded', () => {
    void inspectInviteFromUrl();
  });
  void inspectInviteFromUrl();

  Object.assign(window, {
    BrandTrackerTeamHub: {
      load: loadAndRenderTeamHub,
      inspectInvite: inspectInviteFromUrl,
      roleLabel: (r) => ROLE_SPECS[r]?.label || r
    }
  });
})();
