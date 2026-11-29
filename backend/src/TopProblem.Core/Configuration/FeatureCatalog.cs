namespace TopProblem.Core;

public sealed record FeatureModePolicy(
    string DefaultMode = "basic",
    bool AllowUserModeSwitch = true)
{
    public FeatureModePolicy Normalize()
    {
        var mode = string.IsNullOrWhiteSpace(DefaultMode) ? "basic" : DefaultMode.Trim().ToLowerInvariant();
        if (mode is not ("basic" or "advanced"))
            throw new ArgumentException("Chế độ hiển thị mặc định chỉ nhận 'basic' hoặc 'advanced'.");
        return new FeatureModePolicy(mode, AllowUserModeSwitch);
    }
}

public sealed record FeatureCatalogSectionInfo(
    string Key,
    string Title,
    string Description,
    int Order);

public sealed record FeatureCatalogItem(
    string Key,
    string Section,
    string Title,
    string Description,
    string Tier,
    bool Enabled,
    int Order,
    bool CoreLocked = false,
    string[]? Routes = null,
    string? Surface = null);

public sealed record FeatureCatalogItemOverride(
    string Key,
    string Tier,
    bool Enabled,
    int? Order = null);

public sealed record FeatureCatalogSummary(
    int Total,
    int CoreCount,
    int AdvancedCount,
    int DisabledCount,
    int VisibleInBasicCount,
    int VisibleInAdvancedCount);

public sealed record FeatureCatalogDocument(
    FeatureModePolicy ModePolicy,
    FeatureCatalogItem[] Items);

public sealed record FeatureCatalogStoredState(
    FeatureModePolicy ModePolicy,
    FeatureCatalogItemOverride[] Items);

public static class FeatureCatalog
{
    public static readonly FeatureCatalogSectionInfo[] Sections =
    [
        new("navigation", "Điều hướng & Không gian làm việc", "Các mục điều hướng chính (luôn hiển thị) và các không gian chuyên sâu (đồ thị, kết quả thô, nhóm nguồn).", 1),
        new("conversation", "Chi tiết bài viết & Phản hồi", "Trải nghiệm bấm vào bài viết xem ngay vấn đề + 1-Click AI ở chế độ Cơ bản, tách biệt các tab sàng lọc/kiểm duyệt thủ công sang Nâng cao.", 2),
        new("analysis", "Phân tích AI & Insight thương hiệu", "Tập trung 1-Click xem vấn đề ở đâu, dẫn chứng nguyên văn & Playbook giải pháp; ẩn bộ lọc phạm vi phức tạp và thông số kỹ thuật vào Nâng cao.", 3),
        new("collection_brands", "Cấu hình Thương hiệu & Thu thập chuyên sâu", "Ẩn các quy tắc loại trừ biểu thức, kiểm thử mẫu, lịch quét tự động và nhập lô dữ liệu thô sang chế độ Nâng cao.", 4)
    ];

    public static readonly FeatureCatalogItem[] DefaultItems =
    [
        // 1. Navigation — Core workflow (locked enabled & core so primary 4-step workflow never breaks)
        new(
            Key: "nav.dashboard",
            Section: "navigation",
            Title: "Tổng quan sức khỏe thương hiệu",
            Description: "Bảng điều hành tóm tắt điểm nóng phản hồi, trạng thái thu thập và lối tắt xử lý nhanh.",
            Tier: "core",
            Enabled: true,
            Order: 10,
            CoreLocked: true,
            Routes: ["/dashboard"],
            Surface: "nav:dashboard"),
        new(
            Key: "nav.brands",
            Section: "navigation",
            Title: "Hồ sơ thương hiệu",
            Description: "Danh sách thương hiệu, sản phẩm hoặc thương hiệu cá nhân đang theo dõi.",
            Tier: "core",
            Enabled: true,
            Order: 20,
            CoreLocked: true,
            Routes: ["/brands"],
            Surface: "nav:brands"),
        new(
            Key: "nav.collect",
            Section: "navigation",
            Title: "Thu thập phản hồi nhanh",
            Description: "Tìm nhanh hoặc dán URL bài viết công khai để gom bình luận về không gian làm việc.",
            Tier: "core",
            Enabled: true,
            Order: 30,
            CoreLocked: true,
            Routes: ["/collect", "/research"],
            Surface: "nav:collect"),
        new(
            Key: "nav.conversations",
            Section: "navigation",
            Title: "Danh sách bài viết & Đọc phản hồi",
            Description: "Kho bài viết đã thu thập; bấm vào bài bất kỳ để đọc bình luận và xem tóm tắt vấn đề ngay.",
            Tier: "core",
            Enabled: true,
            Order: 40,
            CoreLocked: true,
            Routes: ["/conversations"],
            Surface: "nav:conversations"),
        new(
            Key: "nav.analysis",
            Section: "navigation",
            Title: "Phân tích AI & Vấn đề thương hiệu",
            Description: "Tổng hợp bằng AI các vấn đề nổi cộm, chỉ rõ khâu phát sinh lỗi, trích dẫn gốc và gợi ý giải pháp.",
            Tier: "core",
            Enabled: true,
            Order: 50,
            CoreLocked: true,
            Routes: ["/explore"],
            Surface: "nav:explore"),
        new(
            Key: "nav.crm",
            Section: "navigation",
            Title: "Bảng xử lý vấn đề CRM",
            Description: "Theo dõi tiến độ khắc phục vấn đề trên bảng Kanban, danh sách tác vụ và lịch hành động.",
            Tier: "core",
            Enabled: true,
            Order: 60,
            CoreLocked: true,
            Routes: ["/crm"],
            Surface: "nav:crm"),

        // Navigation — Specialist / Advanced routes
        new(
            Key: "nav.launcher",
            Section: "navigation",
            Title: "Trung tâm khởi chạy phụ (/launcher)",
            Description: "Màn hình launcher phụ nhiều thẻ thao tác dành cho người vận hành chuyên sâu.",
            Tier: "advanced",
            Enabled: true,
            Order: 70,
            Routes: ["/launcher"],
            Surface: "nav:launcher"),
        new(
            Key: "nav.collectedRaw",
            Section: "navigation",
            Title: "Tab Kết quả thu thập thô (/collected)",
            Description: "Bảng kiểm tra lô dữ liệu thô vừa thu thập và trạng thái từng tiến trình crawl.",
            Tier: "advanced",
            Enabled: true,
            Order: 80,
            Routes: ["/collected"],
            Surface: "nav:collected"),
        new(
            Key: "nav.evidenceGraph",
            Section: "navigation",
            Title: "Đồ thị mạng bằng chứng 2D/3D (/graph)",
            Description: "Trực quan hóa mạng lưới liên kết bài viết – bình luận – cụm vấn đề dạng đồ thị không gian.",
            Tier: "advanced",
            Enabled: true,
            Order: 90,
            Routes: ["/graph", "/problems"],
            Surface: "nav:graph"),
        new(
            Key: "nav.audiencesAndSources",
            Section: "navigation",
            Title: "Nhóm cộng đồng & Trạng thái nguồn kỹ thuật",
            Description: "Quản lý danh mục cộng đồng (/audiences) và chẩn đoán kết nối kỹ thuật từng nguồn MXH (/sources).",
            Tier: "advanced",
            Enabled: true,
            Order: 100,
            Routes: ["/audiences", "/sources"],
            Surface: "nav:sources-audiences"),

        // 2. Conversation Detail — Core 1-Click experience vs Advanced manual review tabs
        new(
            Key: "thread.quickAiInsight",
            Section: "conversation",
            Title: "1-Click AI phân tích vấn đề & gợi ý giải pháp ngay trên bài viết",
            Description: "Hiển thị thẻ kết quả AI ngay đầu tab Hội thoại; người dùng chỉ cần bấm 1 nút để biết vấn đề ở khâu nào và cách xử lý mà không cần qua bước chốt kiểm duyệt thủ công.",
            Tier: "core",
            Enabled: true,
            Order: 110,
            Surface: "#thread-quick-insight"),
        new(
            Key: "thread.sentimentPulse",
            Section: "conversation",
            Title: "Điểm nóng cảm xúc & phản ánh tiêu cực nổi bật (xem ngay · 0 token)",
            Description: "Tự động tóm tắt tỷ lệ Tiêu cực / Khen chê đan xen / Tích cực và ghim các bình luận bức xúc nhất từ phễu lọc cục bộ ngay khi mở bài viết.",
            Tier: "core",
            Enabled: true,
            Order: 120,
            Surface: "#thread-sentiment-pulse"),
        new(
            Key: "thread.manualReviewTab",
            Section: "conversation",
            Title: "Tab Sàng lọc & duyệt nhãn thủ công từng bình luận",
            Description: "Công cụ chuyên viên gắn nhãn Đưa vào / Loại ra, duyệt ngữ cảnh cha từng dòng và đóng băng bản chốt kiểm duyệt (Review Snapshot).",
            Tier: "advanced",
            Enabled: true,
            Order: 130,
            Surface: "tab:review"),
        new(
            Key: "thread.snapshotAnalysisTab",
            Section: "conversation",
            Title: "Tab Phân tích chuyên biệt từ Bản chốt sàng lọc",
            Description: "Chạy tổng hợp AI khóa cứng trên một bản chốt bình luận đã duyệt thủ công và chạy trích xuất đơn vị nền.",
            Tier: "advanced",
            Enabled: true,
            Order: 140,
            Surface: "tab:analysis"),
        new(
            Key: "thread.propertiesTab",
            Section: "conversation",
            Title: "Tab Thông tin kỹ thuật & Thống kê thu thập",
            Description: "Hiển thị mã định danh nội bộ, thời hạn lưu trữ, phân bố độ sâu cây bình luận và thông số crawl.",
            Tier: "advanced",
            Enabled: true,
            Order: 150,
            Surface: "tab:properties"),
        new(
            Key: "thread.qualityMatrixDetail",
            Section: "conversation",
            Title: "Bảng thang điểm quy tắc chi tiết từng bình luận (0–100)",
            Description: "Hiển thị bảng ma trận điểm ưu tiên, cờ quy tắc ngôn ngữ và phân rã từng bình luận trong phễu lọc.",
            Tier: "advanced",
            Enabled: true,
            Order: 160,
            Surface: "#thread-quality"),
        new(
            Key: "thread.headerGraphAndExport",
            Section: "conversation",
            Title: "Nút Đồ thị hội thoại 2D/3D & Xuất tệp JSON thô",
            Description: "Các nút tiện ích kỹ thuật xuất toàn bộ JSON thô hoặc mở đồ thị cấu trúc nhánh trên đầu bài viết.",
            Tier: "advanced",
            Enabled: true,
            Order: 170,
            Surface: "#thread-advanced-actions"),

        // 3. Analysis Page (/explore) — Core 1-Click Brand Insight vs Advanced Scope/Diagnostics
        new(
            Key: "analysis.oneClickBrandInsight",
            Section: "analysis",
            Title: "1-Click AI phân tích tổng thể theo Thương hiệu",
            Description: "Chọn thương hiệu (hoặc tự nhận diện thương hiệu mặc định) và bấm 1 nút duy nhất để AI chỉ ra ngay các vấn đề cốt lõi trên toàn bộ dữ liệu đã thu thập.",
            Tier: "core",
            Enabled: true,
            Order: 180,
            Surface: "#research-quick-insight"),
        new(
            Key: "analysis.problemLocationAndPlaybook",
            Section: "analysis",
            Title: "Hiển thị khâu phát sinh lỗi, dẫn chứng gốc & Playbook giải pháp CRM",
            Description: "Trình bày rõ vấn đề nằm ở đâu (Sản phẩm, CSKH, Giá, Vận hành, Truyền thông), câu trích dẫn nguyên văn và nút chuyển thẳng thành hồ sơ xử lý CRM.",
            Tier: "core",
            Enabled: true,
            Order: 190,
            Surface: "#research-answer-findings"),
        new(
            Key: "analysis.scopeDateSourceFilters",
            Section: "analysis",
            Title: "Bộ lọc khoanh vùng chuyên sâu (Nguồn, Cộng đồng, Ngày tháng, Từ khóa câu hỏi)",
            Description: "Cho phép giới hạn phạm vi tổng hợp theo từng nền tảng MXH, khoảng thời gian tùy chỉnh, cộng đồng cụ thể hoặc tự soạn câu hỏi nghiên cứu dài.",
            Tier: "advanced",
            Enabled: true,
            Order: 200,
            Surface: "#research-advanced-filters"),
        new(
            Key: "analysis.technicalDiagnostics",
            Section: "analysis",
            Title: "Thông số truy xuất kỹ thuật (Vector RRF, Độ phủ nhánh, Token & Lịch sử chạy)",
            Description: "Hiển thị chi tiết phương thức truy hồi ngữ nghĩa E5/RRF, tỷ lệ nhánh thiếu ngữ cảnh cha, lượng token tiêu thụ và danh sách các phiên chạy cũ.",
            Tier: "advanced",
            Enabled: true,
            Order: 210,
            Surface: "#research-technical-diagnostics"),

        // 4. Brands & Collection specialist configuration
        new(
            Key: "brands.advancedIdentityRules",
            Section: "collection_brands",
            Title: "Quy tắc nhận diện thương hiệu chuyên sâu (Từ khóa loại trừ, Domain, Kiểm thử mẫu)",
            Description: "Bộ cấu hình từ khóa loại trừ trùng tên, danh sách tên miền chính thức, lịch sử phiên bản hồ sơ nhận diện và khung thử nghiệm độ khớp văn bản.",
            Tier: "advanced",
            Enabled: true,
            Order: 220,
            Surface: "#brand-advanced-identity"),
        new(
            Key: "collect.scheduledWatchAndBatch",
            Section: "collection_brands",
            Title: "Lịch theo dõi định kỳ tự động, Nhập lô URL & Nhập dữ liệu NDJSON",
            Description: "Các công cụ thiết lập chu kỳ quét ngầm tự động, nạp hàng loạt URL theo lô và nhập tập tin lưu trữ NDJSON.",
            Tier: "advanced",
            Enabled: true,
            Order: 230,
            Surface: "#collect-advanced-watch")
    ];

    private static readonly Dictionary<string, FeatureCatalogItem> CanonicalByKey =
        DefaultItems.ToDictionary(i => i.Key, StringComparer.Ordinal);

    public static FeatureCatalogDocument Default => new(new FeatureModePolicy("basic", true), DefaultItems);

    public static bool IsKnownKey(string? key) =>
        !string.IsNullOrWhiteSpace(key) && CanonicalByKey.ContainsKey(key);

    public static FeatureCatalogDocument MergeWithDefaults(
        FeatureModePolicy? modePolicy,
        IEnumerable<FeatureCatalogItemOverride>? overrides,
        bool strictValidation = false)
    {
        var normalizedMode = (modePolicy ?? new FeatureModePolicy()).Normalize();
        var map = new Dictionary<string, FeatureCatalogItemOverride>(StringComparer.Ordinal);

        if (overrides != null)
        {
            foreach (var ov in overrides)
            {
                if (ov == null || string.IsNullOrWhiteSpace(ov.Key))
                {
                    if (strictValidation) throw new ArgumentException("Thiếu mã định danh tính năng (key).");
                    continue;
                }
                var key = ov.Key.Trim();
                if (!CanonicalByKey.TryGetValue(key, out var canonical))
                {
                    if (strictValidation) throw new ArgumentException($"Mã tính năng không tồn tại trong danh mục: {key}");
                    continue;
                }
                var tier = (ov.Tier ?? "").Trim().ToLowerInvariant();
                if (tier is not ("core" or "advanced"))
                {
                    if (strictValidation) throw new ArgumentException($"Phân loại tier của '{key}' chỉ nhận 'core' hoặc 'advanced'.");
                    tier = canonical.Tier;
                }
                if (canonical.CoreLocked && (!ov.Enabled || tier != "core"))
                {
                    if (strictValidation)
                        throw new ArgumentException($"Tính năng nền tảng '{canonical.Title}' ({key}) là khung điều hướng bắt buộc nên luôn bật ở nhóm Chức năng chính (core).");
                    tier = "core";
                }
                var order = ov.Order is { } o ? Math.Clamp(o, 1, 9999) : canonical.Order;
                map[key] = new FeatureCatalogItemOverride(key, tier, canonical.CoreLocked || ov.Enabled, order);
            }
        }

        var merged = DefaultItems
            .Select(def =>
            {
                if (!map.TryGetValue(def.Key, out var ov)) return def;
                return def with
                {
                    Tier = def.CoreLocked ? "core" : ov.Tier,
                    Enabled = def.CoreLocked || ov.Enabled,
                    Order = ov.Order ?? def.Order
                };
            })
            .OrderBy(i => i.Order)
            .ThenBy(i => i.Key, StringComparer.Ordinal)
            .ToArray();

        return new FeatureCatalogDocument(normalizedMode, merged);
    }

    public static FeatureCatalogSummary BuildSummary(FeatureCatalogDocument doc)
    {
        var items = doc.Items;
        return new FeatureCatalogSummary(
            Total: items.Length,
            CoreCount: items.Count(i => i.Tier == "core"),
            AdvancedCount: items.Count(i => i.Tier == "advanced"),
            DisabledCount: items.Count(i => !i.Enabled),
            VisibleInBasicCount: items.Count(i => i.Enabled && i.Tier == "core"),
            VisibleInAdvancedCount: items.Count(i => i.Enabled));
    }

    public static FeatureCatalogStoredState ToStoredState(FeatureCatalogDocument doc) => new(
        doc.ModePolicy.Normalize(),
        doc.Items
            .Select(i => new FeatureCatalogItemOverride(
                i.Key,
                i.Tier,
                i.Enabled,
                CanonicalByKey.TryGetValue(i.Key, out var def) && def.Order == i.Order ? null : i.Order))
            .Where(ov => !CanonicalByKey.TryGetValue(ov.Key, out var def) ||
                ov.Tier != def.Tier || ov.Enabled != def.Enabled || ov.Order != null)
            .ToArray());
}
