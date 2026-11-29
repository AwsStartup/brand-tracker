/* First-run guide for new BrandTracker accounts; uses the Web Product Demo 10 shell. */
(() => {
  'use strict';

  const steps = [
    {
      icon: 'profile-user',
      title: 'Tạo hồ sơ thương hiệu',
      summary: 'Bắt đầu bằng doanh nghiệp, sản phẩm, dịch vụ hoặc cá nhân có thương hiệu mà bạn muốn theo dõi.',
      details: [
        'Nhập tên đủ cụ thể để phân biệt với những thương hiệu trùng tên.',
        'Kiểm tra mô tả và từ khóa nhận diện trước khi dùng hồ sơ cho lượt thu thập.',
        'Hồ sơ giúp giới hạn câu hỏi và kết quả vào đúng đối tượng bạn quan tâm.'
      ],
      route: '/brands',
      routeName: 'brands',
      action: 'Mở Thương hiệu'
    },
    {
      icon: 'cloud-add',
      title: 'Thu thập phản hồi',
      summary: 'Chọn đối tượng, câu hỏi, nguồn và khoảng thời gian để lấy các cuộc trò chuyện liên quan.',
      details: [
        'Nêu câu hỏi về phản hồi hoặc vấn đề cần cải thiện; ví dụ: khách hàng gặp khó khăn gì khi dùng dịch vụ?',
        'Chọn nguồn phù hợp và bắt đầu thu thập. Kết quả phụ thuộc quyền truy cập, dữ liệu công khai và giới hạn của nguồn.',
        'Bạn có thể theo dõi tiến độ và xem lý do khi nguồn trả về ít dữ liệu hoặc chưa có dữ liệu.'
      ],
      route: '/collect',
      routeName: 'collect',
      action: 'Mở Thu thập'
    },
    {
      icon: 'messages',
      title: 'Kiểm tra hội thoại và bằng chứng',
      summary: 'Đọc nội dung gốc, ngữ cảnh trao đổi và phản hồi trái chiều trước khi kết luận.',
      details: [
        'Mở Hội thoại để tìm bài viết, bình luận và các nhánh trả lời đã thu thập.',
        'Đối chiếu trích dẫn với bài gốc; dữ liệu thu thập có thể thiếu hoặc chỉ đại diện cho một mẫu nhỏ.',
        'Chỉ dùng AI khi cần tổng hợp. Kết quả phân tích là gợi ý để bạn đánh giá, không thay cho xác minh.'
      ],
      route: '/conversations',
      routeName: 'conversations',
      action: 'Mở Hội thoại'
    },
    {
      icon: 'check-square',
      title: 'Ghi vấn đề và theo dõi cải thiện',
      summary: 'Chuyển điều đã xác minh thành hồ sơ xử lý có hành động, bằng chứng và kết quả.',
      details: [
        'Trong CRM, tạo hồ sơ thương hiệu rồi ghi vấn đề cần xử lý.',
        'Thêm hành động, nguồn bằng chứng và người phụ trách; cập nhật kết quả sau khi thực hiện.',
        'Đánh dấu đã giải quyết khi đã kiểm tra kết quả. Bạn có thể xem lại hoạt động và tiếp tục theo dõi.'
      ],
      route: '/crm',
      routeName: 'crm',
      action: 'Mở CRM'
    }
  ];

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function icon(name) {
    return `<span class="symbol symbol-40px symbol-circle bg-light-primary text-primary" aria-hidden="true"><span class="symbol-label">` +
      `<i class="ki-duotone ki-${name} fs-2 text-primary"><span class="path1"></span><span class="path2"></span><span class="path3"></span></i></span></span>`;
  }

  function init() {
    const host = document.getElementById('brandtracker-app');
    const opener = document.getElementById('bt-open-user-guide');
    if (!host || !opener || document.getElementById('bt-user-guide')) return;

    const dialog = document.createElement('dialog');
    dialog.id = 'bt-user-guide';
    dialog.className = 'bt-user-guide';
    dialog.setAttribute('aria-labelledby', 'bt-user-guide-title');
    dialog.innerHTML = `
      <div class="bt-user-guide__surface">
        <header class="bt-user-guide__header">
          <div class="bt-user-guide__heading">
            ${icon('question-2')}
            <div>
              <p class="bt-user-guide__eyebrow">LỘ TRÌNH SỬ DỤNG</p>
              <h2 id="bt-user-guide-title">Bắt đầu với BrandTracker</h2>
              <p id="bt-user-guide-intro">Đi theo 4 bước để biến phản hồi thành việc cải thiện có thể theo dõi.</p>
            </div>
          </div>
          <button type="button" class="bt-user-guide__close" data-guide-close aria-label="Đóng hướng dẫn">×</button>
        </header>
        <nav class="bt-user-guide__steps" aria-label="Các bước hướng dẫn"></nav>
        <section class="bt-user-guide__content" aria-live="polite" aria-atomic="true"></section>
        <footer class="bt-user-guide__footer">
          <button type="button" class="btn btn-light bt-user-guide__prev" data-guide-prev>Quay lại</button>
          <span class="bt-user-guide__count" aria-live="polite"></span>
          <div class="bt-user-guide__actions">
            <button type="button" class="btn btn-light" data-guide-close>Để sau</button>
            <button type="button" class="btn btn-primary bt-user-guide__next" data-guide-next>Tiếp theo</button>
          </div>
        </footer>
      </div>`;
    host.append(dialog);

    const stepNav = dialog.querySelector('.bt-user-guide__steps');
    const content = dialog.querySelector('.bt-user-guide__content');
    const prev = dialog.querySelector('[data-guide-prev]');
    const next = dialog.querySelector('[data-guide-next]');
    const count = dialog.querySelector('.bt-user-guide__count');
    let activeStep = 0;

    stepNav.innerHTML = steps.map((step, index) => `
      <button type="button" class="bt-user-guide__step" data-guide-step="${index}" aria-label="Bước ${index + 1}: ${escapeHtml(step.title)}">
        <span class="bt-user-guide__step-number">${index + 1}</span><span>${escapeHtml(step.title)}</span>
      </button>`).join('');

    function renderStep() {
      const step = steps[activeStep];
      stepNav.querySelectorAll('[data-guide-step]').forEach((button, index) => {
        button.classList.toggle('is-active', index === activeStep);
        button.classList.toggle('is-complete', index < activeStep);
        if (index === activeStep) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      content.innerHTML = `
        <div class="bt-user-guide__step-heading">${icon(step.icon)}<div><p class="bt-user-guide__eyebrow">BƯỚC ${activeStep + 1} / ${steps.length}</p><h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.summary)}</p></div></div>
        <ul class="bt-user-guide__details">${step.details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join('')}</ul>
        <a class="btn btn-primary bt-user-guide__route" href="${step.route}" data-nav="${step.routeName}">${escapeHtml(step.action)} <span aria-hidden="true">→</span></a>`;
      prev.disabled = activeStep === 0;
      next.textContent = activeStep === steps.length - 1 ? 'Hoàn tất' : 'Tiếp theo';
      count.textContent = `Bước ${activeStep + 1} trên ${steps.length}`;
    }

    function close() {
      if (dialog.open) dialog.close();
    }

    opener.addEventListener('click', () => window.BrandTrackerUserGuide.open());
    dialog.querySelectorAll('[data-guide-close]').forEach((button) => button.addEventListener('click', close));
    dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
    stepNav.addEventListener('click', (event) => {
      const button = event.target.closest('[data-guide-step]');
      if (!button) return;
      activeStep = Number(button.dataset.guideStep);
      renderStep();
    });
    prev.addEventListener('click', () => { if (activeStep > 0) { activeStep--; renderStep(); } });
    next.addEventListener('click', () => {
      if (activeStep < steps.length - 1) { activeStep++; renderStep(); }
      else close();
    });
    content.addEventListener('click', (event) => {
      if (event.target.closest('[data-nav]')) close();
    });

    window.BrandTrackerUserGuide = {
      open({ welcome = false } = {}) {
        if (!window.businessSession?.user) return;
        activeStep = 0;
        dialog.querySelector('#bt-user-guide-intro').textContent = welcome
          ? 'Tài khoản của bạn đã sẵn sàng. Làm theo các bước dưới đây để bắt đầu theo dõi phản hồi và cải thiện thương hiệu.'
          : 'Đi theo 4 bước để biến phản hồi thành việc cải thiện có thể theo dõi.';
        renderStep();
        if (!dialog.open) dialog.showModal();
      }
    };

    renderStep();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
