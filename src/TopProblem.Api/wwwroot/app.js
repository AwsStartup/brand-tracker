const $ = id => document.getElementById(id);
let page = 1, key = '', runTimer, queueTimer, discoveryCursor = null, discoveryScope = '', currentThreadId;
let batchKey = null, batchSignature = null, sourceStatus, searchVersion = 0;
const selectedSource = () => $('crawl-source').value;
const friendlyErrors = {
  SourceAccessDenied: 'Nguồn từ chối truy cập. Job đã dừng và giữ tiến độ.',
  SourceRateLimited: 'Nguồn yêu cầu giảm tốc độ. Tiến độ đã được lưu; hãy tiếp tục sau.',
  ArchivePostNotFound: 'Chưa tìm thấy bài viết trong archive. Thử bài cũ hơn hoặc nguồn Reddit live.',
  ArchiveItemsMissing: 'Một số comment chưa có trong archive; dữ liệu hiện có đã được lưu.',
  YouTubeCommentsUnavailable: 'Chưa truy cập được comment: có thể bị tắt, cần consent hoặc trang đã thay đổi. Đã lưu thông tin video.',
  YouTubeLayoutChanged: 'YouTube trả cấu trúc khác dự kiến; job dừng để tránh báo lấy đủ sai.',
  YouTubeVideoUnavailable: 'Không truy cập được thông tin video công khai.',
  SourceDisabled: 'Nguồn chưa được bật trên server.',
  PublicJsonAccessDenied: 'Reddit từ chối truy cập Public JSON (401/403). Job đã dừng; không tự chuyển host hoặc thử vượt chặn.',
  UnexpectedSourcePayload: 'Nguồn không trả về JSON mong đợi. Phần chưa tải vẫn được giữ để kiểm tra hoặc tiếp tục.',
  SourceTransportFailure: 'Không kết nối được nguồn hoặc kết nối hết thời gian chờ.',
  RedditAccessNotConfigured: 'Chưa bật nguồn Reddit hoặc cấu hình chế độ truy cập chưa đủ.'
};
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
async function api(path, method = 'GET', body) {
  const csrf = !['GET','HEAD'].includes(method) && typeof businessCsrf === 'function' ? await businessCsrf() : null;
  const response = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(csrf ? {'X-CSRF-Token':csrf} : {}), ...(key ? { 'X-Api-Key': key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) { const problem = await response.json().catch(() => ({})); const reason = problem.title || problem.error; throw Error(friendlyErrors[reason] || reason || `HTTP ${response.status}`); }
  return response.status === 204 ? null : response.json();
}
async function perform(work) { $('message').textContent = ''; try { await work(); } catch (e) { $('message').textContent = e.message; } }
async function status() {
  sourceStatus = await api('/api/status');
  $('status').textContent = `${sourceStatus.sources.filter(s => s.enabled).length} nguồn đã bật · Tìm trong dữ liệu đã thu thập`;
  updateSource();
}
function updateSource() {
  const source = selectedSource();
  const enabled = sourceStatus?.sources.find(s => s.id === source)?.enabled;
  $('crawl-button').disabled = $('batch-button').disabled = !enabled;
  $('discover-button').disabled = !enabled || !['reddit','reddit-archive'].includes(source);
  $('discover-next').disabled = true; discoveryCursor = null; discoveryScope = '';
  $('discover-sort').disabled = $('discover-time').disabled = source !== 'reddit';
  $('url').placeholder = source === 'hackernews' ? 'https://news.ycombinator.com/item?id=…' : source === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://www.reddit.com/comments/…/';
  $('crawl-help').textContent = source === 'hackernews' ? 'API chính thức, không cần OAuth · 1 lượt tải cho mỗi bài hoặc bình luận. Dừng theo ngân sách và có thể tiếp tục. Dùng URL bài viết, không dùng URL bình luận.' : source === 'reddit-archive'
    ? 'Không cần OAuth · dữ liệu lịch sử từ Arctic Shift. Lưu riêng với Reddit live; Complete chỉ là đã xử lý phần nguồn trả về.'
    : source === 'youtube' ? 'Không cần OAuth · dán URL video, Shorts hoặc livestream công khai. Comment được lấy theo thứ tự nguồn trả về; có thể thiếu reply.'
    : 'Reddit live · khả năng truy cập phụ thuộc nguồn. Nếu gặp 403, chọn Reddit archive để thu thập dữ liệu lịch sử.';
}
$('crawl-source').onchange = updateSource;
function sourceLink(url, label) { const a = el('a', label); if (url && /^https:\/\/(www\.(reddit|youtube)\.com\/|news\.ycombinator\.com\/item\?id=[0-9]+$)/.test(url)) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
async function search() {
  const version = ++searchVersion;
  const params = new URLSearchParams({ q: $('query').value, page, pageSize: 20 });
  for (const [field, id] of [['source','source'],['kind','kind'],['community','community'],['topic','topic-filter']]) if ($(id).value) params.set(field, $(id).value);
  const data = await api('/api/search?' + params);
  if (version !== searchVersion) return;
  if (typeof renderHomeRecent === 'function') renderHomeRecent(data.items);
  $('results').replaceChildren(); $('result-count').textContent = `${data.total} kết quả · theo thời gian nguồn nếu có`;
  for (const item of data.items) {
    const card = el('article', null, 'result'); const meta = el('div', null, 'meta');
    for (const value of [item.source === 'fixture' ? 'MÔ PHỎNG' : item.source.toUpperCase(), item.kind, item.community || 'Chưa rõ cộng đồng', item.createdUtc ? new Date(item.createdUtc + (item.createdUtc.endsWith('Z') ? '' : 'Z')).toLocaleString('vi-VN') : item.youTube?.publishedTime ? item.youTube.publishedTime + ' (theo nguồn)' : 'Thiếu timestamp']) meta.append(el('span', value));
    card.append(meta, el('h3', item.title || 'Comment chưa có ngữ cảnh bài viết'), el('p', item.snippet, 'snippet'));
    const tags = el('div', null, 'tags'); item.signals.forEach(s => tags.append(el('span', s, 'tag'))); card.append(tags);
    const actions = el('div', null, 'actions');
    if (item.postId && item.contextAvailable) { const button = el('button', 'Xem hội thoại →', 'secondary'); button.onclick = () => perform(() => openThread(item.postId, item.id)); actions.append(button); }
    else actions.append(el('span', 'Thiếu liên kết hội thoại', 'hint'));
    if (item.permalink) actions.append(sourceLink(item.permalink, 'Xem nguồn ↗'));
    if (item.youTube?.likes) actions.append(el('span', item.youTube.likes + ' likes · theo nguồn', 'hint'));
    if (item.sourceScore != null && !item.youTube?.likes) actions.append(el('span', `Source score ${item.sourceScore}`, 'hint'));
    card.append(actions); $('results').append(card);
  }
  if (!data.items.length) $('results').append(el('div', 'Không tìm thấy nội dung trong phạm vi đã thu thập. Thử từ khóa khác hoặc tạo dữ liệu demo.', 'empty'));
  $('prev').disabled = page <= 1; $('next').disabled = page * 20 >= data.total; $('page-label').textContent = `Trang ${page}`;
}
async function openThread(id, focus) {
  currentThreadId = id;
  const t = await api('/api/threads/' + encodeURIComponent(id)); if (currentThreadId !== id) return;
  if (typeof showPage === 'function') showPage('thread');
  $('thread').hidden = false; $('thread-title').textContent = t.post.title || 'Bài viết không còn khả dụng';
  $('thread-body').textContent = t.post.body || '';
  $('thread-coverage').textContent = `${t.post.source} · ${t.post.topic || 'Chưa phân loại'} · ${t.coverage} · ${t.pendingExpansions} phần chưa mở rộng${t.truncated ? ' · cây hiển thị bị giới hạn' : ''} · số liệu chỉ trên nội dung đã quan sát`;
  if (t.post.sourceObservedUtc) $('thread-coverage').textContent += ' · Archive ghi nhận: ' + new Date(t.post.sourceObservedUtc + (t.post.sourceObservedUtc.endsWith('Z') ? '' : 'Z')).toLocaleString('vi-VN');
  $('metrics').replaceChildren();
  for (const [name,value] of [['Comments',t.metrics.comments],['Accounts đã biết',t.metrics.knownParticipants],['Replies',t.metrics.replies],['Độ sâu biết được',t.metrics.maxDepth ?? '—'],['Đường cha bị thiếu',t.metrics.unresolvedParents]]) { const m = el('div', null, 'metric'); m.append(el('strong', value), el('span', name)); $('metrics').append(m); }
  $('thread-comments').replaceChildren(); const map = new Map(t.comments.map(c => [c.id,c])); const rendered = new Set();
  function render(c) {
    if (rendered.has(c.id)) return; rendered.add(c.id);
    const node = el('article', null, 'comment'); node.id = 'comment-' + c.id; node.style.marginLeft = Math.min(4, Math.max(0,(c.depth || 1)-1)) * 18 + 'px';
    node.append(el('div', `${c.author || 'Không rõ account'} · depth ${c.depth ?? '?'} · ${c.parentState}`, 'meta'), el('p', c.body ?? '[Nội dung không còn khả dụng]'));
    if (c.youTube?.publishedTime || c.youTube?.likes || c.score != null) node.append(el('p', [c.youTube?.publishedTime, c.youTube?.likes ? c.youTube.likes + ' likes' : c.score != null ? 'Score ' + c.score : null, c.youTube?.creatorHeart ? '♥ Tác giả đã thả tim' : null].filter(Boolean).join(' · '), 'hint'));
    if (map.has(c.parentId)) { const a = el('a', '↑ Xem comment cha'); a.href = '#comment-' + c.parentId; node.append(a); }
    if (c.permalink) node.append(document.createTextNode(' · '), sourceLink(c.permalink, 'Nguồn ↗'));
    const tags = el('div', null, 'tags'); c.signals.forEach(s => tags.append(el('span', s, 'tag'))); node.append(tags); $('thread-comments').append(node);
  }
  for (const comment of t.comments) {
    const path = [], visited = new Set(); let current = comment;
    while (current && !rendered.has(current.id) && !visited.has(current.id)) {
      visited.add(current.id); path.push(current); current = map.get(current.parentId);
    }
    path.reverse().forEach(render);
  }
  const target = focus && document.getElementById('comment-' + focus); (target || $('thread')).scrollIntoView({behavior:'smooth',block:'start'});
  await loadIntelligence(id);
}
async function trackRun(id) {
  clearTimeout(runTimer);
  const r = await api('/api/runs/' + id); $('run').replaceChildren(el('p', `${r.state} · ${r.observedComments} comments · ${r.requestCount}/${r.maxRequests} requests · pending ${r.pending} · unresolved ${r.unresolved}${r.errorCode ? ' · ' + r.errorCode : ''}`));
  if (friendlyErrors[r.errorCode]) $('run').append(el('p', friendlyErrors[r.errorCode], 'hint'));
  if (['Queued','Running'].includes(r.state)) { const cancel = el('button','Dừng','secondary'); cancel.onclick = () => perform(async () => { await api(`/api/runs/${id}/cancel`, 'POST', {}); }); $('run').append(cancel); runTimer = setTimeout(() => perform(() => trackRun(id)), 2000); }
  else { const view = el('button', 'Mở thread', 'secondary'); view.onclick = () => perform(() => openThread(r.postId)); $('run').append(view);
    if (['Partial','Failed','Cancelled'].includes(r.state)) { const resume = el('button','Tiếp tục với budget hiện tại trên form','secondary'); resume.onclick = () => perform(async () => { await api(`/api/runs/${id}/resume`, 'POST', {maxComments:Number($('max-comments').value),maxRequests:Number($('max-requests').value)}); await trackRun(id); }); $('run').append(resume); }
    await search(); }
}
$('search-form').onsubmit = e => { e.preventDefault(); page = 1; perform(search); };
$('prev').onclick = () => { page--; perform(search); }; $('next').onclick = () => { page++; perform(search); };
$('demo').onclick = () => perform(async () => { const d = await api('/api/demo/seed','POST',{}); page=1; $('query').value=''; $('source').value='fixture'; await search(); await openThread(d.postId); });
$('crawl-form').onsubmit = e => { e.preventDefault(); perform(async () => {
  const source = selectedSource(), button = $('crawl-button'); button.disabled = true;
  try {
    const r = await api(`/api/sources/${source}/threads/batch`, 'POST', { urls: [$('url').value], topic: $('topic').value || null,
      maxComments: Number($('max-comments').value), maxRequests: Number($('max-requests').value) });
    $('source').value = source; page = 1; await refreshRuns(); await trackRun(r.runIds[0]);
  } finally { updateSource(); }
}); };
async function importFile(save) { const file = $('import-file').files[0]; if (!file) throw Error('Chọn file NDJSON trước.'); if (file.size > 5_000_000) throw Error('File tối đa 5 MB.'); const result = await api('/api/imports/legacy' + (save ? '' : '/preview'),'POST',{ndjson:await file.text(),rightsConfirmed:$('rights').checked}); $('import-result').textContent = JSON.stringify(result,null,2); if(save) { page=1; await search(); } }
$('import-preview').onclick = () => perform(() => importFile(false)); $('import-save').onclick = () => perform(() => importFile(true));
$('close-thread').onclick = () => { $('thread').hidden=true; currentThreadId = null; clearTimeout(analysisTimer); };
$('connect').onclick = () => perform(async () => { key=$('api-key').value; await status(); await search(); await refreshRuns(); await loadResearch(); await loadSchedules(); });
function batchUrls() { return $('batch-urls').value.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')); }
$('batch-button').onclick = () => perform(async () => {
  const body = { source: selectedSource(), urls: batchUrls(), topic: $('topic').value || null, maxComments: Number($('max-comments').value), maxRequests: Number($('max-requests').value) };
  if (!body.urls.length || body.urls.length > 50) throw Error('Nhập từ 1 đến 50 URL.');
  const signature = JSON.stringify(body);
  if (signature !== batchSignature) { batchSignature = signature; batchKey = crypto.randomUUID(); }
  $('batch-button').disabled = true;
  try {
    const response = await fetch(`/api/sources/${selectedSource()}/threads/batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': batchKey, ...(key ? { 'X-Api-Key': key } : {}) }, body: signature });
    const result = await response.json();
    if (!response.ok) throw Error(friendlyErrors[result.title] || result.title || result.error || `HTTP ${response.status}`);
    $('batch-result').textContent = `${result.submitted} thread trong hàng đợi · bỏ ${result.duplicatesRemoved} URL trùng${result.replayed ? ' · yêu cầu đã tồn tại' : ''}.`;
    await refreshRuns();
  } finally { $('batch-button').disabled = false; }
});
async function discover(next) {
  const scope = JSON.stringify([$('discover-community').value.trim(), $('discover-sort').value, $('discover-time').value]);
  const [subreddit, sort, time] = JSON.parse(scope);
  const params = new URLSearchParams({ subreddit, sort, time, limit: 25 });
  if (next && discoveryCursor && scope === discoveryScope) params.set('after', discoveryCursor);
  const archive = selectedSource() === 'reddit-archive';
  if (archive && params.has('after')) { params.set('before', params.get('after')); params.delete('after'); }
  const data = await api((archive ? '/api/archive/discover?' : '/api/reddit/discover?') + params);
  const urls = [...new Set([...batchUrls(), ...data.posts.map(p => p.url)])];
  if (urls.length > 50) throw Error('Danh sách sẽ vượt 50 URL. Gửi hoặc sửa danh sách hiện tại trước khi lấy thêm.');
  $('batch-urls').value = urls.join('\n'); discoveryCursor = data.after; discoveryScope = scope;
  $('discover-next').disabled = !data.after;
  $('discover-result').textContent = `${data.posts.length} bài từ ${selectedSource()} · ${data.requestsUsed} requests · ${urls.length} URL trong danh sách. Bấm đưa vào hàng đợi để tải comment/reply.`;
}
$('discover-button').onclick = () => perform(() => discover(false));
$('discover-next').onclick = () => perform(() => discover(true));
async function refreshRuns() {
  clearTimeout(queueTimer);
  const runs = await api('/api/runs'); $('run-list').replaceChildren();
  if (!runs.length) $('run-list').append(el('p', 'Chưa có job thu thập.', 'hint'));
  for (const r of runs) {
    const row = el('div', null, 'queue-row');
    row.append(el('span', `${r.source} · ${r.postExternalId} · ${r.state} · ${r.observedComments} comments`, 'hint'));
    const view = el('button', 'Chi tiết', 'secondary'); view.onclick = () => perform(() => trackRun(r.id)); row.append(view); $('run-list').append(row);
  }
  if (runs.some(r => ['Queued','Running'].includes(r.state))) queueTimer = setTimeout(() => perform(refreshRuns), 5000);
}
$('refresh-runs').onclick = () => perform(refreshRuns);
$('export-thread').onclick = () => perform(async () => {
  if (!currentThreadId) return;
  const response = await fetch('/api/threads/' + encodeURIComponent(currentThreadId) + '/export', { headers: key ? { 'X-Api-Key': key } : {} });
  if (!response.ok) throw Error(`Không tải được hội thoại: HTTP ${response.status}`);
  const url = URL.createObjectURL(await response.blob()), link = el('a'); link.href = url; link.download = 'thread-' + currentThreadId.replace(':', '_') + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
// business.js initializes public/account state before loading protected research APIs.
