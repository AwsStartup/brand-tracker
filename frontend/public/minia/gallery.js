/* Keep sample interactions local. BrandTracker business operations live in /#admin. */
(() => {
  const banner = document.querySelector(".minia-sample-banner");
  if (banner)
    new ResizeObserver(() =>
      document.documentElement.style.setProperty(
        "--minia-banner-height",
        banner.getBoundingClientRect().height + "px",
      ),
    ).observe(banner);
  function notice() {
    let node = document.getElementById("minia-demo-status");
    if (!node) {
      node = document.createElement("p");
      node.id = "minia-demo-status";
      node.className = "alert alert-info";
      node.role = "status";
      document.body.append(node);
    }
    node.textContent =
      "Thao tác mẫu đã được kiểm tra trên giao diện. Mở dashboard quản trị để lưu dữ liệu BrandTracker.";
  }
  document.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      notice();
    },
    true,
  );
  document.addEventListener("DOMContentLoaded", () => {
    if (window.Dropzone)
      for (const zone of Dropzone.instances)
        zone.options.autoProcessQueue = false;
    const input = document.getElementById("minia-catalog-search");
    if (input)
      input.addEventListener("input", () => {
        let count = 0;
        for (const item of document.querySelectorAll(".minia-catalog-item")) {
          item.hidden = !item.textContent
            .toLowerCase()
            .includes(input.value.toLowerCase().trim());
          if (!item.hidden) count++;
        }
        for (const section of document.querySelectorAll(
          ".minia-catalog section",
        ))
          section.hidden = ![
            ...section.querySelectorAll(".minia-catalog-item"),
          ].some((item) => !item.hidden);
        document.getElementById("minia-catalog-status").textContent =
          `${count} trang mẫu`;
      });
  });
})();
