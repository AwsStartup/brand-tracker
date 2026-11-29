using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public sealed record SiteIdentitySettings(
    string BrandName = "BrandTracker",
    string BrandTagline = "Theo dõi vấn đề & đề xuất cải thiện thương hiệu có bằng chứng",
    bool AnnouncementEnabled = false,
    string AnnouncementTone = "primary",
    string AnnouncementText = "Ra mắt gói Business đa ghế dùng chung hạn mức & phân quyền Kanban RBAC cho đội ngũ thương hiệu.",
    string AnnouncementCtaLabel = "Xem bảng giá",
    string AnnouncementCtaUrl = "/pricing",
    string SupportEmail = "support@brandtracker.vn",
    string CopyrightText = "© 2026 BrandTracker · Quản trị vấn đề & giải pháp thương hiệu dựa trên bằng chứng.");

public sealed record LandingContentSettings(
    string HeroBadge = "BRAND ISSUE TRACKING & EVIDENCE-LINKED CRM",
    string HeroTitle = "Theo dõi Vấn đề Thương hiệu & Đề xuất Giải pháp",
    string HeroAccent = "Dựa Trên Bằng Chứng Gốc",
    string HeroSubtitle = "Thiết lập nhận diện thương hiệu, thu gom phản hồi công khai tự động hoặc thủ công từ mạng xã hội, đối chiếu trích dẫn nguyên văn và điều phối hành động khắc phục trên không gian CRM riêng tư.",
    string PrimaryCtaLabel = "Bắt đầu miễn phí",
    string SecondaryCtaLabel = "Đăng nhập hệ thống",
    string WorkflowTitle = "4 Bước Từ Nhận Diện Đến Giải Quyết Vấn Đề",
    string Step1Title = "Nhận diện thương hiệu",
    string Step1Desc = "Thiết lập hồ sơ thương hiệu, sản phẩm hoặc cá nhân cùng từ khóa chính, bí danh và từ khóa loại trừ nhiễu.",
    string Step2Title = "Thu gom tự động / thủ công",
    string Step2Desc = "Cài lịch theo dõi định kỳ tự động hoặc nhập URL/từ khóa để thu thập trực tiếp bài đăng và cây bình luận công khai.",
    string Step3Title = "Phân tích & Bằng chứng",
    string Step3Desc = "Tổng hợp vấn đề nổi cộm, tách bạch trích dẫn gốc, ý kiến phản biện và đề xuất cải thiện có kiểm chứng nguồn.",
    string Step4Title = "Xử lý trên CRM riêng tư",
    string Step4Desc = "Chuyển phát hiện thành hồ sơ vấn đề CRM, điều phối trên bảng Kanban, lịch FullCalendar và lưu vết xử lý.",
    string CtaBannerTitle = "Bắt đầu bảo vệ uy tín thương hiệu bằng dữ liệu thực tế!",
    string CtaBannerSubtitle = "Đăng ký tài khoản miễn phí trong 30 giây và chuyển ngay vào Dashboard điều hành.");

public sealed record PricingAuthContentSettings(
    string PricingBadge = "BẢNG SO SÁNH TÍNH NĂNG & HẠN MỨC",
    string PricingHeadline = "Chọn gói phù hợp với quy mô theo dõi thương hiệu",
    string PricingCycleNote = "Không tự động gia hạn",
    string AuthHeroTitle = "Nhận diện Vấn đề Thương hiệu & Hành động Dựa Trên Bằng Chứng",
    string AuthHeroSubtitle = "Thu gom hội thoại công khai tự động hoặc thủ công, đối chiếu nguyên văn trích dẫn gốc và điều phối kế hoạch xử lý trên không gian CRM riêng tư.",
    string SignInSubtitle = "Truy cập không gian quản trị vấn đề thương hiệu BrandTracker",
    string SignUpSubtitle = "Khởi tạo không gian theo dõi thương hiệu & CRM riêng tư miễn phí",
    string LandingFaq1Q = "Dữ liệu thương hiệu và hồ sơ vấn đề CRM có bị chia sẻ chéo không?",
    string LandingFaq1A = "Không. Hồ sơ thương hiệu, vấn đề, hành động và bằng chứng đã ghim trong CRM được ràng buộc khóa ngoại trực tiếp theo từng tài khoản sở hữu; quản trị viên hệ thống cũng không có quyền đọc hộ dữ liệu CRM cá nhân của bạn.",
    string LandingFaq2Q = "Sự khác nhau giữa chế độ Cơ bản và Nâng cao là gì?",
    string LandingFaq2A = "Chế độ Cơ bản dẫn dắt gọn theo 4 bước chuẩn (Nhận diện → Thu gom → Phân tích → Xử lý CRM). Khi bật nút Nâng cao trên thanh Header, toàn bộ bộ lọc nâng cao, đồ thị mạng bằng chứng 2D/3D và chẩn đoán nguồn sẽ mở ra trên cùng dữ liệu.",
    string LandingFaq3Q = "Hạn mức lượt nghiên cứu được tính như thế nào?",
    string LandingFaq3A = "Chỉ các thao tác tìm kiếm/tổng hợp mới và thu thập trực tiếp mới tính vào hạn mức. Việc đọc lại lịch sử báo cáo, tra cứu từ khóa trong thư viện Hội thoại hoặc quản lý Kanban/Lịch CRM hoàn toàn không trừ lượt.",
    string PricingFaq1Q = "Một lượt nghiên cứu được tính thế nào?",
    string PricingFaq1A = "Hạn mức dùng chung cho tìm vấn đề, tạo câu trả lời tổng hợp và tìm trực tiếp. Câu trả lời lấy lại từ cache, đọc lịch sử, quản lý CRM và tìm từ khóa trong Hội thoại không trừ lượt.",
    string PricingFaq2Q = "Thời hạn và mua nối tiếp kỳ hoạt động ra sao?",
    string PricingFaq2A = "Kỳ trả phí bắt đầu ngay khi đơn được xác nhận thanh toán. Mua lại cùng gói sẽ xếp lịch nối tiếp kỳ hiện tại mà không tự động trừ tiền thẻ hay tài khoản ngân hàng.",
    string PricingFaq3Q = "Mã ưu đãi và đối soát SePay / VNPay",
    string PricingFaq3A = "Nhập mã ưu đãi ở bước kiểm tra giá để xem rõ giá gốc, mức giảm và số tiền thanh toán cuối cùng trước khi tạo mã VietQR hoặc chuyển sang cổng VNPay Sandbox.");

public sealed record CommercialPolicySettings(
    bool RegistrationEnabled = true,
    int FreeSearchLimit = 5,
    int OrderExpiryHours = 24,
    int InviteDefaultExpiryHours = 168,
    int DefaultBusinessSeats = 5,
    int DefaultBusinessMaxSeats = 50,
    int DefaultExtraSeatPriceVnd = 99000);

public sealed record WorkspaceLimitsSettings(
    int MaxBrandsPerWorkspace = 100,
    int MaxCasesPerWorkspace = 2000,
    int MaxActionsPerCase = 50,
    string DefaultDashboardDays = "14",
    string DefaultWorkspaceMode = "basic",
    string EmptyBrandHint = "Tạo thương hiệu đầu tiên để thiết lập bộ từ khóa nhận diện và bắt đầu thu gom phản hồi công khai.",
    string EmptyCaseHint = "Chuyển một phát hiện có trích dẫn gốc từ trang Phân tích hoặc tạo hồ sơ vấn đề mới để theo dõi trên bảng Kanban.");

public static class SiteSettingsEndpoints
{
    public static void MapSiteSettingsEndpoints(this WebApplication app)
    {
        app.MapGet("/api/config/public", (SiteSettingsService service, BillingGatewayConfiguration billingCfg, OAuthGatewayConfiguration? oauthCfg, FeatureCatalogPolicies? featureCatalog, CancellationToken ct) =>
            service.ReadPublicAsync(billingCfg, ct, oauthCfg, featureCatalog));

        app.MapGet("/api/admin/site-settings", (HttpContext c, SiteSettingsService service, CancellationToken ct) =>
            service.ListAsync(BusinessEndpoints.UserId(c), ct));

        app.MapPost("/api/admin/site-settings/{kind}/validate", async (string kind, SystemConfigInput input, HttpContext c, SiteSettingsService service, CancellationToken ct) =>
        {
            await service.RequireAdminAsync(BusinessEndpoints.UserId(c), ct);
            return new { Valid = true, Values = SiteSettingsService.Normalize(kind, input.Values) };
        });

        app.MapPost("/api/admin/site-settings/{kind}/draft", (string kind, SystemConfigInput input, HttpContext c, SiteSettingsService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), kind, input, false, ct));

        app.MapPost("/api/admin/site-settings/{kind}/publish", (string kind, SystemConfigInput input, HttpContext c, SiteSettingsService service, CancellationToken ct) =>
            service.SaveAsync(BusinessEndpoints.UserId(c), kind, input, true, ct));

        app.MapPost("/api/admin/site-settings/{kind}/rollback", (string kind, SystemConfigRollback input, HttpContext c, SiteSettingsService service, CancellationToken ct) =>
            service.RollbackAsync(BusinessEndpoints.UserId(c), kind, input, ct));
    }
}

public sealed class SiteSettingsService(
    ProblemDbContext db,
    BusinessOptions defaultBusiness,
    BillingGatewayConfiguration? billingCfg = null)
{
    public static readonly HashSet<string> SupportedKinds = new(StringComparer.Ordinal)
    {
        "site-identity",
        "landing-content",
        "pricing-auth-content",
        "commercial-policy",
        "workspace-limits"
    };

    public async Task RequireAdminAsync(Guid actor, CancellationToken ct)
    {
        if (!await db.BusinessUsers.AnyAsync(u => u.Id == actor && u.Role == "Admin" && !u.Disabled, ct))
            throw new BusinessException(403, "Chỉ quản trị viên đang hoạt động được cấu hình hệ thống.");
    }

    private CommercialPolicySettings DefaultCommercial() => new(
        RegistrationEnabled: defaultBusiness.RegistrationEnabled,
        FreeSearchLimit: Math.Clamp(defaultBusiness.FreeSearchLimit, 0, 1000),
        OrderExpiryHours: Math.Clamp(defaultBusiness.OrderExpiryHours > 0 ? defaultBusiness.OrderExpiryHours : 24, 1, 168),
        InviteDefaultExpiryHours: 168,
        DefaultBusinessSeats: 5,
        DefaultBusinessMaxSeats: 50,
        DefaultExtraSeatPriceVnd: 99000);

    public async Task<object> ReadPublicAsync(BillingGatewayConfiguration gateways, CancellationToken ct, OAuthGatewayConfiguration? oauthCfg = null, FeatureCatalogPolicies? featureCatalog = null)
    {
        var published = await LoadPublishedMapAsync(ct);
        var identity = Decode(published, "site-identity", new SiteIdentitySettings());
        var landing = Decode(published, "landing-content", new LandingContentSettings());
        var pricingAuth = Decode(published, "pricing-auth-content", new PricingAuthContentSettings());
        var limits = Decode(published, "workspace-limits", new WorkspaceLimitsSettings());
        var commercial = Decode(published, "commercial-policy", DefaultCommercial());
        var (effectiveBiz, effectiveVnPay) = gateways.Resolve();
        var catalogSnap = featureCatalog == null ? null : await featureCatalog.ReadAsync(ct);

        return new
        {
            Identity = identity,
            Landing = landing,
            PricingAuth = pricingAuth,
            WorkspaceLimits = limits,
            OAuth = oauthCfg?.ReadPublicProviders(defaultBusiness.Enabled, effectiveBiz.RegistrationEnabled),
            FeatureCatalog = catalogSnap == null ? null : FeatureCatalogEndpoints.FormatPublicPayload(catalogSnap),
            Commercial = new
            {
                RegistrationEnabled = effectiveBiz.RegistrationEnabled,
                FreeSearchLimit = effectiveBiz.FreeSearchLimit,
                OrderExpiryHours = effectiveBiz.OrderExpiryHours,
                commercial.InviteDefaultExpiryHours,
                commercial.DefaultBusinessSeats,
                commercial.DefaultBusinessMaxSeats,
                commercial.DefaultExtraSeatPriceVnd,
                CheckoutEnabled = effectiveBiz.CheckoutEnabled && (effectiveBiz.PaymentReady || effectiveVnPay.Ready)
            }
        };
    }

    public async Task<object> ListAsync(Guid actor, CancellationToken ct)
    {
        await RequireAdminAsync(actor, ct);
        var historyRows = await db.Set<SystemConfigRevision>().AsNoTracking()
            .Where(r => SupportedKinds.Contains(r.Kind))
            .OrderByDescending(r => r.CreatedUtc).ThenByDescending(r => r.Revision)
            .Take(150)
            .ToArrayAsync(ct);
        var pointers = await db.Set<SystemConfigPointer>().AsNoTracking()
            .Where(p => SupportedKinds.Contains(p.Kind))
            .ToDictionaryAsync(p => p.Kind, p => p.Revision, ct);
        var published = await LoadPublishedMapAsync(ct);

        object[] History(string kind) => historyRows
            .Where(r => r.Kind == kind)
            .Select(r => (object)new { r.Revision, r.CreatedUtc, Actor = r.ActorId, r.State, r.Hash, r.RestoredFrom })
            .ToArray();

        var identity = Decode(published, "site-identity", new SiteIdentitySettings());
        var landing = Decode(published, "landing-content", new LandingContentSettings());
        var pricingAuth = Decode(published, "pricing-auth-content", new PricingAuthContentSettings());
        var commercial = Decode(published, "commercial-policy", DefaultCommercial());
        var limits = Decode(published, "workspace-limits", new WorkspaceLimitsSettings());

        var groups = new List<ConfigGroup>
        {
            new(
                "site-identity",
                "Thương hiệu & Thanh thông báo",
                "Quản lý tên hệ thống, thông báo nổi toàn trang, email hỗ trợ và dòng bản quyền chân trang. Xuất bản có hiệu lực ngay trên Web Product.",
                "Immediate",
                "Available",
                pointers.GetValueOrDefault("site-identity"),
                EvidencePolicies.Hash("site-identity", JsonSerializer.Serialize(identity, Intelligence.Json)),
                [
                    new("brandName", "Tên hệ thống", "text", identity.BrandName, "Hiển thị trên Header, Trang chủ, Đăng nhập và Chân trang (tối đa 60 ký tự)."),
                    new("brandTagline", "Khẩu hiệu định vị", "text", identity.BrandTagline, "Hiển thị cạnh tên thương hiệu ở chân trang không gian làm việc."),
                    new("announcementEnabled", "Bật thanh thông báo toàn hệ thống", "boolean", identity.AnnouncementEnabled, "Hiển thị dải thông báo nổi ở đầu Trang chủ, Bảng giá và Không gian làm việc."),
                    new("announcementTone", "Sắc thái thông báo", "select", identity.AnnouncementTone, Options: [
                        new { value = "primary", label = "Xanh tiêu chuẩn (Primary)" },
                        new { value = "success", label = "Xanh lá tích cực (Success)" },
                        new { value = "warning", label = "Vàng lưu ý (Warning)" },
                        new { value = "info", label = "Xanh thông tin (Info)" }
                    ]),
                    new("announcementText", "Nội dung thông báo", "textarea", identity.AnnouncementText, "Ngắn gọn, rõ ràng (tối đa 280 ký tự)."),
                    new("announcementCtaLabel", "Nhãn nút trên thông báo", "text", identity.AnnouncementCtaLabel, "Để trống nếu chỉ hiển thị văn bản thông báo."),
                    new("announcementCtaUrl", "Đường dẫn nút thông báo", "text", identity.AnnouncementCtaUrl, "Chỉ nhận đường dẫn nội bộ bắt đầu bằng / (ví dụ /pricing) hoặc URL https://."),
                    new("supportEmail", "Email hỗ trợ khách hàng", "text", identity.SupportEmail, "Địa chỉ liên hệ hiển thị trong phần hỗ trợ và chân trang."),
                    new("copyrightText", "Bản quyền chân trang Landing", "text", identity.CopyrightText, "Hiển thị ở footer trang chủ công khai.")
                ],
                History("site-identity")),

            new(
                "landing-content",
                "Nội dung Trang chủ (CMS)",
                "Chỉnh sửa trực tiếp tiêu đề Hero, nút kêu gọi hành động, 4 bước quy trình vàng và biểu ngữ chuyển đổi trên trang chủ công khai (/landing).",
                "Immediate",
                "Available",
                pointers.GetValueOrDefault("landing-content"),
                EvidencePolicies.Hash("landing-content", JsonSerializer.Serialize(landing, Intelligence.Json)),
                [
                    new("heroBadge", "Nhãn huy hiệu Hero", "text", landing.HeroBadge, "Dòng chữ in hoa phía trên tiêu đề chính."),
                    new("heroTitle", "Tiêu đề chính Trang chủ", "text", landing.HeroTitle, "Dòng chính của tiêu đề H1 trên màn chào mừng."),
                    new("heroAccent", "Cụm tiêu đề nhấn màu", "text", landing.HeroAccent, "Dòng nhấn nổi bật ngay bên dưới tiêu đề chính."),
                    new("heroSubtitle", "Mô tả dẫn nhập Hero", "textarea", landing.HeroSubtitle, "Tóm tắt giá trị cốt lõi của sản phẩm (tối đa 360 ký tự)."),
                    new("primaryCtaLabel", "Nút hành động chính", "text", landing.PrimaryCtaLabel),
                    new("secondaryCtaLabel", "Nút hành động phụ", "text", landing.SecondaryCtaLabel),
                    new("workflowTitle", "Tiêu đề khu vực 4 bước", "text", landing.WorkflowTitle),
                    new("step1Title", "Bước 1 · Tiêu đề", "text", landing.Step1Title),
                    new("step1Desc", "Bước 1 · Mô tả", "textarea", landing.Step1Desc),
                    new("step2Title", "Bước 2 · Tiêu đề", "text", landing.Step2Title),
                    new("step2Desc", "Bước 2 · Mô tả", "textarea", landing.Step2Desc),
                    new("step3Title", "Bước 3 · Tiêu đề", "text", landing.Step3Title),
                    new("step3Desc", "Bước 3 · Mô tả", "textarea", landing.Step3Desc),
                    new("step4Title", "Bước 4 · Tiêu đề", "text", landing.Step4Title),
                    new("step4Desc", "Bước 4 · Mô tả", "textarea", landing.Step4Desc),
                    new("ctaBannerTitle", "Tiêu đề biểu ngữ cuối trang", "text", landing.CtaBannerTitle),
                    new("ctaBannerSubtitle", "Mô tả biểu ngữ cuối trang", "textarea", landing.CtaBannerSubtitle)
                ],
                History("landing-content")),

            new(
                "pricing-auth-content",
                "Nội dung Bảng giá, FAQ & Đăng nhập",
                "Cấu hình tiêu đề Bảng giá (/pricing), thông điệp màn Đăng nhập/Đăng ký (/sign-in, /sign-up) và bộ câu hỏi thường gặp (FAQ).",
                "Immediate",
                "Available",
                pointers.GetValueOrDefault("pricing-auth-content"),
                EvidencePolicies.Hash("pricing-auth-content", JsonSerializer.Serialize(pricingAuth, Intelligence.Json)),
                [
                    new("pricingBadge", "Huy hiệu đầu Bảng giá", "text", pricingAuth.PricingBadge),
                    new("pricingHeadline", "Tiêu đề chính Bảng giá", "text", pricingAuth.PricingHeadline),
                    new("pricingCycleNote", "Ghi chú chu kỳ thanh toán", "text", pricingAuth.PricingCycleNote),
                    new("authHeroTitle", "Tiêu đề cột giới thiệu Đăng nhập", "text", pricingAuth.AuthHeroTitle),
                    new("authHeroSubtitle", "Mô tả cột giới thiệu Đăng nhập", "textarea", pricingAuth.AuthHeroSubtitle),
                    new("signInSubtitle", "Phụ đề biểu mẫu Đăng nhập", "text", pricingAuth.SignInSubtitle),
                    new("signUpSubtitle", "Phụ đề biểu mẫu Đăng ký", "text", pricingAuth.SignUpSubtitle),
                    new("landingFaq1Q", "FAQ Trang chủ 1 · Câu hỏi", "text", pricingAuth.LandingFaq1Q),
                    new("landingFaq1A", "FAQ Trang chủ 1 · Trả lời", "textarea", pricingAuth.LandingFaq1A),
                    new("landingFaq2Q", "FAQ Trang chủ 2 · Câu hỏi", "text", pricingAuth.LandingFaq2Q),
                    new("landingFaq2A", "FAQ Trang chủ 2 · Trả lời", "textarea", pricingAuth.LandingFaq2A),
                    new("landingFaq3Q", "FAQ Trang chủ 3 · Câu hỏi", "text", pricingAuth.LandingFaq3Q),
                    new("landingFaq3A", "FAQ Trang chủ 3 · Trả lời", "textarea", pricingAuth.LandingFaq3A),
                    new("pricingFaq1Q", "FAQ Bảng giá 1 · Câu hỏi", "text", pricingAuth.PricingFaq1Q),
                    new("pricingFaq1A", "FAQ Bảng giá 1 · Trả lời", "textarea", pricingAuth.PricingFaq1A),
                    new("pricingFaq2Q", "FAQ Bảng giá 2 · Câu hỏi", "text", pricingAuth.PricingFaq2Q),
                    new("pricingFaq2A", "FAQ Bảng giá 2 · Trả lời", "textarea", pricingAuth.PricingFaq2A),
                    new("pricingFaq3Q", "FAQ Bảng giá 3 · Câu hỏi", "text", pricingAuth.PricingFaq3Q),
                    new("pricingFaq3A", "FAQ Bảng giá 3 · Trả lời", "textarea", pricingAuth.PricingFaq3A)
                ],
                History("pricing-auth-content")),

            new(
                "commercial-policy",
                "Chính sách Thương mại & Đăng ký",
                "Điều chỉnh mở/đóng đăng ký tài khoản mới, hạn mức lượt nghiên cứu miễn phí mỗi tháng, thời hạn giữ đơn chờ thanh toán và thông số mặc định gói Business.",
                "Immediate",
                "Available",
                pointers.GetValueOrDefault("commercial-policy"),
                EvidencePolicies.Hash("commercial-policy", JsonSerializer.Serialize(commercial, Intelligence.Json)),
                [
                    new("registrationEnabled", "Cho phép đăng ký tài khoản mới", "boolean", commercial.RegistrationEnabled, "Khi tắt, API /api/account/register sẽ từ chối tạo tài khoản mới; tài khoản hiện có vẫn đăng nhập bình thường."),
                    new("freeSearchLimit", "Hạn mức lượt miễn phí / tháng UTC", "number", commercial.FreeSearchLimit, "Áp dụng cho tài khoản chưa có gói trả phí đang hoạt động.", 0, 1000),
                    new("orderExpiryHours", "Thời hạn giữ đơn chờ thanh toán (giờ)", "number", commercial.OrderExpiryHours, "Áp dụng cho đơn hàng mới tạo chờ quét VietQR hoặc VNPay.", 1, 168),
                    new("inviteDefaultExpiryHours", "Thời hạn link mời thành viên mặc định (giờ)", "number", commercial.InviteDefaultExpiryHours, "Thời gian hiệu lực gợi ý khi chủ gói Business tạo liên kết mời nhân sự.", 1, 720),
                    new("defaultBusinessSeats", "Số ghế mặc định mẫu gói Business", "number", commercial.DefaultBusinessSeats, "Thông số điền sẵn khi tạo gói Business mới trong trang Gói dịch vụ.", 2, 500),
                    new("defaultBusinessMaxSeats", "Trần mở rộng ghế mặc định gói Business", "number", commercial.DefaultBusinessMaxSeats, "Phải lớn hơn hoặc bằng số ghế mặc định.", 2, 5000),
                    new("defaultExtraSeatPriceVnd", "Đơn giá mua thêm 1 ghế / kỳ mặc định (VND)", "number", commercial.DefaultExtraSeatPriceVnd, "Điền sẵn khi cấu hình gói Business đa ghế.", 0, 50000000)
                ],
                History("commercial-policy")),

            new(
                "workspace-limits",
                "Hạn mức CRM & Trải nghiệm Mặc định",
                "Thiết lập trần bản ghi an toàn cho mỗi không gian làm việc, kỳ xem Dashboard mặc định và nội dung hướng dẫn trạng thái rỗng.",
                "Immediate",
                "Available",
                pointers.GetValueOrDefault("workspace-limits"),
                EvidencePolicies.Hash("workspace-limits", JsonSerializer.Serialize(limits, Intelligence.Json)),
                [
                    new("maxBrandsPerWorkspace", "Số thương hiệu tối đa / không gian", "number", limits.MaxBrandsPerWorkspace, "Bảo vệ hiệu năng danh bạ thương hiệu trên mỗi workspace.", 5, 1000),
                    new("maxCasesPerWorkspace", "Số hồ sơ vấn đề CRM tối đa / không gian", "number", limits.MaxCasesPerWorkspace, "Giới hạn tổng hồ sơ vấn đề đang lưu trên mỗi workspace.", 20, 20000),
                    new("maxActionsPerCase", "Số đầu việc tối đa / hồ sơ vấn đề", "number", limits.MaxActionsPerCase, "Giới hạn số đầu việc Kanban trong một hồ sơ CRM.", 5, 200),
                    new("defaultDashboardDays", "Chu kỳ thống kê Dashboard mặc định", "select", limits.DefaultDashboardDays, Options: [
                        new { value = "7", label = "7 ngày gần nhất" },
                        new { value = "14", label = "14 ngày gần nhất" },
                        new { value = "30", label = "30 ngày gần nhất" }
                    ]),
                    new("defaultWorkspaceMode", "Chế độ giao diện mặc định", "select", limits.DefaultWorkspaceMode, Options: [
                        new { value = "basic", label = "Cơ bản (Tinh gọn 4 bước)" },
                        new { value = "advanced", label = "Nâng cao (Đầy đủ công cụ & đồ thị)" }
                    ]),
                    new("emptyBrandHint", "Hướng dẫn khi chưa có thương hiệu", "textarea", limits.EmptyBrandHint),
                    new("emptyCaseHint", "Hướng dẫn khi bảng CRM chưa có vấn đề", "textarea", limits.EmptyCaseHint)
                ],
                History("workspace-limits"))
        };

        return new { Groups = groups };
    }

    public static string Normalize(string kind, Dictionary<string, JsonElement>? values)
    {
        if (!SupportedKinds.Contains(kind))
            throw new ArgumentException("Nhóm cấu hình hệ thống không hợp lệ: " + kind);
        if (values == null)
            throw new ArgumentException("Dữ liệu cấu hình không được để trống.");

        string Text(string key, int max, bool allowEmpty = false, bool multiline = false)
        {
            if (!values.TryGetValue(key, out var el) || el.ValueKind != JsonValueKind.String)
                throw new ArgumentException("Thiếu hoặc sai kiểu chuỗi cho trường: " + key);
            var raw = (el.GetString() ?? "").Replace("\r\n", "\n").Replace('\r', '\n');
            if (!multiline) raw = raw.Replace('\n', ' ');
            var trimmed = raw.Trim();
            if (!allowEmpty && trimmed.Length == 0)
                throw new ArgumentException("Trường không được để trống: " + key);
            if (trimmed.Length > max)
                throw new ArgumentException($"Trường '{key}' vượt quá giới hạn {max} ký tự.");
            return trimmed;
        }

        int Number(string key, int min, int max)
        {
            if (!values.TryGetValue(key, out var el) || el.ValueKind != JsonValueKind.Number || !el.TryGetInt32(out var v) || v < min || v > max)
                throw new ArgumentException($"Giá trị ngoài giới hạn ({min}–{max}): {key}");
            return v;
        }

        bool Boolean(string key)
        {
            if (!values.TryGetValue(key, out var el) || el.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                throw new ArgumentException("Cần giá trị bật hoặc tắt cho trường: " + key);
            return el.GetBoolean();
        }

        string Choice(string key, params string[] allowed)
        {
            var s = Text(key, 40);
            if (!allowed.Contains(s, StringComparer.Ordinal))
                throw new ArgumentException("Giá trị lựa chọn không hợp lệ: " + key);
            return s;
        }

        void EnsureExactKeys(params string[] expected)
        {
            if (values.Count != expected.Length || values.Keys.Except(expected, StringComparer.Ordinal).Any())
                throw new ArgumentException("Cần đầy đủ trường cấu hình hợp lệ; không nhận trường bổ sung.");
        }

        if (kind == "site-identity")
        {
            EnsureExactKeys("brandName", "brandTagline", "announcementEnabled", "announcementTone", "announcementText",
                "announcementCtaLabel", "announcementCtaUrl", "supportEmail", "copyrightText");
            var ctaUrl = Text("announcementCtaUrl", 160, allowEmpty: true);
            if (ctaUrl.Length > 0)
            {
                var validInternal = ctaUrl.StartsWith('/') && !ctaUrl.StartsWith("//", StringComparison.Ordinal);
                var validHttps = Uri.TryCreate(ctaUrl, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps;
                if (!validInternal && !validHttps)
                    throw new ArgumentException("Đường dẫn nút thông báo chỉ chấp nhận đường dẫn nội bộ (/...) hoặc HTTPS.");
            }
            var email = Text("supportEmail", 120);
            if (!email.Contains('@') || email.StartsWith('@') || email.EndsWith('@'))
                throw new ArgumentException("Email hỗ trợ không đúng định dạng.");

            var payload = new SiteIdentitySettings(
                BrandName: Text("brandName", 60),
                BrandTagline: Text("brandTagline", 160),
                AnnouncementEnabled: Boolean("announcementEnabled"),
                AnnouncementTone: Choice("announcementTone", "primary", "success", "warning", "info"),
                AnnouncementText: Text("announcementText", 280, allowEmpty: true, multiline: true),
                AnnouncementCtaLabel: Text("announcementCtaLabel", 50, allowEmpty: true),
                AnnouncementCtaUrl: ctaUrl,
                SupportEmail: email,
                CopyrightText: Text("copyrightText", 180));
            return JsonSerializer.Serialize(payload, Intelligence.Json);
        }

        if (kind == "landing-content")
        {
            EnsureExactKeys("heroBadge", "heroTitle", "heroAccent", "heroSubtitle", "primaryCtaLabel", "secondaryCtaLabel",
                "workflowTitle", "step1Title", "step1Desc", "step2Title", "step2Desc", "step3Title", "step3Desc",
                "step4Title", "step4Desc", "ctaBannerTitle", "ctaBannerSubtitle");
            var payload = new LandingContentSettings(
                HeroBadge: Text("heroBadge", 90),
                HeroTitle: Text("heroTitle", 140),
                HeroAccent: Text("heroAccent", 100),
                HeroSubtitle: Text("heroSubtitle", 360, multiline: true),
                PrimaryCtaLabel: Text("primaryCtaLabel", 50),
                SecondaryCtaLabel: Text("secondaryCtaLabel", 50),
                WorkflowTitle: Text("workflowTitle", 120),
                Step1Title: Text("step1Title", 70),
                Step1Desc: Text("step1Desc", 220, multiline: true),
                Step2Title: Text("step2Title", 70),
                Step2Desc: Text("step2Desc", 220, multiline: true),
                Step3Title: Text("step3Title", 70),
                Step3Desc: Text("step3Desc", 220, multiline: true),
                Step4Title: Text("step4Title", 70),
                Step4Desc: Text("step4Desc", 220, multiline: true),
                CtaBannerTitle: Text("ctaBannerTitle", 140),
                CtaBannerSubtitle: Text("ctaBannerSubtitle", 220, multiline: true));
            return JsonSerializer.Serialize(payload, Intelligence.Json);
        }

        if (kind == "pricing-auth-content")
        {
            EnsureExactKeys("pricingBadge", "pricingHeadline", "pricingCycleNote", "authHeroTitle", "authHeroSubtitle",
                "signInSubtitle", "signUpSubtitle", "landingFaq1Q", "landingFaq1A", "landingFaq2Q", "landingFaq2A",
                "landingFaq3Q", "landingFaq3A", "pricingFaq1Q", "pricingFaq1A", "pricingFaq2Q", "pricingFaq2A",
                "pricingFaq3Q", "pricingFaq3A");
            var payload = new PricingAuthContentSettings(
                PricingBadge: Text("pricingBadge", 80),
                PricingHeadline: Text("pricingHeadline", 140),
                PricingCycleNote: Text("pricingCycleNote", 90),
                AuthHeroTitle: Text("authHeroTitle", 140),
                AuthHeroSubtitle: Text("authHeroSubtitle", 280, multiline: true),
                SignInSubtitle: Text("signInSubtitle", 140),
                SignUpSubtitle: Text("signUpSubtitle", 140),
                LandingFaq1Q: Text("landingFaq1Q", 160),
                LandingFaq1A: Text("landingFaq1A", 450, multiline: true),
                LandingFaq2Q: Text("landingFaq2Q", 160),
                LandingFaq2A: Text("landingFaq2A", 450, multiline: true),
                LandingFaq3Q: Text("landingFaq3Q", 160),
                LandingFaq3A: Text("landingFaq3A", 450, multiline: true),
                PricingFaq1Q: Text("pricingFaq1Q", 160),
                PricingFaq1A: Text("pricingFaq1A", 450, multiline: true),
                PricingFaq2Q: Text("pricingFaq2Q", 160),
                PricingFaq2A: Text("pricingFaq2A", 450, multiline: true),
                PricingFaq3Q: Text("pricingFaq3Q", 160),
                PricingFaq3A: Text("pricingFaq3A", 450, multiline: true));
            return JsonSerializer.Serialize(payload, Intelligence.Json);
        }

        if (kind == "commercial-policy")
        {
            EnsureExactKeys("registrationEnabled", "freeSearchLimit", "orderExpiryHours", "inviteDefaultExpiryHours",
                "defaultBusinessSeats", "defaultBusinessMaxSeats", "defaultExtraSeatPriceVnd");
            var defSeats = Number("defaultBusinessSeats", 2, 500);
            var maxSeats = Number("defaultBusinessMaxSeats", 2, 5000);
            if (maxSeats < defSeats)
                throw new ArgumentException("Trần mở rộng ghế mặc định phải lớn hơn hoặc bằng số ghế mặc định.");
            var payload = new CommercialPolicySettings(
                RegistrationEnabled: Boolean("registrationEnabled"),
                FreeSearchLimit: Number("freeSearchLimit", 0, 1000),
                OrderExpiryHours: Number("orderExpiryHours", 1, 168),
                InviteDefaultExpiryHours: Number("inviteDefaultExpiryHours", 1, 720),
                DefaultBusinessSeats: defSeats,
                DefaultBusinessMaxSeats: maxSeats,
                DefaultExtraSeatPriceVnd: Number("defaultExtraSeatPriceVnd", 0, 50_000_000));
            return JsonSerializer.Serialize(payload, Intelligence.Json);
        }

        EnsureExactKeys("maxBrandsPerWorkspace", "maxCasesPerWorkspace", "maxActionsPerCase",
            "defaultDashboardDays", "defaultWorkspaceMode", "emptyBrandHint", "emptyCaseHint");
        var limitsPayload = new WorkspaceLimitsSettings(
            MaxBrandsPerWorkspace: Number("maxBrandsPerWorkspace", 5, 1000),
            MaxCasesPerWorkspace: Number("maxCasesPerWorkspace", 20, 20000),
            MaxActionsPerCase: Number("maxActionsPerCase", 5, 200),
            DefaultDashboardDays: Choice("defaultDashboardDays", "7", "14", "30"),
            DefaultWorkspaceMode: Choice("defaultWorkspaceMode", "basic", "advanced"),
            EmptyBrandHint: Text("emptyBrandHint", 240, multiline: true),
            EmptyCaseHint: Text("emptyCaseHint", 240, multiline: true));
        return JsonSerializer.Serialize(limitsPayload, Intelligence.Json);
    }

    public Task<SystemConfigRevision> SaveAsync(Guid actor, string kind, SystemConfigInput input, bool publish, CancellationToken ct) =>
        AppendAsync(actor, kind, input.ExpectedRevision, Normalize(kind, input.Values), publish, null, ct);

    public async Task<SystemConfigRevision> RollbackAsync(Guid actor, string kind, SystemConfigRollback input, CancellationToken ct)
    {
        if (!SupportedKinds.Contains(kind))
            throw new ArgumentException("Nhóm cấu hình không hợp lệ.");
        await RequireAdminAsync(actor, ct);
        var previous = await db.Set<SystemConfigRevision>().AsNoTracking()
            .SingleOrDefaultAsync(r => r.Kind == kind && r.Revision == input.TargetRevision && r.State == "Published", ct)
            ?? throw new BusinessException(404, "Không tìm thấy phiên bản đã xuất bản.");
        var canonical = Normalize(kind, JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(previous.ValuesJson)!);
        return await AppendAsync(actor, kind, input.ExpectedRevision, canonical, true, input.TargetRevision, ct);
    }

    private async Task<SystemConfigRevision> AppendAsync(Guid actor, string kind, int expected, string json, bool publish, int? restoredFrom, CancellationToken ct)
    {
        if (expected < 0) throw new ArgumentException("Phiên bản không hợp lệ.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var resource = "system-config:" + kind;
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Configuration busy',1;",
            ct);
        await RequireAdminAsync(actor, ct);
        var pointer = await db.Set<SystemConfigPointer>().SingleOrDefaultAsync(p => p.Kind == kind, ct);
        if (pointer != null) await db.Entry(pointer).ReloadAsync(ct);
        if ((pointer?.Revision ?? 0) != expected)
            throw new BusinessException(409, "Cấu hình đã thay đổi. Hãy tải lại trước khi lưu.");

        var nextRev = (await db.Set<SystemConfigRevision>().Where(r => r.Kind == kind).MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1;
        var revision = new SystemConfigRevision
        {
            Kind = kind,
            Revision = nextRev,
            ValuesJson = json,
            Hash = EvidencePolicies.Hash(kind, json),
            State = publish ? "Published" : "Draft",
            ActorId = actor,
            RestoredFrom = restoredFrom
        };
        db.Add(revision);
        await db.SaveChangesAsync(ct);
        if (publish)
        {
            if (pointer == null) db.Add(new SystemConfigPointer { Kind = kind, Revision = revision.Revision });
            else pointer.Revision = revision.Revision;
        }
        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = publish ? (restoredFrom == null ? "SiteSettingsPublished" : "SiteSettingsRolledBack") : "SiteSettingsDrafted",
            Target = kind,
            Note = "revision=" + revision.Revision + "; hash=" + revision.Hash
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        if (publish && kind == "commercial-policy") billingCfg?.InvalidateCache();
        return revision;
    }

    private async Task<Dictionary<string, string>> LoadPublishedMapAsync(CancellationToken ct)
    {
        try
        {
            var rows = await (
                from p in db.Set<SystemConfigPointer>().AsNoTracking()
                join r in db.Set<SystemConfigRevision>().AsNoTracking()
                    on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                where SupportedKinds.Contains(p.Kind)
                select new { p.Kind, r.ValuesJson }
            ).ToListAsync(ct);
            return rows.ToDictionary(x => x.Kind, x => x.ValuesJson, StringComparer.Ordinal);
        }
        catch
        {
            return new Dictionary<string, string>(StringComparer.Ordinal);
        }
    }

    private static T Decode<T>(Dictionary<string, string> map, string kind, T fallback)
    {
        if (!map.TryGetValue(kind, out var json) || string.IsNullOrWhiteSpace(json))
            return fallback;
        try
        {
            return JsonSerializer.Deserialize<T>(json, Intelligence.Json) ?? fallback;
        }
        catch
        {
            return fallback;
        }
    }
}
