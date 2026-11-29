(function (globalScope) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MISSING_TEXT = 'Chưa ghi nhận';

  var STATE_DEFINITIONS = {
    queued: {
      code: 'Queued',
      modifier: 'queued',
      icon: 'queued',
      shapeTag: 'Hàng đợi',
      defaultLabel: 'Trong hàng đợi'
    },
    running: {
      code: 'Running',
      modifier: 'running',
      icon: 'running',
      shapeTag: 'Đang chạy',
      defaultLabel: 'Đang thu thập'
    },
    deferred: {
      code: 'Deferred',
      modifier: 'deferred',
      icon: 'deferred',
      shapeTag: 'Tạm hoãn',
      defaultLabel: 'Chờ nguồn sẵn sàng'
    },
    complete: {
      code: 'Complete',
      modifier: 'complete',
      icon: 'complete',
      shapeTag: 'Hoàn tất',
      defaultLabel: 'Hoàn tất lượt lưu'
    },
    partial: {
      code: 'Partial',
      modifier: 'partial',
      icon: 'partial',
      shapeTag: 'Một phần',
      defaultLabel: 'Lưu một phần'
    },
    failed: {
      code: 'Failed',
      modifier: 'failed',
      icon: 'failed',
      shapeTag: 'Sự cố',
      defaultLabel: 'Thất bại'
    },
    cancelled: {
      code: 'Cancelled',
      modifier: 'cancelled',
      icon: 'cancelled',
      shapeTag: 'Đã dừng',
      defaultLabel: 'Đã dừng'
    }
  };

  var ENGLISH_STATE_KEYS = {
    queued: true,
    running: true,
    deferred: true,
    complete: true,
    partial: true,
    failed: true,
    cancelled: true
  };

  var instanceCounter = 0;

  function createEl(tagName: string, className: any = '', textValue: any = null): any {
    var el = document.createElement(tagName);
    if (className) {
      el.className = className;
    }
    if (textValue !== undefined && textValue !== null) {
      el.textContent = String(textValue);
    }
    return el;
  }

  function createSvgNode(tagName, attrs) {
    var node = document.createElementNS(SVG_NS, tagName);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i += 1) {
        var k = keys[i];
        node.setAttribute(k, String(attrs[k]));
      }
    }
    return node;
  }

  function createIconSvg(kind) {
    var svg = createSvgNode('svg', {
      viewBox: '0 0 16 16',
      width: '14',
      height: '14',
      fill: 'none',
      'aria-hidden': 'true',
      focusable: 'false',
      class: 'bt-crawl-recovery__icon bt-crawl-recovery__icon--' + kind
    });

    if (kind === 'queued') {
      svg.appendChild(createSvgNode('circle', {
        cx: '8',
        cy: '8',
        r: '5.75',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M8 4.75V8.25L10.5 9.75',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    } else if (kind === 'running') {
      svg.appendChild(createSvgNode('path', {
        d: 'M8 2.25A5.75 5.75 0 1 1 3.4 4.55',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round'
      }));
      svg.appendChild(createSvgNode('polygon', {
        points: '6.5,5.25 10.75,8 6.5,10.75',
        fill: 'currentColor'
      }));
    } else if (kind === 'deferred') {
      svg.appendChild(createSvgNode('rect', {
        x: '2.25',
        y: '2.25',
        width: '11.5',
        height: '11.5',
        rx: '2.5',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M6.25 5.25V10.75M9.75 5.25V10.75',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linecap': 'round'
      }));
    } else if (kind === 'complete') {
      svg.appendChild(createSvgNode('circle', {
        cx: '8',
        cy: '8',
        r: '5.75',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M5.25 8.15L7.1 10L10.85 6',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    } else if (kind === 'partial') {
      svg.appendChild(createSvgNode('rect', {
        x: '2.25',
        y: '2.25',
        width: '11.5',
        height: '11.5',
        rx: '2',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M2.75 13.25L13.25 2.75',
        stroke: 'currentColor',
        'stroke-width': '1.4'
      }));
      svg.appendChild(createSvgNode('polygon', {
        points: '2.5,2.5 8,2.5 2.5,8',
        fill: 'currentColor'
      }));
    } else if (kind === 'failed') {
      svg.appendChild(createSvgNode('path', {
        d: 'M8 2.25L14 13.25H2L8 2.25Z',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linejoin': 'round'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M8 6.25V9.5',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round'
      }));
      svg.appendChild(createSvgNode('circle', {
        cx: '8',
        cy: '11.35',
        r: '0.8',
        fill: 'currentColor'
      }));
    } else if (kind === 'cancelled') {
      svg.appendChild(createSvgNode('circle', {
        cx: '8',
        cy: '8',
        r: '5.75',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M4.1 4.1L11.9 11.9',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round'
      }));
    } else if (kind === 'refresh') {
      svg.appendChild(createSvgNode('path', {
        d: 'M13.25 8A5.25 5.25 0 1 1 11.7 4.3',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M13.25 2.5V5.5H10.25',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    } else if (kind === 'thread') {
      svg.appendChild(createSvgNode('path', {
        d: 'M2.5 3.25H13.5V10.75H6.25L3.25 13.25V10.75H2.5V3.25Z',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linejoin': 'round'
      }));
    } else if (kind === 'stop') {
      svg.appendChild(createSvgNode('rect', {
        x: '3.5',
        y: '3.5',
        width: '9',
        height: '9',
        rx: '1.5',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
    } else if (kind === 'resume') {
      svg.appendChild(createSvgNode('polygon', {
        points: '4,3.25 10.75,8 4,12.75',
        fill: 'currentColor'
      }));
      svg.appendChild(createSvgNode('path', {
        d: 'M12.25 3.5V12.5',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linecap': 'round'
      }));
    } else {
      svg.appendChild(createSvgNode('circle', {
        cx: '8',
        cy: '8',
        r: '5',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }));
    }

    return svg;
  }

  function isFiniteCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function formatCount(value) {
    if (!isFiniteCount(value)) {
      return MISSING_TEXT;
    }
    return value === 0 ? '0' : String(value);
  }

  function formatBudgetPair(usedValue, maxValue) {
    if (!isFiniteCount(usedValue) && !isFiniteCount(maxValue)) {
      return MISSING_TEXT;
    }
    var usedText = isFiniteCount(usedValue) ? (usedValue === 0 ? '0' : String(usedValue)) : MISSING_TEXT;
    var maxText = isFiniteCount(maxValue) ? (maxValue === 0 ? '0' : String(maxValue)) : MISSING_TEXT;
    return usedText + ' / ' + maxText;
  }

  function hasSuppliedRecovery(run) {
    if (!run || typeof run !== 'object') {
      return false;
    }
    return isFiniteCount(run.recoveryAttempts) || isFiniteCount(run.maxRecoveryAttempts);
  }

  function formatRecoveryAttempts(run) {
    if (!hasSuppliedRecovery(run)) {
      return '';
    }
    var hasCurrent = isFiniteCount(run.recoveryAttempts);
    var hasMax = isFiniteCount(run.maxRecoveryAttempts);
    if (hasCurrent && hasMax) {
      return String(run.recoveryAttempts) + ' / ' + String(run.maxRecoveryAttempts);
    }
    if (hasCurrent) {
      return String(run.recoveryAttempts);
    }
    return MISSING_TEXT + ' / ' + String(run.maxRecoveryAttempts);
  }

  function parseValidDate(rawUtc) {
    if (rawUtc === null || rawUtc === undefined || rawUtc === '' || typeof rawUtc === 'boolean') {
      return null;
    }
    var parsed = new Date(rawUtc);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed;
  }

  function formatViDateTime(rawUtc) {
    var dateObj = parseValidDate(rawUtc);
    if (!dateObj) {
      return null;
    }
    try {
      var formatter = new Intl.DateTimeFormat('vi-VN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      return formatter.format(dateObj);
    } catch (_err) {
      var pad = function (n) {
        return n < 10 ? '0' + String(n) : String(n);
      };
      return (
        pad(dateObj.getUTCDate()) +
        '/' +
        pad(dateObj.getUTCMonth() + 1) +
        '/' +
        String(dateObj.getUTCFullYear()) +
        ', ' +
        pad(dateObj.getUTCHours()) +
        ':' +
        pad(dateObj.getUTCMinutes()) +
        ':' +
        pad(dateObj.getUTCSeconds())
      );
    }
  }

  function formatNextAttemptDisplay(rawUtc) {
    var formatted = formatViDateTime(rawUtc);
    if (!formatted) {
      return MISSING_TEXT;
    }
    return formatted;
  }

  function resolveStateMeta(run) {
    var rawState = run && typeof run.state === 'string' ? run.state.trim() : '';
    var normalized = rawState.toLowerCase();
    var def = STATE_DEFINITIONS[normalized];
    var suppliedLabel = run && typeof run.stateLabel === 'string' ? run.stateLabel.trim() : '';

    if (def) {
      var finalLabel = def.defaultLabel;
      if (def.code === 'Deferred') {
        finalLabel = 'Chờ nguồn sẵn sàng';
      } else if (suppliedLabel && !ENGLISH_STATE_KEYS[suppliedLabel.toLowerCase()]) {
        finalLabel = suppliedLabel;
      }
      return {
        code: def.code,
        modifier: def.modifier,
        icon: def.icon,
        shapeTag: def.shapeTag,
        label: finalLabel
      };
    }

    return {
      code: rawState || 'Unknown',
      modifier: 'unknown',
      icon: 'queued',
      shapeTag: 'Trạng thái',
      label: suppliedLabel || MISSING_TEXT
    };
  }

  function extractErrorMessage(err, fallbackText) {
    if (typeof err === 'string' && err.trim() !== '') {
      return err.trim();
    }
    if (err && typeof err.message === 'string' && err.message.trim() !== '') {
      return err.message.trim();
    }
    return fallbackText;
  }

  function mountConditionalNode(parentEl, childEl, shouldMount) {
    if (shouldMount) {
      childEl.hidden = false;
      if (childEl.parentNode !== parentEl) {
        parentEl.appendChild(childEl);
      }
    } else {
      childEl.hidden = true;
      if (childEl.parentNode === parentEl) {
        parentEl.removeChild(childEl);
      }
    }
  }

  function updateStateBadge(badgeEl, meta) {
    badgeEl.className =
      'bt-crawl-recovery__state-badge bt-crawl-recovery__state-badge--' + meta.modifier;
    badgeEl.setAttribute('data-state', meta.code);
    badgeEl.setAttribute('data-shape', meta.modifier);

    var currentIcon = badgeEl.getAttribute('data-icon-kind');
    var iconContainer = badgeEl.firstChild;
    if (currentIcon !== meta.icon || !iconContainer) {
      while (badgeEl.firstChild) {
        badgeEl.removeChild(badgeEl.firstChild);
      }
      var iconWrap = createEl('span', 'bt-crawl-recovery__state-icon');
      iconWrap.appendChild(createIconSvg(meta.icon));
      var textSpan = createEl('span', 'bt-crawl-recovery__state-text', meta.label);
      badgeEl.appendChild(iconWrap);
      badgeEl.appendChild(textSpan);
      badgeEl.setAttribute('data-icon-kind', meta.icon);
    } else {
      var labelNode = badgeEl.lastChild;
      if (labelNode && labelNode.textContent !== meta.label) {
        labelNode.textContent = meta.label;
      }
    }
  }

  function createHistoryRowRecord(runKey) {
    var tr = createEl('tr', 'bt-crawl-recovery__row');
    tr.tabIndex = 0;
    tr.setAttribute('aria-selected', 'false');
    tr.setAttribute('data-run-item', 'true');

    // Cell 1: Source & Title
    var tdSource = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--source');
    var lblSource = createEl('span', 'bt-crawl-recovery__cell-label', 'Nguồn & nội dung');
    var valSourceWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__source-group');
    var sourceTag = createEl('span', 'bt-crawl-recovery__source-pill');
    var titleText = createEl('span', 'bt-crawl-recovery__row-title');
    valSourceWrap.appendChild(sourceTag);
    valSourceWrap.appendChild(titleText);
    tdSource.appendChild(lblSource);
    tdSource.appendChild(valSourceWrap);

    // Cell 2: State + optional recovery attempts
    var tdState = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--state');
    var lblState = createEl('span', 'bt-crawl-recovery__cell-label', 'Trạng thái');
    var valStateWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__state-stack');
    var badgeEl = createEl('span', 'bt-crawl-recovery__state-badge');
    var recoveryTag = createEl('span', 'bt-crawl-recovery__recovery-pill');
    var recoveryTagLabel = createEl('span', 'bt-crawl-recovery__recovery-label', 'Lần tự tiếp tục: ');
    var recoveryTagVal = createEl('span', 'bt-crawl-recovery__recovery-value');
    recoveryTag.appendChild(recoveryTagLabel);
    recoveryTag.appendChild(recoveryTagVal);
    valStateWrap.appendChild(badgeEl);
    tdState.appendChild(lblState);
    tdState.appendChild(valStateWrap);

    // Cell 3: Observed comments
    var tdComments = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--metric');
    var lblComments = createEl('span', 'bt-crawl-recovery__cell-label', 'Bình luận đã lưu');
    var valCommentsWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__metric-stack');
    var commentsPrimary = createEl('span', 'bt-crawl-recovery__metric-primary');
    var commentsSub = createEl('span', 'bt-crawl-recovery__metric-sub');
    valCommentsWrap.appendChild(commentsPrimary);
    valCommentsWrap.appendChild(commentsSub);
    tdComments.appendChild(lblComments);
    tdComments.appendChild(valCommentsWrap);

    // Cell 4: Request budget used / max
    var tdBudget = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--metric');
    var lblBudget = createEl('span', 'bt-crawl-recovery__cell-label', 'Ngân sách lượt tải');
    var valBudgetWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__metric-stack');
    var budgetPrimary = createEl('span', 'bt-crawl-recovery__metric-primary');
    var budgetSub = createEl('span', 'bt-crawl-recovery__metric-sub', 'Đã dùng / Tối đa');
    valBudgetWrap.appendChild(budgetPrimary);
    valBudgetWrap.appendChild(budgetSub);
    tdBudget.appendChild(lblBudget);
    tdBudget.appendChild(valBudgetWrap);

    // Cell 5: Pending / Unresolved
    var tdQueue = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--metric');
    var lblQueue = createEl('span', 'bt-crawl-recovery__cell-label', 'Đang chờ / Chưa rõ');
    var valQueueWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__metric-stack');
    var pendingLine = createEl('span', 'bt-crawl-recovery__metric-primary');
    var unresolvedLine = createEl('span', 'bt-crawl-recovery__metric-sub');
    valQueueWrap.appendChild(pendingLine);
    valQueueWrap.appendChild(unresolvedLine);
    tdQueue.appendChild(lblQueue);
    tdQueue.appendChild(valQueueWrap);

    // Cell 6: Timestamps & schedule detail
    var tdTime = createEl('td', 'bt-crawl-recovery__cell bt-crawl-recovery__cell--schedule');
    var lblTime = createEl('span', 'bt-crawl-recovery__cell-label', 'Cập nhật & lịch');
    var valTimeWrap = createEl('div', 'bt-crawl-recovery__cell-value bt-crawl-recovery__schedule-stack');
    var updatedLine = createEl('span', 'bt-crawl-recovery__updated-time');
    var nextAttemptWrap = createEl('div', 'bt-crawl-recovery__next-attempt');
    var nextAttemptTime = createEl('span', 'bt-crawl-recovery__next-time');
    var detailLine = createEl('span', 'bt-crawl-recovery__row-detail');
    valTimeWrap.appendChild(updatedLine);
    tdTime.appendChild(lblTime);
    tdTime.appendChild(valTimeWrap);

    tr.appendChild(tdSource);
    tr.appendChild(tdState);
    tr.appendChild(tdComments);
    tr.appendChild(tdBudget);
    tr.appendChild(tdQueue);
    tr.appendChild(tdTime);

    return {
      key: runKey,
      tr: tr,
      sourceTag: sourceTag,
      titleText: titleText,
      valStateWrap: valStateWrap,
      badgeEl: badgeEl,
      recoveryTag: recoveryTag,
      recoveryTagVal: recoveryTagVal,
      commentsPrimary: commentsPrimary,
      commentsSub: commentsSub,
      budgetPrimary: budgetPrimary,
      pendingLine: pendingLine,
      unresolvedLine: unresolvedLine,
      valTimeWrap: valTimeWrap,
      updatedLine: updatedLine,
      nextAttemptWrap: nextAttemptWrap,
      nextAttemptTime: nextAttemptTime,
      detailLine: detailLine
    };
  }

  function updateHistoryRowRecord(record, run, isSelected) {
    var sourceLabel =
      run && typeof run.sourceLabel === 'string' && run.sourceLabel.trim() !== ''
        ? run.sourceLabel.trim()
        : MISSING_TEXT;
    var titleLabel =
      run && typeof run.title === 'string' && run.title.trim() !== ''
        ? run.title.trim()
        : MISSING_TEXT;

    if (record.sourceTag.textContent !== sourceLabel) {
      record.sourceTag.textContent = sourceLabel;
    }
    if (record.titleText.textContent !== titleLabel) {
      record.titleText.textContent = titleLabel;
    }

    var stateMeta = resolveStateMeta(run);
    updateStateBadge(record.badgeEl, stateMeta);

    var showRecovery = hasSuppliedRecovery(run);
    if (showRecovery) {
      var recText = formatRecoveryAttempts(run);
      if (record.recoveryTagVal.textContent !== recText) {
        record.recoveryTagVal.textContent = recText;
      }
    }
    mountConditionalNode(record.valStateWrap, record.recoveryTag, showRecovery);

    var observedText = formatCount(run ? run.observedComments : undefined);
    var maxCommentsText = formatCount(run ? run.maxComments : undefined);
    if (record.commentsPrimary.textContent !== observedText) {
      record.commentsPrimary.textContent = observedText;
    }
    var commentsLimitLine = 'Giới hạn: ' + maxCommentsText;
    if (record.commentsSub.textContent !== commentsLimitLine) {
      record.commentsSub.textContent = commentsLimitLine;
    }

    var budgetText = formatBudgetPair(
      run ? run.requestCount : undefined,
      run ? run.maxRequests : undefined
    );
    if (record.budgetPrimary.textContent !== budgetText) {
      record.budgetPrimary.textContent = budgetText;
    }

    var pendingText = 'Chờ: ' + formatCount(run ? run.pending : undefined);
    var unresolvedText = 'Chưa rõ: ' + formatCount(run ? run.unresolved : undefined);
    if (record.pendingLine.textContent !== pendingText) {
      record.pendingLine.textContent = pendingText;
    }
    if (record.unresolvedLine.textContent !== unresolvedText) {
      record.unresolvedLine.textContent = unresolvedText;
    }

    var updatedFormatted = formatViDateTime(run ? run.updatedUtc : undefined);
    var updatedDisplay = 'Ghi nhận: ' + (updatedFormatted || MISSING_TEXT);
    if (record.updatedLine.textContent !== updatedDisplay) {
      record.updatedLine.textContent = updatedDisplay;
    }

    var hasNextAttempt =
      run &&
      run.nextAttemptUtc !== null &&
      run.nextAttemptUtc !== undefined &&
      String(run.nextAttemptUtc).trim() !== '';
    var hasDetail = run && typeof run.detail === 'string' && run.detail.trim() !== '';

    if (hasNextAttempt) {
      var nextDisplay = 'Thử lại: ' + formatNextAttemptDisplay(run.nextAttemptUtc);
      if (record.nextAttemptTime.textContent !== nextDisplay) {
        record.nextAttemptTime.textContent = nextDisplay;
      }
      mountConditionalNode(record.nextAttemptWrap, record.nextAttemptTime, true);
    } else {
      mountConditionalNode(record.nextAttemptWrap, record.nextAttemptTime, false);
    }

    if (hasDetail) {
      var cleanDetail = run.detail.trim();
      if (record.detailLine.textContent !== cleanDetail) {
        record.detailLine.textContent = cleanDetail;
      }
      mountConditionalNode(record.nextAttemptWrap, record.detailLine, true);
    } else {
      mountConditionalNode(record.nextAttemptWrap, record.detailLine, false);
    }

    mountConditionalNode(record.valTimeWrap, record.nextAttemptWrap, Boolean(hasNextAttempt || hasDetail));

    var selectedStr = isSelected ? 'true' : 'false';
    if (record.tr.getAttribute('aria-selected') !== selectedStr) {
      record.tr.setAttribute('aria-selected', selectedStr);
    }
    if (isSelected) {
      record.tr.classList.add('bt-crawl-recovery__row--selected');
    } else {
      record.tr.classList.remove('bt-crawl-recovery__row--selected');
    }
  }

  function create(options) {
    var opts = options && typeof options === 'object' ? options : {};
    instanceCounter += 1;
    var uidPrefix = 'bt-crv-' + String(instanceCounter) + '-';

    var isDisposed = false;
    var isExplicitBusy = false;
    var isRefreshPending = false;
    var isCancelPending = false;
    var isResumePending = false;
    var asyncEpoch = 0;

    var currentRuns = [];
    var currentSelected = null;
    var currentSelectedKey = null;
    var formInitializedKey = null;

    var rowRecordsByKey = new Map();
    var rowElementToId = new WeakMap();
    var prevStateSnapshot = new Map();
    var prevSelectedStateSig = '';
    var hasReceivedInitialModel = false;

    // Root container
    var rootEl = createEl('section', 'bt-crawl-recovery');
    rootEl.setAttribute('aria-label', 'Tiến độ thu thập');

    // Header
    var headerEl = createEl('header', 'bt-crawl-recovery__header');
    var headingGroupEl = createEl('div', 'bt-crawl-recovery__heading-group');
    var titleEl = createEl('h2', 'bt-crawl-recovery__title', 'Tiến độ thu thập');
    var subtitleEl = createEl(
      'p',
      'bt-crawl-recovery__subtitle',
      'Tiếp tục từ phần đã lưu và giữ ngân sách đã dùng'
    );
    headingGroupEl.appendChild(titleEl);
    headingGroupEl.appendChild(subtitleEl);

    var toolbarEl = createEl('div', 'bt-crawl-recovery__toolbar');
    var busyIndicatorEl = createEl('div', 'bt-crawl-recovery__busy-indicator');
    busyIndicatorEl.hidden = true;
    var busySpinnerEl = createEl('span', 'bt-crawl-recovery__busy-spinner');
    busySpinnerEl.appendChild(createIconSvg('running'));
    var busyLabelEl = createEl('span', 'bt-crawl-recovery__busy-label', 'Đang đồng bộ trạng thái...');
    busyIndicatorEl.appendChild(busySpinnerEl);
    busyIndicatorEl.appendChild(busyLabelEl);

    var refreshBtn = createEl('button', 'bt-crawl-recovery__btn bt-crawl-recovery__btn--secondary bt-icon-action-btn');
    refreshBtn.type = 'button';
    refreshBtn.setAttribute('data-action', 'refresh');
    refreshBtn.setAttribute('aria-label', 'Làm mới lịch sử');
    refreshBtn.title = 'Làm mới lịch sử';
    var refreshIconWrap = createEl('span', 'bt-crawl-recovery__btn-icon');
    refreshIconWrap.appendChild(createIconSvg('refresh'));
    refreshBtn.appendChild(refreshIconWrap);

    toolbarEl.appendChild(busyIndicatorEl);
    toolbarEl.appendChild(refreshBtn);
    headerEl.appendChild(headingGroupEl);
    headerEl.appendChild(toolbarEl);

    // Status & Error Live Regions
    var feedbackSlotEl = createEl('div', 'bt-crawl-recovery__feedback-slot');
    var statusLiveEl = createEl('div', 'bt-crawl-recovery__status-live');
    statusLiveEl.setAttribute('role', 'status');
    statusLiveEl.setAttribute('aria-live', 'polite');
    statusLiveEl.setAttribute('aria-atomic', 'true');

    var errorAlertEl = createEl('div', 'bt-crawl-recovery__alert');
    errorAlertEl.setAttribute('role', 'alert');
    errorAlertEl.hidden = true;
    var errorIconWrap = createEl('span', 'bt-crawl-recovery__alert-icon');
    errorIconWrap.appendChild(createIconSvg('failed'));
    var errorTextEl = createEl('span', 'bt-crawl-recovery__alert-text');
    errorAlertEl.appendChild(errorIconWrap);
    errorAlertEl.appendChild(errorTextEl);

    feedbackSlotEl.appendChild(statusLiveEl);

    // Split Workspace (History Panel + Inspector Panel)
    var workspaceEl = createEl('div', 'bt-crawl-recovery__workspace');

    // Left: History List/Table Panel
    var historyPanelEl = createEl('div', 'bt-crawl-recovery__panel bt-crawl-recovery__panel--history');
    var historyHeaderEl = createEl('div', 'bt-crawl-recovery__panel-header');
    var historyTitleEl = createEl('h3', 'bt-crawl-recovery__panel-title', 'Lịch sử lượt thu thập');
    var historyNoteEl = createEl(
      'span',
      'bt-crawl-recovery__panel-note',
      'Thời điểm ghi nhận là bản chụp quan sát, không tự chuyển trạng thái'
    );
    historyHeaderEl.appendChild(historyTitleEl);
    historyHeaderEl.appendChild(historyNoteEl);

    var historyBodyEl = createEl('div', 'bt-crawl-recovery__history-body');
    var historyEmptyEl = createEl(
      'div',
      'bt-crawl-recovery__empty bt-crawl-recovery__empty--history',
      'Chưa có lượt thu thập nào trong lịch sử.'
    );

    var tableWrapEl = createEl('div', 'bt-crawl-recovery__table-wrap');
    var tableEl = createEl('table', 'bt-crawl-recovery__table');
    var theadEl = createEl('thead', 'bt-crawl-recovery__thead');
    var headRowEl = createEl('tr', 'bt-crawl-recovery__head-row');
    var headers = [
      'Nguồn & nội dung',
      'Trạng thái',
      'Bình luận đã lưu',
      'Ngân sách lượt tải',
      'Đang chờ / Chưa rõ',
      'Cập nhật & lịch'
    ];
    for (var hIdx = 0; hIdx < headers.length; hIdx += 1) {
      var th = createEl('th', 'bt-crawl-recovery__th', headers[hIdx]);
      th.scope = 'col';
      headRowEl.appendChild(th);
    }
    theadEl.appendChild(headRowEl);
    var tbodyEl = createEl('tbody', 'bt-crawl-recovery__tbody');
    tableEl.appendChild(theadEl);
    tableEl.appendChild(tbodyEl);
    tableWrapEl.appendChild(tableEl);

    historyBodyEl.appendChild(historyEmptyEl);
    historyPanelEl.appendChild(historyHeaderEl);
    historyPanelEl.appendChild(historyBodyEl);

    // Right: Selected Job Inspector Panel
    var inspectorPanelEl = createEl(
      'aside',
      'bt-crawl-recovery__panel bt-crawl-recovery__panel--inspector'
    );
    inspectorPanelEl.setAttribute('aria-label', 'Chi tiết lượt thu thập đang chọn');

    var inspectorHeaderEl = createEl('div', 'bt-crawl-recovery__panel-header');
    var inspectorHeadingEl = createEl('h3', 'bt-crawl-recovery__panel-title', 'Chi tiết lượt thu thập');
    inspectorHeaderEl.appendChild(inspectorHeadingEl);

    var inspectorBodyEl = createEl('div', 'bt-crawl-recovery__inspector-body');
    var inspectorEmptyEl = createEl(
      'div',
      'bt-crawl-recovery__empty bt-crawl-recovery__empty--inspector',
      'Chọn một lượt thu thập từ danh sách để kiểm tra ngân sách và khôi phục.'
    );

    var inspectorContentEl = createEl('div', 'bt-crawl-recovery__inspector-content');

    // Inspector Summary Card
    var summaryBlockEl = createEl('div', 'bt-crawl-recovery__inspector-summary');
    var summaryTopRowEl = createEl('div', 'bt-crawl-recovery__summary-top');
    var inspectorSourceEl = createEl('span', 'bt-crawl-recovery__source-pill');
    var inspectorBadgeEl = createEl('span', 'bt-crawl-recovery__state-badge');
    summaryTopRowEl.appendChild(inspectorSourceEl);
    summaryTopRowEl.appendChild(inspectorBadgeEl);

    var inspectorTitleEl = createEl('h4', 'bt-crawl-recovery__inspector-title');
    var summaryActionsSlotEl = createEl('div', 'bt-crawl-recovery__summary-actions');

    // Conditional button: Mở hội thoại
    var openThreadBtn = createEl('button', 'bt-crawl-recovery__btn bt-crawl-recovery__btn--ghost');
    openThreadBtn.type = 'button';
    openThreadBtn.setAttribute('data-action', 'open-thread');
    var openThreadIcon = createEl('span', 'bt-crawl-recovery__btn-icon');
    openThreadIcon.appendChild(createIconSvg('thread'));
    var openThreadLabel = createEl('span', 'bt-crawl-recovery__btn-label', 'Mở hội thoại');
    openThreadBtn.appendChild(openThreadIcon);
    openThreadBtn.appendChild(openThreadLabel);

    // Conditional button: Dừng lượt này
    var cancelBtn = createEl('button', 'bt-crawl-recovery__btn bt-crawl-recovery__btn--danger');
    cancelBtn.type = 'button';
    cancelBtn.setAttribute('data-action', 'cancel-run');
    var cancelIcon = createEl('span', 'bt-crawl-recovery__btn-icon');
    cancelIcon.appendChild(createIconSvg('stop'));
    var cancelLabel = createEl('span', 'bt-crawl-recovery__btn-label', 'Dừng lượt này');
    cancelBtn.appendChild(cancelIcon);
    cancelBtn.appendChild(cancelLabel);

    summaryBlockEl.appendChild(summaryTopRowEl);
    summaryBlockEl.appendChild(inspectorTitleEl);
    summaryBlockEl.appendChild(summaryActionsSlotEl);

    // Inspector Metrics Grid
    var metricsGridEl = createEl('dl', 'bt-crawl-recovery__metrics-grid');

    function createMetricItem(termText) {
      var item = createEl('div', 'bt-crawl-recovery__metric-card');
      var dt = createEl('dt', 'bt-crawl-recovery__metric-term', termText);
      var dd = createEl('dd', 'bt-crawl-recovery__metric-dd');
      item.appendChild(dt);
      item.appendChild(dd);
      return { item: item, dt: dt, dd: dd };
    }

    var metricUpdated = createMetricItem('Cập nhật gần nhất (thời điểm ghi nhận)');
    var metricComments = createMetricItem('Bình luận thực tế đã lưu');
    var metricMaxComments = createMetricItem('Giới hạn bình luận cấu hình');
    var metricBudget = createMetricItem('Ngân sách lượt tải (đã dùng / tối đa)');
    var metricPending = createMetricItem('Mục đang chờ xử lý');
    var metricUnresolved = createMetricItem('Mục chưa giải quyết');
    var metricRecovery = createMetricItem('Lần tự tiếp tục');

    metricsGridEl.appendChild(metricUpdated.item);
    metricsGridEl.appendChild(metricComments.item);
    metricsGridEl.appendChild(metricMaxComments.item);
    metricsGridEl.appendChild(metricBudget.item);
    metricsGridEl.appendChild(metricPending.item);
    metricsGridEl.appendChild(metricUnresolved.item);

    // Schedule / Retry Detail Box
    var scheduleBoxEl = createEl('div', 'bt-crawl-recovery__schedule-box');
    var scheduleHeaderEl = createEl(
      'div',
      'bt-crawl-recovery__schedule-title',
      'Lịch thử lại & chi tiết ghi nhận'
    );
    var scheduleTimeRowEl = createEl('div', 'bt-crawl-recovery__schedule-row');
    var scheduleTimeLabelEl = createEl(
      'span',
      'bt-crawl-recovery__schedule-label',
      'Thời điểm dự kiến tiếp theo: '
    );
    var scheduleTimeValueEl = createEl('span', 'bt-crawl-recovery__schedule-value');
    scheduleTimeRowEl.appendChild(scheduleTimeLabelEl);
    scheduleTimeRowEl.appendChild(scheduleTimeValueEl);

    var scheduleDetailEl = createEl('p', 'bt-crawl-recovery__schedule-detail');
    var scheduleEligibilityNoteEl = createEl(
      'p',
      'bt-crawl-recovery__schedule-note',
      'Thời điểm tiếp theo chỉ là mốc đủ điều kiện theo lịch, không đảm bảo nguồn đích sẵn sàng cho phép truy cập ngay.'
    );
    scheduleBoxEl.appendChild(scheduleHeaderEl);
    scheduleBoxEl.appendChild(scheduleTimeRowEl);
    scheduleBoxEl.appendChild(scheduleDetailEl);
    scheduleBoxEl.appendChild(scheduleEligibilityNoteEl);

    // Mandatory Domain Explanations (R03 + R07)
    var noticesBoxEl = createEl('div', 'bt-crawl-recovery__notices');
    var noticeBudgetEl = createEl(
      'p',
      'bt-crawl-recovery__notice-item',
      'Ngân sách lượt tải đã dùng được giữ nguyên và tính tiếp sau khi khởi động lại hoặc tiếp tục thu thập.'
    );
    var noticeCoverageEl = createEl(
      'p',
      'bt-crawl-recovery__notice-item',
      'Trạng thái hoàn tất chỉ phản ánh dữ liệu đã lưu trong giới hạn cấu hình, không khẳng định đã bao phủ toàn bộ bình luận trên nền tảng gốc.'
    );
    var noticeSnapshotEl = createEl(
      'p',
      'bt-crawl-recovery__notice-item',
      'Các mốc thời gian hiển thị là thời điểm ghi nhận bản chụp trạng thái, không phải luồng trực tiếp.'
    );
    noticesBoxEl.appendChild(noticeBudgetEl);
    noticesBoxEl.appendChild(noticeCoverageEl);
    noticesBoxEl.appendChild(noticeSnapshotEl);

    // Conditional Resumption Form (R04: only if canResume)
    var resumeFormEl = createEl('form', 'bt-crawl-recovery__resume-form');
    resumeFormEl.noValidate = true;

    var resumeFormTitleEl = createEl(
      'h4',
      'bt-crawl-recovery__form-title',
      'Khôi phục & tiếp tục thu thập'
    );
    var resumeFormDescEl = createEl(
      'p',
      'bt-crawl-recovery__form-desc',
      'Tăng ngân sách lượt tải vượt mức đã dùng và đặt giới hạn bình luận phù hợp để tiếp tục từ phần đã lưu.'
    );

    // Field 1: Tổng ngân sách lượt tải
    var reqFieldWrap = createEl('div', 'bt-crawl-recovery__field');
    var reqInputId = uidPrefix + 'max-requests';
    var reqLabelEl = createEl('label', 'bt-crawl-recovery__label', 'Tổng ngân sách lượt tải');
    reqLabelEl.htmlFor = reqInputId;
    var reqInputEl = createEl('input', 'bt-crawl-recovery__input');
    reqInputEl.id = reqInputId;
    reqInputEl.name = 'maxRequests';
    reqInputEl.type = 'number';
    reqInputEl.min = '1';
    reqInputEl.max = '500';
    reqInputEl.step = '1';
    reqInputEl.required = true;
    reqInputEl.inputMode = 'numeric';
    var reqHintEl = createEl('span', 'bt-crawl-recovery__field-hint');
    reqFieldWrap.appendChild(reqLabelEl);
    reqFieldWrap.appendChild(reqInputEl);
    reqFieldWrap.appendChild(reqHintEl);

    // Field 2: Giới hạn bình luận
    var comFieldWrap = createEl('div', 'bt-crawl-recovery__field');
    var comInputId = uidPrefix + 'max-comments';
    var comLabelEl = createEl('label', 'bt-crawl-recovery__label', 'Giới hạn bình luận');
    comLabelEl.htmlFor = comInputId;
    var comInputEl = createEl('input', 'bt-crawl-recovery__input');
    comInputEl.id = comInputId;
    comInputEl.name = 'maxComments';
    comInputEl.type = 'number';
    comInputEl.min = '1';
    comInputEl.max = '5000';
    comInputEl.step = '1';
    comInputEl.required = true;
    comInputEl.inputMode = 'numeric';
    var comHintEl = createEl('span', 'bt-crawl-recovery__field-hint');
    comFieldWrap.appendChild(comLabelEl);
    comFieldWrap.appendChild(comInputEl);
    comFieldWrap.appendChild(comHintEl);

    var formValidationErrorEl = createEl('p', 'bt-crawl-recovery__form-error');
    formValidationErrorEl.hidden = true;

    var resumeSubmitBtn = createEl('button', 'bt-crawl-recovery__btn bt-crawl-recovery__btn--primary');
    resumeSubmitBtn.type = 'submit';
    resumeSubmitBtn.setAttribute('data-action', 'resume-run');
    var resumeSubmitIcon = createEl('span', 'bt-crawl-recovery__btn-icon');
    resumeSubmitIcon.appendChild(createIconSvg('resume'));
    var resumeSubmitText = createEl('span', 'bt-crawl-recovery__btn-label', 'Tiếp tục phần còn lại');
    resumeSubmitBtn.appendChild(resumeSubmitIcon);
    resumeSubmitBtn.appendChild(resumeSubmitText);

    resumeFormEl.appendChild(resumeFormTitleEl);
    resumeFormEl.appendChild(resumeFormDescEl);
    resumeFormEl.appendChild(reqFieldWrap);
    resumeFormEl.appendChild(comFieldWrap);
    resumeFormEl.appendChild(formValidationErrorEl);
    resumeFormEl.appendChild(resumeSubmitBtn);

    inspectorContentEl.appendChild(summaryBlockEl);
    inspectorContentEl.appendChild(metricsGridEl);
    inspectorContentEl.appendChild(scheduleBoxEl);
    inspectorContentEl.appendChild(noticesBoxEl);

    inspectorBodyEl.appendChild(inspectorEmptyEl);
    inspectorPanelEl.appendChild(inspectorHeaderEl);
    inspectorPanelEl.appendChild(inspectorBodyEl);

    workspaceEl.appendChild(historyPanelEl);
    workspaceEl.appendChild(inspectorPanelEl);

    rootEl.appendChild(headerEl);
    rootEl.appendChild(feedbackSlotEl);
    rootEl.appendChild(workspaceEl);

    function showErrorAlert(message) {
      if (isDisposed) {
        return;
      }
      var clean = typeof message === 'string' ? message.trim() : '';
      if (clean) {
        errorTextEl.textContent = clean;
        mountConditionalNode(feedbackSlotEl, errorAlertEl, true);
      } else {
        errorTextEl.textContent = '';
        mountConditionalNode(feedbackSlotEl, errorAlertEl, false);
      }
    }

    function announcePoliteStatus(text) {
      if (isDisposed) {
        return;
      }
      var clean = typeof text === 'string' ? text.trim() : '';
      if (clean && statusLiveEl.textContent !== clean) {
        statusLiveEl.textContent = clean;
      }
    }

    function syncControlDisabledStates() {
      var refreshDisabled = isExplicitBusy || isRefreshPending;
      refreshBtn.disabled = refreshDisabled;
      if (refreshDisabled) {
        refreshBtn.setAttribute('aria-busy', 'true');
      } else {
        refreshBtn.removeAttribute('aria-busy');
      }

      cancelBtn.disabled = isCancelPending;
      if (isCancelPending) {
        cancelBtn.setAttribute('aria-busy', 'true');
      } else {
        cancelBtn.removeAttribute('aria-busy');
      }

      resumeSubmitBtn.disabled = isResumePending;
      if (isResumePending) {
        resumeSubmitBtn.setAttribute('aria-busy', 'true');
      } else {
        resumeSubmitBtn.removeAttribute('aria-busy');
      }
    }

    function computeResumeValidation() {
      if (!currentSelected) {
        reqInputEl.setCustomValidity('');
        comInputEl.setCustomValidity('');
        return { valid: false, message: 'Chưa chọn lượt thu thập để tiếp tục.' };
      }

      var rawReq = String(reqInputEl.value || '').trim();
      var rawCom = String(comInputEl.value || '').trim();
      var numReq = Number(rawReq);
      var numCom = Number(rawCom);

      var reqErr = '';
      var comErr = '';

      if (rawReq === '' || !Number.isFinite(numReq) || !Number.isInteger(numReq)) {
        reqErr = 'Tổng ngân sách lượt tải phải là số nguyên từ 1 đến 500.';
      } else if (numReq < 1 || numReq > 500) {
        reqErr = 'Tổng ngân sách lượt tải phải nằm trong khoảng 1 đến 500.';
      } else if (isFiniteCount(currentSelected.requestCount) && numReq <= currentSelected.requestCount) {
        reqErr =
          'Tổng ngân sách lượt tải phải lớn hơn số lượt đã dùng (' +
          String(currentSelected.requestCount) +
          ').';
      }

      if (rawCom === '' || !Number.isFinite(numCom) || !Number.isInteger(numCom)) {
        comErr = 'Giới hạn bình luận phải là số nguyên từ 1 đến 5000.';
      } else if (numCom < 1 || numCom > 5000) {
        comErr = 'Giới hạn bình luận phải nằm trong khoảng 1 đến 5000.';
      } else if (
        isFiniteCount(currentSelected.observedComments) &&
        numCom < currentSelected.observedComments
      ) {
        comErr =
          'Giới hạn bình luận phải lớn hơn hoặc bằng số bình luận đã ghi nhận (' +
          String(currentSelected.observedComments) +
          ').';
      }

      reqInputEl.setCustomValidity(reqErr);
      comInputEl.setCustomValidity(comErr);

      if (reqErr || comErr) {
        return {
          valid: false,
          message: reqErr || comErr,
          reqErr: reqErr,
          comErr: comErr
        };
      }

      return {
        valid: true,
        maxRequests: numReq,
        maxComments: numCom,
        message: ''
      };
    }

    function updateInspectorView(selectedRun) {
      if (!selectedRun || typeof selectedRun !== 'object') {
        mountConditionalNode(inspectorBodyEl, inspectorContentEl, false);
        mountConditionalNode(inspectorBodyEl, inspectorEmptyEl, true);
        formInitializedKey = null;
        return;
      }

      mountConditionalNode(inspectorBodyEl, inspectorEmptyEl, false);
      mountConditionalNode(inspectorBodyEl, inspectorContentEl, true);

      var sourceText =
        typeof selectedRun.sourceLabel === 'string' && selectedRun.sourceLabel.trim() !== ''
          ? selectedRun.sourceLabel.trim()
          : MISSING_TEXT;
      var titleText =
        typeof selectedRun.title === 'string' && selectedRun.title.trim() !== ''
          ? selectedRun.title.trim()
          : MISSING_TEXT;

      if (inspectorSourceEl.textContent !== sourceText) {
        inspectorSourceEl.textContent = sourceText;
      }
      if (inspectorTitleEl.textContent !== titleText) {
        inspectorTitleEl.textContent = titleText;
      }

      var stateMeta = resolveStateMeta(selectedRun);
      updateStateBadge(inspectorBadgeEl, stateMeta);

      // Action buttons: Mở hội thoại (only when postId supplied) & Dừng lượt này (only if canCancel)
      var hasPostId =
        selectedRun.postId !== null &&
        selectedRun.postId !== undefined &&
        String(selectedRun.postId).trim() !== '';
      var canCancelRun = Boolean(selectedRun.canCancel);

      mountConditionalNode(summaryActionsSlotEl, openThreadBtn, hasPostId);
      mountConditionalNode(summaryActionsSlotEl, cancelBtn, canCancelRun);

      // Metrics
      var updatedDisplay = formatViDateTime(selectedRun.updatedUtc) || MISSING_TEXT;
      if (metricUpdated.dd.textContent !== updatedDisplay) {
        metricUpdated.dd.textContent = updatedDisplay;
      }

      var commentsDisplay = formatCount(selectedRun.observedComments);
      if (metricComments.dd.textContent !== commentsDisplay) {
        metricComments.dd.textContent = commentsDisplay;
      }

      var maxCommentsDisplay = formatCount(selectedRun.maxComments);
      if (metricMaxComments.dd.textContent !== maxCommentsDisplay) {
        metricMaxComments.dd.textContent = maxCommentsDisplay;
      }

      var budgetDisplay = formatBudgetPair(selectedRun.requestCount, selectedRun.maxRequests);
      if (metricBudget.dd.textContent !== budgetDisplay) {
        metricBudget.dd.textContent = budgetDisplay;
      }

      var pendingDisplay = formatCount(selectedRun.pending);
      if (metricPending.dd.textContent !== pendingDisplay) {
        metricPending.dd.textContent = pendingDisplay;
      }

      var unresolvedDisplay = formatCount(selectedRun.unresolved);
      if (metricUnresolved.dd.textContent !== unresolvedDisplay) {
        metricUnresolved.dd.textContent = unresolvedDisplay;
      }

      // Recovery attempts: only if supplied
      var showRecoveryMetric = hasSuppliedRecovery(selectedRun);
      if (showRecoveryMetric) {
        var recDisplay = formatRecoveryAttempts(selectedRun);
        if (metricRecovery.dd.textContent !== recDisplay) {
          metricRecovery.dd.textContent = recDisplay;
        }
      } else {
        metricRecovery.dd.textContent = '';
      }
      mountConditionalNode(metricsGridEl, metricRecovery.item, showRecoveryMetric);

      // Schedule / nextAttemptUtc & detail
      var hasNextAttempt =
        selectedRun.nextAttemptUtc !== null &&
        selectedRun.nextAttemptUtc !== undefined &&
        String(selectedRun.nextAttemptUtc).trim() !== '';
      var hasDetail = typeof selectedRun.detail === 'string' && selectedRun.detail.trim() !== '';

      var nextTimeFormatted = hasNextAttempt
        ? formatNextAttemptDisplay(selectedRun.nextAttemptUtc)
        : MISSING_TEXT;
      if (scheduleTimeValueEl.textContent !== nextTimeFormatted) {
        scheduleTimeValueEl.textContent = nextTimeFormatted;
      }

      if (hasDetail) {
        var detailClean = selectedRun.detail.trim();
        if (scheduleDetailEl.textContent !== detailClean) {
          scheduleDetailEl.textContent = detailClean;
        }
        mountConditionalNode(scheduleBoxEl, scheduleDetailEl, true);
      } else {
        scheduleDetailEl.textContent = '';
        mountConditionalNode(scheduleBoxEl, scheduleDetailEl, false);
      }

      // Resumption form: only if canResume
      var canResumeRun = Boolean(selectedRun.canResume);
      var selectedIdentity =
        selectedRun.id !== null && selectedRun.id !== undefined
          ? 'id:' + String(selectedRun.id)
          : 'idx:selected';

      if (canResumeRun) {
        var reqHintText =
          'Đã dùng: ' +
          formatCount(selectedRun.requestCount) +
          ' · Phạm vi cho phép: 1–500 (phải lớn hơn số lượt đã dùng).';
        if (reqHintEl.textContent !== reqHintText) {
          reqHintEl.textContent = reqHintText;
        }

        var comHintText =
          'Đã lưu: ' +
          formatCount(selectedRun.observedComments) +
          ' · Phạm vi cho phép: 1–5000 (tối thiểu bằng số bình luận đã lưu).';
        if (comHintEl.textContent !== comHintText) {
          comHintEl.textContent = comHintText;
        }

        if (formInitializedKey !== selectedIdentity) {
          formInitializedKey = selectedIdentity;
          reqInputEl.value = isFiniteCount(selectedRun.maxRequests)
            ? String(selectedRun.maxRequests)
            : '';
          comInputEl.value = isFiniteCount(selectedRun.maxComments)
            ? String(selectedRun.maxComments)
            : '';
          formValidationErrorEl.textContent = '';
          formValidationErrorEl.hidden = true;
        }

        computeResumeValidation();
        mountConditionalNode(inspectorContentEl, resumeFormEl, true);
      } else {
        mountConditionalNode(inspectorContentEl, resumeFormEl, false);
        if (formInitializedKey !== selectedIdentity) {
          formInitializedKey = null;
        }
      }

      syncControlDisabledStates();
    }

    function detectAndAnnounceStateChanges(runsList, selectedRun) {
      var nextStateMap = new Map();
      var stateChangedCount = 0;

      for (var i = 0; i < runsList.length; i += 1) {
        var r = runsList[i];
        if (r && r.id !== null && r.id !== undefined) {
          var key = String(r.id);
          var meta = resolveStateMeta(r);
          nextStateMap.set(key, meta.code);
          if (hasReceivedInitialModel && prevStateSnapshot.has(key)) {
            if (prevStateSnapshot.get(key) !== meta.code) {
              stateChangedCount += 1;
            }
          }
        }
      }

      var nextSelectedSig = '';
      var selectedMeta = null;
      if (selectedRun && typeof selectedRun === 'object') {
        selectedMeta = resolveStateMeta(selectedRun);
        var selKey =
          selectedRun.id !== null && selectedRun.id !== undefined
            ? String(selectedRun.id)
            : 'selected';
        nextSelectedSig = selKey + '::' + selectedMeta.code;
      }

      if (!hasReceivedInitialModel) {
        hasReceivedInitialModel = true;
        prevStateSnapshot = nextStateMap;
        prevSelectedStateSig = nextSelectedSig;
        if (selectedMeta) {
          announcePoliteStatus('Trạng thái hiện tại: ' + selectedMeta.label + '.');
        }
        return;
      }

      if (nextSelectedSig && nextSelectedSig !== prevSelectedStateSig && selectedMeta) {
        var titlePart =
          typeof selectedRun.title === 'string' && selectedRun.title.trim() !== ''
            ? selectedRun.title.trim()
            : 'lượt đang chọn';
        announcePoliteStatus('Trạng thái ' + titlePart + ': ' + selectedMeta.label + '.');
      } else if (stateChangedCount > 0) {
        announcePoliteStatus(
          'Đã cập nhật trạng thái cho ' + String(stateChangedCount) + ' lượt thu thập.'
        );
      }

      prevStateSnapshot = nextStateMap;
      prevSelectedStateSig = nextSelectedSig;
    }

    function handleRefreshClick() {
      if (isDisposed || isRefreshPending || isExplicitBusy) {
        return;
      }
      if (typeof opts.onRefresh !== 'function') {
        return;
      }

      var callEpoch = asyncEpoch;
      var restoreFocus = document.activeElement === refreshBtn;
      function restoreRefreshFocus() {
        if (restoreFocus && document.activeElement === document.body) {
          refreshBtn.focus({ preventScroll: true });
        }
      }
      isRefreshPending = true;
      syncControlDisabledStates();

      var result;
      try {
        result = opts.onRefresh();
      } catch (syncErr) {
        isRefreshPending = false;
        syncControlDisabledStates();
        restoreRefreshFocus();
        showErrorAlert(
          extractErrorMessage(syncErr, 'Không thể làm mới lịch sử thu thập. Vui lòng thử lại.')
        );
        return;
      }

      Promise.resolve(result).then(
        function () {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isRefreshPending = false;
          syncControlDisabledStates();
          restoreRefreshFocus();
        },
        function (asyncErr) {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isRefreshPending = false;
          syncControlDisabledStates();
          restoreRefreshFocus();
          showErrorAlert(
            extractErrorMessage(asyncErr, 'Không thể làm mới lịch sử thu thập. Vui lòng thử lại.')
          );
        }
      );
    }

    function triggerInspectById(runId) {
      if (isDisposed || runId === undefined || runId === null) {
        return;
      }
      if (typeof opts.onInspect !== 'function') {
        return;
      }

      var callEpoch = asyncEpoch;
      try {
        var res = opts.onInspect(runId);
        if (res && typeof res.then === 'function') {
          res.then(null, function (err) {
            if (isDisposed || callEpoch !== asyncEpoch) {
              return;
            }
            showErrorAlert(
              extractErrorMessage(err, 'Không thể mở chi tiết lượt thu thập đã chọn.')
            );
          });
        }
      } catch (err) {
        showErrorAlert(extractErrorMessage(err, 'Không thể mở chi tiết lượt thu thập đã chọn.'));
      }
    }

    function handleTbodyClick(event) {
      if (isDisposed) {
        return;
      }
      var target = event.target;
      if (!target || typeof target.closest !== 'function') {
        return;
      }
      var rowEl = target.closest('[data-run-item="true"]');
      if (!rowEl || !tbodyEl.contains(rowEl)) {
        return;
      }
      var runId = rowElementToId.get(rowEl);
      if (runId !== undefined) {
        triggerInspectById(runId);
      }
    }

    function handleTbodyKeyDown(event) {
      if (isDisposed) {
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') {
        return;
      }
      var target = event.target;
      if (!target || typeof target.closest !== 'function') {
        return;
      }
      var rowEl = target.closest('[data-run-item="true"]');
      if (!rowEl || !tbodyEl.contains(rowEl)) {
        return;
      }
      event.preventDefault();
      var runId = rowElementToId.get(rowEl);
      if (runId !== undefined) {
        triggerInspectById(runId);
      }
    }

    function handleOpenThreadClick() {
      if (isDisposed || !currentSelected) {
        return;
      }
      var postId = currentSelected.postId;
      if (postId === null || postId === undefined || String(postId).trim() === '') {
        return;
      }
      if (typeof opts.onOpenThread !== 'function') {
        return;
      }

      var callEpoch = asyncEpoch;
      try {
        var res = opts.onOpenThread(postId);
        if (res && typeof res.then === 'function') {
          res.then(null, function (err) {
            if (isDisposed || callEpoch !== asyncEpoch) {
              return;
            }
            showErrorAlert(extractErrorMessage(err, 'Không thể mở hội thoại nguồn.'));
          });
        }
      } catch (err) {
        showErrorAlert(extractErrorMessage(err, 'Không thể mở hội thoại nguồn.'));
      }
    }

    function handleCancelClick() {
      if (isDisposed || isCancelPending || !currentSelected || !currentSelected.canCancel) {
        return;
      }
      if (typeof opts.onCancel !== 'function') {
        return;
      }

      var targetId = currentSelected.id;
      var callEpoch = asyncEpoch;
      isCancelPending = true;
      syncControlDisabledStates();

      var result;
      try {
        result = opts.onCancel(targetId);
      } catch (syncErr) {
        isCancelPending = false;
        syncControlDisabledStates();
        showErrorAlert(
          extractErrorMessage(syncErr, 'Không thể dừng lượt thu thập này. Vui lòng thử lại.')
        );
        return;
      }

      Promise.resolve(result).then(
        function () {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isCancelPending = false;
          syncControlDisabledStates();
        },
        function (asyncErr) {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isCancelPending = false;
          syncControlDisabledStates();
          showErrorAlert(
            extractErrorMessage(asyncErr, 'Không thể dừng lượt thu thập này. Vui lòng thử lại.')
          );
        }
      );
    }

    function handleResumeInputEdit() {
      if (isDisposed) {
        return;
      }
      var check = computeResumeValidation();
      if (check.valid) {
        formValidationErrorEl.textContent = '';
        formValidationErrorEl.hidden = true;
      }
    }

    function handleResumeSubmit(event) {
      if (event) {
        event.preventDefault();
      }
      if (isDisposed || isResumePending || !currentSelected || !currentSelected.canResume) {
        return;
      }

      var validation = computeResumeValidation();
      var nativeValid = resumeFormEl.checkValidity();

      if (!validation.valid || !nativeValid) {
        var msg =
          validation.message || 'Vui lòng kiểm tra lại giới hạn ngân sách và bình luận hợp lệ.';
        formValidationErrorEl.textContent = msg;
        formValidationErrorEl.hidden = false;
        showErrorAlert(msg);
        if (validation.reqErr) {
          reqInputEl.focus();
        } else if (validation.comErr) {
          comInputEl.focus();
        }
        return;
      }

      formValidationErrorEl.textContent = '';
      formValidationErrorEl.hidden = true;

      if (typeof opts.onResume !== 'function') {
        return;
      }

      var targetId = currentSelected.id;
      var payload = {
        maxRequests: validation.maxRequests,
        maxComments: validation.maxComments
      };
      var callEpoch = asyncEpoch;
      isResumePending = true;
      syncControlDisabledStates();

      var result;
      try {
        result = opts.onResume(targetId, payload);
      } catch (syncErr) {
        isResumePending = false;
        syncControlDisabledStates();
        showErrorAlert(
          extractErrorMessage(syncErr, 'Không thể tiếp tục lượt thu thập. Vui lòng thử lại.')
        );
        return;
      }

      Promise.resolve(result).then(
        function () {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isResumePending = false;
          syncControlDisabledStates();
        },
        function (asyncErr) {
          if (isDisposed || callEpoch !== asyncEpoch) {
            return;
          }
          isResumePending = false;
          syncControlDisabledStates();
          showErrorAlert(
            extractErrorMessage(asyncErr, 'Không thể tiếp tục lượt thu thập. Vui lòng thử lại.')
          );
        }
      );
    }

    // Bind persistent listeners once
    refreshBtn.addEventListener('click', handleRefreshClick);
    tbodyEl.addEventListener('click', handleTbodyClick);
    tbodyEl.addEventListener('keydown', handleTbodyKeyDown);
    openThreadBtn.addEventListener('click', handleOpenThreadClick);
    cancelBtn.addEventListener('click', handleCancelClick);
    reqInputEl.addEventListener('input', handleResumeInputEdit);
    comInputEl.addEventListener('input', handleResumeInputEdit);
    resumeFormEl.addEventListener('submit', handleResumeSubmit);

    function update(model) {
      if (isDisposed) {
        return;
      }

      var safeModel = model && typeof model === 'object' ? model : {};
      var incomingRuns = Array.isArray(safeModel.runs) ? safeModel.runs : [];
      var incomingSelected = safeModel.selected !== undefined ? safeModel.selected : null;

      if (
        incomingSelected !== null &&
        typeof incomingSelected !== 'object' &&
        (typeof incomingSelected === 'string' || typeof incomingSelected === 'number')
      ) {
        var foundMatch = null;
        for (var m = 0; m < incomingRuns.length; m += 1) {
          if (incomingRuns[m] && String(incomingRuns[m].id) === String(incomingSelected)) {
            foundMatch = incomingRuns[m];
            break;
          }
        }
        incomingSelected = foundMatch;
      }

      currentRuns = incomingRuns;
      currentSelected = incomingSelected;
      currentSelectedKey =
        currentSelected && currentSelected.id !== null && currentSelected.id !== undefined
          ? String(currentSelected.id)
          : null;

      // Update history table / cards in-place while preserving focus and keyed rows
      if (currentRuns.length === 0) {
        mountConditionalNode(historyBodyEl, tableWrapEl, false);
        mountConditionalNode(historyBodyEl, historyEmptyEl, true);
        rowRecordsByKey.forEach(function (rec) {
          if (rec.tr.parentNode === tbodyEl) {
            tbodyEl.removeChild(rec.tr);
          }
        });
        rowRecordsByKey.clear();
      } else {
        mountConditionalNode(historyBodyEl, historyEmptyEl, false);
        mountConditionalNode(historyBodyEl, tableWrapEl, true);

        var seenKeys = new Set();

        for (var i = 0; i < currentRuns.length; i += 1) {
          var runItem = currentRuns[i];
          if (!runItem || typeof runItem !== 'object') {
            continue;
          }
          var rawId = runItem.id;
          var rowKey =
            rawId !== null && rawId !== undefined ? 'id:' + String(rawId) : 'idx:' + String(i);
          seenKeys.add(rowKey);

          var record = rowRecordsByKey.get(rowKey);
          if (!record) {
            record = createHistoryRowRecord(rowKey);
            rowRecordsByKey.set(rowKey, record);
          }

          rowElementToId.set(record.tr, rawId);

          var isRowSelected =
            (currentSelectedKey !== null &&
              rawId !== null &&
              rawId !== undefined &&
              String(rawId) === currentSelectedKey) ||
            currentSelected === runItem;

          updateHistoryRowRecord(record, runItem, isRowSelected);

          var existingNodeAtPos = tbodyEl.children[i] || null;
          if (existingNodeAtPos !== record.tr) {
            tbodyEl.insertBefore(record.tr, existingNodeAtPos);
          }
        }

        // Remove stale rows no longer in model.runs
        var allKeys = Array.from(rowRecordsByKey.keys());
        for (var kIdx = 0; kIdx < allKeys.length; kIdx += 1) {
          var existingKey = allKeys[kIdx];
          if (!seenKeys.has(existingKey)) {
            var staleRecord = rowRecordsByKey.get(existingKey);
            if (staleRecord && staleRecord.tr.parentNode === tbodyEl) {
              tbodyEl.removeChild(staleRecord.tr);
            }
            rowRecordsByKey.delete(existingKey);
          }
        }
      }

      updateInspectorView(currentSelected);
      detectAndAnnounceStateChanges(currentRuns, currentSelected);
    }

    function setBusy(busyFlag) {
      if (isDisposed) {
        return;
      }
      var nextBusy = Boolean(busyFlag);
      var changed = nextBusy !== isExplicitBusy;
      isExplicitBusy = nextBusy;

      if (isExplicitBusy) {
        rootEl.classList.add('bt-crawl-recovery--busy');
        rootEl.setAttribute('aria-busy', 'true');
        busyIndicatorEl.hidden = false;
      } else {
        rootEl.classList.remove('bt-crawl-recovery--busy');
        rootEl.removeAttribute('aria-busy');
        busyIndicatorEl.hidden = true;
      }

      syncControlDisabledStates();

      if (changed) {
        announcePoliteStatus(
          isExplicitBusy
            ? 'Đang tải dữ liệu tiến độ thu thập...'
            : 'Đã hoàn tất tải dữ liệu tiến độ thu thập.'
        );
      }
    }

    function setError(errorText) {
      if (isDisposed) {
        return;
      }
      showErrorAlert(errorText);
    }

    function dispose() {
      if (isDisposed) {
        return;
      }
      isDisposed = true;
      asyncEpoch += 1;

      refreshBtn.removeEventListener('click', handleRefreshClick);
      tbodyEl.removeEventListener('click', handleTbodyClick);
      tbodyEl.removeEventListener('keydown', handleTbodyKeyDown);
      openThreadBtn.removeEventListener('click', handleOpenThreadClick);
      cancelBtn.removeEventListener('click', handleCancelClick);
      reqInputEl.removeEventListener('input', handleResumeInputEdit);
      comInputEl.removeEventListener('input', handleResumeInputEdit);
      resumeFormEl.removeEventListener('submit', handleResumeSubmit);

      rowRecordsByKey.clear();
      prevStateSnapshot.clear();

      if (rootEl.parentNode) {
        rootEl.parentNode.removeChild(rootEl);
      }
      while (rootEl.firstChild) {
        rootEl.removeChild(rootEl.firstChild);
      }
    }

    // Initialize with empty state
    update({ runs: [], selected: null });

    return {
      element: rootEl,
      update: update,
      setBusy: setBusy,
      setError: setError,
      dispose: dispose
    };
  }

  var api = {
    create: create
  };

  if (globalScope) {
    globalScope.CrawlRecoveryView = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
