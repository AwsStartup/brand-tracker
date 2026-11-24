# BrandTracker — AWS, Bedrock và ngân sách pilot

Ngày đối chiếu: **17/11/2026**. Tải người dùng xác nhận: **100 lượt tìm + 100 lượt AI/ngày**. Đây là dự toán và đánh giá khả năng triển khai; chưa triển khai AWS hay sửa runtime để tích hợp Bedrock.

## Kết luận

AWS có đủ thành phần để host UI/API .NET, Hangfire, Node/Chromium, gateway Python, SQL, AI, email, logs và backup. Crawler vẫn truy cập các mạng xã hội/provider bên ngoài; hạ tầng AWS không bảo đảm nguồn luôn cấp dữ liệu.

Code hiện tại chưa hỗ trợ Bedrock. `AiModelOptions.Configured` và `IntelligenceOptions.Validate()` trong [AiProvider.cs](../../backend/src/TopProblem.Infrastructure/AiProvider.cs) chỉ chấp nhận OpenAI/Gemini; HTTP endpoints được cố định. Cần adapter và kiểm thử, không thể chỉ đổi `Provider` trong ENV. IaC/CD, quyền production, keyring và kiểm thử RDS/failover cũng còn phải triển khai trước nghiệm thu.

Ở mức pilot, ngân sách mục tiêu **310–450 USD/tháng (~10–15 USD/ngày)** hợp lý nếu chấp nhận Single-AZ và database còn nằm trong giới hạn SQL Server Express 2022. Nếu giữ SQL Server Standard và yêu cầu chịu lỗi AZ, dự trù **2.000–2.400 USD/tháng (~67–80 USD/ngày)** với giả định AI ở dưới. Khác biệt chủ yếu đến từ edition/license và HA của SQL Server.

## Cơ sở tính

- Region: Singapore `ap-southeast-1`; 30 ngày × 24 giờ = 720 giờ/tháng; On-Demand, chưa áp Free Tier, credits hoặc commitments.
- 100 lượt tìm là workflow, có thể tạo nhiều truy vấn nền tảng, nhiều trang HTTP và nhiều subprocess. Không coi là 100 HTTP requests/ngày. Giới hạn concurrency/browser cần đo thực tế.
- API khởi đầu 1 vCPU/4 GiB, có Hangfire và Chromium; gateway 0,25 vCPU/0,5 GiB. Đây là cấu hình benchmark khởi đầu, chưa có kết quả load test production.
- Volume SQL provisioned 50 GiB. Với Express, **volume 50 GiB không nâng trần dữ liệu 10 GB/database của SQL Server 2022 Express**. Chưa xác nhận database hiện tại/growth đủ điều kiện; chỉ chọn Express sau kiểm tra dung lượng, tính năng và tải SQL/Hangfire.
- ALB dự phòng 1 LCU trung bình và 2 public IPv4; SQL không public. Dự phòng NAT/EIP/data 50 USD/AZ/tháng là khoản ngân sách, không phải tariff đã đo cho workload.
- Dịch vụ phụ và lưu lượng thấp dự phòng 50 USD/tháng ở pilot, 65 USD/tháng ở HA: WAF cơ bản, DNS/CDN, ECR, CloudWatch, secrets/KMS, EFS keyring, backup/log storage và data transfer nhỏ. Không bật WAF Bot Control/managed rules trả phí riêng trong giả định này.
- Chưa gồm thuế, AWS Support trả phí, đăng ký domain, Exa/connector/social APIs trả phí, chi phí kỹ sư/migration và tăng trưởng dữ liệu chưa biết. Social API quota/coverage là gate độc lập.

## Đơn giá đối chiếu từ AWS Price List

| Hạng mục Singapore | Đơn giá USD |
|---|---:|
| Fargate Linux x86 vCPU | 0,05056 / vCPU-giờ |
| Fargate memory | 0,00553 / GiB-giờ |
| ALB | 0,0252 / giờ |
| ALB capacity | 0,008 / LCU-giờ |
| Public IPv4 | 0,005 / địa chỉ-giờ |
| Interface endpoint | 0,013 / endpoint/AZ-giờ, chưa gồm data processing |
| RDS SQL Server Express `db.t3.medium` Single-AZ, license included | 0,104 / giờ |
| RDS SQL Server Standard `db.m6i.large` Single-AZ, license included | 1,063 / giờ |
| RDS SQL Server Standard `db.m6i.large` Multi-AZ, license included | 2,126 / giờ |
| SQL Server gp3 Single-AZ / Multi-AZ | 0,138 / 0,276 mỗi GiB-tháng |
| PostgreSQL `db.t4g.medium` Multi-AZ, phương án sau migration | 0,203 / giờ |

Nguồn primary: [ECS Singapore](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECS/current/ap-southeast-1/index.json), [RDS Singapore](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/ap-southeast-1/index.json), [ELB Singapore](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/ap-southeast-1/index.json), [VPC Singapore](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/ap-southeast-1/index.json). Các URL `current` có thể thay đổi sau ngày báo cáo; số đã dùng và công thức được giữ trong [JSON dự toán](aws-pilot-cost-2026-11-17.json).

## Chi phí hạ tầng minh họa, chưa AI

| Hạng mục / tháng | Pilot Express | Standard Single-AZ | Standard Multi-AZ |
|---|---:|---:|---:|
| API Fargate, 1 / 1 / 2 tasks | 52,33 | 52,33 | 104,66 |
| Gateway, 1 / 1 / 2 tasks | 11,09 | 11,09 | 22,18 |
| DB instance | 74,88 | 765,36 | 1.530,72 |
| DB storage 50 GiB | 6,90 | 6,90 | 13,80 |
| ALB + LCU allowance + ALB IPv4 | 31,10 | 31,10 | 31,10 |
| NAT/EIP/data allowance, 1 / 1 / 2 AZ | 50,00 | 50,00 | 100,00 |
| Interface endpoints, 0 / 0 / 10 endpoint-AZ | 0 | 0 | 93,60 |
| Dịch vụ phụ/lưu lượng thấp, dự phòng | 50,00 | 50,00 | 65,00 |
| **Tổng cơ sở** | **276,30** | **966,78** | **1.961,06** |
| **Bình quân/ngày** | **9,21** | **32,23** | **65,37** |

10 endpoint-AZ ở cột HA = ECR API, ECR DKR, Logs, Secrets Manager, Bedrock Runtime × 2 AZ. Pilot không provision interface endpoints trong cơ sở tính; dùng các AWS public endpoints qua NAT bằng TLS/IAM. Nếu policy yêu cầu Bedrock private endpoint, cộng khoảng 9,36 USD/AZ/tháng và data processing. Việc thêm/bớt endpoints phải theo policy, không mặc định mọi endpoint đều bắt buộc hoặc đều miễn phí.

Express 2022 có giới hạn database/memory và không phải cấu hình RDS SQL Server Multi-AZ. Single-AZ API/DB/NAT có điểm lỗi đơn và có thể gián đoạn khi AZ gặp sự cố; backup không tạo khả năng failover tức thời. Nguồn: [Microsoft SQL Server 2022 editions](https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2022?view=sql-server-ver16), [RDS SQL Server Multi-AZ](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_SQLServerMultiAZ.html).

## AI qua Bedrock

Phương án adapter: AWS SDK Bedrock Runtime + ECS task role; gọi Converse/InvokeModel phù hợp model cho các bước extraction, selection, synthesis và verification; giữ JSON schema/quote validators, cancellation/deadline, ownership và usage journal. Cập nhật cấu hình Admin/model selection và đơn giá theo token. Nếu đổi embedding sang Titan/Cohere phù hợp ngôn ngữ thì tạo embedding space/revision mới và reindex; không trộn vector với OpenAI/Gemini đang có.

Không cần chuyển SQL sang DynamoDB hoặc mua Bedrock Agents/Knowledge Bases/AgentCore để dùng inference. Retrieval/SQL/worker hiện có vẫn có thể giữ lại. Model và embedding phải qua bộ đánh giá tiếng Việt và độ đúng bằng chứng trước chọn production.

Ví dụ tiền AI dưới đây **không phải đo thực tế**: mỗi workflow trung bình tổng cộng 30.000 input + 6.000 billable output tokens trên tất cả các bước; output đã bao gồm reasoning tính phí nếu có. 100 workflow/ngày × 30 ngày = **90 triệu input + 18 triệu output tokens/tháng**. Không áp cache/batch discount. Nếu phân tích từng bình luận hoặc retry nhiều hơn giả định thì tổng token có thể tăng đáng kể.

| Cách dùng, Standard Global Cross Region | Input / 1M | Output / 1M | AI / tháng |
|---|---:|---:|---:|
| Claude Haiku 5.5, mỗi request ≤100K input | 0,10 | 0,50 | 18,00 |
| Claude Sonnet 5.5 | 2,00 | 10,00 | 360,00 |
| 90% workload token tương đương Haiku + 10% Sonnet | — | — | 52,20 |

Nguồn: [Anthropic list prices, hiệu lực 09/11/2026, phần AWS Bedrock](https://assets.claude.com/a04aca860a54b7323e33f449706e9b43680e1346.pdf). Dự trù 50–100 USD/tháng cho cấu hình dùng model nhỏ/phân tầng, embedding nhỏ và dao động là mục tiêu ngân sách cần đo, không phải trần chi phí được AWS bảo đảm. Dùng Sonnet cho mọi workflow theo ví dụ trên cần cộng khoảng 360 USD/tháng thay vì 50–100.

**Ranh giới dữ liệu:** tại thời điểm kiểm tra, Haiku 5.5 và Sonnet 5.5 từ Singapore được liệt kê hỗ trợ Global inference, không In-Region/Geo ở source region này. Vì vậy ví dụ giá rẻ không đồng nghĩa xử lý chỉ trong Singapore/APAC. Nếu yêu cầu residency chặt, phải chọn model/profile/region phù hợp và tính lại chi phí. PrivateLink không đổi phạm vi routing Global. Xem [Haiku availability](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-5-5.html), [Sonnet availability](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-sonnet-5-5.html), [cross-region inference](https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html), [PrivateLink](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html).

## Tối ưu mà giữ các kiểm soát bảo mật

1. Chọn edition/database theo dung lượng và availability cần thực tế. Express là bước pilot có điều kiện; Standard Single-AZ vẫn có license cao. Không dùng các cam kết availability của Multi-AZ cho cấu hình Single-AZ.
2. Giữ app/gateway private, SQL không public; chỉ ALB nhận traffic CloudFront. SG chỉ mở ALB→API, API→gateway/SQL/EFS; task roles riêng và secrets injection. Giữ TLS/DB certificate verification, CloudFront API no-cache, cookie/CSRF và ownership checks.
3. Đánh giá giá trị của gateway dự phòng. Hai process cùng upstream vẫn có lỗi chung. Một gateway + native fallback có thể phù hợp pilot; provider độc lập có quyền mới cải thiện coverage khi upstream lỗi. Không xoay gateway để né login/challenge/429.
4. Cache/reuse theo evidence revision, provider/model/embedding space và quyền truy cập; giới hạn top-k/context, output/reasoning, số retry và concurrency. Không giảm chi phí bằng cách tái dùng bằng chứng đã đổi/xóa/thu hồi quyền.
5. Đặt giới hạn token/call/ngày tại ứng dụng và theo dõi billed tokens. AWS Budgets chủ yếu theo dõi/cảnh báo, không mặc nhiên là hard cap tức thời cho mọi dịch vụ. Đơn giá và hard dollar guard cần cấu hình/triển khai; không coi như đã bật trong code hiện tại.
6. Retention logs 14–30 ngày theo nhu cầu; tránh lưu cookie, keys và toàn bộ prompt nhạy cảm. Giữ backup SQL và keyring, test restore, kiểm tra quyền sau restore. Không tự xóa canonical evidence để vừa giới hạn Express.
7. Chỉ mua commitments/Reserved/Savings phù hợp sau đo baseline; kiểm tra ARM/Chromium tương thích trước đổi kiến trúc. Không đặt SQL hoặc toàn bộ web/API production lên Spot để đạt con số rẻ.

## Hướng giảm chi phí lâu dài khi vẫn cần 2 AZ

RDS PostgreSQL `db.t4g.medium` Multi-AZ trong cấu hình minh họa có tiền máy 146,16 USD/tháng, so với 1.530,72 USD/tháng của SQL Server Standard Multi-AZ đã chọn. Giữ cùng compute/network/endpoints như bảng HA và thay DB cho tổng cơ sở khoảng **577,70 USD/tháng chưa AI**; ngân sách có dự phòng khoảng **600–850 USD/tháng gồm AI phân tầng**.

Đây là **phương án sau migration, không chạy ngay với code hiện tại**. Cần đổi EF provider/migrations/raw SQL/JSON/FTS và Hangfire storage provider; kiểm chứng atomic page transactions, leases/fencing, pacing, cancel/revoke, grants và phục hồi. Burstable DB cần theo dõi CPU credits; sizing mới không phải bảo đảm performance tương đương. Chi phí kỹ sư chuyển DB chưa tính trong con số cloud.

Trước production cần nghiệm thu IaC/CD/OIDC, migration principal/Hangfire schema bootstrap, EFS keyring và browser session provisioning; load/crawler/AI eval, RDS TLS, quota và restore drill. Các kết quả này chưa được xác nhận bằng việc vẽ sơ đồ.
