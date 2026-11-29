/* ==========================================================================
   BrandTracker · Metronic Demo 10 Component & Account UI Bridges
   Implements window.BrandTrackerMetronic & window.BrandTrackerAccountUi
   using 100% pure Demo 10 Bootstrap 5 HTML, KeenIcons & accessible Kanban
   ========================================================================== */
(() => {
  'use strict';

  function el(tag: string, cls: any = '', text: any = null): any {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function kiHtml(name, cls = 'fs-3', paths = 2) {
    let spans = '';
    for (let i = 1; i <= paths; i++) spans += `<span class="path${i}"></span>`;
    return `<i class="ki-duotone ki-${name} ${cls}" aria-hidden="true">${spans}</i>`;
  }

  const stageTone = {
    New: 'badge-light',
    InProgress: 'badge-light-primary',
    Waiting: 'badge-light-warning',
    Resolved: 'badge-light-success'
  };

  const priorityTone = {
    'crm-priority-high': 'badge-light-warning',
    'crm-priority-critical': 'badge-light-danger',
    'crm-priority-normal': 'badge-light-primary',
    'crm-priority-low': 'badge-light'
  };

  const SOURCE_LOGOS = {
    youtube: '/assets/media/svg/brand-logos/youtube-3.svg',
    facebook: '/assets/media/svg/brand-logos/facebook-4.svg',
    tiktok: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#111827"/><path d="M15.6 6.2c.6.9 1.5 1.5 2.6 1.6v2.2c-1-.1-1.9-.4-2.6-.9v4.6a4.4 4.4 0 1 1-3.8-4.3v2.3a2.1 2.1 0 1 0 1.5 2V5h2.3v1.2Z" fill="#fff"/></svg>'),
    reddit: '/assets/media/svg/brand-logos/reddit.svg',
    'reddit-archive': '/assets/media/svg/brand-logos/reddit.svg',
    threads: '/assets/media/svg/brand-logos/instagram-2-1.svg',
    hackernews: '/assets/media/svg/misc/infography.svg'
  };

  function makeSourceSymbol(source, sizeCls = 'symbol-40px') {
    const key = String(source || '').toLowerCase().trim();
    const sym = el('div', `symbol ${sizeCls} flex-shrink-0`);
    sym.setAttribute('aria-hidden', 'true');
    const lbl = el('span', 'symbol-label bg-light');
    const img = el('img', sizeCls === 'symbol-45px' ? 'h-25px' : 'h-20px');
    img.src = SOURCE_LOGOS[key] || '/assets/media/svg/misc/infography.svg';
    img.alt = '';
    lbl.appendChild(img);
    sym.appendChild(lbl);
    return sym;
  }

  // ==========================================================================
  // 1. window.BrandTrackerMetronic (CRM, Kanban, Dialogs, Feedback, Collection)
  // ==========================================================================
  const KNOWN_BRAND_LOGOS: Array<[RegExp, string, string | null]> = [
    [/\b(aws|amazon)\b/i, '/assets/media/svg/brand-logos/amazon.svg', '/assets/media/svg/brand-logos/amazon-dark.svg'],
    [/\bapple\b/i, '/assets/media/svg/brand-logos/apple-black.svg', '/assets/media/svg/brand-logos/apple-black-dark.svg'],
    [/\bgoogle\b/i, '/assets/media/svg/brand-logos/google-icon.svg', null],
    [/\b(facebook|meta)\b/i, '/assets/media/svg/brand-logos/facebook-4.svg', null],
    [/\byoutube\b/i, '/assets/media/svg/brand-logos/youtube-3.svg', null],
    [/\b(instagram|threads)\b/i, '/assets/media/svg/brand-logos/instagram-2-1.svg', null],
    [/\breddit\b/i, '/assets/media/svg/brand-logos/reddit.svg', null],
    [/\bgithub\b/i, '/assets/media/svg/brand-logos/github.svg', null],
    [/\bfigma\b/i, '/assets/media/svg/brand-logos/figma-1.svg', null],
    [/\badidas\b/i, '/assets/media/svg/brand-logos/adidas.svg', null],
    [/\bairbnb\b/i, '/assets/media/svg/brand-logos/airbnb-2.svg', null],
    [/\bebay\b/i, '/assets/media/svg/brand-logos/ebay.svg', null],
    [/\bbooking\b/i, '/assets/media/svg/brand-logos/bookingcom-1.svg', null],
    [/\bduolingo\b/i, '/assets/media/svg/brand-logos/duolingo.svg', null],
    [/\bhonda\b/i, '/assets/media/svg/brand-logos/honda-7.svg', null]
  ];

  function makeBrandEmblem(name, website, kindKey) {
    const hay = `${name || ''} ${website || ''}`;
    const matched = KNOWN_BRAND_LOGOS.find(([rx]) => rx.test(hay));
    const symbol = el('div', 'symbol symbol-50px w-50px flex-shrink-0 bt-brand-emblem');
    symbol.setAttribute('aria-hidden', 'true');
    if (matched) {
      const [, lightSrc, darkSrc] = matched;
      const lbl = el('span', 'symbol-label bg-light border rounded-3 p-2');
      if (darkSrc) {
        const imgL = el('img', 'h-25px mw-100 theme-light-show');
        imgL.src = lightSrc; imgL.alt = '';
        const imgD = el('img', 'h-25px mw-100 theme-dark-show');
        imgD.src = darkSrc; imgD.alt = '';
        lbl.append(imgL, imgD);
      } else {
        const img = el('img', 'h-25px mw-100');
        img.src = lightSrc; img.alt = '';
        lbl.appendChild(img);
      }
      symbol.appendChild(lbl);
      return symbol;
    }
    const monogram = (String(name || '').match(/[\p{L}\p{N}]/u)?.[0] || 'B').toLocaleUpperCase('vi');
    const kindTone: [string, number, string] = kindKey === 'Product' ? ['cube-2', 2, 'info'] : kindKey === 'PublicPerson' ? ['profile-circle', 3, 'success'] : ['shop', 5, 'primary'];
    const [icName, icPaths, tone] = kindTone;
    const lbl = el('span', `symbol-label bg-light-${tone} text-${tone} rounded-3 position-relative`);
    lbl.innerHTML = kiHtml(icName, `fs-2x text-${tone}`, icPaths);
    const monoBadge = el('span', `bt-brand-mono-chip bg-${tone} text-white fw-bolder`, monogram);
    lbl.appendChild(monoBadge);
    symbol.appendChild(lbl);
    return symbol;
  }

  // Authentic Demo 10 Project Card (pages/user-profile/projects.html & apps/projects/list.html)
  function brandCard({ id, name, kind, kindKey = 'Business', website, description, openCases, identity, cases, edit, remove = null }) {
    const card = el('article', 'card border-hover-primary card-xl-stretch crm-brand-card crm-metronic-card bt-brand-project-card bt-hover-elevate h-100');
    card.setAttribute('role', 'article');
    card.dataset.brandId = id;

    let domainHost = '';
    if (website) {
      try { domainHost = new URL(website).hostname.replace(/^www\./, ''); }
      catch { domainHost = website; }
    }

    // 1. Tinted Metronic Card Header (Emblem + Kind Chip + CRM Health Badge)
    const header = el('div', 'card-header bt-brand-card-head py-4 px-6 d-flex align-items-center justify-content-between gap-3');
    const leftHead = el('div', 'card-title m-0 d-flex align-items-center gap-3 min-w-0');
    const emblem = makeBrandEmblem(name, website, kindKey);
    const headMeta = el('div', 'min-w-0 d-grid gap-1');
    const titleRow = el('div', 'd-flex align-items-center gap-1 min-w-0');
    const title = el('h3', 'crm-brand-name fs-4 fw-bolder mb-0 text-truncate cursor-pointer', name);
    title.onclick = identity;
    title.title = `${name} — Mở thiết lập nhận diện thương hiệu`;
    const verifyIcon = el('span', 'd-inline-flex flex-shrink-0');
    verifyIcon.setAttribute('aria-hidden', 'true');
    verifyIcon.innerHTML = kiHtml('verify', 'fs-4 text-primary', 2);
    titleRow.append(title, verifyIcon);

    const subMeta = el('div', 'd-flex flex-wrap align-items-center gap-2');
    const kindBadge = el('span', 'badge badge-light fw-semibold', kind);
    subMeta.appendChild(kindBadge);
    if (website) {
      const link = el('a', 'crm-brand-website bt-brand-domain-pill d-inline-flex align-items-center gap-1 text-decoration-none', website);
      link.href = website;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = website;
      subMeta.appendChild(link);
    }
    headMeta.append(titleRow, subMeta);
    leftHead.append(emblem, headMeta);

    const toolbar = el('div', 'card-toolbar flex-shrink-0 d-flex align-items-center gap-2');
    const statusPill = el(
      'span',
      `crm-brand-cases-stat badge ${openCases > 0 ? 'badge-light-warning' : 'badge-light-success'} fw-bold px-3 py-2`,
      openCases > 0 ? `${openCases} vấn đề mở` : 'Ổn định'
    );
    const btnEditTop = el('button', 'secondary bt-brand-icon-edit');
    btnEditTop.type = 'button';
    btnEditTop.setAttribute('aria-label', 'Chỉnh sửa');
    btnEditTop.title = 'Chỉnh sửa thông tin thương hiệu';
    const editIc = el('span', 'd-inline-flex align-items-center justify-content-center');
    editIc.setAttribute('aria-hidden', 'true');
    editIc.innerHTML = kiHtml('pencil', 'fs-5', 2);
    btnEditTop.appendChild(editIc);
    btnEditTop.onclick = edit;
    toolbar.append(statusPill, btnEditTop);
    if (typeof remove === 'function') {
      const btnDelTop = el('button', 'secondary bt-brand-icon-edit text-danger');
      btnDelTop.type = 'button';
      btnDelTop.setAttribute('aria-label', 'Xóa thương hiệu: ' + name);
      btnDelTop.title = 'Xóa thương hiệu';
      const delIc = el('span', 'd-inline-flex align-items-center justify-content-center');
      delIc.setAttribute('aria-hidden', 'true');
      delIc.innerHTML = kiHtml('trash', 'fs-5', 5);
      btnDelTop.appendChild(delIc);
      btnDelTop.onclick = remove;
      toolbar.append(btnDelTop);
    }
    header.append(leftHead, toolbar);

    // 2. Card Body (Clean non-redundant description + 2 Metronic Dashed KPI Widgets with Icons + Progress + Real SVG Channel Group)
    const body = el('div', 'card-body px-6 py-4 d-flex flex-column justify-content-between gap-4');
    const rawDesc = String(description || '').trim();
    const normName = String(name || '').trim().toLowerCase();
    const isEchoDesc = !rawDesc || rawDesc.toLowerCase() === normName || (rawDesc.length <= 15 && normName.includes(rawDesc.toLowerCase()));
    const descText = isEchoDesc
      ? 'Theo dõi phản hồi công khai đa kênh, đối chiếu trích dẫn gốc và điều phối hướng xử lý trên CRM.'
      : rawDesc;
    const descNode = el('p', 'crm-brand-desc text-muted fw-normal fs-7 mb-0 bt-brand-desc-clamp', descText);

    const bottomMeta = el('div', 'd-grid gap-3');
    const dashedRow = el('div', 'row g-2');
    const colCases = el('div', 'col-6');
    const boxIssues = el('div', 'border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2 h-100 bt-brand-stat-tile cursor-pointer');
    boxIssues.onclick = cases;
    boxIssues.title = 'Xem danh sách vấn đề CRM của thương hiệu này';
    const issueTxtCol = el('div', 'min-w-0');
    const issueNum = el('strong', openCases > 0 ? `${openCases} đang mở` : '0 đang mở', 'fs-6 fw-bolder d-block lh-sm');
    animateCountUp(issueNum, openCases || 0, openCases > 0 ? `${openCases} đang mở` : '0 đang mở');
    issueTxtCol.append(issueNum, el('span', 'fw-semibold fs-8 text-muted d-block', 'Vấn đề CRM'));
    const issueSym = el('span', 'symbol symbol-30px flex-shrink-0');
    issueSym.setAttribute('aria-hidden', 'true');
    const issueTone = openCases > 0 ? 'warning' : 'success';
    issueSym.innerHTML = `<span class="symbol-label bg-light-${issueTone} text-${issueTone}">${kiHtml(openCases > 0 ? 'flag' : 'shield-tick', `fs-5 text-${issueTone}`, 2)}</span>`;
    boxIssues.append(issueTxtCol, issueSym);
    colCases.appendChild(boxIssues);

    const colScope = el('div', 'col-6');
    const boxScope = el('div', 'border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2 h-100 bt-brand-stat-tile cursor-pointer');
    boxScope.onclick = identity;
    boxScope.title = 'Thiết lập tên chuẩn, từ khóa phụ & bộ lọc loại trừ';
    const scopeTxtCol = el('div', 'min-w-0 flex-grow-1 overflow-hidden');
    scopeTxtCol.append(
      el('strong', 'fs-7 fw-bolder d-block text-truncate lh-sm', domainHost || 'Bộ từ khóa'),
      el('span', 'fw-semibold fs-8 text-muted d-block text-truncate', 'Hồ sơ nhận diện')
    );
    const scopeSym = el('span', 'symbol symbol-30px flex-shrink-0');
    scopeSym.setAttribute('aria-hidden', 'true');
    scopeSym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${kiHtml('abstract-26', 'fs-5 text-primary', 2)}</span>`;
    boxScope.append(scopeTxtCol, scopeSym);
    colScope.appendChild(boxScope);
    dashedRow.append(colCases, colScope);

    // 4px Health Bar + Real Platform SVG Logo Stack (.symbol-group)
    const healthPct = openCases === 0 ? 100 : Math.max(35, 100 - openCases * 15);
    const channelWrap = el('div', 'd-grid gap-2');
    const progWrap = el('div', 'h-4px w-100 bg-light rounded');
    const progBar = el('div', `rounded h-4px ${openCases === 0 ? 'bg-success' : 'bg-primary'}`);
    progBar.style.width = `${healthPct}%`;
    progBar.setAttribute('role', 'progressbar');
    progBar.setAttribute('aria-label', `Mức độ ổn định ${healthPct}%`);
    progWrap.appendChild(progBar);

    const symRow = el('div', 'd-flex align-items-center justify-content-between gap-2 pt-1');
    const symGroup = el('div', 'symbol-group symbol-hover bt-brand-channel-logos');
    symGroup.setAttribute('aria-hidden', 'true');
    for (const [srcKey, tip] of [
      ['youtube', 'YouTube'],
      ['facebook', 'Facebook'],
      ['tiktok', 'TikTok'],
      ['threads', 'Threads'],
      ['reddit', 'Reddit']
    ]) {
      const s = el('div', 'symbol symbol-30px symbol-circle');
      s.title = tip;
      const sLbl = el('span', 'symbol-label bg-body border');
      const sImg = el('img', 'h-15px w-15px');
      sImg.src = SOURCE_LOGOS[srcKey];
      sImg.alt = '';
      sLbl.appendChild(sImg);
      s.appendChild(sLbl);
      symGroup.appendChild(s);
    }
    symRow.append(symGroup, el('span', 'text-muted fs-8 fw-semibold', '5 kênh MXH sẵn sàng'));
    channelWrap.append(progWrap, symRow);

    bottomMeta.append(dashedRow, channelWrap);
    body.append(descNode, bottomMeta);

    // 3. Symmetrical 2x2 Metronic Card Footer Grid (preserving exact accessible names for E2E)
    const footer = el('div', 'card-footer crm-brand-card-bottom bt-brand-footer-grid px-6 py-3 border-top');
    const makeCardBtn = (cls, iconName, paths, text, ariaLabel, onClick, tip) => {
      const b = el('button', cls);
      b.type = 'button';
      if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
      if (tip) b.title = tip;
      const icWrap = el('span', 'd-inline-flex align-items-center me-1');
      icWrap.setAttribute('aria-hidden', 'true');
      icWrap.innerHTML = kiHtml(iconName, 'fs-6', paths);
      b.append(icWrap, document.createTextNode(text));
      b.onclick = onClick;
      return b;
    };

    const btnIdentity = makeCardBtn(
      'bt-btn-soft-primary bt-brand-act-btn w-100',
      'fingerprint-scanning', 5, 'Nhận diện',
      'Nhận diện thương hiệu: ' + name,
      identity,
      'Thiết lập từ khóa nhận diện & loại trừ'
    );
    const btnManualCollect = makeCardBtn(
      'btn btn-sm btn-primary fw-bold bt-brand-act-btn w-100',
      'radar', 2, 'Thu thập ngay',
      null,
      () => window.BrandTrackerGoldenFlow?.collectManual({ id, name }),
      'Thu gom phản hồi thủ công trực tiếp cho thương hiệu này'
    );
    const btnAutoCollect = makeCardBtn(
      'secondary bt-brand-act-btn w-100',
      'time', 2, 'Cài tự động',
      null,
      () => window.BrandTrackerGoldenFlow?.setupAutoWatch({ id, name }),
      'Cài lịch thu gom phản hồi tự động theo chu kỳ'
    );
    btnAutoCollect.dataset.btFeature = 'collect.scheduledWatchAndBatch';
    if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible('collect.scheduledWatchAndBatch')) {
      btnAutoCollect.hidden = true;
    }
    const btnCases = makeCardBtn(
      'secondary bt-brand-act-btn w-100',
      'flag', 2, 'Xem vấn đề',
      null,
      cases,
      'Mở bảng vấn đề CRM'
    );

    footer.append(btnIdentity, btnManualCollect, btnAutoCollect, btnCases);
    card.append(header, body, footer);
    return card;
  }

  // Brand Portfolio Header + 3-Card Stats Row (pages/user-profile/projects.html + apps/projects/list.html)
  function brandsPortfolioOverview({ brands, summary, activeSegment, searchQuery, onSegment, onSearch, onCreateBrand, onOpenCases }) {
    const wrap = el('div', 'd-grid gap-5 mb-5');
    const list = Array.isArray(brands) ? brands : [];
    const totalBrands = list.length;
    const totalOpen = list.reduce((acc, b) => acc + (b.openCases || 0), 0);
    const healthyCount = list.filter((b) => !(b.openCases > 0)).length;
    const healthyPct = totalBrands > 0 ? Math.round((healthyCount * 100) / totalBrands) : 100;
    const countBiz = list.filter((b) => !b.kind || b.kind === 'Business').length;
    const countProd = list.filter((b) => b.kind === 'Product').length;
    const countPerson = list.filter((b) => b.kind === 'PublicPerson').length;
    const resolved30d = summary?.resolvedCases ?? 0;
    const overdueAct = summary?.overdueActions ?? 0;
    const userName = window.businessSession?.user?.name || 'Tài khoản hiện tại';

    // 1. Portfolio Navbar Card (pages/user-profile/projects.html lines 5134-5402)
    const navCard = el('div', 'card');
    const navBody = el('div', 'card-body pt-7 pb-0 px-6 px-lg-8');
    const topFlex = el('div', 'd-flex flex-wrap flex-sm-nowrap gap-5 mb-3');

    const emblemWrap = el('div', 'flex-shrink-0');
    const sym = el('div', 'symbol symbol-75px symbol-lg-100px symbol-fixed position-relative');
    sym.setAttribute('aria-hidden', 'true');
    const symLbl = el('span', 'symbol-label bg-light-primary text-primary rounded-3');
    symLbl.innerHTML = kiHtml('shop', 'fs-2tx text-primary', 5);
    const dot = el('span', 'position-absolute translate-middle bottom-0 start-100 mb-4 bg-success rounded-circle border border-3 border-body h-15px w-15px');
    sym.append(symLbl, dot);
    emblemWrap.appendChild(sym);

    const infoCol = el('div', 'flex-grow-1 min-w-0');
    const headBar = el('div', 'd-flex justify-content-between align-items-start flex-wrap gap-3 mb-3');
    const titleGroup = el('div', 'min-w-0');
    const h2Row = el('div', 'd-flex align-items-center flex-wrap gap-2 mb-2');
    // Preserve exact accessible heading 'Danh bạ thương hiệu' for E2E contracts!
    h2Row.appendChild(el('h2', 'fs-2 fw-bolder mb-0', 'Danh bạ thương hiệu'));
    const vSpan = el('span', 'd-inline-flex');
    vSpan.innerHTML = kiHtml('verify', 'fs-2 text-primary', 2);
    h2Row.append(vSpan, el('span', 'badge badge-light-primary fw-bold', 'Dự án nhận diện'));

    const metaRow = el('div', 'd-flex flex-wrap fw-semibold fs-7 gap-4 text-muted');
    const m1 = el('span', 'd-inline-flex align-items-center gap-1');
    m1.innerHTML = kiHtml('profile-circle', 'fs-4', 3);
    m1.appendChild(el('span', null, userName));
    const m2 = el('span', 'd-inline-flex align-items-center gap-1');
    m2.innerHTML = `${kiHtml('shield-tick', 'fs-4 text-success', 2)}<span>Sở hữu riêng tư 100%</span>`;
    const m3 = el('span', 'd-inline-flex align-items-center gap-1');
    m3.innerHTML = `${kiHtml('abstract-26', 'fs-4 text-primary', 2)}<span>Chuẩn hóa từ khóa &amp; truy vấn</span>`;
    metaRow.append(m1, m2, m3);
    titleGroup.append(h2Row, metaRow);

    const ctaGroup = el('div', 'd-flex flex-wrap gap-2');
    const btnCasesAll = el('button', 'secondary', 'Bảng vấn đề CRM');
    btnCasesAll.type = 'button';
    btnCasesAll.onclick = onOpenCases;
    const btnAddBrand = el('button', 'btn btn-primary fw-bold', '+ Thêm thương hiệu');
    btnAddBrand.type = 'button';
    btnAddBrand.setAttribute('aria-label', 'Tạo thương hiệu mới');
    btnAddBrand.onclick = onCreateBrand;
    ctaGroup.append(btnCasesAll, btnAddBrand);
    headBar.append(titleGroup, ctaGroup);

    // 3 Dashed Stat Boxes + Portfolio Health Bar (pages/user-profile/projects.html lines 5296-5360)
    const statsStack = el('div', 'd-flex flex-wrap flex-stack gap-4');
    const boxes = el('div', 'd-flex flex-wrap gap-3');
    for (const [num, lbl, icon, cls] of [
      [String(totalBrands), 'Dự án thương hiệu', 'shop', 'text-primary'],
      [String(totalOpen), 'Vấn đề đang mở', 'flag', totalOpen > 0 ? 'text-warning' : 'text-success'],
      [String(healthyCount), 'Thương hiệu ổn định', 'check-circle', 'text-success']
    ]) {
      const b = el('div', 'border border-dashed rounded min-w-125px py-2 px-4');
      const r = el('div', 'd-flex align-items-center gap-2');
      const ic = el('span', 'd-inline-flex');
      ic.innerHTML = kiHtml(icon, `fs-3 ${cls}`, icon === 'shop' ? 5 : 2);
      r.append(ic, el('div', 'fs-3 fw-bolder', num));
      b.append(r, el('div', 'fw-semibold fs-8 text-muted', lbl));
      boxes.appendChild(b);
    }

    const progWrap = el('div', 'd-flex align-items-center w-200px w-sm-250px flex-column mt-1');
    const progHead = el('div', 'd-flex justify-content-between w-100 mb-2');
    progHead.append(el('span', 'fw-semibold fs-7 text-muted', 'Tỷ lệ ổn định danh mục'), el('span', 'fw-bold fs-7', `${healthyPct}%`));
    const progTrack = el('div', 'h-6px w-100 bg-light rounded mb-2');
    const progFill = el('div', 'bg-success rounded h-6px');
    progFill.style.width = `${healthyPct}%`;
    progFill.setAttribute('role', 'progressbar');
    progFill.setAttribute('aria-label', `Tỷ lệ thương hiệu ổn định ${healthyPct}%`);
    progTrack.appendChild(progFill);
    progWrap.append(progHead, progTrack);

    statsStack.append(boxes, progWrap);
    infoCol.append(headBar, statsStack);
    topFlex.append(emblemWrap, infoCol);

    // Nav Line Tabs 2x Segment Filter (pages/user-profile/projects.html lines 5367-5399)
    const navUl = el('ul', 'nav nav-stretch nav-line-tabs nav-line-tabs-2x border-transparent fs-6 fw-bold mt-4');
    const segments = [
      ['all', `Tất cả (${totalBrands})`],
      ['Business', `Doanh nghiệp (${countBiz})`],
      ['Product', `Sản phẩm (${countProd})`],
      ['PublicPerson', `Cá nhân (${countPerson})`],
      ['open_issues', `Đang có vấn đề (${totalOpen > 0 ? list.filter((x) => x.openCases > 0).length : 0})`]
    ];
    for (const [segKey, segLabel] of segments) {
      const li = el('li', 'nav-item');
      const btn = el('button', `nav-link bt-dash-tab-btn py-4 me-5 ${activeSegment === segKey ? 'active' : ''}`, segLabel);
      btn.type = 'button';
      btn.dataset.brandSegment = segKey;
      btn.onclick = () => onSegment(segKey);
      li.appendChild(btn);
      navUl.appendChild(li);
    }
    navBody.append(topFlex, navUl);
    navCard.appendChild(navBody);
    wrap.appendChild(navCard);

    // 2. Projects Search & Filter Toolbar Card (BT-W04 & pages/user-profile/projects.html lines 5404-5425)
    const filterCard = el('div', 'card');
    const filterBar = el('div', 'card-body py-3 px-5 d-flex flex-wrap align-items-center justify-content-between gap-3');
    const leftCount = el('div', 'd-flex align-items-center gap-2');
    leftCount.append(
      el('span', 'fs-4 fw-bold', 'Danh sách dự án thương hiệu'),
      el('span', 'text-muted fw-semibold fs-6', `(${totalBrands})`)
    );
    const rightControls = el('div', 'd-flex flex-wrap align-items-center gap-2');
    const searchInput = el('input', 'form-control form-control-sm form-control-solid');
    searchInput.id = 'crm-brands-search-input';
    searchInput.name = 'bt_crm_brands_search';
    searchInput.type = 'search';
    searchInput.autocomplete = 'off';
    searchInput.setAttribute('data-lpignore', 'true');
    searchInput.setAttribute('data-1p-ignore', 'true');
    searchInput.setAttribute('data-bwignore', 'true');
    searchInput.setAttribute('data-form-type', 'other');
    searchInput.style.minWidth = '230px';
    searchInput.placeholder = 'Tìm thương hiệu, tên miền…';
    searchInput.setAttribute('aria-label', 'Tìm kiếm thương hiệu');
    searchInput.value = searchQuery || '';
    searchInput.oninput = (ev) => onSearch(ev.target.value);
    rightControls.appendChild(searchInput);
    filterBar.append(leftCount, rightControls);
    filterCard.appendChild(filterBar);
    wrap.appendChild(filterCard);

    return wrap;
  }

  function statistics(metrics) {
    const grid = el('div', 'crm-kpi-grid');
    const iconMap = {
      flag: ['flag', 2, 'bg-light-primary text-primary'],
      time: ['time', 2, 'bg-light-warning text-warning'],
      'check-circle': ['check-circle', 2, 'bg-light-success text-success'],
      shop: ['shop', 5, 'bg-light-info text-info']
    };
    for (const { label, value, tone, icon } of metrics || []) {
      const card = el('div', `card card-flush crm-kpi-card crm-metronic-card ${tone || ''}`);
      const body = el('div', 'card-body py-4 d-flex align-items-center gap-4');
      const [kiName, paths, symTone] = iconMap[icon] || ['information-5', 3, 'bg-light-primary text-primary'];
      const sym = el('div', 'symbol symbol-45px flex-shrink-0');
      sym.setAttribute('aria-hidden', 'true');
      const symLbl = el('span', `symbol-label ${symTone}`);
      symLbl.innerHTML = kiHtml(kiName, 'fs-2', paths);
      sym.appendChild(symLbl);

      const textCol = el('div', 'min-w-0 d-grid gap-1');
      const valNode = el('div', 'crm-kpi-value fs-2 fw-bolder', value);
      const lblNode = el('div', 'crm-kpi-label text-muted fw-semibold', label);
      textCol.append(valNode, lblNode);
      body.append(sym, textCol);
      card.appendChild(body);
      grid.appendChild(card);
    }
    return grid;
  }

  function caseTable({ rows, open }) {
    const wrap = el('div', 'table-responsive');
    const table = el('table', 'crm-table table table-row-dashed align-middle');
    table.dataset.slot = 'table';
    table.appendChild(el('caption', null, 'Danh sách vấn đề thương hiệu'));

    const thead = el('thead');
    const hr = el('tr');
    for (const label of ['Vấn đề', 'Thương hiệu', 'Giai đoạn', 'Mức độ', 'Hạn xử lý', 'Tiến độ', 'Thao tác']) {
      const th = el('th', null, label);
      th.scope = 'col';
      hr.appendChild(th);
    }
    thead.appendChild(hr);

    const tbody = el('tbody');
    for (const row of rows || []) {
      const tr = el('tr', row.selected ? 'is-selected' : '');
      tr.dataset.caseId = row.id;
      tr.style.cursor = 'pointer';
      tr.onclick = () => open(row.id);

      const tdTitle = el('td');
      const titleBox = el('div', 'crm-cell-title d-grid gap-1');
      const titleLine = el('div', 'd-flex flex-wrap align-items-center gap-2');
      if (row.issueKey) {
        titleLine.appendChild(el('span', 'badge badge-light-primary fw-bold font-monospace bt-issue-key-badge', row.issueKey));
      }
      titleLine.appendChild(el('span', 'crm-cell-title-text fw-bold', row.title));
      titleBox.append(
        titleLine,
        el('span', 'crm-cell-id text-muted', 'ID: ' + String(row.id).slice(0, 8))
      );
      tdTitle.appendChild(titleBox);

      const tdBrand = el('td');
      const brandBox = el('div', 'crm-cell-brand d-grid gap-1');
      const kindBadge = el('span', 'badge badge-light crm-badge crm-kind-badge', row.brandKind);
      kindBadge.style.width = 'fit-content';
      brandBox.append(el('span', 'fw-semibold', row.brand), kindBadge);
      tdBrand.appendChild(brandBox);

      const tdStage = el('td');
      tdStage.appendChild(el('span', `badge ${stageTone[row.stage] || 'badge-light'} crm-badge ${row.stageBadge?.className || ''}`, row.stageBadge?.label || row.stage));

      const tdPrio = el('td');
      const pCls = row.priorityBadge?.className || '';
      tdPrio.appendChild(el('span', `badge ${priorityTone[pCls] || 'badge-light'} crm-badge ${pCls}`, row.priorityBadge?.label || ''));

      const tdDue = el('td');
      tdDue.appendChild(el('span', 'crm-cell-due' + (row.overdue ? ' is-overdue' : ''), row.due));

      const tdProg = el('td');
      const progBox = el('div', 'crm-cell-progress d-grid gap-1');
      progBox.append(el('span', 'fw-semibold', row.progress), el('span', 'crm-table-evidence text-muted', row.evidence));
      if (row.assigneeName) {
        progBox.appendChild(el('span', 'badge badge-light-info w-fit fs-8', '👤 ' + row.assigneeName));
      }
      tdProg.appendChild(progBox);

      const tdAct = el('td');
      const openBtn = el('button', 'secondary crm-btn crm-btn-secondary crm-btn-sm', 'Mở chi tiết');
      openBtn.type = 'button';
      openBtn.setAttribute('aria-label', 'Mở chi tiết vấn đề: ' + row.title);
      openBtn.onclick = (ev) => { ev.stopPropagation(); open(row.id); };
      tdAct.appendChild(openBtn);

      tr.append(tdTitle, tdBrand, tdStage, tdPrio, tdDue, tdProg, tdAct);
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function board({ notice, stages, issues, open, change, swimlaneMode = 'none', members = [], onQuickAssign = null, isTaskBoard = false }) {
    const laneToneMap = {
      ...stageTone,
      Todo: 'badge-light',
      InProgress: 'badge-light-primary',
      InReview: 'badge-light-warning',
      Done: 'badge-light-success'
    };
    const fragment = el('div', 'd-grid gap-3');
    const noticeBox = el('div', 'alert bg-light-info border d-flex align-items-center gap-2 mb-0 crm-board-notice');
    noticeBox.setAttribute('role', 'status');
    noticeBox.appendChild(el('span', null, notice));
    fragment.appendChild(noticeBox);

    const kanbanRoot = el('div', 'bt-d10-kanban');
    kanbanRoot.dataset.slot = 'kanban';
    kanbanRoot.dataset.dragging = 'false';

    const selectors = new Map();
    let dragState = null;

    function clearDrag() {
      dragState = null;
      kanbanRoot.dataset.dragging = 'false';
      kanbanRoot.querySelectorAll('.is-drag-over').forEach((n) => n.classList.remove('is-drag-over'));
    }

    function commitStageMove(itemId, fromStage, toStage) {
      clearDrag();
      if (!toStage || fromStage === toStage) return;
      const sel = selectors.get(itemId);
      if (sel && !sel.disabled) change(itemId, toStage, sel);
    }

    const onDocKeyDown = (ev) => {
      if (!kanbanRoot.isConnected) {
        document.removeEventListener('keydown', onDocKeyDown, true);
        return;
      }
      if (ev.key === 'Escape' && kanbanRoot.dataset.dragging === 'true') {
        ev.preventDefault();
        ev.stopPropagation();
        const restoreHandle = dragState?.handle;
        clearDrag();
        restoreHandle?.focus();
      }
    };
    document.addEventListener('keydown', onDocKeyDown, true);

    function buildCardNode(issue) {
      const card = el('div', 'card crm-card crm-metronic-card' + (issue.selected ? ' is-selected' : ''));
      card.dataset.caseId = issue.caseId || issue.id;
      if (isTaskBoard) card.dataset.taskId = issue.id;
      card.tabIndex = -1;
      card.setAttribute('role', 'group');
      card.setAttribute('aria-label', issue.title);
      card.onclick = () => open(issue.id, issue);

      const top = el('div', 'crm-card-top');
      const leftHead = el('div', 'd-flex align-items-center gap-1 min-w-0 flex-grow-1');
      if (issue.issueKey) {
        leftHead.appendChild(el('span', 'badge badge-light-primary fw-bold font-monospace bt-issue-key-badge flex-shrink-0', issue.issueKey));
      }
      leftHead.appendChild(el('span', 'fw-semibold text-truncate', issue.brand));
      const prioBadge = el('span', `badge ${priorityTone[issue.priorityClass] || 'badge-light'} crm-badge ${issue.priorityClass || ''}`, issue.priority);
      const handle = el('button', 'bt-kanban-handle');
      handle.type = 'button';
      handle.setAttribute('aria-label', (isTaskBoard ? 'Kéo đầu việc: ' : 'Kéo vấn đề: ') + issue.title);
      handle.innerHTML = '⋮⋮';
      handle.onclick = (e) => e.stopPropagation();

      handle.addEventListener('keydown', (e) => {
        const stageKeys = stages.map((s) => s.key);
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (kanbanRoot.dataset.dragging !== 'true') {
            dragState = { id: issue.id, fromStage: issue.stage, previewStage: issue.stage, handle };
            kanbanRoot.dataset.dragging = 'true';
          } else if (dragState?.id === issue.id) {
            commitStageMove(issue.id, dragState.fromStage, dragState.previewStage);
          }
        } else if (kanbanRoot.dataset.dragging === 'true' && dragState?.id === issue.id && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
          e.preventDefault();
          const idx = stageKeys.indexOf(dragState.previewStage);
          const nextIdx = e.key === 'ArrowRight' ? Math.min(stageKeys.length - 1, idx + 1) : Math.max(0, idx - 1);
          dragState.previewStage = stageKeys[nextIdx];
          kanbanRoot.querySelectorAll('[data-slot="kanban-column"]').forEach((c) => {
            c.classList.toggle('is-drag-over', c.dataset.value === dragState.previewStage);
          });
        }
      });

      handle.addEventListener('mousedown', (startEvent) => {
        if (startEvent.button !== 0) return;
        startEvent.preventDefault();
        startEvent.stopPropagation();
        dragState = { id: issue.id, fromStage: issue.stage, previewStage: issue.stage, handle, moved: false };
        kanbanRoot.dataset.dragging = 'true';

        const onMove = (moveEvent) => {
          if (!dragState) return;
          dragState.moved = true;
          const hit = document.elementsFromPoint(moveEvent.clientX, moveEvent.clientY)
            .find((n) => n.dataset?.slot === 'kanban-column');
          kanbanRoot.querySelectorAll('[data-slot="kanban-column"]').forEach((c) => c.classList.remove('is-drag-over'));
          if (hit) {
            hit.classList.add('is-drag-over');
            dragState.previewStage = hit.dataset.value;
          }
        };

        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          if (!dragState) return;
          const { id, fromStage, previewStage, moved } = dragState;
          if (moved && previewStage && previewStage !== fromStage) {
            commitStageMove(id, fromStage, previewStage);
          } else {
            clearDrag();
          }
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      top.append(leftHead, prioBadge, handle);

      const h4 = el('h4', 'crm-card-title fs-6 fw-bold mb-1', issue.title);
      if (isTaskBoard && issue.caseTitle) {
        var subCase = el('div', 'text-muted fs-8 text-truncate mb-1', '↳ ' + issue.caseTitle);
      }
      const refSmall = el('small', 'bt-case-reference text-muted d-block mb-2', 'ID · ' + issue.id);

      const meta = el('div', 'crm-card-meta d-flex flex-wrap justify-content-between align-items-center gap-2 text-muted mb-2');
      const rightCounters = el('div', 'd-inline-flex align-items-center gap-2');
      if (issue.commentCount > 0) {
        rightCounters.appendChild(el('span', 'badge badge-light fw-semibold fs-8', `💬 ${issue.commentCount}`));
      }
      rightCounters.appendChild(el('span', null, issue.actions));
      meta.append(
        el('span', issue.overdue ? 'crm-cell-due is-overdue' : '', issue.due),
        rightCounters
      );

      // Quick Assignee Bar (Metronic symbol-25px + inline quick-assign select)
      let assignRow = null;
      if ((Array.isArray(members) && (members.length > 1 || isTaskBoard) && onQuickAssign) || issue.assigneeName) {
        assignRow = el('div', 'bt-card-assign-row d-flex align-items-center justify-content-between gap-2 mb-2 pt-1 border-top border-dashed');
        assignRow.onclick = (e) => e.stopPropagation();
        const mono = issue.assigneeName ? (String(issue.assigneeName).match(/[\p{L}\p{N}]/u)?.[0] || 'U').toUpperCase() : '?';
        const avChip = el('span', 'symbol symbol-25px symbol-circle flex-shrink-0');
        avChip.innerHTML = `<span class="symbol-label ${issue.assigneeUserId ? 'bg-light-primary text-primary' : 'bg-light text-muted'} fw-bold fs-8">${mono}</span>`;
        if (Array.isArray(members) && members.length > 0 && onQuickAssign) {
          const aSel = el('select', 'form-select form-select-sm form-select-solid py-1 px-2 fs-8 flex-grow-1 bt-card-assign-select');
          aSel.setAttribute('aria-label', 'Giao phụ trách: ' + issue.title);
          aSel.appendChild(new Option('Chưa giao phụ trách', ''));
          for (const m of members) {
            const opt = new Option(m.name, m.userId);
            opt.selected = m.userId === issue.assigneeUserId;
            aSel.appendChild(opt);
          }
          aSel.onchange = () => onQuickAssign(issue, aSel.value || null, aSel);
          assignRow.append(avChip, aSel);
        } else {
          assignRow.append(avChip, el('span', 'fs-8 fw-semibold text-truncate flex-grow-1', issue.assigneeName || 'Chưa giao'));
        }
      }

      const controls = el('div', 'crm-card-controls d-flex align-items-center gap-2');
      controls.onclick = (e) => e.stopPropagation();

      const select = el('select', 'crm-card-stage-select form-select form-select-sm form-select-solid flex-grow-1');
      select.setAttribute('aria-label', (isTaskBoard ? 'Chuyển trạng thái đầu việc: ' : 'Chuyển giai đoạn cho vấn đề: ') + issue.title);
      for (const st of stages) {
        const opt = el('option', null, st.label);
        opt.value = st.key;
        if (st.key === issue.stage) opt.selected = true;
        select.appendChild(opt);
      }
      select.onchange = () => change(issue.id, select.value, select);
      select.addEventListener('keydown', (e) => {
        if (e.key === 'End' && select.options.length > 0) {
          e.preventDefault();
          const lastVal = select.options[select.options.length - 1].value;
          if (select.value !== lastVal) {
            select.value = lastVal;
            change(issue.id, lastVal, select);
          }
        } else if (e.key === 'Home' && select.options.length > 0) {
          e.preventDefault();
          const firstVal = select.options[0].value;
          if (select.value !== firstVal) {
            select.value = firstVal;
            change(issue.id, firstVal, select);
          }
        }
      });
      selectors.set(issue.id, select);

      const detailBtn = el('button', 'secondary', 'Chi tiết');
      detailBtn.type = 'button';
      detailBtn.setAttribute('aria-label', (isTaskBoard ? 'Mở chi tiết đầu việc: ' : 'Mở chi tiết vấn đề: ') + issue.title);
      detailBtn.onclick = () => open(issue.id, issue);

      controls.append(select, detailBtn);
      card.append(top, h4);
      if (isTaskBoard && issue.caseTitle) card.appendChild(subCase);
      card.append(refSmall, meta);
      if (assignRow) card.appendChild(assignRow);
      card.appendChild(controls);
      return card;
    }

    function buildFourColumnGrid(subsetIssues) {
      const columnsWrap = el('div', 'crm-board-columns');
      const byStage = Object.fromEntries((stages || []).map((s) => [s.key, []]));
      for (const item of subsetIssues || []) byStage[item.stage]?.push(item);

      for (const { key, label, badge } of stages || []) {
        const col = el('div', 'crm-board-column');
        col.dataset.slot = 'kanban-column';
        col.dataset.value = key;

        const colHeader = el('div', 'crm-column-header');
        colHeader.append(
          el('span', `badge ${laneToneMap[key] || 'badge-light'} crm-badge ${badge || ''}`, label),
          el('span', 'crm-column-count fw-bold', String(byStage[key].length))
        );

        const colCards = el('div', 'crm-column-cards');
        if (byStage[key].length === 0) {
          colCards.appendChild(el('div', 'crm-board-empty text-muted py-3 text-center', 'Không có mục nào'));
        }
        for (const issue of byStage[key]) {
          colCards.appendChild(buildCardNode(issue));
        }
        col.append(colHeader, colCards);
        columnsWrap.appendChild(col);
      }
      return columnsWrap;
    }

    if (swimlaneMode && swimlaneMode !== 'none' && (issues || []).length > 0) {
      const groups = new Map();
      for (const item of issues || []) {
        const gKey = swimlaneMode === 'assignee'
          ? (item.assigneeName || 'Chưa giao phụ trách')
          : swimlaneMode === 'brand'
            ? (item.brand || 'Thương hiệu khác')
            : (item.priority || 'Bình thường');
        if (!groups.has(gKey)) groups.set(gKey, []);
        groups.get(gKey).push(item);
      }
      const swimWrap = el('div', 'd-grid gap-4 bt-kanban-swimlanes');
      for (const [gTitle, gItems] of groups.entries()) {
        const laneBox = el('section', 'bt-kanban-swimlane border rounded p-3 d-grid gap-3');
        const laneHead = el('div', 'd-flex align-items-center justify-content-between gap-2 pb-2 border-bottom');
        laneHead.append(
          el('strong', 'fs-6 fw-bolder', gTitle),
          el('span', 'badge badge-light-primary fw-bold', `${gItems.length} mục`)
        );
        laneBox.append(laneHead, buildFourColumnGrid(gItems));
        swimWrap.appendChild(laneBox);
      }
      kanbanRoot.appendChild(swimWrap);
    } else {
      kanbanRoot.appendChild(buildFourColumnGrid(issues || []));
    }

    fragment.appendChild(kanbanRoot);
    return fragment;
  }

  function crmDialogForm({ kind, title, rows, submit, recover, onClose, onCreateBrand, notice }) {
    const prefix = 'crm-' + kind;
    const form = el('form', 'bt-crm-metronic-form p-1');
    form.method = 'dialog';
    form.noValidate = true;
    form.onsubmit = (ev) => {
      ev.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn && !submitBtn.disabled) submit.action();
    };

    const header = el('div', 'crm-dialog-header d-flex align-items-center justify-content-between gap-3 pb-3 border-bottom mb-4');
    const h2 = el('h2', 'fs-4 fw-bold mb-0', title);
    h2.id = prefix + '-dialog-title';
    const closeBtn = el('button', 'secondary crm-btn crm-btn-secondary crm-btn-sm', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Đóng');
    closeBtn.onclick = onClose;
    header.append(h2, closeBtn);

    const body = el('div', 'crm-dialog-body d-grid gap-3');
    const errAlert = el('div', 'alert alert-danger crm-alert crm-alert-error mb-0');
    errAlert.id = prefix + '-dialog-error';
    errAlert.setAttribute('role', 'alert');
    errAlert.setAttribute('aria-atomic', 'true');
    errAlert.hidden = true;
    body.appendChild(errAlert);

    const recBox = el('div', 'alert alert-warning crm-recovery-box d-grid gap-2 mb-0');
    recBox.id = prefix + '-recovery-box';
    recBox.hidden = true;
    recBox.appendChild(el('p', 'mb-0', recover?.text || ''));
    if (recover?.showRevisionDetails) {
      const recInfo = el('p', 'mb-0', '');
      recInfo.id = prefix + '-recovery-info';
      recInfo.setAttribute('role', 'status');
      recBox.appendChild(recInfo);
    }
    const recBtn = el('button', 'secondary crm-btn crm-btn-secondary crm-btn-sm', 'Tải dữ liệu mới nhất');
    recBtn.type = 'button';
    recBtn.onclick = () => recover?.action?.();
    recBox.appendChild(recBtn);
    body.appendChild(recBox);

    if (notice) body.appendChild(el('p', 'crm-user-supplied-tag text-muted mb-0', notice));

    if (onCreateBrand) {
      const warn = el('div', 'alert alert-warning crm-alert crm-alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 mb-0');
      warn.appendChild(el('span', null, 'Bạn chưa có thương hiệu nào.'));
      const cbBtn = el('button', 'secondary crm-btn crm-btn-secondary crm-btn-sm', '+ Tạo thương hiệu trước');
      cbBtn.type = 'button';
      cbBtn.onclick = onCreateBrand;
      warn.appendChild(cbBtn);
      body.appendChild(warn);
    }

    const buildField = (field) => {
      const grp = el('div', 'crm-form-group d-grid gap-1');
      if (field.groupId) grp.id = field.groupId;
      if (field.hidden) grp.hidden = true;

      const lbl = el('label', 'crm-form-label fw-semibold' + (field.required ? ' is-required' : ''), field.label);
      lbl.htmlFor = field.id;
      grp.appendChild(lbl);

      let control;
      if (field.type === 'select') {
        control = el('select', 'crm-select form-select form-select-solid');
        for (const opt of field.options || []) {
          const o = el('option', null, opt.label);
          o.value = opt.value;
          control.appendChild(o);
        }
        if (field.value != null) control.value = field.value;
        if (field.onChange) control.onchange = () => field.onChange(control.value);
      } else if (field.type === 'textarea') {
        control = el('textarea', 'crm-form-textarea form-control form-control-solid');
        control.rows = field.rows || 3;
        if (field.maxLength) control.maxLength = field.maxLength;
        if (field.value != null) control.value = field.value;
      } else {
        control = el('input', 'crm-form-input form-control form-control-solid');
        control.type = field.type || 'text';
        if (field.maxLength) control.maxLength = field.maxLength;
        if (field.value != null) control.value = field.value;
      }
      control.id = field.id;
      if (field.required) control.required = true;
      if (field.placeholder) control.placeholder = field.placeholder;
      if (field.hint) control.setAttribute('aria-describedby', field.id + '-hint');
      grp.appendChild(control);

      if (field.hint) {
        const hintEl = el('p', 'crm-form-hint text-muted mb-0', field.hint);
        hintEl.id = field.id + '-hint';
        grp.appendChild(hintEl);
      }
      return grp;
    };

    for (const row of rows || []) {
      if (row.length === 1) body.appendChild(buildField(row[0]));
      else {
        const rowWrap = el('div', 'crm-form-row row g-3');
        for (const f of row) {
          const col = el('div', 'col-sm-6');
          col.appendChild(buildField(f));
          rowWrap.appendChild(col);
        }
        body.appendChild(rowWrap);
      }
    }

    const footer = el('div', 'crm-dialog-footer d-flex justify-content-end gap-2 pt-4 mt-3 border-top');
    const cancelBtn = el('button', 'secondary crm-btn crm-btn-secondary', 'Hủy');
    cancelBtn.type = 'button';
    cancelBtn.onclick = onClose;

    const saveBtn = el('button', 'btn btn-primary crm-btn crm-btn-primary', submit.label);
    saveBtn.type = 'submit';
    saveBtn.id = submit.id;
    if (submit.disabled) saveBtn.disabled = true;

    footer.append(cancelBtn, saveBtn);
    form.append(header, body, footer);
    return form;
  }

  function animateCountUp(node, rawValue, finalDisplay) {
    if (!node) return;
    const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
    if (rawValue == null || rawValue === '' || !Number.isFinite(num)) {
      node.textContent = finalDisplay != null ? String(finalDisplay) : '—';
      return;
    }
    const formattedTarget = finalDisplay != null
      ? String(finalDisplay)
      : num.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
    node.dataset.ktCountup = 'true';
    node.dataset.ktCountupValue = String(num);
    if (num === 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      node.textContent = formattedTarget;
      return;
    }
    const duration = 460;
    const startTs = performance.now();
    const isInt = Number.isInteger(num);
    node.textContent = '0';
    const step = (now) => {
      if (!node.isConnected) return;
      const progress = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress < 1) {
        const cur = num * eased;
        node.textContent = isInt
          ? Math.round(cur).toLocaleString('vi-VN')
          : cur.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
        requestAnimationFrame(step);
      } else {
        node.textContent = formattedTarget;
      }
    };
    requestAnimationFrame(step);
  }

  function truncateText(str, maxChars = 78) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxChars) return clean;
    return clean.slice(0, maxChars).trimEnd() + '…';
  }

  function conversationCard({ id, title, source, community, topic, permalink, metrics, onOpen, issueHint }) {
    // Styled after Metronic Demo 10 Feeds Widget + Project Stats Row (apps/projects/project.html:5262)
    // Removes verbose expanded statistics dropdown; places animated Metronic mini-widgets & truncated title inline!
    const fullTitle = String(title || 'Bài viết không còn tiêu đề').trim();
    const shortTitle = truncateText(fullTitle, 78);
    const card = el('article', 'card card-flush metronic-feedback-card conversation-card bt-conv-inline-card bt-hover-elevate border-hover-primary');
    if (id) card.dataset.postId = id;

    const row = el('div', 'card-body py-3 px-4 d-flex flex-wrap flex-lg-nowrap align-items-center justify-content-between gap-3');
    const headRow = el('div', 'd-flex align-items-center gap-3 min-w-0 flex-grow-1');
    headRow.appendChild(makeSourceSymbol(source, 'symbol-45px'));

    const head = el('div', 'conversation-heading min-w-0 flex-grow-1');
    const badges = el('div', 'metronic-feedback-badges d-flex flex-wrap align-items-center gap-2 mb-1');
    if (source) badges.appendChild(el('span', 'badge badge-light-primary fw-bold metronic-feedback-source', String(source).toUpperCase()));
    if (community) badges.appendChild(el('span', 'badge badge-light fw-semibold', community));
    if (topic) badges.appendChild(el('span', 'badge badge-light-info fw-semibold', truncateText(topic, 28)));
    if (issueHint && issueHint.painSignalCount > 0) {
      const pTone = issueHint.suggestedPriority === 'Critical' || issueHint.suggestedPriority === 'High' ? 'danger' : 'warning';
      const issueBadge = el('span', `badge badge-light-${pTone} fw-bold bt-conv-issue-badge`, `${issueHint.areaLabel || issueHint.primaryArea} · ${issueHint.painSignalCount} phản ánh`);
      if (issueHint.issueTitle) issueBadge.title = issueHint.issueTitle;
      badges.appendChild(issueBadge);
    }
    if (issueHint && issueHint.workaroundCount > 0) {
      badges.appendChild(el('span', 'badge badge-light-success fw-semibold bt-conv-solution-badge', `${issueHint.workaroundCount} góp ý giải pháp`));
    }

    const titleBtn = el('button', 'bt-conv-title-btn text-start p-0 border-0 bg-transparent w-100');
    titleBtn.type = 'button';
    titleBtn.title = fullTitle;
    if (onOpen) titleBtn.onclick = onOpen;
    const h3 = el('h3', 'bt-conv-row-title fs-5 fw-bold mb-0', shortTitle);
    h3.title = fullTitle;
    titleBtn.appendChild(h3);
    head.append(badges, titleBtn);
    headRow.appendChild(head);

    const rightRail = el('div', 'bt-conv-right-rail d-flex flex-wrap align-items-center justify-content-end gap-2 flex-shrink-0');
    const metricWrap = el('div', 'conversation-key-metrics d-flex flex-wrap align-items-center gap-2');
    const iconDefs = [
      { icon: 'message-text-2', paths: 3, tone: 'primary' },
      { icon: 'like', paths: 2, tone: 'success' },
      { icon: 'calendar-8', paths: 6, tone: 'info' }
    ];
    (metrics || []).forEach((m, idx) => {
      const spec = iconDefs[idx] || iconDefs[0];
      const mBox = el('div', 'conversation-key-metric bt-conv-stat-widget border border-dashed rounded px-3 py-2 d-flex align-items-center gap-2');
      const icWrap = el('span', `bt-conv-stat-ico text-${spec.tone} d-inline-flex align-items-center flex-shrink-0`);
      icWrap.setAttribute('aria-hidden', 'true');
      icWrap.innerHTML = kiHtml(spec.icon, `fs-4 text-${spec.tone}`, spec.paths);
      const txtCol = el('div', 'text-end lh-sm');
      const strong = el('strong', 'd-block fs-6 fw-bolder', m.value);
      const labelSpan = el('span', 'text-muted fs-8 fw-semibold d-block text-nowrap', m.label);
      txtCol.append(strong, labelSpan);
      mBox.append(icWrap, txtCol);
      metricWrap.appendChild(mBox);
      if (Object.prototype.hasOwnProperty.call(m, 'rawValue')) {
        animateCountUp(strong, m.rawValue, m.value);
      }
    });
    rightRail.appendChild(metricWrap);

    const actWrap = el('div', 'd-flex align-items-center gap-1');
    if (onOpen) {
      const openBtn = el('button', 'btn btn-sm bt-btn-soft-primary fw-bold text-nowrap', 'Chi tiết →');
      openBtn.type = 'button';
      openBtn.setAttribute('aria-label', 'Mở bài viết & bình luận →');
      openBtn.onclick = onOpen;
      actWrap.appendChild(openBtn);
    }
    if (permalink && /^https?:\/\//i.test(permalink)) {
      const extLink = el('a', 'secondary bt-conv-ext-btn', '↗');
      extLink.href = permalink;
      extLink.target = '_blank';
      extLink.rel = 'noopener noreferrer';
      extLink.title = 'Mở bài viết gốc trên nền tảng';
      extLink.setAttribute('aria-label', 'Bài viết gốc ↗');
      actWrap.appendChild(extLink);
    }
    rightRail.appendChild(actWrap);

    row.append(headRow, rightRail);
    card.appendChild(row);
    return card;
  }

  function feedbackAction({ label, onClick, route, arrow }: Record<string, any>) {
    const btn = el('button', 'secondary metronic-feedback-action', arrow ? `${label} →` : label);
    btn.type = 'button';
    if (route) btn.dataset.nav = route;
    if (arrow) btn.setAttribute('aria-label', label + ' →');
    if (onClick) {
      btn.onclick = async (ev) => {
        const preserveScroll = !route && !arrow;
        const savedY = preserveScroll ? window.scrollY : 0;
        const res = await onClick(ev);
        if (preserveScroll) {
          const restore = () => {
            if (Math.abs(window.scrollY - savedY) > 1) window.scrollTo({ top: savedY, behavior: 'instant' });
          };
          restore();
          requestAnimationFrame(restore);
        }
        return res;
      };
    }
    return btn;
  }

  function recentConversationCard({ title, source, community, snippet, open }) {
    const col = el('div', 'col-md-6');
    const card = el('div', 'card card-flush recent-card metronic-feedback-card metronic-recent-card bt-hover-elevate h-100');
    const header = el('div', 'card-header pt-5 pb-2 border-0 d-flex align-items-center justify-content-between gap-2');
    const left = el('div', 'd-flex align-items-center gap-3 min-w-0');
    left.appendChild(makeSourceSymbol(source, 'symbol-40px'));
    const badges = el('div', 'd-flex flex-wrap gap-2');
    if (source) badges.appendChild(el('span', 'badge badge-light-primary metronic-feedback-source', String(source).toUpperCase()));
    if (community) badges.appendChild(el('span', 'badge badge-light', community));
    left.appendChild(badges);
    header.appendChild(left);

    const body = el('div', 'card-body py-2 d-grid gap-2');
    body.append(el('h3', 'fs-5 fw-bold mb-0 text-break', title), el('p', 'text-muted mb-0 text-break', snippet));

    const footer = el('div', 'card-footer py-3 border-top d-flex align-items-center justify-content-between gap-2');
    footer.append(el('span', 'badge badge-light-success fw-semibold', '✓ Bằng chứng gốc'), feedbackAction({ label: 'Mở hội thoại', onClick: open, arrow: true }));
    card.append(header, body, footer);
    col.appendChild(card);
    return col;
  }

  function feedbackEmpty({ title, description, home }) {
    const wrap = el('div', home ? 'col-12' : '');
    const card = el('div', 'card card-flush metronic-feedback-card');
    const body = el('div', 'card-body py-8 text-center d-flex flex-column align-items-center gap-3');
    const img = el('img', 'mw-100 h-125px mb-1');
    img.src = '/assets/media/svg/illustrations/easy/2.svg';
    img.alt = '';
    body.append(img, el('h3', 'fs-5 fw-bold mb-0', title));
    if (description) body.appendChild(el('p', 'text-muted mb-0', description));
    if (home) body.appendChild(feedbackAction({ label: 'Thêm nguồn dữ liệu', route: 'sources', arrow: true }));
    card.appendChild(body);
    wrap.appendChild(card);
    return home ? wrap : card;
  }

  function collectionStatus({ label, state, className }) {
    const k = String(state || '').toLowerCase();
    const tone = ['ready', 'success', 'complete', 'completed', 'collected', 'hoan_tat'].includes(k) ? 'badge-light-success'
      : ['busy', 'running', 'dang_chay'].includes(k) ? 'badge-light-info'
      : ['queued', 'cho', 'cooling', 'partial'].includes(k) ? 'badge-light-warning'
      : ['failed', 'error', 'loi'].includes(k) ? 'badge-light-danger' : 'badge-light';
    return el('span', `badge ${tone}${className ? ' ' + className : ''}`, label);
  }

  function collectionScope(model: Record<string, any> = {}) {
    // Styled after Metronic Demo 10 Project Budget & Scope Card (apps/projects/budget.html)
    // Preserves .bt-sidebar-heading, .bt-summary-row, .bt-summary-label, .bt-summary-val contracts!
    const { platforms, busy, ready } = model;
    const labels = Array.isArray(platforms)
      ? platforms.map((item) => typeof item === 'string' ? item : item?.name || item?.id || 'Nguồn')
      : [];
    const count = typeof platforms === 'number' ? platforms : labels.length;
    const st = busy ? 'busy' : ready ? 'ready' : 'pending';

    const card = el('div', 'card card-flush bt-sidebar-card');
    const body = el('div', 'card-body d-grid gap-3');
    const topRow = el('div', 'd-flex align-items-center gap-3 pb-2 border-bottom');
    const sym = el('span', 'symbol symbol-40px flex-shrink-0');
    sym.setAttribute('aria-hidden', 'true');
    const symLbl = el('span', 'symbol-label bg-light-primary text-primary');
    symLbl.innerHTML = kiHtml('shield-search', 'fs-3', 2);
    sym.appendChild(symLbl);
    const headTxt = el('div', 'min-w-0');
    headTxt.appendChild(el('h2', 'bt-sidebar-heading fs-5 fw-bold mb-0', 'Phạm vi quét'));
    topRow.append(sym, headTxt);
    body.appendChild(topRow);

    const dl = el('dl', 'bt-sidebar-summary-list d-grid gap-2 mb-0');
    for (const [lbl, val] of [
      ['Định danh thương hiệu', model.identityLabel || 'Chưa chọn'],
      ['Nền tảng hoạt động', count],
      ['Kết quả / kênh', model.resultsPerPlatform ?? 0],
      ['Bài viết / kênh', model.postsPerPlatform ?? 0]
    ]) {
      const row = el('div', 'bt-summary-row border border-dashed rounded px-3 py-2 d-flex justify-content-between align-items-center gap-2');
      row.append(el('dt', 'bt-summary-label text-muted fs-7 fw-semibold', lbl), el('dd', 'bt-summary-val fw-bold mb-0 text-end', val));
      dl.appendChild(row);
    }
    const stRow = el('div', 'bt-summary-row border border-dashed rounded px-3 py-2 d-flex justify-content-between align-items-center gap-2');
    const dd = el('dd', 'mb-0');
    dd.appendChild(collectionStatus({
      className: `bt-summary-val bt-status-${st}`,
      state: st,
      label: busy ? 'Đang xử lý' : model.statusLabel || 'Chưa sẵn sàng'
    }));
    stRow.append(el('dt', 'bt-summary-label text-muted fs-7 fw-semibold', 'Trạng thái thiết lập'), dd);
    dl.appendChild(stRow);
    body.appendChild(dl);

    if (labels.length > 0) {
      const chips = el('div', 'bt-sidebar-platforms-chips d-flex flex-wrap gap-2 pt-2 border-top');
      for (const lbl of labels) chips.appendChild(el('span', 'badge badge-light-primary fw-semibold bt-platform-chip', lbl));
      body.appendChild(chips);
    }
    card.appendChild(body);
    return card;
  }

  function collectionMetrics(items) {
    const host = el('div', 'bt-collection-metrics-host');
    host.style.display = 'contents';
    const icons = ['abstract-26', 'message-text-2', 'check-circle', 'shield-tick'];
    (items || []).forEach(({ label, value }, idx) => {
      const card = el('div', 'card card-flush border border-dashed px-4 py-3 d-flex flex-row align-items-center gap-3');
      const sym = el('div', 'symbol symbol-40px flex-shrink-0');
      sym.setAttribute('aria-hidden', 'true');
      const symLbl = el('span', 'symbol-label bg-light-primary text-primary');
      symLbl.innerHTML = kiHtml(icons[idx % icons.length], 'fs-3', 2);
      sym.appendChild(symLbl);
      const textWrap = el('div', 'd-grid gap-1 min-w-0');
      textWrap.append(
        el('span', 'bt-metric-label bt-source-health__summary-title text-muted', label),
        el('span', 'bt-metric-value bt-source-health__summary-value fs-4 fw-bold', value)
      );
      card.append(sym, textWrap);
      host.appendChild(card);
    });
    return host;
  }

  function collectionAlert(message) {
    const box = el('div', 'alert alert-danger my-3', message);
    box.setAttribute('role', 'alert');
    return box;
  }

  function sourceHealthTable(rows) {
    const wrap = el('div', 'table-responsive');
    const cols = ['Nguồn', 'Trạng thái điều phối', 'Thời điểm kế tiếp', 'Ghi nhận gần nhất', 'Kết quả gần nhất'];
    const table = el('table', 'bt-source-health__table table table-row-dashed align-middle');
    table.appendChild(el('caption', 'visually-hidden', 'Danh sách trạng thái điều phối các nguồn thu thập'));
    const thead = el('thead');
    const hr = el('tr');
    for (const c of cols) {
      const th = el('th', null, c);
      th.scope = 'col';
      hr.appendChild(th);
    }
    thead.appendChild(hr);

    const tbody = el('tbody');
    if (!rows?.length) {
      const tr = el('tr', 'bt-source-health__empty-row');
      const td = el('td', 'bt-source-health__empty-cell text-muted', 'Chưa ghi nhận nguồn thu thập nào trong hệ thống.');
      td.colSpan = cols.length;
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      for (const r of rows) {
        const tr = el('tr', 'bt-source-health__row');
        const td0 = el('td', 'bt-source-health__cell bt-source-health__cell--source');
        const srcFlex = el('div', 'd-flex align-items-center gap-3');
        const key = String(r.source || '').toLowerCase().trim();
        const abbr = ({ youtube: 'YT', facebook: 'FB', tiktok: 'TT', threads: 'TH', reddit: 'RD', 'reddit-archive': 'RD', hackernews: 'HN' })[key]
          || (String(r.name || r.source || 'S').match(/[\p{L}\p{N}]/u)?.[0] || 'S').toUpperCase();
        const sym = el('div', 'symbol symbol-35px flex-shrink-0');
        sym.setAttribute('aria-hidden', 'true');
        sym.appendChild(el('span', 'symbol-label bg-light-primary text-primary fw-bolder fs-8', abbr));
        srcFlex.appendChild(sym);
        const srcText = el('div', 'min-w-0');
        srcText.appendChild(el('div', 'bt-source-health__source-name fw-bold', r.name));
        if (r.source && r.source !== r.name) srcText.appendChild(el('div', 'bt-source-health__source-id text-muted', r.source));
        srcFlex.appendChild(srcText);
        td0.appendChild(srcFlex);

        const td1 = el('td', 'bt-source-health__cell bt-source-health__cell--state');
        td1.appendChild(collectionStatus(r.status || { label: '—', state: 'pending' }));
        if (r.reason) td1.appendChild(el('div', 'bt-source-health__cell-reason text-muted mt-1', r.reason));

        const td2 = el('td', 'bt-source-health__cell bt-source-health__cell--next', r.nextObservation);
        const td3 = el('td', 'bt-source-health__cell bt-source-health__cell--observed', r.lastObserved);
        const td4 = el('td', 'bt-source-health__cell bt-source-health__cell--outcome', r.outcome);
        tr.append(td0, td1, td2, td3, td4);
        tbody.appendChild(tr);
      }
    }
    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  Object.assign(window, {
    BrandTrackerMetronic: {
      brandCard,
      brandsPortfolioOverview,
      statistics,
      board,
      caseTable,
      crmDialogForm,
      conversationCard,
      recentConversationCard,
      feedbackEmpty,
      feedbackAction,
      collectionScope,
      collectionMetrics,
      collectionStatus,
      collectionAlert,
      sourceHealthTable,
      makeSourceSymbol,
      animateCountUp,
      kiHtml
    }
  });

  // ==========================================================================
  // 2. Public Landing Page (demo10/dist/landing.html) +
  //    Corporate Sign-In / Sign-Up (authentication/layouts/corporate/*.html) +
  //    Table Pricing (pages/pricing/table.html) + Metronic 8 Account Overview
  // ==========================================================================
  const landingRoot = document.getElementById('demo10-landing-page');
  const accountRoot = document.getElementById('demo10-account-page');
  const pricingRoot = document.getElementById('demo10-pricing-page');

  let acctState = {
    profile: null,
    entitlement: null,
    orders: [],
    plans: [],
    pricingNote: '',
    checkout: null,
    checkoutStatus: '',
    quote: null
  };
  let emailPrefOwner = null;
  let currentAuthMode = 'signin';

  // OAuth 2.0 + PKCE (Google & GitHub) Web Product state
  const OAUTH_ERROR_MESSAGES = {
    access_denied: 'Bạn đã hủy xác thực đăng nhập mạng xã hội.',
    invalid_state: 'Phiên xác thực OAuth đã hết hạn. Vui lòng thử lại.',
    unverified_email: 'Tài khoản Google/GitHub cần có địa chỉ email đã xác minh.',
    account_disabled: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.',
    account_unavailable: 'Tài khoản hiện không khả dụng. Vui lòng đăng nhập lại.',
    registration_closed: 'Hệ thống hiện tạm đóng đăng ký tài khoản mới.',
    already_linked_elsewhere: 'Tài khoản mạng xã hội này đã được liên kết với một người dùng khác.',
    provider_conflict: 'Địa chỉ email này đã liên kết với một tài khoản mạng xã hội khác. Hãy đăng nhập bằng email để kiểm tra.',
    provider_not_configured: 'Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau.',
    exchange_failed: 'Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau.',
    token_exchange_failed: 'Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau.',
    userinfo_failed: 'Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau.',
    email_verification_failed: 'Không thể xác minh địa chỉ email từ cổng đăng nhập. Vui lòng thử lại sau.'
  };
  const OAUTH_PROVIDER_META = [
    {
      id: 'google',
      label: 'Google',
      icon: '/assets/media/svg/brand-logos/google-icon.svg',
      iconCls: 'h-18px w-18px flex-shrink-0',
      desc: 'Đăng nhập nhanh bằng tài khoản Google có email đã xác minh.'
    },
    {
      id: 'github',
      label: 'GitHub',
      icon: '/assets/media/svg/brand-logos/github-1.svg',
      iconCls: 'h-18px w-18px flex-shrink-0 bt-oauth-github-icon',
      desc: 'Đăng nhập nhanh bằng tài khoản GitHub có email chính đã xác minh.'
    }
  ];
  let oauthProvidersState = {
    loaded: false,
    enabled: false,
    registrationEnabled: true,
    google: { enabled: false, label: 'Google' },
    github: { enabled: false, label: 'GitHub' }
  };
  let pendingOAuthNotice = null;
  let externalLoginsOwner = null;
  let externalLoginsItems = [];
  let externalLoginsLoading = false;
  let externalLoginsError = '';
  let externalLoginsStatus = '';

  function consumeOAuthUrlNotice() {
    if (typeof window === 'undefined' || location.protocol === 'file:') return;
    try {
      const url = new URL(window.location.href);
      const errCode = url.searchParams.get('oauthError');
      const linked = url.searchParams.get('oauthLinked');
      if (!errCode && !linked) return;
      if (errCode) {
        const cleanCode = String(errCode).trim();
        pendingOAuthNotice = {
          tone: 'danger',
          title: 'Xác thực mạng xã hội chưa hoàn tất',
          message: OAUTH_ERROR_MESSAGES[cleanCode] || 'Cổng đăng nhập chưa sẵn sàng. Vui lòng đăng nhập bằng email hoặc thử lại sau.'
        };
      } else if (linked) {
        const p = String(linked).trim().toLowerCase();
        const label = p === 'google' ? 'Google' : p === 'github' ? 'GitHub' : linked;
        pendingOAuthNotice = {
          tone: 'success',
          title: 'Liên kết tài khoản thành công',
          message: `Đã liên kết tài khoản ${label} thành công.`
        };
      }
      url.searchParams.delete('oauthError');
      url.searchParams.delete('oauthLinked');
      const nextUrl = url.pathname + (url.search || '') + (url.hash || '');
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      // Ignore malformed URLs in synthetic harnesses.
    }
  }
  consumeOAuthUrlNotice();

  function renderOAuthNoticeBanners() {
    for (const hostId of ['bt-auth-oauth-banner', 'bt-signed-oauth-banner']) {
      const host = document.getElementById(hostId);
      if (!host) continue;
      host.replaceChildren();
      if (!pendingOAuthNotice) {
        host.hidden = true;
        continue;
      }
      const isOk = pendingOAuthNotice.tone === 'success';
      const box = el(
        'div',
        `notice d-flex align-items-start justify-content-between gap-3 rounded border border-dashed p-4 mb-5 ${
          isOk ? 'bg-light-success border-success' : 'bg-light-danger border-danger'
        }`
      );
      box.setAttribute('role', isOk ? 'status' : 'alert');
      box.setAttribute('aria-live', isOk ? 'polite' : 'assertive');
      const left = el('div', 'd-flex align-items-start gap-3 min-w-0');
      const ic = el('span', 'd-inline-flex flex-shrink-0 mt-1');
      ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = kiHtml(isOk ? 'shield-tick' : 'information-5', `fs-2x ${isOk ? 'text-success' : 'text-danger'}`, isOk ? 2 : 3);
      const copy = el('div', 'min-w-0');
      copy.append(
        el('div', 'fw-bolder fs-6 mb-1', pendingOAuthNotice.title),
        el('div', 'fs-7 fw-semibold', pendingOAuthNotice.message)
      );
      left.append(ic, copy);
      const closeBtn = el('button', 'btn btn-sm btn-icon btn-light flex-shrink-0', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Đóng thông báo');
      closeBtn.onclick = () => {
        pendingOAuthNotice = null;
        renderOAuthNoticeBanners();
      };
      box.append(left, closeBtn);
      host.appendChild(box);
      host.hidden = false;
    }
  }

  function applyOAuthProviders(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    if (!raw.google && !raw.github) return;
    oauthProvidersState = {
      loaded: true,
      enabled: Boolean(raw.enabled),
      registrationEnabled: raw.registrationEnabled !== false,
      google: { enabled: Boolean(raw.google?.enabled), label: raw.google?.label || 'Google' },
      github: { enabled: Boolean(raw.github?.enabled), label: raw.github?.label || 'GitHub' }
    };
    renderAuthOAuthButtons();
    renderConnectedAccountsCard();
  }

  async function hydrateOAuthProviders() {
    try {
      const r = await fetch('/api/account/oauth/providers', { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) return;
      const data = await r.json();
      applyOAuthProviders(data);
    } catch {
      // Offline or synthetic test harness without /api/account/oauth/providers.
    }
  }

  function startOAuthRedirect(provider, mode) {
    const returnUrl = mode === 'link' ? '/account' : '/dashboard';
    const qs = new URLSearchParams({ returnUrl });
    if (mode === 'link') qs.set('mode', 'link');
    window.location.assign(`/api/account/oauth/${encodeURIComponent(provider)}/start?${qs.toString()}`);
  }

  function renderAuthOAuthButtons() {
    const hosts = [
      document.getElementById('bt-signin-oauth-providers'),
      document.getElementById('bt-signup-oauth-providers')
    ].filter(Boolean);
    if (!hosts.length) return;

    const anyEnabled = oauthProvidersState.google.enabled || oauthProvidersState.github.enabled;
    for (const host of hosts) {
      host.replaceChildren();
      const row = el('div', 'row g-3');
      for (const p of OAUTH_PROVIDER_META) {
        const providerCfg = oauthProvidersState[p.id] || { enabled: false, label: p.label };
        const isReady = Boolean(providerCfg.enabled);
        const col = el('div', 'col-sm-6');
        const labelText = `Tiếp tục với ${providerCfg.label || p.label}`;
        const href = `/api/account/oauth/${p.id}/start?returnUrl=${encodeURIComponent('/dashboard')}`;
        const btn = isReady
          ? el('a', 'btn btn-flex btn-outline btn-text-gray-700 btn-active-color-primary bg-state-light flex-center text-nowrap w-100 bt-oauth-btn')
          : el('button', 'btn btn-flex btn-outline flex-center text-nowrap w-100 bt-oauth-btn bt-oauth-btn--disabled');
        btn.dataset.oauthProvider = p.id;
        if (isReady) {
          btn.href = href;
          btn.addEventListener('click', (ev) => {
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
            ev.preventDefault();
            startOAuthRedirect(p.id, 'login');
          });
        } else {
          btn.type = 'button';
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
          btn.title = `Cổng đăng nhập ${p.label} chưa được quản trị viên cấu hình. Vui lòng sử dụng email công việc.`;
        }
        const img = el('img', `${p.iconCls} me-3`);
        img.src = p.icon;
        img.alt = '';
        img.width = 18;
        img.height = 18;
        btn.append(img, el('span', 'fw-semibold', labelText));
        col.appendChild(btn);
        row.appendChild(col);
      }
      host.appendChild(row);
      if (oauthProvidersState.loaded && !anyEnabled) {
        const hint = el(
          'div',
          'bt-auth-subtitle fs-8 text-center mt-2',
          'Đăng nhập Google & GitHub chưa được bật trên máy chủ này. Quản trị viên có thể cấu hình tại Cổng OAuth.'
        );
        host.appendChild(hint);
      }
    }
  }

  function formatExternalDate(utc) {
    if (!utc) return '—';
    const norm = typeof utc === 'string' && !utc.endsWith('Z') ? utc + 'Z' : utc;
    const d = new Date(norm);
    return Number.isNaN(d.getTime()) ? String(utc) : d.toLocaleString('vi-VN');
  }

  async function loadExternalLogins(ownerId, force = false) {
    if (!ownerId || typeof window.api !== 'function') return;
    if (!force && externalLoginsOwner === ownerId && !externalLoginsLoading) return;
    externalLoginsOwner = ownerId;
    externalLoginsLoading = true;
    externalLoginsError = '';
    renderConnectedAccountsCard();
    try {
      const data = await window.api('/api/account/external-logins');
      if (window.businessSession?.user?.id !== ownerId) return;
      externalLoginsItems = Array.isArray(data?.items) ? data.items : [];
    } catch (err) {
      if (window.businessSession?.user?.id !== ownerId) return;
      externalLoginsItems = [];
      externalLoginsError = err?.message || 'Chưa tải được danh sách tài khoản liên kết.';
    } finally {
      if (window.businessSession?.user?.id === ownerId) {
        externalLoginsLoading = false;
        renderConnectedAccountsCard();
      }
    }
  }

  function renderConnectedAccountsCard() {
    const host = document.getElementById('bt-connected-accounts-card');
    if (!host) return;
    const profile = acctState.profile;
    host.replaceChildren();
    if (!profile) return;

    const linkedByProvider = new Map();
    for (const item of externalLoginsItems) {
      if (item && typeof item.provider === 'string') {
        linkedByProvider.set(item.provider.toLowerCase(), item);
      }
    }
    const linkedCount = linkedByProvider.size;

    const head = el('div', 'card-header py-4 px-6 border-bottom d-flex align-items-center justify-content-between gap-2 flex-wrap');
    const headLeft = el('div', 'd-flex align-items-center gap-3');
    const sym = el('span', 'symbol symbol-35px flex-shrink-0');
    sym.setAttribute('aria-hidden', 'true');
    sym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${kiHtml('entrance-left', 'fs-3 text-primary', 2)}</span>`;
    headLeft.append(sym, el('h3', 'fs-5 fw-bold mb-0', 'Tài khoản liên kết (Google & GitHub)'));
    head.append(
      headLeft,
      el('span', `badge ${linkedCount > 0 ? 'badge-light-success' : 'badge-light-primary'} fw-bold`, `${linkedCount}/2 đã liên kết`)
    );

    const body = el('div', 'card-body p-6 d-grid gap-3 align-content-start');
    body.appendChild(
      el(
        'p',
        'text-muted fs-7 mb-1',
        'Liên kết tài khoản Google hoặc GitHub có email đã xác minh để đăng nhập một chạm bằng OAuth 2.0 + PKCE.'
      )
    );

    if (externalLoginsStatus) {
      const statusNode = el('div', 'notice d-flex bg-light-success border-success rounded border border-dashed p-3 fs-7 fw-semibold', externalLoginsStatus);
      statusNode.setAttribute('role', 'status');
      body.appendChild(statusNode);
    }
    if (externalLoginsError) {
      const errNode = el('div', 'alert alert-danger py-2 px-3 mb-0 fs-7', externalLoginsError);
      errNode.setAttribute('role', 'alert');
      body.appendChild(errNode);
    }

    if (externalLoginsLoading) {
      const loadingNode = el('p', 'text-muted fs-7 mb-0', 'Đang đồng bộ danh sách tài khoản liên kết…');
      loadingNode.setAttribute('role', 'status');
      body.appendChild(loadingNode);
    } else {
      for (const meta of OAUTH_PROVIDER_META) {
        const linked = linkedByProvider.get(meta.id) || null;
        const providerEnabled = Boolean(oauthProvidersState[meta.id]?.enabled);
        const row = el('div', 'border border-dashed rounded p-4 d-flex flex-wrap align-items-center justify-content-between gap-3 bt-oauth-provider-row');

        const left = el('div', 'd-flex align-items-center gap-3 min-w-0 flex-grow-1');
        const logoBox = el('span', 'symbol symbol-40px flex-shrink-0');
        logoBox.setAttribute('aria-hidden', 'true');
        const logoLabel = el('span', 'symbol-label bg-light border');
        const img = el('img', meta.iconCls);
        img.src = meta.icon;
        img.alt = '';
        img.width = 20;
        img.height = 20;
        logoLabel.appendChild(img);
        logoBox.appendChild(logoLabel);

        const info = el('div', 'min-w-0');
        const titleRow = el('div', 'd-flex flex-wrap align-items-center gap-2 mb-1');
        titleRow.appendChild(el('strong', 'fs-6 fw-bold', meta.label));
        titleRow.appendChild(
          el(
            'span',
            `badge ${linked ? 'badge-light-success' : providerEnabled ? 'badge-light' : 'badge-light-warning'} fw-bold`,
            linked ? 'Đã liên kết' : providerEnabled ? 'Chưa liên kết' : 'Chưa cấu hình'
          )
        );
        info.appendChild(titleRow);

        if (linked) {
          const identityLine = [linked.displayName, linked.email].filter(Boolean).join(' · ');
          info.appendChild(el('div', 'fs-7 fw-semibold text-break', identityLine || linked.email || 'Đã xác minh'));
          info.appendChild(
            el(
              'div',
              'fs-8 text-muted',
              `Liên kết: ${formatExternalDate(linked.createdUtc)}${linked.lastLoginUtc ? ` · Đăng nhập gần nhất: ${formatExternalDate(linked.lastLoginUtc)}` : ''}`
            )
          );
        } else {
          info.appendChild(
            el(
              'div',
              'fs-8 text-muted',
              providerEnabled ? meta.desc : `Cổng ${meta.label} chưa được quản trị viên bật trên hệ thống.`
            )
          );
        }
        left.append(logoBox, info);

        const actionBox = el('div', 'd-flex align-items-center gap-2 flex-shrink-0');
        if (linked) {
          const unlinkBtn = el('button', 'btn btn-sm btn-light-danger fw-bold', 'Gỡ liên kết');
          unlinkBtn.type = 'button';
          unlinkBtn.dataset.oauthUnlink = meta.id;
          unlinkBtn.onclick = async () => {
            const ownerId = acctState.profile?.id;
            if (!ownerId || typeof window.api !== 'function') return;
            unlinkBtn.disabled = true;
            externalLoginsError = '';
            externalLoginsStatus = '';
            try {
              await window.api(`/api/account/external-logins/${encodeURIComponent(meta.id)}`, 'DELETE');
              if (window.businessSession?.user?.id !== ownerId) return;
              externalLoginsStatus = `Đã gỡ liên kết tài khoản ${meta.label}.`;
              await loadExternalLogins(ownerId, true);
            } catch (err) {
              if (window.businessSession?.user?.id !== ownerId) return;
              externalLoginsError = err?.message || `Không thể gỡ liên kết tài khoản ${meta.label}.`;
              unlinkBtn.disabled = false;
              renderConnectedAccountsCard();
            }
          };
          actionBox.appendChild(unlinkBtn);
        } else {
          const linkBtn = el('button', 'btn btn-sm btn-light-primary fw-bold', 'Liên kết thêm');
          linkBtn.type = 'button';
          linkBtn.dataset.oauthLink = meta.id;
          linkBtn.disabled = !providerEnabled;
          if (!providerEnabled) {
            linkBtn.title = `Quản trị viên chưa cấu hình OAuth ${meta.label}.`;
          } else {
            linkBtn.onclick = () => startOAuthRedirect(meta.id, 'link');
          }
          actionBox.appendChild(linkBtn);
        }

        row.append(left, actionBox);
        body.appendChild(row);
      }
    }

    host.append(head, body);
  }

  function makeActionBtn(action, primary = false, extraCls = '') {
    const baseCls = primary ? 'btn btn-primary fw-bold' : 'secondary';
    const btn = el('button', extraCls ? `${baseCls} ${extraCls}` : baseCls, action.title);
    btn.type = 'button';
    btn.disabled = !!action.disabled;
    btn.onclick = async () => {
      btn.disabled = true;
      try { await action.run(); }
      finally { btn.disabled = !!action.disabled; }
    };
    return btn;
  }

  function toggleThemeFromPublic() {
    const root = document.documentElement;
    const isDark = root.dataset.theme === 'dark' || root.getAttribute('data-bs-theme') === 'dark' || root.classList.contains('dark');
    const next = isDark ? 'light' : 'dark';
    root.dataset.theme = next;
    root.setAttribute('data-bs-theme', next);
    root.classList.toggle('dark', next === 'dark');
    try { localStorage.setItem('problemradar.theme', next); } catch {}
  }

  // --------------------------------------------------------------------------
  // 2A. Metronic Demo 10 Landing Page (template-dashboard/demo10/dist/landing.html)
  // --------------------------------------------------------------------------
  if (landingRoot) {
    landingRoot.innerHTML = `
      <div class="bt-d10-landing d-flex flex-column min-vh-100">
        <!--begin::Hero Section (demo10/dist/landing.html)-->
        <div class="mb-0" id="bt-landing-home">
          <div class="bgi-no-repeat bgi-size-contain bgi-position-x-center bgi-position-y-bottom bt-landing-dark-bg bt-landing-hero-surface">
            <!--begin::Landing Header-->
            <div class="bt-landing-header">
              <div class="container">
                <div class="d-flex align-items-center justify-content-between py-4 gap-3 flex-wrap">
                  <a href="/landing" data-nav="landing" class="d-flex align-items-center gap-3 text-decoration-none">
                    <img alt="" src="/brandtracker.svg" class="h-35px" width="35" height="35" />
                    <span class="fw-bolder fs-3 text-white">BrandTracker</span>
                  </a>
                  <nav class="d-none d-lg-flex align-items-center gap-6" aria-label="Điều hướng trang chủ">
                    <a class="bt-landing-nav-link" href="#bt-how-it-works" data-landing-scroll="#bt-how-it-works">Quy trình 4 bước</a>
                    <a class="bt-landing-nav-link" href="#bt-achievements" data-landing-scroll="#bt-achievements">Kiến trúc &amp; Chế độ</a>
                    <a class="bt-landing-nav-link" href="#bt-landing-pricing" data-landing-scroll="#bt-landing-pricing">Bảng giá</a>
                    <a class="bt-landing-nav-link" href="#bt-landing-faq" data-landing-scroll="#bt-landing-faq">Câu hỏi thường gặp</a>
                  </nav>
                  <div class="d-flex align-items-center gap-2 flex-wrap">
                    <button type="button" class="btn btn-icon bt-landing-theme-btn" data-bt-public-theme="1" aria-label="Đổi giao diện sáng tối" title="Đổi giao diện sáng tối">
                      ${kiHtml('night-day', 'fs-3 text-white', 10)}
                    </button>
                    <a href="/sign-in" data-nav="sign-in" class="btn bt-landing-signin-btn fw-bold">Đăng nhập</a>
                    <a href="/sign-up" data-nav="sign-up" class="btn btn-success fw-bold">Đăng ký miễn phí</a>
                  </div>
                </div>
              </div>
            </div>
            <!--end::Landing Header-->

            <!--begin::Landing Hero-->
            <div class="d-flex flex-column flex-center w-100 min-h-350px min-h-lg-450px px-4 py-10 py-lg-16 text-center container">
              <span class="badge bt-landing-hero-badge mb-5 px-4 py-2 fs-7 fw-bold">BRAND ISSUE TRACKING &amp; EVIDENCE-LINKED CRM</span>
              <h1 class="text-white lh-base fw-bolder fs-2x fs-lg-3x mb-6" style="max-width:880px">
                Theo dõi Vấn đề Thương hiệu &amp; Đề xuất Giải pháp
                <span class="bt-landing-hero-accent d-block mt-1">Dựa Trên Bằng Chứng Gốc</span>
              </h1>
              <p class="bt-landing-hero-lead fs-5 fw-semibold mb-8" style="max-width:740px">
                Thiết lập nhận diện thương hiệu, thu gom phản hồi công khai tự động hoặc thủ công từ mạng xã hội, đối chiếu trích dẫn nguyên văn và điều phối hành động khắc phục trên không gian CRM riêng tư.
              </p>
              <div class="d-flex flex-wrap justify-content-center gap-3 mb-10">
                <a href="/sign-up" data-nav="sign-up" class="btn btn-primary btn-lg fw-bold px-7">Bắt đầu miễn phí</a>
                <a href="/sign-in" data-nav="sign-in" class="btn btn-success btn-lg fw-bold px-7">Đăng nhập hệ thống</a>
                <a href="/pricing" data-nav="pricing" class="btn bt-landing-outline-btn btn-lg fw-bold px-6">Xem bảng giá chi tiết</a>
              </div>

              <!--begin::Supported Public Connectors Strip-->
              <div class="d-flex flex-wrap flex-center gap-4 pt-2" aria-label="Các nguồn hội thoại công khai hỗ trợ">
                <div class="bt-landing-source-pill"><img src="/assets/media/svg/brand-logos/youtube-3.svg" class="h-20px" alt="" /><span>YouTube</span></div>
                <div class="bt-landing-source-pill"><img src="/assets/media/svg/brand-logos/facebook-4.svg" class="h-20px" alt="" /><span>Facebook</span></div>
                <div class="bt-landing-source-pill"><img src="${SOURCE_LOGOS.tiktok}" class="h-20px" alt="" /><span>TikTok</span></div>
                <div class="bt-landing-source-pill"><img src="/assets/media/svg/brand-logos/instagram-2-1.svg" class="h-20px" alt="" /><span>Threads</span></div>
                <div class="bt-landing-source-pill"><img src="/assets/media/svg/brand-logos/reddit.svg" class="h-20px" alt="" /><span>Reddit</span></div>
              </div>
              <!--end::Supported Public Connectors Strip-->
            </div>
            <!--end::Landing Hero-->
          </div>

          <!--begin::Curve Bottom-->
          <div class="landing-curve bt-landing-curve-bottom mb-10 mb-lg-16" aria-hidden="true">
            <svg viewBox="15 12 1470 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 11C3.93573 11.3356 7.85984 11.6689 11.7725 12H1488.16C1492.1 11.6689 1496.04 11.3356 1500 11V12H1488.16C913.668 60.3476 586.282 60.6117 11.7725 12H0V11Z" fill="#13263c"></path>
            </svg>
          </div>
          <!--end::Curve Bottom-->
        </div>
        <!--end::Hero Section-->

        <!--begin::How It Works Section (4-Step Golden Flow)-->
        <div class="mb-14 mb-lg-20 z-index-2" id="bt-how-it-works">
          <div class="container">
            <div class="text-center mb-12">
              <span class="badge badge-light-primary fw-bold px-4 py-2 mb-3">QUY TRÌNH KHÉP KÍN</span>
              <h2 class="fs-2hx bt-landing-section-title fw-bolder mb-4">4 Bước Từ Nhận Diện Đến Giải Quyết Vấn Đề</h2>
              <div class="fs-5 bt-landing-muted fw-semibold mx-auto" style="max-width:680px">
                Hỗ trợ song song 2 chế độ giao diện <strong>Người thường</strong> (tinh gọn theo 4 bước chuẩn) và <strong>Chuyên gia</strong> (mở đầy đủ đồ thị 2D/3D, tham số truy xuất &amp; chẩn đoán nguồn).
              </div>
            </div>

            <div class="row w-100 gy-8 mb-12">
              <div class="col-md-6 col-lg-3">
                <div class="card h-100 bt-landing-step-card p-6 text-center">
                  <img src="/assets/media/illustrations/sigma-1/2.png" class="mh-125px mb-6 mx-auto" alt="" />
                  <div class="d-flex flex-center mb-4">
                    <span class="badge badge-circle badge-light-primary fw-bolder p-4 me-3 fs-5">1</span>
                    <h3 class="fs-5 fw-bold mb-0">Nhận diện thương hiệu</h3>
                  </div>
                  <p class="bt-landing-muted mb-0">Thiết lập hồ sơ thương hiệu, sản phẩm hoặc cá nhân cùng từ khóa chính, bí danh và từ khóa loại trừ nhiễu.</p>
                </div>
              </div>
              <div class="col-md-6 col-lg-3">
                <div class="card h-100 bt-landing-step-card p-6 text-center">
                  <img src="/assets/media/illustrations/sigma-1/8.png" class="mh-125px mb-6 mx-auto" alt="" />
                  <div class="d-flex flex-center mb-4">
                    <span class="badge badge-circle badge-light-primary fw-bolder p-4 me-3 fs-5">2</span>
                    <h3 class="fs-5 fw-bold mb-0">Thu gom tự động / thủ công</h3>
                  </div>
                  <p class="bt-landing-muted mb-0">Cài lịch theo dõi định kỳ tự động hoặc nhập URL/từ khóa để thu thập trực tiếp bài đăng và cây bình luận công khai.</p>
                </div>
              </div>
              <div class="col-md-6 col-lg-3">
                <div class="card h-100 bt-landing-step-card p-6 text-center">
                  <img src="/assets/media/illustrations/sigma-1/12.png" class="mh-125px mb-6 mx-auto" alt="" />
                  <div class="d-flex flex-center mb-4">
                    <span class="badge badge-circle badge-light-primary fw-bolder p-4 me-3 fs-5">3</span>
                    <h3 class="fs-5 fw-bold mb-0">Phân tích &amp; Bằng chứng</h3>
                  </div>
                  <p class="bt-landing-muted mb-0">Tổng hợp vấn đề nổi cộm, tách bạch trích dẫn gốc, ý kiến phản biện và đề xuất cải thiện có kiểm chứng nguồn.</p>
                </div>
              </div>
              <div class="col-md-6 col-lg-3">
                <div class="card h-100 bt-landing-step-card p-6 text-center">
                  <img src="/assets/media/illustrations/sigma-1/4.png" class="mh-125px mb-6 mx-auto" alt="" />
                  <div class="d-flex flex-center mb-4">
                    <span class="badge badge-circle badge-light-success fw-bolder p-4 me-3 fs-5">4</span>
                    <h3 class="fs-5 fw-bold mb-0">Xử lý trên CRM riêng tư</h3>
                  </div>
                  <p class="bt-landing-muted mb-0">Chuyển phát hiện thành hồ sơ vấn đề CRM, điều phối trên bảng Kanban, lịch FullCalendar và lưu vết xử lý.</p>
                </div>
              </div>
            </div>

            <!--begin::Product Showcase Card-->
            <div class="card bt-landing-showcase-card overflow-hidden p-6 p-lg-10">
              <div class="row g-8 align-items-center">
                <div class="col-lg-6">
                  <span class="badge badge-light-success fw-bold mb-3">METRONIC DEMO 10 WORKSPACE</span>
                  <h3 class="fs-2 fw-bolder mb-4">Một nền tảng đồng nhất từ Dashboard, Đồ thị bằng chứng đến Kanban CRM</h3>
                  <ul class="list-unstyled d-grid gap-3 mb-6">
                    <li class="d-flex align-items-start gap-3">${kiHtml('check-circle', 'fs-2 text-success flex-shrink-0', 2)}<span><strong>Chế độ Người thường &amp; Chuyên gia:</strong> Chuyển đổi tức thì ngay trên thanh công cụ mà không mất ngữ cảnh làm việc.</span></li>
                    <li class="d-flex align-items-start gap-3">${kiHtml('check-circle', 'fs-2 text-success flex-shrink-0', 2)}<span><strong>Không gian CRM cách ly chủ sở hữu:</strong> Dữ liệu thương hiệu, hồ sơ vấn đề và kế hoạch hành động thuộc riêng tài khoản của bạn.</span></li>
                    <li class="d-flex align-items-start gap-3">${kiHtml('check-circle', 'fs-2 text-success flex-shrink-0', 2)}<span><strong>Đối chiếu nguyên văn:</strong> Mọi nhận định AI luôn đính kèm trích dẫn gốc và liên kết bài viết công khai để kiểm tra chéo.</span></li>
                  </ul>
                  <div class="d-flex flex-wrap gap-3">
                    <a href="/sign-up" data-nav="sign-up" class="btn btn-primary fw-bold">Khởi tạo tài khoản ngay</a>
                    <a href="/sign-in" data-nav="sign-in" class="secondary">Đã có tài khoản · Đăng nhập →</a>
                  </div>
                </div>
                <div class="col-lg-6 text-center">
                  <img src="/assets/media/misc/auth-screens.png" alt="Giao diện Dashboard BrandTracker" class="img-fluid rounded-3 shadow" />
                </div>
              </div>
            </div>
            <!--end::Product Showcase Card-->
          </div>
        </div>
        <!--end::How It Works Section-->

        <!--begin::Curved Octagon Architecture Section (demo10/dist/landing.html)-->
        <div class="mt-sm-n10" id="bt-achievements">
          <div class="landing-curve bt-landing-curve-top" aria-hidden="true">
            <svg viewBox="15 -1 1470 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M1 48C4.93573 47.6644 8.85984 47.3311 12.7725 47H1489.16C1493.1 47.3311 1497.04 47.6644 1501 48V47H1489.16C914.668 -1.34764 587.282 -1.61174 12.7725 47H1V48Z" fill="#13263c"></path>
            </svg>
          </div>
          <div class="pb-12 pt-14 bt-landing-dark-bg">
            <div class="container">
              <div class="text-center mt-4 mb-12">
                <h2 class="fs-2hx text-white fw-bolder mb-4">Tiêu chuẩn Vận hành Minh bạch &amp; An toàn Dữ liệu</h2>
                <div class="fs-5 bt-landing-hero-lead fw-semibold mx-auto" style="max-width:680px">
                  Kiến trúc tập trung vào độ chính xác của bằng chứng công khai, quyền riêng tư của hồ sơ CRM và kiểm soát hạn mức trả trước rõ ràng.
                </div>
              </div>
              <div class="d-flex flex-center">
                <div class="d-flex flex-wrap flex-center justify-content-lg-between mb-6 mx-auto w-xl-900px gap-6">
                  <div class="d-flex flex-column flex-center h-200px w-200px h-lg-225px w-lg-225px p-4 bt-landing-octagon">
                    ${kiHtml('element-11', 'fs-2tx text-white mb-2', 4)}
                    <div class="mb-0 text-center">
                      <div class="fs-lg-2hx fs-2x fw-bolder text-white">4 Bước</div>
                      <span class="bt-landing-hero-lead fw-semibold fs-6">Chu trình xử lý chuẩn</span>
                    </div>
                  </div>
                  <div class="d-flex flex-column flex-center h-200px w-200px h-lg-225px w-lg-225px p-4 bt-landing-octagon">
                    ${kiHtml('setting-3', 'fs-2tx text-white mb-2', 5)}
                    <div class="mb-0 text-center">
                      <div class="fs-lg-2hx fs-2x fw-bolder text-white">2 Chế độ</div>
                      <span class="bt-landing-hero-lead fw-semibold fs-6">Người thường &amp; Chuyên gia</span>
                    </div>
                  </div>
                  <div class="d-flex flex-column flex-center h-200px w-200px h-lg-225px w-lg-225px p-4 bt-landing-octagon">
                    ${kiHtml('shield-tick', 'fs-2tx text-white mb-2', 2)}
                    <div class="mb-0 text-center">
                      <div class="fs-lg-2hx fs-2x fw-bolder text-white">100%</div>
                      <span class="bt-landing-hero-lead fw-semibold fs-6">CRM cách ly chủ sở hữu</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="landing-curve bt-landing-curve-bottom mb-14" aria-hidden="true">
            <svg viewBox="15 12 1470 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 11C3.93573 11.3356 7.85984 11.6689 11.7725 12H1488.16C1492.1 11.6689 1496.04 11.3356 1500 11V12H1488.16C913.668 60.3476 586.282 60.6117 11.7725 12H0V11Z" fill="#13263c"></path>
            </svg>
          </div>
        </div>
        <!--end::Curved Octagon Architecture Section-->

        <!--begin::Landing Pricing Preview-->
        <div class="py-8 mb-14" id="bt-landing-pricing">
          <div class="container">
            <div class="d-flex flex-wrap align-items-end justify-content-between gap-4 mb-10">
              <div>
                <span class="badge badge-light-primary fw-bold mb-2">GÓI DỊCH VỤ TRẢ TRƯỚC</span>
                <h2 class="fs-2hx bt-landing-section-title fw-bolder mb-2">Linh hoạt từ Dùng thử Miễn phí đến Theo dõi Chuyên sâu</h2>
                <p id="bt-landing-pricing-note" class="bt-landing-muted fs-6 mb-0">Gói trả trước theo kỳ, không tự động gia hạn hoặc trừ tiền ngầm.</p>
              </div>
              <a href="/pricing" data-nav="pricing" class="btn btn-primary fw-bold">Mở bảng so sánh chi tiết →</a>
            </div>
            <div class="row g-6 align-items-stretch" id="bt-landing-plans-grid"></div>
          </div>
        </div>
        <!--end::Landing Pricing Preview-->

        <!--begin::FAQ Metronic Accordion + Highlight CTA-->
        <div class="mb-16" id="bt-landing-faq">
          <div class="container">
            <div class="row g-8 align-items-start mb-14">
              <div class="col-lg-5">
                <span class="badge badge-light-info fw-bold mb-3">CÂU HỎI THƯỜNG GẶP</span>
                <h2 class="fs-2 fw-bolder mb-3">Giải đáp nhanh trước khi khởi tạo không gian thương hiệu</h2>
                <p class="bt-landing-muted mb-5">Mọi tài khoản mới đều có hạn mức miễn phí hằng tháng để kiểm tra quy trình thu thập bằng chứng và lập hồ sơ vấn đề CRM.</p>
                <a href="/pricing" data-nav="pricing" class="secondary">Xem chính sách thanh toán &amp; hạn mức →</a>
              </div>
              <div class="col-lg-7">
                <div class="accordion accordion-icon-toggle d-grid gap-3" id="bt_landing_faq_accordion">
                  <div class="card p-5">
                    <details open>
                      <summary class="fs-5 fw-bold cursor-pointer py-1">Dữ liệu thương hiệu và hồ sơ vấn đề CRM có bị chia sẻ chéo không?</summary>
                      <p class="bt-landing-muted mt-3 mb-0">Không. Hồ sơ thương hiệu, vấn đề, hành động và bằng chứng đã ghim trong CRM được ràng buộc khóa ngoại trực tiếp theo từng tài khoản sở hữu; quản trị viên hệ thống cũng không có quyền đọc hộ dữ liệu CRM cá nhân của bạn.</p>
                    </details>
                  </div>
                  <div class="card p-5">
                    <details>
                      <summary class="fs-5 fw-bold cursor-pointer py-1">Sự khác nhau giữa chế độ Người thường và Chuyên gia là gì?</summary>
                      <p class="bt-landing-muted mt-3 mb-0">Chế độ Người thường dẫn dắt gọn theo 4 bước chuẩn (Nhận diện → Thu gom → Phân tích → Xử lý CRM). Khi bật nút Chuyên gia trên thanh Header, toàn bộ bộ lọc nâng cao, đồ thị mạng bằng chứng 2D/3D và chẩn đoán nguồn sẽ mở ra trên cùng dữ liệu.</p>
                    </details>
                  </div>
                  <div class="card p-5">
                    <details>
                      <summary class="fs-5 fw-bold cursor-pointer py-1">Hạn mức lượt nghiên cứu được tính như thế nào?</summary>
                      <p class="bt-landing-muted mt-3 mb-0">Chỉ các thao tác tìm kiếm/tổng hợp mới và thu thập trực tiếp mới tính vào hạn mức. Việc đọc lại lịch sử báo cáo, tra cứu từ khóa trong thư viện Hội thoại hoặc quản lý Kanban/Lịch CRM hoàn toàn không trừ lượt.</p>
                    </details>
                  </div>
                </div>
              </div>
            </div>

            <!--begin::Highlight Linear-Gradient CTA (demo10/dist/landing.html)-->
            <div class="d-flex flex-stack flex-wrap flex-md-nowrap card-rounded shadow p-8 p-lg-12 bt-landing-cta-banner gap-4">
              <div class="my-1">
                <div class="fs-1 fs-lg-2qx fw-bolder text-white mb-2">Bắt đầu bảo vệ uy tín thương hiệu bằng dữ liệu thực tế!</div>
                <div class="fs-6 fs-lg-5 text-white fw-semibold">Đăng ký tài khoản miễn phí trong 30 giây và chuyển ngay vào Dashboard điều hành.</div>
              </div>
              <div class="d-flex flex-wrap gap-3 flex-shrink-0">
                <a href="/sign-up" data-nav="sign-up" class="btn btn-lg bt-landing-cta-white-btn fw-bolder">Tạo tài khoản miễn phí</a>
                <a href="/sign-in" data-nav="sign-in" class="btn btn-lg bt-landing-outline-btn fw-bold">Đăng nhập</a>
              </div>
            </div>
            <!--end::Highlight CTA-->
          </div>
        </div>
        <!--end::FAQ + Highlight CTA-->

        <!--begin::Dark Footer (demo10/dist/landing.html)-->
        <footer class="bt-landing-dark-bg mt-auto py-8">
          <div class="container d-flex flex-column flex-md-row flex-stack gap-4">
            <div class="d-flex align-items-center gap-3">
              <img alt="" src="/brandtracker.svg" class="h-25px" width="25" height="25" />
              <span class="fs-6 fw-semibold bt-landing-hero-lead">© 2026 BrandTracker · Quản trị vấn đề &amp; giải pháp thương hiệu dựa trên bằng chứng.</span>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-4 fw-semibold">
              <a href="/sign-in" data-nav="sign-in" class="bt-landing-nav-link">Đăng nhập</a>
              <a href="/sign-up" data-nav="sign-up" class="bt-landing-nav-link">Đăng ký</a>
              <a href="/pricing" data-nav="pricing" class="bt-landing-nav-link">Bảng giá dịch vụ</a>
            </div>
          </div>
        </footer>
        <!--end::Dark Footer-->
      </div>
    `;

    landingRoot.addEventListener('click', (ev) => {
      const scrollLink = ev.target.closest('[data-landing-scroll]');
      if (scrollLink) {
        ev.preventDefault();
        const target = landingRoot.querySelector(scrollLink.dataset.landingScroll);
        target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        return;
      }
      if (ev.target.closest('[data-bt-public-theme]')) {
        ev.preventDefault();
        toggleThemeFromPublic();
      }
    });
  }

  // --------------------------------------------------------------------------
  // 2B. Corporate Sign-In & Sign-Up (authentication/layouts/corporate/*.html)
  //     + Metronic 8 Signed-In Account Overview
  //     NOTE: #login-form, #register-form, #password-form, #reset-form, #orders-refresh
  //     stay permanently mounted in DOM so business.js event bindings never break!
  // --------------------------------------------------------------------------
  function applyAuthMode(mode) {
    const next = mode === 'signup' ? 'signup' : mode === 'reset' ? 'reset' : 'signin';
    currentAuthMode = next;
    const signInPane = document.getElementById('bt-auth-signin-pane');
    const signUpPane = document.getElementById('bt-auth-signup-pane');
    const resetPane = document.getElementById('bt-auth-reset-pane');
    if (signInPane) signInPane.hidden = next !== 'signin';
    if (signUpPane) signUpPane.hidden = next !== 'signup';
    if (resetPane) resetPane.hidden = next !== 'reset';
    document.querySelectorAll('[data-auth-switch]').forEach((btn) => {
      const active = btn.dataset.authSwitch === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  Object.assign(window, {
    BrandTrackerAuthUi: {
      setMode: applyAuthMode,
      getMode: () => currentAuthMode
    }
  });

  if (accountRoot) {
    accountRoot.innerHTML = `
      <!--begin::Metronic Demo 10 Corporate Authentication Layout (sign-in.html & sign-up.html)-->
      <div id="account-anonymous" class="bt-corporate-auth d-flex flex-column flex-lg-row flex-column-fluid min-vh-100">
        <!--begin::Body (Left 50% Form Column)-->
        <div class="bt-corporate-auth-aside d-flex flex-column flex-lg-row-fluid w-lg-50 p-5 p-lg-10 order-2 order-lg-1">
          <!--begin::Top Navigation & Mode Switch-->
          <div class="w-lg-500px w-100 mx-auto d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
            <a href="/landing" data-nav="landing" class="btn btn-sm btn-light fw-semibold d-inline-flex align-items-center gap-2">
              ${kiHtml('arrow-left', 'fs-4', 2)}
              <span>Trang chủ</span>
            </a>
            <div class="nav bt-auth-mode-pills rounded-pill p-1" role="tablist" aria-label="Chuyển đổi Đăng nhập và Đăng ký">
              <button type="button" class="nav-link rounded-pill px-4 py-2 fw-bold active" role="tab" aria-selected="true" data-auth-switch="signin">Đăng nhập</button>
              <button type="button" class="nav-link rounded-pill px-4 py-2 fw-bold" role="tab" aria-selected="false" data-auth-switch="signup">Đăng ký</button>
            </div>
          </div>
          <!--end::Top Navigation-->

          <!--begin::Form Center Wrapper-->
          <div class="d-flex flex-center flex-column flex-lg-row-fluid">
            <div class="w-lg-500px w-100 p-3 p-lg-8 mx-auto">
              <div id="bt-auth-oauth-banner" hidden></div>
              <div id="bt-auth-invite-banner" hidden></div>

              <!--begin::Corporate Sign-In Pane (corporate/sign-in.html)-->
              <div id="bt-auth-signin-pane">
                <form class="form w-100" id="login-form">
                  <div class="text-center mb-8">
                    <h1 class="bt-auth-heading fw-bolder mb-3">Đăng nhập</h1>
                    <div class="bt-auth-subtitle fw-semibold fs-6">Truy cập không gian quản trị vấn đề thương hiệu BrandTracker</div>
                  </div>

                  <!--begin::OAuth2 Login Options (corporate/sign-in.html)-->
                  <div id="bt-signin-oauth-providers" class="mb-7"></div>
                  <!--end::OAuth2 Login Options-->

                  <div class="separator separator-content my-7">
                    <span class="px-3 text-nowrap bt-auth-subtitle fw-semibold fs-7">Hoặc dùng email công việc</span>
                  </div>

                  <div class="fv-row mb-6">
                    <label class="form-label fw-semibold" for="bt-signin-email">Email</label>
                    <input id="bt-signin-email" type="email" placeholder="you@company.vn" name="email" autocomplete="username" required maxlength="254" class="form-control bg-transparent" />
                  </div>

                  <div class="fv-row mb-4">
                    <label class="form-label fw-semibold" for="bt-signin-password">Mật khẩu</label>
                    <div class="position-relative">
                      <input id="bt-signin-password" type="password" placeholder="Nhập mật khẩu" name="password" autocomplete="current-password" required maxlength="128" class="form-control bg-transparent pe-12" />
                      <button type="button" class="bt-pw-eye-btn" data-pw-toggle="bt-signin-password" aria-label="Hiện hoặc ẩn mật khẩu">
                        ${kiHtml('eye', 'fs-3', 3)}
                      </button>
                    </div>
                  </div>

                  <div class="d-flex flex-stack flex-wrap gap-2 fs-base fw-semibold mb-7">
                    <span class="bt-auth-subtitle fs-7">Phiên bảo mật Cookie HttpOnly</span>
                    <button type="button" class="bt-auth-inline-btn" data-auth-go="reset">Khôi phục mật khẩu bằng mã Admin?</button>
                  </div>

                  <div class="d-grid mb-8">
                    <button type="submit" id="kt_sign_in_submit" class="btn btn-primary fw-bold py-3">Đăng nhập</button>
                  </div>

                  <div class="bt-auth-subtitle text-center fw-semibold fs-6">
                    Chưa có tài khoản BrandTracker?
                    <button type="button" class="bt-auth-inline-btn ms-1" data-auth-go="signup">Đăng ký ngay</button>
                  </div>
                </form>
              </div>
              <!--end::Corporate Sign-In Pane-->

              <!--begin::Corporate Sign-Up Pane (corporate/sign-up.html)-->
              <div id="bt-auth-signup-pane" hidden>
                <form class="form w-100" id="register-form">
                  <div class="text-center mb-8">
                    <h1 class="bt-auth-heading fw-bolder mb-3">Đăng ký tài khoản</h1>
                    <div class="bt-auth-subtitle fw-semibold fs-6">Khởi tạo không gian theo dõi thương hiệu &amp; CRM riêng tư miễn phí</div>
                  </div>

                  <!--begin::OAuth2 Sign-Up Options (corporate/sign-up.html)-->
                  <div id="bt-signup-oauth-providers" class="mb-7"></div>
                  <!--end::OAuth2 Sign-Up Options-->

                  <div class="separator separator-content my-6">
                    <span class="px-3 text-nowrap bt-auth-subtitle fw-semibold fs-7">Hoặc dùng email công việc</span>
                  </div>

                  <div class="fv-row mb-5">
                    <label class="form-label fw-semibold" for="bt-signup-name">Tên của bạn hoặc doanh nghiệp</label>
                    <input id="bt-signup-name" type="text" placeholder="Ví dụ: Nguyễn Minh Anh" name="name" autocomplete="name" required maxlength="120" class="form-control bg-transparent" />
                  </div>

                  <div class="fv-row mb-5">
                    <label class="form-label fw-semibold" for="bt-signup-email">Email làm việc</label>
                    <input id="bt-signup-email" type="email" placeholder="you@company.vn" name="email" autocomplete="email" required maxlength="254" class="form-control bg-transparent" />
                  </div>

                  <div class="fv-row mb-5" id="bt-password-meter">
                    <label class="form-label fw-semibold" for="bt-signup-password">Mật khẩu mới</label>
                    <div class="position-relative mb-3">
                      <input id="bt-signup-password" class="form-control bg-transparent pe-12" type="password" placeholder="Tối thiểu 12 ký tự" name="password" autocomplete="new-password" required minlength="12" maxlength="128" />
                      <button type="button" class="bt-pw-eye-btn" data-pw-toggle="bt-signup-password" aria-label="Hiện hoặc ẩn mật khẩu mới">
                        ${kiHtml('eye', 'fs-3', 3)}
                      </button>
                    </div>
                    <div class="d-flex align-items-center mb-2" aria-hidden="true">
                      <div class="flex-grow-1 bg-secondary rounded h-5px me-2" data-pw-bar="1"></div>
                      <div class="flex-grow-1 bg-secondary rounded h-5px me-2" data-pw-bar="2"></div>
                      <div class="flex-grow-1 bg-secondary rounded h-5px me-2" data-pw-bar="3"></div>
                      <div class="flex-grow-1 bg-secondary rounded h-5px" data-pw-bar="4"></div>
                    </div>
                    <div class="bt-auth-subtitle fs-7" id="bt-signup-pw-hint">Từ 12 ký tự trở lên; nên kết hợp chữ hoa, chữ thường, số và ký hiệu.</div>
                  </div>

                  <div class="fv-row mb-7">
                    <label class="form-label fw-semibold" for="bt-signup-confirm">Nhập lại mật khẩu <span class="bt-auth-subtitle fw-normal">(tùy chọn kiểm tra khớp)</span></label>
                    <input id="bt-signup-confirm" placeholder="Nhập lại mật khẩu để đối chiếu" type="password" autocomplete="new-password" maxlength="128" class="form-control bg-transparent" />
                  </div>

                  <div class="d-grid mb-8">
                    <button type="submit" id="kt_sign_up_submit" class="btn btn-primary fw-bold py-3">Tạo tài khoản</button>
                  </div>

                  <div class="bt-auth-subtitle text-center fw-semibold fs-6">
                    Đã có tài khoản?
                    <button type="button" class="bt-auth-inline-btn ms-1" data-auth-go="signin">Đăng nhập</button>
                  </div>
                </form>
              </div>
              <!--end::Corporate Sign-Up Pane-->

              <!--begin::Corporate Admin Recovery Token Reset Pane-->
              <div id="bt-auth-reset-pane" hidden>
                <form class="form w-100" id="reset-form">
                  <div class="text-center mb-7">
                    <h1 class="bt-auth-heading fw-bolder mb-2">Khôi phục mật khẩu</h1>
                    <div class="bt-auth-subtitle fw-semibold fs-6">Liên hệ quản trị viên để xác minh tài khoản và nhận mã khôi phục có hiệu lực 30 phút.</div>
                  </div>

                  <div class="fv-row mb-5">
                    <label class="form-label fw-semibold" for="bt-reset-email">Email tài khoản</label>
                    <input id="bt-reset-email" name="email" type="email" required autocomplete="username" placeholder="you@company.vn" class="form-control bg-transparent" />
                  </div>

                  <div class="fv-row mb-5">
                    <label class="form-label fw-semibold" for="bt-reset-token">Mã khôi phục (64 ký tự)</label>
                    <input id="bt-reset-token" name="token" type="password" required minlength="64" maxlength="64" autocomplete="one-time-code" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Dán mã 64 ký tự từ quản trị viên" class="form-control bg-transparent" />
                  </div>

                  <div class="fv-row mb-7">
                    <label class="form-label fw-semibold" for="bt-reset-newpw">Mật khẩu mới</label>
                    <input id="bt-reset-newpw" name="newPassword" type="password" required minlength="12" maxlength="128" autocomplete="new-password" placeholder="Tối thiểu 12 ký tự" class="form-control bg-transparent" />
                  </div>

                  <div class="d-grid mb-6">
                    <button type="submit" class="btn btn-primary fw-bold py-3">Đặt lại mật khẩu</button>
                  </div>

                  <div class="text-center">
                    <button type="button" class="bt-auth-inline-btn" data-auth-go="signin">← Quay lại màn hình Đăng nhập</button>
                  </div>
                </form>
              </div>
              <!--end::Corporate Reset Pane-->

            </div>
          </div>
          <!--end::Form Center Wrapper-->

          <!--begin::Corporate Footer (corporate/sign-in.html)-->
          <div class="w-lg-500px w-100 d-flex flex-stack flex-wrap gap-3 px-2 mx-auto mt-6 pt-4 border-top">
            <div class="d-flex align-items-center gap-2">
              <span class="d-inline-flex align-items-center gap-2 px-3 py-2 rounded bt-auth-lang-chip">
                <img class="w-20px h-20px rounded-1" src="/assets/media/flags/vietnam.svg" alt="" />
                <span class="fw-semibold fs-7">Tiếng Việt</span>
              </span>
              <button type="button" class="btn btn-sm btn-light" data-bt-public-theme="1" aria-label="Đổi giao diện sáng tối">Sáng / Tối</button>
            </div>
            <div class="d-flex flex-wrap fw-semibold fs-6 gap-3">
              <a href="/landing" data-nav="landing" class="bt-auth-footer-link">Trang chủ</a>
              <a href="/pricing" data-nav="pricing" class="bt-auth-footer-link">Bảng giá</a>
            </div>
          </div>
          <!--end::Corporate Footer-->
        </div>
        <!--end::Body-->

        <!--begin::Aside (Right 50% Visual Panel from corporate/sign-in.html)-->
        <div class="bt-d10-auth-hero d-flex flex-lg-row-fluid w-lg-50 bgi-size-cover bgi-position-center order-1 order-lg-2">
          <div class="d-flex flex-column flex-center py-7 py-lg-15 px-5 px-md-12 w-100">
            <a href="/landing" data-nav="landing" class="mb-4 mb-lg-10 d-inline-flex align-items-center gap-3 text-decoration-none">
              <img alt="" src="/brandtracker.svg" class="h-40px h-lg-50px" width="45" height="45" />
              <span class="text-white fw-bolder fs-2">BrandTracker</span>
            </a>

            <img class="d-none d-lg-block mx-auto w-275px w-md-50 w-xl-450px mb-8 mb-lg-12 rounded-3 shadow-lg" src="/assets/media/misc/auth-screens.png" alt="" />

            <h2 class="d-none d-lg-block text-white fs-2qx fw-bolder text-center mb-5" style="max-width:540px">
              Nhận diện Vấn đề Thương hiệu &amp; Hành động Dựa Trên Bằng Chứng
            </h2>

            <div class="d-none d-lg-block bt-auth-hero-copy fs-6 text-center" style="max-width:520px">
              Thu gom hội thoại công khai tự động hoặc thủ công, đối chiếu nguyên văn trích dẫn gốc và điều phối kế hoạch xử lý trên không gian CRM riêng tư.
            </div>
          </div>
        </div>
        <!--end::Aside-->
      </div>
      <!--end::Corporate Authentication Layout-->

      <!--begin::Signed-In Account Workspace (demo10/dist/account/overview.html + account/settings.html)-->
      <div id="account-signed-in" class="d-grid gap-4 mb-5" hidden>
        <div id="bt-signed-oauth-banner" hidden></div>
        <div id="bt-signed-invite-banner" hidden></div>
        <!--begin::Navbar Card (Compact Account Hero + 4 Consolidated Tabs: Tổng quan · Đội ngũ & Phân quyền · Gói & Đơn hàng · Cài đặt)-->
        <div class="card mb-0 bt-focal-primary-card" id="account-summary"></div>
        <!--end::Navbar Card-->

        <!--begin::Overview Main Grid (2-Column Above-the-Fold at 1440x1000)-->
        <div class="row g-4" data-acct-pane="overview">
          <div class="col-xl-7 d-grid gap-4 align-content-start">
            <div class="card card-flush mb-0" id="kt_profile_details_view"></div>
          </div>
          <div class="col-xl-5 d-grid gap-4 align-content-start">
            <div class="card card-flush h-100">
              <div class="card-header py-4 px-6 d-flex align-items-center justify-content-between gap-2 border-bottom">
                <div class="d-flex align-items-center gap-3">
                  <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                    <span class="symbol-label bg-light-primary text-primary">${kiHtml('rocket', 'fs-4 text-primary', 2)}</span>
                  </span>
                  <h3 class="fs-5 fw-bold mb-0">Lối tắt điều hành &amp; quyền lợi</h3>
                </div>
                <span class="badge badge-light-success fw-bold">0 Token khi tra cứu</span>
              </div>
              <div class="card-body p-6 d-flex flex-column justify-content-between gap-4">
                <div class="d-flex align-items-center gap-4">
                  <img src="/assets/media/svg/illustrations/easy/1.svg" class="w-90px flex-shrink-0 theme-light-show" alt="" />
                  <img src="/assets/media/svg/illustrations/easy/1-dark.svg" class="w-90px flex-shrink-0 theme-dark-show" alt="" />
                  <div>
                    <h4 class="fs-6 fw-bolder mb-1">Kho bằng chứng &amp; Kanban CRM riêng tư</h4>
                    <p class="text-muted fs-7 mb-0">Xem lại báo cáo cache, lọc từ khóa Hội thoại và cập nhật tiến độ xử lý vấn đề trên CRM hoàn toàn không trừ lượt nghiên cứu.</p>
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-2 pt-2 border-top">
                  <a class="btn btn-sm btn-primary fw-bold" href="/dashboard" data-nav="dashboard">Dashboard</a>
                  <a class="btn btn-sm btn-light fw-bold secondary" href="/brands" data-nav="brands">Danh bạ thương hiệu</a>
                  <a class="btn btn-sm btn-light fw-bold secondary" href="/crm" data-nav="crm">Bảng Kanban CRM</a>
                </div>
              </div>
            </div>
          </div>
        </div>
        <!--end::Overview Main Grid-->

        <!--begin::Consolidated Settings Workspace (Team RBAC + Advanced Config + Connected OAuth Accounts + Email + Security + Billing/Orders)-->
        <div class="row g-4" id="bt-acct-consolidated-grid">
          <!-- 0. Team Members, Seats, Shared Quota & Granular RBAC (Tab: Đội ngũ & Phân quyền) -->
          <div class="col-12" data-acct-pane="team" id="bt-team-col" hidden>
            <div id="bt-account-team-hub"></div>
          </div>

          <!-- 0B. Connected OAuth Accounts (Google & GitHub — Visible on Overview & Settings) -->
          <div class="col-12" data-acct-pane="overview,settings" id="bt-connected-accounts-col">
            <div class="card card-flush" id="bt-connected-accounts-card"></div>
          </div>

          <!-- 1. Advanced Workspace & Experience Preferences (Tab: Cài đặt) -->
          <div class="col-xl-7" data-acct-pane="settings" hidden>
            <div class="card card-flush h-100" id="bt-account-advanced-config"></div>
          </div>

          <!-- 2. Sign-in Method, Security & Password (Tab: Cài đặt) -->
          <div class="col-xl-5" data-acct-pane="settings" hidden>
            <div class="card card-flush h-100" id="bt-security-card">
              <div class="card-header py-4 px-6 border-bottom d-flex align-items-center justify-content-between gap-2">
                <div class="d-flex align-items-center gap-3">
                  <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                    <span class="symbol-label bg-light-warning text-warning">${kiHtml('shield-tick', 'fs-3 text-warning', 2)}</span>
                  </span>
                  <div>
                    <h3 class="fs-5 fw-bold mb-0">Bảo mật &amp; Mật khẩu</h3>
                  </div>
                </div>
                <span class="badge badge-light-success fw-bold">Phiên an toàn</span>
              </div>
              <div class="card-body p-6 d-grid gap-4 align-content-start">
                <div class="row g-2">
                  <div class="col-4">
                    <div class="border border-dashed rounded p-2 text-center h-100">
                      <span class="fs-8 fw-bolder text-success d-block">HttpOnly</span>
                      <span class="fs-8 text-muted">Cookie bảo mật</span>
                    </div>
                  </div>
                  <div class="col-4">
                    <div class="border border-dashed rounded p-2 text-center h-100">
                      <span class="fs-8 fw-bolder text-primary d-block">CSRF Token</span>
                      <span class="fs-8 text-muted">Chống giả mạo</span>
                    </div>
                  </div>
                  <div class="col-4">
                    <div class="border border-dashed rounded p-2 text-center h-100">
                      <span class="fs-8 fw-bolder text-info d-block">≥ 12 ký tự</span>
                      <span class="fs-8 text-muted">Chuẩn mật khẩu</span>
                    </div>
                  </div>
                </div>
                <form id="password-form" autocomplete="off" class="d-grid gap-3">
                  <input type="text" name="username" autocomplete="username" tabindex="-1" aria-hidden="true" readonly class="visually-hidden" value="" />
                  <div class="row g-3">
                    <label class="col-md-6 fw-semibold fs-7">Mật khẩu hiện tại
                      <input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128" placeholder="Nhập mật khẩu đang dùng" class="form-control form-control-sm form-control-solid mt-1" />
                    </label>
                    <label class="col-md-6 fw-semibold fs-7">Mật khẩu mới (≥ 12 ký tự)
                      <input name="newPassword" id="bt-acct-new-pw" type="password" autocomplete="new-password" required minlength="12" maxlength="128" placeholder="Tối thiểu 12 ký tự" class="form-control form-control-sm form-control-solid mt-1" />
                    </label>
                  </div>
                  <div class="d-flex align-items-center gap-1" aria-hidden="true" id="bt-acct-pw-bars">
                    <div class="flex-grow-1 bg-secondary rounded h-4px" data-acct-pw-bar="1"></div>
                    <div class="flex-grow-1 bg-secondary rounded h-4px" data-acct-pw-bar="2"></div>
                    <div class="flex-grow-1 bg-secondary rounded h-4px" data-acct-pw-bar="3"></div>
                    <div class="flex-grow-1 bg-secondary rounded h-4px" data-acct-pw-bar="4"></div>
                  </div>
                  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1">
                    <span class="text-muted fs-8">Đổi mật khẩu sẽ tự đăng xuất các phiên cũ.</span>
                    <button type="submit" class="btn btn-sm btn-primary fw-bold">Cập nhật mật khẩu</button>
                  </div>
                </form>
              </div>
            </div>
          </div>

          <!-- 3. Email Notifications & OTP Verification (Visible on Overview collapsed & Settings expanded) -->
          <div class="col-xl-7" data-acct-pane="overview,settings" id="bt-email-col">
            <div class="card card-flush h-100" id="bt-email-preferences-card" hidden>
              <div class="card-header py-4 px-6 border-bottom d-flex align-items-center justify-content-between gap-2 flex-wrap">
                <div class="d-flex align-items-center gap-3">
                  <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                    <span class="symbol-label bg-light-info text-info">${kiHtml('sms', 'fs-3 text-info', 2)}</span>
                  </span>
                  <div>
                    <h3 class="fs-5 fw-bold mb-0">Thông báo Email &amp; Bản tin định kỳ</h3>
                  </div>
                </div>
                <span class="badge badge-light-primary fw-bold">08:00 hằng ngày</span>
              </div>
              <div class="card-body p-6">
                <details id="email-preferences">
                  <summary class="fw-bold fs-6 cursor-pointer py-2 px-4 rounded border border-dashed d-flex align-items-center justify-content-between">
                    <span>Cấu hình kênh nhận thông báo &amp; xác minh địa chỉ email</span>
                    <span class="badge badge-light fw-semibold">Mở cài đặt</span>
                  </summary>
                  <div id="bt-email-preferences-mount" class="pt-4"></div>
                </details>
              </div>
            </div>
          </div>

          <!-- 4. Subscription Quota Breakdown (Visible on Billing & Overview when entitlement exists) -->
          <div class="col-xl-6" data-acct-pane="billing" id="bt-sub-col" hidden>
            <section id="subscription-summary" class="h-100" aria-label="Gói và lượt sử dụng" hidden></section>
          </div>

          <!-- 5. Prepaid Orders & Statements (Merged into Billing & Settings) -->
          <div class="col-xl-5" data-acct-pane="overview,billing,settings" id="bt-orders-col">
            <div class="card card-flush h-100" id="bt-orders-card">
              <div class="card-header py-4 px-6 border-bottom d-flex align-items-center justify-content-between gap-2 flex-wrap">
                <div class="d-flex align-items-center gap-3">
                  <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                    <span class="symbol-label bg-light-success text-success">${kiHtml('wallet', 'fs-3 text-success', 4)}</span>
                  </span>
                  <div>
                    <h3 class="fs-5 fw-bold mb-0">Đơn hàng trả trước &amp; Sao kê</h3>
                  </div>
                </div>
                <button type="button" class="secondary bt-compact-btn bt-icon-action-btn" id="orders-refresh" aria-label="Cập nhật đơn hàng" title="Cập nhật đơn hàng">${kiHtml('arrows-circle', 'fs-4', 2)}</button>
              </div>
              <div class="card-body p-6 d-grid gap-3 align-content-start">
                <div id="bt-orders-summary-strip" class="d-grid gap-2" style="grid-template-columns: repeat(3, minmax(0, 1fr));"></div>
                <ul id="my-orders" class="list-unstyled m-0 d-grid gap-2 bt-acct-orders-scroll"></ul>
              </div>
            </div>
          </div>
        </div>
        <!--end::Consolidated Settings Workspace-->
      </div>
      <!--end::Signed-In Account Workspace-->
    `;

    // Interactive handlers for Corporate Auth panes, password visibility & 4-bar strength meter
    accountRoot.addEventListener('click', (ev) => {
      const modeBtn = ev.target.closest('[data-auth-switch],[data-auth-go]');
      if (modeBtn) {
        ev.preventDefault();
        const targetMode = modeBtn.dataset.authSwitch || modeBtn.dataset.authGo;
        applyAuthMode(targetMode);
        if (location.protocol !== 'file:' && !window.businessSession?.user) {
          const targetPath = targetMode === 'signup' ? '/sign-up' : '/sign-in';
          if (targetMode !== 'reset' && location.pathname !== targetPath) {
            history.replaceState({ route: 'account', path: targetPath }, '', targetPath);
          }
        }
        return;
      }
      const eyeBtn = ev.target.closest('[data-pw-toggle]');
      if (eyeBtn) {
        ev.preventDefault();
        const inp = document.getElementById(eyeBtn.dataset.pwToggle);
        if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
        return;
      }
      if (ev.target.closest('[data-bt-public-theme]')) {
        ev.preventDefault();
        toggleThemeFromPublic();
      }
    });

    const signUpPw = document.getElementById('bt-signup-password');
    const signUpConfirm = document.getElementById('bt-signup-confirm');
    const updatePwMeter = () => {
      if (!signUpPw) return;
      const val = signUpPw.value || '';
      let score = 0;
      if (val.length >= 12) score++;
      if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
      if (/\d/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val) || val.length >= 16) score++;
      accountRoot.querySelectorAll('[data-pw-bar]').forEach((bar) => {
        const idx = Number(bar.dataset.pwBar);
        const active = val.length > 0 && idx <= Math.max(1, score);
        bar.classList.toggle('bg-success', active);
        bar.classList.toggle('bg-secondary', !active);
      });
      if (signUpConfirm && signUpConfirm.value) {
        signUpConfirm.setCustomValidity(signUpConfirm.value === val ? '' : 'Mật khẩu nhập lại chưa khớp.');
      } else if (signUpConfirm) {
        signUpConfirm.setCustomValidity('');
      }
    };
    signUpPw?.addEventListener('input', updatePwMeter);
    signUpConfirm?.addEventListener('input', updatePwMeter);
    renderAuthOAuthButtons();
    renderOAuthNoticeBanners();
  }

  // --------------------------------------------------------------------------
  // 2C. Metronic Demo 10 Pricing Table (template-dashboard/demo10/dist/pages/pricing/table.html)
  // --------------------------------------------------------------------------
  if (pricingRoot) {
    pricingRoot.innerHTML = `
      <div id="bt-pricing-guest-banner" class="card card-flush mb-5" hidden>
        <div class="card-body py-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="d-flex align-items-center gap-3">
            <img src="/brandtracker.svg" width="32" height="32" alt="" />
            <div>
              <strong class="d-block">BrandTracker · Bảng giá</strong>
              <span class="text-muted fs-7">Dùng miễn phí mỗi tháng hoặc nâng cấp theo kỳ.</span>
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <a href="/landing" data-nav="landing" class="secondary">← Trang chủ</a>
            <a href="/sign-in" data-nav="sign-in" class="secondary">Đăng nhập</a>
            <a href="/sign-up" data-nav="sign-up" class="btn btn-primary fw-bold">Đăng ký miễn phí</a>
          </div>
        </div>
      </div>

      <!--begin::Pricing Table Card (pages/pricing/table.html)-->
      <div class="card card-flush mb-6">
        <div class="card-body pt-8 pb-8 px-5 px-lg-10">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-4 mb-7">
            <div>
              <span class="badge badge-light-primary fw-bold mb-2">BẢNG GIÁ</span>
              <h2 class="fs-2 fw-bolder mb-1">Chọn gói dịch vụ</h2>
              <span id="pricing-note" class="text-muted fw-semibold d-block"></span>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-3">
              <div class="nav bt-pricing-cycle-pill rounded-pill px-3 py-2 align-items-center" aria-label="Phương thức thanh toán">
                <span class="badge badge-primary rounded-pill px-3 py-2 me-2">Trả trước</span>
                <span class="bt-pricing-cycle-note fw-semibold fs-7">Không tự gia hạn</span>
                <span id="bt-pricing-cycle-info-host" class="d-inline-flex align-items-center pe-1"></span>
              </div>
              <a href="/billing" data-nav="billing" class="secondary">Hóa đơn &amp; Lịch sử →</a>
            </div>
          </div>

          <!--begin::Table container (#plans mounts table#kt_pricing_matrix)-->
          <div id="plans" class="table-responsive"></div>
          <!--end::Table container-->
        </div>
      </div>
      <!--end::Pricing Table Card-->

      <div id="checkout-detail" hidden></div>

      <!--begin::Support Center FAQ Card (template-dashboard/demo10/dist/apps/support-center/faq.html)-->
      <div class="card card-flush bt-support-faq-card">
        <div class="card-body p-6 p-lg-12">
          <div class="mb-9">
            <h2 class="fs-2x fw-bolder mb-3" style="color:var(--bt-d10-text)">Câu hỏi thường gặp</h2>
            <p class="fw-semibold fs-5 text-muted mb-0">Giải đáp rõ ràng về cách tính lượt nghiên cứu, thanh toán trả trước VietQR / VNPay, hóa đơn điện tử và quyền cộng tác đội ngũ.</p>
          </div>

          <div class="row g-8 g-lg-12">
            <!-- Left Col: Plans & Quota (CMS-synced items 1..3) -->
            <div class="col-md-6">
              <h3 class="fs-3 fw-bold mb-4 bt-support-faq-group-title">Gói dịch vụ &amp; Hạn mức</h3>
              <div class="bt-support-faq-list">
                <details class="bt-pricing-faq-item bt-support-faq-item" open>
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Một lượt nghiên cứu được tính thế nào?</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Hạn mức dùng chung cho tìm vấn đề, tạo câu trả lời tổng hợp và tìm trực tiếp. Câu trả lời lấy lại từ cache, đọc lịch sử, quản lý CRM và tìm từ khóa trong Hội thoại không trừ lượt.</p>
                  </div>
                </details>

                <details class="bt-pricing-faq-item bt-support-faq-item">
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Thời hạn và mua nối tiếp kỳ hoạt động ra sao?</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Kỳ trả phí bắt đầu ngay khi đơn được xác nhận thanh toán. Mua lại cùng gói sẽ xếp lịch nối tiếp kỳ hiện tại mà không tự động trừ tiền thẻ hay tài khoản ngân hàng.</p>
                  </div>
                </details>

                <details class="bt-pricing-faq-item bt-support-faq-item">
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Mã ưu đãi và đối soát SePay / VNPay</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Nhập mã ưu đãi ở bước kiểm tra giá để xem rõ giá gốc, mức giảm và số tiền thanh toán cuối cùng trước khi tạo mã VietQR hoặc chuyển sang cổng VNPay.</p>
                  </div>
                </details>
              </div>
            </div>

            <!-- Right Col: Payments, Invoices & Team Seats -->
            <div class="col-md-6">
              <h3 class="fs-3 fw-bold mb-4 bt-support-faq-group-title">Thanh toán, Hóa đơn &amp; Đội ngũ</h3>
              <div class="bt-support-faq-list">
                <details class="bt-support-faq-item" open>
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Sau khi chuyển khoản bao lâu thì gói được kích hoạt?</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Hệ thống đối soát tự động qua SePay VietQR và VNPay trong vài giây. Chỉ cần giữ nguyên mã nội dung chuyển khoản của đơn hàng, quyền sử dụng sẽ mở ngay mà không cần gửi ảnh chụp biên lai.</p>
                  </div>
                </details>

                <details class="bt-support-faq-item">
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Tôi xem lại lịch sử giao dịch và in hóa đơn ở đâu?</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Mọi đơn hàng đã thanh toán hoặc đang chờ đều được lưu tại trang <a href="/billing" data-nav="billing" class="fw-bold text-decoration-none">Thanh toán &amp; Hóa đơn</a>, hỗ trợ xem chi tiết từng kỳ và in trực tiếp bản lưu PDF.</p>
                  </div>
                </details>

                <details class="bt-support-faq-item">
                  <summary class="bt-support-faq-summary">
                    <span class="bt-support-faq-icon" aria-hidden="true">
                      ${kiHtml('minus-square', 'bt-faq-ic-open text-primary fs-1', 2)}
                      ${kiHtml('plus-square', 'bt-faq-ic-closed fs-1', 3)}
                    </span>
                    <span class="bt-support-faq-q">Gói Doanh nghiệp có thể mua thêm ghế thành viên không?</span>
                  </summary>
                  <div class="bt-support-faq-body">
                    <p class="bt-support-faq-a mb-0">Có. Chủ không gian làm việc có thể mua bổ sung ghế lẻ trả trước tính theo số ngày còn lại của kỳ hiện tại và phân quyền chi tiết cho từng thành viên theo vai trò.</p>
                  </div>
                </details>
              </div>
            </div>
          </div>
        </div>
      </div>
      <!--end::Support Center FAQ Card-->
    `;
    const cycleInfoHost = document.getElementById('bt-pricing-cycle-info-host');
    if (cycleInfoHost && window.btMetronicPopover) {
      cycleInfoHost.appendChild(
        window.btMetronicPopover(
          'Thanh toán một lần theo từng kỳ, hệ thống không tự động trừ tiền thẻ hay tự gia hạn khi hết hạn.',
          'bottom',
          { ariaLabel: 'Giải thích thanh toán trả trước' }
        )
      );
    }
  }

  // Email Preferences interactive mount inside #email-preferences
  function mountEmailPreferences(owner) {
    const mount = document.getElementById('bt-email-preferences-mount');
    if (!mount) return;
    const client = window.BrandTrackerAccountNotifications;
    if (!client) {
      mount.innerHTML = `<div class="alert alert-danger mb-0" role="alert">Chưa kết nối được tùy chọn email. Hãy tải lại trang.</div>`;
      return;
    }
    mount.innerHTML = `<p role="status" class="text-muted mb-0">Đang tải tùy chọn email…</p>`;

    client.preferences().then((prefs) => {
      if (window.businessSession?.user?.id !== owner) return;
      renderEmailPrefsView(mount, owner, client, prefs, '', '');
    }).catch((err) => {
      if (window.businessSession?.user?.id !== owner) return;
      mount.replaceChildren();
      const alertNode = el('div', 'alert alert-danger mb-2', err?.message || 'Chưa cập nhật được thông báo email.');
      alertNode.setAttribute('role', 'alert');
      const retry = el('button', 'secondary', 'Thử lại');
      retry.type = 'button';
      retry.onclick = () => mountEmailPreferences(owner);
      mount.append(alertNode, retry);
    });
  }

  function renderEmailPrefsView(mount, owner, client, prefs, noticeMsg, errorMsg, historyRows = null) {
    mount.replaceChildren();
    const wrap = el('div', 'd-grid gap-3');
    const info = el('div', 'd-grid gap-1');
    info.append(
      el('strong', 'text-break', prefs.email),
      el('span', 'text-muted', prefs.available ? 'Dịch vụ email đã cấu hình.' : 'Server chưa cấu hình gửi email. Email chỉ được gửi khi dịch vụ sẵn sàng.')
    );
    if (prefs.verified) info.appendChild(el('span', 'badge badge-light-success w-fit', '✓ Email đã xác minh'));
    wrap.appendChild(info);

    if (!prefs.verified) {
      const verifyBox = el('div', 'p-4 rounded border d-grid gap-3');
      verifyBox.appendChild(el('p', 'mb-0', 'Xác minh địa chỉ để chọn thông báo bạn muốn nhận.'));
      const sendBtn = el('button', 'secondary', 'Gửi mã xác minh');
      sendBtn.type = 'button';
      sendBtn.disabled = !prefs.available;
      sendBtn.onclick = async () => {
        sendBtn.disabled = true;
        try {
          await client.requestCode();
          if (window.businessSession?.user?.id === owner) {
            renderEmailPrefsView(mount, owner, client, prefs, 'Đã xếp email vào hàng đợi. Mã có hiệu lực 20 phút; chờ 2 phút trước khi yêu cầu mã mới.', '', historyRows);
          }
        } catch (e) {
          if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, '', e?.message || 'Lỗi gửi mã', historyRows);
        }
      };
      const vForm = el('form', 'd-flex flex-wrap align-items-end gap-2');
      const codeLbl = el('label', 'fw-semibold', 'Mã xác minh');
      const codeInput = el('input', 'form-control form-control-solid mt-1');
      codeInput.name = 'code';
      codeInput.inputMode = 'numeric';
      codeInput.pattern = '[0-9]{6}';
      codeInput.maxLength = 6;
      codeInput.required = true;
      codeLbl.appendChild(codeInput);
      const vSub = el('button', 'btn btn-primary', 'Xác minh');
      vSub.type = 'submit';
      vForm.append(codeLbl, vSub);
      vForm.onsubmit = async (ev) => {
        ev.preventDefault();
        vSub.disabled = true;
        try {
          await client.verifyCode(codeInput.value);
          const fresh = await client.preferences();
          if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, fresh, 'Đã xác minh email.', '', historyRows);
        } catch (e) {
          if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, '', e?.message || 'Mã chưa hợp lệ.', historyRows);
        }
      };
      verifyBox.append(sendBtn, vForm);
      wrap.appendChild(verifyBox);
    }

    const prefForm = el('form', 'd-grid gap-2');
    const choices = [
      ['billing', 'Thanh toán, sắp hết gói và hạn mức'],
      ['research', 'Kết quả nghiên cứu và tìm trực tiếp'],
      ...(prefs.canReceiveCollection ? [['collectionDigest', 'Bản tin thu thập hằng ngày · 08:00 giờ Việt Nam']] : [])
    ];
    const checks: Record<string, any> = {};
    for (const [name, label] of choices) {
      const lbl = el('label', 'd-flex align-items-center gap-2 py-1');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = !!prefs[name];
      cb.disabled = !prefs.verified;
      checks[name] = cb;
      lbl.append(cb, el('span', null, label));
      prefForm.appendChild(lbl);
    }
    const saveBtn = el('button', 'btn btn-primary', 'Lưu tùy chọn');
    saveBtn.type = 'submit';
    saveBtn.disabled = !prefs.verified;
    saveBtn.style.width = 'fit-content';
    prefForm.appendChild(saveBtn);
    prefForm.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!prefs.verified) return;
      saveBtn.disabled = true;
      try {
        const nextChoices = {
          billing: !!checks.billing?.checked,
          research: !!checks.research?.checked,
          collectionDigest: !!(prefs.canReceiveCollection && checks.collectionDigest?.checked)
        };
        await client.save(nextChoices);
        Object.assign(prefs, nextChoices);
        if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, 'Đã lưu tùy chọn nhận email.', '', historyRows);
      } catch (e) {
        if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, '', e?.message || 'Chưa lưu được tùy chọn.', historyRows);
      }
    };
    wrap.appendChild(prefForm);

    const histBtn = el('button', 'secondary', 'Lịch sử email');
    histBtn.type = 'button';
    histBtn.style.width = 'fit-content';
    histBtn.onclick = async () => {
      histBtn.disabled = true;
      try {
        const rows = await client.history();
        if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, noticeMsg, '', rows);
      } catch (e) {
        if (window.businessSession?.user?.id === owner) renderEmailPrefsView(mount, owner, client, prefs, '', e?.message || 'Chưa tải được lịch sử email.', historyRows);
      }
    };
    wrap.appendChild(histBtn);

    if (historyRows) {
      if (!historyRows.length) wrap.appendChild(el('p', 'text-muted mb-0', 'Chưa có email.'));
      else {
        const ul = el('ul', 'list-unstyled m-0 d-grid gap-2');
        for (const r of historyRows) {
          const li = el('li', 'p-3 rounded border text-break');
          li.append(el('strong', 'd-block', r.subject), el('p', 'text-muted mb-0', r.detail));
          ul.appendChild(li);
        }
        wrap.appendChild(ul);
      }
    }

    if (noticeMsg) {
      const n = el('p', 'fw-semibold mb-0', noticeMsg);
      n.setAttribute('role', 'status');
      wrap.appendChild(n);
    }
    if (errorMsg) {
      const eNode = el('div', 'alert alert-danger mb-0', errorMsg);
      eNode.setAttribute('role', 'alert');
      wrap.appendChild(eNode);
    }
    mount.appendChild(wrap);
  }

  document.getElementById('email-preferences')?.addEventListener('toggle', (ev) => {
    if (ev.currentTarget.open && acctState.profile?.id) {
      mountEmailPreferences(acctState.profile.id);
    }
  });

  let activeAccountTab = 'overview';
  let loadedWorkspaceForOwner = null;
  let cachedWorkspace = null;

  const acctNewPw = document.getElementById('bt-acct-new-pw');
  acctNewPw?.addEventListener('input', () => {
    const val = acctNewPw.value || '';
    let score = 0;
    if (val.length >= 12) score++;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^A-Za-z0-9]/.test(val) || val.length >= 16) score++;
    document.querySelectorAll('[data-acct-pw-bar]').forEach((bar) => {
      const idx = Number(bar.dataset.acctPwBar);
      const on = val.length > 0 && idx <= Math.max(1, score);
      bar.classList.toggle('bg-success', on);
      bar.classList.toggle('bg-secondary', !on);
    });
  });

  function renderAdvancedSettingsCard(ownerId) {
    const host = document.getElementById('bt-account-advanced-config');
    if (!host || !ownerId) return;
    host.replaceChildren();

    const head = el('div', 'card-header py-4 px-6 border-bottom d-flex align-items-center justify-content-between gap-2 flex-wrap');
    const headLeft = el('div', 'd-flex align-items-center gap-3');
    const sym = el('span', 'symbol symbol-35px flex-shrink-0');
    sym.setAttribute('aria-hidden', 'true');
    sym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${kiHtml('setting-2', 'fs-3 text-primary', 2)}</span>`;
    headLeft.append(sym, el('h3', 'fs-5 fw-bold mb-0', 'Cấu hình Không gian &amp; Tùy chọn nâng cao'.replace('&amp;', '&')));
    head.append(headLeft, el('span', 'badge badge-light-primary fw-bold', 'Cá nhân hóa'));

    const body = el('div', 'card-body p-6 d-grid gap-4 align-content-start');

    // A. SQL-Persisted Workspace Name (GET/PUT /api/account/workspaces)
    const wsBox = el('div', 'p-4 rounded border border-dashed d-grid gap-2 bt-acct-subwell');
    const wsTop = el('div', 'd-flex flex-wrap align-items-center justify-content-between gap-2');
    wsTop.append(
      el('strong', 'fs-6 fw-bold', 'Tên Không gian làm việc (SQL Workspace)'),
      el('span', 'badge badge-light fw-semibold', cachedWorkspace?.role === 'Owner' ? 'Chủ sở hữu (Owner)' : (cachedWorkspace?.role || 'Cá nhân'))
    );
    const wsForm = el('form', 'd-flex flex-wrap align-items-center gap-2');
    const wsInput = el('input', 'form-control form-control-sm form-control-solid flex-grow-1');
    wsInput.id = 'bt-workspace-name-input';
    wsInput.maxLength = 120;
    wsInput.placeholder = 'Ví dụ: Phòng Thương hiệu & Truyền thông…';
    wsInput.setAttribute('aria-label', 'Tên không gian làm việc');
    wsInput.value = cachedWorkspace?.name || acctState.profile?.name || '';
    const wsSaveBtn = el('button', 'btn btn-sm btn-primary fw-bold', 'Lưu tên');
    wsSaveBtn.type = 'submit';
    wsSaveBtn.disabled = !cachedWorkspace || cachedWorkspace.role !== 'Owner';
    const wsStatus = el('span', 'fs-8 text-muted', cachedWorkspace ? 'Đã đồng bộ' : 'Đang đồng bộ không gian…');
    wsStatus.setAttribute('role', 'status');
    wsForm.append(wsInput, wsSaveBtn);
    wsForm.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!cachedWorkspace?.id || typeof window.api !== 'function') return;
      wsSaveBtn.disabled = true;
      wsStatus.textContent = 'Đang lưu…';
      try {
        const updated = await window.api('/api/account/workspaces/' + cachedWorkspace.id, 'PUT', {
          name: wsInput.value.trim(),
          revision: cachedWorkspace.revision
        });
        cachedWorkspace = updated;
        wsInput.value = updated.name;
        wsStatus.textContent = '✓ Đã lưu tên không gian';
      } catch (err) {
        wsStatus.textContent = err?.message || 'Chưa lưu được tên không gian.';
      } finally {
        wsSaveBtn.disabled = !cachedWorkspace || cachedWorkspace.role !== 'Owner';
      }
    };
    wsBox.append(wsTop, wsForm, wsStatus);
    body.appendChild(wsBox);

    // Lazy fetch workspace once when Settings tab opens
    if (loadedWorkspaceForOwner !== ownerId && typeof window.api === 'function') {
      loadedWorkspaceForOwner = ownerId;
      window.api('/api/account/workspaces').then((list) => {
        if (window.businessSession?.user?.id !== ownerId) return;
        cachedWorkspace = Array.isArray(list) && list.length ? list[0] : null;
        if (cachedWorkspace) {
          wsInput.value = cachedWorkspace.name || '';
          wsSaveBtn.disabled = cachedWorkspace.role !== 'Owner';
          wsStatus.textContent = 'Đã đồng bộ';
        } else {
          wsStatus.textContent = 'Không gian mặc định theo tài khoản hiện tại.';
        }
      }).catch(() => {
        wsStatus.textContent = 'Không gian mặc định theo tài khoản hiện tại.';
      });
    }

    // B. 2x2 Interactive Operational Preferences Grid
    const prefGrid = el('div', 'row g-3');
    const prefNotice = el('div', 'fs-8 fw-semibold text-success');
    prefNotice.setAttribute('role', 'status');

    // 1. Default Startup Route
    const homeKey = 'brandtracker.pref.default-route.v1.' + ownerId;
    let curHome = 'dashboard';
    try { curHome = localStorage.getItem(homeKey) || 'dashboard'; } catch {}
    const colHome = el('div', 'col-md-6');
    const lblHome = el('label', 'fw-semibold fs-7 d-block', 'Trang mở mặc định');
    const selHome = el('select', 'form-select form-select-sm form-select-solid mt-1');
    for (const [val, txt] of [
      ['dashboard', 'Dashboard tổng quan'],
      ['brands', 'Danh bạ thương hiệu'],
      ['crm', 'Vấn đề & Kanban CRM'],
      ['explore', 'Phân tích phản hồi'],
      ['research', 'Thu thập tự động'],
      ['conversations', 'Kho Hội thoại']
    ]) {
      const opt = new Option(txt, val);
      opt.selected = val === curHome;
      selHome.appendChild(opt);
    }
    selHome.onchange = () => {
      try { localStorage.setItem(homeKey, selHome.value); } catch {}
      prefNotice.textContent = '✓ Đã lưu trang mở mặc định sau khi đăng nhập.';
    };
    lblHome.appendChild(selHome);
    colHome.appendChild(lblHome);

    // 2. Default CRM View Mode (Table vs Kanban)
    let curCrmView = 'table';
    try { curCrmView = localStorage.getItem('bt_crm_view_mode') || 'table'; } catch {}
    const colCrm = el('div', 'col-md-6');
    const lblCrm = el('label', 'fw-semibold fs-7 d-block', 'Chế độ mặc định trang Vấn đề CRM');
    const selCrm = el('select', 'form-select form-select-sm form-select-solid mt-1');
    for (const [val, txt] of [
      ['table', 'Bảng dữ liệu chi tiết (Table)'],
      ['board', 'Bảng kéo thả tiến độ (Kanban)']
    ]) {
      const opt = new Option(txt, val);
      opt.selected = val === curCrmView;
      selCrm.appendChild(opt);
    }
    selCrm.onchange = () => {
      try { localStorage.setItem('bt_crm_view_mode', selCrm.value); } catch {}
      prefNotice.textContent = '✓ Đã lưu chế độ hiển thị mặc định cho CRM.';
    };
    lblCrm.appendChild(selCrm);
    colCrm.appendChild(lblCrm);

    // 3. Workspace Complexity Mode (Basic vs Advanced)
    const featPolicy = window.BrandTrackerFeatures?.isLoaded?.() ? window.BrandTrackerFeatures.getModePolicy() : null;
    const modeLockedByAdmin = Boolean(featPolicy && featPolicy.allowUserModeSwitch === false);
    const curMode = window.BrandTrackerFeatures?.isLoaded?.()
      ? window.BrandTrackerFeatures.getEffectiveMode()
      : (window.BrandTrackerMode?.get?.() || document.documentElement.dataset.metronicMode || 'basic');
    const colMode = el('div', 'col-md-6');
    const lblMode = el('label', 'fw-semibold fs-7 d-block', 'Chế độ công cụ phân tích');
    const selMode = el('select', 'form-select form-select-sm form-select-solid mt-1');
    selMode.id = 'bt-account-mode-select';
    for (const [val, txt] of [
      ['basic', 'Cơ bản · Tinh gọn theo luồng chính'],
      ['advanced', 'Nâng cao · Mở Đồ thị 2D/3D & So sánh']
    ]) {
      const opt = new Option(txt, val);
      opt.selected = val === curMode;
      selMode.appendChild(opt);
    }
    selMode.disabled = modeLockedByAdmin;
    selMode.onchange = () => {
      window.BrandTrackerMode?.set?.(selMode.value);
      prefNotice.textContent = `✓ Đã chuyển sang chế độ ${selMode.value === 'advanced' ? 'Nâng cao' : 'Cơ bản'}.`;
    };
    const lockNote = el('span', 'd-block text-muted fs-8 mt-1', 'Quản trị viên đang khóa cố định chế độ hiển thị cho toàn hệ thống.');
    lockNote.id = 'bt-account-mode-lock-note';
    lockNote.hidden = !modeLockedByAdmin;
    lblMode.append(selMode, lockNote);
    colMode.appendChild(lblMode);

    // 4. Visual Theme (Light vs Dark)
    const curTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const colTheme = el('div', 'col-md-6');
    const lblTheme = el('label', 'fw-semibold fs-7 d-block', 'Giao diện Sáng / Tối');
    const selTheme = el('select', 'form-select form-select-sm form-select-solid mt-1');
    for (const [val, txt] of [
      ['light', 'Giao diện Sáng (Cool Neutral)'],
      ['dark', 'Giao diện Tối (Enterprise Dark)']
    ]) {
      const opt = new Option(txt, val);
      opt.selected = val === curTheme;
      selTheme.appendChild(opt);
    }
    selTheme.onchange = () => {
      const nowDark = document.documentElement.dataset.theme === 'dark';
      if ((selTheme.value === 'dark') !== nowDark) {
        document.getElementById('theme-toggle')?.click();
      }
      prefNotice.textContent = `✓ Đã áp dụng giao diện ${selTheme.value === 'dark' ? 'Tối' : 'Sáng'}.`;
    };
    lblTheme.appendChild(selTheme);
    colTheme.appendChild(lblTheme);

    prefGrid.append(colHome, colCrm, colMode, colTheme);
    body.append(prefGrid, prefNotice);
    host.append(head, body);
  }

  function applyAccountTabFilter(tabKey) {
    // Normalize legacy keys ('notifications', 'security', 'orders') to consolidated 'settings' or 'billing'
    const normalized = ['notifications', 'security'].includes(tabKey) ? 'settings'
      : tabKey === 'orders' ? (acctState.entitlement ? 'billing' : 'settings')
      : (tabKey || 'overview');
    activeAccountTab = normalized;
    const signed = document.getElementById('account-signed-in');
    if (!signed) return;
    signed.querySelectorAll('[data-acct-tab]').forEach((btn) => {
      const on = btn.dataset.acctTab === activeAccountTab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    signed.querySelectorAll('[data-acct-pane]').forEach((pane) => {
      const scopes = (pane.dataset.acctPane || '').split(',').map((s) => s.trim());
      if (pane.id === 'bt-sub-col' && !acctState.entitlement) {
        pane.hidden = true;
        return;
      }
      if (pane.id === 'bt-email-col' && !acctState.profile) {
        pane.hidden = true;
        return;
      }
      pane.hidden = !scopes.includes(activeAccountTab);
    });
    const ordersCol = document.getElementById('bt-orders-col');
    if (ordersCol) {
      ordersCol.className = activeAccountTab === 'billing'
        ? (acctState.entitlement ? 'col-xl-6' : 'col-xl-12')
        : 'col-xl-5';
    }
    if (activeAccountTab === 'team') {
      window.BrandTrackerTeamHub?.load?.();
    }
    if (activeAccountTab === 'settings' && acctState.profile?.id) {
      renderAdvancedSettingsCard(acctState.profile.id);
      const details = document.getElementById('email-preferences');
      if (details && !details.open) details.open = true;
    }
  }

  function renderProfileAndEntitlement() {
    const anon = document.getElementById('account-anonymous');
    const signed = document.getElementById('account-signed-in');
    const summary = document.getElementById('account-summary');
    const detailsView = document.getElementById('kt_profile_details_view');
    const subSec = document.getElementById('subscription-summary');
    const emailCard = document.getElementById('bt-email-preferences-card');
    if (!anon || !signed || !summary || !subSec) return;

    const p = acctState.profile;
    const ent = acctState.entitlement;
    anon.hidden = !!p;
    signed.hidden = !p;
    if (emailCard) emailCard.hidden = !p;
    const guestPricingBanner = document.getElementById('bt-pricing-guest-banner');
    if (guestPricingBanner) guestPricingBanner.hidden = !!p;

    if (p && emailPrefOwner !== p.id) {
      emailPrefOwner = p.id;
      loadedWorkspaceForOwner = null;
      cachedWorkspace = null;
      externalLoginsOwner = null;
      externalLoginsItems = [];
      externalLoginsError = '';
      externalLoginsStatus = '';
      activeAccountTab = 'overview';
      const details = document.getElementById('email-preferences');
      if (details) details.open = false;
      document.getElementById('bt-email-preferences-mount')?.replaceChildren();
    } else if (!p) {
      emailPrefOwner = null;
      loadedWorkspaceForOwner = null;
      cachedWorkspace = null;
      externalLoginsOwner = null;
      externalLoginsItems = [];
      externalLoginsError = '';
      externalLoginsStatus = '';
      document.getElementById('bt-connected-accounts-card')?.replaceChildren();
    }

    summary.replaceChildren();
    if (detailsView) detailsView.replaceChildren();

    if (p) {
      // 1. Compact Metronic Demo 10 Account Hero + 3 Consolidated Tabs
      const monogram = (String(p.name || 'U').match(/[\p{L}\p{N}]/u)?.[0] || 'U').toLocaleUpperCase('vi');
      const remPct = ent && ent.limit > 0 ? Math.max(0, Math.min(100, Math.round((100 * ent.remaining) / ent.limit))) : 100;
      const cardBody = el('div', 'card-body pt-6 pb-0 px-6 px-lg-8');

      const detailsRow = el('div', 'd-flex flex-wrap flex-sm-nowrap align-items-center gap-5 mb-2');
      const picWrap = el('div', 'flex-shrink-0');
      const sym = el('div', 'symbol symbol-75px symbol-lg-90px symbol-fixed position-relative');
      sym.setAttribute('aria-hidden', 'true');
      const symLbl = el('span', 'symbol-label bg-light-primary text-primary fw-bolder rounded-3', monogram);
      symLbl.style.fontSize = '30px';
      const dot = el('div', 'position-absolute translate-middle bottom-0 start-100 mb-4 bg-success rounded-circle border border-3 border-body h-15px w-15px');
      sym.append(symLbl, dot);
      picWrap.appendChild(sym);

      const infoWrap = el('div', 'flex-grow-1 min-w-0');
      const topBar = el('div', 'd-flex justify-content-between align-items-start flex-wrap gap-3 mb-3');
      const userCol = el('div', 'd-flex flex-column min-w-0');

      const nameLine = el('div', 'd-flex align-items-center flex-wrap gap-2 mb-1');
      nameLine.appendChild(el('h2', 'fs-3 fw-bolder mb-0 text-break', p.name));
      const vIcon = el('span', 'd-inline-flex');
      vIcon.setAttribute('aria-hidden', 'true');
      vIcon.innerHTML = kiHtml('verify', 'fs-3 text-primary', 2);
      nameLine.append(vIcon, el('span', 'badge badge-light-primary fw-bold', p.role));

      const metaLine = el('div', 'd-flex flex-wrap fw-semibold fs-7 gap-4 text-muted');
      const emailChip = el('span', 'd-inline-flex align-items-center gap-1 text-break');
      emailChip.innerHTML = kiHtml('sms', 'fs-5 text-primary', 2);
      emailChip.appendChild(el('span', 'text-break', p.email));
      const crmChip = el('span', 'd-inline-flex align-items-center gap-1');
      crmChip.innerHTML = `${kiHtml('shield-tick', 'fs-5 text-success', 2)}<span>Dữ liệu CRM riêng tư 100%</span>`;
      metaLine.append(emailChip, crmChip);
      userCol.append(nameLine, metaLine);

      const actionWrap = el('div', 'd-flex flex-wrap gap-2');
      const quickSettingsBtn = el('button', 'secondary bt-compact-btn', 'Mở cài đặt');
      quickSettingsBtn.type = 'button';
      quickSettingsBtn.onclick = () => applyAccountTabFilter('settings');
      actionWrap.append(quickSettingsBtn, makeActionBtn(p.pricing, true), makeActionBtn(p.signOut, false));
      topBar.append(userCol, actionWrap);

      // Dashed Stat Boxes + Completion Progress
      const statsStack = el('div', 'd-flex flex-wrap align-items-center justify-content-between gap-4');
      const boxGroup = el('div', 'd-flex flex-wrap gap-3');
      const statDefs = [
        ['arrow-up', 'text-success', ent ? ent.remaining : null, ent ? String(ent.remaining) : '∞', 'Lượt còn lại'],
        ['chart-simple-2', 'text-primary', ent ? ent.used : 0, ent ? String(ent.used) : '0', 'Lượt đã dùng'],
        ['wallet', 'text-info', acctState.orders?.length || 0, String(acctState.orders?.length || 0), 'Đơn trả trước']
      ];
      for (const [iconName, iconCls, rawVal, numText, labelText] of statDefs) {
        const box = el('div', 'border border-dashed rounded min-w-120px py-2 px-4 bg-body');
        const numRow = el('div', 'd-flex align-items-center gap-2');
        const ic = el('span', 'd-inline-flex');
        ic.setAttribute('aria-hidden', 'true');
        ic.innerHTML = kiHtml(iconName, `fs-4 ${iconCls}`, iconName === 'wallet' || iconName === 'chart-simple-2' ? 4 : 2);
        const valEl = el('div', 'fs-3 fw-bolder', numText);
        if (rawVal != null) animateCountUp(valEl, rawVal, numText);
        numRow.append(ic, valEl);
        box.append(numRow, el('div', 'fw-semibold fs-8 text-muted', labelText));
        boxGroup.appendChild(box);
      }

      const progCol = el('div', 'd-flex align-items-center w-200px w-sm-250px flex-column');
      const progTop = el('div', 'd-flex justify-content-between w-100 mb-1');
      progTop.append(el('span', 'fw-semibold fs-8 text-muted', 'Hạn mức khả dụng'), el('span', 'fw-bold fs-8', `${remPct}%`));
      const progTrack = el('div', 'h-6px w-100 bg-light rounded');
      const progFill = el('div', `rounded h-6px ${remPct > 25 ? 'bg-success' : 'bg-warning'}`);
      progFill.style.width = `${remPct}%`;
      progFill.setAttribute('role', 'progressbar');
      progFill.setAttribute('aria-label', `Còn ${remPct}% hạn mức khả dụng`);
      progTrack.appendChild(progFill);
      progCol.append(progTop, progTrack);

      statsStack.append(boxGroup, progCol);
      infoWrap.append(topBar, statsStack);
      detailsRow.append(picWrap, infoWrap);

      // 3 Consolidated Nav Line Tabs (Tổng quan · Gói & Đơn hàng · Cài đặt)
      const navUl = el('ul', 'nav nav-stretch nav-line-tabs nav-line-tabs-2x border-transparent fs-6 fw-bold mt-3');
      navUl.setAttribute('role', 'tablist');
      navUl.setAttribute('aria-label', 'Các phân mục tài khoản');
      const tabItems: Array<[string, string, string, number]> = [
        ['overview', 'Tổng quan', 'profile-circle', 3],
        ['team', 'Đội ngũ & Phân quyền', 'people', 5],
        ...(ent ? [['billing', 'Gói & Đơn hàng', 'wallet', 4] as [string, string, string, number]] : []),
        ['settings', 'Cài đặt', 'setting-2', 2]
      ];
      for (const [key, title, icName, icPaths] of tabItems) {
        const li = el('li', 'nav-item mt-1');
        const btn = el('button', `nav-link bt-acct-tab-btn py-3 me-6 d-inline-flex align-items-center gap-2 ${activeAccountTab === key ? 'active' : ''}`);
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.dataset.acctTab = key;
        btn.setAttribute('aria-selected', String(activeAccountTab === key));
        const icSpan = el('span', 'd-inline-flex');
        icSpan.setAttribute('aria-hidden', 'true');
        icSpan.innerHTML = kiHtml(icName, 'fs-5', icPaths);
        btn.append(icSpan, document.createTextNode(title));
        btn.onclick = () => applyAccountTabFilter(key);
        li.appendChild(btn);
        navUl.appendChild(li);
      }

      cardBody.append(detailsRow, navUl);
      summary.appendChild(cardBody);

      // 2. Compact Profile Details View (account/overview.html)
      if (detailsView) {
        const dHead = el('div', 'card-header py-4 px-6 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2');
        const dTitleWrap = el('div', 'd-flex align-items-center gap-3');
        const pSym = el('span', 'symbol symbol-35px flex-shrink-0');
        pSym.setAttribute('aria-hidden', 'true');
        pSym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${kiHtml('badge', 'fs-3 text-primary', 5)}</span>`;
        dTitleWrap.append(pSym, el('h3', 'fw-bold fs-5 m-0', 'Thông tin hồ sơ & quyền truy cập'));
        const editNavBtn = el('button', 'btn btn-sm btn-primary fw-bold', 'Cài đặt & Bảo mật →');
        editNavBtn.type = 'button';
        editNavBtn.onclick = () => applyAccountTabFilter('settings');
        dHead.append(dTitleWrap, editNavBtn);

        const dBody = el('div', 'card-body p-6');
        const modeLabel = (document.documentElement.dataset.metronicMode || 'basic') === 'advanced'
          ? 'Nâng cao (Đồ thị 2D/3D & So sánh)'
          : 'Cơ bản (Tinh gọn luồng chính)';
        const profileRows = [
          ['Đơn vị / Họ tên', p.name, null],
          ['Email đăng nhập', p.email, { badge: 'Xác thực Cookie', cls: 'badge-light-success' }],
          ['Vai trò & Chế độ', `${p.role} · ${modeLabel}`, null],
          ['Hạn mức hiện tại', p.entitlement || (ent ? `${ent.plan} · ${ent.used}/${ent.limit} lượt` : 'Đang đồng bộ hạn mức…'), { badge: '100% Private CRM', cls: 'badge-light-primary' }]
        ];
        for (const [lbl, val, extra] of profileRows) {
          const r = el('div', 'row py-2 border-bottom border-dashed align-items-center');
          r.appendChild(el('div', 'col-sm-4 fw-semibold text-muted fs-7', lbl));
          const c8 = el('div', 'col-sm-8 d-flex flex-wrap align-items-center gap-2');
          c8.appendChild(el('span', 'fw-bold fs-7 text-break', val));
          if (extra) c8.appendChild(el('span', `badge ${extra.cls} fw-bold`, extra.badge));
          r.appendChild(c8);
          dBody.appendChild(r);
        }

        const isWarn = Boolean(ent?.quotaNote || ent?.pendingOrder);
        const noticeBox = el('div', `notice d-flex ${isWarn ? 'bg-light-warning border-warning' : 'bg-light-primary border-primary'} rounded border border-dashed p-4 mt-4 align-items-center gap-3`);
        const nIcon = el('span', 'd-inline-flex flex-shrink-0');
        nIcon.setAttribute('aria-hidden', 'true');
        nIcon.innerHTML = kiHtml('information-5', `fs-2x ${isWarn ? 'text-warning' : 'text-primary'}`, 3);
        const nTextWrap = el('div', 'd-flex flex-wrap align-items-center justify-content-between flex-grow-1 gap-2');
        nTextWrap.appendChild(el('div', 'fs-7 fw-semibold', ent?.quotaNote || ent?.pendingOrder?.label || 'Mô hình trả trước minh bạch theo kỳ — không lưu thẻ hay tự động gia hạn ngầm.'));
        if (ent?.pendingOrder) nTextWrap.appendChild(makeActionBtn(ent.pendingOrder.action, true));
        noticeBox.append(nIcon, nTextWrap);
        dBody.appendChild(noticeBox);

        detailsView.append(dHead, dBody);
      }
    }

    subSec.hidden = !ent;
    subSec.replaceChildren();
    if (ent) {
      const card = el('div', 'card card-flush h-100');
      const head = el('div', 'card-header py-4 px-6 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2');
      const hLeft = el('div', 'd-flex align-items-center gap-3');
      const subSym = el('span', 'symbol symbol-35px flex-shrink-0');
      subSym.setAttribute('aria-hidden', 'true');
      subSym.innerHTML = `<span class="symbol-label bg-light-primary text-primary">${kiHtml('chart-pie-simple', 'fs-3 text-primary', 2)}</span>`;
      hLeft.append(subSym, el('h3', 'fs-5 fw-bold mb-0', `Gói đang dùng: ${ent.plan}`));
      head.append(hLeft, makeActionBtn(ent.refresh, false));
      const body = el('div', 'card-body p-6 d-grid gap-4 align-content-start');

      const statsRow = el('div', 'row g-2');
      for (const [val, lbl, tone] of [[ent.remaining, 'Còn lại', 'text-success'], [ent.used, 'Đã dùng', 'text-primary'], [ent.limit, 'Tổng kỳ', '']]) {
        const col = el('div', 'col-4');
        const box = el('div', 'border border-dashed rounded p-3 h-100');
        const numNode = el('div', `fs-3 fw-bolder ${tone}`.trim(), String(val));
        animateCountUp(numNode, val, String(val));
        box.append(numNode, el('div', 'fw-semibold fs-8 text-muted', lbl));
        col.appendChild(box);
        statsRow.appendChild(col);
      }
      body.appendChild(statsRow);

      const pct = ent.limit > 0 ? Math.round((100 * Math.min(ent.used, ent.limit)) / ent.limit) : 0;
      const progWrap = el('div', 'd-grid gap-2');
      const progHead = el('div', 'd-flex justify-content-between fw-semibold fs-7');
      progHead.append(el('span', 'text-muted', ent.period), el('span', null, `Đã dùng ${pct}%`));
      const prog = el('div', 'progress h-8px w-100');
      const bar = el('div', 'progress-bar bg-primary');
      bar.style.width = pct + '%';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', `Đã dùng ${ent.used} trong ${ent.limit} lượt`);
      prog.appendChild(bar);
      progWrap.append(progHead, prog);
      body.appendChild(progWrap);

      if (ent.quotaNote) body.appendChild(el('div', 'alert alert-warning mb-0', ent.quotaNote));
      if (ent.expiryNote) body.appendChild(el('p', 'mb-0 fw-semibold fs-7', ent.expiryNote));
      if (ent.upcomingPeriods?.length) {
        const upWrap = el('div', 'd-grid gap-2');
        upWrap.appendChild(el('strong', 'fs-8 text-muted', 'Kỳ nối tiếp đã mua:'));
        for (const up of ent.upcomingPeriods) {
          const row = el('div', 'border border-dashed rounded px-3 py-2 d-flex flex-wrap justify-content-between gap-2');
          row.append(el('span', 'fw-bold fs-7', up.name), el('span', 'text-muted fs-8', up.period));
          upWrap.appendChild(row);
        }
        body.appendChild(upWrap);
      }
      card.append(head, body);
      subSec.appendChild(card);
    }

    if (p) {
      applyAccountTabFilter(activeAccountTab);
      renderOAuthNoticeBanners();
      renderConnectedAccountsCard();
      void loadExternalLogins(p.id);
    } else {
      renderOAuthNoticeBanners();
      renderAuthOAuthButtons();
    }
  }

  function renderOrdersList() {
    const ul = document.getElementById('my-orders');
    const strip = document.getElementById('bt-orders-summary-strip');
    const list = acctState.orders || [];
    if (strip) {
      strip.replaceChildren();
      const paidCnt = list.filter((o) => {
        const s = String(o.status || '').toLowerCase();
        return s.includes('thanh toán') || s.includes('kích hoạt');
      }).length;
      const pendingCnt = list.filter((o) => String(o.status || '').toLowerCase().includes('chờ')).length;
      for (const [val, lbl, cls] of [
        [String(list.length), 'Tổng đơn đã tạo', ''],
        [String(paidCnt), 'Đã thanh toán / Kích hoạt', 'text-success'],
        [String(pendingCnt), 'Đang chờ thanh toán', pendingCnt > 0 ? 'text-warning' : '']
      ]) {
        const b = el('div', 'border border-dashed rounded p-3');
        b.append(el('div', `fs-3 fw-bolder lh-1 mb-1 ${cls}`.trim(), val), el('div', 'fs-8 fw-semibold text-muted', lbl));
        strip.appendChild(b);
      }
    }
    if (!ul) return;
    ul.replaceChildren();
    if (!list.length) {
      ul.appendChild(el('li', 'border border-dashed rounded p-5 text-center text-muted', 'Chưa có đơn hàng trả trước nào được tạo.'));
      return;
    }
    for (const ord of list) {
      // Styled after account/overview.html & account/statements.html dashed statement cards
      const li = el('li', 'border border-dashed rounded px-5 py-4 d-grid gap-2');
      const top = el('div', 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      const stLower = String(ord.status || '').toLowerCase();
      const badgeCls = stLower.includes('thanh toán') || stLower.includes('kích hoạt') ? 'badge-light-success'
        : stLower.includes('chờ') ? 'badge-light-warning' : 'badge-light';
      top.append(el('strong', 'fs-6', ord.title), el('span', `badge ${badgeCls} fw-bold`, ord.status));
      const bottom = el('div', 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      bottom.append(el('span', 'text-muted fs-7', `${ord.amount} · Mã đơn: ${ord.code} · ${ord.created}`), makeActionBtn(ord.action, false));
      li.append(top, bottom);
      ul.appendChild(li);
    }
  }

  function summarizePlanDescription(plan) {
    const raw = String(plan?.description || '').trim();
    if (plan?.descriptionInfo) {
      return { shortText: raw, info: String(plan.descriptionInfo).trim() };
    }
    if (!raw) return { shortText: '', info: '' };
    const hasJargon = /\b(RBAC|Kanban|module|UTC|VietQR|VNPay|SLA|CRM|@mention)\b/i.test(raw);
    if (!hasJargon && raw.length <= 36) {
      return { shortText: raw, info: '' };
    }
    if (plan?.isBusiness && /RBAC|Kanban|cộng tác/i.test(raw)) {
      return { shortText: 'Làm việc nhóm', info: raw };
    }
    const firstClause = raw.split(/[.,;(]/)[0].trim();
    if (firstClause && firstClause.length <= 34 && !/\b(RBAC|Kanban|module|UTC)\b/i.test(firstClause)) {
      return { shortText: firstClause, info: raw };
    }
    const cut = raw.slice(0, 32).replace(/\s+\S*$/, '').trim();
    return { shortText: `${cut || raw.slice(0, 30)}…`, info: raw };
  }

  function appendInlineWithInfo(host, text, info, placement = 'top', options = null) {
    host.appendChild(document.createTextNode(text));
    if (info && window.btMetronicPopover) {
      host.appendChild(window.btMetronicPopover(info, placement, options));
    }
    return host;
  }

  function makeKeywordWithInfo(label, info, placement = 'right', options = null) {
    const wrap = el('span', 'bt-pricing-feature-cell');
    wrap.appendChild(el('span', null, label));
    if (info && window.btMetronicPopover) {
      wrap.appendChild(window.btMetronicPopover(info, placement, options));
    }
    return wrap;
  }

  function renderLandingPlansPreview(plans) {
    const landingNote = document.getElementById('bt-landing-pricing-note');
    if (landingNote && acctState.pricingNote) landingNote.textContent = acctState.pricingNote;
    const landingGrid = document.getElementById('bt-landing-plans-grid');
    if (!landingGrid) return;
    window.btDisposePopovers?.(landingGrid);
    landingGrid.replaceChildren();
    const previewPlans = (plans || []).slice(0, 3);
    const anyFeatured = previewPlans.some((p) => p.featured);
    previewPlans.forEach((plan, idx) => {
      const highlight = Boolean(plan.featured || (!anyFeatured && plan.id !== 'free' && idx === 1));
      const col = el('div', previewPlans.length === 1 ? 'col-lg-6 mx-auto' : previewPlans.length === 2 ? 'col-md-6' : 'col-lg-4');
      const card = el('div', highlight ? 'card h-100 bt-pricing-featured-head p-7 d-flex flex-column justify-content-between' : 'card h-100 p-7 d-flex flex-column justify-content-between');
      const top = el('div');
      top.append(
        el('span', highlight ? 'badge bt-featured-pill mb-3' : 'badge badge-light-primary mb-3', plan.label),
        el('h3', highlight ? 'fs-2 fw-bolder text-white mb-2' : 'fs-2 fw-bolder mb-2', plan.name)
      );
      const priceRow = el('div', 'mb-3');
      priceRow.append(
        el('strong', highlight ? 'fs-2hx fw-bolder text-white' : 'fs-2hx fw-bolder text-primary', plan.price),
        plan.term ? el('span', highlight ? 'bt-pricing-featured-sub ms-1' : 'text-muted ms-1', plan.term) : ''
      );
      const desc = summarizePlanDescription(plan);
      const descEl = el('p', highlight ? 'bt-pricing-featured-sub mb-4' : 'text-muted mb-4');
      appendInlineWithInfo(descEl, desc.shortText, desc.info, 'top', { inverse: highlight, ariaLabel: `Chi tiết gói ${plan.name}` });
      const quotaEl = el('div', highlight ? 'fw-bold text-white mb-4' : 'fw-bold mb-4');
      quotaEl.appendChild(makeKeywordWithInfo(`✓ ${plan.quota}`, plan.quotaInfo, 'top', { inverse: highlight, ariaLabel: `Chi tiết hạn mức ${plan.name}` }));
      top.append(priceRow, descEl, quotaEl);
      const bottom = el('div', 'pt-3');
      const cta = el('a', highlight ? 'btn bt-featured-white-btn w-100 fw-bolder' : 'btn btn-primary w-100 fw-bold', plan.id === 'free' ? 'Đăng ký dùng thử' : 'Xem bảng giá');
      cta.href = plan.id === 'free' ? '/sign-up' : '/pricing';
      cta.dataset.nav = plan.id === 'free' ? 'sign-up' : 'pricing';
      bottom.appendChild(cta);
      card.append(top, bottom);
      col.appendChild(card);
      landingGrid.appendChild(col);
    });
  }

  // Authentic Metronic Demo 10 Table Pricing (pages/pricing/table.html #kt_pricing)
  function renderPlansGrid() {
    const noteEl = document.getElementById('pricing-note');
    const grid = document.getElementById('plans');
    if (noteEl) noteEl.textContent = acctState.pricingNote || '';
    const plans = acctState.plans || [];
    renderLandingPlansPreview(plans);
    if (!grid) return;
    window.btDisposePopovers?.(grid);
    grid.replaceChildren();
    if (!plans.length) return;

    const anyFeatured = plans.some((p) => p.featured);
    const table = el('table', 'table align-middle table-striped gy-5 bt-d10-pricing-table mb-0');
    const thead = el('thead', 'align-top');
    const headRow = el('tr', 'fw-semibold fs-6 text-center');
    headRow.id = 'kt_pricing';

    const thFeature = el('th', 'text-start ps-5 min-w-200px align-middle');
    const featureIntro = el('div', 'p-4 rounded bt-pricing-feature-corner');
    const introSub = el('p', 'text-muted fs-7 mb-0');
    appendInlineWithInfo(
      introSub,
      'CRM riêng & 2 giao diện',
      'Mọi tài khoản đều có không gian quản lý khách hàng (CRM) riêng tư và chuyển nhanh giữa chế độ Cơ bản / Chuyên gia.',
      'right',
      { ariaLabel: 'Giải thích quyền lợi chung' }
    );
    featureIntro.append(
      el('span', 'badge badge-light-primary fw-bold mb-2', 'QUYỀN LỢI'),
      el('h3', 'fs-4 fw-bolder mb-1', 'Tính năng'),
      introSub
    );
    thFeature.appendChild(featureIntro);
    headRow.appendChild(thFeature);

    plans.forEach((plan, idx) => {
      const isFeatured = Boolean(plan.featured || (!anyFeatured && plan.id !== 'free' && idx === 1));
      const th = el('th', 'min-w-200px px-3');
      const desc = summarizePlanDescription(plan);
      const box = el(
        'div',
        isFeatured
          ? 'bt-pricing-featured-head card-rounded py-7 px-5 text-center h-100 d-flex flex-column justify-content-between'
          : 'bt-pricing-standard-head card-rounded py-7 px-5 text-center h-100 d-flex flex-column justify-content-between border'
      );
      const top = el('div');
      top.append(
        el('span', isFeatured ? 'badge bt-featured-pill mb-3' : 'badge badge-light mb-3', plan.label),
        el('h3', isFeatured ? 'fs-3 fw-bolder text-white mb-2' : 'fs-3 fw-bolder mb-2', plan.name),
        el('div', isFeatured ? 'fs-2hx fw-bolder text-white mb-1' : 'fs-2hx fw-bolder text-primary mb-1', plan.price)
      );
      if (plan.term) top.appendChild(el('div', isFeatured ? 'bt-pricing-featured-sub fs-7 mb-3' : 'text-muted fs-7 mb-3', plan.term));
      if (desc.shortText) {
        const descP = el('p', isFeatured ? 'bt-pricing-featured-sub fs-7 mb-4' : 'text-muted fs-7 mb-4');
        appendInlineWithInfo(descP, desc.shortText, desc.info, 'top', {
          inverse: isFeatured,
          ariaLabel: `Xem mô tả gói ${plan.name}`
        });
        top.appendChild(descP);
      }
      if (plan.note) {
        const noteP = el('p', isFeatured ? 'bt-pricing-featured-sub fs-7 mb-4' : 'text-muted fs-7 mb-4');
        appendInlineWithInfo(noteP, plan.note, plan.noteInfo, 'top', {
          inverse: isFeatured,
          ariaLabel: `Ghi chú gói ${plan.name}`
        });
        top.appendChild(noteP);
      }
      const foot = el('div');
      foot.appendChild(
        isFeatured
          ? makeActionBtn(plan.action, true, 'bt-featured-white-btn w-100')
          : makeActionBtn(plan.action, false, 'w-100 justify-content-center')
      );
      box.append(top, foot);
      th.appendChild(box);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = el('tbody', 'fw-semibold');
    const matrixRows = [
      {
        label: 'Thành viên',
        info: 'Số tài khoản dùng chung một không gian làm việc. Gói Đội ngũ hỗ trợ mời thành viên và cộng tác nhóm.',
        render: (plan) => {
          const wrap = el('span', 'bt-pricing-feature-cell justify-content-center');
          wrap.appendChild(el('strong', plan.isBusiness ? 'fs-6 text-primary' : 'fs-7', plan.seats || '1 thành viên'));
          if (plan.seatsInfo && window.btMetronicPopover) {
            wrap.appendChild(window.btMetronicPopover(plan.seatsInfo, 'top', { ariaLabel: `Chi tiết thành viên gói ${plan.name}` }));
          }
          return wrap;
        }
      },
      {
        label: 'Lượt phân tích',
        info: 'Số lượt tìm vấn đề, tổng hợp AI và nghiên cứu trực tiếp trong kỳ. Xem lại lịch sử hoặc tìm từ khóa không trừ lượt.',
        render: (plan) => {
          const wrap = el('span', 'bt-pricing-feature-cell justify-content-center');
          wrap.appendChild(el('strong', 'fs-6', plan.quota));
          if (plan.quotaInfo && window.btMetronicPopover) {
            wrap.appendChild(window.btMetronicPopover(plan.quotaInfo, 'top', { ariaLabel: `Chi tiết lượt gói ${plan.name}` }));
          }
          return wrap;
        }
      },
      {
        label: 'Phân quyền nhóm',
        info: 'Phân quyền chi tiết (RBAC) theo từng khu vực: chỉ xem Bảng công việc (Kanban), Phân tích, Thu thập hoặc Quản trị.',
        check: (plan) => Boolean(plan.isBusiness)
      },
      {
        label: 'Bảng công việc',
        info: 'Bảng Kanban 2 chế độ (Hồ sơ vấn đề & Đầu việc), hỗ trợ giao việc, theo dõi chờ duyệt và nhắc tên (@mention).',
        check: () => true
      },
      {
        label: 'Lọc thương hiệu',
        info: 'Thiết lập tên gọi, biến thể thương hiệu và từ khóa loại trừ để lọc đúng phản hồi và giảm nhiễu.',
        check: () => true
      },
      {
        label: '2 chế độ xem',
        info: 'Chuyển nhanh giữa chế độ Cơ bản (gọn, dễ hiểu) và Chuyên gia (bộ lọc sâu kèm đồ thị kết nối 2D/3D).',
        check: () => true
      },
      {
        label: 'Xem lại miễn phí',
        info: 'Mở lại lịch sử báo cáo, quản lý CRM và tìm từ khóa trong kho Hội thoại hoàn toàn không bị trừ lượt.',
        check: () => true
      },
      {
        label: 'Ghế lẻ & Ưu đãi',
        info: 'Mua thêm ghế thành viên tính theo số ngày còn lại trong kỳ và áp dụng mã giảm giá qua VietQR / VNPay.',
        check: (plan) => plan.id !== 'free'
      }
    ];

    for (const rowDef of matrixRows) {
      const tr = el('tr', 'text-center');
      const labelTd = el('td', 'text-start ps-5 fw-semibold text-nowrap');
      labelTd.appendChild(
        makeKeywordWithInfo(rowDef.label, rowDef.info, 'right', { ariaLabel: `Giải thích ${rowDef.label}` })
      );
      tr.appendChild(labelTd);
      for (const plan of plans) {
        const td = el('td', 'px-3');
        if (rowDef.render) {
          td.appendChild(rowDef.render(plan));
        } else {
          const ok = rowDef.check(plan);
          const iconSpan = el('span', ok ? 'bt-matrix-yes d-inline-flex align-items-center justify-content-center' : 'bt-matrix-no d-inline-flex align-items-center justify-content-center');
          iconSpan.innerHTML = ok ? kiHtml('check', 'fs-2x text-success', 0) : kiHtml('cross', 'fs-2x text-danger', 2);
          const sr = el('span', 'visually-hidden', ok ? 'Có hỗ trợ' : 'Không áp dụng');
          td.append(iconSpan, sr);
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    grid.appendChild(table);
  }

  function ensureUpgradePlanDialog() {
    let dlg = document.getElementById('kt_modal_upgrade_plan') as HTMLDialogElement | null;
    if (!dlg) {
      dlg = document.createElement('dialog') as HTMLDialogElement;
      dlg.id = 'kt_modal_upgrade_plan';
      dlg.className = 'bt-upgrade-modal';
      dlg.setAttribute('aria-label', 'Nâng cấp gói dịch vụ và thanh toán');
      document.body.appendChild(dlg);
    }
    if (dlg.dataset.btUpgradeBound !== '1') {
      dlg.dataset.btUpgradeBound = '1';
      dlg.addEventListener('click', (ev) => {
        if (ev.target === dlg) {
          const closer = acctState.quote?.close || acctState.checkout?.close;
          if (typeof closer === 'function') closer();
          else dlg.close();
        }
      });
      dlg.addEventListener('cancel', (ev) => {
        ev.preventDefault();
        const closer = acctState.quote?.close || acctState.checkout?.close;
        if (typeof closer === 'function') closer();
        else dlg.close();
      });
      window.addEventListener('brandtracker:page', (ev) => {
        if (ev?.detail?.name !== 'pricing' && dlg.open) {
          const closer = acctState.quote?.close || acctState.checkout?.close;
          if (typeof closer === 'function') closer();
          else dlg.close();
        }
      });
    }
    return dlg;
  }

  function renderCheckoutOrQuote() {
    const dlg = ensureUpgradePlanDialog();
    if (!dlg) return;
    const { checkout, quote, checkoutStatus } = acctState;

    if (!checkout && !quote) {
      if (dlg.open) dlg.close();
      dlg.replaceChildren();
      return;
    }

    // Preserve focus & caret position inside coupon input across live re-renders
    const activeEl = document.activeElement as HTMLInputElement | null;
    const restoreCouponFocus = Boolean(activeEl && activeEl.name === 'discountCode' && dlg.contains(activeEl));
    const selStart = restoreCouponFocus ? activeEl.selectionStart : null;
    const selEnd = restoreCouponFocus ? activeEl.selectionEnd : null;

    const closeModal = () => {
      const closer = quote?.close || checkout?.close;
      if (typeof closer === 'function') closer();
      else if (dlg.open) dlg.close();
    };

    const box = el('div', 'bt-upgrade-modal-box modal-content rounded');

    // Top-right Metronic close button (upgrade-plan.html modal-header)
    const topBar = el('div', 'modal-header justify-content-between align-items-center border-0 pb-0 pt-5 px-6 px-lg-10');
    const stepsBar = el('div', 'bt-upgrade-steps d-inline-flex align-items-center gap-2');
    const step1 = el('span', `bt-upgrade-step ${quote ? 'is-active' : 'is-done'}`, '1. Chọn gói & Ưu đãi');
    const stepSep = el('span', 'text-muted fs-8', '→');
    const step2 = el('span', `bt-upgrade-step ${checkout ? 'is-active' : ''}`, '2. Thanh toán');
    stepsBar.append(step1, stepSep, step2);

    const closeIconBtn = el('button', 'btn btn-sm btn-icon btn-active-color-primary bt-upgrade-close-btn');
    closeIconBtn.type = 'button';
    closeIconBtn.setAttribute('aria-label', 'Đóng hộp thoại');
    closeIconBtn.title = 'Đóng';
    closeIconBtn.innerHTML = kiHtml('cross', 'fs-1', 2);
    closeIconBtn.onclick = closeModal;
    topBar.append(stepsBar, closeIconBtn);

    const modalBody = el('div', 'modal-body bt-upgrade-modal-body pt-3 pb-8 px-6 px-lg-10');
    modalBody.id = 'checkout';

    if (quote) {
      // Centered Heading (upgrade-plan.html)
      const heading = el('div', 'mb-7 text-center');
      heading.append(
        el('h2', 'fs-1 fw-bolder mb-2', quote.title || 'Nâng cấp gói dịch vụ'),
        el('div', 'text-muted fw-semibold fs-6', 'Chọn gói, nhập mã giảm giá và chọn phương thức thanh toán ngay tại đây.')
      );
      modalBody.appendChild(heading);

      // Two-Column Split (upgrade-plan.html row: left plan radio cards + right perks/coupon/payment)
      const row = el('div', 'row g-6 g-lg-8 align-items-stretch');

      // LEFT COL: Selectable Plan Cards
      const leftCol = el('div', 'col-lg-6 d-flex flex-column');
      leftCol.appendChild(el('div', 'fs-7 fw-bold text-uppercase text-muted mb-3 bt-upgrade-col-label', 'Gói dịch vụ'));
      const plansNav = el('div', 'nav flex-column gap-3');
      const choices = Array.isArray(quote.plans) ? quote.plans : [];
      for (const p of choices) {
        const card = el(
          'label',
          `bt-upgrade-plan-card nav-link d-flex align-items-center justify-content-between text-start p-5${p.selected ? ' is-selected active' : ''}${p.disabled ? ' is-disabled' : ''}`
        );
        const leftPart = el('div', 'd-flex align-items-center gap-4 min-w-0 flex-grow-1');
        const radioWrap = el('div', 'form-check form-check-custom form-check-solid form-check-success flex-shrink-0');
        const radio = el('input', 'form-check-input') as HTMLInputElement;
        radio.type = 'radio';
        radio.name = 'bt_upgrade_plan_choice';
        radio.value = p.id;
        radio.checked = Boolean(p.selected);
        radio.disabled = Boolean(p.disabled || quote.submitting);
        radio.onchange = () => {
          if (radio.checked) quote.selectPlan?.(p.id);
        };
        radioWrap.appendChild(radio);

        const info = el('div', 'min-w-0 flex-grow-1');
        const nameRow = el('div', 'd-flex align-items-center flex-wrap gap-2 mb-1');
        nameRow.appendChild(el('span', 'fs-4 fw-bold bt-upgrade-plan-name', p.name));
        if (p.badge) {
          nameRow.appendChild(el('span', `badge ${p.recommended ? 'badge-light-success' : p.isBusiness ? 'badge-light-primary' : 'badge-light'} fw-bold fs-8`, p.badge));
        }
        info.append(nameRow, el('div', 'fs-7 text-muted fw-semibold', p.subtitle));
        leftPart.append(radioWrap, info);

        const priceWrap = el('div', 'text-end flex-shrink-0 ms-3');
        priceWrap.append(
          el('div', 'fs-3 fw-bolder bt-tnum bt-upgrade-plan-price', p.priceText),
          el('div', 'fs-8 text-muted', `/ ${p.durationDays} ngày`)
        );
        card.append(leftPart, priceWrap);
        plansNav.appendChild(card);
      }
      leftCol.appendChild(plansNav);

      // RIGHT COL: Perks + Coupon Form + Payment Method Selector
      const rightCol = el('div', 'col-lg-6 d-flex flex-column');
      const summaryPane = el('div', 'bt-upgrade-summary-pane rounded p-6 p-lg-7 h-100 d-flex flex-column gap-5');

      // 1. Selected Plan Perks Checklist (upgrade-plan.html right pane)
      const perksBlock = el('div');
      perksBlock.append(
        el('h3', 'fs-4 fw-bolder mb-1', `Quyền lợi gói ${quote.planName || ''}`),
        el('div', 'text-muted fs-7 fw-semibold mb-4', quote.description || '')
      );
      const perksList = el('div', 'd-grid gap-2');
      for (const perk of quote.perks || []) {
        const item = el('div', 'd-flex align-items-center justify-content-between gap-3');
        item.append(
          el('span', `fs-7 fw-semibold ${perk.included ? 'bt-upgrade-perk-on' : 'text-muted'}`, perk.label)
        );
        const ic = el('span', 'flex-shrink-0 d-inline-flex');
        ic.setAttribute('aria-hidden', 'true');
        ic.innerHTML = perk.included
          ? kiHtml('check-circle', 'fs-2 text-success', 2)
          : kiHtml('cross-circle', 'fs-2 text-muted opacity-50', 2);
        item.appendChild(ic);
        perksList.appendChild(item);
      }
      perksBlock.appendChild(perksList);
      summaryPane.appendChild(perksBlock);

      // 2. Discount / Coupon Form + Live Totals
      const couponBlock = el('div', 'bt-upgrade-divider-top pt-4 d-grid gap-3');
      const form = el('form', 'd-flex flex-wrap align-items-end gap-2') as HTMLFormElement;
      form.autocomplete = 'off';
      const lbl = el('label', 'fw-semibold fs-7 flex-grow-1 mb-0', 'Mã giảm giá / Coupon');
      const inp = el('input', 'form-control form-control-solid mt-1') as HTMLInputElement;
      inp.name = 'discountCode';
      inp.autocomplete = 'off';
      inp.setAttribute('data-lpignore', 'true');
      inp.setAttribute('data-1p-ignore', 'true');
      inp.setAttribute('data-bwignore', 'true');
      inp.setAttribute('data-form-type', 'other');
      inp.value = quote.code || '';
      inp.maxLength = 32;
      inp.placeholder = 'Nhập mã ưu đãi (nếu có)';
      inp.disabled = Boolean(quote.submitting || !quote.isSignedIn);
      inp.oninput = () => quote.change(inp.value);
      lbl.appendChild(inp);

      const applyBtn = el('button', 'secondary bt-upgrade-apply-btn', quote.checking ? 'Đang kiểm tra…' : 'Áp dụng') as HTMLButtonElement;
      applyBtn.type = 'submit';
      applyBtn.disabled = Boolean(quote.checking || quote.submitting || !quote.isSignedIn);
      form.append(lbl, applyBtn);
      form.onsubmit = (e) => { e.preventDefault(); void quote.refresh(); };
      couponBlock.appendChild(form);

      const totals = el('div', 'commercial-totals bt-upgrade-totals p-4 rounded border d-grid gap-2');
      totals.setAttribute('aria-live', 'polite');
      if (quote.totals) {
        totals.append(
          el('p', 'mb-0 fs-7 bt-tnum', quote.totals.list),
          el('p', 'mb-0 fs-7 text-muted bt-tnum', quote.totals.discount),
          el('strong', 'fs-4 fw-bolder text-primary bt-tnum pt-2 border-top', quote.totals.amount)
        );
      }
      if (quote.message) {
        const isErr = !quote.totals && !quote.checking && quote.isSignedIn;
        totals.appendChild(el('p', `mb-0 fs-7 ${isErr ? 'text-danger fw-semibold' : 'text-muted'}`, quote.message));
      }
      couponBlock.appendChild(totals);
      summaryPane.appendChild(couponBlock);

      // 3. Payment Method Selection (SePay VietQR & VNPay) or 100%-Discount Instant Free Activation
      const payBlock = el('div', 'bt-upgrade-divider-top pt-4 d-grid gap-3');
      if (quote.isFreeOrder) {
        payBlock.appendChild(el('div', 'fw-bold fs-7', 'Kích hoạt miễn phí'));
        const okFree = !quote.confirm?.disabled;
        const notice = el(
          'div',
          `notice d-flex ${okFree ? 'bg-light-success border-success' : 'bg-light-warning border-warning'} rounded border border-dashed p-3 align-items-start gap-3`
        );
        const icWrap = el('span', 'flex-shrink-0 d-inline-flex mt-1');
        icWrap.setAttribute('aria-hidden', 'true');
        icWrap.innerHTML = okFree
          ? kiHtml('check-circle', 'fs-2 text-success', 2)
          : kiHtml('information-5', 'fs-2 text-warning', 3);
        const body = el('div', 'fs-8 fw-semibold');
        body.textContent = okFree
          ? 'Ưu đãi giảm 100% — Gói dịch vụ sẽ được kích hoạt ngay với chi phí 0 đ mà không cần chuyển khoản hay qua cổng thanh toán.'
          : 'Checkout đang được quản trị viên tạm đóng.';
        notice.append(icWrap, body);
        payBlock.appendChild(notice);
      } else {
        payBlock.appendChild(el('div', 'fw-bold fs-7', 'Phương thức thanh toán'));
        const payGrid = el('div', 'bt-pay-method-grid');
        const methods = [
          {
            id: 'sepay',
            title: 'Chuyển khoản VietQR',
            sub: 'SePay xác nhận tự động trong vài giây',
            icon: 'scan-barcode',
            paths: 8,
            ready: Boolean(quote.sepayReady),
            badge: quote.sepayReady ? 'Tự động' : 'Chưa bật'
          },
          {
            id: 'vnpay',
            title: 'Cổng thanh toán VNPay',
            sub: 'Thẻ ATM, QR Pay hoặc ví trực tuyến',
            icon: 'wallet',
            paths: 4,
            ready: Boolean(quote.vnpayReady),
            badge: quote.vnpayReady ? 'Trực tuyến' : 'Chưa bật'
          }
        ];
        for (const m of methods) {
          const selected = quote.paymentMethod === m.id && (m.ready || (!quote.sepayReady && !quote.vnpayReady && m.id === 'sepay'));
          const mCard = el(
            'label',
            `bt-pay-method-card d-flex align-items-start gap-3 p-3 rounded border${selected ? ' is-selected' : ''}${!m.ready ? ' is-unavailable' : ''}`
          );
          const rWrap = el('div', 'form-check form-check-custom form-check-solid form-check-sm mt-1 flex-shrink-0');
          const rInp = el('input', 'form-check-input') as HTMLInputElement;
          rInp.type = 'radio';
          rInp.name = 'bt_upgrade_payment_method';
          rInp.value = m.id;
          rInp.checked = selected;
          rInp.disabled = Boolean(!m.ready || quote.submitting);
          rInp.onchange = () => {
            if (rInp.checked) quote.selectPaymentMethod?.(m.id);
          };
          rWrap.appendChild(rInp);

          const icSpan = el('span', 'symbol symbol-35px flex-shrink-0');
          icSpan.setAttribute('aria-hidden', 'true');
          icSpan.innerHTML = `<span class="symbol-label ${m.ready ? 'bg-light-primary text-primary' : 'bg-light text-muted'}">${kiHtml(m.icon, `fs-3 ${m.ready ? 'text-primary' : 'text-muted'}`, m.paths)}</span>`;

          const mCopy = el('div', 'min-w-0 flex-grow-1');
          const mTop = el('div', 'd-flex align-items-center justify-content-between gap-2 flex-wrap');
          mTop.append(
            el('span', 'fw-bold fs-7', m.title),
            el('span', `badge ${m.ready ? 'badge-light-success' : 'badge-light'} fs-8 fw-bold`, m.badge)
          );
          mCopy.append(mTop, el('div', 'text-muted fs-8 mt-1', m.sub));
          mCard.append(rWrap, icSpan, mCopy);
          payGrid.appendChild(mCard);
        }
        payBlock.appendChild(payGrid);

        if (!quote.checkoutEnabled) {
          payBlock.appendChild(
            el(
              'div',
              'notice d-flex bg-light-warning border-warning rounded border border-dashed p-3 fs-8 fw-semibold',
              'Cổng thanh toán (SePay / VNPay) chưa được kích hoạt. Bạn vẫn có thể xem giá gói và kiểm tra mã ưu đãi.'
            )
          );
        }
      }
      summaryPane.appendChild(payBlock);

      rightCol.appendChild(summaryPane);
      row.append(leftCol, rightCol);
      modalBody.appendChild(row);

      // Modal Actions Footer (upgrade-plan.html d-flex flex-center)
      const actionsRow = el('div', 'd-flex flex-wrap flex-center gap-3 pt-8');
      const cancelBtn = el('button', 'btn btn-light fw-semibold px-6', 'Hủy') as HTMLButtonElement;
      cancelBtn.type = 'button';
      cancelBtn.onclick = closeModal;
      const confirmBtn = makeActionBtn(quote.confirm, true, 'px-7 fw-bold');
      confirmBtn.id = 'kt_modal_upgrade_plan_btn';
      actionsRow.append(cancelBtn, confirmBtn);
      modalBody.appendChild(actionsRow);
    } else if (checkout) {
      const heading = el('div', 'mb-6 text-center');
      heading.append(
        el('div', 'd-inline-flex align-items-center gap-2 mb-2', ''),
        el('h2', 'fs-2 fw-bolder mb-1', checkout.title),
        el('span', 'badge badge-light-primary fw-bold fs-7', checkout.status)
      );
      modalBody.appendChild(heading);

      const contentGrid = el('div', 'd-grid gap-4');
      if (checkout.discount) contentGrid.appendChild(el('div', 'alert alert-info mb-0 fs-7 fw-semibold', checkout.discount));
      if (checkout.gatewayNotice) contentGrid.appendChild(el('div', 'alert alert-success mb-0 fs-7 fw-semibold', checkout.gatewayNotice));

      if (checkout.bank || checkout.vnPay) {
        const payRow = el('div', 'row g-4');
        const singleCol = !(checkout.bank && checkout.vnPay);
        if (checkout.bank) {
          const col = el('div', singleCol ? 'col-12' : 'col-lg-6');
          const bCard = el('div', 'card card-flush h-100 border bt-upgrade-summary-pane');
          const bBody = el('div', 'card-body p-6 d-grid gap-3');
          bBody.append(
            el('h4', 'fs-5 fw-bold mb-0', 'Chuyển khoản ngân hàng qua VietQR'),
            el('p', 'text-muted fs-7 mb-0', 'Quét mã VietQR hoặc chuyển đúng số tiền và nội dung bên dưới.')
          );
          if (checkout.bank.qr) {
            const qrWrap = el('div', 'd-flex justify-content-center py-2');
            const img = el('img', 'rounded border bg-white p-2') as HTMLImageElement;
            img.src = checkout.bank.qr;
            img.width = 196;
            img.height = 196;
            img.alt = `Mã VietQR thanh toán đơn ${checkout.bank.code}`;
            qrWrap.appendChild(img);
            bBody.appendChild(qrWrap);
          }
          bBody.append(
            el('p', 'fw-semibold mb-0 fs-7', checkout.bank.name),
            el('p', 'mb-0 font-monospace fs-7', `Số tài khoản: ${checkout.bank.account}`),
            el('p', 'mb-0 font-monospace fw-bold fs-6 text-primary', `Nội dung: ${checkout.bank.code}`)
          );
          const copyWrap = el('div', 'd-flex flex-wrap gap-2 pt-1');
          for (const act of checkout.bank.copyActions || []) copyWrap.appendChild(makeActionBtn(act, false));
          bBody.appendChild(copyWrap);
          bCard.appendChild(bBody);
          col.appendChild(bCard);
          payRow.appendChild(col);
        }
        if (checkout.vnPay) {
          const col = el('div', singleCol ? 'col-12' : 'col-lg-6');
          const vCard = el('div', 'card card-flush h-100 border bt-upgrade-summary-pane');
          const vBody = el('div', 'card-body p-6 d-flex flex-column justify-content-between gap-4');
          const vTop = el('div', null);
          vTop.append(
            el('h4', 'fs-5 fw-bold mb-2', 'Thanh toán qua cổng VNPay'),
            el('p', 'text-muted fs-7 mb-0', 'Thanh toán trực tuyến bằng thẻ ATM, QR Pay hoặc ví. Gói sẽ kích hoạt tự động ngay sau khi xác nhận.')
          );
          vBody.append(vTop, makeActionBtn(checkout.vnPay, true, 'w-100 justify-content-center'));
          vCard.appendChild(vBody);
          col.appendChild(vCard);
          payRow.appendChild(col);
        }
        contentGrid.appendChild(payRow);
      }

      contentGrid.appendChild(el('p', 'text-muted fs-7 mb-0 text-center', checkout.note));
      const statusP = el('p', 'fw-semibold fs-7 mb-0 text-center', checkoutStatus || '');
      statusP.id = 'checkout-status';
      statusP.setAttribute('role', 'status');
      contentGrid.appendChild(statusP);
      modalBody.appendChild(contentGrid);

      const foot = el('div', 'd-flex flex-wrap align-items-center justify-content-between gap-3 pt-6 mt-6 border-top');
      const leftActs = el('div', 'd-flex flex-wrap gap-2');
      for (const act of checkout.actions || []) leftActs.appendChild(makeActionBtn(act, false));
      const rightActs = el('div', 'd-flex flex-wrap gap-2');
      if (checkout.invoiceAction) {
        const invBtn = makeActionBtn(checkout.invoiceAction, false);
        const origClick = invBtn.onclick;
        invBtn.onclick = (ev) => {
          closeModal();
          origClick?.call(invBtn, ev);
        };
        rightActs.appendChild(invBtn);
      }
      const doneBtn = el('button', 'btn btn-light fw-semibold', 'Đóng') as HTMLButtonElement;
      doneBtn.type = 'button';
      doneBtn.onclick = closeModal;
      rightActs.appendChild(doneBtn);
      foot.append(leftActs, rightActs);
      modalBody.appendChild(foot);
    }

    box.append(topBar, modalBody);
    dlg.replaceChildren(box);
    if (!dlg.open) dlg.showModal?.();

    if (restoreCouponFocus) {
      const nextInp = dlg.querySelector('input[name="discountCode"]') as HTMLInputElement | null;
      if (nextInp && !nextInp.disabled) {
        nextInp.focus();
        if (selStart != null && selEnd != null) {
          try { nextInp.setSelectionRange(selStart, selEnd); } catch {}
        }
      }
    }
  }

  Object.assign(window, {
    BrandTrackerAccountUi: {
      publish(update) {
        const keys = Object.keys(update || {});
        acctState = { ...acctState, ...update };
        // Polling-only update: update #checkout-status text in-place without rebuilding DOM or losing focus!
        if (keys.length === 1 && keys[0] === 'checkoutStatus') {
          const statusEl = document.getElementById('checkout-status');
          if (statusEl) statusEl.textContent = acctState.checkoutStatus || '';
          return;
        }
        if ('profile' in update || 'entitlement' in update || 'orders' in update) renderProfileAndEntitlement();
        if ('orders' in update) renderOrdersList();
        if ('plans' in update || 'pricingNote' in update) renderPlansGrid();
        if ('checkout' in update || 'quote' in update) renderCheckoutOrQuote();
      }
    }
  });

  // --------------------------------------------------------------------------
  // 2D. Conversations Hub Quick Source Pills & Live Dashed Stats Sync
  //     (pages/user-profile/documents.html & overview.html)
  // --------------------------------------------------------------------------
  const convSourceSelect = document.getElementById('source');
  const convSearchForm = document.getElementById('search-form');
  const convQuickBar = document.getElementById('bt-conv-quick-sources');
  const convResultCount = document.getElementById('result-count');
  const convStatTotal = document.getElementById('bt-conv-stat-total');
  const convStatSource = document.getElementById('bt-conv-stat-source');

  function syncConvQuickUI() {
    const val = convSourceSelect?.value || '';
    if (convStatSource && convSourceSelect) {
      const optText = convSourceSelect.selectedOptions?.[0]?.textContent?.trim() || 'Tất cả nguồn';
      convStatSource.textContent = val ? optText : 'Tất cả nguồn';
    }
    convQuickBar?.querySelectorAll('[data-conv-src]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.convSrc === val);
    });
    if (convStatTotal && convResultCount) {
      const txt = convResultCount.textContent?.trim() || '';
      const numMatch = txt.match(/(\d[\d.,]*)/);
      if (numMatch) {
        const rawNum = Number(numMatch[1].replace(/[.,]/g, ''));
        animateCountUp(convStatTotal, rawNum, rawNum.toLocaleString('vi-VN') + ' bài');
      } else {
        convStatTotal.textContent = txt || '0 bài';
      }
    }
  }

  convQuickBar?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-conv-src]');
    if (!btn || !convSourceSelect || !convSearchForm) return;
    convSourceSelect.value = btn.dataset.convSrc || '';
    syncConvQuickUI();
    convSearchForm.requestSubmit();
  });

  convSourceSelect?.addEventListener('change', syncConvQuickUI);
  if (convResultCount) {
    new MutationObserver(syncConvQuickUI).observe(convResultCount, { childList: true, characterData: true, subtree: true });
  }
  syncConvQuickUI();

  // --------------------------------------------------------------------------
  // 3. Dynamic Site Content (CMS) & Public Commercial Policy Hydration
  //    Reads published settings from GET /api/config/public and applies safely
  // --------------------------------------------------------------------------
  function ensureAnnouncementBanner() {
    let bar = document.getElementById('bt-global-announcement-banner');
    if (bar) return bar;
    bar = el('div', 'alert d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-4 mb-0 rounded-0 border-0 border-bottom');
    bar.id = 'bt-global-announcement-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Thông báo hệ thống');
    bar.hidden = true;
    const shell = document.getElementById('kt_page_root') || document.body;
    shell.prepend(bar);
    return bar;
  }

  function applyPublicSiteConfig(cfg) {
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return;
    const id = cfg.identity;
    const ld = cfg.landing;
    const pa = cfg.pricingAuth;
    const cm = cfg.commercial;
    const wl = cfg.workspaceLimits;
    window.__btPublicSiteConfig = cfg;

    if (id) {
      if (id.brandName) {
        document.querySelectorAll('#kt_header .metronic-brand span, #bt-landing-home .bt-landing-header a[href="/landing"] span, .bt-d10-auth-hero a[href="/landing"] span, #kt_footer a[href="/dashboard"]').forEach((n) => {
          n.textContent = id.brandName;
        });
      }
      if (id.brandTagline) {
        const footerSpans = document.querySelectorAll('#kt_footer > div:first-child > span:last-child');
        if (footerSpans[0]) footerSpans[0].textContent = '· ' + id.brandTagline;
      }
      if (id.copyrightText) {
        const landCopy = document.querySelector('#demo10-landing-page footer span.bt-landing-hero-lead');
        if (landCopy) landCopy.textContent = id.copyrightText;
      }
      const banner = ensureAnnouncementBanner();
      if (id.announcementEnabled && id.announcementText) {
        const tone = ['primary', 'success', 'warning', 'info'].includes(id.announcementTone) ? id.announcementTone : 'primary';
        banner.className = `alert alert-${tone} d-flex flex-wrap align-items-center justify-content-center gap-3 py-2 px-4 mb-0 rounded-0 border-0 border-bottom fw-semibold fs-7`;
        banner.replaceChildren();
        banner.appendChild(el('span', null, id.announcementText));
        if (id.announcementCtaLabel && id.announcementCtaUrl) {
          const isSafe = (id.announcementCtaUrl.startsWith('/') && !id.announcementCtaUrl.startsWith('//')) || id.announcementCtaUrl.startsWith('https://');
          if (isSafe) {
            const link = el('a', `btn btn-sm btn-${tone} py-1 px-3 fw-bold`, id.announcementCtaLabel);
            link.href = id.announcementCtaUrl;
            if (id.announcementCtaUrl.startsWith('/')) {
              link.dataset.nav = id.announcementCtaUrl.replace(/^\//, '') || 'landing';
            } else {
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
            }
            banner.appendChild(link);
          }
        }
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    }

    if (ld && landingRoot) {
      const heroBadge = landingRoot.querySelector('.bt-landing-hero-badge');
      if (heroBadge && ld.heroBadge) heroBadge.textContent = ld.heroBadge;

      const heroH1 = landingRoot.querySelector('#bt-landing-home h1');
      if (heroH1 && ld.heroTitle) {
        heroH1.replaceChildren(document.createTextNode(ld.heroTitle + ' '));
        if (ld.heroAccent) {
          heroH1.appendChild(el('span', 'bt-landing-hero-accent d-block mt-1', ld.heroAccent));
        }
      }
      const heroLead = landingRoot.querySelector('#bt-landing-home p.bt-landing-hero-lead');
      if (heroLead && ld.heroSubtitle) heroLead.textContent = ld.heroSubtitle;

      const heroBtns = landingRoot.querySelectorAll('#bt-landing-home .justify-content-center.gap-3 a');
      if (heroBtns[0] && ld.primaryCtaLabel) heroBtns[0].textContent = ld.primaryCtaLabel;
      if (heroBtns[1] && ld.secondaryCtaLabel) heroBtns[1].textContent = ld.secondaryCtaLabel;

      const wfH2 = landingRoot.querySelector('#bt-how-it-works h2.bt-landing-section-title');
      if (wfH2 && ld.workflowTitle) wfH2.textContent = ld.workflowTitle;

      const stepCards = landingRoot.querySelectorAll('#bt-how-it-works .bt-landing-step-card');
      const steps = [
        [ld.step1Title, ld.step1Desc],
        [ld.step2Title, ld.step2Desc],
        [ld.step3Title, ld.step3Desc],
        [ld.step4Title, ld.step4Desc]
      ];
      steps.forEach(([t, d], idx) => {
        const card = stepCards[idx];
        if (!card) return;
        const h3 = card.querySelector('h3');
        const p = card.querySelector('p');
        if (h3 && t) h3.textContent = t;
        if (p && d) p.textContent = d;
      });

      const ctaBanner = landingRoot.querySelector('.bt-landing-cta-banner');
      if (ctaBanner) {
        const divs = ctaBanner.querySelectorAll(':scope > .my-1 > div');
        if (divs[0] && ld.ctaBannerTitle) divs[0].textContent = ld.ctaBannerTitle;
        if (divs[1] && ld.ctaBannerSubtitle) divs[1].textContent = ld.ctaBannerSubtitle;
      }
    }

    if (pa) {
      if (pricingRoot) {
        const pBadge = pricingRoot.querySelector('.badge.badge-light-primary');
        const pHead = pricingRoot.querySelector('h2.fs-2.fw-bolder');
        const pCycle = pricingRoot.querySelector('.bt-pricing-cycle-note') || pricingRoot.querySelector('.bt-pricing-cycle-pill > span:last-child');
        if (pBadge && pa.pricingBadge) pBadge.textContent = pa.pricingBadge;
        if (pHead && pa.pricingHeadline) pHead.textContent = pa.pricingHeadline;
        if (pCycle && pa.pricingCycleNote) pCycle.textContent = pa.pricingCycleNote;

        const pFaqs = pricingRoot.querySelectorAll('.bt-pricing-faq-item');
        [
          [pa.pricingFaq1Q, pa.pricingFaq1A],
          [pa.pricingFaq2Q, pa.pricingFaq2A],
          [pa.pricingFaq3Q, pa.pricingFaq3A]
        ].forEach(([q, a], idx) => {
          const item = pFaqs[idx];
          if (!item) return;
          const s = item.querySelector('.bt-support-faq-q') || item.querySelector('summary');
          const p = item.querySelector('.bt-support-faq-a') || item.querySelector('p');
          if (s && q) s.textContent = q;
          if (p && a) p.textContent = a;
        });
      }

      if (landingRoot) {
        const lFaqs = landingRoot.querySelectorAll('#bt_landing_faq_accordion details');
        [
          [pa.landingFaq1Q, pa.landingFaq1A],
          [pa.landingFaq2Q, pa.landingFaq2A],
          [pa.landingFaq3Q, pa.landingFaq3A]
        ].forEach(([q, a], idx) => {
          const item = lFaqs[idx];
          if (!item) return;
          const s = item.querySelector('summary');
          const p = item.querySelector('p');
          if (s && q) s.textContent = q;
          if (p && a) p.textContent = a;
        });
      }

      if (accountRoot) {
        const authTitle = accountRoot.querySelector('.bt-d10-auth-hero h2');
        const authSub = accountRoot.querySelector('.bt-d10-auth-hero .bt-auth-hero-copy');
        const inSub = accountRoot.querySelector('#bt-auth-signin-pane .text-center .bt-auth-subtitle');
        const upSub = accountRoot.querySelector('#bt-auth-signup-pane .text-center .bt-auth-subtitle');
        if (authTitle && pa.authHeroTitle) authTitle.textContent = pa.authHeroTitle;
        if (authSub && pa.authHeroSubtitle) authSub.textContent = pa.authHeroSubtitle;
        if (inSub && pa.signInSubtitle) inSub.textContent = pa.signInSubtitle;
        if (upSub && pa.signUpSubtitle) upSub.textContent = pa.signUpSubtitle;
      }
    }

    if (cm && typeof cm === 'object') {
      const planForm = document.getElementById('plan-form');
      if (planForm && !planForm.elements.id?.value) {
        if (cm.defaultBusinessSeats && planForm.elements.includedSeats) planForm.elements.includedSeats.value = String(cm.defaultBusinessSeats);
        if (cm.defaultBusinessMaxSeats && planForm.elements.maxSeats) planForm.elements.maxSeats.value = String(cm.defaultBusinessMaxSeats);
        if (cm.defaultExtraSeatPriceVnd != null && planForm.elements.extraSeatPriceVnd) planForm.elements.extraSeatPriceVnd.value = String(cm.defaultExtraSeatPriceVnd);
      }
      const signUpBtn = document.getElementById('kt_sign_up_submit');
      if (signUpBtn && typeof cm.registrationEnabled === 'boolean') {
        signUpBtn.textContent = cm.registrationEnabled ? 'Tạo tài khoản' : 'Đăng ký đang tạm đóng';
      }
    }

    if (wl && typeof wl === 'object') {
      window.__btWorkspaceLimits = wl;
    }

    const oauthCfg = cfg.oauth || cfg.oAuth;
    if (oauthCfg && typeof oauthCfg === 'object') {
      applyOAuthProviders(oauthCfg);
    }

    if (cfg.featureCatalog && typeof cfg.featureCatalog === 'object' && Array.isArray(cfg.featureCatalog.items)) {
      window.BrandTrackerFeatures?.apply?.(cfg.featureCatalog);
    }
  }

  function isOAuthSurfaceRoute() {
    const r = String(document.body?.dataset?.workspaceRoute || '').toLowerCase();
    if (r === 'account' || r === 'sign-in' || r === 'sign-up') return true;
    const p = String(location.pathname || '').toLowerCase();
    const h = String(location.hash || '').toLowerCase();
    return (
      p === '/account' || p.startsWith('/account/') || p === '/sign-in' || p === '/sign-up' ||
      h === '#account' || h === '#sign-in' || h === '#sign-up'
    );
  }

  async function hydratePublicSiteConfig() {
    try {
      const r = await fetch('/api/config/public', { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) {
        if (isOAuthSurfaceRoute()) void hydrateOAuthProviders();
        return;
      }
      const data = await r.json();
      applyPublicSiteConfig(data);
      if ((!data || typeof data !== 'object' || (!data.oauth && !data.oAuth)) && isOAuthSurfaceRoute()) {
        void hydrateOAuthProviders();
      }
    } catch {
      if (isOAuthSurfaceRoute()) void hydrateOAuthProviders();
    } finally {
      window.BrandTrackerFeatures?.markReady?.();
    }
  }

  window.addEventListener('brandtracker:page', () => {
    if (!oauthProvidersState.loaded && isOAuthSurfaceRoute()) {
      void hydrateOAuthProviders();
    }
  });

  window.addEventListener('brandtracker:site-config-updated', () => {
    void hydratePublicSiteConfig();
  });
  void hydratePublicSiteConfig();
})();
