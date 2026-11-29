(() => {
  const windows = {
    all: 'Mọi thời điểm',
    today: 'Hôm nay',
    'this-week': 'Tuần này',
    'last-7-days': '7 ngày qua',
    'last-30-days': '30 ngày qua',
    'last-6-months': '6 tháng qua',
    'last-year': '1 năm qua',
  };
  const ordering = { relevance: 'Liên quan', recent: 'Mới nhất', views: 'Nhiều lượt xem nhất', comments: 'Nhiều bình luận nhất' };

  function field(id: string, label: string, options: Record<string, string>, value: string) {
    const wrapper = el('label', null, 'd-grid gap-1 min-w-0');
    const select = el('select') as HTMLSelectElement;
    select.id = id;
    select.className = 'form-select form-select-sm form-select-solid';
    for (const [key, text] of Object.entries(options)) select.append(new Option(text, key));
    select.value = value;
    wrapper.append(el('span', label, 'fw-semibold'), select);
    return { wrapper, select };
  }

  window.CollectionSearchOptions = {
    create(prefix: string, saved?: { publishedWindow?: string; newestFirst?: boolean; engagementPriority?: string }) {
      const host = el('div', null, 'bt-collection-date-options');
      const date = field(prefix + '-published-window', 'Ngày đăng', windows, saved?.publishedWindow || 'all');
      const order = field(prefix + '-result-order', 'Ưu tiên tải', ordering, saved?.engagementPriority || (saved?.newestFirst ? 'recent' : 'relevance'));
      host.append(date.wrapper, order.wrapper);
      return {
        host,
        values: () => ({
          publishedWindow: date.select.value === 'all' ? null : date.select.value,
          newestFirst: order.select.value === 'recent',
          engagementPriority: ['views', 'comments'].includes(order.select.value) ? order.select.value : null,
        }),
      };
    },
    label: (window: string) => windows[window] || '',
    priorityLabel: (priority: string) => ordering[priority] || '',
    postChoices: (max = 5) => Array.from({ length: max }, (_, i) => [i + 1, `Tối đa ${i + 1} bài`]),
  };
})();
