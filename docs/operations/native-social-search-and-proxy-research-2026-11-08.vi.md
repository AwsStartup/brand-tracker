# Tìm kiếm gốc mạng xã hội và kết nối proxy cho BrandTracker

Khảo sát ngày 08/11/2026 tại commit `7fd2e79bd817b3732ccd5654c932cc9dc8d51e1c`. GitNexus1.6.12 có index cùng HEAD, runner identity schema4 current và incompleteReasons rỗng. Quyết định chi phí của user ưu tiên hoàn toàn nguồn miễn phí.

## Mục tiêu và phạm vi

Tận dụng truy vấn và thứ tự kết quả do chính nền tảng trả về để tìm bài liên quan thương hiệu, sau đó thu thập comment/reply và kiểm tra bằng chứng. Báo cáo này khảo sát source hiện tại và tài liệu chính thức, đồng thời đề xuất các lô nâng cấp.

Proxy trong thiết kế là tuyến kết nối mạng được chủ hệ thống cho phép sử dụng. Browser chạy ngữ cảnh được cấu hình minh bạch. CAPTCHA, checkpoint và lệnh chặn được chuyển thành trạng thái cần xử lý theo yêu cầu nền tảng. Thiết kế tập trung vào khả năng truy cập hợp lệ, độ chính xác và khả năng khôi phục công việc.

## Những gì đã xác minh trong project

| Khu vực | Quan sát từ source | Hệ quả cho thiết kế |
|---|---|---|
| Native search | `targets` mở trực tiếp các trang search Facebook, TikTok, YouTube, Threads và Reddit | Thu thập có thể dùng thứ tự tìm kiếm gốc qua adapter hiện có. |
| Ngữ cảnh browser | Worker tạo Chromium và context có locale `vi-VN`. Mỗi lượt tạo process/browser mới | Cần đo thời gian khởi động, thời gian có kết quả đầu tiên và khả năng tái sử dụng browser có cách ly. |
| Proxy | LiveResearchOptions và worker hiện chưa truyền trường proxy | Cấu hình proxy cần nối đầy đủ từ policy được phép đến browser context, có health check. |
| Session | Backend tự truyền file session theo nguồn nếu file tồn tại | Chế độ public và chế độ tài khoản được cấp quyền cần lựa chọn tường minh, ràng buộc workspace. |
| Rank ở Node | `rankedHits` đánh số lại sau canonicalization/dedupe | `rank` là thứ tự trong tập kết quả chấp nhận. Cần thêm vị trí quan sát gốc và phạm vi xếp hạng. |
| Rank ở backend | SocialSearch.SearchAsync tiếp tục dựng Rank bằng `i+1` | Metadata xếp hạng mới phải đi xuyên qua hợp đồng Node, C#, persistence và UI. |
| TikTok | Worker đọc response search do trang phát sinh cho đúng query, kết hợp candidate DOM | Cần quy tắc stream chính và enrichment để giữ thứ tự giữa các lượt tải. |
| Giới hạn | Một lượt tối đa20 kết quả, sáu vòng đọc, deadline Node45 giây và backend50 giây | Pilot cần ghi phần đã thấy, timeout và thời gian từng bước. |
| Lỗi truy cập | Có AccessDenied, LoginRequired, Challenge, RateLimited và Timeout | Dữ liệu đã có và phần chưa truy cập được phải hiển thị riêng trong trạng thái Partial. |

Probe offline dùng candidate giả lập có vị trí2 và4 sau khi loại URL sai và bản trùng. Kết quả hiện tại có rank1 và2. Đây là phép kiểm tra semantics của trường hiện có. Probe chưa đo thứ hạng trên nền tảng live.

Source được đọc trong lượt này gồm [worker search](../../tools/native-search/search.cjs), [provider/parser](../../tools/native-search/providers.cjs), [session state](../../tools/native-search/session-state.cjs), [session wizard](../../tools/native-search/session.cjs), [backend search](../../backend/src/TopProblem.Infrastructure/SocialSearch.cs), [capability](../../backend/src/TopProblem.Core/NativeSearchSpec.cs) và các fixture native-search.

## Thuật toán tìm kiếm gốc và ý nghĩa của Top

YouTube mô tả relevance, engagement và quality là các yếu tố xếp hạng. Lịch sử tìm kiếm/xem có thể ảnh hưởng kết quả. Vì vậy cùng query có thể cho kết quả khác nhau giữa các phiên. [YouTube Search](https://support.google.com/youtube/answer/16090438).

TikTok mô tả search chịu ảnh hưởng của tương tác trước đó, mức khớp query, hashtag, ngôn ngữ và vị trí. Tài liệu cũng mô tả các lựa chọn sort, nhưng capability của adapter phải được kiểm chứng trên bề mặt web và vùng hoạt động thực tế. [TikTok recommendations and search](https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content).

Meta đã công bố cơ chế cá nhân hóa search theo hoạt động tài khoản và cộng đồng. Nguồn dưới được xuất bản năm2018, dùng làm bối cảnh về personalization. Các lựa chọn UI hiện tại vẫn cần đo trên phiên hợp lệ trước khi bổ sung vào capability. [Meta Search](https://about.fb.com/news/2018/11/inside-feed-how-search-works/).

### Bề mặt search hiện được mã hóa trong project

| Nguồn | Bề mặt | Sort hiện hỗ trợ | Thời gian hiện hỗ trợ |
|---|---|---|---|
| Facebook | Posts search | relevance | all |
| TikTok | Video search | relevance | all |
| YouTube | Video results | relevance, popular | all, day, week, month, year |
| Threads | Search Top hoặc Recent | relevance, recent | all |
| Reddit | Posts search | relevance, recent, top | all, hour, day, week, month, year |

Top cần được gắn với nguồn, query, bề mặt và thời điểm quan sát. Ví dụ Threads Top và TikTok Video là hai bề mặt có phạm vi khác nhau. Những trường hợp chưa có bằng chứng vị trí gốc được ghi positionUnknown.

## Thiết kế proxy và cấu hình browser hợp lệ

Playwright hỗ trợ proxy HTTP và SOCKS, cấu hình ở browser hoặc từng context. Với BrandTracker, cấu hình theo context phù hợp cho việc ràng buộc network profile với quyền và công việc đang chạy. Tài liệu chính thức mô tả riêng server và thông tin xác thực proxy. [Playwright Network](https://playwright.dev/docs/network).

Policy đề xuất có hai loại tuyến mạng là Direct và OrganizationProxy. Direct sử dụng kết nối Internet hiện có. OrganizationProxy tham chiếu endpoint do chủ hệ thống cung cấp và secretRef thuộc phạm vi được cấp quyền. Chi phí và quyền sử dụng endpoint phải được xác nhận trước khi bật.

Các kiểm tra khi áp dụng gồm kết nối TLS hợp lệ, DNS/CONNECT, timeout, khả năng truy cập host được cho phép và khả năng giữ kết nối trong một run. Proxy auth failure, proxy transport failure và lỗi từ nền tảng có reason codes riêng. Việc thay network profile là thao tác cấu hình có audit và revision.

### Header và metadata

| Thành phần | Cách dùng đề xuất |
|---|---|
| Ngôn ngữ | Dùng locale của browser context để thiết lập `navigator.language`, định dạng và `Accept-Language` nhất quán. |
| Browser identity | Runtime dùng thông tin mặc định của bản browser đang chạy. Ghi browserVersion và contextVersion để đối chiếu kết quả. |
| Cookie và auth | Browser quản lý theo context của chủ phiên được cấp quyền. Backend chỉ nhận session reference đã kiểm tra quyền. |
| Header navigation | Browser tạo theo thao tác điều hướng thực tế. Các override phục vụ ứng dụng của chủ hệ thống cần allowlist theo origin và mục đích. |
| Timezone và viewport | Khai báo ngữ cảnh tìm kiếm/kiểm thử, lưu metadata cùng kết quả để tái lập. |

Playwright ghi rõ locale ảnh hưởng `navigator.language`, `Accept-Language` và định dạng ngày/số. Các cấu hình này phục vụ ngữ cảnh vùng/ngôn ngữ và khả năng tái lập của lượt tìm kiếm. [Browser context API](https://playwright.dev/docs/api/class-browser#browser-new-context-option-locale).

## Phân tách public và phiên tài khoản

Phiên đề xuất gồm mode, owner/workspace, platform, profileVersion, browserVersion, policyRevision và networkProfileId. Hai mode là Public và AuthorizedAccount.

Public khởi tạo context phục vụ truy cập công khai. AuthorizedAccount cần chủ tài khoản kết nối trực tiếp và chấp thuận phạm vi. Một yêu cầu public gặp màn hình đăng nhập chuyển sang LoginRequired để user quyết định bước tiếp theo.

Session hiện được lưu theo nền tảng trong thư mục server. Với sản phẩm nhiều khách hàng, reference dùng cho công việc phải có binding owner/workspace và loại quyền. Quyền nhìn thấy nội dung trong một phiên đăng nhập cần được kiểm tra riêng với quyền cấp nội dung đó cho workspace của BrandTracker. URL có dạng hợp lệ chỉ chứng minh cấu trúc URL.

Storage state có thể chứa cookie/header nhạy cảm. Cần mã hóa hoặc bảo vệ theo cơ chế lưu bí mật, giới hạn quyền file, audit truy cập và redaction log. UI chỉ hiển thị metadata và trạng thái kết nối. [Playwright Authentication](https://playwright.dev/docs/auth).

## Hợp đồng kết quả đề xuất

Các trường dưới là thiết kế additive cho lô triển khai tiếp theo. Bản ghi cũ dùng giá trị unknown cho metadata chưa được quan sát.

```json
{
  "source": "youtube",
  "surface": "videos",
  "requestedSort": "relevance",
  "observedSort": "unknown",
  "queryRevision": 3,
  "authMode": "public",
  "locale": "vi-VN",
  "contextVersion": "public-search-v1",
  "networkProfileId": "direct",
  "observedUtc": "<server UTC>",
  "rank": 1,
  "nativePosition": null,
  "positionScope": "unknown",
  "resultPageIndex": null,
  "observationMethod": "dom",
  "brandRelevance": "Ambiguous",
  "filteredRank": null,
  "limitation": null
}
```

`rank` phục vụ tương thích với thứ tự kết quả chấp nhận hiện có. `nativePosition` chỉ điền khi adapter có bằng chứng thứ tự, cùng positionScope mô tả rõ organic-video-cards, visible-post-cards hoặc native-response-items. DOM và response có provenance riêng. Nếu chọn response làm nguồn thứ tự chính, DOM chỉ bổ sung metadata theo canonical ID. Với surface hỗn hợp, từng section có section ID và vị trí riêng.

`filteredRank` là thứ tự sau lọc brand/quality. Các query khác nhau có native order riêng. Kết quả hợp nhất lưu mọi query/rank observation để người dùng đối chiếu, cùng phương pháp hợp nhất đã cấu hình.

## Thu thập nhanh và lọc chính xác

1. Sinh query từ profile đã duyệt, gồm tên đầy đủ, alias và context. AWS, FPT Software và FPT University có bộ truy vấn và loại trừ riêng.
2. Mở native search đúng surface và sort được adapter hỗ trợ. Chờ dấu hiệu kết quả hoặc trạng thái nguồn với deadline có bounds.
3. Lưu vị trí quan sát, canonical URL, query revision, metadata và phần nguồn còn thiếu. Chống trùng theo ID, giữ mọi observation để đối chiếu.
4. Dùng matcher hiện có để chia Related, Ambiguous và Unrelated. Hàng mơ hồ có thể được lấy thêm nội dung bài/parent trong budget.
5. Thu comment và reply ở các bài được chọn. Gắn metric với thời điểm, giữ nguồn gốc và coverage.
6. Chạy các lớp chất lượng, nhóm gần trùng, chủ đề, intent và sentiment. Khen, chê và câu hỏi đều có chỗ trong tập đánh giá.
7. Người dùng duyệt evidence/context và chốt snapshot cho AI. Lab hiển thị từng lớp và lý do lọc.

Các hướng tối ưu cần đo gồm browser khởi động sẵn với context cách ly, chờ kết quả theo sự kiện, tái sử dụng kết quả theo query/profile/context revision và ưu tiên lấy metadata trước comment sâu. Cache có scope workspace khi chứa dữ liệu phiên tài khoản. Mọi request tiếp tục đi qua governor và budget của nguồn.

## Trạng thái và quan sát vận hành

| Tình huống | Hành vi đề xuất |
|---|---|
|429 hoặc quota | Lưu retry deadline theo provider, chuyển chờ cooldown, giữ phần kết quả đã có. |
| LoginRequired | User xem yêu cầu kết nối và phạm vi quyền. |
| Challenge/checkpoint | Tạm dừng job và ghi trạng thái cần xác minh theo quy trình nền tảng. |
| Proxy không kết nối được | Ghi ProxyUnavailable hoặc ProxyAuthenticationRequired, có kiểm tra kết nối của Admin. |
| Layout/parser thay đổi | Ghi ParserChanged, lưu fixture đã được làm sạch và coverage tương ứng. |
| Thu hồi quyền hoặc hủy | Hủy request/job theo cơ chế hiện có, admission kiểm tra lại quyền. |

Dashboard cần timeToFirstResults, browserStartupMs, searchLoadMs, acceptedUrls, parsedCards, ambiguousCount,429/login/challenge/timeout rates và số bài đã lấy comment. Chỉ số chất lượng gồm Precision@10, tỷ lệ query có bằng chứng phù hợp và recall trên corpus mẫu gán nhãn. Tốc độ và độ chính xác sẽ được đo trong pilot.

## Các lô nâng cấp đề xuất

| Lô | Deliverable | Kiểm tra bắt buộc |
|---|---|---|
| N1 | Capability/surface và schema rank observation versioned | Tách vị trí gốc, vị trí theo section và rank sau lọc. Payload cũ đọc được. |
| N2 | Public/AuthorizedAccount mode và binding session | Public có phiên lưu trên server vẫn chạy đúng mode. User khác workspace bị từ chối reference. |
| N3 | Network profile và proxy được cấp quyền | Endpoint/secret có audit, redaction, TLS, auth failure và timeout phân biệt. |
| N4 | Governor và cooldown dùng chung | Hai worker tuân thủ lịch, restart giữ deadline và budget. |
| N5 | Tối ưu browser và preview kết quả | Đo startup/first results, context cách ly, cache key đủ revision. |
| N6 | Pilot brand và UI search/Lab | Source order được đối chiếu, lọc có lý do, sàng lọc và snapshot đúng phạm vi. |

N4 dùng thiết kế governor trong [kế hoạch thu thập miễn phí](../plans/2026-11-08-gitnexus-plan-resilient-social-collection.md). Khi triển khai từng symbol cần impact tại HEAD mới và gate trước commit theo AGENTS.md.

## Kiểm thử và giới hạn khảo sát

Fixture hiện có gồm native-search-providers.cjs, native-three-providers.cjs, NativeSearchTests.cs và NativeSearchTimeTests.cs. Hai script browser hiện chỉ định Edge. Trên máy này lượt QC dùng bản Chromium đã cài thông qua wrapper tạm để chạy cùng fixture. Các trang social trong fixture được intercept.

Các ca cần bổ sung ở lô triển khai gồm rank gốc2/4 và rank chấp nhận1/2, mixed sections, DOM/response enrichment, public với session file có sẵn, session khác owner, cache khác profile, proxy secret redaction,429 qua restart và partial data khi gặp login/challenge.

TikTok help article về Discover/Search trả trang không có nội dung đọc được trong lượt này. Phần về tín hiệu xếp hạng dùng nội dung được công cụ tìm kiếm trích từ bài hướng dẫn chính thức về recommendations. Các filter hoặc tab cụ thể phải được kiểm chứng trong pilot theo vùng và phiên. Nguồn Meta năm2018 được đánh dấu là bối cảnh lịch sử.

Báo cáo chưa có số đo tìm kiếm live qua proxy. Kết luận về rank/session đến từ source và probe offline. Mọi con số cải thiện throughput, chất lượng hoặc tỷ lệ challenge cần báo cáo pilot có mẫu và điều kiện rõ ràng.
