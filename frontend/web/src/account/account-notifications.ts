/* Web Product account email notification preferences & history API adapter. */
(() => {
  const statuses: Record<string, string> = {
    Pending: 'Chờ gửi',
    Sending: 'Đang gửi',
    Sent: 'SMTP đã nhận',
    Failed: 'Gửi thất bại',
    Unknown: 'Chưa xác định đã gửi',
    Cancelled: 'Đã hủy',
    Expired: 'Hết hạn',
  };

  window.BrandTrackerAccountNotifications = {
    preferences: () => api('/api/account/notifications'),
    requestCode: () => api('/api/account/notifications/verify/request', 'POST', {}),
    verifyCode: (code: string) => api('/api/account/notifications/verify', 'POST', { code }),
    save: (choices: Record<string, any>) => api('/api/account/notifications', 'PUT', choices),
    history: async () =>
      (await api('/api/account/notifications/history')).map((n: any) => ({
        id: n.id,
        subject: n.subject,
        detail: `${statuses[n.state] || n.state} · ${businessDate(n.createdUtc)}${n.errorCode ? ' · ' + n.errorCode : ''}`,
      })),
  };
})();
