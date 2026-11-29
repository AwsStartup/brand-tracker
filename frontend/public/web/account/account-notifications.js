(() => {
  const statuses = {
    Pending: "Chờ gửi",
    Sending: "Đang gửi",
    Sent: "SMTP đã nhận",
    Failed: "Gửi thất bại",
    Unknown: "Chưa xác định đã gửi",
    Cancelled: "Đã hủy",
    Expired: "Hết hạn"
  };
  window.BrandTrackerAccountNotifications = {
    preferences: () => api("/api/account/notifications"),
    requestCode: () => api("/api/account/notifications/verify/request", "POST", {}),
    verifyCode: (code) => api("/api/account/notifications/verify", "POST", { code }),
    save: (choices) => api("/api/account/notifications", "PUT", choices),
    history: async () => (await api("/api/account/notifications/history")).map((n) => ({
      id: n.id,
      subject: n.subject,
      detail: `${statuses[n.state] || n.state} · ${businessDate(n.createdUtc)}${n.errorCode ? " · " + n.errorCode : ""}`
    }))
  };
})();
