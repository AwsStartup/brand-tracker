/**
 * BrandTracker System Configuration View (UI-01 / Minia Admin Architecture)
 * Implementation for Tasks A01 - A11
 *
 * Exposes window.SystemConfigView.create({ onDraft, onValidate, onPublish, onRollback, onReload })
 * Vanilla JS IIFE, pure DOM construction with textContent/createTextNode.
 * Zero innerHTML or HTML string templates. Callback-only architecture.
 */
(function (global) {
  'use strict';

  if (!global) {
    return;
  }

  // --- Safe DOM Builders (No innerHTML, pure nodes) ---
  function el(tag: string, attrs: any = null, ..._children: any[]): any {
    var node = document.createElement(tag);
    if (attrs) {
      for (var key in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, key)) continue;
        var val = attrs[key];
        if (val === null || val === undefined) continue;

        if (key === 'className' || key === 'class') {
          node.className = String(val);
        } else if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'disabled' || key === 'checked' || key === 'selected' || key === 'hidden') {
          node[key] = Boolean(val);
          if (val) {
            node.setAttribute(key, '');
          } else {
            node.removeAttribute(key);
          }
        } else if (key.indexOf('on') === 0 && typeof val === 'function') {
          var evtName = key.slice(2).toLowerCase();
          node.addEventListener(evtName, val);
        } else {
          node.setAttribute(key, String(val));
        }
      }
    }

    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      appendChildSafe(node, child);
    }
    return node;
  }

  function appendChildSafe(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else if (Array.isArray(child)) {
      for (var j = 0; j < child.length; j++) {
        appendChildSafe(parent, child[j]);
      }
    }
  }

  function formatUtcDate(utcStr) {
    if (!utcStr) return '-';
    try {
      var d = new Date(utcStr);
      if (isNaN(d.getTime())) return String(utcStr);
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      return (
        d.getUTCFullYear() + '-' +
        pad(d.getUTCMonth() + 1) + '-' +
        pad(d.getUTCDate()) + ' ' +
        pad(d.getUTCHours()) + ':' +
        pad(d.getUTCMinutes()) + ':' +
        pad(d.getUTCSeconds()) + ' UTC'
      );
    } catch (e) {
      return String(utcStr);
    }
  }

  function isGroupEditable(group) {
    if (!group) return false;
    var mode = String(group.applyMode || '');
    var status = String(group.status || '').toLowerCase();
    var isModeEditable = mode === 'Runtime' || mode === 'NextOperation';
    var isStatusEditable = status !== 'planned';
    return isModeEditable && isStatusEditable;
  }

  function getApplyModeBadgeClass(mode) {
    switch (mode) {
      case 'Runtime':
        return 'badge-soft-success';
      case 'NextOperation':
        return 'badge-soft-info';
      case 'Restart':
        return 'badge-soft-warning';
      case 'Planned':
      default:
        return 'badge-soft-secondary';
    }
  }

  function getApplyModeLabelVi(mode) {
    switch (mode) {
      case 'Runtime':
        return 'Thời gian thực (Runtime)';
      case 'NextOperation':
        return 'Tác vụ kế tiếp (NextOperation)';
      case 'Restart':
        return 'Khởi động lại (Restart)';
      case 'Planned':
        return 'Dự kiến (Planned)';
      default:
        return mode || 'Không xác định';
    }
  }

  function getStatusLabelVi(status) {
    var s = String(status || '').toLowerCase();
    if (s === 'active') return 'Đang hoạt động';
    if (s === 'planned') return 'Dự kiến';
    if (s === 'draft') return 'Bản nháp';
    if (s === 'retired' || s === 'deprecated') return 'Đã lưu trữ';
    return status || 'Mặc định';
  }

  function getStatusBadgeClass(status) {
    var s = String(status || '').toLowerCase();
    if (s === 'active') return 'badge-soft-success';
    if (s === 'planned') return 'badge-soft-secondary';
    if (s === 'draft') return 'badge-soft-warning';
    return 'badge-soft-primary';
  }

  // Security gate for sensitive keys (A08)
  var SENSITIVE_KEY_REGEX = /secret|password|auth_bypass|bypass_auth|private_key|api_secret/i;

  function validateFieldValue(field, rawValue) {
    var type = String(field.type || 'string').toLowerCase();
    if (type === 'numeric' || type === 'number') {
      if (rawValue === '' || rawValue === null || rawValue === undefined) {
        return 'Vui lòng nhập giá trị số hợp lệ.';
      }
      var num = Number(rawValue);
      if (isNaN(num)) {
        return 'Giá trị phải là một chữ số hợp lệ.';
      }
      if (typeof field.min === 'number' && num < field.min) {
        return 'Giá trị không được nhỏ hơn ' + field.min + '.';
      }
      if (typeof field.max === 'number' && num > field.max) {
        return 'Giá trị không được lớn hơn ' + field.max + '.';
      }
      if (typeof field.step === 'number' && field.step > 0) {
        var base = typeof field.min === 'number' ? field.min : 0;
        var diff = Math.round((num - base) * 1e6) / 1e6;
        var stepDiff = Math.round((diff % field.step) * 1e6) / 1e6;
        if (Math.abs(stepDiff) > 1e-4 && Math.abs(stepDiff - field.step) > 1e-4) {
          return 'Giá trị phải là bội số của bước nhảy ' + field.step + '.';
        }
      }
      return null;
    }
    if (type === 'string' || type === 'text') {
      if (field.required && (!rawValue || !String(rawValue).trim())) {
        return 'Trường dữ liệu này không được để trống.';
      }
      return null;
    }
    if (type === 'select') {
      if (field.required && (rawValue === '' || rawValue === null || rawValue === undefined)) {
        return 'Vui lòng chọn một tùy chọn hợp lệ.';
      }
      return null;
    }
    return null;
  }

  /**
   * SystemConfigView component factory
   */
  function create(callbacks) {
    callbacks = callbacks || {};
    var onDraft = typeof callbacks.onDraft === 'function' ? callbacks.onDraft : function () {};
    var onValidate = typeof callbacks.onValidate === 'function' ? callbacks.onValidate : function () {};
    var onPublish = typeof callbacks.onPublish === 'function' ? callbacks.onPublish : function () {};
    var onRollback = typeof callbacks.onRollback === 'function' ? callbacks.onRollback : function () {};
    var onReload = typeof callbacks.onReload === 'function' ? callbacks.onReload : function () {};

    // Internal reactive state
    var model: Record<string, any> = { groups: [] };
    var selectedKind = null;
    var draftValues = {}; // kind -> { [key]: value }
    var draftDirty = {};  // kind -> { [key]: boolean }
    var fieldErrors = {}; // kind -> { [key]: string }
    var rollbackSelections = {}; // kind -> targetRevision
    var isBusy = false;
    var currentErrorMessage = null;
    var disposed = false;

    // Root element
    var rootElement = el('div', { className: 'bt-system-config', 'data-component': 'system-config' });

    // Live status region for screen readers (A09)
    var liveStatusEl = el('div', {
      className: 'bt-live-status visually-hidden',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true'
    });

    // Error alert banner container (A09)
    var errorBanner = el('div', {
      className: 'alert alert-danger alert-dismissible bt-error-banner',
      role: 'alert',
      'aria-live': 'assertive',
      hidden: true
    });
    var errorMessageSpan = el('span', { className: 'bt-error-text' });
    var retryButton = el('button', {
      type: 'button',
      className: 'btn btn-sm btn-outline-danger bt-retry-btn ms-3',
      text: 'Thử lại',
      onClick: function () {
        if (!isBusy) onReload();
      }
    });
    var dismissErrorButton = el('button', {
      type: 'button',
      className: 'btn-close',
      'aria-label': 'Đóng thông báo lỗi',
      onClick: function () {
        setError(null);
      }
    });
    errorBanner.appendChild(errorMessageSpan);
    errorBanner.appendChild(retryButton);
    errorBanner.appendChild(dismissErrorButton);

    // Busy banner (A09)
    var busyBanner = el('div', {
      className: 'alert alert-info bt-busy-banner align-items-center',
      role: 'status',
      hidden: true
    },
      el('div', { className: 'spinner-border spinner-border-sm me-2', role: 'presentation', 'aria-hidden': 'true' }),
      el('span', { className: 'bt-busy-text', text: 'Hệ thống đang xử lý yêu cầu, vui lòng chờ...' })
    );

    // Page header card (Task A01)
    var headerCard = el('div', { className: 'card bt-page-header-card mb-3' });
    var headerBody = el('div', { className: 'card-body d-flex flex-wrap align-items-center justify-content-between gap-3' });

    var headerTitleCol = el('div', { className: 'bt-header-title-col' },
      el('div', { className: 'bt-header-breadcrumb text-muted mb-1 small' },
        el('span', { text: 'Quản trị hệ thống' }),
        el('span', { className: 'mx-1', text: '/' }),
        el('span', { className: 'text-primary fw-medium', text: 'Cấu hình phân tích' })
      ),
      el('h2', { className: 'card-title bt-main-heading mb-1', text: 'Cấu hình phân tích & dữ liệu' }),
      el('p', { className: 'text-muted bt-main-desc mb-0', text: 'Quản lý tham số phân tích thời gian thực, chế độ áp dụng và lịch sử phiên bản hệ thống.' })
    );

    var headerActionsCol = el('div', { className: 'bt-header-actions-col d-flex align-items-center gap-2' });
    var reloadBtn = el('button', {
      type: 'button',
      className: 'btn btn-outline-secondary btn-sm bt-reload-btn d-inline-flex align-items-center gap-2',
      'aria-label': 'Tải lại dữ liệu cấu hình',
      onClick: function () {
        if (!isBusy) onReload();
      }
    },
      el('span', { className: 'bt-icon-reload', 'aria-hidden': 'true', text: '↻' }),
      el('span', { text: 'Tải lại dữ liệu' })
    );
    headerActionsCol.appendChild(reloadBtn);

    headerBody.appendChild(headerTitleCol);
    headerBody.appendChild(headerActionsCol);
    headerCard.appendChild(headerBody);

    // Navigation and panels container
    var tabsNavContainer = el('div', { className: 'bt-nav-tabs-wrapper mb-3' });
    var tabsNavList = el('div', {
      className: 'nav nav-tabs bt-tabs-nav',
      role: 'tablist',
      'aria-label': 'Danh mục cấu hình'
    });
    tabsNavContainer.appendChild(tabsNavList);

    var panelsContainer = el('div', { className: 'bt-panels-wrapper' });

    // Assemble root DOM
    rootElement.appendChild(liveStatusEl);
    rootElement.appendChild(errorBanner);
    rootElement.appendChild(busyBanner);
    rootElement.appendChild(headerCard);
    rootElement.appendChild(tabsNavContainer);
    rootElement.appendChild(panelsContainer);

    function announceStatus(msg) {
      if (!liveStatusEl) return;
      liveStatusEl.textContent = '';
      setTimeout(function () {
        if (!disposed && liveStatusEl) {
          liveStatusEl.textContent = msg;
        }
      }, 50);
    }

    function findGroup(kind) {
      if (!model || !Array.isArray(model.groups)) return null;
      for (var i = 0; i < model.groups.length; i++) {
        if (model.groups[i].kind === kind) return model.groups[i];
      }
      return null;
    }

    function initGroupDraft(group) {
      var kind = group.kind;
      if (!draftValues[kind]) {
        draftValues[kind] = {};
        draftDirty[kind] = {};
        fieldErrors[kind] = {};
      }
      if (Array.isArray(group.fields)) {
        for (var i = 0; i < group.fields.length; i++) {
          var f = group.fields[i];
          if (!draftDirty[kind][f.key]) {
            draftValues[kind][f.key] = f.value;
          }
        }
      }
    }

    function isFieldDirty(group, fieldKey) {
      var kind = group.kind;
      if (!draftDirty[kind] || !draftDirty[kind][fieldKey]) return false;
      var curVal = draftValues[kind][fieldKey];
      var origField = null;
      if (group.fields) {
        for (var i = 0; i < group.fields.length; i++) {
          if (group.fields[i].key === fieldKey) {
            origField = group.fields[i];
            break;
          }
        }
      }
      if (!origField) return false;
      var origVal = origField.value;

      var type = String(origField.type || '').toLowerCase();
      if (type === 'boolean') {
        return Boolean(curVal) !== Boolean(origVal);
      }
      if (type === 'numeric' || type === 'number') {
        return Number(curVal) !== Number(origVal);
      }
      return String(curVal) !== String(origVal);
    }

    function isGroupDirty(group) {
      if (!group || !group.fields) return false;
      for (var i = 0; i < group.fields.length; i++) {
        if (isFieldDirty(group, group.fields[i].key)) {
          return true;
        }
      }
      return false;
    }

    function getGroupCurrentValues(group) {
      var kind = group.kind;
      var values = {};
      if (!group.fields) return values;
      for (var i = 0; i < group.fields.length; i++) {
        var f = group.fields[i];
        var raw = (draftValues[kind] && Object.prototype.hasOwnProperty.call(draftValues[kind], f.key))
          ? draftValues[kind][f.key]
          : f.value;

        var type = String(f.type || '').toLowerCase();
        if (type === 'numeric' || type === 'number') {
          values[f.key] = (raw === '' || raw === null || raw === undefined) ? null : Number(raw);
        } else if (type === 'boolean') {
          values[f.key] = Boolean(raw);
        } else {
          values[f.key] = raw;
        }
      }
      return values;
    }

    function validateAllGroupFields(group) {
      var kind = group.kind;
      fieldErrors[kind] = {};
      var hasError = false;
      if (!group.fields) return true;
      for (var i = 0; i < group.fields.length; i++) {
        var f = group.fields[i];
        var raw = draftValues[kind] ? draftValues[kind][f.key] : f.value;
        var err = validateFieldValue(f, raw);
        if (err) {
          fieldErrors[kind][f.key] = err;
          hasError = true;
        }
      }
      return !hasError;
    }

    function selectTab(kind, focusAfterSelect) {
      if (selectedKind === kind) return;
      selectedKind = kind;

      var allTabs = tabsNavList.querySelectorAll('[role="tab"]');
      for (var i = 0; i < allTabs.length; i++) {
        var tab = allTabs[i];
        var isTarget = tab.dataset.kind === kind;
        tab.setAttribute('aria-selected', isTarget ? 'true' : 'false');
        tab.setAttribute('tabindex', isTarget ? '0' : '-1');
        if (isTarget) {
          tab.classList.add('active');
          if (focusAfterSelect) {
            tab.focus();
          }
        } else {
          tab.classList.remove('active');
        }
      }

      var allPanels = panelsContainer.children;
      for (var j = 0; j < allPanels.length; j++) {
        var panel = allPanels[j];
        if (panel.dataset.kind === kind) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', '');
        }
      }

      var g = findGroup(kind);
      if (g) {
        announceStatus('Đã chuyển sang nhóm cấu hình: ' + g.title);
      }
    }

    // Keyboard navigation for ARIA tabs (ArrowLeft, ArrowRight, Home, End)
    function handleTabKeydown(evt) {
      var tabBtns = Array.prototype.slice.call(tabsNavList.querySelectorAll('[role="tab"]'));
      var currentIndex = tabBtns.indexOf(evt.currentTarget);
      if (currentIndex === -1) return;

      var targetIndex = -1;
      switch (evt.key) {
        case 'ArrowRight':
        case 'ArrowDown':
          targetIndex = (currentIndex + 1) % tabBtns.length;
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          targetIndex = (currentIndex - 1 + tabBtns.length) % tabBtns.length;
          break;
        case 'Home':
          targetIndex = 0;
          break;
        case 'End':
          targetIndex = tabBtns.length - 1;
          break;
        case 'Enter':
        case ' ':
          evt.preventDefault();
          selectTab(evt.currentTarget.dataset.kind, true);
          return;
        default:
          return;
      }

      if (targetIndex !== -1) {
        evt.preventDefault();
        var targetTab = tabBtns[targetIndex];
        selectTab(targetTab.dataset.kind, true);
      }
    }

    // Render single field control (Task A03, A04, A08, A11)
    function renderFieldControl(group, field, isEditable) {
      var kind = group.kind;
      var fKey = field.key;
      var fieldId = 'bt-field-' + kind + '-' + fKey;
      var helpId = 'bt-help-' + kind + '-' + fKey;
      var errId = 'bt-err-' + kind + '-' + fKey;

      var currentValue = (draftValues[kind] && Object.prototype.hasOwnProperty.call(draftValues[kind], fKey))
        ? draftValues[kind][fKey]
        : field.value;

      // Handle disabled state: canonical values preserved, never empty fake values (A11)
      if (currentValue === undefined || currentValue === null) {
        currentValue = field.value !== undefined ? field.value : '';
      }

      var isModified = isFieldDirty(group, fKey);
      var errMessage = fieldErrors[kind] && fieldErrors[kind][fKey];
      var isFieldDisabled = !isEditable || isBusy;

      var fieldContainer = el('div', {
        className: 'bt-field-container col-12 col-md-6 mb-3' + (isModified ? ' is-draft-modified' : '')
      });

      // Security check (A08)
      if (SENSITIVE_KEY_REGEX.test(fKey) || SENSITIVE_KEY_REGEX.test(field.label)) {
        fieldContainer.appendChild(el('label', { className: 'form-label fw-medium', text: field.label }));
        fieldContainer.appendChild(el('div', {
          className: 'alert alert-secondary py-2 px-3 small mb-1',
          text: 'Trường thông tin bảo mật không được hiển thị hoặc chỉnh sửa qua giao diện cấu hình chung.'
        }));
        return fieldContainer;
      }

      var type = String(field.type || 'string').toLowerCase();

      if (type === 'boolean') {
        var switchWrapper = el('div', { className: 'form-check form-switch pt-2' });
        var checkboxInput = el('input', {
          type: 'checkbox',
          className: 'form-check-input bt-field-input' + (errMessage ? ' is-invalid' : ''),
          id: fieldId,
          checked: Boolean(currentValue),
          disabled: isFieldDisabled,
          'aria-describedby': helpId + (errMessage ? ' ' + errId : ''),
          onChange: function (e) {
            draftValues[kind][fKey] = e.target.checked;
            draftDirty[kind][fKey] = true;
            updateFieldState();
          }
        });

        var checkLabel = el('label', {
          className: 'form-check-label fw-medium',
          for: fieldId,
          text: field.label
        });

        if (isModified) {
          checkLabel.appendChild(el('span', {
            className: 'badge badge-soft-warning ms-2 bt-modified-badge',
            text: 'Đã sửa (Gốc: ' + (field.value ? 'Bật' : 'Tắt') + ')'
          }));
        }

        switchWrapper.appendChild(checkboxInput);
        switchWrapper.appendChild(checkLabel);
        fieldContainer.appendChild(switchWrapper);
      } else {
        var labelEl = el('label', {
          className: 'form-label fw-medium d-flex align-items-center justify-content-between mb-1',
          for: fieldId
        },
          el('span', { text: field.label })
        );

        if (isModified) {
          labelEl.appendChild(el('span', {
            className: 'badge badge-soft-warning bt-modified-badge',
            text: 'Đã sửa đổi (Gốc: ' + String(field.value) + ')'
          }));
        }
        fieldContainer.appendChild(labelEl);

        var inputEl;
        if (type === 'select') {
          inputEl = el('select', {
            className: 'form-select bt-field-input' + (errMessage ? ' is-invalid' : ''),
            id: fieldId,
            disabled: isFieldDisabled,
            'aria-describedby': helpId + (errMessage ? ' ' + errId : ''),
            onChange: function (e) {
              draftValues[kind][fKey] = e.target.value;
              draftDirty[kind][fKey] = true;
              var error = validateFieldValue(field, e.target.value);
              if (error) {
                fieldErrors[kind][fKey] = error;
              } else {
                delete fieldErrors[kind][fKey];
              }
              updateFieldState();
            }
          });

          var opts = Array.isArray(field.options) ? field.options : [];
          for (var o = 0; o < opts.length; o++) {
            var optData = opts[o];
            var optEl = el('option', {
              value: String(optData.value),
              text: optData.label || String(optData.value),
              selected: String(optData.value) === String(currentValue)
            });
            inputEl.appendChild(optEl);
          }
          fieldContainer.appendChild(inputEl);
        } else {
          // numeric / number / string / text
          var isNumeric = type === 'numeric' || type === 'number';
          var inputAttrs: Record<string, any> = {
            type: isNumeric ? 'number' : 'text',
            className: 'form-control bt-field-input' + (errMessage ? ' is-invalid' : ''),
            id: fieldId,
            value: currentValue,
            disabled: isFieldDisabled,
            'aria-describedby': helpId + (errMessage ? ' ' + errId : '')
          };
          if (isNumeric) {
            if (typeof field.min === 'number') inputAttrs.min = field.min;
            if (typeof field.max === 'number') inputAttrs.max = field.max;
            if (typeof field.step === 'number') inputAttrs.step = field.step;
          }

          inputAttrs.onInput = function (e) {
            draftValues[kind][fKey] = e.target.value;
            draftDirty[kind][fKey] = true;
            var error = validateFieldValue(field, e.target.value);
            if (error) {
              fieldErrors[kind][fKey] = error;
            } else {
              delete fieldErrors[kind][fKey];
            }
            updateFieldState();
          };

          inputEl = el('input', inputAttrs);
          fieldContainer.appendChild(inputEl);
        }
      }

      // Help text
      if (field.help) {
        fieldContainer.appendChild(el('div', {
          id: helpId,
          className: 'form-text text-muted small mt-1',
          text: field.help
        }));
      }

      // Validation feedback
      var invalidFeedback = el('div', {
        id: errId,
        className: 'invalid-feedback small mt-1',
        role: 'alert',
        text: errMessage || ''
      });
      if (!errMessage) {
        invalidFeedback.setAttribute('hidden', '');
      }
      fieldContainer.appendChild(invalidFeedback);

      function updateFieldState() {
        var panelEl = panelsContainer.querySelector('[data-kind="' + kind + '"]');
        if (panelEl) {
          renderPanel(group, panelEl);
        }
        updateTabBadges();
      }

      return fieldContainer;
    }

    // Render group panel (Tasks A02, A03, A04, A05, A06, A07, A11)
    function renderPanel(group, panelEl) {
      panelEl.textContent = '';
      var kind = group.kind;
      var editable = isGroupEditable(group);
      var dirty = isGroupDirty(group);

      // Card Header: Group Overview & Status
      var cardHeader = el('div', { className: 'card-header bt-panel-header d-flex flex-wrap align-items-center justify-content-between gap-2' },
        el('div', { className: 'bt-group-title-wrap' },
          el('h3', { className: 'card-title h5 mb-1', text: group.title || kind }),
          el('p', { className: 'text-muted small mb-0', text: group.description || 'Không có mô tả chi tiết.' })
        ),
        el('div', { className: 'bt-group-badges d-flex align-items-center gap-2 flex-wrap' },
          el('span', {
            className: 'badge ' + getApplyModeBadgeClass(group.applyMode),
            text: getApplyModeLabelVi(group.applyMode)
          }),
          el('span', {
            className: 'badge ' + getStatusBadgeClass(group.status),
            text: getStatusLabelVi(group.status)
          }),
          el('span', {
            className: 'badge badge-soft-secondary bt-revision-badge',
            text: 'Phiên bản máy chủ: r' + (group.revision !== undefined ? group.revision : '-')
          })
        )
      );
      panelEl.appendChild(cardHeader);

      var cardBody = el('div', { className: 'card-body bt-panel-body' });

      // Canonical revision & Hash display (Task A04)
      var metaBanner = el('div', { className: 'bt-meta-bar p-2 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2 small bg-light rounded border' },
        el('div', { className: 'bt-meta-info d-flex align-items-center gap-3' },
          el('span', { text: 'Phiên bản chính thức: ' },
            el('strong', { className: 'text-dark', text: 'r' + (group.revision !== undefined ? group.revision : '0') })
          ),
          el('span', { text: 'Mã băm dữ liệu (Hash): ' },
            el('code', { className: 'bt-hash-code text-monospace', text: group.hash || 'chưa tạo mã' })
          )
        ),
        el('div', { className: 'bt-sync-tag' },
          dirty
            ? el('span', { className: 'badge badge-soft-warning', text: 'Bản nháp chưa lưu' })
            : el('span', { className: 'badge badge-soft-success', text: 'Đồng bộ với máy chủ' })
        )
      );
      cardBody.appendChild(metaBanner);

      // Explanatory Alerts for Apply Modes (Task A07)
      if (group.applyMode === 'Restart') {
        cardBody.appendChild(el('div', {
          className: 'alert alert-warning bt-mode-alert mb-3',
          role: 'alert'
        },
          el('strong', { text: 'Chế độ Khởi động lại (Restart): ' }),
          el('span', { text: 'Nhóm cấu hình này yêu cầu khởi động lại tiến trình hệ thống để thay đổi có hiệu lực. Việc chỉnh sửa trực tiếp qua giao diện bị vô hiệu hóa để bảo đảm an toàn vận hành.' })
        ));
      } else if (group.applyMode === 'Planned' || String(group.status).toLowerCase() === 'planned') {
        cardBody.appendChild(el('div', {
          className: 'alert alert-secondary bt-mode-alert mb-3',
          role: 'alert'
        },
          el('strong', { text: 'Trạng thái Dự kiến (Planned): ' }),
          el('span', { text: 'Nhóm cấu hình này đang ở giai đoạn quy hoạch kiến trúc và chưa hoạt động trên môi trường sản xuất. Các điều khiển chỉnh sửa ở chế độ chỉ đọc.' })
        ));
      } else if (group.applyMode === 'NextOperation') {
        cardBody.appendChild(el('div', {
          className: 'alert alert-info bt-mode-alert mb-3 small py-2',
          role: 'note'
        },
          el('strong', { text: 'Chế độ Tác vụ kế tiếp (NextOperation): ' }),
          el('span', { text: 'Các thay đổi được áp dụng sẽ có hiệu lực trong chu kỳ xử lý dữ liệu tiếp theo.' })
        ));
      } else if (group.applyMode === 'Runtime') {
        cardBody.appendChild(el('div', {
          className: 'alert alert-success bt-mode-alert mb-3 small py-2',
          role: 'note'
        },
          el('strong', { text: 'Chế độ Thời gian thực (Runtime): ' }),
          el('span', { text: 'Cấu hình được áp dụng trực tiếp và có hiệu lực ngay lập tức trong luồng phân tích đang chạy.' })
        ));
      }

      // Unsaved Draft Banner with Discard button (Task A04)
      if (dirty) {
        var draftNotice = el('div', {
          className: 'alert alert-warning bt-draft-notice d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3',
          role: 'status'
        },
          el('div', { className: 'd-flex align-items-center gap-2' },
            el('span', { className: 'bt-notice-icon', 'aria-hidden': 'true', text: '⚠️' }),
            el('span', { text: 'Bản nháp cục bộ — Đang có thay đổi chưa được gửi hoặc áp dụng lên máy chủ.' })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-outline-secondary bt-discard-btn',
            disabled: isBusy,
            text: 'Hủy thay đổi nháp',
            onClick: function () {
              // Discard draft values back to server canonical values
              if (group.fields) {
                for (var i = 0; i < group.fields.length; i++) {
                  var f = group.fields[i];
                  draftValues[kind][f.key] = f.value;
                  draftDirty[kind][f.key] = false;
                  if (fieldErrors[kind]) delete fieldErrors[kind][f.key];
                }
              }
              renderPanel(group, panelEl);
              updateTabBadges();
              announceStatus('Đã hủy các thay đổi nháp của nhóm: ' + group.title);
            }
          })
        );
        cardBody.appendChild(draftNotice);
      }

      // Fields Grid (Tasks A03, A08, A11)
      var fieldsWrapper = el('div', { className: 'bt-fields-grid row g-3 mb-4' });
      if (Array.isArray(group.fields) && group.fields.length > 0) {
        for (var fIdx = 0; fIdx < group.fields.length; fIdx++) {
          var fieldNode = renderFieldControl(group, group.fields[fIdx], editable);
          fieldsWrapper.appendChild(fieldNode);
        }
      } else {
        fieldsWrapper.appendChild(el('div', {
          className: 'col-12 text-muted small p-3 bg-light rounded text-center',
          text: 'Nhóm cấu hình này không có tham số khả dụng.'
        }));
      }
      cardBody.appendChild(fieldsWrapper);

      // Action Bar: Separate Draft, Validate, Publish (Task A05 - No pretend success)
      var actionBar = el('div', { className: 'bt-actions-bar d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 border-top' });

      var leftActionInfo = el('div', { className: 'text-muted small bt-action-info' },
        editable
          ? el('span', { text: 'Kiểm tra kỹ trước khi áp dụng cấu hình vào môi trường hoạt động.' })
          : el('span', { className: 'text-warning', text: 'Thao tác cấu hình bị vô hiệu hóa đối với chế độ này.' })
      );

      var rightActionButtons = el('div', { className: 'd-flex align-items-center gap-2 flex-wrap' });

      // 1. Save Draft Button (A05)
      var saveDraftBtn = el('button', {
        type: 'button',
        className: 'btn btn-outline-primary bt-btn-draft',
        disabled: !editable || isBusy,
        text: 'Lưu bản nháp',
        onClick: function () {
          if (!editable || isBusy) return;
          var vals = getGroupCurrentValues(group);
          // Callback exact signature: onDraft(kind, { expectedRevision, values })
          onDraft(kind, {
            expectedRevision: group.revision,
            values: vals
          });
          announceStatus('Đã gửi yêu cầu lưu bản nháp: ' + group.title);
        }
      });

      // 2. Validate Button (A05)
      var validateBtn = el('button', {
        type: 'button',
        className: 'btn btn-outline-info bt-btn-validate',
        disabled: !editable || isBusy,
        text: 'Kiểm tra hợp lệ',
        onClick: function () {
          if (!editable || isBusy) return;
          var isValid = validateAllGroupFields(group);
          renderPanel(group, panelEl);
          if (!isValid) {
            announceStatus('Có trường dữ liệu không hợp lệ. Vui lòng kiểm tra lại.');
            return;
          }
          var vals = getGroupCurrentValues(group);
          // Callback exact signature: onValidate(kind, { values })
          onValidate(kind, {
            values: vals
          });
          announceStatus('Đã gửi yêu cầu kiểm tra tính hợp lệ.');
        }
      });

      // 3. Publish Button (A05)
      var publishBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary bt-btn-publish',
        disabled: !editable || isBusy,
        text: 'Áp dụng cấu hình',
        onClick: function () {
          if (!editable || isBusy) return;
          var isValid = validateAllGroupFields(group);
          if (!isValid) {
            renderPanel(group, panelEl);
            // Focus first invalid element
            var firstInvalid = panelEl.querySelector('.is-invalid');
            if (firstInvalid) firstInvalid.focus();
            announceStatus('Cấu hình chứa lỗi. Vui lòng sửa các lỗi hiển thị trước khi áp dụng.');
            return;
          }
          var vals = getGroupCurrentValues(group);
          // Callback exact signature: onPublish(kind, { expectedRevision, values })
          onPublish(kind, {
            expectedRevision: group.revision,
            values: vals
          });
          announceStatus('Đã gửi yêu cầu áp dụng cấu hình: ' + group.title);
        }
      });

      rightActionButtons.appendChild(saveDraftBtn);
      rightActionButtons.appendChild(validateBtn);
      rightActionButtons.appendChild(publishBtn);

      actionBar.appendChild(leftActionInfo);
      actionBar.appendChild(rightActionButtons);
      cardBody.appendChild(actionBar);

      panelEl.appendChild(cardBody);

      // Card Footer: Revision History & Rollback Selector (Task A06, A07)
      var historySection = renderHistorySection(group);
      panelEl.appendChild(historySection);
    }

    // Render Revision History Table and Rollback Controls (Task A06, A07)
    function renderHistorySection(group) {
      var kind = group.kind;
      var editable = isGroupEditable(group);
      var currentRev = group.revision;

      var footerEl = el('div', { className: 'card-footer bt-panel-footer bg-transparent pt-4 pb-3' });

      var historyHeader = el('div', { className: 'd-flex align-items-center justify-content-between mb-3' },
        el('h4', { className: 'h6 mb-0 text-dark fw-bold', text: 'Lịch sử phiên bản & Khôi phục (Rollback)' }),
        el('span', { className: 'badge badge-soft-secondary', text: 'Nhóm: ' + kind })
      );
      footerEl.appendChild(historyHeader);

      var historyList = Array.isArray(group.history) ? group.history : [];

      if (historyList.length > 0) {
        var tableContainer = el('div', { className: 'table-responsive bt-history-table-wrapper mb-3' });
        var table = el('table', { className: 'table table-sm table-bordered table-hover align-middle mb-0' });

        var thead = el('thead', { className: 'table-light' },
          el('tr', {},
            el('th', { scope: 'col', text: 'Phiên bản' }),
            el('th', { scope: 'col', text: 'Thời điểm tạo (UTC)' }),
            el('th', { scope: 'col', text: 'Người thực hiện' }),
            el('th', { scope: 'col', text: 'Trạng thái' })
          )
        );
        table.appendChild(thead);

        var tbody = el('tbody', {});
        for (var h = 0; h < historyList.length; h++) {
          var item = historyList[h];
          var isCurrent = String(item.revision) === String(currentRev);
          var row = el('tr', { className: isCurrent ? 'table-active fw-medium' : '' },
            el('td', {},
              el('code', { className: 'fw-bold', text: 'r' + item.revision }),
              isCurrent ? el('span', { className: 'badge badge-soft-success ms-2', text: 'Hiện tại' }) : null
            ),
            el('td', { text: formatUtcDate(item.createdUtc) }),
            el('td', { text: item.actor || 'Hệ thống' }),
            el('td', {},
              el('span', { className: 'badge ' + getStatusBadgeClass(item.state), text: item.state || 'Đã lưu' })
            )
          );
          tbody.appendChild(row);
        }
        table.appendChild(tbody);
        tableContainer.appendChild(table);
        footerEl.appendChild(tableContainer);
      } else {
        footerEl.appendChild(el('div', {
          className: 'alert alert-light border text-muted small py-2 mb-3',
          text: 'Chưa có bản ghi lịch sử phiên bản nào cho nhóm cấu hình này.'
        }));
      }

      // Rollback Controls (Task A06, A07)
      // Only historic revisions supplied in group.history excluding current revision
      var historicRevisions = [];
      for (var i = 0; i < historyList.length; i++) {
        var hist = historyList[i];
        if (String(hist.revision) !== String(currentRev)) {
          historicRevisions.push(hist);
        }
      }

      var rollbackBox = el('div', {
        className: 'bt-rollback-box p-3 bg-light rounded border d-flex flex-wrap align-items-center justify-content-between gap-3'
      });

      var rollbackLeft = el('div', { className: 'bt-rollback-select-wrap d-flex align-items-center gap-2 flex-grow-1' },
        el('label', { className: 'form-label mb-0 small fw-medium text-nowrap', text: 'Chọn phiên bản:' })
      );

      var hasCandidates = historicRevisions.length > 0 && editable && !isBusy;
      var rollbackSelect = el('select', {
        className: 'form-select form-select-sm bt-rollback-select',
        'aria-label': 'Chọn phiên bản lịch sử để khôi phục',
        disabled: !hasCandidates,
        onChange: function (e) {
          rollbackSelections[kind] = e.target.value;
          rollbackBtn.disabled = !e.target.value || isBusy || !editable;
        }
      });

      rollbackSelect.appendChild(el('option', {
        value: '',
        text: historicRevisions.length > 0
          ? '-- Chọn phiên bản lịch sử để khôi phục --'
          : '-- Không có phiên bản lịch sử khả dụng --'
      }));

      for (var r = 0; r < historicRevisions.length; r++) {
        var revItem = historicRevisions[r];
        var optText = 'Phiên bản r' + revItem.revision +
          ' (' + (revItem.state || 'Đã lưu') + ') - ' +
          (revItem.actor || 'Hệ thống') +
          ' [' + formatUtcDate(revItem.createdUtc) + ']';

        rollbackSelect.appendChild(el('option', {
          value: String(revItem.revision),
          text: optText,
          selected: String(rollbackSelections[kind]) === String(revItem.revision)
        }));
      }
      rollbackLeft.appendChild(rollbackSelect);

      var rollbackBtn = el('button', {
        type: 'button',
        className: 'btn btn-sm btn-outline-danger bt-rollback-btn d-inline-flex align-items-center gap-1',
        disabled: !rollbackSelections[kind] || !editable || isBusy,
        text: 'Khôi phục phiên bản',
        onClick: function () {
          var targetRev = rollbackSelections[kind];
          if (!targetRev || !editable || isBusy) return;

          // Target revision matching type
          var typedTarget = (typeof currentRev === 'number') ? Number(targetRev) : targetRev;

          // Exact signature: onRollback(kind, { expectedRevision, targetRevision })
          onRollback(kind, {
            expectedRevision: currentRev,
            targetRevision: typedTarget
          });
          announceStatus('Đã gửi yêu cầu khôi phục cấu hình về phiên bản r' + targetRev);
        }
      });

      if (!editable) {
        rollbackBox.appendChild(el('div', {
          className: 'text-muted small w-100 mb-1',
          text: 'Khôi phục phiên bản bị vô hiệu hóa khi cấu hình ở chế độ Khởi động lại hoặc trạng thái Dự kiến.'
        }));
      }

      rollbackBox.appendChild(rollbackLeft);
      rollbackBox.appendChild(rollbackBtn);
      footerEl.appendChild(rollbackBox);

      return footerEl;
    }

    function updateTabBadges() {
      if (!model || !Array.isArray(model.groups)) return;
      for (var i = 0; i < model.groups.length; i++) {
        var g = model.groups[i];
        var tabBtn = tabsNavList.querySelector('[data-kind="' + g.kind + '"]');
        if (!tabBtn) continue;

        var dot = tabBtn.querySelector('.bt-tab-draft-dot');
        var dirty = isGroupDirty(g);
        if (dirty) {
          if (!dot) {
            dot = el('span', {
              className: 'badge badge-soft-warning ms-1 bt-tab-draft-dot',
              text: 'Nháp'
            });
            tabBtn.appendChild(dot);
          }
        } else if (dot) {
          dot.remove();
        }
      }
    }

    function renderTabs() {
      tabsNavList.textContent = '';
      panelsContainer.textContent = '';

      var groups = Array.isArray(model.groups) ? model.groups : [];

      if (groups.length === 0) {
        panelsContainer.appendChild(el('div', {
          className: 'card p-4 text-center text-muted bt-empty-state'
        },
          el('h4', { className: 'h5 text-dark', text: 'Chưa có nhóm cấu hình nào' }),
          el('p', { className: 'mb-0 small', text: 'Máy chủ chưa cung cấp danh sách nhóm cấu hình hợp lệ.' })
        ));
        return;
      }

      // Determine initial active tab
      var activeKind = selectedKind;
      var exists = false;
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].kind === activeKind) {
          exists = true;
          break;
        }
      }
      if (!exists) {
        activeKind = groups[0].kind;
        selectedKind = activeKind;
      }

      for (var gIdx = 0; gIdx < groups.length; gIdx++) {
        var group = groups[gIdx];
        var kind = group.kind;
        initGroupDraft(group);

        var isSelected = kind === activeKind;

        // Tab button (Task A02)
        var tabBtn = el('button', {
          type: 'button',
          role: 'tab',
          className: 'nav-link bt-tab-btn' + (isSelected ? ' active' : ''),
          id: 'bt-tab-' + kind,
          'aria-controls': 'bt-panel-' + kind,
          'aria-selected': isSelected ? 'true' : 'false',
          tabindex: isSelected ? '0' : '-1',
          'data-kind': kind,
          onClick: (function (k) {
            return function () {
              selectTab(k, false);
            };
          })(kind),
          onKeydown: handleTabKeydown
        },
          el('span', { className: 'bt-tab-title fw-medium', text: group.title || kind }),
          el('span', {
            className: 'badge ms-2 ' + getApplyModeBadgeClass(group.applyMode),
            text: group.applyMode || 'Mặc định'
          })
        );

        if (isGroupDirty(group)) {
          tabBtn.appendChild(el('span', {
            className: 'badge badge-soft-warning ms-1 bt-tab-draft-dot',
            text: 'Nháp'
          }));
        }
        tabsNavList.appendChild(tabBtn);

        // Panel (Task A02, A10, A11)
        var panelEl = el('div', {
          role: 'tabpanel',
          id: 'bt-panel-' + kind,
          className: 'card bt-panel mb-4',
          'aria-labelledby': 'bt-tab-' + kind,
          tabindex: '0',
          'data-kind': kind,
          hidden: !isSelected
        });

        renderPanel(group, panelEl);
        panelsContainer.appendChild(panelEl);
      }
    }

    // --- Public API Methods ---

    /**
     * update(newModel): Updates canonical model from server
     */
    function update(newModel) {
      if (disposed) return;
      newModel = newModel || {};
      draftValues = {}; draftDirty = {}; fieldErrors = {}; rollbackSelections = {};
      model = {
        groups: Array.isArray(newModel.groups) ? newModel.groups : [],
        selectedKind: newModel.selectedKind || null
      };

      if (model.selectedKind) {
        selectedKind = model.selectedKind;
      }

      renderTabs();
    }

    /**
     * setBusy(bool): Toggles busy overlay and disabled states
     */
    function setBusy(bool) {
      if (disposed) return;
      isBusy = Boolean(bool);

      rootElement.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      busyBanner.hidden = !isBusy;
      reloadBtn.disabled = isBusy;
      retryButton.disabled = isBusy;

      // Update all interactive controls
      var inputs = panelsContainer.querySelectorAll('input, select, textarea, button');
      for (var i = 0; i < inputs.length; i++) {
        var ctrl = inputs[i];
        if (isBusy) {
          ctrl.disabled = true;
        } else {
          var panel = ctrl.closest('[role="tabpanel"]');
          if (panel) {
            var g = findGroup(panel.dataset.kind);
            var editable = isGroupEditable(g);
            if (!editable) {
              ctrl.disabled = true;
            } else if (ctrl.classList.contains('bt-rollback-btn')) {
              ctrl.disabled = !rollbackSelections[g.kind];
            } else {
              ctrl.disabled = false;
            }
          }
        }
      }

      if (isBusy) {
        announceStatus('Hệ thống đang xử lý dữ liệu...');
      }
    }

    /**
     * setError(message): Displays error message with retry button
     */
    function setError(message) {
      if (disposed) return;
      currentErrorMessage = message;
      if (message) {
        errorMessageSpan.textContent = String(message);
        errorBanner.removeAttribute('hidden');
        announceStatus('Đã xảy ra lỗi: ' + message);
      } else {
        errorMessageSpan.textContent = '';
        errorBanner.setAttribute('hidden', '');
      }
    }

    /**
     * dispose(): Clean up listeners, timers, DOM references
     */
    function dispose() {
      if (disposed) return;
      disposed = true;

      // Detach listeners from tabs
      var allTabs = tabsNavList.querySelectorAll('[role="tab"]');
      for (var i = 0; i < allTabs.length; i++) {
        allTabs[i].removeEventListener('keydown', handleTabKeydown);
      }

      // Clear DOM
      rootElement.textContent = '';
      model = { groups: [] };
      draftValues = {};
      draftDirty = {};
      fieldErrors = {};
      rollbackSelections = {};
    }

    return {
      element: rootElement,
      update: update,
      setBusy: setBusy,
      setError: setError,
      dispose: dispose
    };
  }

  // Expose global window.SystemConfigView
  global.SystemConfigView = {
    create: create
  };

})(typeof window !== 'undefined' ? window : this);
