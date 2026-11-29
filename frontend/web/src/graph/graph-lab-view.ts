(function () {
  'use strict';

  var TABS = [
    { key: 'explorer', label: 'Khám phá' },
    { key: 'filters', label: 'Bộ lọc' },
    { key: 'pins', label: 'Đối chiếu' },
    { key: 'trace', label: 'Chuỗi liên kết' },
    { key: 'insights', label: 'Phân tích' }
  ];

  function create(callbacks) {
    var cb = callbacks || {};
    var root = document.createElement('aside');
    root.className = 'bt-graph-lab';
    root.setAttribute('data-density', 'compact');
    root.setAttribute('aria-label', 'Phòng lab dữ liệu');

    var header = document.createElement('header');
    header.className = 'bt-lab-header';

    var titleGroup = document.createElement('div');
    titleGroup.className = 'bt-lab-title-group';

    var heading = document.createElement('h2');
    heading.className = 'bt-lab-heading';
    heading.textContent = 'Phòng lab dữ liệu';

    var scopeNote = document.createElement('p');
    scopeNote.className = 'bt-lab-scope';
    scopeNote.textContent = 'Chỉ dữ liệu đã tải; liên kết không chứng minh quan hệ nhân quả.';

    titleGroup.appendChild(heading);
    titleGroup.appendChild(scopeNote);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'bt-lab-close';
    closeBtn.setAttribute('aria-label', 'Đóng phòng lab');
    closeBtn.textContent = '×';

    function handleClose() {
      if (typeof cb.onClose === 'function') {
        cb.onClose();
      }
    }
    closeBtn.addEventListener('click', handleClose);

    header.appendChild(titleGroup);
    header.appendChild(closeBtn);
    root.appendChild(header);

    var helpDetails = document.createElement('details');
    helpDetails.className = 'bt-lab-help';

    var helpSummary = document.createElement('summary');
    helpSummary.className = 'bt-lab-help-summary';
    helpSummary.textContent = 'Quy chuẩn nhãn & chỉ số dữ liệu';
    helpDetails.appendChild(helpSummary);

    var helpList = document.createElement('ul');
    helpList.className = 'bt-lab-help-list';

    var helpItems = [
      'Nhãn định danh: Gốc (dữ liệu nguồn), Quy tắc (tự động hóa), Chuyên viên (kiểm tra thủ công), AI (mô hình gợi ý).',
      'Chỉ số chưa xác định: Đại diện cho dữ liệu thiếu hoặc chưa đo lường; không đồng nghĩa với giá trị bằng 0.',
      'Kiểm duyệt trước AI: Xem trước bằng chứng và xác nhận ngữ cảnh trước khi gửi dữ liệu cho AI.'
    ];

    for (var i = 0; i < helpItems.length; i++) {
      var li = document.createElement('li');
      li.textContent = helpItems[i];
      helpList.appendChild(li);
    }
    helpDetails.appendChild(helpList);
    root.appendChild(helpDetails);

    var tabList = document.createElement('div');
    tabList.className = 'bt-lab-tablist';
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Phân hệ phòng lab');

    var panelsContainer = document.createElement('div');
    panelsContainer.className = 'bt-lab-panels';

    var tabButtons = {};
    var panelElements = {};
    var slots = {};
    var currentTabIndex = 0;

    for (var t = 0; t < TABS.length; t++) {
      (function (index) {
        var conf = TABS[index];
        var tabId = 'bt-tab-' + conf.key;
        var panelId = 'bt-panel-' + conf.key;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bt-lab-tab' + (index === 0 ? ' is-active' : '');
        btn.id = tabId;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-controls', panelId);
        btn.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
        btn.setAttribute('tabindex', index === 0 ? '0' : '-1');
        btn.textContent = conf.label;

        btn.addEventListener('click', function () {
          setTabByIndex(index);
        });

        tabList.appendChild(btn);
        tabButtons[conf.key] = btn;

        var panel = document.createElement('div');
        panel.className = 'bt-lab-panel' + (index === 0 ? ' is-active' : '');
        panel.id = panelId;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tabId);
        panel.setAttribute('tabindex', '0');
        if (index !== 0) {
          panel.hidden = true;
        }

        var slot = document.createElement('div');
        slot.className = 'bt-lab-slot bt-lab-slot-' + conf.key;
        panel.appendChild(slot);

        panelsContainer.appendChild(panel);
        panelElements[conf.key] = panel;
        slots[conf.key] = slot;
      })(t);
    }

    function setTabByIndex(index) {
      if (index < 0 || index >= TABS.length) return;
      currentTabIndex = index;
      for (var j = 0; j < TABS.length; j++) {
        var key = TABS[j].key;
        var isCurrent = (j === index);
        var btn = tabButtons[key];
        var panel = panelElements[key];

        btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        btn.setAttribute('tabindex', isCurrent ? '0' : '-1');
        btn.classList.toggle('is-active', isCurrent);
        panel.hidden = !isCurrent;
        panel.classList.toggle('is-active', isCurrent);
      }
      tabButtons[TABS[index].key].focus();
    }

    function setTab(key) {
      for (var k = 0; k < TABS.length; k++) {
        if (TABS[k].key === key) {
          setTabByIndex(k);
          return;
        }
      }
    }

    function handleTabKeydown(e) {
      var handled = false;
      var newIndex = currentTabIndex;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        newIndex = (currentTabIndex + 1) % TABS.length;
        handled = true;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        newIndex = (currentTabIndex - 1 + TABS.length) % TABS.length;
        handled = true;
      } else if (e.key === 'Home') {
        newIndex = 0;
        handled = true;
      } else if (e.key === 'End') {
        newIndex = TABS.length - 1;
        handled = true;
      }
      if (handled) {
        e.preventDefault();
        setTabByIndex(newIndex);
      }
    }
    tabList.addEventListener('keydown', handleTabKeydown);

    root.appendChild(tabList);
    root.appendChild(panelsContainer);

    var footer = document.createElement('footer');
    footer.className = 'bt-lab-status';
    footer.setAttribute('role', 'status');
    footer.setAttribute('aria-live', 'polite');

    var statusDot = document.createElement('span');
    statusDot.className = 'bt-lab-status-dot';
    statusDot.setAttribute('aria-hidden', 'true');

    var statusText = document.createElement('span');
    statusText.className = 'bt-lab-status-text';
    statusText.textContent = 'Đang chuẩn bị dữ liệu đã tải';

    footer.appendChild(statusDot);
    footer.appendChild(statusText);
    root.appendChild(footer);

    function setStatus(text) {
      statusText.textContent = text || '';
    }

    function dispose() {
      closeBtn.removeEventListener('click', handleClose);
      tabList.removeEventListener('keydown', handleTabKeydown);
      if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    }

    return {
      element: root,
      slots: slots,
      setTab: setTab,
      setStatus: setStatus,
      dispose: dispose
    };
  }

  window.GraphLabView = { create: create };
})();
