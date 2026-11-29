/* ==========================================================================
   BrandTracker · Layout-Matched Skeleton Screen + Shimmer + 240ms Fade-In Engine
   Zero-CLS placeholders matching avatars, titles, KPIs, tables, Kanban & cards
   ========================================================================== */
(() => {
  'use strict';

  function block(cls = '', style = ''): HTMLElement {
    const node = document.createElement('div');
    node.className = `bt-skel-block wm-skeleton ${cls}`.trim();
    node.setAttribute('aria-hidden', 'true');
    if (style) node.setAttribute('style', style);
    return node;
  }

  function container(label = 'Đang tải dữ liệu giao diện…', extraCls = ''): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = `bt-skeleton-screen wm-skeleton ${extraCls}`.trim();
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    wrap.setAttribute('aria-busy', 'true');
    const sr = document.createElement('span');
    sr.className = 'bt-skel-sr-only';
    sr.textContent = label;
    wrap.appendChild(sr);
    return wrap;
  }

  function kpiTile(): HTMLElement {
    const card = document.createElement('div');
    card.className = 'bt-skel-card bt-skel-stack wm-skeleton';
    card.setAttribute('aria-hidden', 'true');
    const top = document.createElement('div');
    top.className = 'bt-skel-between';
    top.append(block('', 'width:52%;height:13px'), block('', 'width:36px;height:36px;border-radius:10px'));
    card.append(top, block('', 'width:42%;height:28px;margin-top:4px'), block('', 'width:76%;height:11px'));
    return card;
  }

  function dashboard(): HTMLElement {
    const root = container('Đang tải bảng tổng quan…', 'bt-skel-stack');
    root.style.gap = '18px';
    const kpis = document.createElement('div');
    kpis.className = 'bt-skel-kpi-grid';
    for (let i = 0; i < 4; i++) kpis.appendChild(kpiTile());

    const split = document.createElement('div');
    split.className = 'bt-skel-split-2';

    const chartCard = document.createElement('div');
    chartCard.className = 'bt-skel-card bt-skel-stack wm-skeleton';
    chartCard.setAttribute('aria-hidden', 'true');
    const chartHead = document.createElement('div');
    chartHead.className = 'bt-skel-between';
    const headLeft = document.createElement('div');
    headLeft.className = 'bt-skel-row';
    headLeft.append(block('', 'width:38px;height:38px;border-radius:10px'), block('', 'width:190px;height:16px'));
    chartHead.append(headLeft, block('bt-skel-pill', 'width:96px;height:28px'));
    chartCard.append(chartHead, block('', 'width:100%;height:220px;border-radius:10px;margin-top:6px'));

    const sideCard = document.createElement('div');
    sideCard.className = 'bt-skel-card bt-skel-stack wm-skeleton';
    sideCard.setAttribute('aria-hidden', 'true');
    sideCard.appendChild(block('', 'width:150px;height:16px;margin-bottom:4px'));
    for (let i = 0; i < 4; i++) {
      const item = document.createElement('div');
      item.className = 'bt-skel-row';
      item.style.padding = '6px 0';
      const lines = document.createElement('div');
      lines.className = 'bt-skel-stack';
      lines.style.flex = '1';
      lines.style.gap = '6px';
      lines.append(block('', 'width:78%;height:13px'), block('', 'width:48%;height:11px'));
      item.append(block('bt-skel-circle', 'width:36px;height:36px;flex-shrink:0'), lines);
      sideCard.appendChild(item);
    }

    split.append(chartCard, sideCard);
    root.append(kpis, split);
    return root;
  }

  function crmBrands(count = 6): HTMLElement {
    const root = container('Đang tải danh bạ thương hiệu…', 'bt-skel-stack');
    root.style.gap = '16px';
    const grid = document.createElement('div');
    grid.className = 'bt-skel-cards-3';
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'bt-skel-card bt-skel-stack wm-skeleton';
      card.setAttribute('aria-hidden', 'true');
      const head = document.createElement('div');
      head.className = 'bt-skel-between';
      const idWrap = document.createElement('div');
      idWrap.className = 'bt-skel-row';
      const txt = document.createElement('div');
      txt.className = 'bt-skel-stack';
      txt.style.gap = '6px';
      txt.append(block('', 'width:120px;height:15px'), block('', 'width:78px;height:11px'));
      idWrap.append(block('bt-skel-circle', 'width:40px;height:40px;flex-shrink:0'), txt);
      head.append(idWrap, block('bt-skel-pill', 'width:68px;height:22px'));
      card.append(
        head,
        block('', 'width:94%;height:12px;margin-top:4px'),
        block('', 'width:68%;height:12px'),
        block('', 'width:100%;height:34px;border-radius:8px;margin-top:6px'),
      );
      grid.appendChild(card);
    }
    root.appendChild(grid);
    return root;
  }

  function crmTable(rows = 5): HTMLElement {
    const root = container('Đang tải hồ sơ vấn đề CRM…', 'bt-skel-card bt-skel-stack');
    root.style.gap = '12px';
    const head = document.createElement('div');
    head.className = 'bt-skel-between';
    head.style.paddingBottom = '8px';
    head.style.borderBottom = '1px solid var(--bt-skel-border)';
    head.append(block('', 'width:180px;height:15px'), block('bt-skel-pill', 'width:110px;height:28px'));
    root.appendChild(head);
    for (let i = 0; i < rows; i++) {
      const row = document.createElement('div');
      row.className = 'bt-skel-between';
      row.style.padding = '8px 0';
      const left = document.createElement('div');
      left.className = 'bt-skel-row';
      left.style.flex = '1';
      const copy = document.createElement('div');
      copy.className = 'bt-skel-stack';
      copy.style.flex = '1';
      copy.style.gap = '6px';
      copy.append(block('', `width:${68 - (i % 3) * 9}%;height:14px`), block('', 'width:40%;height:11px'));
      left.append(block('bt-skel-circle', 'width:34px;height:34px;flex-shrink:0'), copy);
      const right = document.createElement('div');
      right.className = 'bt-skel-row';
      right.append(block('bt-skel-pill', 'width:76px;height:24px'), block('bt-skel-pill', 'width:64px;height:24px'));
      row.append(left, right);
      root.appendChild(row);
    }
    return root;
  }

  function crmBoard(): HTMLElement {
    const root = container('Đang tải bảng Kanban xử lý vấn đề…', 'bt-skel-kpi-grid');
    for (let col = 0; col < 4; col++) {
      const lane = document.createElement('div');
      lane.className = 'bt-skel-card bt-skel-stack wm-skeleton';
      lane.setAttribute('aria-hidden', 'true');
      const head = document.createElement('div');
      head.className = 'bt-skel-between';
      head.append(block('', 'width:105px;height:14px'), block('bt-skel-pill', 'width:28px;height:20px'));
      lane.appendChild(head);
      for (let c = 0; c < 2; c++) {
        const item = document.createElement('div');
        item.className = 'bt-skel-card bt-skel-stack';
        item.style.padding = '12px';
        item.append(
          block('', 'width:82%;height:13px'),
          block('', 'width:56%;height:11px'),
          block('bt-skel-pill', 'width:72px;height:20px;margin-top:4px'),
        );
        lane.appendChild(item);
      }
      root.appendChild(lane);
    }
    return root;
  }

  function conversationList(rows = 4): HTMLElement {
    const root = container('Đang tải danh sách hội thoại…', 'bt-skel-stack');
    root.style.gap = '12px';
    for (let i = 0; i < rows; i++) {
      const card = document.createElement('div');
      card.className = 'bt-skel-card bt-skel-stack wm-skeleton';
      card.setAttribute('aria-hidden', 'true');
      const top = document.createElement('div');
      top.className = 'bt-skel-between';
      const lead = document.createElement('div');
      lead.className = 'bt-skel-row';
      lead.style.flex = '1';
      lead.append(block('', 'width:36px;height:36px;border-radius:9px;flex-shrink:0'), block('', `width:${64 - (i % 2) * 14}%;height:15px`));
      top.append(lead, block('bt-skel-pill', 'width:84px;height:24px'));
      card.append(top, block('', 'width:92%;height:12px'), block('', 'width:70%;height:12px'));
      root.appendChild(card);
    }
    return root;
  }

  function threadDetail(): HTMLElement {
    const root = container('Đang tải chi tiết hội thoại & bình luận…', 'bt-skel-stack');
    root.style.gap = '14px';
    const postCard = document.createElement('div');
    postCard.className = 'bt-skel-card bt-skel-stack wm-skeleton';
    postCard.setAttribute('aria-hidden', 'true');
    const author = document.createElement('div');
    author.className = 'bt-skel-row';
    author.append(block('bt-skel-circle', 'width:40px;height:40px;flex-shrink:0'), block('', 'width:200px;height:14px'));
    postCard.append(author, block('', 'width:76%;height:18px'), block('', 'width:96%;height:13px'), block('', 'width:84%;height:13px'));
    root.appendChild(postCard);
    for (let i = 0; i < 3; i++) {
      const cmt = document.createElement('div');
      cmt.className = 'bt-skel-card bt-skel-row wm-skeleton';
      cmt.setAttribute('aria-hidden', 'true');
      const body = document.createElement('div');
      body.className = 'bt-skel-stack';
      body.style.flex = '1';
      body.style.gap = '7px';
      body.append(block('', 'width:130px;height:12px'), block('', 'width:88%;height:13px'), block('', 'width:60%;height:12px'));
      cmt.append(block('bt-skel-circle', 'width:32px;height:32px;flex-shrink:0'), body);
      root.appendChild(cmt);
    }
    return root;
  }

  function issueRadar(): HTMLElement {
    const root = container('Đang quét tín hiệu vấn đề thương hiệu…', 'bt-skel-cards-3');
    for (let i = 0; i < 3; i++) {
      const card = document.createElement('div');
      card.className = 'bt-skel-card bt-skel-stack wm-skeleton';
      card.setAttribute('aria-hidden', 'true');
      const top = document.createElement('div');
      top.className = 'bt-skel-between';
      top.append(block('', 'width:34px;height:34px;border-radius:8px'), block('bt-skel-pill', 'width:72px;height:22px'));
      card.append(top, block('', 'width:80%;height:15px'), block('', 'width:100%;height:8px;border-radius:999px'), block('', 'width:62%;height:12px'));
      root.appendChild(card);
    }
    return root;
  }

  function topicMonitor(): HTMLElement {
    return dashboard();
  }

  function adminTable(rows = 5, cols = 4): HTMLElement {
    const root = container('Đang tải dữ liệu bảng quản trị…', 'bt-skel-card bt-skel-stack');
    root.style.gap = '12px';
    for (let r = 0; r < rows; r++) {
      const line = document.createElement('div');
      line.className = 'bt-skel-between';
      line.style.padding = '8px 0';
      const lead = document.createElement('div');
      lead.className = 'bt-skel-row';
      lead.style.flex = '1';
      lead.append(block('bt-skel-circle', 'width:34px;height:34px;flex-shrink:0'), block('', `width:${55 + (r % 3) * 10}%;height:13px`));
      line.appendChild(lead);
      for (let c = 1; c < cols; c++) {
        line.appendChild(block(c === cols - 1 ? 'bt-skel-pill' : '', `width:${c === cols - 1 ? 82 : 96}px;height:${c === cols - 1 ? 26 : 13}px`));
      }
      root.appendChild(line);
    }
    return root;
  }

  function adminMetrics(cards = 4, rows = 4): HTMLElement {
    const root = container('Đang tải số liệu quản trị…', 'bt-skel-stack');
    root.style.gap = '16px';
    const grid = document.createElement('div');
    grid.className = 'bt-skel-kpi-grid';
    for (let i = 0; i < cards; i++) grid.appendChild(kpiTile());
    root.append(grid, adminTable(rows, 4));
    return root;
  }

  function adminBootShell(): HTMLElement {
    const shell = document.createElement('div');
    shell.id = 'bt-admin-boot-skeleton';
    shell.setAttribute('aria-hidden', 'true');

    const aside = document.createElement('div');
    aside.className = 'bt-admin-boot-aside';
    const brandRow = document.createElement('div');
    brandRow.className = 'bt-skel-row';
    brandRow.append(block('', 'width:38px;height:38px;border-radius:10px'), block('', 'width:136px;height:16px'));
    aside.append(brandRow, block('', 'width:100%;height:36px;border-radius:8px;margin:4px 0 8px'));
    for (let i = 0; i < 8; i++) {
      const navItem = document.createElement('div');
      navItem.className = 'bt-skel-row';
      navItem.style.padding = '5px 0';
      navItem.append(block('', 'width:22px;height:22px;border-radius:6px'), block('', `width:${115 + (i % 3) * 22}px;height:13px`));
      aside.appendChild(navItem);
    }

    const main = document.createElement('div');
    main.className = 'bt-admin-boot-main';
    const toolbar = document.createElement('div');
    toolbar.className = 'bt-skel-between';
    const tbLeft = document.createElement('div');
    tbLeft.className = 'bt-skel-stack';
    tbLeft.style.gap = '8px';
    tbLeft.append(block('', 'width:220px;height:24px'), block('', 'width:310px;height:13px'));
    toolbar.append(tbLeft, block('', 'width:128px;height:36px;border-radius:8px'));

    const kpis = document.createElement('div');
    kpis.className = 'bt-skel-kpi-grid';
    for (let i = 0; i < 4; i++) kpis.appendChild(kpiTile());

    main.append(toolbar, kpis, adminTable(5, 4));
    shell.append(aside, main);
    return shell;
  }

  function mount(target: Element | string | null, skel: HTMLElement): HTMLElement | null {
    const host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) return null;
    host.replaceChildren(skel);
    return skel;
  }

  function reveal(target: Element | string | null): void {
    const host = (typeof target === 'string' ? document.querySelector(target) : target) as HTMLElement | null;
    if (!host) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    host.classList.remove('bt-fade-in');
    void host.offsetWidth;
    host.classList.add('bt-fade-in');
    setTimeout(() => {
      host.classList.remove('bt-fade-in');
    }, 320);
  }

  function mountBootOverlays(): void {
    if (!document.body) return;
    if (!document.getElementById('bt-admin-boot-skeleton')) {
      document.body.prepend(adminBootShell());
    }
    const mainEl = document.getElementById('main');
    if (mainEl && !document.getElementById('bt-workspace-boot-skeleton')) {
      const wsSkel = dashboard();
      wsSkel.id = 'bt-workspace-boot-skeleton';
      mainEl.prepend(wsSkel);
    }
  }

  const apiObj: BrandTrackerSkeletonApi = Object.freeze({
    block,
    dashboard,
    crmBrands,
    crmTable,
    crmBoard,
    conversationList,
    threadDetail,
    issueRadar,
    topicMonitor,
    adminTable,
    adminMetrics,
    adminBootShell,
    mount,
    reveal,
  });

  window.BrandTrackerSkeleton = apiObj;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBootOverlays, { once: true });
  } else {
    mountBootOverlays();
  }
})();
