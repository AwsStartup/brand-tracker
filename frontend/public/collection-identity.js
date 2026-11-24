/* Resolve the existing server-owned identity snapshot contract for the collection form. */
(() => {
  function mount({host, focus, keyword, urls, onChange = () => {}}) {
    const root = document.createElement('div');
    root.className = 'bt-collection-identity';
    const field = (text, control) => {
      const label = document.createElement('label');
      label.append(document.createTextNode(text), control);
      root.append(label);
    };
    const brands = document.createElement('select');
    brands.id = 'collection-brand';
    field('Hồ sơ thương hiệu', brands);
    const query = document.createElement('select');
    query.id = 'collection-brand-query';
    field('Truy vấn đã duyệt', query);
    const status = document.createElement('p');
    status.className = 'bt-collection-query-preview';
    status.setAttribute('role', 'status');
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'secondary';
    reload.textContent = 'Tải lại hồ sơ';
    root.append(status, reload);
    host.append(root);
    let actor = null, generation = 0, profile = null, ownerBrands = [], ready = false, manualFocus = '', phase = 'Manual',collectionMode=null;
    const actorId = () => window.businessSession?.user?.id || null;
    const notify = () => onChange(profile?.definition?.canonicalName || ownerBrands.find(brand => brand.id === brands.value)?.name || 'Nhập tên thương hiệu', phase, status.textContent);

    function clear() {
      profile = null;
      ready = false;
      query.replaceChildren();
      query.disabled = true;
      focus.readOnly = false;
      keyword.disabled = false;
      urls.disabled = false;
    }

    async function choose() {
      const ticket = ++generation;
      const id = brands.value;
      clear();
      if (!id) {
        phase = 'Manual';
        focus.value = manualFocus;
        status.textContent = 'Nhập tên ở trên hoặc chọn hồ sơ đã lưu để dùng từ khóa đã duyệt.';
        notify();
        return;
      }
      phase = 'Loading';
      focus.value = ownerBrands.find(brand => brand.id === id)?.name || '';
      focus.readOnly = true;
      keyword.disabled = true;
      urls.disabled = collectionMode !== 'urls';
      status.textContent = 'Đang tải phiên bản hồ sơ và truy vấn…';
      notify();
      try {
        const saved = await api('/api/crm/brands/' + id + '/identity');
        if (ticket !== generation || actor !== actorId()) return;
        if (saved.brandId !== id || saved.revision < 1 || saved.definition?.reviewStatus !== 'Approved') {
          throw Error('Hồ sơ chưa được lưu và duyệt. Mở Thương hiệu để hoàn tất nhận diện, rồi tải lại.');
        }
        const preview = await api('/api/crm/brands/' + id + '/identity/queries', 'POST', {
          expectedRevision: saved.revision, platforms: ['facebook'], maxQueriesPerPlatform: 10
        });
        if (ticket !== generation || actor !== actorId()) return;
        if (preview.brandId !== id || preview.profileRevision !== saved.revision || preview.reviewStatus !== 'Approved') {
          throw Error('Hồ sơ đã thay đổi. Tải lại để xem đúng phiên bản.');
        }
        const choices = preview.queries.filter(item => item.platform === 'facebook');
        if (!choices.length) throw Error('Chưa có truy vấn đủ ngữ cảnh. Bổ sung và duyệt từ khóa trong hồ sơ thương hiệu.');
        choices.forEach((item, index) => query.add(new Option(item.query, String(index))));
        profile = saved;
        ready = true;
        phase = 'Ready';
        query.disabled = false;
        focus.value = saved.definition.canonicalName;
        status.textContent = 'Hồ sơ v' + saved.revision + ' · ' + choices.length + ' truy vấn đã duyệt. Mỗi nguồn dùng truy vấn đang chọn.';
        notify();
      } catch (error) {
        if (ticket !== generation || actor !== actorId()) return;
        phase = 'Blocked';
        status.textContent = error.message;
        notify();
      }
    }

    async function refresh(force = false) {
      const nextActor = actorId();
      if (!force && actor === nextActor && brands.options.length) return;
      if (actor !== nextActor) { manualFocus = ''; focus.value = ''; }
      actor = nextActor;
      const ticket = ++generation;
      ownerBrands = [];
      brands.replaceChildren(new Option('Nhập tên thương hiệu', ''));
      clear();
      phase = 'Manual';
      if (force && actor) status.textContent = 'Đang cập nhật danh sách thương hiệu…';
      else status.textContent = actor ? 'Đang tải thương hiệu…' : 'Đăng nhập để chọn hồ sơ thương hiệu đã lưu.';
      notify();
      if (!actor) return;
      try {
        const rows = await api('/api/crm/brands');
        if (ticket !== generation || actor !== actorId()) return;
        ownerBrands = rows;
        rows.forEach(brand => brands.add(new Option(brand.name, brand.id)));
        status.textContent = rows.length ? 'Chọn một thương hiệu hoặc nhập tên ở trên.' : 'Chưa có thương hiệu. Tạo hồ sơ tại mục Thương hiệu để quản lý bộ từ khóa.';
      } catch (error) {
        if (ticket === generation && actor === actorId()) status.textContent = error.message;
      }
    }
    brands.addEventListener('change', () => {
      if (!profile && !focus.readOnly) manualFocus = focus.value;
      choose();
    });
    reload.addEventListener('click', () => {
      if (actor === actorId() && ownerBrands.some(brand => brand.id === brands.value)) choose();
      else refresh(true);
    });
    window.addEventListener('brandtracker:page', () => refresh());
    refresh();
    return {
      setCollectionMode(mode) { collectionMode=mode; urls.disabled=!!brands.value&&mode!=='urls'; },
      useManual() {
        if (actor !== actorId()) { refresh(); return; }
        manualFocus = focus.value.trim();
        brands.value = '';
        return choose(); // Advances generation so a pending profile cannot undo this explicit choice.
      },
      selection() {
        if (actor !== actorId()) { refresh(); throw Error('Tài khoản đã thay đổi. Chọn lại hồ sơ thương hiệu.'); }
        if (!brands.value) return null;
        if (!ready || !profile || profile.brandId !== brands.value) throw Error(status.textContent || 'Chọn hồ sơ đã duyệt và đợi truy vấn tải xong.');
        return {brandId: profile.brandId, profileRevision: profile.revision, queryIndex: Number(query.value)};
      }
    };
  }
  window.CollectionIdentity = {mount};
})();
