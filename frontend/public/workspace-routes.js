/* One navigation home for each workflow; legacy page names remain data-module contracts. */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrandTrackerRoutes = api;
})(typeof window === 'undefined' ? null : window, () => {
  'use strict';
  const definitions = {
    brands: ['crm', 'brands', 'Thương hiệu', 'brands', 'brands'],
    crm: ['crm', 'cases', 'Vấn đề & hành động', 'cases', 'cases'],
    research: ['research', 'collection', 'Theo dõi thương hiệu', 'monitor'],
    collect: ['explore', 'collection', 'Thu thập phản hồi', 'collect'],
    collected: ['problems', 'collection', 'Kết quả thu thập', 'collected'],
    sources: ['sources', 'collection', 'Nguồn & vận hành', 'sources'],
    audiences: ['audiences', 'collection', 'Nhóm nguồn nâng cao', 'groups'],
    conversations: ['conversations', 'feedback', 'Phản hồi đã thu thập', 'feedback'],
    thread: ['thread', 'feedback', 'Chi tiết hội thoại', 'thread'],
    explore: ['explore', 'analysis', 'Phân tích phản hồi', 'analysis'],
    problems: ['problems', 'analysis', 'Kết quả phân tích', 'analysis-results'],
    graph: ['graph', 'analysis', 'Đồ thị bằng chứng', 'graph'],
    account: ['account', 'account', 'Tài khoản & thông báo', 'account'],
    pricing: ['pricing', 'account', 'Gói & hạn mức', 'pricing'],
    admin: ['admin', 'admin', 'Quản trị hệ thống', 'admin']
  };
  const primary = Object.freeze([
    {route:'brands', section:'brands', title:'Thương hiệu'},
    {route:'research', section:'collection', title:'Theo dõi & thu thập'},
    {route:'conversations', section:'feedback', title:'Phản hồi'},
    {route:'explore', section:'analysis', title:'Phân tích'},
    {route:'crm', section:'cases', title:'Vấn đề & hành động'}
  ].map(Object.freeze));
  function resolve(value) {
    const requested = String(value || '').replace(/^#/, '');
    const route = Object.hasOwn(definitions, requested) ? requested : 'brands';
    const [page,section,title,mode,crmTab] = definitions[route];
    return {route,page,section,title,mode,...(crmTab ? {crmTab} : {})};
  }
  return Object.freeze({resolve, primary, routes:Object.freeze(Object.keys(definitions))});
});
