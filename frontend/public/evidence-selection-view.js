(function () {
  'use strict';

  function create(options) {
    var opts = options || {};
    var onClear = opts.onClear;
    var onRetry = opts.onRetry;

    var root = document.createElement('div');
    root.className = 'bt-evidence-selection';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-busy', 'false');
    root.hidden = true;

    var header = document.createElement('div');
    header.className = 'bt-evidence-selection__header';
    var title = document.createElement('h2');
    title.className = 'bt-evidence-selection__title';
    header.appendChild(title);
    root.appendChild(header);

    var scopeNote = document.createElement('p');
    scopeNote.className = 'bt-evidence-selection__scope-note';
    root.appendChild(scopeNote);

    var counts = document.createElement('p');
    counts.className = 'bt-evidence-selection__counts';
    root.appendChild(counts);

    var details = document.createElement('details');
    details.className = 'bt-evidence-selection__details';
    var summary = document.createElement('summary');
    summary.className = 'bt-evidence-selection__summary';
    details.appendChild(summary);
    var list = document.createElement('ul');
    list.className = 'bt-evidence-selection__list';
    details.appendChild(list);
    root.appendChild(details);

    var errorBox = document.createElement('div');
    errorBox.className = 'bt-evidence-selection__error';
    errorBox.setAttribute('role', 'alert');
    errorBox.hidden = true;
    root.appendChild(errorBox);

    var actions = document.createElement('div');
    actions.className = 'bt-evidence-selection__actions';
    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'bt-evidence-selection__btn bt-evidence-selection__btn--clear';
    clearBtn.textContent = 'Mở toàn bộ bài';
    actions.appendChild(clearBtn);

    var retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'bt-evidence-selection__btn bt-evidence-selection__btn--retry';
    retryBtn.textContent = 'Tải lại tập đã chọn';
    retryBtn.hidden = true;
    actions.appendChild(retryBtn);
    root.appendChild(actions);

    function handleClear() {
      if (typeof onClear === 'function') onClear();
    }
    function handleRetry() {
      if (typeof onRetry === 'function') onRetry();
    }
    clearBtn.addEventListener('click', handleClear);
    retryBtn.addEventListener('click', handleRetry);

    function update(model) {
      var m = model || {};
      var active = Boolean(m.active);
      root.hidden = !active;

      var selectedCount = typeof m.selectedCount === 'number' ? m.selectedCount : 0;
      var loadedCount = typeof m.loadedCount === 'number' ? m.loadedCount : 0;
      var readyCount = typeof m.readyCount === 'number' ? m.readyCount : 0;
      var pendingCount = typeof m.pendingCount === 'number' ? m.pendingCount : 0;
      var busy = Boolean(m.busy);
      var error = m.error != null && m.error !== '' ? String(m.error) : null;
      var labels = Array.isArray(m.labels) ? m.labels : [];

      root.setAttribute('aria-busy', busy ? 'true' : 'false');
      title.textContent = 'Phản hồi đã chọn từ phòng lab (' + selectedCount + ')';
      scopeNote.textContent = 'Đã tải ' + loadedCount + '/' + selectedCount + '. Chỉ phản hồi được duyệt đưa vào trong tập này mới được chốt cho AI; bình luận khác trong bài chưa được thêm.';
      counts.textContent = 'Sẵn sàng: ' + readyCount + ' · Chờ xử lý: ' + pendingCount;
      summary.textContent = 'Danh sách phản hồi (' + labels.length + ')';

      while (list.firstChild) {
        list.removeChild(list.firstChild);
      }
      for (var i = 0; i < labels.length; i++) {
        var item = labels[i];
        var li = document.createElement('li');
        li.className = 'bt-evidence-selection__item';
        var id = item && item.id != null ? String(item.id) : '';
        var lbl = item && item.label != null ? String(item.label) : '';
        li.textContent = id ? id + ': ' + lbl : lbl;
        list.appendChild(li);
      }

      clearBtn.disabled = busy;
      retryBtn.disabled = busy;

      if (error) {
        errorBox.textContent = error;
        errorBox.hidden = false;
        retryBtn.hidden = false;
      } else {
        errorBox.textContent = '';
        errorBox.hidden = true;
        retryBtn.hidden = true;
      }
    }

    function dispose() {
      clearBtn.removeEventListener('click', handleClear);
      retryBtn.removeEventListener('click', handleRetry);
      while (root.firstChild) {
        root.removeChild(root.firstChild);
      }
      if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    }

    return {
      element: root,
      update: update,
      dispose: dispose
    };
  }

  var api = { create: create };
  if (typeof window !== 'undefined') {
    window.EvidenceSelectionView = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
