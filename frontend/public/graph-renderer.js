(() => {
  function create(options) {
    let renderer, dimension = "2d", visible = { nodes: [], edges: [], recommendations: [] }, disposed = false, selected = null, preference = null, layout = "force";
    function change(next, reason = "") {
      if (disposed) return;
      renderer?.dispose();
      options.host.replaceChildren();
      dimension = next;
      if (next === "3d") {
        try {
          renderer = GraphMotion3D.create({ ...options, onFailure: (reason2) => change("2d", reason2) });
        } catch {
          dimension = "2d";
          reason = "Thiết bị chưa hỗ trợ đồ họa 3D hoặc thư viện chưa sẵn sàng. Bạn vẫn có thể xem và lọc bằng chứng trong 2D.";
        }
      }
      if (dimension === "2d") {
        options.host.dataset.dimension = "2d";
        renderer = GraphMotion.create(options);
      }
      if (preference) renderer.setMotionPreference(preference);
      renderer.setLayout(layout);
      renderer.update(visible);
      renderer.select(selected);
      options.onDimension?.(dimension, reason);
    }
    change(options.dimension || "2d");
    return {
      update(data) {
        visible = { recommendations: [], ...data };
        return renderer.update(visible);
      },
      setDimension: change,
      fit() {
        renderer.fit();
      },
      select(id) {
        selected = id;
        renderer.select(id);
      },
      zoomBy(f) {
        renderer.zoomBy(f);
      },
      focusSelected() {
        renderer.focusSelected();
      },
      setLayout(v) {
        layout = v;
        renderer.setLayout(v);
      },
      setMotionPreference(v) {
        preference = v;
        renderer.setMotionPreference(v);
      },
      togglePause() {
        renderer.togglePause();
      },
      dispose() {
        disposed = true;
        renderer.dispose();
      }
    };
  }
  window.GraphRenderer = { create };
})();
