using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record PostIssueHint(
    string PrimaryArea,
    string AreaLabel,
    string SubAspect,
    string IssueTitle,
    int PainSignalCount,
    int WorkaroundCount,
    string SuggestedPriority);

public sealed record AspectSentimentBreakdown(
    string ImpactArea,
    string AreaLabel,
    string SuggestedOwnerRole,
    int NegativeCount,
    int MixedCount,
    int PositiveCount,
    int PainCount,
    int SharePercent,
    string? TopIssueTitle = null,
    int PostCount = 0);

public sealed record IssueEvidenceItem(
    string ContentId,
    string PostId,
    string Source,
    string? Author,
    bool IsRootPost,
    string Quote,
    string? Permalink,
    DateTime? PublishedUtc);

public sealed record IssueWorkaroundItem(
    string ContentId,
    string PostId,
    string Source,
    string? Author,
    string Quote,
    string? Permalink,
    DateTime? PublishedUtc);

public sealed record DetectedPostIssue(
    string IssueKey,
    string Title,
    string ImpactArea,
    string AreaLabel,
    string SubAspect,
    string SuggestedPriority,
    string SuggestedOwnerRole,
    string UrgencyReason,
    string[] RiskSignals,
    int PostCount,
    int EvidenceCount,
    int UniqueAuthors,
    bool IncludesRootPost,
    string Observation,
    string Inference,
    string Hypothesis,
    string ValidationStep,
    IssueEvidenceItem[] Evidence,
    IssueEvidenceItem[] CounterEvidence,
    IssueWorkaroundItem[] Workarounds,
    ResearchPlaybook Playbook,
    string[] HotspotPostIds);

public sealed record ThreadIssueDiagnosticResult(
    bool PostHasIssueSignal,
    string? PostImpactArea,
    string? PostAreaLabel,
    string? PostExcerpt,
    AspectSentimentBreakdown[] AspectBreakdown,
    DetectedPostIssue[] DetectedIssues,
    IssueWorkaroundItem[] Workarounds);

public sealed record CorpusHotspotPostView(
    string PostId,
    string Title,
    string Source,
    string Community,
    int CommentCount,
    int PainSignalCount,
    string PrimaryArea,
    string PrimaryAreaLabel,
    string TopIssueTitle,
    string SuggestedPriority,
    DateTime? RetrievedUtc);

public sealed record CorpusIssueRadarSummary(
    int AnalyzedPosts,
    int PostsWithIssues,
    int AnalyzedComments,
    int SkippedNoise,
    int NegativeOrMixedComments,
    int DetectedIssueClusters,
    int WorkaroundComments,
    int CounterpointComments);

public sealed record CorpusIssueRadarResult(
    ResolvedCorpusRadarTarget Target,
    CorpusIssueRadarSummary Summary,
    AspectSentimentBreakdown[] AspectMatrix,
    DetectedPostIssue[] Issues,
    CorpusHotspotPostView[] HotspotPosts);

public sealed record ResolvedCorpusRadarTarget(
    string Focus,
    string ResolutionSource,
    Guid? BrandId = null,
    string? BrandName = null);

/// <summary>
/// Deterministic, 0-token post &amp; comment issue extraction and 3-horizon actionable solution playbook engine.
/// Benchmarked against YouNet SocialHeat (ABSA), Kompa (3D Risk &amp; Hotspot Posts), Enterpret (Issue Archetypes &amp; Workarounds),
/// Dovetail (Verbatim Evidence vs. Counter-Evidence), and Sprinklr/Qualtrics (Closed-Loop CRM Remediation).
/// </summary>
public static partial class PostIssueDiagnostics
{
    public sealed record ArchetypeSpec(
        string Key,
        string ImpactArea,
        string SubAspect,
        string Title,
        string RootCauseTemplate,
        string ImmediateActionTitle,
        string ImmediateActionDetail,
        stringImmediateRole ImmediateRole,
        string SystemicActionTitle,
        string SystemicActionDetail,
        string VerificationActionTitle,
        string VerificationMetric,
        Regex Pattern);

    public readonly record struct stringImmediateRole(string Role);

    private static readonly string[] CanonicalAreas =
        ["CustomerSupport", "Pricing", "Product", "Communication", "Operations"];

    private static readonly ArchetypeSpec[] Archetypes =
    [
        new(
            Key: "support-unreachable",
            ImpactArea: "CustomerSupport",
            SubAspect: "Tổng đài & Tốc độ phản hồi CSKH",
            Title: "Khó liên hệ tổng đài CSKH, máy bận hoặc phản hồi khiếu nại chậm",
            RootCauseTemplate: "Lưu lượng yêu cầu tra cứu/khiếu nại dồn cục bộ vào kênh tổng đài hoặc thiếu cơ chế thông báo chủ động trước khi khách phải gọi lại nhiều lần.",
            ImmediateActionTitle: "Kích hoạt danh sách gọi lại (callback) & phản hồi ưu tiên trong 24h cho các yêu cầu tồn đọng",
            ImmediateActionDetail: "Rà soát các mã đơn/tài khoản phản ánh gọi nhiều lần không gặp tổng đài viên; chủ động liên hệ cập nhật trạng thái xử lý cụ thể.",
            ImmediateRole: new("Chăm sóc khách hàng (CSKH)"),
            SystemicActionTitle: "Bổ sung nhánh chuyển thẳng nhân viên cho sự cố khẩn và thông báo tiến độ tự động",
            SystemicActionDetail: "Tránh vòng lặp chatbot khi khách đã có mã khiếu nại quá hạn; tự động đẩy cảnh báo tiến độ qua SMS/Zalo/App.",
            VerificationActionTitle: "Kiểm chứng tỷ lệ phản ánh gọi nhỡ & thời gian phản hồi đầu tiên sau 7–14 ngày",
            VerificationMetric: "Giảm số bình luận phàn nàn tổng đài bận/chậm phản hồi trong chu kỳ thu thập tiếp theo trên BrandTracker.",
            Pattern: Rx(@"\b(tổng đài|gọi không nghe|báo bận|máy bận|ngắt máy|giữ máy|không\s+(ai\s+)?(nghe|bắt máy|trả lời|hỗ trợ)|phản hồi chậm|nhắn không trả lời|bot trả lời|chờ\s+\d+\s*phút|gọi\s+\d+\s*(cuộc|lần)|hotline|helpdesk|ticket|no response)\b")),

        new(
            Key: "warranty-return-service",
            ImpactArea: "CustomerSupport",
            SubAspect: "Bảo hành, Đổi trả & Thái độ phục vụ",
            Title: "Quy trình bảo hành/đổi trả phức tạp hoặc trải nghiệm phục vụ chưa chuẩn mực",
            RootCauseTemplate: "Tiêu chí tiếp nhận bảo hành/đổi trả giữa các điểm chạm chưa nhất quán hoặc thiếu cam kết mốc thời gian xử lý rõ ràng cho khách hàng.",
            ImmediateActionTitle: "Tiếp nhận đối soát trực tiếp các trường hợp khiếu nại bảo hành/đổi trả đang treo",
            ImmediateActionDetail: "Kiểm tra lại lịch sử tiếp nhận, giải thích rõ điều kiện áp dụng và đưa phương án đổi/sửa cụ thể trong 24–48 giờ.",
            ImmediateRole: new("Chăm sóc khách hàng & Hậu mãi"),
            SystemicActionTitle: "Chuẩn hóa checklist đổi trả minh bạch và đào tạo lại kịch bản ứng xử tuyến đầu",
            SystemicActionDetail: "Công khai quy trình từng bước kèm SLA bảo hành; rà soát quy chuẩn giao tiếp tại bộ phận tiếp nhận khiếu nại.",
            VerificationActionTitle: "Đo lường biến động phản ánh tiêu cực về hậu mãi & thái độ nhân viên sau 14 ngày",
            VerificationMetric: "Tỷ lệ đóng hồ sơ khiếu nại hậu mãi đúng hạn trên CRM và mức giảm thảo luận tiêu cực nhóm CSKH.",
            Pattern: Rx(@"\b(bảo hành|đổi trả|hoàn trả|từ chối bảo hành|đổ lỗi|thái độ nhân viên|nhân viên tư vấn|cọc cằn|hẹn lần lữa|vô trách nhiệm|trốn tránh|ngâm bảo hành|hậu mãi|rude staff|warranty)\b")),

        new(
            Key: "payment-refund-billing",
            ImpactArea: "Pricing",
            SubAspect: "Thanh toán, Đối soát & Hoàn tiền",
            Title: "Lỗi thanh toán, trừ tiền sai lệch hoặc chậm hoàn tiền sau hủy/lỗi đơn",
            RootCauseTemplate: "Độ trễ đối soát tự động giữa cổng thanh toán/ngân hàng với hệ thống đơn hàng và thiếu thông báo trạng thái hoàn tiền từng chặng.",
            ImmediateActionTitle: "Đối soát ưu tiên các giao dịch treo/lỗi hoàn tiền và gửi mã tra soát trong 24–48h",
            ImmediateActionDetail: "Xác minh danh sách giao dịch bị trừ tiền nhưng lỗi đơn hoặc quá hạn hoàn tiền; thông báo mốc giờ nhận tiền rõ ràng cho khách.",
            ImmediateRole: new("Tài chính – Đối soát & CSKH"),
            SystemicActionTitle: "Tự động hóa webhook đối soát hoàn tiền và hiển thị tiến độ hoàn tiền trực tiếp",
            SystemicActionDetail: "Rút ngắn SLA xử lý ngoại lệ thanh toán và gửi thông báo tự động ở từng bước (Đã duyệt hoàn → Ngân hàng xử lý → Hoàn tất).",
            VerificationActionTitle: "Theo dõi số ca khiếu nại chậm hoàn tiền / lỗi thanh toán trong 14 ngày tới",
            VerificationMetric: "Giảm phản ánh hoàn tiền quá hạn trong kho hội thoại mới và 100% hồ sơ thanh toán trên CRM có kết quả đối soát.",
            Pattern: Rx(@"\b(hoàn tiền|chậm hoàn|chưa hoàn|trừ tiền|nuốt tiền|treo tiền|đối soát|hóa đơn|thanh toán lỗi|lỗi thanh toán|chuyển khoản|trừ\s*2\s*lần|thu sai|double charge|refund|billing|invoice)\b")),

        new(
            Key: "pricing-fee-promo",
            ImpactArea: "Pricing",
            SubAspect: "Chính sách giá, Phụ phí & Ưu đãi",
            Title: "Phản ánh mức giá, chi phí phát sinh hoặc điều kiện mã ưu đãi thiếu rõ ràng",
            RootCauseTemplate: "Cấu trúc phụ phí/gia hạn hoặc điều kiện áp dụng khuyến mãi chưa hiển thị trực quan ngay tại bước quyết định mua.",
            ImmediateActionTitle: "Rà soát và làm rõ bảng tính phí / điều kiện voucher đang gây hiểu nhầm",
            ImmediateActionDetail: "Kiểm tra ngay chương trình ưu đãi hoặc biểu phí bị phản ánh; hỗ trợ bù quyền lợi hợp lệ cho khách bị lỗi áp mã.",
            ImmediateRole: new("Thương mại & Chính sách giá"),
            SystemicActionTitle: "Hiển thị minh bạch tổng chi phí cuối cùng và nhắc trước khi gia hạn tự động",
            SystemicActionDetail: "Đưa toàn bộ phụ phí/điều kiện loại trừ lên trước bước thanh toán và gửi thông báo trước kỳ gia hạn.",
            VerificationActionTitle: "Đánh giá lại tỷ lệ phản hồi tiêu cực về giá & phí ẩn sau chu kỳ điều chỉnh",
            VerificationMetric: "Giảm tỷ trọng bình luận phàn nàn về phụ phí/voucher lỗi trong các bài thảo luận mới.",
            Pattern: Rx(@"\b(phí ẩn|phụ phí|tự gia hạn|tăng giá|nâng giá|cước cao|chi phí cao|đắt đỏ|giá đắt|voucher ảo|mã giảm giá|không áp được mã|cước phí|hidden fee|overpriced|pricing)\b")),

        new(
            Key: "app-connectivity-outage",
            ImpactArea: "Product",
            SubAspect: "Ứng dụng, Kết nối & Hiệu năng hệ thống",
            Title: "Lỗi ứng dụng, giật lag, mất kết nối hoặc gián đoạn thao tác trên nền tảng số",
            RootCauseTemplate: "Nghẽn hiệu năng dịch vụ vào khung giờ cao điểm, lỗi tương thích phiên bản ứng dụng hoặc bất ổn định đường truyền/OTP.",
            ImmediateActionTitle: "Khoanh vùng phiên bản App/khu vực/khung giờ gặp sự cố và công bố hướng xử lý tạm thời",
            ImmediateActionDetail: "Đối chiếu log lỗi đăng nhập/OTP/tra cứu/đường truyền theo mốc thời gian người dùng phản ánh để xử lý điểm nghẽn tức thời.",
            ImmediateRole: new("Sản phẩm & Kỹ thuật (Product/Engineering)"),
            SystemicActionTitle: "Tối ưu độ ổn định kết nối, cơ chế thử lại (retry) và cảnh báo sớm suy giảm hiệu năng",
            SystemicActionDetail: "Bổ sung giám sát độ trễ theo luồng nghiệp vụ chính và kiểm thử tải trước các đợt cao điểm lưu lượng.",
            VerificationActionTitle: "Kiểm chứng mật độ báo lỗi kết nối/giật lag sau bản vá kỹ thuật",
            VerificationMetric: "Giảm số lượng bình luận báo lỗi app/mất kết nối trong 7–14 ngày sau khi phát hành bản cập nhật.",
            Pattern: Rx(@"\b(văng app|lỗi app|sập app|sập web|giật lag|bị lag|lag quá|mất kết nối|lỗi kết nối|rớt mạng|mất mạng|đứt cáp|băng thông|mạng chậm|mạng yếu|không đăng nhập|lỗi otp|treo máy|đơ màn hình|không tra cứu được|không vào được|crash|outage|latency|bug|login)\b")),

        new(
            Key: "product-quality-defect",
            ImpactArea: "Product",
            SubAspect: "Chất lượng sản phẩm & Độ bền thực tế",
            Title: "Chất lượng sản phẩm/dịch vụ cốt lõi phát sinh lỗi sớm hoặc chưa đạt kỳ vọng",
            RootCauseTemplate: "Sai lệch kiểm soát chất lượng giữa các lô cung ứng/vận hành thực tế hoặc hướng dẫn sử dụng bảo quản chưa sát thực tế.",
            ImmediateActionTitle: "Kiểm tra lô sản phẩm / gói dịch vụ bị phản ánh và hỗ trợ kiểm tra kỹ thuật nhanh",
            ImmediateActionDetail: "Thu thập mã lô/phiên bản sản phẩm từ các phản ánh có dẫn chứng cụ thể để xác minh tỷ lệ lỗi thực tế.",
            ImmediateRole: new("Quản lý chất lượng & Sản phẩm"),
            SystemicActionTitle: "Siết chặt tiêu chuẩn kiểm định đầu ra (QA/QC) tại khâu phát sinh lỗi lặp lại",
            SystemicActionDetail: "Cập nhật quy trình kiểm định chất lượng và bổ sung hướng dẫn sử dụng/bảo quản rõ ràng cho khách hàng.",
            VerificationActionTitle: "Theo dõi phản hồi trải nghiệm sản phẩm ở các lô cung ứng tiếp theo",
            VerificationMetric: "Giảm số ca phản ánh lỗi phần cứng/chất lượng cốt lõi và tăng phản hồi tích cực đối chứng.",
            Pattern: Rx(@"\b(lỗi nguồn|nhanh hỏng|mau hư|hàng lỗi|kém chất lượng|pin tụt|nóng máy|dị vật|ôi thiu|mất vệ sinh|xuống cấp|hàng giả|hàng nhái|chất lượng tệ|defective|poor quality|hardware)\b")),

        new(
            Key: "misleading-comms-trust",
            ImpactArea: "Communication",
            SubAspect: "Truyền thông, Quảng cáo & Minh bạch thông tin",
            Title: "Thông tin truyền thông, quảng cáo hoặc thông báo chính sách gây hiểu lầm",
            RootCauseTemplate: "Khoảng cách giữa thông điệp quảng bá/KOL với điều kiện thực tế khi khách hàng trải nghiệm hoặc thiếu thông báo chủ động khi thay đổi chính sách.",
            ImmediateActionTitle: "Phát hành giải thích chính thức ngắn gọn, minh bạch dựa trên dữ kiện thực tế",
            ImmediateActionDetail: "Trả lời thẳng vào điểm khách hàng thắc mắc bằng số liệu/điều khoản rõ ràng; tránh phản hồi phòng thủ hoặc xóa bình luận.",
            ImmediateRole: new("Truyền thông & Quan hệ khách hàng (PR/Comms)"),
            SystemicActionTitle: "Rà soát chuẩn nội dung quảng cáo/KOL và quy trình thông báo thay đổi chính sách",
            SystemicActionDetail: "Đảm bảo mọi cam kết truyền thông nêu rõ điều kiện áp dụng và đồng bộ thông tin với đội ngũ CSKH trước khi phát hành.",
            VerificationActionTitle: "Đo lường xu hướng cảm xúc và tỷ lệ bình luận phản biện tích cực sau đính chính",
            VerificationMetric: "Giảm tốc độ lan truyền bình luận bức xúc và cải thiện tỷ lệ phản hồi trung tính/tích cực sau 7 ngày.",
            Pattern: Rx(@"\b(quảng cáo lố|sai sự thật|treo đầu dê|mập mờ|điều khoản ẩn|không thông báo trước|minh bạch|công bố|truyền thông|quảng cáo|chính sách mới|seeding|bưng bít|lừa dối|kol|koc|misleading|pr)\b")),

        new(
            Key: "public-reputation-impersonation",
            ImpactArea: "Communication",
            SubAspect: "Uy tín công khai, Giả mạo & Tin đồn chưa kiểm chứng",
            Title: "Cảnh báo trang/tài khoản giả mạo hoặc tranh cãi ảnh hưởng uy tín công khai",
            RootCauseTemplate: "Xuất hiện trang/tài khoản mạo danh trục lợi hoặc luồng tranh cãi công khai lan truyền nhanh khi chưa có kênh xác thực chính thức kịp thời.",
            ImmediateActionTitle: "Công bố cảnh báo xác thực kênh chính chủ & thu thập bằng chứng mạo danh/tin đồn trong 24h",
            ImmediateActionDetail: "Đối chiếu nguồn phát tán, đăng danh sách kênh chính thức kèm hướng dẫn nhận diện an toàn; giữ nguyên tắc trung lập, không suy diễn đời tư hoặc kết luận cáo buộc chưa kiểm chứng.",
            ImmediateRole: new("Truyền thông & Bảo vệ thương hiệu"),
            SystemicActionTitle: "Thiết lập quy trình báo gỡ tài khoản mạo danh định kỳ và điểm tra cứu thông tin chính thức",
            SystemicActionDetail: "Phối hợp nền tảng xử lý trang giả mạo, duy trì thông điệp nhất quán trên các kênh công khai của thương hiệu/cá nhân.",
            VerificationActionTitle: "Theo dõi mức giảm phản ánh nhầm lẫn / mạo danh và biến động thảo luận sau 7–14 ngày",
            VerificationMetric: "Giảm số bình luận báo cáo trang giả mạo hoặc hiểu nhầm thông tin chưa kiểm chứng trong chu kỳ thu thập kế tiếp.",
            Pattern: Rx(@"\b(giả mạo|mạo danh|trang giả|web giả|fanpage giả|lừa chuyển khoản|nhái thương hiệu|scandal|mất uy tín|phát ngôn|tranh cãi|tẩy chay|tin đồn|bóc phốt|impersonat\w*|fake page)\b")),

        new(
            Key: "delivery-delay-fulfillment",
            ImpactArea: "Operations",
            SubAspect: "Giao nhận, Kho vận & Thời gian toàn trình",
            Title: "Giao hàng chậm, kẹt kho phân loại hoặc sai lệch tiến độ vận chuyển",
            RootCauseTemplate: "Nghẽn năng lực xử lý tại kho phân loại/tuyến phát cuối (last-mile) hoặc thiếu cơ chế cảnh báo sớm khi đơn hàng đứng yên quá SLA.",
            ImmediateActionTitle: "Rà soát các đơn kẹt kho/quá hạn giao và thông báo chủ động lịch phát thực tế trong 24h",
            ImmediateActionDetail: "Ưu tiên giải tỏa các bưu kiện treo nhiều ngày tại trạm trung chuyển và cập nhật trạng thái minh bạch cho người gửi/nhận.",
            ImmediateRole: new("Vận hành giao nhận (Operations)"),
            SystemicActionTitle: "Thiết lập cảnh báo đơn đứng yên > 24–36h và cân bằng tải tuyến phát cao điểm",
            SystemicActionDetail: "Tự động kích hoạt luồng điều phối dự phòng khi kho phân loại vượt ngưỡng công suất cam kết.",
            VerificationActionTitle: "Kiểm chứng tỷ lệ phản ánh chậm giao/kẹt đơn trong 14 ngày tiếp theo",
            VerificationMetric: "Giảm số bình luận tiêu cực về thời gian giao nhận và số đơn khiếu nại trễ hẹn mở mới trên CRM.",
            Pattern: Rx(@"\b(giao chậm|giao trễ|chậm giao|chậm phát|kẹt đơn|kẹt\s+\d+\s*ngày|ngâm đơn|treo ở kho|kho phân loại|bưu cục|shipper|giao hàng|vận chuyển|chưa giao|thất lạc|mất hàng|quá hạn giao|giao lâu|shipping|delivery|parcel)\b")),

        new(
            Key: "packaging-wrong-item",
            ImpactArea: "Operations",
            SubAspect: "Đóng gói, Kiểm hàng & Giao đúng mẫu",
            Title: "Đóng gói móp méo, hư hỏng ngoại quan hoặc giao sai/thiếu sản phẩm",
            RootCauseTemplate: "Thiếu bước đối chiếu mã hàng (barcode/camera đóng gói) hoặc quy chuẩn vật liệu chống sốc chưa phù hợp đặc thù vận chuyển.",
            ImmediateActionTitle: "Hỗ trợ đổi bù nhanh sản phẩm giao sai/hư hỏng mà không gây phiền hà thủ tục",
            ImmediateActionDetail: "Xác nhận qua ảnh/video đồng kiểm của khách và gửi đơn bù/đổi ngay trong 24–48 giờ.",
            ImmediateRole: new("Vận hành kho & CSKH"),
            SystemicActionTitle: "Áp dụng đối soát quét mã khi đóng gói và nâng chuẩn bao bì bảo vệ hàng dễ vỡ",
            SystemicActionDetail: "Gắn trách nhiệm kiểm soát theo ca đóng gói và tuyến vận chuyển có tỷ lệ hư hỏng cao.",
            VerificationActionTitle: "Theo dõi tỷ lệ phản ánh giao nhầm / móp méo trong chu kỳ thu thập kế tiếp",
            VerificationMetric: "Giảm số phản ánh sai mẫu/hư hỏng bao bì trên các kênh mạng xã hội theo dõi.",
            Pattern: Rx(@"\b(móp méo|bể vỡ|rách hộp|ướt hàng|đóng gói|sai mẫu|giao nhầm|giao sai|thiếu hàng|thiếu phụ kiện|tráo hàng|wrong item|damaged package)\b")),

        new(
            Key: "branch-store-capacity",
            ImpactArea: "Operations",
            SubAspect: "Điểm bán, Quầy dịch vụ & Năng lực phục vụ",
            Title: "Quá tải tại điểm bán/chi nhánh, chờ phục vụ lâu hoặc thiếu hàng cục bộ",
            RootCauseTemplate: "Phân bổ nhân sự/tồn kho theo khung giờ cao điểm tại điểm bán chưa khớp với lưu lượng khách thực tế.",
            ImmediateActionTitle: "Điều phối bổ sung nhân sự/nguồn hàng tại các điểm bán bị phản ánh quá tải",
            ImmediateActionDetail: "Kiểm tra ngay khung giờ và chi nhánh được nêu tên trong bài viết/bình luận để giảm thời gian khách chờ.",
            ImmediateRole: new("Vận hành điểm bán / Chi nhánh"),
            SystemicActionTitle: "Tối ưu ca trực giờ cao điểm và công cụ đặt trước / thông báo tình trạng còn hàng",
            SystemicActionDetail: "Giúp khách biết trước thời gian chờ hoặc tồn kho tại chi nhánh trước khi di chuyển.",
            VerificationActionTitle: "Đo lường lại phản hồi trải nghiệm tại điểm bán sau 14 ngày điều chỉnh",
            VerificationMetric: "Giảm phản ánh chờ lâu/hết hàng tại chi nhánh trong các bài đánh giá mới.",
            Pattern: Rx(@"\b(xếp hàng|quá tải|chờ lâu|đợi lâu|hết bàn|hết hàng|hết món|chi nhánh|cửa hàng|tại quầy|phục vụ chậm|out of stock|long wait)\b"))
    ];

    private static readonly Regex ExplicitFrictionRegex = Rx(
        @"\b(lỗi|chậm|trễ|kẹt|ngâm|bận|hỏng|hư|tệ|thất vọng|bực|khó chịu|quá tải|mất tiền|trừ tiền|nuốt tiền|chưa hoàn|sai mẫu|giao nhầm|móp méo|thất lạc|rớt mạng|mất mạng|lag|sập|văng app|phí ẩn|đắt|cọc cằn|đổ lỗi|từ chối|mập mờ|sai sự thật|giả mạo|mạo danh|trang giả|web giả|fanpage giả|tẩy chay|tin đồn|lừa|phốt|khiếu nại|bất cập|không thể|không được|chưa nhận được|problem|issue|broken|failed|slow|delayed|terrible|frustrat\w*|refund|impersonat\w*)\b");

    private static readonly Regex PositiveOnlyRegex = Rx(
        @"\b(hài lòng|rất tốt|tuyệt vời|nhiệt tình|nhanh chóng|ổn định|mượt|ưng ý|đáng tiền|hữu ích|satisfied|excellent|great|helpful|smooth)\b");

    private static readonly Regex UrgentRiskRegex = Rx(
        @"\b(an toàn|mất tiền|nuốt tiền|rò rỉ|bảo mật|lừa đảo|giả mạo|mạo danh|sập diện rộng|ngưng hoạt động|dị vật|ngộ độc|ôi thiu|khẩn cấp|nghiêm trọng|outage|security|fraud|scam|impersonat\w*)\b");

    public static bool IsFrictionText(string? rawText, string? sentiment = null)
    {
        if (string.IsNullOrWhiteSpace(rawText)) return false;
        var norm = VietnameseText.Normalize(rawText).Text;
        return HasFrictionSignal(norm, VietnameseSignals.Analyze(norm), sentiment);
    }

    public static string ClassifyImpactArea(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "Operations";
        var normalized = VietnameseText.Normalize(text).Text;
        var stripped = NegatedPainStripRegex.Replace(normalized, " ").ToLowerInvariant();
        var target = string.IsNullOrWhiteSpace(stripped) ? normalized.ToLowerInvariant() : stripped;
        var bestArea = "Operations";
        var bestScore = 0;

        foreach (var area in CanonicalAreas)
        {
            var score = 0;
            foreach (var spec in Archetypes.Where(a => a.ImpactArea == area))
            {
                score += spec.Pattern.Matches(target).Count * 2;
            }
            score += AreaBroadRegex(area).Matches(target).Count;
            if (score > bestScore)
            {
                bestScore = score;
                bestArea = area;
            }
        }
        return bestArea;
    }

    public static ArchetypeSpec MatchArchetype(string? text, string? fallbackArea = null) =>
        MatchArchetypes(text, 1, fallbackArea)[0];

    public static ArchetypeSpec[] MatchArchetypes(string? text, int maxMatches = 2, string? fallbackArea = null)
    {
        maxMatches = Math.Clamp(maxMatches, 1, 4);
        var rawNorm = VietnameseText.Normalize(text ?? "").Text;
        var stripped = NegatedPainStripRegex.Replace(rawNorm, " ").ToLowerInvariant();
        var normalized = string.IsNullOrWhiteSpace(stripped) ? rawNorm.ToLowerInvariant() : stripped;

        var scored = new List<(ArchetypeSpec Spec, int Hits, int Order)>();
        for (var i = 0; i < Archetypes.Length; i++)
        {
            var spec = Archetypes[i];
            var hits = spec.Pattern.Matches(normalized).Count;
            if (hits > 0) scored.Add((spec, hits, i));
        }

        if (scored.Count > 0)
        {
            var ordered = scored
                .OrderByDescending(x => x.Hits)
                .ThenBy(x => x.Order)
                .ToArray();

            if (maxMatches == 1 || ordered.Length == 1)
                return [ordered[0].Spec];

            var picked = new List<ArchetypeSpec>(maxMatches) { ordered[0].Spec };
            foreach (var cand in ordered.Skip(1))
            {
                if (picked.Count >= maxMatches) break;
                // Keep distinct operational impact areas when explicitly evidenced, or strong co-occurring sub-issues (>= 2 hits).
                if (picked.All(p => p.ImpactArea != cand.Spec.ImpactArea) || cand.Hits >= 2)
                {
                    picked.Add(cand.Spec);
                }
            }
            return picked.ToArray();
        }

        var area = fallbackArea ?? ClassifyImpactArea(normalized);
        return [DefaultArchetypeForArea(area)];
    }

    public static PostIssueHint? BuildPostHint(Content post, IReadOnlyCollection<Content> comments)
    {
        var postText = JoinPostText(post);
        var postNorm = VietnameseText.Normalize(postText).Text;
        var postVi = VietnameseSignals.Analyze(postNorm);
        var postHasPain = HasFrictionSignal(postNorm, postVi, null);

        var painCount = postHasPain ? 1 : 0;
        var workaroundCount = postVi.Attempt ? 1 : 0;
        var combinedPainTexts = new List<string>();
        if (postHasPain) combinedPainTexts.Add(postNorm);

        foreach (var c in comments)
        {
            if (string.IsNullOrWhiteSpace(c.Body)) continue;
            if (c.FilterDecision == "SkipAnalysis") continue;
            var signals = ParseSignals(c.SignalLabels);
            var norm = VietnameseText.Normalize(c.Body).Text;
            var vi = VietnameseSignals.Analyze(norm);
            var hasPainSig = HasFrictionSignal(norm, vi, null);
            var hasAttemptSig = signals.Contains("ATTEMPT_CANDIDATE") || vi.Attempt;
            if (hasPainSig && combinedPainTexts.Count < 8)
            {
                combinedPainTexts.Add(norm);
            }

            if (hasPainSig) painCount++;
            if (hasAttemptSig) workaroundCount++;
        }

        if (painCount == 0 && workaroundCount == 0) return null;

        var sample = combinedPainTexts.Count > 0 ? string.Join(" \n ", combinedPainTexts) : postNorm;
        var archetype = MatchArchetype(sample);
        var urgent = UrgentRiskRegex.IsMatch(sample.ToLowerInvariant());
        var priority = urgent && painCount >= 2 ? "Critical"
            : urgent || painCount >= 4 ? "High"
            : painCount >= 1 ? "Normal"
            : "Low";

        return new PostIssueHint(
            PrimaryArea: archetype.ImpactArea,
            AreaLabel: RemediationPlaybookBuilder.AreaLabel(archetype.ImpactArea),
            SubAspect: archetype.SubAspect,
            IssueTitle: archetype.Title,
            PainSignalCount: painCount,
            WorkaroundCount: workaroundCount,
            SuggestedPriority: priority);
    }

    public static ThreadIssueDiagnosticResult AnalyzeThread(
        Content post,
        CommentQualityReport report,
        IReadOnlyDictionary<string, Content> contentMap,
        IReadOnlyDictionary<string, LocalSentimentHint>? localSentiments = null,
        bool suppressRootPostFriction = false)
    {
        var postText = JoinPostText(post);
        var postNorm = VietnameseText.Normalize(postText).Text;
        var postVi = VietnameseSignals.Analyze(postNorm);
        var postHint = localSentiments != null && localSentiments.TryGetValue(post.Id, out var ph) ? ph : null;
        var postHasFriction = !suppressRootPostFriction && HasFrictionSignal(postNorm, postVi, postHint?.Sentiment);
        var postArchetypes = postHasFriction ? MatchArchetypes(postNorm, maxMatches: 3) : [];
        var postPrimaryArchetype = postArchetypes.FirstOrDefault();

        var areaStats = CanonicalAreas.ToDictionary(
            a => a,
            a => new MutableAreaTally(a),
            StringComparer.Ordinal);

        var unitsByArchetype = new Dictionary<string, List<AnalyzedUnit>>(StringComparer.Ordinal);
        var counterUnits = new List<AnalyzedUnit>();
        var workarounds = new List<IssueWorkaroundItem>();

        if (postHasFriction && postArchetypes.Length > 0)
        {
            var countedAreas = new HashSet<string>(StringComparer.Ordinal);
            foreach (var postArch in postArchetypes)
            {
                var postUnit = new AnalyzedUnit(
                    ContentId: post.Id,
                    PostId: post.Id,
                    Source: post.Source,
                    Author: post.Author,
                    AuthorKey: post.Author == null ? "post-author" : Intelligence.Hash(post.Source + "/" + post.Author)[..16],
                    IsRootPost: true,
                    Text: !string.IsNullOrWhiteSpace(post.Body) ? $"{post.Title}. {post.Body}".Trim(' ', '.') : (post.Title ?? ""),
                    Normalized: postNorm,
                    Permalink: post.Permalink,
                    PublishedUtc: post.CreatedUtc,
                    Sentiment: postHint?.Sentiment ?? "NegativeCue",
                    Priority: 92,
                    HasImpactDetail: postVi.Impact,
                    IsUrgent: UrgentRiskRegex.IsMatch(postNorm.ToLowerInvariant()),
                    Archetype: postArch);
                AddToBucket(unitsByArchetype, postArch.Key, postUnit);
                areaStats[postArch.ImpactArea].RegisterArchetype(postArch.Title);
                if (countedAreas.Add(postArch.ImpactArea))
                {
                    areaStats[postArch.ImpactArea].PainCount++;
                    areaStats[postArch.ImpactArea].NegativeCount++;
                }
            }
        }

        if (postVi.Attempt && !string.IsNullOrWhiteSpace(postText))
        {
            workarounds.Add(new IssueWorkaroundItem(
                post.Id, post.Id, post.Source, post.Author, ClipText(postText, 240), post.Permalink, post.CreatedUtc));
        }

        foreach (var a in report.Comments)
        {
            if (!contentMap.TryGetValue(a.ContentId, out var row) || string.IsNullOrWhiteSpace(row.Body))
                continue;

            var norm = VietnameseText.Normalize(row.Body).Text;
            var vi = VietnameseSignals.Analyze(norm);
            var isNeg = a.Sentiment is "Negative" or "NegativeCue";
            var isMix = a.Sentiment is "Mixed" or "MixedCue";
            var isFriction = isNeg || isMix || HasFrictionSignal(norm, vi, a.Sentiment);
            var strippedLower = NegatedPainStripRegex.Replace(norm, " ").ToLowerInvariant();
            var isPos = (a.Sentiment is "Positive" or "PositiveCue") || (!isFriction && PositiveOnlyRegex.IsMatch(strippedLower));
            var matchedArchetypes = isFriction ? MatchArchetypes(norm, maxMatches: 2) : [MatchArchetype(norm)];
            var primaryArchetype = matchedArchetypes[0];

            if (!isFriction && isPos)
            {
                areaStats[primaryArchetype.ImpactArea].PositiveCount++;
            }

            if (a.Roles.Contains("solution-candidate") || vi.Attempt)
            {
                workarounds.Add(new IssueWorkaroundItem(
                    row.Id, post.Id, row.Source, row.Author, ClipText(row.Body, 240), row.Permalink, row.CreatedUtc));
            }

            if ((isPos && !isFriction) || (!isFriction && a.Roles.Contains("counterpoint-candidate")))
            {
                counterUnits.Add(new AnalyzedUnit(
                    row.Id, post.Id, row.Source, row.Author, a.AuthorKey, false, row.Body, norm,
                    row.Permalink, row.CreatedUtc, isPos ? "PositiveCue" : a.Sentiment, a.Priority, vi.Impact, false, primaryArchetype));
            }

            if (isFriction)
            {
                var countedCommentAreas = new HashSet<string>(StringComparer.Ordinal);
                foreach (var arch in matchedArchetypes)
                {
                    var tally = areaStats[arch.ImpactArea];
                    tally.RegisterArchetype(arch.Title);
                    if (countedCommentAreas.Add(arch.ImpactArea))
                    {
                        tally.PainCount++;
                        if (isMix) tally.MixedCount++;
                        else tally.NegativeCount++;
                    }
                    var unit = new AnalyzedUnit(
                        ContentId: row.Id,
                        PostId: post.Id,
                        Source: row.Source,
                        Author: row.Author,
                        AuthorKey: a.AuthorKey,
                        IsRootPost: false,
                        Text: row.Body,
                        Normalized: norm,
                        Permalink: row.Permalink,
                        PublishedUtc: row.CreatedUtc,
                        Sentiment: a.Sentiment,
                        Priority: a.Priority,
                        HasImpactDetail: vi.Impact || a.Reasons.Contains("cost-or-time-detail"),
                        IsUrgent: UrgentRiskRegex.IsMatch(norm.ToLowerInvariant()),
                        Archetype: arch);
                    AddToBucket(unitsByArchetype, arch.Key, unit);
                }
            }
        }

        var totalSignalsAcrossAreas = Math.Max(1, areaStats.Values.Sum(t => t.PainCount + t.PositiveCount));
        var aspectBreakdown = areaStats.Values
            .Where(t => t.PainCount > 0 || t.PositiveCount > 0 || t.NegativeCount > 0 || t.MixedCount > 0)
            .OrderByDescending(t => t.PainCount)
            .ThenByDescending(t => t.NegativeCount + t.MixedCount)
            .ThenBy(t => t.ImpactArea, StringComparer.Ordinal)
            .Select(t => new AspectSentimentBreakdown(
                ImpactArea: t.ImpactArea,
                AreaLabel: RemediationPlaybookBuilder.AreaLabel(t.ImpactArea),
                SuggestedOwnerRole: RemediationPlaybookBuilder.AreaOwner(t.ImpactArea),
                NegativeCount: t.NegativeCount,
                MixedCount: t.MixedCount,
                PositiveCount: t.PositiveCount,
                PainCount: t.PainCount,
                SharePercent: (int)Math.Round(((t.PainCount + t.PositiveCount) * 100.0) / totalSignalsAcrossAreas),
                TopIssueTitle: t.TopArchetypeTitle,
                PostCount: 1))
            .ToArray();

        var detectedIssues = unitsByArchetype.Values
            .Where(list => list.Count > 0)
            .OrderByDescending(ScoreCluster)
            .ThenBy(list => list[0].Archetype.Key, StringComparer.Ordinal)
            .Take(4)
            .Select(list => BuildDetectedIssue(list, counterUnits, workarounds))
            .ToArray();

        return new ThreadIssueDiagnosticResult(
            PostHasIssueSignal: postHasFriction,
            PostImpactArea: postPrimaryArchetype?.ImpactArea,
            PostAreaLabel: postPrimaryArchetype != null ? RemediationPlaybookBuilder.AreaLabel(postPrimaryArchetype.ImpactArea) : null,
            PostExcerpt: postHasFriction ? ClipText(postText, 240) : null,
            AspectBreakdown: aspectBreakdown,
            DetectedIssues: detectedIssues,
            Workarounds: workarounds.Take(4).ToArray());
    }

    public static CorpusIssueRadarResult BuildCorpusRadar(
        ResolvedCorpusRadarTarget target,
        IReadOnlyList<Content> posts,
        IReadOnlyList<Content> comments,
        IReadOnlyDictionary<string, LocalSentimentHint>? cachedSentiments,
        CommentQualityPolicy qualityPolicy,
        AnalysisPipelinePolicy pipelinePolicy,
        DateTime nowUtc,
        IReadOnlySet<string>? suppressRootPostIds = null)
    {
        var commentsByPost = comments
            .Where(c => c.PostId != null)
            .GroupBy(c => c.PostId!, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.ToArray(), StringComparer.Ordinal);

        var areaGlobal = CanonicalAreas.ToDictionary(a => a, a => new MutableAreaTally(a), StringComparer.Ordinal);
        var crossPostUnits = new Dictionary<string, List<AnalyzedUnit>>(StringComparer.Ordinal);
        var crossPostCounters = new List<AnalyzedUnit>();
        var crossPostWorkarounds = new List<IssueWorkaroundItem>();
        var hotspots = new List<CorpusHotspotPostView>();

        var totalComments = 0;
        var totalSkippedNoise = 0;
        var totalNegOrMixed = 0;
        var totalWorkaroundComments = 0;
        var totalCounterComments = 0;
        var postsWithIssues = 0;

        foreach (var post in posts)
        {
            var postComments = commentsByPost.GetValueOrDefault(post.Id) ?? [];
            totalComments += postComments.Length;
            var skipped = postComments.Count(c => SignalFilter.Evaluate(c, pipelinePolicy).Decision == "SkipAnalysis");
            totalSkippedNoise += skipped;
            var keptComments = postComments.Where(c => SignalFilter.Evaluate(c, pipelinePolicy).Decision != "SkipAnalysis").ToArray();
            var rows = keptComments.Prepend(post).ToArray();
            var contentMap = rows.DistinctBy(c => c.Id).ToDictionary(c => c.Id, StringComparer.Ordinal);

            var quality = CommentQuality.Assess(post, rows, nowUtc, qualityPolicy, cachedSentiments, null, pipelinePolicy);
            totalNegOrMixed += quality.Comments.Count(a => a.Sentiment is "Negative" or "Mixed" or "NegativeCue" or "MixedCue");
            totalWorkaroundComments += quality.Comments.Count(a => a.Roles.Contains("solution-candidate"));
            totalCounterComments += quality.Comments.Count(a => a.Roles.Contains("counterpoint-candidate") || a.Sentiment is "Positive" or "PositiveCue");

            var suppressRoot = suppressRootPostIds?.Contains(post.Id) == true;
            var diag = AnalyzeThread(post, quality, contentMap, cachedSentiments, suppressRoot);
            if (diag.DetectedIssues.Length > 0)
            {
                postsWithIssues++;
                var topIssue = diag.DetectedIssues[0];
                var painSignalsInPost = diag.DetectedIssues.Sum(d => d.EvidenceCount);
                var rawTitle = string.IsNullOrWhiteSpace(post.Title) ? ClipText(post.Body ?? post.Id, 110) : ClipText(post.Title, 110);
                hotspots.Add(new CorpusHotspotPostView(
                    PostId: post.Id,
                    Title: rawTitle,
                    Source: post.Source,
                    Community: post.Community ?? "",
                    CommentCount: postComments.Length,
                    PainSignalCount: painSignalsInPost,
                    PrimaryArea: topIssue.ImpactArea,
                    PrimaryAreaLabel: topIssue.AreaLabel,
                    TopIssueTitle: topIssue.Title,
                    SuggestedPriority: topIssue.SuggestedPriority,
                    RetrievedUtc: post.RetrievedUtc));

                var touchedAreas = new HashSet<string>(StringComparer.Ordinal);
                foreach (var ab in diag.AspectBreakdown)
                {
                    var gt = areaGlobal[ab.ImpactArea];
                    gt.NegativeCount += ab.NegativeCount;
                    gt.MixedCount += ab.MixedCount;
                    gt.PositiveCount += ab.PositiveCount;
                    gt.PainCount += ab.PainCount;
                    if (ab.TopIssueTitle != null) gt.RegisterArchetype(ab.TopIssueTitle);
                    if (ab.PainCount > 0 && touchedAreas.Add(ab.ImpactArea)) gt.PostCount++;
                }

                // Re-collect units into cross-post archetype clusters
                ReingestPostUnits(post, quality, contentMap, cachedSentiments, crossPostUnits, crossPostCounters, suppressRoot);
            }

            foreach (var w in diag.Workarounds)
            {
                if (crossPostWorkarounds.Count < 16 && crossPostWorkarounds.All(x => x.ContentId != w.ContentId))
                    crossPostWorkarounds.Add(w);
            }
        }

        var totalAreaSignals = Math.Max(1, areaGlobal.Values.Sum(t => t.PainCount + t.PositiveCount));
        var aspectMatrix = areaGlobal.Values
            .OrderByDescending(t => t.PainCount)
            .ThenByDescending(t => t.PostCount)
            .ThenBy(t => Array.IndexOf(CanonicalAreas, t.ImpactArea))
            .Select(t => new AspectSentimentBreakdown(
                ImpactArea: t.ImpactArea,
                AreaLabel: RemediationPlaybookBuilder.AreaLabel(t.ImpactArea),
                SuggestedOwnerRole: RemediationPlaybookBuilder.AreaOwner(t.ImpactArea),
                NegativeCount: t.NegativeCount,
                MixedCount: t.MixedCount,
                PositiveCount: t.PositiveCount,
                PainCount: t.PainCount,
                SharePercent: t.PainCount + t.PositiveCount > 0
                    ? (int)Math.Round(((t.PainCount + t.PositiveCount) * 100.0) / totalAreaSignals)
                    : 0,
                TopIssueTitle: t.TopArchetypeTitle,
                PostCount: t.PostCount))
            .ToArray();

        var clusteredIssues = crossPostUnits.Values
            .Where(list => list.Count > 0)
            .OrderByDescending(ScoreCluster)
            .ThenBy(list => list[0].Archetype.Key, StringComparer.Ordinal)
            .Take(6)
            .Select(list => BuildDetectedIssue(list, crossPostCounters, crossPostWorkarounds))
            .ToArray();

        var orderedHotspots = hotspots
            .OrderByDescending(h => PriorityRank(h.SuggestedPriority))
            .ThenByDescending(h => h.PainSignalCount)
            .ThenByDescending(h => h.CommentCount)
            .ThenByDescending(h => h.RetrievedUtc)
            .Take(8)
            .ToArray();

        var summary = new CorpusIssueRadarSummary(
            AnalyzedPosts: posts.Count,
            PostsWithIssues: postsWithIssues,
            AnalyzedComments: totalComments,
            SkippedNoise: totalSkippedNoise,
            NegativeOrMixedComments: totalNegOrMixed,
            DetectedIssueClusters: clusteredIssues.Length,
            WorkaroundComments: totalWorkaroundComments,
            CounterpointComments: totalCounterComments);

        return new CorpusIssueRadarResult(target, summary, aspectMatrix, clusteredIssues, orderedHotspots);
    }

    private static void ReingestPostUnits(
        Content post,
        CommentQualityReport report,
        IReadOnlyDictionary<string, Content> contentMap,
        IReadOnlyDictionary<string, LocalSentimentHint>? sentiments,
        Dictionary<string, List<AnalyzedUnit>> crossPostUnits,
        List<AnalyzedUnit> crossPostCounters,
        bool suppressRootPostFriction = false)
    {
        var postText = JoinPostText(post);
        var postNorm = VietnameseText.Normalize(postText).Text;
        var postVi = VietnameseSignals.Analyze(postNorm);
        var postHint = sentiments != null && sentiments.TryGetValue(post.Id, out var ph) ? ph : null;
        if (!suppressRootPostFriction && HasFrictionSignal(postNorm, postVi, postHint?.Sentiment))
        {
            foreach (var arch in MatchArchetypes(postNorm, maxMatches: 3))
            {
                AddToBucket(crossPostUnits, arch.Key, new AnalyzedUnit(
                    post.Id, post.Id, post.Source, post.Author,
                    post.Author == null ? "post:" + post.Id : Intelligence.Hash(post.Source + "/" + post.Author)[..16],
                    true, !string.IsNullOrWhiteSpace(post.Body) ? $"{post.Title}. {post.Body}".Trim(' ', '.') : (post.Title ?? ""),
                    postNorm, post.Permalink, post.CreatedUtc, postHint?.Sentiment ?? "NegativeCue", 92,
                    postVi.Impact, UrgentRiskRegex.IsMatch(postNorm.ToLowerInvariant()), arch));
            }
        }

        foreach (var a in report.Comments)
        {
            if (!contentMap.TryGetValue(a.ContentId, out var row) || string.IsNullOrWhiteSpace(row.Body)) continue;
            var norm = VietnameseText.Normalize(row.Body).Text;
            var vi = VietnameseSignals.Analyze(norm);
            var isFriction = a.Sentiment is "Negative" or "Mixed" or "NegativeCue" or "MixedCue"
                || HasFrictionSignal(norm, vi, a.Sentiment);
            var strippedLower = NegatedPainStripRegex.Replace(norm, " ").ToLowerInvariant();
            var isPos = (a.Sentiment is "Positive" or "PositiveCue") || (!isFriction && PositiveOnlyRegex.IsMatch(strippedLower));
            var matchedArchetypes = isFriction ? MatchArchetypes(norm, maxMatches: 2) : [MatchArchetype(norm)];

            if ((isPos && !isFriction) || (!isFriction && a.Roles.Contains("counterpoint-candidate")))
            {
                if (crossPostCounters.Count < 40)
                {
                    crossPostCounters.Add(new AnalyzedUnit(
                        row.Id, post.Id, row.Source, row.Author, a.AuthorKey, false, row.Body, norm,
                        row.Permalink, row.CreatedUtc, isPos ? "PositiveCue" : a.Sentiment, a.Priority, vi.Impact, false, matchedArchetypes[0]));
                }
            }

            if (isFriction)
            {
                foreach (var arch in matchedArchetypes)
                {
                    AddToBucket(crossPostUnits, arch.Key, new AnalyzedUnit(
                        row.Id, post.Id, row.Source, row.Author, a.AuthorKey, false, row.Body, norm,
                        row.Permalink, row.CreatedUtc, a.Sentiment, a.Priority,
                        vi.Impact || a.Reasons.Contains("cost-or-time-detail"),
                        UrgentRiskRegex.IsMatch(norm.ToLowerInvariant()), arch));
                }
            }
        }
    }

    private static DetectedPostIssue BuildDetectedIssue(
        List<AnalyzedUnit> units,
        List<AnalyzedUnit> allCounters,
        IReadOnlyList<IssueWorkaroundItem> allWorkarounds)
    {
        var spec = units[0].Archetype;
        var ordered = units
            .OrderByDescending(u => u.IsRootPost ? 1 : 0)
            .ThenByDescending(u => u.Priority)
            .ThenBy(u => u.ContentId, StringComparer.Ordinal)
            .ToArray();

        var distinctPostIds = ordered.Select(u => u.PostId).Distinct(StringComparer.Ordinal).ToArray();
        var uniqueAuthors = Math.Max(1, ordered.Select(u => u.AuthorKey ?? u.ContentId).Distinct(StringComparer.Ordinal).Count());
        var includesRootPost = ordered.Any(u => u.IsRootPost);
        var hasUrgent = ordered.Any(u => u.IsUrgent);
        var hasImpact = ordered.Any(u => u.HasImpactDetail);

        var riskSignals = new List<string>();
        if (includesRootPost) riskSignals.Add("Nêu trực tiếp từ bài đăng gốc");
        if (distinctPostIds.Length >= 2) riskSignals.Add($"Lặp lại trên {distinctPostIds.Length} bài thảo luận");
        if (uniqueAuthors >= 2) riskSignals.Add($"{uniqueAuthors} tài khoản độc lập phản ánh");
        if (hasImpact) riskSignals.Add("Đề cập thiệt hại thời gian / chi phí cụ thể");
        if (hasUrgent) riskSignals.Add("Có từ khóa rủi ro cao / khẩn cấp");
        if (riskSignals.Count == 0) riskSignals.Add("Tín hiệu phản ánh cần theo dõi thêm");

        var priority = hasUrgent && (uniqueAuthors >= 2 || distinctPostIds.Length >= 2 || includesRootPost) ? "Critical"
            : hasUrgent || (hasImpact && uniqueAuthors >= 2) || ordered.Length >= 4 || distinctPostIds.Length >= 2 ? "High"
            : ordered.Length >= 2 || includesRootPost || hasImpact ? "Normal"
            : "Low";

        var urgencyReason = string.Join(" · ", riskSignals);

        var matchingCounters = allCounters
            .Where(c => c.Archetype.ImpactArea == spec.ImpactArea)
            .OrderByDescending(c => c.Priority)
            .Take(2)
            .Select(ToEvidenceItem)
            .ToArray();

        var evidenceItems = ordered.Take(3).Select(ToEvidenceItem).ToArray();
        var relevantWorkarounds = allWorkarounds
            .Where(w => distinctPostIds.Contains(w.PostId))
            .Take(2)
            .ToArray();

        var ownerRole = spec.ImmediateRole.Role;
        var actions = new[]
        {
            new ResearchPlaybookAction(
                Title: spec.ImmediateActionTitle,
                Notes: $"[Ngắn hạn 24–48h] {spec.ImmediateActionDetail} (Trích xuất từ {ordered.Length} dẫn chứng trên {distinctPostIds.Length} bài viết).",
                SuggestedRole: ownerRole,
                VerificationMetric: spec.VerificationMetric),
            new ResearchPlaybookAction(
                Title: spec.SystemicActionTitle,
                Notes: $"[Khắc phục nguyên nhân gốc] {spec.SystemicActionDetail}",
                SuggestedRole: RemediationPlaybookBuilder.AreaOwner(spec.ImpactArea),
                VerificationMetric: spec.VerificationMetric),
            new ResearchPlaybookAction(
                Title: spec.VerificationActionTitle,
                Notes: "[Đo lường kiểm chứng] Đối chiếu chu kỳ thu thập tiếp theo trên BrandTracker để xác nhận tỷ lệ phàn nàn giảm thực tế trước khi đóng hồ sơ CRM.",
                SuggestedRole: "Phân tích thương hiệu & CSKH",
                VerificationMetric: spec.VerificationMetric)
        };

        var playbook = new ResearchPlaybook(
            RootCauseHypothesis: spec.RootCauseTemplate,
            ImpactArea: spec.ImpactArea,
            SuggestedPriority: priority,
            SuggestedOwnerRole: ownerRole,
            NegativeEvidenceCount: ordered.Length,
            CounterOrPositiveCount: matchingCounters.Length,
            Actions: actions);

        var observation = distinctPostIds.Length > 1
            ? $"Ghi nhận {ordered.Length} phản ánh ({uniqueAuthors} tài khoản trên {distinctPostIds.Length} bài thảo luận) liên quan đến {spec.SubAspect.ToLowerInvariant()}."
            : includesRootPost
                ? $"Bài đăng gốc và {Math.Max(0, ordered.Length - 1)} bình luận phản ánh trực tiếp vấn đề thuộc khâu {spec.SubAspect.ToLowerInvariant()}."
                : $"Ghi nhận {ordered.Length} bình luận ({uniqueAuthors} tài khoản) phản ánh vấn đề tại khâu {spec.SubAspect.ToLowerInvariant()}.";

        var hypothesis = $"{spec.ImmediateActionTitle}; đồng thời { char.ToLowerInvariant(spec.SystemicActionTitle[0]) + spec.SystemicActionTitle[1..] }.";

        return new DetectedPostIssue(
            IssueKey: spec.Key,
            Title: spec.Title,
            ImpactArea: spec.ImpactArea,
            AreaLabel: RemediationPlaybookBuilder.AreaLabel(spec.ImpactArea),
            SubAspect: spec.SubAspect,
            SuggestedPriority: priority,
            SuggestedOwnerRole: ownerRole,
            UrgencyReason: urgencyReason,
            RiskSignals: riskSignals.ToArray(),
            PostCount: distinctPostIds.Length,
            EvidenceCount: ordered.Length,
            UniqueAuthors: uniqueAuthors,
            IncludesRootPost: includesRootPost,
            Observation: observation,
            Inference: spec.RootCauseTemplate,
            Hypothesis: hypothesis,
            ValidationStep: spec.VerificationMetric,
            Evidence: evidenceItems,
            CounterEvidence: matchingCounters,
            Workarounds: relevantWorkarounds,
            Playbook: playbook,
            HotspotPostIds: distinctPostIds.Take(4).ToArray());
    }

    private static IssueEvidenceItem ToEvidenceItem(AnalyzedUnit u) => new(
        ContentId: u.ContentId,
        PostId: u.PostId,
        Source: u.Source,
        Author: u.Author,
        IsRootPost: u.IsRootPost,
        Quote: ClipText(u.Text, 260),
        Permalink: u.Permalink,
        PublishedUtc: u.PublishedUtc);

    private static int ScoreCluster(List<AnalyzedUnit> list)
    {
        var distinctPosts = list.Select(u => u.PostId).Distinct(StringComparer.Ordinal).Count();
        var distinctAuthors = list.Select(u => u.AuthorKey ?? u.ContentId).Distinct(StringComparer.Ordinal).Count();
        var rootBonus = list.Any(u => u.IsRootPost) ? 3 : 0;
        var urgentBonus = list.Any(u => u.IsUrgent) ? 5 : 0;
        var impactBonus = list.Any(u => u.HasImpactDetail) ? 2 : 0;
        return distinctPosts * 4 + list.Count * 3 + distinctAuthors * 2 + rootBonus + urgentBonus + impactBonus;
    }

    private static int PriorityRank(string priority) => priority switch
    {
        "Critical" => 4,
        "High" => 3,
        "Normal" => 2,
        _ => 1
    };

    private static readonly Regex NegatedPainStripRegex = Rx(
        @"\b(không|chưa|chẳng|chả|hết)\s+(từng\s+|còn\s+|hề\s+|thấy\s+|bị\s+|gặp\s+|có\s+)*((lỗi|vấn đề|sự cố|hỏng|hư|chậm|trễ|lag|giật|kẹt|ngâm|bận|khó khăn|mất tiền|trừ tiền|bất cập|móp méo|giao nhầm|sai mẫu|rớt mạng|mất mạng)((\s*,\s*|\s+(hay|hoặc|và|lẫn)\s+)(không\s+|chưa\s+)?(từng\s+|còn\s+|hề\s+)?(bị\s+|gặp\s+|có\s+)?(lỗi|vấn đề|sự cố|hỏng|hư|chậm|trễ|lag|giật|kẹt|ngâm|bận|khó khăn|mất tiền|trừ tiền|bất cập|móp méo|giao nhầm|sai mẫu|rớt mạng|mất mạng))*)\b");

    private static readonly Regex ClauseSplitRegex = Rx(
        @"(?:[.!?;,\r\n]+|\b(?:nhưng|tuy nhiên|mà lại|song|ngược lại|chỉ tiếc là)\b)");

    private static readonly Regex SpeculativeOrHumorClauseRegex = Rx(
        @"\b(nếu|giả sử|giả dụ|có lẽ|hình như|chắc là|chắc hỏng|chắc lỗi|chắc bị|có thể là|maybe|perhaps|suppose|thắp hương|các cụ phù hộ|cúng|cầu trời|xin vía)\b");

    private static readonly Regex PureInquiryClauseRegex = Rx(
        @"(\b(có\s+(hay\s+)?(bị|gặp|lỗi|lag|chậm|trễ|ổn|tốt)|hay\s+không)\b|\b(cho\s+(mình|em|tôi)\s+hỏi|xin\s+hỏi|hỏi\s+thăm)\b[^.!?\r\n]*\?|\b(không|chưa|à|hả|ạ|nhỉ|vậy)\s*\?\s*$)");

    private static readonly Regex AssertedFirstPersonIncidentRegex = Rx(
        @"\b((mình|tôi|em|nhà tôi|bên mình|tài khoản mình|đơn mình|đơn của mình)\s+(đang\s+|vừa\s+|đã\s+)?(bị|gặp)\b|(bị|kẹt|ngâm|chậm|trễ|chờ)\s+\d+\s*(ngày|giờ|tiếng|phút|lần|cuộc|tháng|tuần)\b)");

    private static bool HasFrictionSignal(string normalizedText, VietnameseCues vi, string? sentiment)
    {
        if (string.IsNullOrWhiteSpace(normalizedText)) return false;
        if (sentiment is "Negative" or "Mixed" or "NegativeCue" or "MixedCue") return true;
        if (sentiment is "Positive" or "PositiveCue") return false;

        var unquoted = Regex.Replace(normalizedText, "[\"“][^\"”]*[\"”]|‘[^’]*’|`[^`]*`|https?://\\S+", " ", RegexOptions.NonBacktracking);
        var stripped = NegatedPainStripRegex.Replace(unquoted, " ");
        if (string.IsNullOrWhiteSpace(stripped)) return false;

        var hasAnyFactualPainClause = false;
        foreach (var rawPart in ClauseSplitRegex.Split(stripped))
        {
            var clause = rawPart.Trim();
            if (clause.Length == 0) continue;
            var lowerClause = clause.ToLowerInvariant();

            if (SpeculativeOrHumorClauseRegex.IsMatch(lowerClause))
                continue;

            var isPureInquiry = (clause.Contains('?') || PureInquiryClauseRegex.IsMatch(lowerClause))
                && !AssertedFirstPersonIncidentRegex.IsMatch(lowerClause)
                && PureInquiryClauseRegex.IsMatch(lowerClause);
            if (isPureInquiry)
                continue;

            var clauseVi = VietnameseSignals.Analyze(clause);
            var clauseExplicit = ExplicitFrictionRegex.IsMatch(lowerClause);
            if (!clauseVi.Pain && !clauseExplicit)
                continue;

            // Guard against pure praise idioms without contrast ("không chê vào đâu được, rất hài lòng")
            if (!clauseVi.Pain && PositiveOnlyRegex.IsMatch(lowerClause))
                continue;

            hasAnyFactualPainClause = true;
            break;
        }

        return hasAnyFactualPainClause;
    }

    private static ArchetypeSpec DefaultArchetypeForArea(string area) => area switch
    {
        "CustomerSupport" => Archetypes.First(a => a.Key == "support-unreachable"),
        "Pricing" => Archetypes.First(a => a.Key == "payment-refund-billing"),
        "Product" => Archetypes.First(a => a.Key == "app-connectivity-outage"),
        "Communication" => Archetypes.First(a => a.Key == "misleading-comms-trust"),
        _ => Archetypes.First(a => a.Key == "delivery-delay-fulfillment")
    };

    private static Regex AreaBroadRegex(string area) => area switch
    {
        "CustomerSupport" => SupportBroadRegex(),
        "Pricing" => PricingBroadRegex(),
        "Product" => ProductBroadRegex(),
        "Communication" => CommsBroadRegex(),
        _ => OpsBroadRegex()
    };

    private static void AddToBucket<T>(Dictionary<string, List<T>> dict, string key, T item)
    {
        if (!dict.TryGetValue(key, out var list))
        {
            list = [];
            dict[key] = list;
        }
        list.Add(item);
    }

    private static string JoinPostText(Content post) =>
        string.Join(" ", new[] { post.Title, post.Body }.Where(s => !string.IsNullOrWhiteSpace(s))).Trim();

    private static HashSet<string> ParseSignals(string? json)
    {
        if (string.IsNullOrWhiteSpace(json) || json == "[]") return [];
        try
        {
            var arr = System.Text.Json.JsonSerializer.Deserialize<string[]>(json);
            return arr is { Length: > 0 } ? arr.ToHashSet(StringComparer.Ordinal) : [];
        }
        catch
        {
            return [];
        }
    }

    private static string ClipText(string text, int max)
    {
        var clean = WhitespaceRegex().Replace(text.Trim(), " ");
        if (clean.Length <= max) return clean;
        var cut = char.IsHighSurrogate(clean[max - 1]) ? max - 1 : max;
        return clean[..Math.Max(0, cut - 1)].TrimEnd() + "…";
    }

    private static Regex Rx(string pattern) =>
        new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);

    [GeneratedRegex(@"\b(tổng đài|cskh|hỗ trợ|bảo hành|khiếu nại|nhân viên|tư vấn|chăm sóc khách hàng|support|helpdesk|ticket|callback)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex SupportBroadRegex();

    [GeneratedRegex(@"\b(giá|cước|phí|thanh toán|hoàn tiền|đối soát|hóa đơn|chi phí|billing|invoice|refund|price)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex PricingBroadRegex();

    [GeneratedRegex(@"\b(app|ứng dụng|web|lỗi|sập|lag|kết nối|tính năng|đăng nhập|otp|phần mềm|chất lượng|bug|crash|latency|feature)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex ProductBroadRegex();

    [GeneratedRegex(@"\b(thông báo|truyền thông|hướng dẫn|chính sách|công bố|minh bạch|quảng cáo|cam kết|giả mạo|mạo danh|trang giả|fanpage giả|tin đồn|uy tín|pr)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex CommsBroadRegex();

    [GeneratedRegex(@"\b(giao hàng|vận chuyển|đơn hàng|kho|bưu cục|đóng gói|chi nhánh|cửa hàng|quy trình|vận hành|delivery|shipping)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex OpsBroadRegex();

    [GeneratedRegex(@"\s+", RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex WhitespaceRegex();

    private sealed record AnalyzedUnit(
        string ContentId,
        string PostId,
        string Source,
        string? Author,
        string? AuthorKey,
        bool IsRootPost,
        string Text,
        string Normalized,
        string? Permalink,
        DateTime? PublishedUtc,
        string Sentiment,
        int Priority,
        bool HasImpactDetail,
        bool IsUrgent,
        ArchetypeSpec Archetype);

    private sealed class MutableAreaTally(string impactArea)
    {
        private readonly Dictionary<string, int> _archetypeCounts = new(StringComparer.Ordinal);
        public string ImpactArea { get; } = impactArea;
        public int NegativeCount { get; set; }
        public int MixedCount { get; set; }
        public int PositiveCount { get; set; }
        public int PainCount { get; set; }
        public int PostCount { get; set; }
        public string? TopArchetypeTitle => _archetypeCounts.Count == 0
            ? null
            : _archetypeCounts.OrderByDescending(kv => kv.Value).First().Key;

        public void RegisterArchetype(string title)
        {
            _archetypeCounts[title] = _archetypeCounts.GetValueOrDefault(title) + 1;
        }
    }
}
