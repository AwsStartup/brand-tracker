/* Web Product unified upgrade-plan modal: plan selector, coupon quote, payment method & order checkout. */
async function reviewPurchase(initialPlan: any, catalog?: any) {
  clearTimeout(checkoutTimer);
  const selection = ++checkoutRequest, owner = accountState?.user?.id || null;
  checkoutOrder = null;

  const rawList: any[] = Array.isArray(catalog?.plans) && catalog.plans.length ? catalog.plans : [initialPlan];
  const paidPlans = rawList.filter((x: any) => x && x.id && x.id !== 'free');
  const reservedPlanId = catalog?.reservedPlanId || subscriptionState?.reservedPlanId || null;
  const checkoutEnabled = catalog ? Boolean(catalog.checkoutEnabled) : true;
  const freeCouponCheckoutEnabled = catalog ? Boolean(catalog.freeCouponCheckoutEnabled ?? catalog.checkoutEnabled) : true;
  const sepayReady = catalog ? Boolean(catalog.sepayEnabled) : true;
  const vnpayReady = catalog ? Boolean(catalog.vnpayEnabled) : false;

  let selectedPlan: any = paidPlans.find((x: any) => x.id === initialPlan?.id) || initialPlan;
  let paymentMethod: 'sepay' | 'vnpay' = sepayReady ? 'sepay' : (vnpayReady ? 'vnpay' : 'sepay');
  let code = '', quote: any = null, version = 0, checking = false, submitting = false;
  let message = '';

  const isSignedIn = () => Boolean(accountState?.user);
  const isActive = () => selection === checkoutRequest && (accountState?.user?.id || null) === owner;

  function closeModal() {
    if (!isActive()) return;
    checkoutRequest++;
    window.BrandTrackerAccountUi.publish({ quote: null, checkout: null });
  }

  function buildPlanChoices() {
    return paidPlans.map((p: any) => {
      const isBiz = p.planTier === 'Business' || (p.includedSeats || 1) > 1;
      const incSeats = p.includedSeats || 1;
      const lockedByOther = Boolean(reservedPlanId && reservedPlanId !== p.id);
      return {
        id: p.id,
        name: p.name,
        priceText: money(p.priceVnd),
        priceVnd: p.priceVnd,
        durationDays: p.durationDays,
        searchLimit: p.searchLimit,
        isBusiness: isBiz,
        includedSeats: incSeats,
        maxSeats: p.maxSeats || incSeats,
        extraSeatPriceVnd: p.extraSeatPriceVnd || 0,
        recommended: Boolean(p.recommended),
        description: p.description || '',
        selected: p.id === selectedPlan.id,
        disabled: lockedByOther,
        badge: isBiz ? 'Đội ngũ' : p.recommended ? 'Phổ biến' : `${p.durationDays} ngày`,
        subtitle: `${p.searchLimit} lượt / ${p.durationDays} ngày · ${isBiz ? `${incSeats} thành viên` : '1 thành viên'}`,
      };
    });
  }

  function buildTotals() {
    if (!isSignedIn()) {
      return {
        list: 'Giá gốc: ' + money(selectedPlan.priceVnd),
        discount: 'Đăng nhập để áp dụng mã giảm giá / coupon.',
        amount: 'Cần thanh toán: ' + money(selectedPlan.priceVnd),
        listValue: money(selectedPlan.priceVnd),
        discountLabel: 'Mã ưu đãi',
        discountValue: '—',
        amountValue: money(selectedPlan.priceVnd),
      };
    }
    if (!quote) return null;
    return {
      list: 'Giá gốc: ' + money(quote.listPriceVnd),
      discount: quote.discountCode ? `Ưu đãi ${quote.discountCode}: −${money(quote.discountVnd)}` : 'Chưa áp dụng ưu đãi.',
      amount: 'Cần thanh toán: ' + money(quote.amountVnd),
      listValue: money(quote.listPriceVnd),
      discountLabel: quote.discountCode ? `Ưu đãi (${quote.discountCode})` : 'Ưu đãi',
      discountValue: quote.discountCode ? `−${money(quote.discountVnd)}` : '0 đ',
      amountValue: money(quote.amountVnd),
    };
  }

  function buildConfirmAction() {
    if (!isSignedIn()) {
      return {
        title: 'Đăng nhập để thanh toán',
        disabled: false,
        run: () => {
          closeModal();
          showPage('sign-in');
        },
      };
    }
    const isFreeOrder = Boolean(quote && quote.amountVnd === 0);
    const canConfirm = isFreeOrder ? freeCouponCheckoutEnabled : checkoutEnabled;
    if (!canConfirm) {
      return {
        title: 'Cổng thanh toán chưa kích hoạt',
        disabled: true,
        run: () => {},
      };
    }
    const useVnPay = !isFreeOrder && paymentMethod === 'vnpay' && vnpayReady;
    return {
      title: isFreeOrder ? 'Kích hoạt gói miễn phí (0 đ)' : (useVnPay ? 'Thanh toán qua VNPay →' : 'Tạo đơn chuyển khoản'),
      disabled: !quote || submitting || checking,
      run: () => perform(confirmOrder),
    };
  }

  function renderDraft() {
    if (!isActive()) return;
    const isBiz = selectedPlan.planTier === 'Business' || (selectedPlan.includedSeats || 1) > 1;
    const incSeats = selectedPlan.includedSeats || 1;
    const maxSeats = selectedPlan.maxSeats || incSeats;
    const extraPrice = selectedPlan.extraSeatPriceVnd || 0;
    window.BrandTrackerAccountUi.publish({
      checkout: null,
      quote: {
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        title: 'Nâng cấp gói dịch vụ',
        subtitle: `${selectedPlan.name} · ${selectedPlan.searchLimit} lượt / ${selectedPlan.durationDays} ngày`,
        description: `${selectedPlan.searchLimit} lượt / ${selectedPlan.durationDays} ngày. Mã ưu đãi không làm giảm hạn mức.`,
        perks: [
          { label: `${selectedPlan.searchLimit} lượt phân tích / ${selectedPlan.durationDays} ngày`, included: true },
          {
            label: isBiz
              ? `${incSeats} thành viên${maxSeats > incSeats ? ` (mở rộng tối đa ${maxSeats} ghế${extraPrice > 0 ? ` · +${money(extraPrice)}/ghế` : ''})` : ''}`
              : '1 tài khoản cá nhân',
            included: true,
          },
          { label: 'Bảng công việc & Lọc thương hiệu', included: true },
          { label: 'Phân quyền nhóm (RBAC) theo khu vực', included: isBiz },
        ],
        plans: buildPlanChoices(),
        isSignedIn: isSignedIn(),
        checkoutEnabled,
        isFreeOrder: Boolean(quote && quote.amountVnd === 0),
        sepayReady,
        vnpayReady,
        paymentMethod,
        code,
        message,
        checking,
        submitting,
        totals: buildTotals(),
        selectPlan(nextPlanId: string) {
          if (submitting || nextPlanId === selectedPlan.id) return;
          const found = paidPlans.find((x: any) => x.id === nextPlanId);
          if (!found) return;
          if (reservedPlanId && reservedPlanId !== found.id) return;
          selectedPlan = found;
          version++;
          quote = null;
          message = '';
          if (isSignedIn()) void refreshQuote();
          else renderDraft();
        },
        selectPaymentMethod(nextMethod: 'sepay' | 'vnpay') {
          if (submitting) return;
          if (nextMethod === 'vnpay' && !vnpayReady) return;
          if (nextMethod === 'sepay' && !sepayReady && vnpayReady) return;
          paymentMethod = nextMethod;
          renderDraft();
        },
        change(next: string) {
          code = next;
          version++;
          quote = null;
          checking = false;
          message = 'Bấm Áp dụng để kiểm tra mã mới. Để trống nếu không dùng ưu đãi.';
          renderDraft();
        },
        refresh: refreshQuote,
        close: closeModal,
        confirm: buildConfirmAction(),
      },
    });
  }

  async function refreshQuote() {
    if (!isActive()) return;
    if (!isSignedIn()) {
      renderDraft();
      return;
    }
    const request = ++version;
    const planId = selectedPlan.id;
    quote = null;
    checking = true;
    message = 'Đang kiểm tra giá…';
    renderDraft();
    try {
      const result = await api('/api/billing/quote', 'POST', { planId, discountCode: code });
      if (request === version && isActive()) {
        quote = result;
        message = result?.discountCode ? `Đã áp dụng mã ${result.discountCode} (−${money(result.discountVnd)}).` : '';
      }
    } catch (error: any) {
      if (request === version && isActive()) message = error.message;
    } finally {
      if (request === version && isActive()) {
        checking = false;
        renderDraft();
      }
    }
  }

  async function confirmOrder() {
    if (!isActive() || submitting) return;
    if (!isSignedIn()) {
      closeModal();
      showPage('sign-in');
      return;
    }
    const isFreeOrder = Boolean(quote && quote.amountVnd === 0);
    const canConfirm = isFreeOrder ? freeCouponCheckoutEnabled : checkoutEnabled;
    if (!canConfirm) throw Error('Cổng thanh toán chưa được quản trị viên kích hoạt.');
    if (!quote) throw Error('Hãy kiểm tra lại giá trước khi tạo đơn.');
    submitting = true;
    renderDraft();
    try {
      const data = await api('/api/billing/orders', 'POST', { planId: selectedPlan.id, discountCode: quote.discountCode });
      if (!isActive()) return;
      if (data?.order?.state !== 'Paid' && paymentMethod === 'vnpay' && vnpayReady && data?.order?.id) {
        try {
          const vp = await api('/api/billing/orders/' + data.order.id + '/vnpay', 'POST', {});
          if (vp?.paymentUrl) {
            location.assign(vp.paymentUrl);
            return;
          }
        } catch {
          // Fallback to checkout modal showing both VietQR and retry VNPay button
        }
      }
      renderCheckout(data);
      await refreshAccount();
      if (data?.order?.state === 'Paid') {
        await Promise.allSettled([loadPlans(), loadMyOrders()]);
      }
    } finally {
      submitting = false;
      renderDraft();
    }
  }

  if (isSignedIn()) {
    await refreshQuote();
  } else {
    renderDraft();
  }
}
