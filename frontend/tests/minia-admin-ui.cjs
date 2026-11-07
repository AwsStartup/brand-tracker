const {
  chromium,
} = require("../../tools/native-search/node_modules/playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const root = path.resolve(__dirname, "../public"),
  templates = path.resolve(
    __dirname,
    "../../backend/src/TopProblem.Api/AdminTemplates",
  );
const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};
function analytics() {
  return {
    asOfUtc: "2026-11-07T00:00:00Z",
    days: 30,
    timezone: "Asia/Ho_Chi_Minh",
    storedPosts: 45,
    storedComments: 3200,
    unavailable: 0,
    daily: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-10-${String(i + 1).padStart(2, "0")}`,
      posts: i,
      comments: i * 12,
      answers: i,
      cached: 0,
      failed: 0,
      collectedVnd: 0,
      paidOrders: 0,
    })),
    sources: [
      {
        source: "youtube",
        posts: 45,
        comments: 3200,
        replies: 120,
        scoreKnown: 3000,
      },
    ],
    answerStates: [{ name: "Complete", count: 25 }],
    cachedAnswers: 0,
    quality: {
      eligible: 25,
      rated: 10,
      useful: 8,
      partial: 1,
      notUseful: 1,
      responsePercent: 40,
      usefulPercent: 80,
    },
    ai: {
      totalCalls: 0,
      sampledCalls: 0,
      truncated: false,
      knownCostCalls: 0,
      unknownCostCalls: 0,
      estimatedVnd: null,
      inputTokens: 0,
      outputTokens: 0,
      usageKnownCalls: 0,
      p50Ms: null,
      p95Ms: null,
      kinds: [],
      states: [],
    },
    crawlStates: [],
    filters: [],
    newMembers: 2,
    collectedVnd: 0,
    discountVnd: 0,
    paidOrders: 0,
    activePaidAccounts: 0,
    paymentsToReview: 0,
    paymentConfigured: false,
    checkoutEnabled: false,
    emailReady: false,
    jobsEnabled: false,
  };
}
async function main() {
  const server = http.createServer((req, res) => {
    let pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      ),
      file;
    if (pathname.startsWith("/api/admin/template/"))
      file = path.join(
        templates,
        pathname.slice("/api/admin/template/".length) + ".html",
      );
    else file = path.join(root, pathname === "/" ? "index.html" : pathname);
    if (
      !file.startsWith(root + path.sep) &&
      !file.startsWith(templates + path.sep)
    ) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        mime[path.extname(file)] || "application/octet-stream",
      );
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const output = path.resolve(__dirname, "../../artifacts/ui-check/minia");
  fs.mkdirSync(output, { recursive: true });
  try {
    if (!process.env.MINIA_SAMPLES_ONLY) {
      const page = await browser.newPage({
          viewport: { width: 1440, height: 1000 },
          reducedMotion: "reduce",
        }),
        errors = [],
        writes = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/api/**", async (route) => {
        const request = route.request(),
          url = new URL(request.url()),
          p = url.pathname;
        if (p.startsWith("/api/admin/template/")) return route.continue();
        if (request.method() !== "GET") writes.push(p);
        let json = [];
        if (p === "/api/account/me")
          json = {
            enabled: true,
            user: {
              id: "admin",
              name: "Admin QC",
              email: "admin@example.test",
              role: "Admin",
            },
          };
        if (p === "/api/account/csrf") json = { token: "csrf-test" };
        if (p === "/api/status")
          json = { sources: [], intelligence: { configured: false } };
        if (p === "/api/search") json = { items: [], total: 0 };
        if (p === "/api/research/communities") json = { items: [] };
        if (p === "/api/billing/plans")
          json = {
            plans: [],
            proposals: [],
            freeSearchLimit: 5,
            checkoutEnabled: false,
          };
        if (p === "/api/admin/overview")
          json = {
            customers: 2,
            activeSubscriptions: 0,
            collectedVnd: 0,
            pendingOrders: 0,
            collectedThisMonthVnd: 0,
            paymentsToReview: 0,
            searchesThisMonth: 0,
            crawlBacklog: 0,
          };
        if (
          [
            "/api/admin/users",
            "/api/admin/orders",
            "/api/admin/payments",
          ].includes(p)
        )
          json = { items: [], total: 0 };
        if (p === "/api/admin/analytics/studio") json = analytics();
        await route.fulfill({ json });
      });
      await page.goto(base + "/#admin");
      await page.waitForFunction(
        () =>
          document.querySelector("#minia-admin-workspace")?.dataset
            .miniaReady === "true",
      );
      await page
        .locator("#studio-analytics .analytics-chart svg")
        .first()
        .waitFor();
      assert.equal(
        await page.locator("#minia-admin-name").innerText(),
        "Admin QC",
      );
      assert.equal(await page.locator("#studio-sidebar").isVisible(), false);
      assert.equal(
        await page.locator("#studio-analytics .analytics-kpi").count(),
        6,
      );
      assert.equal(await page.locator("#business-kpis > *").count(), 8);
      const snapshots = [];
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          (theme) => (document.documentElement.dataset.theme = theme),
          theme,
        );
        for (const width of [1440, 1280, 768, 390, 360]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.waitForTimeout(100);
          const dimensions = await page.evaluate(() => ({
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
            main: document
              .querySelector(".minia-admin-content")
              .getBoundingClientRect().width,
          }));
          snapshots.push({ theme, width, ...dimensions });
          assert.ok(dimensions.scroll <= width, JSON.stringify(dimensions));
          assert.ok(dimensions.main > width * 0.6);
          await page.screenshot({
            path: path.join(output, `admin-${theme}-${width}.png`),
          });
        }
      }
      assert.equal(
        await page.locator('#page-topbar a[href="/#brands"]').isVisible(),
        false,
      );
      assert.equal(
        await page
          .locator("#minia-theme-toggle")
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        "rgba(0, 0, 0, 0)",
      );
      assert.equal(await page.locator("#minia-settings").isVisible(), false);
      await page.locator("#minia-profile-toggle").click();
      await page.locator("#page-topbar .dropdown-menu.show").waitFor();
      await page.keyboard.press("Escape");
      assert.equal(
        await page.locator("#page-topbar .dropdown-menu.show").count(),
        0,
      );
      await page
        .getByRole("button", { name: "Mở điều hướng quản trị", exact: true })
        .click();
      assert.equal(await page.locator("#minia-sidebar").isVisible(), true);
      await page.locator("button[data-minia-panel=plans]").click();
      assert.equal(
        await page.locator("[data-admin-panel=plans]").first().isVisible(),
        true,
      );
      await page
        .getByRole("button", { name: "Tùy chỉnh dashboard", exact: true })
        .click();
      await page.locator("#minia-settings.show").waitFor();
      await page
        .getByLabel("Thanh điều hướng", { exact: true })
        .selectOption("sm");
      await page
        .getByRole("button", { name: "Đóng tùy chỉnh", exact: true })
        .click();
      await page.evaluate(() => showPage("brands"));
      await page.waitForFunction(
        () => !document.body.classList.contains("minia-admin-active"),
      );
      assert.equal(
        await page
          .locator("link[data-minia-admin-style]:not([disabled])")
          .count(),
        0,
      );
      assert.equal(await page.locator("#studio-sidebar").isVisible(), true);
      await page.evaluate(() => showPage("admin"));
      await page.waitForFunction(() =>
        document.body.classList.contains("minia-admin-active"),
      );
      assert.equal(await page.locator("#minia-admin-workspace").count(), 1);
      await page.route(
        "**/minia/assets/css/bootstrap.min.css?*",
        async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          await route.continue();
        },
      );
      await page.reload();
      await page.waitForFunction(() =>
        document.body.classList.contains("minia-admin-active"),
      );
      await page.evaluate(() => showPage("brands"));
      await page.waitForFunction(
        () =>
          document.querySelector("#minia-admin-workspace")?.dataset
            .miniaReady === "true",
      );
      assert.equal(
        await page.evaluate(() =>
          document.body.classList.contains("minia-admin-active"),
        ),
        false,
      );
      assert.equal(
        await page
          .locator("link[data-minia-admin-style]:not([disabled])")
          .count(),
        0,
      );
      await page.evaluate(() => showPage("admin"));
      await page.waitForFunction(
        () =>
          !!document.querySelector("#minia-admin-workspace") &&
          !document.querySelector("link[data-minia-admin-style]").disabled,
      );
      assert.equal(
        await page.locator('script[src*="bootstrap.bundle"]').count(),
        1,
      );
      assert.deepEqual(errors, []);
      assert.deepEqual(writes, []);
      fs.writeFileSync(
        path.join(output, "admin-layouts.json"),
        JSON.stringify(snapshots, null, 2),
      );
      console.log(
        "PASS Minia admin shell, 14 KPI, 6 charts, 10 responsive/theme layouts, sidebar, forms, settings, route isolation, no writes",
      );
    }
    const samples = JSON.parse(
        fs.readFileSync(path.join(root, "minia/catalog.json")),
      ),
      samplePage = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      }),
      sampleErrors = [],
      missing = [];
    await samplePage.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    let sample = "";
    samplePage.on("pageerror", (error) =>
      sampleErrors.push({ sample, error: error.message }),
    );
    samplePage.on("response", (response) => {
      if (response.status() === 404)
        missing.push({ sample, url: new URL(response.url()).pathname });
    });
    for (const entry of samples) {
      sample = entry.id;
      await samplePage.goto(base + entry.url, { waitUntil: "load" });
      await samplePage.locator(".minia-sample-banner").waitFor();
    }
    fs.writeFileSync(
      path.join(output, "sample-errors.json"),
      JSON.stringify({ sampleErrors, missing }, null, 2),
    );
    assert.deepEqual(missing, []);
    assert.deepEqual(sampleErrors, []);
    await samplePage.goto(base + "/api/admin/template/catalog");
    await samplePage
      .getByLabel("Tìm thành phần", { exact: true })
      .fill("toast");
    assert.equal(
      await samplePage.locator(".minia-catalog-item:visible").count(),
      1,
    );
    await samplePage.screenshot({
      path: path.join(output, "catalog-search.png"),
    });
    await samplePage.goto(base + "/api/admin/template/ui-toasts");
    await samplePage.locator("#liveToastBtn").click();
    await samplePage.locator("#liveToast.show").waitFor();
    await samplePage.goto(base + "/api/admin/template/ui-modals");
    await samplePage.locator('[data-bs-target="#myModal"]').click();
    await samplePage.locator("#myModal.show").waitFor();
    await samplePage.locator("#myModal .btn-close").click();
    await samplePage.locator("#myModal.show").waitFor({ state: "hidden" });
    await samplePage.goto(base + "/api/admin/template/ui-offcanvas");
    await samplePage.locator("[data-bs-toggle=offcanvas]").first().click();
    await samplePage.locator(".offcanvas.show").waitFor();
    await samplePage.keyboard.press("Escape");
    await samplePage.locator(".offcanvas.show").waitFor({ state: "hidden" });
    await samplePage.goto(base + "/api/admin/template/tables-datatable");
    await samplePage.waitForFunction(() =>
      window.jQuery?.fn.DataTable?.isDataTable("#datatable"),
    );
    await samplePage.locator("#datatable_filter input").fill("Tiger Nixon");
    assert.equal(await samplePage.locator("#datatable tbody tr").count(), 1);
    await samplePage.goto(base + "/api/admin/template/form-advanced");
    await samplePage.locator("#datepicker-basic").click();
    await samplePage.locator(".flatpickr-calendar.open").waitFor();
    assert.ok((await samplePage.locator(".choices").count()) > 0);
    await samplePage.screenshot({
      path: path.join(output, "form-datepicker.png"),
    });
    await samplePage.goto(base + "/api/admin/template/form-editors");
    await samplePage.locator(".ck-editor__editable").waitFor();
    await samplePage
      .locator(".ck-editor__editable")
      .fill("BrandTracker feedback");
    await samplePage.goto(base + "/api/admin/template/form-uploads");
    await samplePage.waitForFunction(
      () => window.Dropzone?.instances.length > 0,
    );
    assert.equal(
      await samplePage.evaluate(() =>
        Dropzone.instances.every(
          (zone) => zone.options.autoProcessQueue === false,
        ),
      ),
      true,
    );
    await samplePage
      .locator("input[type=file]")
      .setInputFiles({
        name: "brandtracker.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("BrandTracker sample"),
      });
    await samplePage.locator(".dz-preview").waitFor();
    await samplePage.goto(base + "/api/admin/template/form-validation");
    await samplePage
      .locator("#pristine-valid-common input[type=submit]")
      .click();
    assert.ok(
      (await samplePage.locator("#pristine-valid-common .has-danger").count()) >
        0,
    );
    await samplePage.goto(base + "/api/admin/template/charts-apex");
    assert.ok((await samplePage.locator(".apexcharts-svg").count()) > 0);
    await samplePage.goto(base + "/api/admin/template/charts-chartjs");
    assert.ok((await samplePage.locator("canvas").count()) > 0);
    await samplePage.goto(base + "/api/admin/template/maps-google");
    await samplePage
      .getByText(
        "Google Maps cần cấu hình API key của dự án để hiển thị bản đồ.",
        { exact: true },
      )
      .first()
      .waitFor();
    assert.deepEqual(sampleErrors, []);
    console.log(
      "PASS catalog search, modal, toast, offcanvas, DataTable filter, date picker, Choices, editor, upload preview, validation, chart libraries, Google Maps setup state",
    );
    console.log(
      `PASS all ${samples.length} Minia pages load with local dependencies`,
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
