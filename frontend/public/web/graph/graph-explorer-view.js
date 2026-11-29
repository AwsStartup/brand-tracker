(function() {
  "use strict";
  var ORIGIN_MAP = {
    source: "Nguồn",
    rule: "Quy tắc",
    human: "Người dùng",
    ai: "AI (chưa kiểm chứng)"
  };
  function formatOriginLabel(origin) {
    if (!origin) return "";
    var key = String(origin).trim().toLowerCase();
    if (ORIGIN_MAP[key]) {
      return ORIGIN_MAP[key];
    }
    if (key.indexOf("ai") !== -1) {
      return "AI (chưa kiểm chứng)";
    }
    if (key.indexOf("source") !== -1) {
      return "Nguồn";
    }
    if (key.indexOf("rule") !== -1) {
      return "Quy tắc";
    }
    if (key.indexOf("human") !== -1) {
      return "Người dùng";
    }
    return String(origin).trim() + " (chưa kiểm chứng)";
  }
  function createEl(tagName, className = "", textContent = "") {
    var element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (textContent != null && textContent !== "") {
      element.textContent = textContent;
    }
    return element;
  }
  function create(options) {
    var opts = options || {};
    var onDimension = typeof opts.onDimension === "function" ? opts.onDimension : null;
    var onLayer = typeof opts.onLayer === "function" ? opts.onLayer : null;
    var onReset = typeof opts.onReset === "function" ? opts.onReset : null;
    var currentDimension = "2d";
    var currentSelectedLayer = "";
    var chipElementsMap = /* @__PURE__ */ new Map();
    var cleanups = [];
    var root = createEl("div", "bt-graph-explorer");
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "Bảng điều khiển không gian đồ thị");
    var header = createEl("div", "bt-ge-header");
    var titleGroup = createEl("div", "bt-ge-title-group");
    var title = createEl("h3", "bt-ge-title", "Không gian đồ thị");
    var helpToggle = createEl("button", "bt-ge-help-toggle", "?");
    helpToggle.type = "button";
    helpToggle.setAttribute("aria-label", "Trợ giúp cách xem đồ thị");
    helpToggle.setAttribute("aria-expanded", "false");
    helpToggle.setAttribute("title", "Xem hướng dẫn đọc và lọc đồ thị");
    titleGroup.appendChild(title);
    titleGroup.appendChild(helpToggle);
    var dimGroup = createEl("div", "bt-ge-dimension-group");
    dimGroup.setAttribute("role", "group");
    dimGroup.setAttribute("aria-label", "Chế độ không gian hiển thị");
    var btn2d = createEl("button", "bt-ge-btn bt-ge-dimension-btn", "2D");
    btn2d.type = "button";
    btn2d.setAttribute("data-dimension", "2d");
    btn2d.setAttribute("aria-label", "Chế độ hiển thị 2D");
    btn2d.setAttribute("aria-pressed", "true");
    btn2d.classList.add("is-active");
    var btn3d = createEl("button", "bt-ge-btn bt-ge-dimension-btn", "3D");
    btn3d.type = "button";
    btn3d.setAttribute("data-dimension", "3d");
    btn3d.setAttribute("aria-label", "Chế độ hiển thị 3D");
    btn3d.setAttribute("aria-pressed", "false");
    dimGroup.appendChild(btn2d);
    dimGroup.appendChild(btn3d);
    var countsEl = createEl("div", "bt-ge-counts");
    countsEl.setAttribute("role", "status");
    countsEl.setAttribute("aria-label", "Số lượng điểm và liên kết");
    countsEl.hidden = true;
    var statusEl = createEl("div", "bt-ge-status");
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-label", "Trạng thái không gian và lớp");
    var statusDimLabel = createEl("span", "bt-ge-status-item bt-ge-status-dim");
    var statusDimTitle = createEl("span", "bt-ge-status-key", "Không gian: ");
    var statusDimVal = createEl("strong", "bt-ge-status-val", "2D");
    statusDimLabel.appendChild(statusDimTitle);
    statusDimLabel.appendChild(statusDimVal);
    var statusDivider = createEl("span", "bt-ge-status-sep", " · ");
    statusDivider.setAttribute("aria-hidden", "true");
    var statusLayerLabel = createEl("span", "bt-ge-status-item bt-ge-status-layer");
    var statusLayerTitle = createEl("span", "bt-ge-status-key", "Lớp đang chọn: ");
    var statusLayerVal = createEl("strong", "bt-ge-status-val", "Tất cả");
    statusLayerLabel.appendChild(statusLayerTitle);
    statusLayerLabel.appendChild(statusLayerVal);
    statusEl.appendChild(statusDimLabel);
    statusEl.appendChild(statusDivider);
    statusEl.appendChild(statusLayerLabel);
    header.appendChild(titleGroup);
    header.appendChild(dimGroup);
    header.appendChild(countsEl);
    header.appendChild(statusEl);
    var helpBox = createEl("div", "bt-ge-help");
    helpBox.hidden = true;
    var helpParagraph = createEl(
      "p",
      "bt-ge-help-text",
      "Chuyển đổi góc nhìn 2D/3D và lọc theo các lớp quan hệ để phân tích cấu trúc mạng liên kết. Mọi diễn giải AI đều cần kiểm chứng từ trích dẫn gốc."
    );
    helpBox.appendChild(helpParagraph);
    var fallbackEl = createEl("div", "bt-ge-fallback");
    fallbackEl.setAttribute("role", "status");
    fallbackEl.setAttribute("aria-live", "polite");
    fallbackEl.hidden = true;
    var layersSection = createEl("div", "bt-ge-layers");
    layersSection.setAttribute("role", "region");
    layersSection.setAttribute("aria-label", "Bộ lọc các lớp dữ liệu");
    var layersHeader = createEl("div", "bt-ge-layers-header");
    var layersTitle = createEl("span", "bt-ge-layers-title", "Lớp dữ liệu:");
    layersHeader.appendChild(layersTitle);
    var resetBtn = null;
    if (onReset) {
      resetBtn = createEl("button", "bt-ge-btn bt-ge-reset-btn", "Đặt lại lớp");
      resetBtn.type = "button";
      resetBtn.setAttribute("aria-label", "Đặt lại toàn bộ các lớp về trạng thái mặc định");
      layersHeader.appendChild(resetBtn);
    }
    var chipsContainer = createEl("div", "bt-ge-chips");
    chipsContainer.setAttribute("role", "group");
    chipsContainer.setAttribute("aria-label", "Danh sách lớp hiển thị");
    layersSection.appendChild(layersHeader);
    layersSection.appendChild(chipsContainer);
    root.appendChild(header);
    root.appendChild(helpBox);
    root.appendChild(fallbackEl);
    root.appendChild(layersSection);
    function handleDimensionClick(dim) {
      if (onDimension) {
        onDimension(dim);
      }
    }
    function onBtn2dClick() {
      handleDimensionClick("2d");
    }
    function onBtn3dClick() {
      handleDimensionClick("3d");
    }
    btn2d.addEventListener("click", onBtn2dClick);
    btn3d.addEventListener("click", onBtn3dClick);
    cleanups.push(function() {
      btn2d.removeEventListener("click", onBtn2dClick);
      btn3d.removeEventListener("click", onBtn3dClick);
    });
    function onDimGroupKeydown(event) {
      var target = event.target;
      if (!target || !target.classList.contains("bt-ge-dimension-btn")) return;
      var buttons = [btn2d, btn3d];
      var index = buttons.indexOf(target);
      if (index === -1) return;
      var nextIndex = -1;
      var key = event.key;
      if (key === "ArrowRight" || key === "ArrowDown") {
        nextIndex = (index + 1) % buttons.length;
      } else if (key === "ArrowLeft" || key === "ArrowUp") {
        nextIndex = (index - 1 + buttons.length) % buttons.length;
      } else if (key === "Home") {
        nextIndex = 0;
      } else if (key === "End") {
        nextIndex = buttons.length - 1;
      }
      if (nextIndex !== -1) {
        event.preventDefault();
        var nextBtn = buttons[nextIndex];
        nextBtn.focus();
        var nextDim = nextBtn.getAttribute("data-dimension");
        handleDimensionClick(nextDim);
      }
    }
    dimGroup.addEventListener("keydown", onDimGroupKeydown);
    cleanups.push(function() {
      dimGroup.removeEventListener("keydown", onDimGroupKeydown);
    });
    function onHelpToggleClick() {
      var willOpen = helpBox.hidden;
      helpBox.hidden = !willOpen;
      helpToggle.setAttribute("aria-expanded", String(willOpen));
    }
    helpToggle.addEventListener("click", onHelpToggleClick);
    cleanups.push(function() {
      helpToggle.removeEventListener("click", onHelpToggleClick);
    });
    if (resetBtn && onReset) {
      resetBtn.addEventListener("click", onReset);
      cleanups.push(function() {
        resetBtn.removeEventListener("click", onReset);
      });
    }
    function applyDimensionState(dim) {
      currentDimension = dim === "3d" ? "3d" : "2d";
      var is2d = currentDimension === "2d";
      btn2d.setAttribute("aria-pressed", String(is2d));
      btn3d.setAttribute("aria-pressed", String(!is2d));
      if (is2d) {
        btn2d.classList.add("is-active");
        btn3d.classList.remove("is-active");
      } else {
        btn3d.classList.add("is-active");
        btn2d.classList.remove("is-active");
      }
      statusDimVal.textContent = is2d ? "2D" : "3D";
    }
    function applyFallbackState(reason) {
      if (reason && typeof reason === "string" && reason.trim().length > 0) {
        fallbackEl.textContent = reason.trim();
        fallbackEl.hidden = false;
      } else {
        fallbackEl.textContent = "";
        fallbackEl.hidden = true;
      }
    }
    function applyCountsState(nodeCount, edgeCount) {
      var hasNodes = typeof nodeCount === "number" && !isNaN(nodeCount) && nodeCount >= 0;
      var hasEdges = typeof edgeCount === "number" && !isNaN(edgeCount) && edgeCount >= 0;
      while (countsEl.firstChild) {
        countsEl.removeChild(countsEl.firstChild);
      }
      if (hasNodes && hasEdges) {
        var nodeSpan = createEl("span", "bt-ge-count-item bt-ge-count-nodes", nodeCount + " điểm");
        var dotSpan = createEl("span", "bt-ge-count-sep", " · ");
        dotSpan.setAttribute("aria-hidden", "true");
        var edgeSpan = createEl("span", "bt-ge-count-item bt-ge-count-edges", edgeCount + " liên kết");
        countsEl.appendChild(nodeSpan);
        countsEl.appendChild(dotSpan);
        countsEl.appendChild(edgeSpan);
        countsEl.hidden = false;
      } else if (hasNodes) {
        var singleNodeSpan = createEl("span", "bt-ge-count-item bt-ge-count-nodes", nodeCount + " điểm");
        countsEl.appendChild(singleNodeSpan);
        countsEl.hidden = false;
      } else if (hasEdges) {
        var singleEdgeSpan = createEl("span", "bt-ge-count-item bt-ge-count-edges", edgeCount + " liên kết");
        countsEl.appendChild(singleEdgeSpan);
        countsEl.hidden = false;
      } else {
        countsEl.hidden = true;
      }
    }
    function applySelectedLayerState(selectedLayer) {
      currentSelectedLayer = selectedLayer;
      var label = "Tất cả";
      if (selectedLayer) {
        if (typeof selectedLayer === "string" && selectedLayer.trim().length > 0) {
          label = selectedLayer.trim();
        } else if (typeof selectedLayer === "object") {
          if (selectedLayer.label && typeof selectedLayer.label === "string") {
            label = selectedLayer.label.trim();
          } else if (selectedLayer.key && typeof selectedLayer.key === "string") {
            label = selectedLayer.key.trim();
          }
        }
      }
      statusLayerVal.textContent = label;
    }
    function applyLayersState(layers) {
      if (!Array.isArray(layers)) return;
      var activeEl = document.activeElement;
      var activeKey = null;
      if (activeEl && activeEl.getAttribute && activeEl.hasAttribute("data-layer-key")) {
        activeKey = activeEl.getAttribute("data-layer-key");
      }
      var currentKeys = /* @__PURE__ */ new Set();
      layers.forEach(function(layer) {
        if (!layer || layer.key == null) return;
        var key = String(layer.key);
        currentKeys.add(key);
        var chip = chipElementsMap.get(key);
        if (!chip) {
          chip = createEl("button", "bt-ge-chip");
          chip.type = "button";
          chip.setAttribute("data-layer-key", key);
          chipElementsMap.set(key, chip);
        }
        var isEnabled = Boolean(layer.enabled);
        chip.setAttribute("aria-pressed", String(isEnabled));
        if (isEnabled) {
          chip.classList.add("is-enabled");
          chip.classList.remove("is-disabled");
        } else {
          chip.classList.remove("is-enabled");
          chip.classList.add("is-disabled");
        }
        var statusDesc = isEnabled ? "Đang bật" : "Đang tắt";
        var mainLabel = layer.label || key;
        chip.setAttribute("aria-label", mainLabel + " (" + statusDesc + ")");
        while (chip.firstChild) {
          chip.removeChild(chip.firstChild);
        }
        var indicator = createEl("span", "bt-ge-chip-indicator", isEnabled ? "✓" : "○");
        indicator.setAttribute("aria-hidden", "true");
        chip.appendChild(indicator);
        var textSpan = createEl("span", "bt-ge-chip-label", mainLabel);
        chip.appendChild(textSpan);
        if (layer.count != null && !isNaN(layer.count) && layer.count >= 0) {
          var countBadge = createEl("span", "bt-ge-chip-count", String(layer.count));
          chip.appendChild(countBadge);
        }
        if (layer.origin) {
          var originText = formatOriginLabel(layer.origin);
          var originBadge = createEl("span", "bt-ge-origin-badge", originText);
          originBadge.setAttribute("title", "Nguồn gốc: " + originText + " (chưa kiểm chứng)");
          chip.appendChild(originBadge);
        }
        chip.onclick = function() {
          if (onLayer) {
            var currentPressed = chip.getAttribute("aria-pressed") === "true";
            onLayer(key, !currentPressed);
          }
        };
        chipsContainer.appendChild(chip);
      });
      chipElementsMap.forEach(function(chip, key) {
        if (!currentKeys.has(key)) {
          if (chip.parentNode) {
            chip.parentNode.removeChild(chip);
          }
          chipElementsMap.delete(key);
        }
      });
      if (activeKey && chipElementsMap.has(activeKey)) {
        var targetChip = chipElementsMap.get(activeKey);
        if (document.activeElement !== targetChip) {
          targetChip.focus({ preventScroll: true });
        }
      }
    }
    function update(state) {
      if (!state) return;
      if (state.dimension != null) {
        applyDimensionState(state.dimension);
      }
      if ("fallbackReason" in state) {
        applyFallbackState(state.fallbackReason);
      }
      if ("nodeCount" in state || "edgeCount" in state) {
        applyCountsState(state.nodeCount, state.edgeCount);
      }
      if ("selectedLayer" in state) {
        applySelectedLayerState(state.selectedLayer);
      }
      if (state.layers != null) {
        applyLayersState(state.layers);
      }
    }
    function dispose() {
      while (cleanups.length > 0) {
        var cleanup = cleanups.pop();
        try {
          cleanup();
        } catch (e) {
        }
      }
      chipElementsMap.forEach(function(chip) {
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
      update,
      dispose
    };
  }
  window.GraphExplorerView = {
    create
  };
})();
