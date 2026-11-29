window.GraphWorkbenchView = (function () {
  'use strict';

  function create(callbacks) {
    callbacks = callbacks || {};
    const onQuery = callbacks.onQuery || function () {};
    const onPick = callbacks.onPick || function () {};
    const onBack = callbacks.onBack || function () {};
    const onForward = callbacks.onForward || function () {};
    const onFocus = callbacks.onFocus || function () {};
    const onFit = callbacks.onFit || function () {};

    const abortController = new AbortController();
    const { signal } = abortController;

    const root = document.createElement('div');
    root.className = 'bt-graph-workbench';

    const header = document.createElement('div');
    header.className = 'bt-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'bt-title-wrap';

    const title = document.createElement('h2');
    title.className = 'bt-title';
    title.textContent = 'Phòng lab bằng chứng';

    const metaTags = document.createElement('div');
    metaTags.className = 'bt-meta-tags';

    const dimBadge = document.createElement('span');
    dimBadge.className = 'bt-badge';
    dimBadge.textContent = '2D';

    const statusEl = document.createElement('span');
    statusEl.className = 'bt-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');

    metaTags.append(dimBadge, statusEl);
    titleWrap.append(title, metaTags);
    header.append(titleWrap);

    const searchGroup = document.createElement('div');
    searchGroup.className = 'bt-search-group';

    const searchLabel = document.createElement('label');
    searchLabel.className = 'bt-search-label';
    searchLabel.htmlFor = 'bt-search-input';
    searchLabel.textContent = 'Tìm điểm trong phòng lab';

    const searchInput = document.createElement('input');
    searchInput.id = 'bt-search-input';
    searchInput.type = 'search';
    searchInput.className = 'bt-search-input';
    searchInput.placeholder = 'Tìm phản hồi, tác giả, loại điểm…';
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;

    const dropdown = document.createElement('div');
    dropdown.className = 'bt-results-dropdown';
    dropdown.hidden = true;

    const resultsMeta = document.createElement('div');
    resultsMeta.className = 'bt-results-meta';

    let searchOpen = false;
    const resultsList = document.createElement('div');
    resultsList.className = 'bt-results-list';

    const emptyEl = document.createElement('div');
    emptyEl.className = 'bt-results-empty';
    emptyEl.textContent = 'Không tìm thấy điểm phù hợp';

    dropdown.append(resultsMeta, resultsList, emptyEl);
    searchGroup.append(searchLabel, searchInput, dropdown);

    const actionsBar = document.createElement('div');
    actionsBar.className = 'bt-actions-bar';

    const navGroup = document.createElement('div');
    navGroup.className = 'bt-btn-group';

    const btnBack = document.createElement('button');
    btnBack.type = 'button';
    btnBack.className = 'bt-btn';
    btnBack.textContent = 'Điểm trước';
    btnBack.disabled = true;

    const btnForward = document.createElement('button');
    btnForward.type = 'button';
    btnForward.className = 'bt-btn';
    btnForward.textContent = 'Điểm sau';
    btnForward.disabled = true;

    navGroup.append(btnBack, btnForward);

    const selectionGroup = document.createElement('div');
    selectionGroup.className = 'bt-selection-group';

    const selectedLabelEl = document.createElement('span');
    selectedLabelEl.className = 'bt-selected-label';
    selectedLabelEl.textContent = 'Chưa chọn điểm';
    selectionGroup.append(selectedLabelEl);

    const viewGroup = document.createElement('div');
    viewGroup.className = 'bt-btn-group';

    const btnFocus = document.createElement('button');
    btnFocus.type = 'button';
    btnFocus.className = 'bt-btn';
    btnFocus.textContent = 'Định vị điểm đang chọn';
    btnFocus.disabled = true;

    const btnFit = document.createElement('button');
    btnFit.type = 'button';
    btnFit.className = 'bt-btn';
    btnFit.textContent = 'Vừa khung đồ thị';

    viewGroup.append(btnFocus, btnFit);
    actionsBar.append(navGroup, selectionGroup, viewGroup);

    root.append(header, searchGroup, actionsBar);

    searchInput.addEventListener('input', function (e) {
      searchOpen = true;
      onQuery(e.target.value);
    }, { signal });

    searchInput.addEventListener('focus', function () { searchOpen = true; dropdown.hidden = !searchInput.value.trim(); }, { signal });
    resultsList.addEventListener('click', function (event) {
      const button = event.target.closest('.bt-result-item');
      if (!button) return;
      onPick(button.dataset.nodeId);
      searchOpen = false; dropdown.hidden = true;
      searchInput.focus(); searchOpen = false; dropdown.hidden = true;
    }, { signal });

    btnBack.addEventListener('click', function () {
      onBack();
    }, { signal });

    btnForward.addEventListener('click', function () {
      onForward();
    }, { signal });

    btnFocus.addEventListener('click', function () {
      onFocus();
    }, { signal });

    btnFit.addEventListener('click', function () {
      onFit();
    }, { signal });

    function getResultButtons(): any[] {
      return Array.from(resultsList.querySelectorAll('.bt-result-item'));
    }

    searchInput.addEventListener('keydown', function (e) {
      const items = getResultButtons();
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    }, { signal });

    dropdown.addEventListener('keydown', function (e) {
      const items = getResultButtons();
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        searchInput.focus(); searchOpen = false; dropdown.hidden = true;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = (idx + 1) % items.length;
        items[next].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = (idx - 1 + items.length) % items.length;
        items[prev].focus();
      }
    }, { signal });

    function update(model) {
      if (!model) return;

      if (model.dimension) {
        dimBadge.textContent = String(model.dimension).toUpperCase();
      }
      statusEl.textContent = model.phase || '';

      if (typeof model.query === 'string' && searchInput.value !== model.query) {
        const isFocused = document.activeElement === searchInput;
        const start = searchInput.selectionStart;
        const end = searchInput.selectionEnd;
        searchInput.value = model.query;
        if (isFocused && start !== null && end !== null) {
          try { searchInput.setSelectionRange(start, end); } catch (_) {}
        }
      }

      const hasQuery = Boolean(model.query && model.query.length > 0);
      dropdown.hidden = !hasQuery || !searchOpen;

      if (hasQuery) {
        const items = Array.isArray(model.results) ? model.results.slice(0, 8) : [];
        resultsList.replaceChildren();

        if (items.length > 0) {
          emptyEl.hidden = true;
          resultsMeta.hidden = false;
          const countText = typeof model.total === 'number' && model.total > items.length
            ? items.length + ' / ' + model.total + ' kết quả'
            : items.length + ' kết quả';
          resultsMeta.textContent = countText;

          items.forEach(function (item) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bt-result-item';
            btn.dataset.nodeId = item.id;

            const labelSpan = document.createElement('span');
            labelSpan.className = 'bt-result-label';
            labelSpan.textContent = item.label || '';

            const kindSpan = document.createElement('span');
            kindSpan.className = 'bt-result-kind';
            kindSpan.textContent = item.kind || '';

            btn.append(labelSpan, kindSpan);


            resultsList.appendChild(btn);
          });
        } else {
          emptyEl.hidden = false;
          resultsMeta.hidden = true;
        }
      } else {
        resultsList.replaceChildren();
        resultsMeta.hidden = true;
        emptyEl.hidden = true;
      }

      btnBack.disabled = !model.canBack;
      btnForward.disabled = !model.canForward;

      const hasSelection = Boolean(model.selectedLabel && model.selectedLabel.trim().length > 0);
      if (hasSelection) {
        selectedLabelEl.textContent = model.selectedLabel;
        selectedLabelEl.title = model.selectedLabel;
      } else {
        selectedLabelEl.textContent = 'Chưa chọn điểm';
        selectedLabelEl.removeAttribute('title');
      }

      btnFocus.disabled = !hasSelection;
    }

    function focusSearch() {
      searchInput.focus();
    }

    function dispose() {
      abortController.abort();
      root.remove();
    }

    return {
      element: root,
      update: update,
      focusSearch: focusSearch,
      dispose: dispose
    };
  }

  return { create: create };
})();
