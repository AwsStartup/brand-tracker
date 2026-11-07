# BrandTracker — Conversation Search & Intelligence

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

**Cập nhật 04/10/2026:** đọc [research review BrandTracker](brandtracker-research-review.vi.md) và [kiến trúc MVP được chọn](../architecture/brandtracker-architecture.vi.md) trước khi triển khai. Bản dưới đây là kế hoạch gốc; thứ tự hiện tại là Thread Intelligence → Problem Discovery → Temporal Intelligence.

Ngày nghiên cứu: **03/10/2026**, múi giờ Asia/Bangkok. Phạm vi: research, product planning và technical planning trước khi viết backend. Repository tại thời điểm khảo sát chỉ có README.

Định hướng cập nhật theo yêu cầu mới: **tìm kiếm comment/reply theo ngữ cảnh hội thoại; sử dụng tiêu đề và nội dung bài viết để phân loại chủ đề; dùng reaction/engagement làm metadata; phân tích vấn đề là một lớp phía trên search**. Không giới hạn index vào những nội dung AI đã nhận định là complaint.

Các thông số ghi “đề xuất”, “mục tiêu” hoặc “giả thuyết” là quyết định thiết kế, chưa phải kết quả benchmark. “Chưa xác minh” không có nghĩa sản phẩm khác không có tính năng đó. Đây là nghiên cứu tài liệu công khai, chưa phải thử nghiệm tài khoản trả phí hay xác nhận quyền truy cập API.

## PART 1 — Market Research

### 1.1 Bản đồ thị trường và dữ liệu đã kiểm chứng

| Sản phẩm/hệ thống | Người dùng; input và nguồn | Filtering; scoring; AI/NLP | Output, analytics, visualization; business model |
|---|---|---|---|
| Reddit Search | Người dùng Reddit; truy vấn trên nội dung Reddit | Search bài viết/comment; tìm comment trong thread | Kết quả nguồn; baseline bắt buộc của sản phẩm này. [Tài liệu chính thức](https://support.reddithelp.com/hc/en-us/articles/19696541895316-Available-search-features) |
| GummySearch, tham chiếu lịch sử | Founder/researcher; nhóm cộng đồng Reddit | Themes; pain points, solution requests; patterns analysis | Audience research và nhóm vấn đề lặp lại. Từng bán subscription/day pass. [Patterns](https://gummysearch.com/docs/how-to-analyze-reddit-for-patterns-28e0v), [release log](https://gummysearch.com/releases/) |
| Brandwatch Consumer Research | Doanh nghiệp/insight team; truy vấn social data, gồm Reddit | Bộ lọc, sentiment/emotion; AI phân loại entity và giải thích đỉnh thảo luận | Dashboard, báo cáo, alerts; bán giải pháp doanh nghiệp. [AI](https://www.brandwatch.com/wp-content/uploads/2025/11/AI-in-Brandwatch-1-Pager.pdf), [Reddit coverage hiện tại](https://social-media-management-help.brandwatch.com/en/articles/16414214-overview-of-changes-to-brandwatch-s-reddit-coverage-august-2026) |
| Syften | Founder/growth; keywords, communities, posts/comments | Boolean, author/site/type/language; AI accept/reject và lý do | Alerts, stored matches, integrations/API tùy gói; subscription. [Documentation](https://syften.com/documentation) |
| F5Bot | Người theo dõi thương hiệu/chủ đề; Reddit, HN, Lobsters | Keyword routing → AI filter hoặc giám sát trực tiếp bằng mô tả ngôn ngữ tự nhiên | Alerts, dashboard/feeds; free và paid, AI token usage riêng. [AI filtering](https://f5bot.com/docs-semantic), [product](https://f5bot.com/) |
| PainOnSocial | Product builder/founder; chủ đề và các thảo luận Reddit | Vendor mô tả AI phát hiện pain, điểm 0–100 dựa trên frequency/intensity | Pain points, quotes, permalinks, engagement; SaaS trả phí. Chưa kiểm chứng độ chính xác hoặc công thức nội bộ. [Product](https://painonsocial.com/), [scoring description](https://painonsocial.com/blog/pain-point-analytics-discover-customer-needs) |
| ConvoKit | Researcher; corpora hội thoại, speaker, utterance, reply-to | Công cụ phân tích cấu trúc; coarse discourse có nhãn thủ công | Toolkit/dataset học thuật, không phải SaaS discovery hoàn chỉnh. [Reddit corpus](https://convokit.cornell.edu/documentation/subreddit.html), [coarse discourse](https://convokit.cornell.edu/documentation/coarseDiscourse.html) |
| reddit-graph, gsscala | Researcher; tương tác trong subreddit | Xây graph tương tác người dùng | Xuất GEXF và phân tích mạng; repository nghiên cứu, không thấy cam kết production. [Repository](https://github.com/gsscala/reddit-graph) |
| reddit-ai-discourse-analysis | Nghiên cứu discourse; tập dữ liệu Reddit | Community analysis và BERTopic | Pipeline nghiên cứu/visualization; không phải dịch vụ thương mại. [Repository](https://github.com/Kevin-Skinner/reddit-ai-discourse-analysis) |

**Cập nhật ảnh hưởng quyết định:** GummySearch thông báo đóng kinh doanh ngày 30/11/2025, dừng đăng ký mới, LTD còn đến 30/11/2026. Dùng nó để học workflow, không coi là lựa chọn mua mới. Lý do do tác giả nêu không thay thế việc đọc chính sách Reddit hiện hành. [Thông báo của GummySearch](https://gummysearch.com/closing-time/)

Brandwatch thay đổi Reddit coverage từ 28/08/2026; không bảo đảm thu đủ mọi post/comment, bỏ Reddit Engagement Score và thay đổi một số operators. Đây là bằng chứng thực tế rằng schema và metric phụ thuộc nguồn phải có version/capability, không phải lý do suy diễn mọi API Reddit có cùng giới hạn. [Thông báo Brandwatch](https://social-media-management-help.brandwatch.com/en/articles/16414214-overview-of-changes-to-brandwatch-s-reddit-coverage-august-2026)

### 1.2 Kiến trúc công khai, điểm mạnh và khoảng trống cần thử nghiệm

| Nhóm | Technical approach quan sát được | Strength | Weakness/gap cần kiểm chứng | Graph và prediction |
|---|---|---|---|---|
| Reddit Search | Native retrieval; backend/ranking không suy đoán | Đi thẳng đến nguồn | Workflow đối chiếu bằng chứng và định lượng problem là giả thuyết cơ hội | Chưa xác minh problem graph/forecast trong nguồn đã đọc |
| GummySearch | Search/theme/pattern workflow; storage/model không công bố ở nguồn khảo sát | Thiết kế dành cho discovery | Đã dừng kinh doanh; không làm baseline vận hành mới | Pattern không đồng nghĩa forecast; graph cụ thể chưa xác minh |
| Brandwatch | Data ingestion + query segmentation + AI + dashboard | Bao phủ nhu cầu enterprise và nhiều lớp analytics | Cần demo để đo sâu parent-child/stance; phạm vi dữ liệu có thay đổi | Không suy graph Problem→Need từ biểu đồ topic; forecast cụ thể chưa xác minh |
| Syften/F5Bot | Rule match → AI qualification → delivery | Filter trước AI đã là tính năng thực tế | Chưa thấy trong tài liệu khảo sát phép đếm xác nhận độc lập theo problem/sub-thread | Chưa xác minh typed evidence graph/forecast |
| PainOnSocial | AI pain discovery + priority + evidence | Gần ý tưởng nhất ở lớp problem/evidence | Chưa có benchmark công khai trong nguồn đã đọc về dedup, contradiction, calibration | Chưa xác minh graph đầy đủ và dự báo |
| ConvoKit/papers | Utterance, conversation tree, discourse labels | Nền tảng rõ cho conversation analysis | Tích hợp sản phẩm, quyền sử dụng corpus và vận hành còn là việc riêng | Có mô hình cấu trúc; không tự suy thành customer discovery engine |
| Các repository | Topic/community hoặc interaction graph | Cách triển khai nghiên cứu có thể đọc | Chưa audit code, khả năng scale, quyền dữ liệu hay maintenance | Có graph tương tác; chưa thấy đủ User→Problem→Need→Solution |

Nhận xét về gaps ở bảng trên là **suy luận từ phạm vi tài liệu đã khảo sát**, không phải tuyên bố tính năng không tồn tại. Không có nguồn công khai đủ để kết luận đối thủ dùng vector DB/model/graph DB nào. Không coi công cụ “alternative to GummySearch” là mới ra đời sau GummySearch nếu chưa xác minh ngày ra mắt.

### 1.3 Trả lời A–E

* **A — Filter Layer:** Syften và F5Bot chứng minh rule→AI filtering; Brandwatch có query/filter. Đây không phải điểm mới độc lập.
* **B — AI trước analytics/output:** F5Bot/Syften thực hiện qualification trước delivery; Brandwatch phân loại entity; GummySearch có theme/pattern. Chưa thể gọi mọi workflow này là classifier problem có cùng taxonomy.
* **C — Post/comment/reply/cấu trúc:** ConvoKit mô hình hóa utterance và reply-to. Có nghiên cứu Reddit về embeddings sử dụng discussion context; nghiên cứu về agreement/disagreement cho thấy cấu trúc hội thoại có giá trị. Đây là tiền lệ kỹ thuật, chưa chứng minh ưu thế sản phẩm của BrandTracker. [Cheng et al., 2017](https://aclanthology.org/D17-1243/), [I Couldn't Agree More, 2015](https://aclanthology.org/W15-4625/)
* **D — Frequency/severity/growth/recurrence/clusters:** PainOnSocial công bố frequency/intensity; GummySearch có recurring patterns; Brandwatch có peak analysis. Không tìm được một công thức “ProblemScore chuẩn ngành” đã được xác thực trong các nguồn này.
* **E — Graph:** reddit-graph là ví dụ graph tương tác thực. Chưa xác minh được hệ thống khảo sát nào công khai toàn bộ mô hình User/Post/Comment/Product/Problem/Need/Solution với lineage từng cạnh. Điều này chưa đủ kết luận “chưa ai làm”.

### 1.4 Khác biệt và mô hình kinh doanh đề xuất

Khác biệt có thể kiểm chứng: **search trúng đoạn hội thoại, phục hồi đúng ngữ cảnh, tách xác nhận/phản bác/giải pháp, đếm theo account/thread và cho kiểm tra từng bằng chứng**. Filter + graph visualization riêng lẻ rất dễ sao chép. Evidence-backed pain discovery đã có đối thủ.

Moat tiềm năng: evaluation set có quyền sử dụng; chất lượng taxonomy và entity resolution; xử lý disagreement, correction, missing data; workflow kiểm chứng tiết kiệm thời gian; khả năng ingest/xóa dữ liệu đúng quyền; phản hồi người dùng được phép lưu. Graph lớn không tự tạo moat, và không được tích lũy nội dung đã bị yêu cầu xóa để giữ “lợi thế dữ liệu”.

Pilot nhắm product researcher/PM trước, thu phí workspace + quota analysis/indexed scope theo chi phí thực tế. Không bán lại raw Reddit data nếu chưa có quyền. Unit economics phải gồm phí nguồn dữ liệu, AI, SQL Server, lưu trữ, refresh/deletion và hỗ trợ; chưa đủ thông tin để chốt giá bán.

Thử nghiệm: cùng corpus và 20 câu hỏi thực tế, so sánh native/keyword search, search+LLM summary, rồi BrandTracker. Người đánh giá không biết hệ thống; đo thời gian tìm đủ evidence, nDCG@10, lỗi nhầm agreement/confirmation, unsupported claims, cost và mức sẵn sàng trả tiền. Chỉ tuyên bố khác biệt sau khi có kết quả.

## PART 2 — Reddit API Research

### 2.1 Quyền truy cập hiện hành

Responsible Builder Policy cập nhật 05/06/2026 yêu cầu explicit approval trước khi dùng API; commercial use cần chấp thuận bằng văn bản. Devvit là hướng cho ứng dụng trên Reddit; use case không phù hợp cần gửi ticket. Không lấy quyền moderator/RFR làm quyền chạy sản phẩm thương mại. Chính sách cũng hạn chế suy luận đặc điểm nhạy cảm và tái định danh. [Responsible Builder Policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy)

Data API Terms §2.4, §3, §4 giới hạn quyền nội dung, yêu cầu thỏa thuận riêng cho commercial/use case ngoài phạm vi, điều kiện training và attribution. **Không có cơ sở kết luận “inference bằng external LLM được tự động cho phép”**. Chưa thấy blanket prohibition riêng cho mọi inference; quyền inference/embedding/sharing phải được làm rõ theo approved use case và hợp đồng. [Data API Terms](https://redditinc.com/policies/data-api-terms)

Quyết định vận hành đề xuất: collector và external AI tắt mặc định đến khi có hồ sơ quyền tương ứng; dùng fixture tự tạo để phát triển. Hồ sơ đề nghị Reddit cần mô tả search index, thời hạn lưu, external processor, inference/embedding, không training, cách xóa bản sao và outputs, attribution, redisplay/export, user/account graph. Dùng model local cũng không tự tạo quyền xử lý nguồn.

Thông báo Reddit tháng 8/2026 định hướng chuyển third-party apps sang Developer Platform, nhưng nói chưa chuyển ngay và không trong năm đó; mốc đăng ký app nêu là 30/09/2026. Ngày nghiên cứu đã qua mốc này: đăng ký/xác minh luồng hiện tại, không dùng tutorial tạo app cũ làm bảo đảm được cấp quyền. [Thông báo chính thức](https://www.reddit.com/r/redditdev/comments/1vgbm9c/our_plans_for_the_future_of_reddits_public_data/), [App registration](https://developers.reddit.com/app-registration)

### 2.2 OAuth, endpoints và comment tree

API Wiki hiện hành yêu cầu OAuth đã đăng ký, User-Agent mô tả ứng dụng; free eligible access được ghi 100 QPM/client, trung bình cửa sổ 10 phút. Đây không phải quota mặc định cho SaaS thương mại. Theo dõi `X-Ratelimit-Used/Remaining/Reset`; cấu hình quota theo quyền được cấp. Wiki cảnh báo tài liệu legacy có thể lỗi thời. [Reddit Data API Wiki](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki)

Contract kỹ thuật cần kiểm thử khi có approval: `GET /r/{subreddit}/top` hoặc `/new` cho discovery, `GET /comments/{postId}` lấy cây ban đầu, `GET /api/morechildren` mở rộng placeholders, `GET /api/info` refresh IDs. Listing dùng `after/before/limit`, không phải page number; `morechildren` tối đa 100 IDs và chỉ một request đồng thời. Dùng tên tham số `link_id` theo bảng endpoint, vì mô tả prose legacy có chỗ ghi `link`. [Live API documentation](https://www.reddit.com/dev/api/)

Thiết kế client: approved OAuth grant được cấu hình riêng; server giữ client secret/refresh token nếu flow cần, tự refresh trước hết hạn, scope tối thiểu đọc; chỉ gọi host API cố định. Token acquisition phụ thuộc loại app được Reddit duyệt, không mặc định password grant. URL người dùng chỉ để trích post ID, không làm URL tùy ý cho HTTP client.

Lưu fullname `t3_*` cho post, `t1_*` cho comment, `t2_*` author nếu được cung cấp. Comment có `parent_id=t3_*` là top-level, `parent_id=t1_*` là reply; reply dùng cùng bảng Comments. Cây có thể bị khuyết do budget, removed content hoặc API. Listing hết cursor chỉ kết luận “hết phần API trả về”, không “đã crawl hết lịch sử”.

### 2.3 Retention, xóa, attribution và reaction

Wiki yêu cầu xóa nội dung đã bị xóa trên Reddit và thông tin định danh khi account bị xóa; khuyến nghị thường xuyên xóa dữ liệu lưu trong 48 giờ. **48 giờ là khuyến nghị trong Wiki, không phải cách diễn đạt một SLA phổ quát áp dụng mọi hợp đồng.** [API Wiki — deletion rules](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki)

Thiết kế đề xuất: `ExpiresAt` theo quyền; refresh/reconciliation có ngân sách ưu tiên; tombstone lập tức chặn search/AI; purge text/title/raw/quotes/embeddings/cache và làm mất hiệu lực insight liên quan; rebuild aggregation. Backup có hạn giữ, quy trình restore phải áp lại deletion ledger trước khi phục vụ. Không chỉ `IsDeleted=true` rồi giữ body/raw vĩnh viễn. Khi chưa rõ quyền giữ derived data, xử lý bảo thủ bằng invalidate/purge. Tách author deletion khỏi content deletion: ẩn danh account không tự chứng minh post cũng đã bị xóa.

UI hiển thị nguồn và permalink đúng nội dung; không tự nhận liên kết chính thức hay dùng logo như mặc định. Lưu `score` bằng tên **Reddit score**, không đặt thành “số upvote chính xác”. Không tính người đồng ý từ số vote. Không có căn cứ trong contract khảo sát để xây danh sách người react/vote hay chuẩn hóa Facebook reaction vào Reddit; MVP chỉ lưu metrics aggregate có sẵn, còn thiếu để `null` cùng lý do. Không suy location cá nhân từ subreddit; địa điểm được nhắc đến gắn với nội dung.

### 2.4 Official API so với HTML scraping

| Factor | Official API, nếu được duyệt | HTML scraping |
|---|---|---|
| Stability | Contract có tài liệu, vẫn cần adapter/version | DOM, hydration và pagination dễ đổi |
| Compliance | Approval và terms vẫn là điều kiện | Trang public không tự cấp quyền thu thập |
| Maintenance | OAuth/quota/tree reconciliation | Thêm parser, UI rendering, chặn truy cập |
| Data structure | IDs, timestamps, parent references | Khó bảo đảm đầy đủ/đúng parent |
| Comments/replies | Tree + expansion có kiểm soát | Nội dung tải lười/collapsed gây thiếu |
| Rate limits | Headers/quota được cấp | Không có quota ổn định để dựa vào |
| Production suitability | Lựa chọn đề xuất theo hợp đồng | Không chọn làm fallback né API |
| MVP suitability | Một thread sau approval | Không cần xây scraper để chứng minh pipeline |

Bảng là đánh giá kỹ thuật/thiết kế; không phải chứng nhận pháp lý. Chưa có approval trong workspace. Phiên nghiên cứu này chỉ xem nguồn public, chưa ingest dataset qua API hay gửi Reddit corpus sang LLM bên ngoài.

## PART 3 — MVP Strategy

| Tiêu chí | A: một thread | B: một subreddit, ~100 posts | C: một domain, nhiều subreddits |
|---|---|---|---|
| Development complexity | Thấp nhất; vẫn có tree và partial data | Thêm discovery/batch/dedup | Thêm taxonomy/coverage/cross-community |
| Data quality | Dễ kiểm tra thủ công; selection bias mạnh | Đa dạng hơn nhưng thiên lệch cộng đồng | Đa dạng hơn, không thành mẫu đại diện xã hội |
| AI cost | Bounded theo retained tokens | Tăng theo nội dung, cache giảm lặp | Lớn nhất; phải có budget theo job |
| API complexity | OAuth + một tree + expansion | Cursor, refresh và nhiều jobs | Quota scheduling theo scope |
| Graph complexity | Một cây + semantic edges | Cluster liên thread | Entity/problem resolution khó hơn |
| Analytics usefulness | Hiểu thread, không suy thị trường | Tần suất/recurrence có mẫu số | So sánh cộng đồng nếu coverage tương thích |
| Demo value | Rõ ràng, dễ giải thích | Search có lựa chọn thật | Ấn tượng nhưng dễ che lỗi pipeline |
| Prove concept | Chứng minh kỹ thuật và evidence | Chứng minh giá trị retrieval/discovery | Chứng minh portability trong domain |
| Real problems | Tìm report cụ thể; chưa validation demand | Kiểm tra lặp lại và phản ví dụ | Kiểm tra phạm vi/tính khác nhau |
| Scale later | Có thể nếu IDs/provenance chuẩn | Đo được chi phí/capacity | Chỉ mở sau khi gate chất lượng đạt |

**MVP 0 — Thread Lab:** chọn EV charging làm chủ đề đánh giá, ingest một thread, search trong comment/reply, tree, rule/classification/extraction, evidence, metrics và graph giới hạn. Một domain là ranh giới ngữ nghĩa; một thread là khối lượng dữ liệu. Hai lựa chọn không loại trừ nhau.

**MVP 1 — Subreddit Search:** ~100 posts trong cùng subreddit, có mẫu theo thời gian/engagement chứ không chỉ top; tìm kiếm liên thread, grouping, problem dedup, independent confirmation. Giai đoạn này mới có căn cứ đánh giá search engine hữu ích.

**MVP 2 — Domain Intelligence:** ~1.000 posts/nhiều subreddit trong một domain, semantic retrieval, recurrence, temporal comparison và entity resolution được benchmark.

**MVP 3 — Scale có kiểm soát:** tăng tải trên phạm vi đã chứng minh, đo search latency/quota/cost/deletion throughput, tách Worker nếu cần. Multiple domains/platforms là bước sau khi quyền và connector được kiểm tra riêng; không tự thêm Facebook/TikTok vào MVP.

## PART 4 — Filter / Signal Layer

### 4.1 Hai đường xử lý

```text
Collect → normalize → permitted content + structural validation
                           ├─→ search index: toàn bộ nội dung đủ điều kiện tìm kiếm
                           └─→ analysis selection → signal → optional semantic → AI
```

Filter nhằm tiết kiệm AI không được làm mất câu trả lời trung tính/giải pháp khỏi search. Tiêu đề/body tạo `PostTopics`; comment có thể có `CommentTopics` khác hoặc topic phụ. Không kế thừa topic bài viết thành nhãn chắc chắn cho mọi reply. Lưu `assignedBy=inherited|rule|model|human`.

### 4.2 Data/content quality rules

Mỗi evaluation xuất `decision=Keep|ContextOnly|SkipAnalysis|Purge`, `ruleCodes[]`, `featureValues`, `filterVersion`. Hard veto không được bù bằng nhiều engagement. Các ngưỡng dưới đây là khởi điểm kiểm thử, không phải benchmark.

| Rule | Purpose/input | Output, score/threshold | Implementation |
|---|---|---|---|
| Deleted/removed post/comment | Không phân tích text không còn khả dụng; status API | Purge/withheld; eligible=0 | Tombstone, dependency invalidation; giữ structural stub tối thiểu nếu được phép |
| Empty | Body sau trim rỗng | SkipAnalysis; meaningful=0 | Post link-only vẫn giữ title; parent còn tồn tại dạng context |
| Too short | Tokens, parent context | `<5 tokens` chỉ là flag, không auto delete | “Me too” có thể confirm; “No” có thể disagree; đưa cùng parent |
| Duplicate external ID | Re-fetch cùng nguồn/object | Một object, update version | Unique(SourceId,ExternalId), transaction |
| Duplicate text | Hash nội dung chuẩn hóa | DuplicateGroup, không cộng cùng evidence lặp | Hash không gộp identity; câu ngắn giống nhau từ account khác không mặc định spam |
| Duplicate/crosspost | Canonical source/link | Gắn cluster nguồn phụ thuộc | Giữ từng conversation; không đếm crosspost như xác nhận độc lập tự động |
| Bot-like | Account metadata có sẵn, repeated pattern | Suspicious flag; không “xác suất bot” bịa | Known service accounts tách khỏi human confirmations; có override |
| Spam-like | Repeated URLs/text trong corpus | Quarantine khi nhiều dấu hiệu; review | Không thu lịch sử account ngoài scope để chấm spam |
| Link-only comment | Text chủ yếu URL | ContextOnly, trừ khi nhãn solution/link evidence | Không crawl URL đích tự động |
| Irrelevant | Topic + content + ancestors | Deprioritize cho analysis, vẫn searchable | Kết hợp rule/semantic, sample negative để audit recall |
| Unsupported language | Detected language/confidence | Unknown hoặc route model phù hợp | Không gán noise chỉ vì không phải tiếng Anh |

`PostQualityScore` MVP nên là tập feature giải thích được (`readable`, `hasContext`, `duplicate`, `suspectedSpam`), không cộng số tùy ý. UI có eligibility badge và lý do. Nếu cần scalar để sort, chỉ thêm sau khi có nhãn chất lượng và evaluation.

### 4.3 Relevance: so sánh và hybrid

| Approach | Accuracy kỳ vọng cần đo | Cost/latency | Complexity | Explainability | Scale |
|---|---|---|---|---|---|
| Keyword/rule | Tốt cho từ cụ thể; yếu paraphrase, sarcasm | Thấp | Thấp | Rule match rõ | Cao |
| Embedding cosine | Tìm paraphrase; dễ nhầm topic gần nghĩa | Chi phí tạo vector + retrieval | Vừa | Similarity không giải thích được claim | Tốt nếu index/batch phù hợp |
| LLM classification | Hiểu parent/context hơn; vẫn sai | Cao và biến động hơn | JSON, retry, eval | Evidence span + reason ngắn, không cần chain-of-thought | Bounded jobs, cache |

Hybrid đề xuất: hard quality → broad keyword/topic candidate → optional embeddings → small classifier ở đoạn mơ hồ → deep extraction ở đoạn có tín hiệu. Semantic filter là AI inference, nên dù chạy trước deep LLM vẫn cần quyền, version và chi phí. Không bắt buộc embeddings cho một thread.

Chọn threshold bằng tập gán nhãn: ưu tiên recall ở filter, precision ở output insight. Có grey zone cần context/human review. Audit một mẫu nội dung bị loại; nếu chỉ evaluate những nội dung được giữ sẽ không đo được false negatives.

### 4.4 Problem classification

Multi-label intents: `QUESTION, COMPLAINT, PROBLEM, REQUEST, FEATURE_REQUEST, RECOMMENDATION_REQUEST, PRAISE, REVIEW, STORY, GENERAL_DISCUSSION, NOISE`. Tách `stance=Support|Contradict|Mixed|Unknown`, `targetProblemId`, `selfReportedExperience`, emotion, explicit need và evidence spans. Một review có thể vừa praise vừa report problem.

Ví dụ tự tạo: “I hate this app” → complaint, thiếu failure/context, chưa publish concrete problem. “Every Monday I wait 30 minutes and cannot book a slot” → report có recurrence, time cost, blocked task; mức phổ biến trên thị trường vẫn unknown. “Me too” với parent cụ thể có thể là confirmation yếu; trích parent làm context, không đếm lại parent như evidence mới.

### 4.5 Signals và scoring không tạo cảm giác chính xác giả

Nghiên cứu đã tìm được các họ signal frequency/intensity/evidence và discourse structure, **chưa tìm thấy trọng số có thể chuyển nguyên sang sản phẩm này**. Vì vậy MVP hiển thị scorecard; không dùng `frequency + upvotes + frustration` với đơn vị khác nhau.

| Signal | Normalization/formula đề xuất | Weight MVP | Lý do/giới hạn |
|---|---|---|---|
| Popularity | Raw score; khi đủ mẫu có percentile theo tuổi bài/cộng đồng | 0 trong Problem Strength | Được chú ý không đồng nghĩa đau đớn |
| Frequency | Distinct problem-bearing content / classified eligible content | Hiển thị riêng | Kèm numerator, denominator và unknown |
| Cross-account confirmation | Distinct known author IDs reporting same problem | Hiển thị riêng | Account không bảo đảm người độc lập; thiếu author không gộp thành một người |
| Recurrence | Distinct sampled threads và time buckets có report | Hiển thị riêng | Phân biệt tự nói “hằng tuần” với quan sát qua nhiều tuần |
| Explicit need | Has cited desired outcome, boolean | Cột riêng | Request feature chưa chắc actual need |
| Workaround/attempt | Has cited attempted action; distinct content IDs | Cột riêng | Nhắc solution khác với đã thử thành công |
| Time/money | Giá trị + unit + currency + period hoặc null | Cột riêng | Không quy đổi thiếu ngữ cảnh, không đoán WTP từ chi phí |
| Frustration | Evidence-backed categorical intensity | Cột riêng | Tone có thể sarcastic và lệch văn hóa |
| Depth/participants | Observed depth và distinct known accounts | 0 trong severity | Cấu trúc trao đổi không phải độ nghiêm trọng |
| Velocity | New event count / observation duration | Temporal riêng | Cần timestamps/coverage phù hợp |

**Problem Strength (ordinal 0–3, rubric đề xuất):** 0 = complaint chung; 1 = failure cụ thể; 2 = failure + hậu quả cụ thể có evidence; 3 = có mô tả bị chặn mục tiêu quan trọng hoặc tác động lặp lại đáng kể, kiểm tra thủ công. Unknown nếu không đủ evidence. Chấm từng report; problem cluster hiển thị phân bố/median của reports đã chấm cùng denominator, không lấy report cực đoan đại diện cả cụm.

**Confidence:** MVP dùng `Unreviewed / EvidenceValidated / HumanReviewed`, kèm context completeness và validation status. Model self-confidence chỉ lưu chẩn đoán, không hiển thị 0.87 như xác suất đúng. Muốn probability: tập held-out theo thread, nhãn adjudicated, reliability bins/Brier score và calibration; sample quá ít thì tiếp tục dùng categorical.

**Evidence Count:** ba số riêng `distinct content / known accounts / threads`; có thêm unknown-author content. Một comment có một author nên số account không thể vượt số content trong cùng phạm vi. Ví dụ “12 users, 7 comments” phải bị kiểm tra, không xuất tự do từ LLM.

**Growth:** tỷ lệ mention theo mẫu số ổn định, mô tả tại PART 5. Một thread không có cross-thread growth score.

**Conversation Strength:** vector `participants, replyRatio, median/maxDepth, confirmationAccounts, contradictionAccounts, solutionAttempts`; MVP không trộn thành số duy nhất.

Nếu sau này cần PriorityScore: định nghĩa outcome “người nghiên cứu ưu tiên kiểm chứng”, thu pairwise labels, kiểm tra inter-rater agreement, học trọng số chuẩn hóa có regularization, tách test theo thread/time, báo uncertainty. Score đó dự đoán ưu tiên nghiên cứu; không dự đoán startup thành công.

## PART 5 — AI Architecture, Search và Analytics

### 5.1 Pipeline theo stage

1. **Pre-AI:** code tính structure/quality; tạo input đã được phép gồm post context, target comment, ancestors và một số sibling cần thiết. Giới hạn budget theo sub-thread, tránh cắt parent chain vô hình.
2. **A — Classification:** model nhỏ gán relevance/intents/stance, flags và spans; output unknown khi mơ hồ.
3. **B — Extraction:** model mạnh hơn chỉ chạy với candidates: problem, need, pain, product/service/company/location mentioned, industry, self-described user role, emotion, cause hypothesis, attempted/desired solution.
4. **C — Synthesis:** tổng hợp validated evidence theo cluster/sub-thread, bao gồm phản bác và điều kiện xảy ra. Nguyên nhân suy luận gắn `hypothesis`, không “fact”.
5. **D — Analytics:** SQL/C# tính số lượng và thời gian trên facts đã validate. Không nhờ LLM đếm comments, users, depth, frequency hay growth.

Không suy đặc điểm nhạy cảm của author. `UserType` nếu cần chỉ là vai trò tự nêu trong đoạn evidence, không là profile dài hạn. `Location` là địa điểm nội dung đề cập, không home location.

Contract input/output mẫu dùng IDs synthetic:

```json
{
  "input": {
    "postId": "fixture-post-1",
    "targetIds": ["fixture-comment-4"],
    "contextIds": ["fixture-post-1", "fixture-comment-2"],
    "contentVersion": "v1",
    "contextComplete": true
  },
  "output": {
    "intents": ["PROBLEM", "COMPLAINT"],
    "problem": "Không xác định được thứ tự chờ sạc",
    "need": "Biết lượt tiếp theo",
    "evidence": [{"contentId": "fixture-comment-4", "start": 0, "end": 42}],
    "stance": "Support",
    "cause": null,
    "modelConfidence": null
  }
}
```

Offset chỉ minh họa schema, không phải evidence thật. Backend kiểm tra enum/JSON Schema, evidence ID thuộc run và scope, offsets hợp lệ trên content version, span thực tồn tại, đúng author và timestamps; sau đó semantic validation/human sampling. JSON hợp lệ không bảo đảm ý nghĩa đúng. Cấm tool execution từ nội dung; comment là untrusted text, phải chống prompt injection. Model không có quyền fetch URL, tạo IDs hoặc sửa count.

AI cache key gồm content+context version, topic/filter version, model, prompt/schema version. Edit parent khiến child analysis stale; delete bất cứ input dependency nào làm run mất hiệu lực. Log chỉ IDs/tokens/timing/error codes; không log raw prompt/token bí mật. Provider retry có budget; không tự replay vô hạn các request tốn tiền.

### 5.2 Search là module độc lập

Đơn vị index: comment/reply, cộng post document riêng. Kết quả phải có snippet đích, title, source, parent context, topic, date, source metrics nullable, permalink, `matchType=direct|context`, freshness và coverage. Group theo post để một thread dài không chiếm toàn bộ trang.

MVP lexical search dùng SQL Server Full-Text Search, `CONTAINSTABLE`/`FREETEXTTABLE`; `RANK` là relevance tương đối, không confidence và không khẳng định là BM25. [Microsoft CONTAINSTABLE](https://learn.microsoft.com/en-us/sql/relational-databases/system-functions/containstable-transact-sql?view=sql-server-ver17)

Candidate generation đề xuất: direct comment match, post match và (MVP 2) semantic match là ba danh sách riêng; context-only hit phải ghi rõ và không nhân hàng nghìn reply chỉ vì title match. Parent context được nạp sau retrieval. Nội dung direct match được ưu tiên, diversity theo thread; không boost vô hạn bởi engagement. Filters được áp trước candidate cap hoặc overfetch có kiểm chứng để tránh mất recall; facet count và total phải nói rõ exact hay approximate.

Hybrid sau này có thể dùng Reciprocal Rank Fusion `sum(1/(k+rank_i))`; k là hyperparameter phải tune, không làm “ProblemScore”. Query semantic tốn một embedding, không gửi toàn corpus qua LLM mỗi search. Evaluation gồm keyword, paraphrase, negation, short replies, off-topic comments, contradictory replies và queries không có kết quả.

### 5.3 Embedding và clustering

| Phương án | Ưu/nhược | Quyết định |
|---|---|---|
| SQL Server only, lexical | Ít hạ tầng; semantic recall hạn chế | MUST cho MVP 0/1 |
| SQL Server + vectors lưu binary, exact cosine trong C# | Hợp vài nghìn candidates; CPU/RAM tăng tuyến tính | Optional pilot; benchmark trước |
| SQL Server native vector | SQL Server 2025 có vector type; một số vector indexing features vẫn cần preview flag | MVP không phụ thuộc preview; kiểm chứng đúng edition/version/RDS trước khi bật |
| External vector database | Hữu ích khi tải/latency đòi hỏi; thêm sync/delete/backup | Chỉ thêm sau benchmark chứng minh cần |

Không có “pgvector extension cho SQL Server”; phải dùng tính năng đúng engine. [SQL Server 2025 Linux feature matrix](https://learn.microsoft.com/en-us/sql/linux/sql-server-linux-editions-and-components-2025?view=sql-server-ver17)

Ứng viên thử nghiệm local: multilingual E5 small/base so với multilingual model lớn hơn; chọn bằng quality/latency trên corpus mục tiêu. Bài báo E5 công bố nhiều kích cỡ phục vụ tradeoff này; không chứng minh model nhỏ tốt nhất cho dữ liệu của ta. [E5 technical report](https://arxiv.org/abs/2402.05672)

Vector model/dimension/preprocessing phải version; không so vectors từ hai model khác nhau. Với một thread: AI đề xuất normalized problem rồi reviewer merge/split. Với nhiều thread: similarity tạo candidate pairs, kiểm tra entity/task/failure/condition và contradiction trước merge. Clustering cùng topic không đồng nghĩa cùng problem. BERTopic là tham khảo nghiên cứu, không kéo thêm Python backend vào MVP.

### 5.4 Conversation metrics

Quy ước post depth=0, top-level comment=1, reply sâu hơn >=2. `N` là số comments quan sát, `R` là số comment có parent comment xác định; missing parent có counter riêng. Không tạo một author chung cho `[deleted]`.

| Metric | Định nghĩa code/SQL | Giới hạn |
|---|---|---|
| Participants | Distinct known accounts trong scope, cộng unknown-author count riêng | Không phải số người duy nhất ngoài đời |
| Reply count/ratio | R; R/N khi N>0 | Unknown parent không thành top-level giả |
| Conversation depth | Max/median depth trên path đã xác định | Path khuyết thì unknown; không đoán depth |
| Conversation density | Đề xuất dùng replyRatio + replies/active participant | Graph density thuần của cây gần như chỉ phụ thuộc N, ít hữu ích |
| Agreement rate | Agree/(Agree+Disagree) trên stance có target xác định | Báo Mixed/Unknown riêng; agreement với giải pháp khác agreement với problem |
| Problem confirmation | Distinct accounts tự report cùng problem | “Tôi đồng ý” chưa chắc là trải nghiệm |
| Solution attempt count | Distinct evidence về thực sự thử solution | Mention/recommendation là counter khác |
| Alternative mentions | Distinct content/entity pairs được validate | Không coi số lần model viết tên là count |
| Emotion/intent | Distribution trên classified eligible contents | Có unknown/unclassified; multi-label tổng có thể >100% |

### 5.5 Temporal metrics

Giữ `CreatedAt` (event time), `RetrievedAt` (observation), `SourceEditedAt`, `MetricSnapshot.ObservedAt`. Lấy một snapshot hiện tại không dựng được lịch sử vote.

* `CommentVelocity = comments_created_in_window / elapsed_hours`, chỉ so khi collection coverage tương đương.
* `UserGrowth = newly_observed_known_accounts / window`; không gọi là tăng người dùng sản phẩm.
* `ProblemMentionRate_t = distinct problem-bearing comments_t / eligible classified comments_t`.
* `Growth_t = (rate_t - rate_previous) / rate_previous` khi mẫu số đủ và baseline >0; baseline=0 trả `newly_observed`, không phần trăm vô hạn.
* `Recurrence = number of distinct observed windows/threads with independent reports`; tách khỏi recurrence được người viết tự kể.

Ví dụ 2→7→20→43 chỉ là số mention lịch sử; chưa biết tốc độ thu thập/mẫu số nên chưa đủ gọi emerging. Cờ emerging đề xuất cần nhiều window liên tiếp, minimum sample, coverage tương thích, tăng tỷ lệ chứ không chỉ raw count; thresholds phải calibrate. Forecast chỉ triển khai sau time-series holdout/backtesting và có uncertainty, nằm LATER.

### 5.6 Chi phí

Ước tính theo `sum(input_tokens × input_rate + output_tokens × output_rate) + embedding + data_license + compute`. Ví dụ planning tự đặt: 300 comments × 120 tokens, filter giữ 40%, context nhân 2 → khoảng 28.800 input tokens stage A; 20% đi extraction, synthesis tính riêng. Đây không phải chi phí/thống kê Reddit thực đo. Giá model/licensing chưa chốt nên không bịa USD/thread. Hiển thị token estimate trước run, actual cost sau run; cache và budget cap theo workspace/run.

## PART 6 — Problem Graph

Graph MVP là relational projection, không cần Neo4j. Core nodes: `Source, Community(Subreddit), Author, Post, Comment, Topic, Problem, Need, Solution, Entity` (Product/Company/Service/Location). Reply là Comment có parent, không cần loại persistence riêng.

```mermaid
flowchart LR
  A[Author] -->|WROTE| C[Comment / Reply]
  A -->|CREATED| P[Post]
  C -->|REPLIES_TO| C2[Parent Comment]
  C -->|IN_THREAD| P
  P -->|BELONGS_TO| S[Subreddit]
  P -->|CLASSIFIED_AS| T[Topic]
  C -->|SUPPORTS / CONTRADICTS| PR[Problem]
  PR -->|REQUIRES| N[Need]
  SO[Solution] -->|ADDRESSES| PR
  C -->|MENTIONS| E[Product / Company / Location]
```

Structural edges đến từ source metadata. Semantic edges có evidence IDs, run/version, validation status. `Product HAS Problem` đổi UI thành **“được nhắc trong report về problem”**; một complaint không chứng minh sản phẩm luôn lỗi. `Author EXPERIENCES Problem` chỉ là projection của self-report, không thuộc tính suy đoán thường trực. Mỗi cạnh suy luận phải mở được evidence; graph không có evidence bị ẩn hoặc đánh dấu hypothesis.

Tối đa 100 nodes mặc định (đề xuất), mở rộng theo node/problem/sub-thread, có `truncated` và pagination; không render hairball toàn corpus. Neo4j chỉ xét khi truy vấn nhiều hop/graph algorithms đã được đo vượt khả năng SQL/index hiện tại. Visual graph không phải lý do đủ để thêm database.

## PART 7 — SQL Server Schema

Data dictionary chi tiết, nullable, indexes, constraints và ERD nằm ở [sql-schema.vi.md](../architecture/sql-schema.vi.md). Thiết kế dùng ID nội bộ `bigint`, source IDs là string có unique composite; timestamps UTC `datetime2(3)`; soft status đi cùng content purge.

Nhóm tables: Sources/SourcePermissions; Communities (Subreddits view); Authors; Contents + Posts/Comments; ContentVersions/RawPayloads; MetricSnapshots (PostMetrics/CommentMetrics views); Topics/ContentTopics; AnalysisRuns/AIAnalyses/AnalysisInputs; FilterEvaluations; Problems/ProblemEvidence/ProblemSignals; Entities/Mentions/SemanticRelations/RelationEvidence; SearchDocuments; IngestionRuns/IngestionPendingItems; DeletionLedger. Không tạo đầy đủ các abstraction cho đa nền tảng ngay; source discriminator và contracts đủ để mở sau.

## PART 8 — ASP.NET Core Architecture

```text
backend/src/
  TopProblem.Api/             REST + Razor Pages + composition root
  TopProblem.Core/            domain + use cases + ports, chia folders theo module
  TopProblem.Infrastructure/  EF, SQL search, Reddit, AI adapters, jobs
tests/
  TopProblem.UnitTests/
  TopProblem.IntegrationTests/
docs/
docker/                      tạo khi bắt đầu implementation
```

Ba projects đủ cho modular monolith đầu tiên; không tách Application/Domain thành assemblies nếu chưa có lợi ích. Modules: Ingestion, Conversations, Search, Filtering, Analysis, Problems, Analytics, Graph, DataLifecycle. Core không phụ thuộc EF/provider SDK; Api trả DTO, không EF entities. Dùng ASP.NET Core/EF Core phiên bản supported, đề xuất .NET 10 cho dự án mới; xác nhận SDK/package khi scaffold. [Microsoft ASP.NET Core 10 hosted services](https://learn.microsoft.com/en-gb/aspnet/core/fundamentals/host/hosted-services?view=aspnetcore-10.0)

| Job option | Persistence/retry | Hợp với | Quyết định |
|---|---|---|---|
| BackgroundService | Lifecycle có sẵn; durable queue/recovery phải tự xây | Demo ngắn hoặc poller đơn giản | Không chọn tự viết job queue MVP |
| Hangfire + SQL Server | Job state nằm SQL; tích hợp ASP.NET Core | Ingestion/AI jobs có retry, giám sát | **Chọn cho MVP**, dùng database sẵn có |
| Quartz.NET + AdoJobStore | Persistent scheduling, trigger/misfire | Lịch phức tạp | Có thể dùng sau nếu scheduling là nhu cầu chính |

Nguồn: [Hangfire SQL](https://docs.hangfire.io/en/latest/configuration/using-sql-server.html), [ASP.NET integration](https://docs.hangfire.io/en/latest/getting-started/aspnet-core-applications.html), [Quartz job stores](https://www.quartz-scheduler.net/documentation/quartz-3.x/tutorial/job-stores.html). Persistence không cho exactly-once: mọi handler vẫn idempotent, claim run bằng trạng thái/version và unique key; tránh double-charge AI khi job replay.

MVP chạy Hangfire server trong API process, một replica. Job payload chỉ chứa run IDs, không raw comment/secret để tránh nội dung bị giữ trong job history. Worker tách process khi HTTP latency bị ảnh hưởng, deploy interruptions hoặc cần scale independently; vẫn cùng modules/database, không đổi thành microservices. Dashboard job chỉ local/private; production có auth.

Collector services: `RedditClient` (OAuth, HTTP), `RedditPostCollector` (listing/post), `RedditCommentCollector` (tree/expansion), `RedditThreadCollector` (orchestrate), `ContentNormalizer`, `DeletionReconciler`. Public use case nhận subreddit/postId/budget; cursor là opaque source token, lưu sau transaction thành công.

Algorithm đề xuất: validate scope → load cursor/frontier → wait rate permit → request cancellation-aware → persist normalized objects + raw per object + checkpoint → enqueue unexpanded IDs → loop tới frontier hết hoặc budget/time/cancel. `morechildren` có semaphore theo client. 429 theo Retry-After/reset; 5xx/network retry exponential backoff+jitter có giới hạn; 401 refresh một lần, 403 không retry mù. Đặt deadline, max requests/comments/tokens. Status `Partial` nếu dừng trước khi giải quyết frontier; resume được, không busy loop.

Observability: request ID/run ID, counts/stage latency/quota wait, failed expansions, token usage, stale insight count, deletion backlog; không log text nguồn. Health/live kiểm tra process; health/ready kiểm tra SQL/schema/search capability; nguồn Reddit outage không nhất thiết làm mất khả năng search dữ liệu còn được phép giữ.

## PART 9 — API Design

| Method/path | Input/output chính |
|---|---|
| `POST /api/reddit/threads/analyze` | URL + filter + budgets; `202` AnalysisRunDto và Location |
| `GET /api/runs/{id}` | State/stage/progress/coverage/errors/token usage |
| `POST /api/runs/{id}/cancel` | Yêu cầu cooperative cancellation, không xóa source |
| `POST /api/runs/{id}/resume` | Resume pending frontier nếu quyền/budget còn hợp lệ |
| `GET /api/threads/{id}` | PostOverviewDto, source và freshness |
| `GET /api/threads/{id}/comments?parentId=&cursor=` | Flat page + parent links, không trả tree vô hạn |
| `GET /api/comments/{id}/context` | Ancestors + scoped siblings, missing flags |
| `GET /api/threads/{id}/problems` | Problems có validated evidence |
| `GET /api/threads/{id}/analytics?runId=` | Metrics với scope, denominators, unknown |
| `GET /api/threads/{id}/graph?focus=&limit=` | Nodes/edges/evidenceRefs/truncated |
| `GET /api/search?q=&threadId=&topicId=&from=&to=&type=&cursor=` | SearchResultDto, facets và snapshot info |
| `POST /api/datasets/preview` | FilterDto → exact counts theo loại, chưa gọi deep AI |
| `POST /api/analyses` | Selection revision + pipeline version + budget → `202` |
| `GET /api/problems` | Topic/source/time/strength filters, pagination |
| `GET /api/problems/{id}` | Definition + scorecard + source scope |
| `GET /api/problems/{id}/evidence` | Supporting/contradicting/attempted solution pages |
| `GET /health/live`, `GET /health/ready` | Liveness/readiness |

Source-neutral read routes để tránh sau này nhân bản Reddit/Facebook endpoints; ingestion vẫn source-specific. Error dùng ProblemDetails với mã ổn định: InvalidUrl, AccessNotConfigured, BudgetExceeded, SourceUnavailable, MissingAnalysis, StaleSelection. Mã HTTP tương ứng 400/409/422/429/502 hoặc 503 theo tình huống; không dùng 500 chung cho expected validation.

```json
{
  "url": "https://www.reddit.com/r/electricvehicles/comments/1s3qiuz/",
  "topic": "public EV charging queues",
  "filters": {"language": "en", "minSourceScore": null},
  "budget": {"maxComments": 500, "maxRequests": 40, "maxInputTokens": 60000},
  "analysisMode": "classify-extract"
}
```

Các số là default đề xuất, không phải giới hạn Reddit. Header `Idempotency-Key` kết hợp hash request; lặp cùng key khác body trả conflict. Không tạo job tính phí qua GET. DTO IDs trả strings để tránh mất precision JavaScript với bigint.

SearchResultDto gồm `contentId, postId, parentId, snippet, title, matchType, topics, createdAt, sourceScore, permalink, indexedAt, contextAvailable`. AnalyticsDto gồm `scope, runId, observedCount, selectedCount, classifiedCount, unknownCount, knownParticipants, unknownAuthorContents, replies, depth, rates, coverageStatus`. Cursor opaque giữ sort/filter fingerprint và tie-breaker; corpus thay đổi thì revision invalidation hoặc best-effort được công bố.

## PART 10 — Docker

Thiết kế và templates ở [deployment-design.vi.md](../operations/deployment-design.vi.md). Local chỉ API/Hangfire + SQL Server, thêm one-shot migration/bootstrap. Redis không bắt buộc. SQL Full-Text Search phải thực sự cài và có smoke test, không giả định image nào cũng sẵn.

**Chưa có backend nên không có tuyên bố `docker compose up -d` đã chạy được ở phiên nghiên cứu này.** Templates là contract cho implementation, được đặt trong tài liệu để không tạo stack root trông như đã hoạt động. Definition of Done yêu cầu lệnh đó chạy thật sau khi thiết lập `.env`, migrations, health và fixture data.

## PART 11 — AWS

Kiến trúc đề xuất: build image → ECR → ECS/Fargate → RDS SQL Server; ALB HTTPS phía trước, app/RDS ở private subnets, Secrets Manager, CloudWatch, IAM tối thiểu. Đây là deployment tương lai, chưa tạo tài nguyên hay phát sinh chi phí.

RDS hiện liệt kê SQL Server 2025 trong các major versions hỗ trợ; vẫn phải kiểm tra region/edition/feature thực tế khi triển khai. Không mặc định native vector preview có trên RDS chỉ vì có trong SQL Server Linux. [RDS version support](https://docs.aws.amazon.com/en_en/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.VersionSupport.html), [RDS features](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.FeatureSupport.html)

Chi tiết IAM, network, secrets rotation, migration, cost drivers và lựa chọn alternatives nằm trong deployment design. Local MVP dùng Developer edition chỉ cho dev/test, production chọn license/edition phù hợp. Không lấy free tier làm giả định chi phí RDS SQL Server.

## PART 12 — MVP UI

| Page | Hành vi |
|---|---|
| Home/Search | Search box trung tâm; topic/source/date/type; phạm vi đã index hiển thị rõ |
| Thread Analyzer | Nhập URL → fetch status → dataset preview → Analyze selected; estimate/budget |
| Search Results | Comment/reply trực tiếp, title ngữ cảnh, source link; group theo thread; mở ancestors |
| Thread Detail | Overview + tree + scope/coverage + topic + metric snapshots |
| Problem Detail | Problem statement, rubric, counts, evidence hỗ trợ/phản bác, attempted solutions |
| Graph | Evidence graph của một problem/sub-thread, mở dần |
| Analytics | Distribution/temporal charts, denominator, unknown, source freshness |

Thread Lab có thể gom thành một trang với tabs để giảm công xây UI. Razor Pages + JS nhỏ đủ cho prototype; không cần frontend infrastructure riêng.

Filter trước AI chia rõ hai loại: metadata có ngay (subreddit/date/source score/type/language nếu đã detect), semantic chỉ có sau classify (sentiment/problem type/has solution/money/repeated complaint). Với field chưa tính, UI hiện “Chưa phân tích” và đề nghị chạy classification; không giả vờ sentiment filter miễn phí có trước AI. Saved filter pin vào dataset revision khi bắt đầu run.

Reaction UI là “Tương tác nguồn” theo capability. Không ghép score Reddit, like và heart thành một thang cross-platform. Chưa có identity reaction thì không hiển thị danh sách người đồng ý.

Ví dụ trải nghiệm mong muốn: tìm “không biết ai đến trước ở trạm sạc” → đoạn reply phù hợp + parent → mở các người tự kể cùng vấn đề → xem ý kiến nói hiếm gặp → xem đề xuất xếp hàng/đổi trạm. Insight chỉ là kết luận trên corpus đã thu, không kết luận xã hội nói chung.

## PART 13 — First Dataset

Chọn **EV charging queue/availability**: vấn đề cụ thể, dễ phân biệt question/experience/recommendation/contradiction, không cần profile nhạy cảm. Các nguồn sau đã được mở qua web để khảo sát; **chưa có API capture nên không công bố số comment/reply/depth toàn cây**. Trang render/search không đủ để xác nhận tổng hoặc thứ hạng “top”.

| Candidate thread | Why useful / problem clarity | Comments / replies / depth | Analytics và AI potential |
|---|---|---|---|
| [What is the protocol when you need to wait for a public charger? — 25/03/2026](https://www.reddit.com/r/electricvehicles/comments/1s3qiuz/what_is_the_protocol_when_you_need_to_wait_for_a/) | **Ưu tiên MVP 0.** Câu hỏi rõ về thứ tự chờ; có trải nghiệm thực tế, cách xử lý và người nói hiếm gặp | Tổng chưa xác minh / tổng chưa xác minh / có nested replies, max chưa xác minh | Phân biệt người hỏi chưa sở hữu EV với người tự report; confirmation vs advice; khác biệt layout |
| [Change my mind (please) — road trips in an EV are a pain — 17/02/2026](https://www.reddit.com/r/electricvehicles/comments/1r6v6hv/change_my_mind_please_road_trips_in_an_ev_are_a/) | Backup/bài thứ hai: nhiều vấn đề và góc nhìn theo hạ tầng/địa điểm | Chưa xác minh / chưa xác minh / có replies, max chưa xác minh | Multi-problem extraction, alternatives, conditional contradiction, location mentioned |
| [I did my first road trip relying on level 3 charging — 23/04/2026](https://www.reddit.com/r/electricvehicles/comments/1strzeo/i_did_my_first_road_trip_relying_on_level_3/) | Mô tả chờ, bố trí bãi đỗ và thiết bị; candidate phụ | Chưa xác minh cả ba | Kiểm tra vấn đề cùng domain nhưng không tự merge waiting/layout/equipment failure |

Đây là **candidates có hội thoại phù hợp**, chưa phải dataset đã được chấp nhận. Sau approval, collector tạo manifest: fetchedAt, reportedCommentCount nullable, observed comments, top-level/replies, known authors, unresolved parents, max known depth, unresolved more IDs, request budget, source version, rights/expiry. Nếu không đủ đa dạng, đổi candidate hoặc thêm thread thứ hai.

Gate dataset đề xuất: khoảng 100–500 accessible comments, ít nhất ba kiểu stance/intent hữu ích, có path depth>=3, có self-reports và attempted solutions do người đọc xác minh. Đây là tiêu chí chọn, không phải số liệu khẳng định của các thread trên. Một top thread có bias; MVP 1 phải bổ sung bài engagement thấp và lấy mẫu thời gian.

Trong khi chưa có API access: fixture tự tạo gồm deleted parent, short agreement, sarcasm, spam-like, missing author, crosspost, contradiction và morechildren placeholders. Fixture kiểm chứng kỹ thuật, không thay thế xác thực sản phẩm bằng dữ liệu thật. Corpus ConvoKit/Pushshift cũ chỉ là tài liệu nghiên cứu; không tự tải làm đường vòng quyền Reddit.

## PART 14 — Development Roadmap

Lịch dưới đây là 15 ngày công **ước lượng**, không gồm thời gian Reddit duyệt, legal/commercial negotiation hay onboarding provider. Người thực hiện có thể điều chỉnh theo tests và dataset; không hứa approval trong một ngày.

| Ngày | Deliverable và điều kiện |
|---|---|
| 1 | Chốt use case/rights checklist, đơn vị search, golden fixture, metric definitions |
| 2 | Scaffold .NET/EF, Docker SQL + Full-Text, migrations, live/ready |
| 3 | Schema contents/tree, normalizer, unique constraints, fixture ingestion |
| 4 | OAuth adapter/config và mock HTTP contract tests; live smoke chỉ khi có quyền |
| 5 | morechildren frontier, quota/backoff, resume/idempotency/partial coverage |
| 6 | Deletion/expiry pipeline, dependency invalidation, metrics snapshots |
| 7 | SQL lexical search, filters, snippets/context, direct vs context hits |
| 8 | Quality/relevance rules, filter preview, audit skipped sample |
| 9 | Stage A classifier + schema validation + context-aware labels |
| 10 | Stage B extraction + evidence validation + model budget/cache |
| 11 | Stage C synthesis + contradictions + code-computed analytics |
| 12 | Problem graph projection + bounded UI + evidence navigation |
| 13 | Thread Lab UI, progress/cancel/partial states, source attribution |
| 14 | Golden-set evaluation, unsupported-claim audit, cost/latency report |
| 15 | Fresh Docker startup/restart/delete tests, demo, pass/fail MVP 0 review |

MVP 1 sau gate: thêm sampling/discovery ~100 posts, split train/test theo thread, đo nDCG/Recall, cross-thread clustering và researcher pilot. MVP 2 sau đó mới embeddings/time-series/domain scale. Forecast/multi-social/Neo4j/Kafka/Kubernetes không nằm lịch MVP 0.

MUST: approved Reddit access cho live path, full accessible tree+partial handling, SQL, search comment/reply, filter/classifier/extraction, evidence, basic analytics, graph, deletion, Docker. SHOULD: batch, embeddings, cluster/temporal khi đủ mẫu. LATER: multiple networks, forecast, recommendation/startup opportunity scoring.

## PART 15 — Definition of Done

### 15.1 Technical demo done

* Sau cấu hình `.env`, `docker compose up -d` từ checkout mới chạy migrations, API ready, SQL persistence và Full-Text smoke; restart không mất data/jobs.
* Fixture tree chuẩn: đúng IDs, parent/depth, orphan/unknown handling; ingest lặp không tăng duplicates; cursor checkpoint và resume hoạt động.
* Rule unit tests tập trung lỗi có tác động: short confirmations không bị loại, deleted content không vào AI/search, parent context còn đúng, duplicate count và filter threshold.
* HTTP integration tests: OAuth expiration, 429/reset, 5xx capped retry, cancellation, morechildren, inaccessible source, deleted parent, partial results; không dùng live credentials trong CI.
* Search trả đúng target và context; filters/topic/source/date không nhầm scope; nhiều trang không lặp/mất kết quả trong snapshot cố định.
* AI output chỉ lưu khi schema/evidence IDs/spans/version hợp lệ; bad output có error state; counts hoàn toàn tính từ DB.
* Deletion làm nội dung biến mất khỏi search, cached context, raw payload, vectors và evidence; synthesis phụ thuộc bị invalidated; restore áp deletion ledger.

### 15.2 Live MVP 0 done

Ngoài technical demo: có quyền ingest, xử lý AI và lưu/display phù hợp; một dataset thực được capture và manifest; các bước fetch→search→filter→AI→analytics→graph chạy end-to-end; có source links, coverage/unknown và observed counts. Chưa có quyền/dataset thật thì ghi **technical demo complete, live validation pending**, không tuyên bố hoàn tất Reddit MVP.

Quality gates đề xuất: annotate tối thiểu 100 comments hoặc toàn thread nếu ít hơn; có reviewer kiểm tra gold labels và mọi published problem. Evidence-ID/offset validation 100%; không có unsupported claim nghiêm trọng ở set review; precision concrete-problem extraction mục tiêu >=0,85; filter recall mục tiêu >=0,90. Báo sample size và uncertainty; không suy generalization từ một thread.

Latency/cost gate đề xuất: search warm p95 <=500ms trên fixture 10k comments ở máy tham chiếu được ghi rõ; đo thực tế, không tính thời gian AI vào search. Thread job dừng đúng budget và báo actual tokens. Đây là acceptance targets, chưa đo trong nghiên cứu này.

### 15.3 Product hypothesis done

MVP 1 cần ~100 posts và held-out threads/queries. Blind task evaluation chứng minh BrandTracker giúp researcher tìm đúng evidence nhanh hơn baseline, ít nhầm popularity/confirmation hơn; pilot có người sử dụng quay lại và phản hồi pricing. Nếu chỉ tạo summary đẹp mà không tăng chất lượng tìm kiếm/kiểm chứng, giả thuyết moat chưa đạt.

### Architecture đề xuất cuối cùng

```mermaid
flowchart TD
  R[Reddit approved API] --> C[Collector: OAuth, quota, resumable tree]
  C --> N[Normalizer + provenance + availability]
  N --> DB[(SQL Server)]
  DB --> IX[Search documents + Full-Text Index]
  IX --> SEARCH[Comment / Reply Search + Post Context]
  DB --> F[Quality / Relevance / Signal selection]
  F --> A[Classification → Extraction → Synthesis]
  A --> V[Validate evidence and dependencies]
  V --> DB
  DB --> MET[SQL / C# Analytics]
  DB --> G[Evidence-backed Graph projection]
  SEARCH --> UI[Web UI]
  MET --> UI
  G --> UI
  DEL[Expiry / edit / deletion reconciliation] --> DB
  DEL --> IX
  DEL --> V
```

Kiến trúc phù hợp vì giữ stack C#/SQL Server, làm search hữu ích ngay cả khi AI chưa chạy, kiểm soát chi phí theo selection, và duy trì trace từ insight về nguồn. Nó đủ mở rộng source mà chưa đòi hạ tầng mới. Giá trị khác biệt phải đến từ chất lượng retrieval + conversation reasoning + evidence workflow được đo; graph và filter tự thân chưa phải moat được chứng minh.

**ONE SENTENCE PRODUCT DEFINITION:** BrandTracker là công cụ tìm kiếm và phân tích hội thoại mạng xã hội, lấy comment/reply làm kết quả chính, dùng bài viết làm ngữ cảnh chủ đề và gắn mọi insight với bằng chứng nguồn.

**ONE SENTENCE MVP DEFINITION:** Thread Lab thu thập phần hội thoại Reddit được phép truy cập của một bài viết, cho tìm kiếm/lọc, phân loại và rút trích vấn đề, rồi hiển thị metrics cùng evidence graph có thể kiểm tra.

**ONE SENTENCE CORE DIFFERENTIATOR:** Giả thuyết khác biệt của BrandTracker là giúp người nghiên cứu tìm đúng đoạn hội thoại và kiểm chứng vấn đề qua xác nhận, phản bác, giải pháp cùng nguồn gốc rõ ràng, với độ tin cậy và thời gian làm việc tốt hơn search cộng summary đơn giản.
