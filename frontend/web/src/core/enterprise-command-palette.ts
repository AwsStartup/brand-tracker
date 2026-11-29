/* Enterprise Command Palette & Clean-URL Toolbar Enhancements */
(() => {
  'use strict';

  const COMMANDS = [
    { id: 'dashboard', label: 'Tổng quan Dashboard Demo 10', section: 'Dashboards', path: '/dashboard', keywords: 'dashboard tong quan kpi xu huong calendar' },
    { id: 'launcher', label: 'Trung tâm khởi chạy (Launcher)', section: 'Dashboards', path: '/launcher', keywords: 'launcher trung tam khoi chay bat dau' },
    { id: 'brands', label: 'Danh bạ thương hiệu', section: 'Không gian làm việc', path: '/brands', keywords: 'thuong hieu brands ho so keyword' },
    { id: 'collect', label: 'Thu thập phản hồi mới (API / URL / Playwright)', section: 'Theo dõi & thu thập', path: '/collect', keywords: 'thu thap crawl search api youtube tiktok facebook' },
    { id: 'research', label: 'Chủ đề đang theo dõi định kỳ', section: 'Theo dõi & thu thập', path: '/research', keywords: 'tracker theo doi dinh ky monitor' },
    { id: 'collected', label: 'Tiến độ & Kết quả vừa thu thập', section: 'Theo dõi & thu thập', path: '/collected', keywords: 'ket qua thu thap tien do live' },
    { id: 'conversations', label: 'Thư viện phản hồi & bình luận', section: 'Phản hồi', path: '/conversations', keywords: 'phan hoi binh luan hoi thoai threads comments' },
    { id: 'explore', label: 'Phân tích vấn đề & đề xuất giải pháp', section: 'Phân tích', path: '/explore', keywords: 'phan tich ai tong hop giai phap' },
    { id: 'graph', label: 'Phòng Lab Đồ thị bằng chứng 2D/3D', section: 'Phân tích', path: '/graph', keywords: 'do thi graph 3d lab bang chung' },
    { id: 'crm', label: 'Xử lý vấn đề & hành động (CRM)', section: 'Vấn đề & hành động', path: '/crm', keywords: 'crm van de case kanban hanh dong' },
    { id: 'pricing', label: 'Gói dịch vụ & Thanh toán (SePay / VNPay)', section: 'Thương mại', path: '/pricing', keywords: 'goi dich vu bang gia thanh toan vnpay sepay' },
    { id: 'account', label: 'Tài khoản, bảo mật & thông báo', section: 'Tài khoản', path: '/account', keywords: 'tai khoan dang nhap mat khau thong bao' },
    { id: 'admin/collection', label: 'Thu thập, Nguồn, API Free Trial & Cookie Vault', section: 'Quản trị', path: '/admin/collection', adminOnly: true, keywords: 'nguon sources api key cookie playwright quota thu thap' },
    { id: 'admin/system-config', label: 'Trung tâm cấu hình hệ thống & AI', section: 'Quản trị', path: '/admin/system-config', adminOnly: true, keywords: 'admin cau hinh system config bedrock openai' },
    { id: 'admin/payments', label: 'Đối soát thanh toán SePay & VNPay', section: 'Quản trị', path: '/admin/payments', adminOnly: true, keywords: 'admin doi soat thanh toan don hang' },
    { id: 'admin/widgets', label: 'Thư viện 175 Widget Metronic Demo 10', section: 'Quản trị', path: '/admin/widgets', adminOnly: true, keywords: 'admin widget demo 10 m001 m175 thu vien' }
  ];

  let backdrop = null, input = null, list = null, selectedIndex = 0, visibleItems = [];

  function normalize(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
  }

  function isAdmin() {
    const s = window.businessSession;
    return !s?.enabled || s?.user?.role === 'Admin';
  }

  function ensureModal() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.className = 'bt-cmdk-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="bt-cmdk-dialog" role="dialog" aria-modal="true" aria-label="Bảng lệnh điều hướng nhanh">
        <form role="search" autocomplete="off" onsubmit="return false" class="bt-cmdk-search-row">
          <span class="bt-cmdk-icon" aria-hidden="true">⌘</span>
          <input id="bt-cmdk-search" name="bt_cmdk_search" type="search" autocomplete="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="bt-cmdk-input" placeholder="Chuyển nhanh tới trang, chức năng hoặc nhập câu hỏi phân tích…" aria-label="Tìm lệnh nhanh">
          <kbd class="bt-cmdk-esc">ESC</kbd>
        </form>
        <div class="bt-cmdk-list" role="listbox"></div>
        <div class="bt-cmdk-footer">
          <span>↑↓ Di chuyển</span>
          <span>↵ Mở ngay</span>
          <span>URL thật · Không cần tải lại trang</span>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    input = backdrop.querySelector('.bt-cmdk-input');
    list = backdrop.querySelector('.bt-cmdk-list');

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closePalette();
    });
    input.addEventListener('input', () => {
      selectedIndex = 0;
      renderItems();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (visibleItems.length) {
          selectedIndex = (selectedIndex + 1) % visibleItems.length;
          renderItems();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (visibleItems.length) {
          selectedIndex = (selectedIndex - 1 + visibleItems.length) % visibleItems.length;
          renderItems();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = visibleItems[selectedIndex];
        if (chosen) executeItem(chosen);
      }
    });
  }

  function renderItems() {
    const q = normalize(input.value);
    const admin = isAdmin();
    visibleItems = COMMANDS.filter((c) => (!c.adminOnly || admin) && (!q || normalize(c.label + ' ' + c.section + ' ' + c.keywords + ' ' + c.path).includes(q)));
    if (input.value.trim().length > 2) {
      visibleItems.push({
        id: '__ask__',
        label: `Phân tích câu hỏi: "${input.value.trim().slice(0, 80)}"`,
        section: 'Truy vấn nhanh',
        path: '/explore',
        queryText: input.value.trim()
      });
    }
    list.replaceChildren();
    visibleItems.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'option';
      btn.setAttribute('aria-selected', String(idx === selectedIndex));
      btn.className = 'bt-cmdk-item' + (idx === selectedIndex ? ' is-selected' : '');
      const left = document.createElement('div');
      left.className = 'bt-cmdk-item-main';
      const sec = document.createElement('small');
      sec.textContent = item.section;
      const title = document.createElement('strong');
      title.textContent = item.label;
      left.append(sec, title);
      const right = document.createElement('code');
      right.className = 'bt-cmdk-path';
      right.textContent = item.path;
      btn.append(left, right);
      btn.onclick = () => executeItem(item);
      list.appendChild(btn);
    });
  }

  function executeItem(item) {
    closePalette();
    if (item.queryText) {
      window.showPage?.('/explore');
      const qInput = document.getElementById('discovery-query');
      if (qInput) {
        qInput.value = item.queryText;
        qInput.focus();
      }
      return;
    }
    window.showPage?.(item.path);
  }

  function openPalette() {
    ensureModal();
    backdrop.hidden = false;
    input.value = '';
    selectedIndex = 0;
    renderItems();
    input.focus();
  }

  function closePalette() {
    if (!backdrop) return;
    backdrop.hidden = true;
  }

  function enhanceToolbar() {
    const toolbarLoc = document.querySelector('.studio-toolbar .toolbar-location');
    const toolbarActions = document.querySelector('.studio-toolbar .toolbar-actions');
    if (toolbarLoc && !document.getElementById('toolbar-url-pill')) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'toolbar-url-pill';
      pill.className = 'bt-url-pill';
      pill.dataset.btExpert = 'true';
      pill.title = 'Sao chép đường dẫn trực tiếp của màn hình này';
      pill.textContent = location.pathname === '/' ? '/brands' : location.pathname;
      pill.onclick = async () => {
        try {
          await navigator.clipboard?.writeText(location.href);
          const prev = pill.textContent;
          pill.textContent = '✓ Đã chép URL';
          setTimeout(() => { pill.textContent = location.pathname || prev; }, 1400);
        } catch { }
      };
      toolbarLoc.appendChild(pill);
    }

    if (toolbarActions && !document.getElementById('cmd-palette-trigger')) {
      const cmdBtn = document.createElement('button');
      cmdBtn.type = 'button';
      cmdBtn.id = 'cmd-palette-trigger';
      cmdBtn.className = 'bt-cmd-trigger';
      cmdBtn.dataset.btExpert = 'true';
      cmdBtn.setAttribute('aria-label', 'Mở bảng điều hướng nhanh (Alt + K)');
      cmdBtn.innerHTML = '<span>Điều hướng</span><kbd>Alt K</kbd>';
      cmdBtn.onclick = openPalette;
      toolbarActions.prepend(cmdBtn);
    }
  }

  function updateUrlPill() {
    const pill = document.getElementById('toolbar-url-pill');
    if (pill && !pill.textContent.startsWith('✓')) {
      pill.textContent = location.protocol === 'file:'
        ? ('/' + (document.body.dataset.workspaceRoute || 'brands'))
        : (location.pathname === '/' ? ('/' + (document.body.dataset.workspaceRoute || 'brands')) : location.pathname);
    }
  }

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (backdrop && !backdrop.hidden) closePalette();
      else openPalette();
    } else if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      closePalette();
    }
  });

  window.addEventListener('brandtracker:page', updateUrlPill);
  window.addEventListener('popstate', updateUrlPill);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { enhanceToolbar(); updateUrlPill(); });
  } else {
    enhanceToolbar();
    updateUrlPill();
  }
})();
