/**
 * BrandTracker - Graph Explorer View (UI Contract Implementation)
 *
 * Exposes window.GraphExplorerView.create({ onDimension, onLayer, onReset })
 * Pure vanilla DOM implementation, callback-driven, no innerHTML/external deps.
 * Adheres strictly to Twenty-inspired CRM design, Vietnamese terminology,
 * WCAG accessible markup, and truthful status readouts.
 */
(function () {
  'use strict';

  var ORIGIN_MAP = {
    source: 'Nguồn',
    rule: 'Quy tắc',
    human: 'Người dùng',
    ai: 'AI (chưa kiểm chứng)'
  };

  /**
   * Translates origin identifier truthfully without inventing verification.
   * Never labels unreviewed or automated sources as verified.
   */
  function formatOriginLabel(origin) {
    if (!origin) return '';
    var key = String(origin).trim().toLowerCase();
    if (ORIGIN_MAP[key]) {
      return ORIGIN_MAP[key];
    }
    if (key.indexOf('ai') !== -1) {
      return 'AI (chưa kiểm chứng)';
    }
    if (key.indexOf('source') !== -1) {
      return 'Nguồn';
    }
    if (key.indexOf('rule') !== -1) {
      return 'Quy tắc';
    }
    if (key.indexOf('human') !== -1) {
      return 'Người dùng';
    }
    return String(origin).trim() + ' (chưa kiểm chứng)';
  }

  /**
   * Helper to build DOM elements safely with pure DOM methods.
   */
  function createEl(tagName: string, className: any = '', textContent: any = ''): any {
    var element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (textContent != null && textContent !== '') {
      element.textContent = textContent;
    }
    return element;
  }

  /**
   * Factory creating the Graph Explorer View instance.
   *
   * @param {Object} options
   * @param {Function} [options.onDimension] Callback (dimension: '2d' | '3d')
   * @param {Function} [options.onLayer] Callback (key: string, enabled: boolean)
   * @param {Function} [options.onReset] Callback ()
   * @returns {{ element: HTMLElement, update: Function, dispose: Function }}
   */
  function create(options) {
    var opts = options || {};
    var onDimension = typeof opts.onDimension === 'function' ? opts.onDimension : null;
    var onLayer = typeof opts.onLayer === 'function' ? opts.onLayer : null;
    var onReset = typeof opts.onReset === 'function' ? opts.onReset : null;

    var currentDimension = '2d';
    var currentSelectedLayer = '';
    var chipElementsMap = new Map();
    var cleanups = [];

    // Root component element (G10: bt-graph-explorer)
    var root = createEl('div', 'bt-graph-explorer');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Bảng điều khiển không gian đồ thị');

    // Header layout (G01, G10)
    var header = createEl('div', 'bt-ge-header');

    // Title & Concise Help area (G01)
    var titleGroup = createEl('div', 'bt-ge-title-group');
    var title = createEl('h3', 'bt-ge-title', 'Không gian đồ thị');

    var helpToggle = createEl('button', 'bt-ge-help-toggle', '?');
    helpToggle.type = 'button';
    helpToggle.setAttribute('aria-label', 'Trợ giúp cách xem đồ thị');
    helpToggle.setAttribute('aria-expanded', 'false');
    helpToggle.setAttribute('title', 'Xem hướng dẫn đọc và lọc đồ thị');

    titleGroup.appendChild(title);
    titleGroup.appendChild(helpToggle);

    // Segmented Dimension Control (G01, G02, G05)
    var dimGroup = createEl('div', 'bt-ge-dimension-group');
    dimGroup.setAttribute('role', 'group');
    dimGroup.setAttribute('aria-label', 'Chế độ không gian hiển thị');

    var btn2d = createEl('button', 'bt-ge-btn bt-ge-dimension-btn', '2D');
    btn2d.type = 'button';
    btn2d.setAttribute('data-dimension', '2d');
    btn2d.setAttribute('aria-label', 'Chế độ hiển thị 2D');
    btn2d.setAttribute('aria-pressed', 'true');
    btn2d.classList.add('is-active');

    var btn3d = createEl('button', 'bt-ge-btn bt-ge-dimension-btn', '3D');
    btn3d.type = 'button';
    btn3d.setAttribute('data-dimension', '3d');
    btn3d.setAttribute('aria-label', 'Chế độ hiển thị 3D');
    btn3d.setAttribute('aria-pressed', 'false');

    dimGroup.appendChild(btn2d);
    dimGroup.appendChild(btn3d);

    // Dynamic Counts Readout (G04) - Never fabricated
    var countsEl = createEl('div', 'bt-ge-counts');
    countsEl.setAttribute('role', 'status');
    countsEl.setAttribute('aria-label', 'Số lượng điểm và liên kết');
    countsEl.hidden = true;

    // Scene Status (G06) - Text labels not color alone
    var statusEl = createEl('div', 'bt-ge-status');
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-label', 'Trạng thái không gian và lớp');

    var statusDimLabel = createEl('span', 'bt-ge-status-item bt-ge-status-dim');
    var statusDimTitle = createEl('span', 'bt-ge-status-key', 'Không gian: ');
    var statusDimVal = createEl('strong', 'bt-ge-status-val', '2D');
    statusDimLabel.appendChild(statusDimTitle);
    statusDimLabel.appendChild(statusDimVal);

    var statusDivider = createEl('span', 'bt-ge-status-sep', ' · ');
    statusDivider.setAttribute('aria-hidden', 'true');

    var statusLayerLabel = createEl('span', 'bt-ge-status-item bt-ge-status-layer');
    var statusLayerTitle = createEl('span', 'bt-ge-status-key', 'Lớp đang chọn: ');
    var statusLayerVal = createEl('strong', 'bt-ge-status-val', 'Tất cả');
    statusLayerLabel.appendChild(statusLayerTitle);
    statusLayerLabel.appendChild(statusLayerVal);

    statusEl.appendChild(statusDimLabel);
    statusEl.appendChild(statusDivider);
    statusEl.appendChild(statusLayerLabel);

    // Assemble header row
    header.appendChild(titleGroup);
    header.appendChild(dimGroup);
    header.appendChild(countsEl);
    header.appendChild(statusEl);

    // Concise Help Container (G01)
    var helpBox = createEl('div', 'bt-ge-help');
    helpBox.hidden = true;
    var helpParagraph = createEl(
      'p',
      'bt-ge-help-text',
      'Chuyển đổi góc nhìn 2D/3D và lọc theo các lớp quan hệ để phân tích cấu trúc mạng liên kết. Mọi diễn giải AI đều cần kiểm chứng từ trích dẫn gốc.'
    );
    helpBox.appendChild(helpParagraph);

    // Truthful Fallback Message Container (G02)
    var fallbackEl = createEl('div', 'bt-ge-fallback');
    fallbackEl.setAttribute('role', 'status');
    fallbackEl.setAttribute('aria-live', 'polite');
    fallbackEl.hidden = true;

    // Layer Chips Section (G03, G04, G05, G10)
    var layersSection = createEl('div', 'bt-ge-layers');
    layersSection.setAttribute('role', 'region');
    layersSection.setAttribute('aria-label', 'Bộ lọc các lớp dữ liệu');

    var layersHeader = createEl('div', 'bt-ge-layers-header');
    var layersTitle = createEl('span', 'bt-ge-layers-title', 'Lớp dữ liệu:');
    layersHeader.appendChild(layersTitle);

    var resetBtn = null;
    if (onReset) {
      resetBtn = createEl('button', 'bt-ge-btn bt-ge-reset-btn', 'Đặt lại lớp');
      resetBtn.type = 'button';
      resetBtn.setAttribute('aria-label', 'Đặt lại toàn bộ các lớp về trạng thái mặc định');
      layersHeader.appendChild(resetBtn);
    }

    var chipsContainer = createEl('div', 'bt-ge-chips');
    chipsContainer.setAttribute('role', 'group');
    chipsContainer.setAttribute('aria-label', 'Danh sách lớp hiển thị');

    layersSection.appendChild(layersHeader);
    layersSection.appendChild(chipsContainer);

    // Mount top-level parts into root element
    root.appendChild(header);
    root.appendChild(helpBox);
    root.appendChild(fallbackEl);
    root.appendChild(layersSection);

    // Event handlers for Dimension selection (G01, G05)
    function handleDimensionClick(dim) {
      if (onDimension) {
        onDimension(dim);
      }
    }

    function onBtn2dClick() {
      handleDimensionClick('2d');
    }

    function onBtn3dClick() {
      handleDimensionClick('3d');
    }

    btn2d.addEventListener('click', onBtn2dClick);
    btn3d.addEventListener('click', onBtn3dClick);

    cleanups.push(function () {
      btn2d.removeEventListener('click', onBtn2dClick);
      btn3d.removeEventListener('click', onBtn3dClick);
    });

    // Keyboard navigation in dimension group (G05) - Arrow keys, Home, End
    function onDimGroupKeydown(event) {
      var target = event.target;
      if (!target || !target.classList.contains('bt-ge-dimension-btn')) return;

      var buttons = [btn2d, btn3d];
      var index = buttons.indexOf(target);
      if (index === -1) return;

      var nextIndex = -1;
      var key = event.key;

      if (key === 'ArrowRight' || key === 'ArrowDown') {
        nextIndex = (index + 1) % buttons.length;
      } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
        nextIndex = (index - 1 + buttons.length) % buttons.length;
      } else if (key === 'Home') {
        nextIndex = 0;
      } else if (key === 'End') {
        nextIndex = buttons.length - 1;
      }

      if (nextIndex !== -1) {
        event.preventDefault();
        var nextBtn = buttons[nextIndex];
        nextBtn.focus();
        var nextDim = nextBtn.getAttribute('data-dimension');
        handleDimensionClick(nextDim);
      }
    }

    dimGroup.addEventListener('keydown', onDimGroupKeydown);
    cleanups.push(function () {
      dimGroup.removeEventListener('keydown', onDimGroupKeydown);
    });

    // Help toggle click handler
    function onHelpToggleClick() {
      var willOpen = helpBox.hidden;
      helpBox.hidden = !willOpen;
      helpToggle.setAttribute('aria-expanded', String(willOpen));
    }

    helpToggle.addEventListener('click', onHelpToggleClick);
    cleanups.push(function () {
      helpToggle.removeEventListener('click', onHelpToggleClick);
    });

    // Reset button click handler
    if (resetBtn && onReset) {
      resetBtn.addEventListener('click', onReset);
      cleanups.push(function () {
        resetBtn.removeEventListener('click', onReset);
      });
    }

    /**
     * Updates dimension button visual and ARIA states.
     * Prevents focus stealing: only toggles attributes/classes on existing nodes.
     */
    function applyDimensionState(dim) {
      currentDimension = dim === '3d' ? '3d' : '2d';
      var is2d = currentDimension === '2d';

      btn2d.setAttribute('aria-pressed', String(is2d));
      btn3d.setAttribute('aria-pressed', String(!is2d));

      if (is2d) {
        btn2d.classList.add('is-active');
        btn3d.classList.remove('is-active');
      } else {
        btn3d.classList.add('is-active');
        btn2d.classList.remove('is-active');
      }

      statusDimVal.textContent = is2d ? '2D' : '3D';
    }

    /**
     * Updates fallback banner truthfully (G02).
     */
    function applyFallbackState(reason) {
      if (reason && typeof reason === 'string' && reason.trim().length > 0) {
        fallbackEl.textContent = reason.trim();
        fallbackEl.hidden = false;
      } else {
        fallbackEl.textContent = '';
        fallbackEl.hidden = true;
      }
    }

    /**
     * Updates dynamic counts without fabrication (G04).
     */
    function applyCountsState(nodeCount, edgeCount) {
      var hasNodes = typeof nodeCount === 'number' && !isNaN(nodeCount) && nodeCount >= 0;
      var hasEdges = typeof edgeCount === 'number' && !isNaN(edgeCount) && edgeCount >= 0;

      while (countsEl.firstChild) {
        countsEl.removeChild(countsEl.firstChild);
      }

      if (hasNodes && hasEdges) {
        var nodeSpan = createEl('span', 'bt-ge-count-item bt-ge-count-nodes', nodeCount + ' điểm');
        var dotSpan = createEl('span', 'bt-ge-count-sep', ' · ');
        dotSpan.setAttribute('aria-hidden', 'true');
        var edgeSpan = createEl('span', 'bt-ge-count-item bt-ge-count-edges', edgeCount + ' liên kết');

        countsEl.appendChild(nodeSpan);
        countsEl.appendChild(dotSpan);
        countsEl.appendChild(edgeSpan);
        countsEl.hidden = false;
      } else if (hasNodes) {
        var singleNodeSpan = createEl('span', 'bt-ge-count-item bt-ge-count-nodes', nodeCount + ' điểm');
        countsEl.appendChild(singleNodeSpan);
        countsEl.hidden = false;
      } else if (hasEdges) {
        var singleEdgeSpan = createEl('span', 'bt-ge-count-item bt-ge-count-edges', edgeCount + ' liên kết');
        countsEl.appendChild(singleEdgeSpan);
        countsEl.hidden = false;
      } else {
        countsEl.hidden = true;
      }
    }

    /**
     * Updates scene status selected layer readout with text labels (G06).
     */
    function applySelectedLayerState(selectedLayer) {
      currentSelectedLayer = selectedLayer;
      var label = 'Tất cả';

      if (selectedLayer) {
        if (typeof selectedLayer === 'string' && selectedLayer.trim().length > 0) {
          label = selectedLayer.trim();
        } else if (typeof selectedLayer === 'object') {
          if (selectedLayer.label && typeof selectedLayer.label === 'string') {
            label = selectedLayer.label.trim();
          } else if (selectedLayer.key && typeof selectedLayer.key === 'string') {
            label = selectedLayer.key.trim();
          }
        }
      }

      statusLayerVal.textContent = label;
    }

    /**
     * Safe rebuild and reconciliation of layer chips (G03, G05, G10).
     * Reuses existing DOM nodes by key so active button focus is never stolen.
     */
    function applyLayersState(layers) {
      if (!Array.isArray(layers)) return;

      // Identify currently focused chip to ensure focus stability
      var activeEl = document.activeElement;
      var activeKey = null;
      if (activeEl && activeEl.getAttribute && activeEl.hasAttribute('data-layer-key')) {
        activeKey = activeEl.getAttribute('data-layer-key');
      }

      var currentKeys = new Set();

      layers.forEach(function (layer) {
        if (!layer || layer.key == null) return;
        var key = String(layer.key);
        currentKeys.add(key);

        var chip = chipElementsMap.get(key);
        if (!chip) {
          chip = createEl('button', 'bt-ge-chip');
          chip.type = 'button';
          chip.setAttribute('data-layer-key', key);
          chipElementsMap.set(key, chip);
        }

        var isEnabled = Boolean(layer.enabled);
        chip.setAttribute('aria-pressed', String(isEnabled));

        if (isEnabled) {
          chip.classList.add('is-enabled');
          chip.classList.remove('is-disabled');
        } else {
          chip.classList.remove('is-enabled');
          chip.classList.add('is-disabled');
        }

        var statusDesc = isEnabled ? 'Đang bật' : 'Đang tắt';
        var mainLabel = layer.label || key;
        chip.setAttribute('aria-label', mainLabel + ' (' + statusDesc + ')');

        // Populate chip contents via pure DOM
        while (chip.firstChild) {
          chip.removeChild(chip.firstChild);
        }

        var indicator = createEl('span', 'bt-ge-chip-indicator', isEnabled ? '✓' : '○');
        indicator.setAttribute('aria-hidden', 'true');
        chip.appendChild(indicator);

        var textSpan = createEl('span', 'bt-ge-chip-label', mainLabel);
        chip.appendChild(textSpan);

        // Dynamic count (G04) - Only rendered when count is provided
        if (layer.count != null && !isNaN(layer.count) && layer.count >= 0) {
          var countBadge = createEl('span', 'bt-ge-chip-count', String(layer.count));
          chip.appendChild(countBadge);
        }

        // Truthful origin label (G03)
        if (layer.origin) {
          var originText = formatOriginLabel(layer.origin);
          var originBadge = createEl('span', 'bt-ge-origin-badge', originText);
          originBadge.setAttribute('title', 'Nguồn gốc: ' + originText + ' (chưa kiểm chứng)');
          chip.appendChild(originBadge);
        }

        // Click handler invoking onLayer(key, !enabled)
        chip.onclick = function () {
          if (onLayer) {
            var currentPressed = chip.getAttribute('aria-pressed') === 'true';
            onLayer(key, !currentPressed);
          }
        };

        chipsContainer.appendChild(chip);
      });

      // Remove chips no longer present in incoming list
      chipElementsMap.forEach(function (chip, key) {
        if (!currentKeys.has(key)) {
          if (chip.parentNode) {
            chip.parentNode.removeChild(chip);
          }
          chipElementsMap.delete(key);
        }
      });

      // Maintain focus on active chip if it was being focused
      if (activeKey && chipElementsMap.has(activeKey)) {
        var targetChip = chipElementsMap.get(activeKey);
        if (document.activeElement !== targetChip) {
          targetChip.focus({ preventScroll: true });
        }
      }
    }

    /**
     * Updates view state. Never steals focus from active element.
     *
     * @param {Object} state
     * @param {string} [state.dimension] '2d' or '3d'
     * @param {string} [state.fallbackReason] Fallback reason message
     * @param {number} [state.nodeCount] Dynamic count of nodes
     * @param {number} [state.edgeCount] Dynamic count of edges
     * @param {Array} [state.layers] Layer objects [{key, label, count, enabled, origin}]
     * @param {string|Object} [state.selectedLayer] Currently selected layer
     */
    function update(state) {
      if (!state) return;

      if (state.dimension != null) {
        applyDimensionState(state.dimension);
      }

      if ('fallbackReason' in state) {
        applyFallbackState(state.fallbackReason);
      }

      if ('nodeCount' in state || 'edgeCount' in state) {
        applyCountsState(state.nodeCount, state.edgeCount);
      }

      if ('selectedLayer' in state) {
        applySelectedLayerState(state.selectedLayer);
      }

      if (state.layers != null) {
        applyLayersState(state.layers);
      }
    }

    /**
     * Cleans up all listeners and detached references (G10).
     */
    function dispose() {
      while (cleanups.length > 0) {
        var cleanup = cleanups.pop();
        try {
          cleanup();
        } catch (e) {
          // Ignore cleanup errors during teardown
        }
      }

      chipElementsMap.forEach(function (chip) {
        chip.onclick = null;
        if (chip.parentNode) {
          chip.parentNode.removeChild(chip);
        }
      });
      chipElementsMap.clear();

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

  // Expose to window global contract
  window.GraphExplorerView = {
    create: create
  };
})();
