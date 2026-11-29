(function () {
  'use strict';

  window.GraphReviewView = {
    create: function (handlers) {
      handlers = handlers || {};
      var onBrand = handlers.onBrand;
      var onFilter = handlers.onFilter;
      var onReload = handlers.onReload;
      var onReset = handlers.onReset;

      var root = document.createElement('div');
      root.className = 'bt-graph-review';

      // R01: Heading and Note
      var header = document.createElement('div');
      header.className = 'bt-graph-review__header';
      var title = document.createElement('h3');
      title.className = 'bt-graph-review__title';
      title.textContent = 'Nhãn người duyệt';
      var note = document.createElement('p');
      note.className = 'bt-graph-review__note';
      note.textContent = 'Chỉ áp dụng cho bình luận đã tải của một thương hiệu, độc lập với nhãn quy tắc và AI.';
      header.appendChild(title);
      header.appendChild(note);
      root.appendChild(header);

      // R02: Brand select & Hint
      var brandGroup = document.createElement('div');
      brandGroup.className = 'bt-graph-review__field';
      var brandLabel = document.createElement('label');
      brandLabel.className = 'bt-graph-review__label';
      brandLabel.htmlFor = 'bt-gr-brand-select';
      brandLabel.textContent = 'Thương hiệu';
      var brandSelect = document.createElement('select');
      brandSelect.id = 'bt-gr-brand-select';
      brandSelect.className = 'bt-graph-review__select';
      var brandHint = document.createElement('p');
      brandHint.className = 'bt-graph-review__hint';
      brandHint.style.display = 'none';
      brandGroup.appendChild(brandLabel);
      brandGroup.appendChild(brandSelect);
      brandGroup.appendChild(brandHint);
      root.appendChild(brandGroup);

      // R03: Status
      var statusEl = document.createElement('div');
      statusEl.className = 'bt-graph-review__status';
      statusEl.setAttribute('role', 'status');
      statusEl.setAttribute('aria-busy', 'false');
      root.appendChild(statusEl);

      // R11: Error alert
      var errorEl = document.createElement('div');
      errorEl.className = 'bt-graph-review__error';
      errorEl.setAttribute('role', 'alert');
      errorEl.style.display = 'none';
      root.appendChild(errorEl);

      // R04: Counts
      var countsSection = document.createElement('div');
      countsSection.className = 'bt-graph-review__counts';

      function createCountItem(label) {
        var row = document.createElement('div');
        row.className = 'bt-graph-review__count-item';
        var lbl = document.createElement('span');
        lbl.className = 'bt-graph-review__count-label';
        lbl.textContent = label;
        var val = document.createElement('span');
        val.className = 'bt-graph-review__count-val';
        val.textContent = '0';
        row.appendChild(lbl);
        row.appendChild(val);
        countsSection.appendChild(row);
        return val;
      }
      var cntComments = createCountItem('Bình luận');
      var cntAnnotated = createCountItem('Đã duyệt');
      var cntFresh = createCountItem('Hiện hành');
      var cntStale = createCountItem('Lệch nguồn');
      var cntUnreviewed = createCountItem('Chưa duyệt');
      root.appendChild(countsSection);

      // R05-R10: Filters
      var filtersSection = document.createElement('div');
      filtersSection.className = 'bt-graph-review__filters';

      function createFilter(id, labelText, filterKey, optionsList) {
        var group = document.createElement('div');
        group.className = 'bt-graph-review__field';
        var label = document.createElement('label');
        label.className = 'bt-graph-review__label';
        label.htmlFor = id;
        label.textContent = labelText;
        var select = document.createElement('select');
        select.id = id;
        select.className = 'bt-graph-review__select';
        if (optionsList) {
          optionsList.forEach(function (opt) {
            var o = document.createElement('option');
            o.value = opt.value;
            o.textContent = opt.label;
            select.appendChild(o);
          });
        }
        group.appendChild(label);
        group.appendChild(select);
        filtersSection.appendChild(group);
        return { select: select, key: filterKey };
      }

      var fStatus = createFilter('bt-gr-status', 'Trạng thái duyệt', 'reviewStatus', [
        { value: '', label: 'Tất cả trạng thái' },
        { value: 'fresh', label: 'Hiện hành (nguồn không đổi)' },
        { value: 'stale', label: 'Lệch nguồn (nguồn đã đổi)' },
        { value: 'unreviewed', label: 'Chưa duyệt (chưa có nhãn)' }
      ]);
      var fDecision = createFilter('bt-gr-decision', 'Quyết định duyệt', 'reviewDecision', [
        { value: '', label: 'Tất cả quyết định' },
        { value: 'Include', label: 'Bao gồm (Include)' },
        { value: 'Exclude', label: 'Loại trừ (Exclude)' },
        { value: 'NeedsReview', label: 'Cần xem xét (NeedsReview)' }
      ]);
      var fRelevance = createFilter('bt-gr-relevance', 'Độ liên quan', 'reviewRelevance', [
        { value: '', label: 'Tất cả độ liên quan' },
        { value: 'Relevant', label: 'Liên quan' },
        { value: 'Irrelevant', label: 'Không liên quan' },
        { value: 'Uncertain', label: 'Chưa rõ' }
      ]);
      var fSentiment = createFilter('bt-gr-sentiment', 'Sắc thái duyệt', 'reviewSentiment', [
        { value: '', label: 'Tất cả sắc thái' },
        { value: 'Positive', label: 'Tích cực' },
        { value: 'Negative', label: 'Tiêu cực' },
        { value: 'Neutral', label: 'Trung tính' },
        { value: 'Mixed', label: 'Hỗn hợp' },
        { value: 'Unknown', label: 'Không xác định' }
      ]);
      var fIntent = createFilter('bt-gr-intent', 'Ý định duyệt', 'reviewIntent', [
        { value: '', label: 'Tất cả ý định' },
        { value: 'Praise', label: 'Khen ngợi' },
        { value: 'Complaint', label: 'Khiếu nại / Phàn nàn' },
        { value: 'Question', label: 'Câu hỏi / Thắc mắc' },
        { value: 'Suggestion', label: 'Góp ý / Đề xuất' },
        { value: 'Warning', label: 'Cảnh báo' },
        { value: 'Unknown', label: 'Không xác định' }
      ]);
      var fTag = createFilter('bt-gr-tag', 'Thẻ duyệt', 'reviewTag', null);
      root.appendChild(filtersSection);

      // R11: Actions
      var actions = document.createElement('div');
      actions.className = 'bt-graph-review__actions';
      var reloadBtn = document.createElement('button');
      reloadBtn.type = 'button';
      reloadBtn.className = 'bt-graph-review__btn bt-graph-review__btn--reload';
      reloadBtn.textContent = 'Tải lại nhãn đã lưu';
      var resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'bt-graph-review__btn bt-graph-review__btn--reset';
      resetBtn.textContent = 'Bỏ lọc nhãn';
      actions.appendChild(reloadBtn);
      actions.appendChild(resetBtn);
      root.appendChild(actions);

      // Event Listeners
      var filterControls = [fStatus, fDecision, fRelevance, fSentiment, fIntent, fTag];
      var filterListeners = [];

      function handleBrandChange() {
        if (typeof onBrand === 'function') onBrand(brandSelect.value);
      }
      brandSelect.addEventListener('change', handleBrandChange);

      filterControls.forEach(function (ctrl) {
        function listener() {
          if (typeof onFilter === 'function') onFilter(ctrl.key, ctrl.select.value);
        }
        ctrl.select.addEventListener('change', listener);
        filterListeners.push({ el: ctrl.select, fn: listener });
      });

      function handleReloadClick() {
        if (typeof onReload === 'function') onReload();
      }
      reloadBtn.addEventListener('click', handleReloadClick);

      function handleResetClick() {
        if (typeof onReset === 'function') onReset();
      }
      resetBtn.addEventListener('click', handleResetClick);

      // R12: Update
      function update(model) {
        model = model || {};
        var brands = Array.isArray(model.brands) ? model.brands : [];
        var brandId = model.brandId || '';
        var phase = model.phase || 'idle';
        var isReady = (phase === 'ready');
        var counts = model.counts || {};
        var filters = model.filters || {};
        var tags = Array.isArray(model.tags) ? model.tags : [];
        var activeId = document.activeElement ? document.activeElement.id : null;

        // R02: Brands dropdown
        brandSelect.textContent = '';
        var placeholderOpt = document.createElement('option');
        placeholderOpt.value = '';
        placeholderOpt.textContent = 'Chọn thương hiệu';
        brandSelect.appendChild(placeholderOpt);

        brands.forEach(function (b) {
          if (!b) return;
          var opt = document.createElement('option');
          opt.value = String(b.id);
          opt.textContent = String(b.name);
          brandSelect.appendChild(opt);
        });
        brandSelect.value = brandId;
        brandSelect.disabled = (phase === 'brands' || phase === 'disabled');

        if (brands.length === 0 && phase === 'idle') {
          brandHint.textContent = 'Tạo thương hiệu trong mục Thương hiệu để tải nhãn.';
          brandHint.style.display = '';
        } else {
          brandHint.textContent = '';
          brandHint.style.display = 'none';
        }

        // R03: Status
        statusEl.setAttribute('aria-busy', (phase === 'loading' || phase === 'brands') ? 'true' : 'false');
        var statusMap = {
          brands: 'Đang tải danh sách thương hiệu...',
          loading: 'Đang tải nhãn...',
          ready: 'Đã sẵn sàng',
          error: 'Lỗi tải nhãn',
          disabled: 'Đăng nhập để tải nhãn đã lưu'
        };
        statusEl.textContent = statusMap[phase] || (brandId ? 'Đang chờ tải' : 'Chưa chọn thương hiệu');

        // R11: Error alert
        if (phase === 'error') {
          var errText = model.error || 'Đã xảy ra lỗi khi tải nhãn.';
          errorEl.textContent = errText + ' Bấm "Tải lại nhãn đã lưu" để thử lại.';
          errorEl.style.display = '';
        } else {
          errorEl.textContent = '';
          errorEl.style.display = 'none';
        }

        // R04: Counts
        cntComments.textContent = String(counts.comments != null ? counts.comments : 0);
        cntAnnotated.textContent = String(counts.annotated != null ? counts.annotated : 0);
        cntFresh.textContent = String(counts.fresh != null ? counts.fresh : 0);
        cntStale.textContent = String(counts.stale != null ? counts.stale : 0);
        cntUnreviewed.textContent = String(counts.unreviewed != null ? counts.unreviewed : 0);

        // R05-R09: Filters
        fStatus.select.value = filters.reviewStatus || '';
        fStatus.select.disabled = !isReady;
        fDecision.select.value = filters.reviewDecision || '';
        fDecision.select.disabled = !isReady;
        fRelevance.select.value = filters.reviewRelevance || '';
        fRelevance.select.disabled = !isReady;
        fSentiment.select.value = filters.reviewSentiment || '';
        fSentiment.select.disabled = !isReady;
        fIntent.select.value = filters.reviewIntent || '';
        fIntent.select.disabled = !isReady;

        // R10: Dynamic Tags
        fTag.select.textContent = '';
        var allTag = document.createElement('option');
        allTag.value = '';
        allTag.textContent = 'Tất cả thẻ';
        fTag.select.appendChild(allTag);
        tags.forEach(function (tag) {
          if (typeof tag !== 'string') return;
          var tOpt = document.createElement('option');
          tOpt.value = tag;
          tOpt.textContent = tag;
          fTag.select.appendChild(tOpt);
        });
        fTag.select.value = filters.reviewTag || '';
        fTag.select.disabled = !isReady;

        // R11: Buttons
        resetBtn.disabled = !isReady;
        reloadBtn.disabled = (!brandId && !(phase === 'error' && !brands.length)) || phase === 'loading' || phase === 'brands' || phase === 'disabled';

        // Focus preservation
        if (activeId) {
          var activeEl = document.getElementById(activeId);
          if (activeEl && root.contains(activeEl) && typeof activeEl.focus === 'function' && !activeEl.disabled) {
            activeEl.focus();
          }
        }
      }

      // R12: Dispose
      function dispose() {
        brandSelect.removeEventListener('change', handleBrandChange);
        filterListeners.forEach(function (fl) {
          fl.el.removeEventListener('change', fl.fn);
        });
        reloadBtn.removeEventListener('click', handleReloadClick);
        resetBtn.removeEventListener('click', handleResetClick);
        if (root.parentNode) {
          root.parentNode.removeChild(root);
        }
      }

      return { element: root, update: update, dispose: dispose };
    }
  };
})();
