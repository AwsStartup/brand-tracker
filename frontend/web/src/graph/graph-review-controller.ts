/* Applies a complete metadata projection for the account that opened the graph. */
(() => {
  function mount({host, graph, initialBrandId, onChange, onScope}) {
    const actorId = window.businessSession?.user?.id;
    let disposed = false;
    let accountExpired = false;
    let requestVersion = 0;
    let brandsReady = false;
    const model = {
      brands: [], brandId: null, phase: 'brands', error: null,
      counts: {comments: 0, annotated: 0, fresh: 0, stale: 0, unreviewed: 0},
      filters: {}, tags: []
    };
    const batches = GraphReviewModel.batches(graph);
    model.counts.comments = batches.reduce((count, batch) => count + batch.contentIds.length, 0);
    const view = GraphReviewView.create({
      onBrand: chooseBrand,
      onFilter: (key, value) => {
        if (!isCurrent() || model.phase !== 'ready' || !GraphReviewModel.keys.includes(key)) return;
        model.filters[key] = value;
        paint();
        onChange(model.filters);
      },
      onReload: () => brandsReady ? loadLabels() : loadBrands(),
      onReset: reset
    });
    host.append(view.element);

    function isCurrent() {
      if (disposed || accountExpired) return false;
      if (actorId === window.businessSession?.user?.id) return true;
      accountExpired = true;
      requestVersion++;
      model.phase = 'disabled';
      model.brandId = null;
      model.brands = [];
      model.filters = {};
      model.tags = [];
      model.counts = {...model.counts, annotated: 0, fresh: 0, stale: 0, unreviewed: 0};
      GraphReviewModel.clear(graph);
      view.update(model);
      onScope?.();
      onChange({});
      return false;
    }

    function paint() {
      if (isCurrent()) view.update(model);
    }

    function reset() {
      if (!isCurrent()) return;
      model.filters = {};
      paint();
      onChange({});
    }

    function clearLabels() {
      const selectedBrand = model.brands.find(brand => brand.id === model.brandId);
      const scope = selectedBrand ? {
        brandId: selectedBrand.id, name: selectedBrand.name, phase: model.phase
      } : null;
      GraphReviewModel.clear(graph, scope);
      model.counts = {...model.counts, annotated: 0, fresh: 0, stale: 0, unreviewed: 0};
      model.tags = [];
      model.filters = {};
      onScope?.();
      onChange({});
      paint();
    }

    function chooseBrand(brandId) {
      if (!isCurrent() || !brandsReady) return;
      model.brandId = model.brands.some(brand => brand.id === brandId) ? brandId : null;
      loadLabels();
    }

    async function loadLabels() {
      if (!isCurrent()) return;
      const version = ++requestVersion;
      const brandId = model.brandId;
      model.phase = brandId ? 'loading' : 'idle';
      model.error = null;
      clearLabels();
      if (!brandId) return;

      try {
        const rows = [];
        const queue = [...batches];
        const workers = Array.from({length: Math.min(4, queue.length)}, async () => {
          while (queue.length) {
            if (!isCurrent() || version !== requestVersion) return;
            const batch = queue.shift();
            const data = await api('/api/threads/' + encodeURIComponent(batch.postId) + '/review/labels', 'POST', {
              brandId, contentIds: batch.contentIds
            });
            if (!isCurrent() || version !== requestVersion) return;
            rows.push(...GraphReviewModel.validate(data, batch, brandId));
          }
        });
        await Promise.all(workers);
        if (!isCurrent() || version !== requestVersion) return;

        const brand = model.brands.find(item => item.id === brandId);
        const summary = GraphReviewModel.apply(graph, rows, {brandId, name: brand.name, phase: 'ready'});
        Object.assign(model, summary, {phase: 'ready', error: null});
        paint();
        onScope?.();
        onChange(model.filters);
      } catch (error) {
        if (!isCurrent() || version !== requestVersion) return;
        requestVersion++;
        model.phase = 'error';
        model.error = error.message;
        clearLabels();
      }
    }

    async function loadBrands() {
      if (!isCurrent()) return;
      model.phase = 'brands';
      model.error = null;
      paint();
      try {
        const brands = await api('/api/crm/brands');
        if (!isCurrent()) return;
        if (!Array.isArray(brands)) throw Error('Chưa tải được danh sách thương hiệu.');
        model.brands = brands;
        brandsReady = true;
        model.phase = 'idle';
        paint();
        if (brands.some(brand => brand.id === initialBrandId)) chooseBrand(initialBrandId);
      } catch (error) {
        if (!isCurrent()) return;
        model.phase = 'error';
        model.error = error.message;
        paint();
      }
    }

    paint();
    if (window.businessSession?.enabled && actorId) loadBrands();
    else {
      model.phase = 'disabled';
      paint();
    }
    return {
      reset,
      dispose() {
        disposed = true;
        requestVersion++;
        view.dispose();
        GraphReviewModel.clear(graph);
      }
    };
  }
  window.GraphReviewController = {mount};
})();
