/* ==========================================================================
   BrandTracker · Metronic Demo 10 Native Shell & Workspace Mount
   Replaces the hybrid Tailwind/React shell with authentic Demo 10 DOM
   ========================================================================== */
(() => {
  'use strict';

  const host = document.getElementById('brandtracker-app');
  if (!host) return;

  function ki(name, extraClass = 'fs-2', paths = 2) {
    let spans = '';
    for (let i = 1; i <= paths; i++) spans += `<span class="path${i}"></span>`;
    return `<i class="ki-duotone ki-${name} ${extraClass}" aria-hidden="true">${spans}</i>`;
  }

  host.innerHTML = `
    <div class="bt-d10-shell" id="kt_page_root">
      <!--begin::Demo 10 Header (#kt_header)-->
      <header id="kt_header" class="header header-bg studio-toolbar bt-d10-header d-flex align-items-center justify-content-between gap-3">
        <div class="toolbar-location d-flex align-items-center gap-2 min-w-0">
          <button id="studio-toggle" type="button" class="bt-d10-topbtn bt-d10-icon-only" aria-label="Thu gọn điều hướng" aria-controls="studio-sidebar" aria-expanded="true">
            ${ki('abstract-14', 'fs-2 text-white', 2)}
          </button>
          <a class="metronic-brand d-flex align-items-center gap-3 flex-shrink-0" href="/dashboard" data-nav="dashboard" aria-label="BrandTracker · Tổng quan">
            <img src="/brandtracker.svg" width="32" height="32" alt="" />
            <span class="fw-bold fs-4 tracking-tight text-white">BrandTracker</span>
          </a>
        </div>

        <div class="toolbar-actions d-flex align-items-center gap-2 flex-shrink-0">
          <div class="bt-header-mode-switch bt-hide-mobile" role="group" aria-label="Chế độ hiển thị giao diện">
            <button type="button" class="bt-header-mode-btn" data-bt-mode="basic" aria-pressed="true" title="Chế độ Cơ bản: Giao diện tinh gọn theo luồng làm việc chính">
              ${ki('user', 'fs-4 text-white', 2)}
              <span>Cơ bản</span>
            </button>
            <button type="button" class="bt-header-mode-btn" data-bt-mode="advanced" aria-pressed="false" title="Chế độ Nâng cao: Mở đầy đủ tham số truy xuất, đồ thị 2D/3D và công cụ chuyên sâu">
              ${ki('setting-3', 'fs-4 text-white', 5)}
              <span>Nâng cao</span>
            </button>
          </div>

          <button id="quick-search" type="button" class="bt-d10-topbtn" aria-label="Tìm nhanh">
            ${ki('magnifier', 'fs-3 text-white', 2)}
            <span class="bt-hide-mobile">Tìm nhanh</span>
            <kbd class="bt-hide-mobile">Ctrl K</kbd>
          </button>

          <button id="bt-open-user-guide" type="button" class="bt-d10-topbtn" aria-label="Hướng dẫn sử dụng" title="Hướng dẫn sử dụng" hidden>
            ${ki('question-2', 'fs-3 text-white', 2)}
            <span class="bt-hide-mobile">Hướng dẫn</span>
          </button>

          <button id="bt-notifications-trigger" type="button" class="bt-d10-topbtn bt-d10-icon-only position-relative" aria-label="Thông báo email" title="Thông báo email" hidden>
            ${ki('notification-bing', 'fs-2 text-white', 3)}
            <span class="bullet bullet-dot bg-success h-6px w-6px position-absolute top-0 end-0 mt-2 me-2" aria-hidden="true"></span>
          </button>

          <a href="/account" data-route="account" class="bt-d10-topbtn bt-d10-icon-only metronic-account-shortcut" aria-label="Tài khoản" title="Tài khoản">
            ${ki('user', 'fs-2 text-white', 2)}
          </a>

          <button id="theme-toggle" type="button" class="bt-d10-topbtn bt-d10-icon-only" aria-label="Đổi giao diện sáng tối"></button>

          <a href="/crm" data-nav="crm" class="bt-d10-cta bt-hide-mobile" title="Mở không gian xử lý vấn đề thương hiệu">
            ${ki('plus-square', 'fs-3 text-white', 3)}
            <span>Tạo hồ sơ</span>
          </a>

          <a href="/launcher" data-nav="launcher" data-bt-feature="nav.launcher" class="bt-d10-topbtn bt-d10-icon-only" title="Trung tâm khởi chạy (Launcher)" aria-label="Mở trung tâm khởi chạy">
            ${ki('element-11', 'fs-2 text-white', 4)}
          </a>
        </div>
      </header>
      <!--end::Demo 10 Header-->

      <div class="bt-d10-body">
        <!--begin::Demo 10 Floating Rounded Aside (#studio-sidebar)-->
        <aside id="studio-sidebar" class="aside bt-d10-aside" aria-label="Thanh bên không gian làm việc">
          <div class="bt-d10-aside-scroll" id="kt_aside_menu_wrapper">
            <!--begin::Dashboards Accordion (Metronic Demo 10 menu-accordion)-->
            <div class="menu menu-column menu-rounded menu-sub-indention menu-active-bg fw-semibold mb-1" data-bt-menu-root="dashboards">
              <div data-kt-menu-trigger="click" class="menu-item menu-accordion" data-bt-accordion="dashboard">
                <span class="menu-link bt-d10-acc-head" data-bt-acc-trigger="dashboard" role="button" tabindex="0" aria-expanded="false">
                  <span class="menu-icon">${ki('element-11', 'fs-2', 4)}</span>
                  <span class="menu-title">Dashboards</span>
                  <span class="menu-arrow"></span>
                </span>
                <div class="menu-sub menu-sub-accordion">
                  <div class="menu-item">
                    <a href="/dashboard" data-nav="dashboard" class="menu-link" id="bt-aside-dashboard-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Tổng quan Dashboard</span>
                    </a>
                  </div>
                  <div class="menu-item" data-bt-feature="nav.launcher">
                    <a href="/launcher" data-nav="launcher" class="menu-link" id="bt-aside-launcher-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Trung tâm khởi chạy</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
            <!--end::Dashboards Accordion-->

            <p class="bt-d10-menu-heading">Không gian làm việc</p>
            <!--begin::Primary Workspace Menu with Authentic Demo 10 Accordions
                NOTE: Preserves exact 5 <a> elements inside #workspace-primary-nav for E2E contracts;
                sub-pages inside #workspace-primary-nav use <button class="menu-link" data-nav="...">
                styled identically to Metronic Demo 10 .menu-sub .menu-link with .bullet-dot! -->
            <nav id="workspace-primary-nav" class="menu menu-column menu-rounded menu-sub-indention menu-active-bg fw-semibold" aria-label="Điều hướng chính">
              <!-- 1. Thương hiệu -->
              <div class="menu-item">
                <a href="/brands" data-route="brands" class="menu-link bt-d10-nav-link" title="Thương hiệu">
                  <span class="menu-icon">${ki('shop', 'fs-2', 5)}</span>
                  <span class="menu-title">Thương hiệu</span>
                </a>
              </div>

              <!-- 2. Theo dõi & thu thập (Accordion with sub-pages: /research, /collect, /collected, /sources, /audiences) -->
              <div data-kt-menu-trigger="click" class="menu-item menu-accordion show" data-bt-accordion="collection">
                <div class="bt-d10-acc-row">
                  <a href="/research" data-route="research" class="menu-link bt-d10-nav-link flex-grow-1" title="Theo dõi & thu thập">
                    <span class="menu-icon">${ki('shield-search', 'fs-2', 2)}</span>
                    <span class="menu-title">Theo dõi &amp; thu thập</span>
                  </a>
                  <button type="button" class="bt-d10-acc-toggle" data-bt-acc-trigger="collection" aria-label="Thu gọn hoặc mở rộng Theo dõi & thu thập" aria-expanded="true">
                    <span class="menu-arrow"></span>
                  </button>
                </div>
                <div class="menu-sub menu-sub-accordion show">
                  <div class="menu-item">
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="research">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Thu thập tự động</span>
                    </button>
                  </div>
                  <div class="menu-item">
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="collect">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Thu thập thủ công</span>
                    </button>
                  </div>
                  <div class="menu-item" data-bt-local-only="true" data-bt-feature="nav.audiencesAndSources" hidden>
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="sources">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Nhập URL &amp; kỹ thuật nguồn</span>
                    </button>
                  </div>
                  <div class="menu-item" data-bt-admin-sub="true" data-bt-feature="nav.audiencesAndSources">
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="audiences">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Nhóm cộng đồng</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- 3. Phản hồi -->
              <div class="menu-item">
                <a href="/conversations" data-route="conversations" class="menu-link bt-d10-nav-link" title="Phản hồi">
                  <span class="menu-icon">${ki('message-text-2', 'fs-2', 3)}</span>
                  <span class="menu-title">Phản hồi</span>
                </a>
              </div>

              <!-- 4. Phân tích (Inline results on /explore + optional /graph) -->
              <div data-kt-menu-trigger="click" class="menu-item menu-accordion" data-bt-accordion="analysis">
                <div class="bt-d10-acc-row">
                  <a href="/explore" data-route="explore" class="menu-link bt-d10-nav-link flex-grow-1" title="Phân tích">
                    <span class="menu-icon">${ki('chart-simple-2', 'fs-2', 4)}</span>
                    <span class="menu-title">Phân tích</span>
                  </a>
                  <button type="button" class="bt-d10-acc-toggle" data-bt-acc-trigger="analysis" aria-label="Thu gọn hoặc mở rộng Phân tích" aria-expanded="false">
                    <span class="menu-arrow"></span>
                  </button>
                </div>
                <div class="menu-sub menu-sub-accordion">
                  <div class="menu-item">
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="explore">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Phân tích phản hồi</span>
                    </button>
                  </div>
                  <div class="menu-item" data-bt-expert="true" data-bt-feature="nav.evidenceGraph">
                    <button type="button" class="menu-link bt-d10-sub-btn" data-nav="graph">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Đồ thị bằng chứng 2D/3D</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- 5. Vấn đề & hành động -->
              <div class="menu-item">
                <a href="/crm" data-route="crm" class="menu-link bt-d10-nav-link" title="Vấn đề & hành động">
                  <span class="menu-icon">${ki('check-square', 'fs-2', 2)}</span>
                  <span class="menu-title">Vấn đề &amp; hành động</span>
                </a>
              </div>
            </nav>
            <!--end::Primary Workspace Menu-->

            <p class="bt-d10-menu-heading">Tài khoản &amp; Hệ thống</p>
            <div class="menu menu-column menu-rounded menu-sub-indention menu-active-bg fw-semibold">
              <div class="menu-item">
                <a href="/pricing" data-route="pricing" class="menu-link bt-d10-nav-link" title="Gói dịch vụ">
                  <span class="menu-icon">${ki('wallet', 'fs-2', 4)}</span>
                  <span class="menu-title">Gói dịch vụ</span>
                </a>
              </div>
              <div class="menu-item">
                <a href="/billing" data-route="billing" class="menu-link bt-d10-nav-link" title="Thanh toán & Hóa đơn">
                  <span class="menu-icon">${ki('bill', 'fs-2', 6)}</span>
                  <span class="menu-title">Thanh toán &amp; Hóa đơn</span>
                </a>
              </div>

              <!-- Quản trị hệ thống Accordion (Admin only) -->
              <div id="bt-admin-accordion" data-kt-menu-trigger="click" class="menu-item menu-accordion" data-bt-accordion="admin" hidden>
                <div class="bt-d10-acc-row">
                  <a href="/admin" id="admin-nav" data-route="admin" class="menu-link bt-d10-nav-link flex-grow-1" title="Quản trị">
                    <span class="menu-icon">${ki('setting-2', 'fs-2', 2)}</span>
                    <span class="menu-title">Quản trị hệ thống</span>
                  </a>
                  <button type="button" class="bt-d10-acc-toggle" data-bt-acc-trigger="admin" aria-label="Thu gọn hoặc mở rộng Quản trị hệ thống" aria-expanded="false">
                    <span class="menu-arrow"></span>
                  </button>
                </div>
                <div class="menu-sub menu-sub-accordion">
                  <div class="menu-item">
                    <a href="/admin" data-nav="admin" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Tổng quan quản trị</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/customers" data-nav="admin/customers" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Khách hàng</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/plans" data-nav="admin/plans" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Gói dịch vụ &amp; ưu đãi</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/orders" data-nav="admin/orders" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Đơn hàng &amp; đối soát</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/system-config" data-nav="admin/system-config" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Thông số &amp; Nội dung (CMS)</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/collection" data-nav="admin/collection" class="menu-link">
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Thu thập, Nguồn &amp; Cookie</span>
                    </a>
                  </div>
                  <div class="menu-item">
                    <a href="/admin/widgets" id="admin-widgets-nav" data-nav="admin/widgets" class="menu-link" data-bt-expert="true" hidden>
                      <span class="menu-bullet"><span class="bullet bullet-dot"></span></span>
                      <span class="menu-title">Thư viện 175 Widget</span>
                    </a>
                  </div>
                </div>
              </div>

              <div class="menu-item">
                <a href="/account" id="account-nav" data-route="account" class="menu-link bt-d10-nav-link" title="Tài khoản">
                  <span class="menu-icon">${ki('user-square', 'fs-2', 3)}</span>
                  <span class="menu-title" id="account-nav-label">Tài khoản</span>
                </a>
              </div>
            </div>
          </div>

          <!--begin::Demo 10 User Panel Footer-->
          <div class="bt-d10-user-panel" id="kt_aside_footer">
            <div class="d-flex align-items-center gap-3 min-w-0 flex-grow-1 overflow-hidden">
              <div class="bt-d10-avatar" id="bt-aside-user-monogram" aria-hidden="true">BT</div>
              <div class="min-w-0 flex-grow-1 overflow-hidden">
                <a href="/account" data-nav="account" class="fw-bold text-truncate d-block text-decoration-none" style="color:var(--bt-d10-text)" id="bt-aside-user-name">Khách</a>
                <span class="d-block text-truncate" style="font-size:12px;color:var(--bt-d10-muted)" id="bt-aside-user-role">Chưa đăng nhập</span>
              </div>
            </div>
            <a href="/account" data-nav="account" class="btn btn-sm btn-icon btn-light flex-shrink-0" title="Thiết lập tài khoản" aria-label="Thiết lập tài khoản">
              ${ki('gear', 'fs-3', 2)}
            </a>
          </div>
          <!--end::Demo 10 User Panel Footer-->
        </aside>
        <!--end::Aside-->

        <!--begin::Demo 10 Wrapper-->
        <div class="bt-d10-wrapper" id="kt_wrapper">
          <div id="kt_toolbar" class="bt-d10-toolbar">
            <div class="min-w-0">
              <h1 id="studio-route-title" class="bt-d10-page-title">Thương hiệu</h1>
              <ul class="breadcrumb" aria-label="Đường dẫn trang">
                <li><a href="/dashboard" data-nav="dashboard">BrandTracker</a></li>
                <li aria-hidden="true">·</li>
                <li id="bt-breadcrumb-section">Không gian làm việc</li>
                <li aria-hidden="true">·</li>
                <li id="bt-breadcrumb-current" class="fw-semibold" style="color:var(--bt-d10-text)">Thương hiệu</li>
              </ul>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-2" id="bt-toolbar-cta-group">
              <a href="/collect" data-nav="collect" id="bt-toolbar-secondary" class="btn btn-sm btn-light fw-semibold">
                ${ki('cloud-download', 'fs-4 me-1', 2)}<span>Thu thập mới</span>
              </a>
              <a href="/brands" data-nav="brands" id="bt-toolbar-primary" class="btn btn-sm btn-primary fw-semibold">
                ${ki('shop', 'fs-4 me-1 text-white', 5)}<span>Danh bạ thương hiệu</span>
              </a>
            </div>
          </div>

          <div id="kt_content" class="flex-grow-1 min-w-0">
            <main id="main" class="min-w-0">
              <nav id="workspace-context-nav" aria-label="Các chức năng trong khu vực" hidden></nav>
              <div id="message" role="alert" aria-live="polite" class="mb-3 fw-semibold" style="color:var(--bt-d10-primary)"></div>

              <!-- 0. Demo 10 Public Landing View (Guest Index) -->
              <section class="page-view" data-page="landing" id="demo10-landing-page" hidden></section>

              <!-- 1. Demo 10 Dashboard View -->
              <section class="page-view" data-page="dashboard" id="demo10-dashboard-page" hidden></section>

              <!-- 2. Demo 10 Launcher View -->
              <section class="page-view" data-page="launcher" id="demo10-launcher-page" hidden></section>

              <!-- 3. Explore Hero (hidden by Single Page Header rule; preserved in DOM for legacy refs) -->
              <section class="hero page-view mb-3" data-page="explore" hidden>
                <div class="card card-flush bt-explore-hero-card">
                  <div class="card-body py-3 px-4">
                    <h1 class="fs-4 fw-bolder mb-1">Theo dõi vấn đề. Cải thiện thương hiệu.</h1>
                    <p class="hero-description text-muted mb-0">Thu gom phản hồi về thương hiệu, doanh nghiệp và cá nhân có thương hiệu.</p>
                  </div>
                </div>
              </section>

              <section id="discovery" class="discovery card card-flush mb-4">
                <div class="card-header py-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2 bt-discovery-card-head bt-focal-card-head">
                  <div class="d-flex align-items-center gap-3 min-w-0">
                    <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
                      <span class="symbol-label bg-light-primary text-primary">${ki('chart-simple-2', 'fs-2 text-primary', 4)}</span>
                    </span>
                    <div class="min-w-0">
                      <h2 class="card-label fw-bolder fs-5 mb-0">Phân tích vấn đề &amp; đề xuất cải thiện</h2>
                    </div>
                  </div>
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <button type="button" id="bt-explore-template-btn" class="secondary bt-compact-btn">${ki('bookmark-2', 'fs-5 me-1 text-primary', 2)}<span>Mẫu câu hỏi</span></button>
                    <a href="/crm" data-nav="crm" class="secondary bt-compact-btn">Hồ sơ CRM →</a>
                  </div>
                </div>
                <div class="card-body">
                  <h2 class="results-heading fs-4 fw-bold mb-3" hidden>Vấn đề &amp; bằng chứng</h2>
                  <form id="discovery-form" autocomplete="off" class="discovery-form">
                    <div class="discovery-input d-flex align-items-center gap-2 mb-3">
                      <span class="search-icon d-inline-flex align-items-center ps-2" aria-hidden="true">${ki('magnifier', 'fs-3 text-muted', 2)}</span>
                      <input id="discovery-query" name="bt_discovery_query" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="form-control form-control-solid flex-grow-1" required maxlength="500" placeholder="Khách hàng đang phản ánh vấn đề gì và nên cải thiện thế nào?" aria-label="Câu hỏi nghiên cứu" />
                      <kbd class="badge badge-light">Ctrl K</kbd>
                    </div>
                    <div class="search-options d-flex flex-wrap align-items-center gap-2 mb-3">
                      <label class="pill-select">
                        <select id="discovery-source" aria-label="Nguồn bằng chứng" class="form-select form-select-sm form-select-solid">
                          <option value="">Tất cả nguồn</option>
                          <option value="reddit-archive">Reddit archive</option>
                          <option value="hackernews">Hacker News</option>
                          <option value="youtube">YouTube</option>
                          <option value="tiktok">TikTok</option>
                          <option value="threads">Threads</option>
                          <option value="facebook">Facebook</option>
                          <option value="reddit">Reddit live</option>
                          <option value="fixture">Dữ liệu mô phỏng</option>
                          <option value="legacy">Dữ liệu đã nhập</option>
                        </select>
                      </label>
                      <label class="pill-select">
                        <select id="discovery-audience" aria-label="Nhóm nghiên cứu" class="form-select form-select-sm form-select-solid">
                          <option value="">Tất cả cộng đồng</option>
                        </select>
                      </label>
                      <label class="pill-select">
                        <select id="discovery-intent" aria-label="Mục đích nghiên cứu" class="form-select form-select-sm form-select-solid">
                          <option value="">Mọi góc nhìn</option>
                          <option value="pain">Khó khăn được nêu</option>
                          <option value="needs">Nhu cầu</option>
                          <option value="solutions">Giải pháp được nhắc</option>
                          <option value="counterexamples">Ý kiến phản biện</option>
                          <option value="questions">Câu hỏi</option>
                          <option value="entities">Sản phẩm / đối tượng</option>
                        </select>
                      </label>
                      <button type="button" class="secondary filter-toggle" data-nav="audiences">Tạo nhóm</button>
                      <button id="toggle-filters" class="secondary filter-toggle" type="button" aria-expanded="false" aria-controls="discovery-filters">Bộ lọc nâng cao</button>
                      <span class="hint text-muted">Tìm trong dữ liệu đã phân tích</span>
                    </div>
                    <div id="studio-active-filters" class="studio-active-filters d-flex flex-wrap gap-2 mb-2" aria-label="Bộ lọc đang áp dụng"></div>
                    <div id="discovery-filters" class="filters row g-3 mb-4" hidden>
                      <label class="col-md-3">Bằng chứng từ ngày<input id="discovery-from" type="date" class="form-control form-control-solid mt-1" /></label>
                      <label class="col-md-3">Đến trước ngày<input id="discovery-to" type="date" class="form-control form-control-solid mt-1" /></label>
                      <label class="col-md-3">Nhóm vấn đề
                        <select id="discovery-category" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả nhóm</option>
                          <option value="Cost">Chi phí</option>
                          <option value="Performance">Hiệu năng</option>
                          <option value="Reliability">Độ ổn định</option>
                          <option value="Availability">Khả năng tiếp cận</option>
                          <option value="Privacy">Quyền riêng tư</option>
                          <option value="UX">Trải nghiệm sử dụng</option>
                          <option value="Safety">An toàn</option>
                          <option value="Workflow">Quy trình làm việc</option>
                          <option value="Other">Khác</option>
                        </select>
                      </label>
                      <label class="col-md-3">Góc nhìn người viết
                        <select id="discovery-stance" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả góc nhìn</option>
                          <option value="ReportsProblem">Nêu vấn đề / nhu cầu</option>
                          <option value="Agrees">Đồng tình</option>
                          <option value="Contradicts">Phản biện</option>
                          <option value="SuggestsSolution">Đề xuất giải pháp</option>
                          <option value="Asks">Đặt câu hỏi</option>
                          <option value="Unknown">Chưa rõ</option>
                        </select>
                      </label>
                      <label class="col-md-3">Cảm xúc
                        <select id="discovery-sentiment" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả cảm xúc</option>
                          <option value="Negative">Tiêu cực</option>
                          <option value="Neutral">Trung lập</option>
                          <option value="Positive">Tích cực</option>
                          <option value="Mixed">Nhiều cảm xúc</option>
                          <option value="Unknown">Chưa rõ</option>
                        </select>
                      </label>
                      <label class="col-md-3">Thông tin muốn tìm
                        <select id="discovery-claim" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả thông tin</option>
                          <option value="Need">Nhu cầu</option>
                          <option value="Solution">Giải pháp đã nhắc đến</option>
                          <option value="Impact">Ảnh hưởng / hậu quả</option>
                          <option value="Entity">Sản phẩm / đối tượng</option>
                        </select>
                      </label>
                      <label class="col-md-3">Chủ đề đã gán
                        <input id="discovery-topic" name="bt_discovery_topic" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" maxlength="250" placeholder="Ví dụ: Công nghệ" list="topic-suggestions" class="form-control form-control-solid mt-1" />
                        <datalist id="topic-suggestions">
                          <option value="Công nghệ"></option><option value="Kinh doanh"></option><option value="Tài chính"></option>
                          <option value="Giáo dục"></option><option value="Sức khỏe"></option><option value="Di chuyển"></option><option value="Giải trí &amp; đời sống"></option>
                        </datalist>
                      </label>
                      <label class="col-md-3">Cộng đồng / kênh<input id="discovery-community" name="bt_discovery_community" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" maxlength="200" placeholder="Tên cộng đồng hoặc mã kênh" class="form-control form-control-solid mt-1" /></label>
                      <label class="col-md-4">Loại nội dung
                        <select id="discovery-kind" class="form-select form-select-solid mt-1">
                          <option value="">Bài viết và bình luận</option>
                          <option value="Post">Bài viết</option>
                          <option value="Comment">Bình luận / phản hồi</option>
                        </select>
                      </label>
                      <label class="col-md-4">Người viết đang nói về ai?
                        <select id="discovery-experience" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả</option>
                          <option value="self">AI: trải nghiệm bản thân</option>
                          <option value="other">AI: trải nghiệm người khác</option>
                          <option value="unknown">AI: chưa xác định</option>
                        </select>
                      </label>
                      <label class="col-md-4">Ngữ cảnh đã thu thập
                        <select id="discovery-context" class="form-select form-select-solid mt-1">
                          <option value="">Tất cả</option>
                          <option value="true">Đủ theo giới hạn xử lý</option>
                          <option value="false">Còn thiếu ngữ cảnh</option>
                        </select>
                      </label>
                      <div class="filter-reset col-12 d-flex align-items-center gap-3">
                        <button type="button" id="reset-discovery-filters" class="secondary">Xóa bộ lọc</button>
                        <span class="hint text-muted">Nhãn AI cần được kiểm tra cùng lời gốc.</span>
                      </div>
                    </div>
                    <div class="search-bottom d-flex flex-wrap align-items-center justify-content-between gap-3 pt-2 border-top">
                      <span class="text-muted">Đối chiếu từ trích dẫn thực tế</span>
                      <button id="discovery-submit" type="submit" class="btn btn-primary">Tìm kiếm</button>
                    </div>
                  </form>
                  <div class="connection d-flex align-items-center gap-2 mt-3 pt-2 border-top">
                    <span class="bullet bullet-dot bg-success h-8px w-8px"></span>
                    <span id="status" class="text-muted">Đang kết nối dữ liệu…</span>
                  </div>
                </div>
              </section>

              <!-- 4. Inline Analysis & Collection Results (rendered directly on /explore and /collect) -->
              <section id="bt-inline-results-zone" class="page-view bt-inline-results mb-4" data-page="problems" hidden>
                <div class="results-layout">
                  <div>
                    <section class="insight-summary card card-flush bt-focal-primary-card mb-4">
                      <div class="card-body py-4 px-5">
                        <div class="d-flex flex-wrap align-items-start justify-content-between gap-3">
                          <div class="d-flex align-items-start gap-3 min-w-0 flex-grow-1">
                            <span class="symbol symbol-45px flex-shrink-0" aria-hidden="true">
                              <span class="symbol-label bg-light-primary text-primary">${ki('verify', 'fs-2x text-primary', 2)}</span>
                            </span>
                            <div class="min-w-0 flex-grow-1">
                              <h2 id="discovery-title" class="fs-4 fw-bolder mb-1">Phân tích phản hồi đã thu thập</h2>
                              <p id="discovery-status" role="status" class="text-muted mb-0">Nhập câu hỏi để tìm trong các hội thoại đã được phân tích.</p>
                            </div>
                          </div>
                          <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                            <a href="/crm" data-nav="crm" class="btn btn-sm btn-primary fw-bold bt-compact-btn">${ki('check-square', 'fs-5 me-1 text-white', 2)}<span>Hồ sơ CRM →</span></a>
                          </div>
                        </div>
                        <details class="search-scope-details mt-2">
                          <summary class="fw-semibold cursor-pointer">Xem phạm vi dữ liệu tìm kiếm</summary>
                          <div class="summary-stats d-flex flex-wrap gap-5 mt-3">
                            <div><strong id="found-count" class="fs-4 d-block">—</strong><span class="text-muted">Kết quả trả về</span></div>
                            <div><strong id="indexed-count" class="fs-4 d-block">—</strong><span class="text-muted">Đoạn đã phân tích</span></div>
                            <div><strong id="vector-count" class="fs-4 d-block">—</strong><span class="text-muted">Có thể tìm theo ngữ nghĩa</span></div>
                          </div>
                        </details>
                      </div>
                    </section>
                    <button id="open-discovery-network" type="button" class="secondary mb-3" hidden>Xem mạng liên kết kết quả ↗</button>
                    <details class="studio-summary mb-3">
                      <summary class="fw-semibold">Phân loại kết quả</summary>
                      <section id="discovery-overview" class="panel evidence-overview card card-body mt-2" hidden aria-label="Tổng quan kết quả đã trả về"></section>
                    </details>
                    <details class="studio-summary mb-4">
                      <summary class="fw-semibold">Tổng hợp nhu cầu &amp; góc nhìn</summary>
                      <section id="research-brief" class="panel research-brief card card-body mt-2" hidden aria-label="Bản đánh giá cơ hội từ bằng chứng"></section>
                    </details>
                    <div class="section-title result-tabs d-flex align-items-center justify-content-between mb-3">
                      <div class="d-flex align-items-center gap-2">
                        <span class="symbol symbol-30px flex-shrink-0" aria-hidden="true">
                          <span class="symbol-label bg-light-primary text-primary">${ki('abstract-26', 'fs-4 text-primary', 2)}</span>
                        </span>
                        <h2 class="fs-5 fw-bold mb-0">Kết quả đối chiếu</h2>
                      </div>
                      <button type="button" class="secondary" id="aside-filter" hidden>Tinh chỉnh bộ lọc</button>
                    </div>
                    <div id="evidence-selection" class="evidence-selection" role="status" tabindex="-1"></div>
                    <div id="discovery-results"></div>
                  </div>
                  <aside class="studio-inspector card card-flush" id="studio-inspector" aria-labelledby="studio-inspector-title" hidden>
                    <div class="card-header inspector-heading d-flex align-items-center justify-content-between gap-2">
                      <div class="d-flex align-items-center gap-2">
                        <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                          <span class="symbol-label bg-light-primary text-primary">${ki('shield-tick', 'fs-3 text-primary', 2)}</span>
                        </span>
                        <div>
                          <span class="eyebrow fw-bold text-uppercase d-block">ĐỐI CHIẾU NGUỒN GỐC</span>
                          <h2 id="studio-inspector-title" class="fs-5 fw-bold mb-0" tabindex="-1">Bằng chứng</h2>
                        </div>
                      </div>
                      <button id="studio-inspector-close" type="button" class="studio-icon-button btn btn-sm btn-icon btn-light" aria-label="Đóng bằng chứng" data-icon="close"></button>
                    </div>
                    <div id="studio-inspector-content" class="card-body"></div>
                  </aside>
                </div>
              </section>

              <section class="page-view home-content" data-page="explore">
                <div class="row g-4 align-items-start bt-explore-lower-grid">
                  <div class="col-lg-7">
                    <section class="recent-section card card-flush h-100">
                      <div class="card-header py-3 px-4 d-flex align-items-center justify-content-between gap-2">
                        <div class="d-flex align-items-center gap-2">
                          <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                            <span class="symbol-label bg-light-info text-info">${ki('messages', 'fs-3 text-info', 5)}</span>
                          </span>
                          <h2 class="card-title fs-5 fw-bold mb-0">Hội thoại gần đây</h2>
                        </div>
                        <button type="button" class="secondary bt-compact-btn" data-nav="conversations">Xem tất cả →</button>
                      </div>
                      <div class="card-body py-3 px-4 bt-explore-recent-scroll">
                        <div id="home-recent" class="row g-3">
                          <div class="empty text-muted">Đang tải hội thoại đã thu thập…</div>
                        </div>
                      </div>
                    </section>
                  </div>
                  <div class="col-lg-5" id="bt-explore-history-slot"></div>
                </div>
              </section>

              <!-- 5. Conversations Library (pages/user-profile/overview.html Feeds + apps/projects/project.html CountUp Stats) -->
              <section class="page-view" data-page="conversations" hidden>
                <form id="search-form" autocomplete="off" class="panel card card-flush bt-conv-hub-card bt-focal-primary-card mb-3">
                  <div class="card-body py-3 px-4">
                    <div class="page-heading d-flex flex-wrap align-items-center justify-content-between gap-3 pb-2 mb-2 border-bottom">
                      <div class="d-flex align-items-center gap-3 min-w-0">
                        <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
                          <span class="symbol-label bg-light-info text-info">${ki('message-text-2', 'fs-3 text-info', 3)}</span>
                        </span>
                        <div class="min-w-0">
                          <h2 class="fs-5 fw-bolder mb-0">Kho Hội thoại &amp; Cây Bình luận đã lưu</h2>
                        </div>
                      </div>
                      <div class="d-flex flex-wrap align-items-center gap-2">
                        <div class="border border-dashed rounded py-1 px-3 d-inline-flex align-items-center gap-2 bg-body">
                          <span aria-hidden="true">${ki('document', 'fs-5 text-primary', 2)}</span>
                          <span class="fs-8 fw-semibold"><strong class="me-1 fs-7 fw-bolder" id="bt-conv-stat-total">0</strong><span class="text-muted">phạm vi</span></span>
                        </div>
                        <div class="border border-dashed rounded py-1 px-3 d-inline-flex align-items-center gap-2 bg-body">
                          <span aria-hidden="true">${ki('messages', 'fs-5 text-info', 5)}</span>
                          <span class="fs-8 fw-semibold"><strong class="me-1 fs-7 fw-bolder" id="bt-conv-stat-comments">0</strong><span class="text-muted">bình luận trang</span></span>
                        </div>
                        <div class="border border-dashed rounded py-1 px-3 d-inline-flex align-items-center gap-2 bg-body">
                          <span aria-hidden="true">${ki('like', 'fs-5 text-success', 2)}</span>
                          <span class="fs-8 fw-semibold"><strong class="me-1 fs-7 fw-bolder" id="bt-conv-stat-likes">0</strong><span class="text-muted">tương tác trang</span></span>
                        </div>
                        <span class="badge badge-light-primary fw-bold" id="bt-conv-stat-source">Tất cả nguồn</span>
                        <button type="button" class="btn btn-sm btn-primary fw-bold" data-native-search="">${ki('cloud-download', 'fs-4 me-1 text-white', 2)}Tìm bài mới →</button>
                      </div>
                    </div>

                    <div class="searchbar d-flex flex-wrap align-items-center gap-2 mb-2">
                      <input id="query" name="bt_conv_query" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="form-control form-control-sm form-control-solid" style="flex:1 1 170px;min-width:150px" placeholder="Tìm từ khóa trong nội dung…" aria-label="Từ khóa tìm hội thoại" />
                      <select id="source" aria-label="Nguồn hội thoại" class="form-select form-select-sm form-select-solid" style="width:130px">
                        <option value="">Tất cả nguồn</option>
                        <option value="reddit-archive">Reddit archive</option>
                        <option value="hackernews">Hacker News</option>
                        <option value="youtube">YouTube</option>
                        <option value="tiktok">TikTok</option>
                        <option value="threads">Threads</option>
                        <option value="facebook">Facebook</option>
                        <option value="reddit">Reddit live</option>
                        <option value="legacy">Dữ liệu đã nhập</option>
                        <option value="fixture">Dữ liệu mô phỏng</option>
                      </select>
                      <select id="kind" aria-label="Tìm từ khóa trong" class="form-select form-select-sm form-select-solid" style="width:140px">
                        <option value="">Bài viết + bình luận</option>
                        <option value="Comment">Bình luận / phản hồi</option>
                        <option value="Post">Bài viết</option>
                      </select>
                      <input id="community" name="bt_conv_community" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" aria-label="Cộng đồng hoặc kênh" class="form-control form-control-sm form-control-solid" style="width:130px" placeholder="Cộng đồng / kênh" />
                      <input id="topic-filter" name="bt_conv_topic" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" aria-label="Chủ đề" class="form-control form-control-sm form-control-solid" style="width:120px" placeholder="Chủ đề" />
                      <button type="submit" class="btn btn-sm btn-primary fw-bold">Tìm hội thoại →</button>
                    </div>

                    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <ul class="nav nav-line-tabs nav-line-tabs-2x border-transparent fs-8 fw-bold" id="bt-conv-quick-sources" aria-label="Lọc nhanh theo nền tảng">
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1 me-3 active" data-conv-src="">Tất cả</button></li>
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1 me-3" data-conv-src="youtube">YouTube</button></li>
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1 me-3" data-conv-src="facebook">Facebook</button></li>
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1 me-3" data-conv-src="tiktok">TikTok</button></li>
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1 me-3" data-conv-src="threads">Threads</button></li>
                        <li class="nav-item"><button type="button" class="nav-link bt-dash-tab-btn py-1" data-conv-src="reddit">Reddit</button></li>
                      </ul>
                      <div class="conversation-list-controls d-flex flex-wrap align-items-center gap-2">
                        <span class="conversation-sort-note hint text-muted fs-8 mb-0">Mới → cũ</span>
                        <span id="result-count" class="text-muted fs-8 fw-semibold"></span>
                        <label class="d-flex align-items-center gap-2 text-nowrap fs-8 fw-semibold">Sắp xếp
                          <select id="conversation-sort" class="form-select form-select-sm form-select-solid">
                            <option value="newest">Ngày đăng mới nhất</option>
                            <option value="collected">Vừa thu thập</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  </div>
                </form>
                <div id="feedback-search-motion"></div>
                <div id="results" class="d-grid gap-2"></div>
                <div class="pagination d-flex align-items-center justify-content-center gap-3 mt-3">
                  <button id="prev" type="button" class="secondary" disabled>← Trước</button>
                  <span id="page-label" class="fw-bold">Trang 1</span>
                  <button id="next" type="button" class="secondary" disabled>Sau →</button>
                </div>
              </section>

              <!-- 6. Audiences (Zero-Scroll 2-Column Workspace — Silent Focal + Keyword Labels) -->
              <section class="page-view" data-page="audiences" hidden>
                <div class="card card-flush bt-audiences-header-card mb-2">
                  <div class="card-body py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div class="d-flex flex-wrap align-items-center gap-2 min-w-0">
                      <span class="badge badge-light-primary fw-bold" id="bt-aud-stat-saved">0 nhóm đã lưu</span>
                      <span class="badge badge-light fw-semibold" id="bt-aud-stat-catalog">0 cộng đồng trong kho</span>
                    </div>
                    <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                      <a href="/explore" data-nav="explore" class="btn btn-sm btn-primary fw-bold bt-compact-btn">${ki('chart-simple-2', 'fs-5 me-1 text-white', 4)}<span>Lọc tại Phân tích →</span></a>
                      <a href="/conversations" data-nav="conversations" class="secondary bt-compact-btn">Thư viện hội thoại →</a>
                    </div>
                  </div>
                </div>

                <div class="row g-4 align-items-start bt-audiences-workspace">
                  <div class="col-lg-5 d-flex flex-column gap-3">
                    <section class="panel card card-flush bt-aud-builder-card bt-focal-primary-card">
                      <div class="card-header min-h-40px py-2 px-4 border-bottom bt-focal-card-head">
                        <div class="d-flex align-items-center justify-content-between w-100 gap-2">
                          <div class="d-flex align-items-center gap-2">
                            <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                              <span class="symbol-label bg-light-primary text-primary">${ki('people', 'fs-3 text-primary', 5)}</span>
                            </span>
                            <h2 class="fs-5 fw-bold mb-0">Tạo nhóm</h2>
                          </div>
                          <span id="audience-draft-count" class="badge badge-light fw-semibold" role="status">0/30 đã chọn</span>
                        </div>
                      </div>
                      <div class="card-body py-3 px-4">
                        <form id="audience-form" autocomplete="off" class="d-grid gap-2">
                          <label class="fs-8 fw-semibold">Tên nhóm
                            <input id="audience-name" name="bt_audience_name" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="form-control form-control-sm form-control-solid mt-1" required maxlength="120" placeholder="Ví dụ: Viễn thông &amp; Internet" />
                          </label>
                          <div class="row g-2 align-items-end">
                            <label class="col-sm-4 fs-8 fw-semibold">Nguồn
                              <select id="audience-source" class="form-select form-select-sm form-select-solid mt-1">
                                <option value="reddit-archive">Reddit archive</option>
                                <option value="reddit">Reddit live</option>
                                <option value="hackernews">Hacker News</option>
                                <option value="youtube">YouTube</option>
                                <option value="tiktok">TikTok</option>
                                <option value="threads">Threads</option>
                                <option value="facebook">Facebook</option>
                                <option value="fixture">Dữ liệu mô phỏng</option>
                                <option value="legacy">Dữ liệu đã nhập</option>
                              </select>
                            </label>
                            <label class="col-sm-5 fs-8 fw-semibold"><span class="d-inline-flex align-items-center">Tên kênh<span class="lh-1 ms-1 cursor-pointer" tabindex="0" data-bs-toggle="popover" data-bs-trigger="hover focus" data-bs-placement="right" data-bs-content="Nhập đúng mã kênh hoặc tên cộng đồng như xuất hiện trong hội thoại đã lưu (ví dụ tên subreddit hoặc tên kênh YouTube)."><i class="ki-duotone ki-information-5 text-gray-500 fs-6"><span class="path1"></span><span class="path2"></span><span class="path3"></span></i></span></span>
                              <input id="audience-community" name="bt_audience_community" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="form-control form-control-sm form-control-solid mt-1" maxlength="128" placeholder="Tên kênh / cộng đồng" />
                            </label>
                            <div class="col-sm-3 d-flex align-items-end">
                              <button id="audience-add" type="button" class="secondary bt-compact-btn bt-icon-action-btn" aria-label="Thêm kênh vào nhóm" title="Thêm kênh vào nhóm">${ki('plus', 'fs-3', 2)}</button>
                            </div>
                          </div>
                          <div id="audience-draft" class="audience-draft"></div>
                          <div class="d-flex align-items-center justify-content-between gap-2 pt-1">
                            <button id="audience-save" type="submit" class="btn btn-sm btn-primary fw-bold">Lưu nhóm nguồn</button>
                            <p id="audience-status" class="fs-8 text-muted mb-0 text-end" role="status"></p>
                          </div>
                        </form>
                      </div>
                    </section>

                    <section class="panel card card-flush bt-aud-catalog-card">
                      <div class="card-header min-h-40px py-2 px-4 border-bottom d-flex align-items-center justify-content-between gap-2">
                        <div class="d-flex align-items-center gap-2">
                          <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                            <span class="symbol-label bg-light-info text-info">${ki('compass', 'fs-3 text-info', 2)}</span>
                          </span>
                          <h2 class="fs-5 fw-bold mb-0">Cộng đồng gợi ý</h2>
                        </div>
                        <button id="research-refresh" type="button" class="secondary bt-compact-btn bt-icon-action-btn" aria-label="Cập nhật cộng đồng gợi ý" title="Cập nhật cộng đồng gợi ý">${ki('arrows-circle', 'fs-4', 2)}</button>
                      </div>
                      <div class="card-body py-3 px-4">
                        <div class="mb-2">
                          <input id="bt-community-filter" name="bt_community_filter" type="search" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="form-control form-control-sm form-control-solid" placeholder="Lọc nhanh tên kênh…" aria-label="Lọc nhanh cộng đồng đã thu thập" />
                        </div>
                        <div id="research-communities" class="research-communities bt-scroll-box-sm"></div>
                        <p id="research-catalog-note" class="hint text-muted fs-8 mt-2 mb-0" hidden></p>
                      </div>
                    </section>
                  </div>

                  <div class="col-lg-7">
                    <section class="card card-flush bt-aud-saved-card">
                      <div class="card-header min-h-40px py-2 px-4 border-bottom d-flex align-items-center justify-content-between gap-2">
                        <div class="d-flex align-items-center gap-2">
                          <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                            <span class="symbol-label bg-light-success text-success">${ki('bookmark-2', 'fs-3 text-success', 2)}</span>
                          </span>
                          <h2 class="fs-5 fw-bold mb-0">Nhóm đã lưu</h2>
                        </div>
                      </div>
                      <div class="card-body py-3 px-4">
                        <div id="audience-list" class="audience-list bt-audiences-saved-grid"></div>
                      </div>
                    </section>
                  </div>
                </div>
              </section>

              <!-- 7. Sources & Technical Crawler Ops (Mounted inside /admin/collection for Admin; standalone only in local 503 API-key mode) -->
              <section class="page-view grid gap-5" data-page="sources" hidden>
                <div class="kt-card card card-flush bt-sources-scope-card mb-2">
                  <div class="card-body flex items-center flex-wrap justify-between gap-4 p-5 [background-position:121%_41%] bg-no-repeat bg-[length:660px_310px] upgrade-bg d-flex align-items-center justify-content-between">
                    <div class="flex items-center gap-4 min-w-0 d-flex align-items-center">
                      <div class="relative shrink-0" style="position:relative;width:50px;height:50px;flex-shrink:0;" aria-hidden="true">
                        <svg width="44" height="48" viewBox="0 0 44 48" fill="none" style="width:100%;height:100%;display:block;stroke:rgba(0,106,230,0.35);fill:rgba(0,106,230,0.08);">
                          <path d="M16 2.4641C19.7128 0.320509 24.2872 0.320508 28 2.4641L37.6506 8.0359C41.3634 10.1795 43.6506 14.141 43.6506 18.4282V29.5718C43.6506 33.859 41.3634 37.8205 37.6506 39.9641L28 45.5359C24.2872 47.6795 19.7128 47.6795 16 45.5359L6.34937 39.9641C2.63655 37.8205 0.349365 33.859 0.349365 29.5718V18.4282C0.349365 14.141 2.63655 10.1795 6.34937 8.0359L16 2.4641Z"></path>
                          <path d="M16.25 2.89711C19.8081 0.842838 24.1919 0.842837 27.75 2.89711L37.4006 8.46891C40.9587 10.5232 43.1506 14.3196 43.1506 18.4282V29.5718C43.1506 33.6804 40.9587 37.4768 37.4006 39.5311L27.75 45.1029C24.1919 47.1572 19.8081 47.1572 16.25 45.1029L6.59937 39.5311C3.04125 37.4768 0.849365 33.6803 0.849365 29.5718V18.4282C0.849365 14.3196 3.04125 10.5232 6.59937 8.46891L16.25 2.89711Z"></path>
                        </svg>
                        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;" class="text-primary">
                          <i class="ki-filled ki-cloud-download text-xl"></i>
                        </div>
                      </div>
                      <div class="grid gap-1 min-w-0">
                        <div class="flex flex-wrap items-center gap-2 d-flex">
                          <strong class="text-base font-bold text-mono fs-6">Vận hành Thu thập Kỹ thuật, Nguồn &amp; Lịch Quét Nền</strong>
                          <span class="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary badge badge-light fw-semibold">0 Token AI · Tối đa 50 URL/lô</span>
                        </div>
                        <span class="text-xs text-secondary-foreground text-muted">Nhập URL đơn lẻ / lô TXT-XLSX, điều tiết sức khỏe nguồn, đặt lịch quét nền và khôi phục snapshot lịch sử.</span>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 shrink-0 d-flex align-items-center">
                      <button type="button" id="bt-open-sources-tools-modal" class="kt-btn kt-btn-sm kt-btn-outline bg-background secondary bt-compact-btn">Công cụ dữ liệu &amp; API Key</button>
                      <a href="/admin/system-config" data-nav="admin/system-config" class="kt-btn kt-btn-sm kt-btn-outline bg-background secondary bt-compact-btn">Chính sách &amp; Thông số →</a>
                      <a href="/research" data-nav="research" class="kt-btn kt-btn-sm kt-btn-primary btn btn-sm btn-primary fw-bold bt-compact-btn">
                        <span>Thu thập tự động →</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div class="grid grid-cols-1 xl:grid-cols-2 gap-5 row g-4 mb-3 align-items-stretch bt-sources-primary-grid">
                  <div class="col-lg-6 min-w-0">
                    <section class="panel kt-card card card-flush h-full h-100 bt-sources-intake-card bt-focal-primary-card">
                      <div class="kt-card-header card-header py-3.5 px-5 border-bottom flex flex-wrap items-center justify-between gap-2 d-flex align-items-center justify-content-between bt-focal-card-head">
                        <div class="flex items-center gap-2.5 d-flex align-items-center">
                          <span class="inline-flex items-center justify-center size-9 rounded-lg bg-primary/10 text-primary shrink-0 symbol symbol-35px" aria-hidden="true">
                            <i class="ki-filled ki-cloud-add text-base"></i>
                          </span>
                          <h2 class="kt-card-title text-base font-bold text-mono fs-5 fw-bold mb-0">Nhập URL &amp; Lô Thu Thập</h2>
                        </div>
                      </div>
                      <div class="kt-card-content card-body p-5 grid gap-4 d-flex flex-column">
                        <form id="crawl-form" autocomplete="off" class="grid gap-3 pb-4 border-b border-border d-grid border-bottom">
                          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end row g-2 align-items-end">
                            <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-sm-3 fs-8"><span class="text-nowrap">Nguồn</span>
                              <select id="crawl-source" class="kt-select form-select form-select-sm form-select-solid mt-1">
                                <option value="auto" selected>Tự nhận diện</option>
                                <option value="reddit-archive">Reddit · Arctic Shift archive</option>
                                <option value="hackernews">Hacker News</option>
                                <option value="youtube">YouTube · Comment công khai</option>
                                <option value="tiktok">TikTok · Comment công khai</option>
                                <option value="threads">Threads · Bài viết và reply</option>
                                <option value="facebook">Facebook · Bài viết, bình luận và reply</option>
                                <option value="reddit">Reddit · Live</option>
                              </select>
                            </label>
                            <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-sm-3 fs-8"><span class="text-nowrap">Chủ đề</span>
                              <input id="topic" name="bt_web_crawl_topic" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" maxlength="250" class="kt-input form-control form-control-sm form-control-solid mt-1" placeholder="Tùy chọn" />
                            </label>
                            <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-6 col-sm-3 fs-8"><span class="text-nowrap">Bình luận</span>
                              <input id="max-comments" type="number" min="1" max="5000" value="500" class="kt-input form-control form-control-sm form-control-solid mt-1" />
                            </label>
                            <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-6 col-sm-3 fs-8"><span class="text-nowrap">Request</span>
                              <input id="max-requests" type="number" min="1" max="500" value="40" class="kt-input form-control form-control-sm form-control-solid mt-1" title="Ngân sách số lượt gọi HTTP tối đa crawler thực hiện trên mỗi bài viết (từ 1 đến 500 request)." />
                            </label>
                          </div>
                          <div class="flex flex-wrap items-end gap-2.5 d-flex align-items-end">
                            <label class="flex-1 min-w-[200px] grid gap-1 text-xs font-semibold text-secondary-foreground flex-grow-1 fs-8">URL đơn lẻ
                              <input id="url" name="bt_web_crawl_url" type="url" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" placeholder="https://…" required />
                            </label>
                            <button id="crawl-button" type="submit" class="kt-btn kt-btn-primary btn btn-sm btn-primary fw-bold bt-compact-btn">Thu thập hội thoại</button>
                          </div>
                          <p id="crawl-help" class="hint text-xs text-muted-foreground mb-0" hidden></p>
                          <div id="run" class="text-xs text-secondary-foreground"></div>
                        </form>

                        <div class="grid gap-3 d-grid">
                          <div class="flex flex-wrap items-center justify-between gap-2 d-flex align-items-center justify-content-between">
                            <label for="batch-urls" class="text-xs font-bold text-mono mb-0 fs-8">Danh sách URL (tối đa 50 bài / lô)</label>
                            <details class="bt-subreddit-inline-details relative">
                              <summary class="text-xs font-semibold text-primary cursor-pointer fs-8">＋ Từ Subreddit</summary>
                              <div class="bt-subreddit-popover kt-card card card-body p-4 mt-2 grid gap-3 d-grid shadow-lg">
                                <label class="grid gap-1 text-xs font-semibold text-secondary-foreground fs-8">Subreddit<input id="discover-community" name="bt_web_discover_community" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" placeholder="Ví dụ: redditdev" /></label>
                                <div class="grid grid-cols-2 gap-2 row g-2">
                                  <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-6 fs-8">Sắp xếp<select id="discover-sort" class="kt-select form-select form-select-sm form-select-solid mt-1"><option value="new">Mới nhất</option><option value="hot">Hot</option><option value="top">Top</option></select></label>
                                  <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-6 fs-8">Thời gian<select id="discover-time" class="kt-select form-select form-select-sm form-select-solid mt-1"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month">Tháng</option><option value="all">Tất cả</option></select></label>
                                </div>
                                <div class="flex flex-wrap gap-2 d-flex">
                                  <button id="discover-button" type="button" class="kt-btn kt-btn-sm kt-btn-outline secondary bt-compact-btn">Lấy 25 bài</button>
                                  <button id="discover-next" type="button" class="kt-btn kt-btn-sm kt-btn-outline secondary bt-compact-btn" disabled>Trang tiếp</button>
                                </div>
                                <p id="discover-result" class="hint text-xs text-muted-foreground mb-0"></p>
                              </div>
                            </details>
                          </div>
                          <textarea id="batch-urls" rows="3" class="kt-textarea form-control form-control-sm form-control-solid py-2" placeholder="Mỗi dòng 1 URL (tối đa 50)…"></textarea>
                          <div id="crawl-import-tools" class="bt-crawl-import-inline"></div>
                          <div class="flex flex-wrap items-center gap-2.5 d-flex align-items-center">
                            <button id="crawl-preview-button" type="button" class="kt-btn kt-btn-sm kt-btn-outline secondary bt-compact-btn">Kiểm tra danh sách</button>
                            <button id="batch-button" type="button" class="kt-btn kt-btn-sm kt-btn-primary btn btn-sm btn-primary fw-bold bt-compact-btn">Đưa danh sách vào hàng đợi</button>
                            <p id="batch-result" role="status" class="text-xs font-semibold text-mono mb-0 fs-8"></p>
                          </div>
                          <div id="crawl-url-preview" class="text-xs"></div>
                        </div>
                      </div>
                    </section>
                  </div>

                  <div class="col-lg-6 min-w-0 grid gap-5 d-flex flex-column">
                    <section class="panel scheduled-collection kt-card card card-flush">
                      <div class="kt-card-header card-header py-3.5 px-5 border-bottom flex flex-wrap items-center justify-between gap-2 d-flex align-items-center justify-content-between">
                        <div class="flex items-center gap-2.5 d-flex align-items-center">
                          <span class="inline-flex items-center justify-center size-9 rounded-lg bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 shrink-0 symbol symbol-35px" aria-hidden="true">
                            <i class="ki-filled ki-calendar-8 text-base"></i>
                          </span>
                          <h2 class="kt-card-title text-base font-bold text-mono fs-5 fw-bold mb-0">Lịch quét kho nền</h2>
                        </div>
                        <button id="schedules-refresh" type="button" class="kt-btn kt-btn-sm kt-btn-icon kt-btn-outline secondary bt-compact-btn bt-icon-action-btn" aria-label="Cập nhật lịch" title="Cập nhật lịch">${ki('arrows-circle', 'fs-4', 2)}</button>
                      </div>
                      <div class="kt-card-content card-body p-5 grid gap-3">
                        <p id="schedule-engine" class="hint text-xs text-muted-foreground mb-1 fs-8" role="status">Đang kiểm tra bộ lập lịch…</p>
                        <details class="rounded-lg border border-dashed border-input bg-muted/30 p-3.5 bt-schedule-details">
                          <summary class="text-sm font-semibold text-mono cursor-pointer fw-semibold fs-7">＋ Tạo / chỉnh lịch quét kho nền</summary>
                          <form id="schedule-form" autocomplete="off" class="mt-3 pt-3 border-t border-border grid gap-3 border-top">
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 row g-2 mb-2">
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-4 fs-8">Tên lịch<input id="schedule-name" name="bt_web_schedule_name" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" required maxlength="120" placeholder="Ví dụ: Phản hồi FPT Internet" /></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-4 fs-8">Chế độ
                                <select id="schedule-mode" class="kt-select form-select form-select-sm form-select-solid mt-1">
                                  <option value="topic">Tìm bài theo chủ đề</option>
                                  <option value="listing">Theo dõi danh sách / subreddit</option>
                                </select>
                              </label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-4 fs-8">Nguồn theo dõi<select id="schedule-source" class="kt-select form-select form-select-sm form-select-solid mt-1"></select></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground sm:col-span-2 col-md-6 fs-8">Chủ đề / từ khóa<input id="schedule-query" name="bt_web_schedule_query" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" maxlength="250" required placeholder="Ví dụ: FPT Internet mất kết nối" /></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-3 fs-8">Thứ tự bài<select id="schedule-sort" class="kt-select form-select form-select-sm form-select-solid mt-1"></select></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-3 fs-8">Thời gian đăng<select id="schedule-time" class="kt-select form-select form-select-sm form-select-solid mt-1"></select></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-3 fs-8">Subreddit<input id="schedule-community" name="bt_web_schedule_community" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" disabled maxlength="32" placeholder="Ví dụ: aws" /></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-md-3 fs-8">Lặp lại sau
                                <select id="schedule-interval" class="kt-select form-select form-select-sm form-select-solid mt-1">
                                  <option value="60">Mỗi giờ</option>
                                  <option value="120">Mỗi 2 giờ</option>
                                  <option value="360" selected>Mỗi 6 giờ</option>
                                  <option value="720">Mỗi 12 giờ</option>
                                  <option value="1440">Mỗi ngày</option>
                                  <option value="10080">Mỗi tuần</option>
                                </select>
                              </label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-4 fs-8">Tác vụ<input id="schedule-posts" class="kt-input form-control form-control-sm form-control-solid mt-1" type="number" min="1" max="10" required value="2" /></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-4 fs-8">Comment<input id="schedule-comments" class="kt-input form-control form-control-sm form-control-solid mt-1" type="number" min="1" max="200" required value="50" /></label>
                              <label class="grid gap-1 text-xs font-semibold text-secondary-foreground col-4 fs-8">Request<input id="schedule-requests" class="kt-input form-control form-control-sm form-control-solid mt-1" type="number" min="1" max="100" required value="30" /></label>
                            </div>
                            <p id="schedule-source-help" class="hint text-xs text-muted-foreground mb-1 fs-8"></p>
                            <div class="flex flex-wrap gap-2 d-flex">
                              <button id="schedule-save" type="submit" class="kt-btn kt-btn-sm kt-btn-primary btn btn-sm btn-primary fw-bold">Bật lịch thu thập</button>
                              <button id="schedule-cancel-edit" type="button" class="kt-btn kt-btn-sm kt-btn-outline secondary bt-compact-btn" hidden>Hủy chỉnh sửa</button>
                            </div>
                          </form>
                        </details>
                        <p id="schedule-status" role="status" class="text-xs font-medium text-mono mb-1 fs-8"></p>
                        <div id="schedule-list" class="schedule-list bt-scroll-box-md max-h-[420px] overflow-y-auto"></div>
                      </div>
                    </section>
                    <div id="bt-sources-recovery-slot"></div>
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-5 bt-sources-secondary-grid">
                  <section class="panel kt-card card card-flush w-full min-w-0 bt-sources-queue-card">
                    <div class="kt-card-header card-header py-3.5 px-5 border-bottom flex items-center justify-between gap-2 d-flex align-items-center justify-content-between">
                      <div class="flex items-center gap-2.5 d-flex align-items-center">
                        <span class="inline-flex items-center justify-center size-9 rounded-lg bg-primary/10 text-primary shrink-0 symbol symbol-35px" aria-hidden="true">
                          <i class="ki-filled ki-time text-base"></i>
                        </span>
                        <h2 class="kt-card-title text-base font-bold text-mono fs-5 fw-bold mb-0">Hàng đợi gần đây</h2>
                      </div>
                      <button id="refresh-runs" type="button" class="kt-btn kt-btn-sm kt-btn-icon kt-btn-outline secondary bt-compact-btn bt-icon-action-btn" aria-label="Cập nhật hàng đợi" title="Cập nhật hàng đợi">${ki('arrows-circle', 'fs-4', 2)}</button>
                    </div>
                    <div class="kt-card-content card-body p-5 min-w-0 bt-sources-queue-body">
                      <div id="run-list" class="min-w-0"></div>
                    </div>
                  </section>

                  <div class="w-full min-w-0" id="bt-sources-health-slot"></div>
                </div>

                <dialog id="bt-sources-tools-modal" class="bt-admin-portal v95-modal bt-auto-modal" aria-label="Công cụ dữ liệu và API Key">
                  <div class="kt-card bt-auto-modal-box bt-auto-modal-lg w-full">
                    <div class="kt-card-header py-3.5 px-5 flex items-center justify-between gap-3 d-flex align-items-center justify-content-between border-bottom">
                      <div>
                        <h3 class="kt-card-title text-base font-bold text-mono fs-5 fw-bolder mb-1">Công cụ dữ liệu &amp; Kết nối API Key</h3>
                        <p class="text-xs text-muted-foreground fs-8 mb-0">Tiện ích kiểm thử dữ liệu mô phỏng, nhập JSON/NDJSON gốc và khóa phiên làm việc.</p>
                      </div>
                      <button type="button" id="bt-close-sources-tools-modal" class="kt-btn kt-btn-sm kt-btn-outline secondary">Đóng</button>
                    </div>
                    <div class="kt-card-content p-5 grid grid-cols-1 md:grid-cols-3 gap-4 row g-3">
                      <div class="col-md-4">
                        <section class="panel kt-card card card-flush border h-full h-100">
                          <div class="kt-card-content card-body p-4 flex flex-col justify-between gap-3 d-flex flex-column justify-content-between">
                            <div>
                              <h4 class="text-sm font-bold text-mono fs-6 fw-bold mb-1">Dữ liệu mô phỏng nhanh</h4>
                              <p class="text-xs text-muted-foreground fs-8 mb-0">Tạo mẫu hội thoại kiểm thử gồm phản hồi, giải pháp và phản biện.</p>
                            </div>
                            <div><button id="demo" type="button" class="kt-btn kt-btn-sm kt-btn-outline w-full secondary w-100">Tạo dữ liệu mô phỏng</button></div>
                          </div>
                        </section>
                      </div>
                      <div class="col-md-4">
                        <section class="panel kt-card card card-flush border h-full h-100">
                          <div class="kt-card-content card-body p-4 grid gap-2.5 d-grid">
                            <h4 class="text-sm font-bold text-mono fs-6 fw-bold mb-0">Nhập JSON / NDJSON gốc</h4>
                            <input type="file" id="import-file" accept=".json,.jsonl,.ndjson" class="kt-input form-control form-control-sm form-control-solid py-1.5" />
                            <label class="flex items-center gap-2 text-xs text-secondary-foreground d-flex align-items-center fs-8"><input id="rights" type="checkbox" class="kt-checkbox" /> Tôi có quyền lưu và xử lý dữ liệu này.</label>
                            <div class="flex flex-wrap gap-2 d-flex">
                              <button id="import-preview" type="button" class="kt-btn kt-btn-sm kt-btn-outline secondary bt-compact-btn">Kiểm tra file</button>
                              <button id="import-save" type="button" class="kt-btn kt-btn-sm kt-btn-primary btn btn-sm btn-primary fw-bold">Nhập dữ liệu</button>
                            </div>
                            <pre id="import-result" class="mb-0 text-xs font-mono whitespace-pre-wrap fs-9"></pre>
                          </div>
                        </section>
                      </div>
                      <div class="col-md-4">
                        <section class="panel kt-card card card-flush border h-full h-100">
                          <form id="bt-web-apikey-form" autocomplete="off" onsubmit="return false" class="kt-card-content card-body p-4 grid gap-2.5 d-grid">
                            <h4 class="text-sm font-bold text-mono fs-6 fw-bold mb-0">Kết nối bằng API Key</h4>
                            <label class="grid gap-1 text-xs font-semibold text-secondary-foreground fs-8">API key (nếu server yêu cầu)<input id="api-key" name="bt_web_session_api_key" type="password" autocomplete="new-password" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="kt-input form-control form-control-sm form-control-solid mt-1" /></label>
                            <div><button id="connect" type="button" class="kt-btn kt-btn-sm kt-btn-outline w-full secondary w-100">Kết nối</button></div>
                            <p class="hint text-xs text-muted-foreground fs-8 mb-0">Key chỉ giữ trong bộ nhớ của tab hiện tại.</p>
                          </form>
                        </section>
                      </div>
                    </div>
                  </div>
                </dialog>
              </section>

              <!-- 8. Evidence Graph 2D/3D -->
              <section class="page-view" data-page="graph" hidden>
                <div class="notice d-flex bg-light-primary rounded border-primary border border-dashed p-5 mb-5 align-items-center gap-4">
                  ${ki('abstract-26', 'fs-2tx text-primary flex-shrink-0', 2)}
                  <div>
                    <div class="eyebrow fw-bold text-uppercase">MẠNG PHÂN TÍCH HỘI THOẠI 2D / 3D</div>
                    <h2 class="fs-3 fw-bold mb-1">Đồ thị bằng chứng</h2>
                    <p id="graph-context" class="text-muted mb-0">Chọn hội thoại để khám phá các nhánh thảo luận, tín hiệu cảm xúc và liên kết bằng chứng.</p>
                  </div>
                </div>
                <div id="graph-post-picker" class="mb-4"></div>
                <section class="panel graph-canvas card card-flush">
                  <div class="card-body">
                    <div id="problem-graph"></div>
                    <div id="graph-empty" class="empty text-center py-8">
                      <div class="mb-3" aria-hidden="true">
                        <img src="/assets/media/svg/illustrations/easy/2.svg" class="h-110px theme-light-show" alt="" />
                        <img src="/assets/media/svg/illustrations/easy/2-dark.svg" class="h-110px theme-dark-show" alt="" />
                      </div>
                      <h3 class="fs-4 fw-bold">Đồ thị bắt đầu từ một cuộc hội thoại</h3>
                      <p class="text-muted">Mở một hội thoại để xem mạng bình luận và các lớp thông tin.</p>
                      <button type="button" class="btn btn-primary" data-nav="conversations">Chọn hội thoại →</button>
                    </div>
                  </div>
                </section>
                <p class="hint text-muted mt-3">Đường nối thể hiện liên hệ với trích dẫn, không phải quan hệ nhân quả đã được xác nhận.</p>
              </section>

              <!-- 9. Thread Reader & Review -->
              <section id="thread" class="panel thread page-view card card-flush" data-page="thread" hidden>
                <div class="card-body">
                  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <div class="eyebrow fw-bold text-uppercase">HỘI THOẠI &amp; NGỮ CẢNH</div>
                    <button id="close-thread" type="button" class="secondary close">Đóng ×</button>
                  </div>
                  <h2 id="thread-title" class="fs-3 fw-bold mb-3"></h2>
                  <div id="thread-loading-motion"></div>
                  <div id="thread-body" class="mb-3"></div>
                  <p id="thread-coverage" class="text-muted"></p>
                  <div class="d-flex flex-wrap gap-2 mb-4" data-bt-expert="true">
                    <button type="button" data-nav="graph" class="secondary">Mở mạng phân tích ↗</button>
                    <button id="export-thread" type="button" class="secondary">Tải hội thoại JSON</button>
                  </div>
                  <div id="metrics" class="metrics mb-4"></div>
                  <section id="comment-quality" aria-live="polite" class="mb-4"></section>
                  <p class="comment-order text-muted fw-semibold">Bình luận nổi bật · Điểm cao trước trong từng nhánh</p>
                  <div id="thread-comments" class="mb-5"></div>
                  <details class="thread-analysis card card-flush bt-thread-analysis-card mt-4">
                    <summary class="card-header bt-analysis-card-head d-flex align-items-center justify-content-between gap-2 fw-bold fs-5">
                      <span class="d-inline-flex align-items-center gap-2">
                        <span class="symbol symbol-30px flex-shrink-0" aria-hidden="true">
                          <span class="symbol-label bg-light-info text-info">${ki('graph-up', 'fs-4 text-info', 6)}</span>
                        </span>
                        <span>Phân tích &amp; đồ thị</span>
                      </span>
                    </summary>
                    <section class="intelligence card-body bt-analysis-card-body">
                      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3 pb-3 border-bottom">
                        <div>
                          <div class="eyebrow fw-bold text-uppercase">PHÂN TÍCH CÓ DẪN CHỨNG</div>
                          <h3 class="fs-5 fw-bold mb-1">Vấn đề và bằng chứng</h3>
                          <p id="ai-ready" class="hint text-muted mb-0"></p>
                        </div>
                        <button type="button" data-nav="graph" class="secondary bt-compact-btn">Xem đồ thị bằng chứng ↗</button>
                      </div>
                      <div class="analysis-controls d-flex flex-wrap align-items-end gap-3 mb-3">
                        <label class="fs-8 fw-semibold mb-0">Số nội dung tối đa<input id="analysis-budget" type="number" min="1" max="100" value="20" class="form-control form-control-sm form-control-solid mt-1" /></label>
                        <button id="analyze-thread" type="button" class="btn btn-sm btn-primary fw-bold">Phân tích hội thoại</button>
                        <button id="cancel-analysis" type="button" class="secondary bt-compact-btn" hidden>Dừng phân tích</button>
                        <p id="analysis-status" role="status" class="mb-0 text-muted fw-semibold fs-8"></p>
                      </div>
                      <div id="analysis-metrics" class="metrics bt-analysis-metrics-grid mb-3"></div>
                      <div id="analysis-results" class="bt-analysis-results-grid"></div>
                    </section>
                  </details>
                </div>
              </section>

              <!-- 10. Topic Monitor Studio -->
              <section class="page-view" data-page="research" hidden></section>

              <!-- 11. Native CRM Workspace -->
              <section class="page-view crm-page" data-page="crm" id="crm-workspace" hidden></section>

              <!-- 12. Account & Authentication (mounted by demo10-bridges.js) -->
              <section class="page-view" data-page="account" id="demo10-account-page" hidden></section>

              <!-- 13. Pricing & Checkout (mounted by demo10-bridges.js) -->
              <section class="page-view" data-page="pricing" id="demo10-pricing-page" hidden></section>

              <!-- 14. Billing, Payment & Invoice 1 View + Transaction History (mounted by billing-invoices.js) -->
              <section class="page-view" data-page="billing" id="demo10-billing-page" hidden></section>
            </main>
          </div>

          <!--begin::Demo 10 Footer (#kt_footer)-->
          <footer class="footer pt-6 mt-8 border-top d-flex flex-wrap align-items-center justify-content-between gap-3" id="kt_footer">
            <div class="text-muted fw-semibold">
              <span class="me-1">2026 &copy;</span>
              <a href="/dashboard" data-nav="dashboard" class="fw-bold text-decoration-none" style="color:var(--bt-d10-text)">BrandTracker</a>
              <span class="ms-2">· Theo dõi vấn đề &amp; đề xuất cải thiện thương hiệu có bằng chứng</span>
            </div>
            <div class="d-flex flex-wrap gap-4 fw-semibold">
              <a href="/dashboard" data-nav="dashboard" class="text-decoration-none" style="color:var(--bt-d10-muted)">Dashboard</a>
              <a href="/brands" data-nav="brands" class="text-decoration-none" style="color:var(--bt-d10-muted)">Thương hiệu</a>
              <a href="/pricing" data-nav="pricing" class="text-decoration-none" style="color:var(--bt-d10-muted)">Gói dịch vụ</a>
              <a href="/billing" data-nav="billing" class="text-decoration-none" style="color:var(--bt-d10-muted)">Thanh toán &amp; Hóa đơn</a>
              <a href="/account" data-nav="account" class="text-decoration-none" style="color:var(--bt-d10-muted)">Tài khoản &amp; thông báo</a>
            </div>
          </footer>
          <!--end::Footer-->
        </div>
        <!--end::Wrapper-->
      </div>

      <button id="studio-backdrop" type="button" class="studio-backdrop" aria-label="Đóng điều hướng" hidden></button>
    </div>

    <!--begin::Demo 10 Email Notifications Offcanvas Drawer-->
    <div id="bt-notifications-backdrop" class="bt-d10-drawer-backdrop" hidden></div>
    <aside id="bt-notifications-drawer" class="bt-d10-drawer" role="dialog" aria-modal="true" aria-labelledby="bt-notifications-title" hidden>
      <div class="d-flex align-items-start justify-content-between gap-3 p-5 border-bottom">
        <div>
          <h2 id="bt-notifications-title" class="fs-4 fw-bold mb-1">Thông báo email</h2>
          <p class="mb-0" style="color:var(--bt-d10-muted)">Lịch sử gửi email cho tài khoản của bạn.</p>
        </div>
        <button type="button" id="bt-notifications-close" class="btn btn-sm btn-icon btn-light" aria-label="Đóng thông báo">✕</button>
      </div>
      <div id="bt-notifications-body" class="flex-grow-1 overflow-auto p-0"></div>
      <div class="p-4 border-top d-flex justify-content-end">
        <a href="/account" data-nav="account" id="bt-notifications-settings-link" class="btn btn-sm btn-light fw-semibold">Cài đặt tài khoản</a>
      </div>
    </aside>
    <!--end::Demo 10 Email Notifications Drawer-->
  `;

  // --- Workspace Mode Switcher (Basic / Advanced) ---
  function modePrefKey() {
    const uid = window.businessSession?.user?.id;
    return uid ? 'brandtracker.workspace-mode.v1.' + uid : null;
  }

  function applyWorkspaceMode(mode, persist = false, bypassPolicy = false) {
    const features = window.BrandTrackerFeatures;
    let next = mode === 'advanced' ? 'advanced' : 'basic';
    if (!bypassPolicy && features?.isLoaded?.()) {
      const policy = features.getModePolicy();
      if (policy?.allowUserModeSwitch === false) {
        next = policy.defaultMode === 'advanced' ? 'advanced' : 'basic';
        persist = false;
      }
    }
    document.documentElement.dataset.metronicMode = next;
    const key = modePrefKey();
    if (persist && key) {
      try { localStorage.setItem(key, next); } catch {}
    }
    document.querySelectorAll('[data-bt-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.btMode === next));
    });
    window.dispatchEvent(new CustomEvent('brandtracker:mode-change', { detail: { mode: next } }));
  }

  window.BrandTrackerMode = Object.freeze({
    get: () => document.documentElement.dataset.metronicMode || 'basic',
    set: (mode) => applyWorkspaceMode(mode, true, false),
    applyPolicyMode: (mode) => applyWorkspaceMode(mode, false, true),
    toggle: () => applyWorkspaceMode((document.documentElement.dataset.metronicMode || 'basic') === 'advanced' ? 'basic' : 'advanced', true, false)
  });

  window.BrandTrackerGoldenFlow = Object.freeze({
    collectManual(brand) {
      window.__btPrefillBrand = brand || null;
      window.showPage?.('collect');
      setTimeout(() => {
        const sel = document.getElementById('collection-brand');
        const focusInput = document.getElementById('research-focus');
        if (sel && brand?.id && [...sel.options].some((o) => o.value === brand.id)) {
          sel.value = brand.id;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (focusInput && brand?.name) {
          focusInput.value = brand.name;
          focusInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, 180);
    },
    setupAutoWatch(brand) {
      window.__btPrefillBrand = brand || null;
      window.showPage?.('research');
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('brandtracker:prefill-watch', { detail: brand || {} }));
      }, 200);
    }
  });

  let lastModeKey = undefined;
  function syncWorkspaceModeFromSession() {
    const key = modePrefKey();
    if (key === lastModeKey) return;
    lastModeKey = key;
    const policy = window.BrandTrackerFeatures?.isLoaded?.() ? window.BrandTrackerFeatures.getModePolicy() : null;
    if (policy && policy.allowUserModeSwitch === false) {
      applyWorkspaceMode(policy.defaultMode, false, true);
      return;
    }
    let stored = policy?.defaultMode || 'basic';
    try {
      const saved = key ? localStorage.getItem(key) : null;
      if (saved === 'advanced' || saved === 'basic') stored = saved;
    } catch {}
    applyWorkspaceMode(stored, false, false);
  }

  document.querySelectorAll('[data-bt-mode]').forEach((btn) => {
    btn.addEventListener('click', () => applyWorkspaceMode(btn.dataset.btMode, true));
  });

  const srcToolsDlg = document.getElementById('bt-sources-tools-modal');
  const openSrcToolsBtn = document.getElementById('bt-open-sources-tools-modal');
  const closeSrcToolsBtn = document.getElementById('bt-close-sources-tools-modal');
  if (srcToolsDlg && openSrcToolsBtn) {
    openSrcToolsBtn.addEventListener('click', () => srcToolsDlg.showModal());
    closeSrcToolsBtn?.addEventListener('click', () => srcToolsDlg.close());
    srcToolsDlg.addEventListener('click', (ev) => {
      if (ev.target === srcToolsDlg) srcToolsDlg.close();
    });
  }

  // --- Native Metronic Demo 10 Bootstrap Popover Helper (ki-duotone ki-information-5) ---
  function bindPopoverEnhancements(node) {
    if (!node || node.dataset.btPopoverBound === '1') return;
    node.dataset.btPopoverBound = '1';
    node.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const pop = window.bootstrap?.Popover?.getOrCreateInstance(node, { container: 'body' });
      if (!pop) return;
      if (document.activeElement !== node) {
        node.focus();
        pop.show();
      } else {
        const isShown = Boolean(node.getAttribute('aria-describedby'));
        if (isShown) {
          pop.hide();
          node.blur();
        } else {
          pop.show();
        }
      }
    });
    node.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        window.bootstrap?.Popover?.getInstance(node)?.hide();
        node.blur();
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        const pop = window.bootstrap?.Popover?.getOrCreateInstance(node, { container: 'body' });
        if (!pop) return;
        const isShown = Boolean(node.getAttribute('aria-describedby'));
        if (isShown) pop.hide();
        else pop.show();
      }
    });
  }

  function initMetronicPopovers(scope = document) {
    if (!window.bootstrap?.Popover) return;
    scope.querySelectorAll('[data-bs-toggle="popover"]').forEach((node) => {
      if (!window.bootstrap.Popover.getInstance(node)) {
        new window.bootstrap.Popover(node, { container: 'body' });
      }
      bindPopoverEnhancements(node);
    });
  }
  initMetronicPopovers(document);
  window.addEventListener('brandtracker:page', () => {
    document.querySelectorAll('[data-bs-toggle="popover"]').forEach((node) => {
      window.bootstrap?.Popover?.getInstance(node)?.hide();
    });
  });

  window.btDisposePopovers = function btDisposePopovers(scope) {
    if (!scope || !window.bootstrap?.Popover) return;
    scope.querySelectorAll('[data-bs-toggle="popover"]').forEach((node) => {
      const inst = window.bootstrap.Popover.getInstance(node);
      if (inst) {
        inst.hide();
        inst.dispose();
      }
    });
  };

  window.btMetronicPopover = function btMetronicPopover(content, placement = 'right', options = null) {
    const opts = options && typeof options === 'object' ? options : {};
    const span = document.createElement('span');
    const inverse = Boolean(opts.inverse);
    span.className = `lh-1 ms-1 d-inline-flex align-items-center justify-content-center cursor-pointer bt-info-popover-trigger${inverse ? ' bt-info-popover-trigger--inverse' : ''}`;
    span.tabIndex = 0;
    span.setAttribute('role', 'button');
    span.setAttribute('aria-label', opts.ariaLabel || 'Xem giải thích');
    span.setAttribute('data-bs-toggle', 'popover');
    span.setAttribute('data-bs-trigger', 'hover focus');
    span.setAttribute('data-bs-placement', placement);
    span.setAttribute('data-bs-content', String(content || ''));
    const iconTone = inverse ? 'text-white opacity-75' : 'text-gray-500';
    span.innerHTML = `<i class="ki-duotone ki-information-5 ${iconTone} fs-6" aria-hidden="true"><span class="path1"></span><span class="path2"></span><span class="path3"></span></i>`;
    if (window.bootstrap?.Popover) {
      new window.bootstrap.Popover(span, { container: 'body', trigger: 'hover focus' });
    }
    bindPopoverEnhancements(span);
    return span;
  };

  // --- Dynamic Breadcrumb, Aside Active State & User Footer Sync ---
  const sectionLabels = {
    dashboard: 'Dashboards',
    brands: 'Không gian làm việc',
    cases: 'Không gian làm việc',
    collection: 'Theo dõi & thu thập',
    feedback: 'Phản hồi',
    analysis: 'Phân tích',
    account: 'Tài khoản & dịch vụ',
    admin: 'Quản trị hệ thống'
  };

  function syncShellState() {
    syncWorkspaceModeFromSession();
    const routeName = document.body.dataset.workspaceRoute || 'brands';
    const resolved = window.BrandTrackerRoutes?.resolve(routeName) || { route: routeName, section: 'brands', title: 'Thương hiệu' };
    const titleEl = document.getElementById('studio-route-title');
    if (titleEl && resolved.title) titleEl.textContent = resolved.title;
    const secEl = document.getElementById('bt-breadcrumb-section');
    const curEl = document.getElementById('bt-breadcrumb-current');
    if (secEl) secEl.textContent = sectionLabels[resolved.section] || 'Không gian làm việc';
    if (curEl) curEl.textContent = resolved.title || 'BrandTracker';

    const ctaMap = {
      dashboard: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập mới'], ['/brands', 'brands', 'shop', 5, 'Danh bạ thương hiệu']],
      launcher: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập mới'], ['/dashboard', 'dashboard', 'element-11', 4, 'Vào Dashboard']],
      brands: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập mới'], ['/crm', 'crm', 'check-square', 2, 'Hồ sơ vấn đề CRM']],
      crm: [['/brands', 'brands', 'shop', 5, 'Danh bạ thương hiệu'], ['/dashboard', 'dashboard', 'calendar-8', 6, 'Lịch hạn xử lý']],
      research: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập thủ công'], ['/brands', 'brands', 'shop', 5, 'Danh bạ thương hiệu']],
      collect: [['/research', 'research', 'shield-search', 2, 'Theo dõi tự động'], ['/conversations', 'conversations', 'message-text-2', 3, 'Thư viện phản hồi']],
      collected: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập lượt mới'], ['/explore', 'explore', 'chart-simple-2', 4, 'Phân tích & Insight']],
      sources: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập mới'], ['/research', 'research', 'shield-search', 2, 'Theo dõi tự động']],
      audiences: [['/conversations', 'conversations', 'message-text-2', 3, 'Thư viện phản hồi'], ['/explore', 'explore', 'chart-simple-2', 4, 'Phân tích kho']],
      conversations: [['/collect', 'collect', 'cloud-download', 2, 'Thu thập bài mới'], ['/explore', 'explore', 'chart-simple-2', 4, 'Phân tích & Insight']],
      thread: [['/conversations', 'conversations', 'message-text-2', 3, 'Về thư viện'], ['/crm', 'crm', 'check-square', 2, 'Hồ sơ vấn đề CRM']],
      explore: [['/conversations', 'conversations', 'message-text-2', 3, 'Thư viện phản hồi'], ['/crm', 'crm', 'check-square', 2, 'Xử lý trên CRM']],
      problems: [['/research', 'research', 'shield-search', 2, 'Lưu sổ theo dõi'], ['/crm', 'crm', 'check-square', 2, 'Xử lý trên CRM']],
      graph: [['/conversations', 'conversations', 'message-text-2', 3, 'Chọn hội thoại'], ['/problems', 'problems', 'chart-simple-2', 4, 'Báo cáo Insight']],
      pricing: [['/billing', 'billing', 'bill', 6, 'Hóa đơn & lịch sử'], ['/dashboard', 'dashboard', 'element-11', 4, 'Vào Dashboard']],
      billing: [['/pricing', 'pricing', 'wallet', 4, 'Nâng cấp gói'], ['/account', 'account', 'user-square', 3, 'Tài khoản của tôi']],
      account: [['/billing', 'billing', 'bill', 6, 'Hóa đơn & lịch sử'], ['/pricing', 'pricing', 'wallet', 4, 'Xem gói dịch vụ']]
    };
    const [secCta, priCta] = ctaMap[resolved.route] || ctaMap.dashboard;
    const secBtn = document.getElementById('bt-toolbar-secondary');
    const priBtn = document.getElementById('bt-toolbar-primary');
    if (secBtn && secCta) {
      secBtn.href = secCta[0];
      secBtn.dataset.nav = secCta[1];
      secBtn.innerHTML = `${ki(secCta[2], 'fs-4 me-1', secCta[3])}<span>${secCta[4]}</span>`;
    }
    if (priBtn && priCta) {
      priBtn.href = priCta[0];
      priBtn.dataset.nav = priCta[1];
      priBtn.innerHTML = `${ki(priCta[2], 'fs-4 me-1 text-white', priCta[3])}<span>${priCta[4]}</span>`;
    }

    const dashLink = document.getElementById('bt-aside-dashboard-link');
    const launchLink = document.getElementById('bt-aside-launcher-link');
    if (dashLink) dashLink.classList.toggle('active', resolved.route === 'dashboard');
    if (launchLink) launchLink.classList.toggle('active', resolved.route === 'launcher');

    // Sync active state on all Accordion sub-items (.menu-sub .menu-link) & auto-open active parent accordion
    document.querySelectorAll('#kt_aside_menu_wrapper .menu-sub .menu-link[data-nav]').forEach((item) => {
      const match = item.dataset.nav === resolved.route;
      item.classList.toggle('active', match);
      item.classList.toggle('is-active', match);
    });
    document.querySelectorAll('#kt_aside_menu_wrapper [data-bt-accordion]').forEach((acc) => {
      const key = acc.dataset.btAccordion;
      const isHere = key === resolved.section;
      acc.classList.toggle('here', isHere);
      if (isHere) {
        acc.classList.add('show');
        acc.querySelector(':scope > .menu-sub')?.classList.add('show');
        const btn = acc.querySelector('[data-bt-acc-trigger]');
        if (btn) btn.setAttribute('aria-expanded', 'true');
      }
    });

    const u = window.businessSession?.user;
    const isAdmin = u?.role === 'Admin';
    const isAdminOrLocal = isAdmin || window.businessSession?.enabled === false;
    const isGuestAuthOrLanding = resolved.route === 'landing'
      || (resolved.route === 'account' && !u && window.businessSession?.enabled !== false);
    document.body.classList.toggle('bt-public-fullbleed', isGuestAuthOrLanding);
    document.body.dataset.authState = u ? 'authenticated' : 'guest';
    const nameEl = document.getElementById('bt-aside-user-name');
    const roleEl = document.getElementById('bt-aside-user-role');
    const monoEl = document.getElementById('bt-aside-user-monogram');
    const notifBtn = document.getElementById('bt-notifications-trigger');
    const widgetsNav = document.getElementById('admin-widgets-nav');
    const adminAcc = document.getElementById('bt-admin-accordion');

    if (nameEl) nameEl.textContent = u ? u.name : 'Khách truy cập';
    if (roleEl) roleEl.textContent = u ? (isAdmin ? 'Quản trị viên' : u.email || 'Tài khoản nghiên cứu') : 'Đăng nhập để lưu hồ sơ';
    if (monoEl) monoEl.textContent = u?.name ? (u.name.trim()[0] || 'U').toUpperCase() : 'BT';
    if (notifBtn) notifBtn.hidden = !u?.id;
    if (widgetsNav) widgetsNav.hidden = !isAdmin;
    if (adminAcc) adminAcc.hidden = !isAdmin;
    document.querySelectorAll('#kt_aside_menu_wrapper [data-bt-admin-sub="true"]').forEach((el) => {
      el.hidden = !isAdminOrLocal;
    });
    document.querySelectorAll('#kt_aside_menu_wrapper [data-bt-local-only="true"]').forEach((el) => {
      el.hidden = window.businessSession?.enabled !== false;
    });
    window.BrandTrackerFeatures?.applyDomVisibility?.();
  }

  // Interactive Sidebar Accordion Toggle (Metronic Demo 10 menu-accordion show/hide)
  const asideWrapper = document.getElementById('kt_aside_menu_wrapper');
  function toggleAccordion(trigger) {
    const acc = trigger?.closest('[data-bt-accordion]');
    if (!acc) return;
    const sub = acc.querySelector(':scope > .menu-sub');
    const willOpen = !acc.classList.contains('show');
    acc.classList.toggle('show', willOpen);
    acc.classList.toggle('hover', willOpen);
    if (sub) sub.classList.toggle('show', willOpen);
    trigger.setAttribute('aria-expanded', String(willOpen));
  }
  asideWrapper?.addEventListener('click', (ev) => {
    const trigger = ev.target.closest('[data-bt-acc-trigger]');
    if (trigger) {
      ev.preventDefault();
      ev.stopPropagation();
      toggleAccordion(trigger);
    }
  });
  asideWrapper?.addEventListener('keydown', (ev) => {
    const trigger = ev.target.closest('[data-bt-acc-trigger]');
    if (trigger && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      toggleAccordion(trigger);
    }
  });

  // --- Email Notifications Drawer (with AbortController, Retry & Owner Fencing) ---
  const notifStateLabels = new Map([
    ['Pending', 'Chờ gửi'],
    ['Sending', 'Đang gửi'],
    ['Sent', 'SMTP đã nhận'],
    ['Failed', 'Gửi thất bại'],
    ['Unknown', 'Chưa xác định đã gửi'],
    ['Cancelled', 'Đã hủy'],
    ['Expired', 'Hết hạn']
  ]);
  const notifTimeFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
  let notifAbort = null, notifOpener = null;

  function activeOwnerId() {
    return window.businessSession?.user?.id || null;
  }

  function closeNotificationsDrawer(restoreFocus = true) {
    notifAbort?.abort();
    notifAbort = null;
    const drawer = document.getElementById('bt-notifications-drawer');
    const backdrop = document.getElementById('bt-notifications-backdrop');
    const body = document.getElementById('bt-notifications-body');
    if (drawer) drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (body) body.replaceChildren();
    if (restoreFocus && notifOpener?.isConnected && !notifOpener.hidden) notifOpener.focus();
  }

  async function loadNotificationHistory(owner) {
    notifAbort?.abort();
    const ctrl = new AbortController();
    notifAbort = ctrl;
    const body = document.getElementById('bt-notifications-body');
    if (!body) return;

    body.innerHTML = `
      <div class="p-5 d-grid gap-3" role="status">
        <span class="visually-hidden">Đang tải thông báo email</span>
        <div class="placeholder-glow"><span class="placeholder col-12 rounded py-4"></span></div>
        <div class="placeholder-glow"><span class="placeholder col-10 rounded py-4"></span></div>
      </div>
    `;

    try {
      const res = await fetch('/api/account/notifications/history', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('Email history unavailable');
      const items = await res.json();
      if (!Array.isArray(items) || !items.every((it) => it && typeof it === 'object' && ['id', 'subject', 'state', 'createdUtc'].every((k) => typeof it[k] === 'string'))) {
        throw new Error('Invalid email history');
      }
      if (ctrl.signal.aborted || activeOwnerId() !== owner) return;

      body.replaceChildren();
      if (!items.length) {
        const empty = document.createElement('p');
        empty.setAttribute('role', 'status');
        empty.className = 'p-6 text-center mb-0';
        empty.textContent = 'Chưa có thông báo email.';
        body.appendChild(empty);
        return;
      }

      const ul = document.createElement('ul');
      ul.setAttribute('aria-label', 'Lịch sử thông báo email');
      ul.className = 'list-unstyled m-0 p-0';
      for (const item of items) {
        const li = document.createElement('li');
        li.className = 'd-flex gap-3 px-5 py-4 border-bottom';
        const iconWrap = document.createElement('span');
        iconWrap.className = 'symbol symbol-40px flex-shrink-0';
        iconWrap.innerHTML = `<span class="symbol-label bg-light-primary">${ki('sms', 'fs-3 text-primary', 2)}</span>`;

        const content = document.createElement('div');
        content.className = 'min-w-0 d-grid gap-1';
        const subj = document.createElement('div');
        subj.className = 'fw-semibold text-break';
        subj.textContent = item.subject;
        const badge = document.createElement('span');
        badge.className = 'badge badge-light w-fit';
        badge.style.width = 'fit-content';
        badge.textContent = notifStateLabels.get(item.state) || 'Trạng thái chưa xác định';
        content.append(subj, badge);

        if (Number.isFinite(Date.parse(item.createdUtc))) {
          const time = document.createElement('time');
          time.dateTime = item.createdUtc;
          time.style.fontSize = '12px';
          time.style.color = 'var(--bt-d10-muted)';
          time.textContent = notifTimeFmt.format(new Date(item.createdUtc));
          content.appendChild(time);
        }
        li.append(iconWrap, content);
        ul.appendChild(li);
      }
      body.appendChild(ul);
    } catch {
      if (ctrl.signal.aborted || activeOwnerId() !== owner) return;
      body.replaceChildren();
      const wrap = document.createElement('div');
      wrap.className = 'p-5 d-grid gap-3';
      const alertEl = document.createElement('div');
      alertEl.setAttribute('role', 'alert');
      alertEl.className = 'alert alert-danger mb-0';
      alertEl.textContent = 'Chưa tải được thông báo email.';
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-light';
      retryBtn.style.minHeight = '44px';
      retryBtn.textContent = 'Thử lại';
      retryBtn.onclick = () => loadNotificationHistory(owner);
      wrap.append(alertEl, retryBtn);
      body.appendChild(wrap);
    }
  }

  function openNotificationsDrawer() {
    const owner = activeOwnerId();
    if (!owner) return;
    notifOpener = document.activeElement;
    const drawer = document.getElementById('bt-notifications-drawer');
    const backdrop = document.getElementById('bt-notifications-backdrop');
    if (backdrop) backdrop.hidden = false;
    if (drawer) drawer.hidden = false;
    document.getElementById('bt-notifications-close')?.focus();
    void loadNotificationHistory(owner);
  }

  document.getElementById('bt-notifications-trigger')?.addEventListener('click', openNotificationsDrawer);
  document.getElementById('bt-notifications-close')?.addEventListener('click', () => closeNotificationsDrawer(true));
  document.getElementById('bt-notifications-backdrop')?.addEventListener('click', () => closeNotificationsDrawer(true));
  document.getElementById('bt-notifications-settings-link')?.addEventListener('click', () => closeNotificationsDrawer(false));

  document.addEventListener('keydown', (e) => {
    const drawer = document.getElementById('bt-notifications-drawer');
    if (e.key === 'Escape' && drawer && !drawer.hidden) {
      e.preventDefault();
      closeNotificationsDrawer(true);
    }
  });

  let knownNotifOwner = activeOwnerId();
  const handleSessionOrPage = () => {
    const nextOwner = activeOwnerId();
    if (nextOwner !== knownNotifOwner) {
      knownNotifOwner = nextOwner;
      closeNotificationsDrawer(false);
    }
    syncShellState();
  };

  window.addEventListener('brandtracker:page', handleSessionOrPage);
  window.addEventListener('brandtracker:session-changed', handleSessionOrPage);
  syncShellState();
})();
