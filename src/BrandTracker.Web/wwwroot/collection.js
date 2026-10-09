// Static SSR: refresh while the persisted job is active. No source text is evaluated.
const state = document.getElementById('collection-state');
if (state && ['queued', 'running', 'waiting'].includes(state.dataset.status)) {
    window.setTimeout(() => window.location.reload(), 5000);
}
