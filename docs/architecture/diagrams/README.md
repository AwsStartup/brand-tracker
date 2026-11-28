# BrandTracker — kiến trúc triển khai AWS

Cập nhật: **19/11/2026**. Đây là **kiến trúc AWS mục tiêu**, đối chiếu code hiện có và bổ sung kho S3 theo yêu cầu mới; chưa tạo tài nguyên hay triển khai lên tài khoản AWS. Bedrock, S3 artifact storage, Cloud Map và OAuth cần triển khai/kiểm thử riêng. Region và vị trí primary là minh họa. Đợt vẽ sơ đồ này chỉ cập nhật tài liệu và công cụ xuất hình.

## File và cách mở

- **Bản rút gọn hiện hành:** [draw.io](brandtracker-aws-architecture.drawio) · [PNG](brandtracker-aws-architecture.png) · [SVG](brandtracker-aws-architecture.svg). Một trang 2850 × 1790, **23 node gồm User / 20 đường nối**, với 8 số nhóm cho các nhánh tương đương. Toàn bộ mũi tên màu đen, không có nhãn giải thích trên đường nối và không ghi port. **User** và **GitHub Actions** nằm ngoài **AWS Cloud**; hai Availability Zone có nền xanh nhạt. Hai Availability Zone, Security, Monitoring & Cost, AI Processing và Media & File Storage được giữ riêng.

- Giữ role User nối CloudFront; bỏ các node Developer/Operations và dịch vụ ngoài như Google Login, GitHub Login, SMTP, social/search. Thu gọn các chi tiết endpoint, Cloud Map, EFS và các bucket phụ khỏi trang tổng quan. Các quan hệ chính dùng một đường từ caller đến dịch vụ; AI/S3 giữ hai đầu mũi tên, không thêm nhánh phản hồi song song. Những đoạn chung tới một dịch vụ được gom lại để giảm nét trùng. API/Hangfire và crawl gateway hiện riêng trong mỗi AZ; cả hai API dùng SQL Primary, Standby chỉ nhận đồng bộ. Không có đường Bedrock → SQL. Mọi đường nối và đầu mũi tên đều màu đen. Chỉ các quan hệ lặp giữa hai AZ mang số trong vòng tròn đen/chữ trắng, hai nhánh cùng loại dùng cùng số 1–8. Bốn kết nối riêng lẻ không cần số. Nét mũi tên dày 1.0, nhỏ hơn bản trước. Đường liền/đứt và màu ranh giới vùng vẫn giữ để phân biệt cấu trúc, hai AZ được tô nền xanh `#e7f3fb`.

- File draw.io nhúng sẵn icon và chỉnh sửa được từng đối tượng. Xuất bản hiện hành bằng `python tools/architecture/export_aws_clean_drawio.py`. Kiểm tra XML, điểm neo mũi tên, quyền sở hữu nhóm, ngoài AWS chỉ User/GitHub Actions, các nhánh tương đương dùng cùng số, không có nhãn giải thích và không đè lên icon/tên dịch vụ/tiêu đề vùng. Nguồn icon pin trong `tools/architecture/assets/reference-icons/sources.json`.

- [Bản hai AZ chi tiết trước khi rút gọn](brandtracker-aws-architecture-before-clean-2026-11-19.drawio) · [PNG](brandtracker-aws-architecture-before-clean-2026-11-19.png) giữ 37 nodes, 49 đường nối và nhãn đầu vào/đầu ra để đối chiếu. Những mục network/runtime bên dưới giải thích thiết kế đầy đủ; bản rút gọn chỉ hiển thị các quan hệ chính, không liệt kê toàn bộ cấu hình cần triển khai.

- [Bản gộp trước khi tách hai AZ](brandtracker-aws-architecture-before-two-az-2026-11-19.drawio) · [PNG](brandtracker-aws-architecture-before-two-az-2026-11-19.png) giữ nguyên để đối chiếu. Công cụ `export_aws_reference_drawio.py` là exporter bản cũ; dùng exporter hai AZ ở trên cho bản hiện hành.

- [Bản giản lược trước khi làm rõ API–Agent](brandtracker-aws-architecture-before-api-agent-2026-11-17.drawio) · [PNG](brandtracker-aws-architecture-before-api-agent-2026-11-17.png) giữ nguyên để đối chiếu.

- [Bản đầy đủ trước khi giản lược](brandtracker-aws-architecture-detailed-2026-11-17.drawio) · [PNG](brandtracker-aws-architecture-detailed-2026-11-17.png): giữ 38 node và 39 đường nối, bao gồm Exa/SePay và vị trí từng AZ để đối chiếu.

- [Bản phân tích chi tiết trước cập nhật Bedrock/OAuth](brandtracker-aws-deployment.drawio): 4 trang, mỗi trang 2600 × 1660, các node/nhãn/connector là đối tượng riêng, không phải ảnh chụp. Bản này giữ phương án AI bên ngoài trước đó; dùng file một trang ở trên cho kiến trúc hiện hành theo yêu cầu.
- [Xem tổng hợp 4 trang](overview-preview.png).
- [Trang 01 — Tổng thể AWS](01-preview.png) · [SVG](01-preview.svg).
- [Trang 02 — Network & Security](02-preview.png) · [SVG](02-preview.svg).
- [Trang 03 — Runtime & Data Flow](03-preview.png) · [SVG](03-preview.svg).
- [Trang 04 — CI/CD, Backup & Operations](04-preview.png) · [SVG](04-preview.svg).
- [Báo cáo kiểm tra XML và bố cục](validation.json).

Mở diagrams.net hoặc draw.io Desktop → **File → Open From → Device** → chọn `brandtracker-aws-architecture.drawio` cho bản hiện hành. Icon được nhúng sẵn trong file. Bản chi tiết cũ `brandtracker-aws-deployment.drawio` dùng shapes AWS4 tích hợp; preview cũ dùng ký hiệu chữ.

## Cách đọc bản theo mẫu SWD / System Design

Đã đối chiếu [C4 Deployment](https://c4model.com/diagrams/deployment) và [AWS diagram conventions](https://github.com/aws/aws-networking-best-practices/blob/main/content/community/conventions.md), áp dụng chọn lọc theo yêu cầu không nhãn/không port. [Cơ sở trình bày và bảng ý nghĩa số nhóm](../../research/architecture-diagram-swd-2026-11-19.vi.md) giải thích 8 nhóm quan hệ, các đường đã lược và giới hạn overview. Số không phải thứ tự chạy từ 1 tới 8.

[Bản trước khi giảm đường và sửa cách đánh số](brandtracker-aws-architecture-before-swd-2026-11-19.drawio) giữ nguyên để đối chiếu.

## API – Hangfire – HTTP Agent

1. **API ghi job vào Hangfire SQL storage.** `Program.cs` cấu hình `UseSqlServerStorage` dùng cùng connection string SQL và `QueuePollInterval = 2 giây`.
2. **Hangfire workers chạy trong cùng tiến trình ứng dụng API**, trên các ECS tasks của API; không có một ECS worker service độc lập trong phương án này. Worker poll/claim job từ SQL, rồi chạy `CrawlJob`, `LiveResearchJob` hoặc `AnalysisJob`. Mũi tên hai chiều API/Worker ↔ SQL có nhãn enqueue/poll/claim thể hiện cơ chế này; SQL không chủ động gọi HTTP tới Agent.
3. **Agent Reach gateway là HTTP service, không phải Hangfire consumer.** Khi cần gateway, collector/search gọi `CrawlGatewayRouter`; router gọi `POST /v1/execute`, TCP 8091, header `X-Api-Key`. JSON trả về cho caller trong ứng dụng; ứng dụng kiểm tra payload, quyền và checkpoint rồi mới ghi dữ liệu vào SQL. Không có đường Agent ↔ SQL trực tiếp.
4. **Routing đề xuất trên AWS:** ECS đăng ký task IP vào hai service của private DNS namespace `brandtracker.internal` qua [Cloud Map](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-discovery.html). API dùng VPC DNS resolver để phân giải A record; Cloud Map không chuyển tiếp HTTP payload. Hai URL cấu hình trong `CrawlGateways:Providers` là:

   - `http://crawl-primary.brandtracker.internal:8091/v1/execute`
   - `http://crawl-backup.brandtracker.internal:8091/v1/execute`

   Hai service dùng cùng port, phân biệt bằng DNS/service; router giữ thứ tự Primary → Backup, circuit breaker và pin cursor. HTTP private cần `AllowInsecureInternalHttp=true`; security group của Agent chỉ nhận TCP 8091 từ security group ứng dụng. Gateway key lấy từ cấu hình secret, không ghi vào sơ đồ. `GET /health/live` là liveness của tiến trình, không xác nhận social upstream đang truy cập được. ECS service discovery/IaC vẫn cần triển khai và nghiệm thu trên AWS.

Native adapters và các SDK Python mới có thể được gọi trong task ứng dụng bằng process JSON; chúng không tự trở thành HTTP services hay tự poll Hangfire. Node HTTP Agent trên sơ đồ chỉ đại diện cặp gateway độc lập đã có hợp đồng HTTP. Không vẽ SQS hoặc một hàng đợi khác thay cho SQL đang dùng.

## Bedrock trả kết quả và lưu SQL

Luồng mục tiêu là **API hoặc Hangfire Worker → Bedrock Runtime interface endpoint → Bedrock Converse → phản hồi về đúng caller → ứng dụng kiểm tra kết quả → SQL Server**. Bản chi tiết lưu trữ có các nhãn đầu vào/đầu ra và endpoint. Bản rút gọn bỏ nhãn/endpoint, nối hai chiều từng API/Worker với Bedrock và SQL Primary để giữ trang dễ đọc. Gateway crawl không lấy Hangfire job từ SQL.

[Bedrock Converse](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html) là lời gọi inference có request/response; ứng dụng chịu trách nhiệm lưu dữ liệu nghiệp vụ. Trong code hiện tại, `ThreadIntelligence` ghi kết quả chuẩn hóa vào `ProblemMentions`/`MentionEmbeddings` và trạng thái `AnalysisRuns`/`AnalysisUnits`; `ResearchAnswers` quản lý kết quả tổng hợp trong `ResearchAnswerRuns`. Khi bổ sung adapter Bedrock, kết quả phải đi qua các bước xác thực/evidence/ownership và transaction hiện hữu này. Không có mũi tên Bedrock → SQL và không cấp thông tin đăng nhập SQL cho Bedrock.

Đường Bedrock thể hiện **thiết kế cần tích hợp**, chưa phải xác nhận runtime đã có SDK/adapter Bedrock. Mô-đun AI đang có cơ chế lưu SQL, nhưng nhà cung cấp Bedrock vẫn cần được nối vào các interface AI, cấu hình model/IAM và kiểm thử trước khi bật.

## S3 cho ảnh và file bài viết

Ứng dụng/worker của cả hai AZ đọc/ghi ảnh/file vào bucket private **Post images / files**. Bản tổng quan nối ứng dụng với S3 trực tiếp, lược endpoint và các bucket export/audit riêng. Nội dung chuẩn hóa, quyền, checksum/object key, version và trạng thái xử lý vẫn nằm trong SQL. Hình không đặt S3 trong subnet hoặc vẽ Bedrock tự lưu kết quả vào S3/SQL. KMS nằm trong vùng Security; lược đường policy/mã hóa trên bản overview. Bucket audit/log riêng nằm trong thiết kế vận hành đầy đủ, không hiển thị trong bản rút gọn. Nhánh này là thiết kế bổ sung, chưa có adapter S3 hoặc downloader media được bật trong runtime.

API kiểm tra quyền rồi phục vụ ảnh/file về người dùng qua cùng đường ALB/CloudFront; sơ đồ không công khai bucket media. Upload/retry, giới hạn file, kiểm tra URL/MIME, xử lý xóa/suppression và retention phải được triển khai cùng artifact store, xem [phân chia SQL/S3](../brandtracker-storage-sql-s3.vi.md).

S3 gateway endpoint trong bản chi tiết là tài nguyên VPC dùng bởi các route table tương ứng, không phải proxy HTTP. Bedrock interface endpoint trong bản chi tiết biểu diễn một endpoint logic; khi triển khai phải có ENI và security group trong private subnets của **cả hai AZ**. Các ENI không phải tiến trình AI riêng. Kết nối S3/Bedrock private không dùng NAT; NAT từng AZ phục vụ nguồn social và các tích hợp Internet. [S3 gateway endpoint](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html), [Bedrock PrivateLink](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html).

## Security và Monitoring trên bản hai AZ

Vùng **Security** trên bản rút gọn gồm WAF, IAM, Secrets Manager, KMS và CloudTrail. Bản trước vẽ association WAF cạnh CloudFront; bản hiện hành gom các control vào một vùng và lược đường policy. Đây là nhóm kiểm soát, không phải một security subnet. Các role/policy/secret injection phải được triển khai trong IaC; không giả định chỉ đưa icon vào hình là đã bảo vệ workload.

Vùng **Monitoring & Cost** gom CloudWatch, SNS và Budgets. Hai worker nối CloudWatch bằng nhánh cùng nhóm số 7; lược các đường metric SQL, alarm/subscription và người nhận ngoài AWS khỏi overview. Thu gom log gateway, dashboard, quota/cooldown/queue lag, cảnh báo SQL/S3/Bedrock và retention phải được cấu hình trước production. IAM/Secrets là các control không nằm trên đường payload chính nên hình giữ icon trong vùng riêng, tránh kéo policy lines xuyên toàn bộ sơ đồ.

## Nội dung 4 trang

| Trang | Nội dung |
|---|---|
| 01 · AWS Deployment | AWS Account → global edge / region → VPC → public/private/data subnets, 2 AZ, API replicas, crawl primary/backup, RDS primary/standby, EFS, CI/CD và nguồn bên ngoài; đánh số luồng 1–7. |
| 02 · Network & Security | CIDR minh họa, routes theo AZ, port ingress, SG boundaries, endpoints, Cloud Map, IAM, secrets và shared keyring. Các ứng dụng cùng dùng RDS endpoint; không kết nối trực tiếp standby. |
| 03 · Runtime & Data Flow | UI → xác thực/ownership → Hangfire → native search/crawl → gateway fallback → page transaction → SQL canonical → retrieval/AI → evidence/CRM. CRM đi qua API, không truy cập SQL trực tiếp từ browser. |
| 04 · CI/CD, Backup & Operations | GitHub OIDC → ECR → migration task → ECS rollout; CloudWatch/alarms/SNS, audit/access logs, backups/PITR và restore drill/cutover. |

## Vai trò các dịch vụ AWS

| Nhóm | Dịch vụ / thành phần | Vai trò trong phương án |
|---|---|---|
| DNS và TLS | Route 53, ACM | Alias domain tới CloudFront. Chứng chỉ CloudFront ở `us-east-1`; ALB dùng chứng chỉ regional. Domain trong hình chỉ là ví dụ. |
| Edge | CloudFront, WAF | Một ALB origin phục vụ cả UI và API; chỉ cache asset tĩnh. Không cache API, trang cá nhân hoặc nội dung xác thực; chuyển tiếp session cookie, query và CSRF headers cần thiết. |
| Load balancing | ALB | Internet-facing, 2 public subnets, HTTPS 443, target group kiểu IP → API 8080, readiness `/health/ready`. Giới hạn origin bằng CloudFront prefix list và secret header/listener rule. |
| Network | VPC, subnets, route tables, IGW, NAT Gateway + EIP | Hai AZ; app/gateway không public IP; mỗi private app subnet dùng NAT cùng AZ. DB subnets không có default Internet route. EIP phục vụ egress cố định, không xoay IP để vượt hạn chế nền tảng. |
| Private AWS access | Interface VPC endpoints; S3 gateway endpoint | S3/media qua gateway endpoint. Bedrock Runtime dùng interface endpoint có ENI trong cả hai AZ. ECR API/DKR, CloudWatch Logs và Secrets Manager cũng cần cấu hình private access hoặc egress phù hợp. Social/OAuth/SMTP outbound dùng NAT; S3 và Bedrock theo nhánh private không cần NAT. |
| Compute | ECS cluster, ECS services, Fargate Linux | API service ban đầu 2 tasks trải 2 AZ; mỗi task chạy ASP.NET và Hangfire, có Node/Chromium theo app image. Hai gateway services độc lập process/endpoint; không cần EC2 hosts cho app. Số lượng này phải qua canary concurrency trước production. |
| Discovery | AWS Cloud Map | Dịch vụ regional quản lý private namespace `brandtracker.internal` gắn VPC; ECS đăng ký task IP cho `crawl-primary` / `crawl-backup`. API phân giải DNS và gọi trực tiếp Agent HTTP 8091; Cloud Map không làm HTTP proxy. |
| Images / release | ECR, GitHub Actions + IAM OIDC, CloudFormation | Build/push images theo digest, chạy migration một lần và rolling deploy có health rollback. IaC, OIDC và CD AWS là phần cần bổ sung; CI trong repo hiện chưa phải pipeline AWS hoàn chỉnh. |
| SQL | RDS for SQL Server, Multi-AZ | SQL system of record cho nội dung, quyền, CRM, lịch sử/AI dẫn xuất và Hangfire SQL storage. Primary/standby cùng endpoint sau failover; standby không phải read replica. Cần xác nhận engine/edition/features và hỗ trợ region trước tạo DB. |
| Shared filesystem | Regional EFS, access point | Mount cùng keyring cho mọi API replica; TLS, mã hóa và IAM authorization. Dùng `Business__DataProtectionPath` trỏ vào mount; giữ application name Data Protection hiện có. EFS không thay thế SQL hay kho nội dung. |
| Media / files | Amazon S3, S3 gateway endpoint | Kho private cho ảnh/file bài viết và báo cáo; SQL giữ metadata/quyền/reference. Cần triển khai artifact adapter, upload retry và purge/retention đồng bộ. Chưa phải tính năng đang chạy. |
| Identity / secrets | IAM, Secrets Manager, KMS | Tách execution role, task role, migration principal và deploy role. Inject DB/gateway/AI/SMTP secrets theo ARN; không lưu key trong image hoặc file sơ đồ. Rotation secrets cần cập nhật tasks theo cơ chế đã chọn. |
| Monitoring | CloudWatch Logs / Metrics / Alarms, SNS | Theo dõi HTTP, task/DB health, queue age, cooldown, partial/freshness và gateway errors. App metrics cần instrumentation; không giả định dashboard đã có. SNS dùng thông báo vận hành. |
| Audit / logs | CloudTrail, S3 | Audit AWS control plane và access logs riêng với audit nghiệp vụ trong SQL. Bucket private, delivery policy theo nguồn, encryption và retention/lifecycle. Không mô tả S3 là kho raw content hiện có. |
| Recovery | RDS automated backups/PITR/snapshots, AWS Backup vault | RDS native PITR và snapshots; backup EFS keyring và RDS snapshots theo backup plan. Multi-AZ phục vụ availability; backup phục vụ phục hồi dữ liệu. Restore vào DB riêng, đối soát deletion/suppression/quyền trước cutover. |
| Cost controls | AWS Budgets | Cảnh báo chi phí; cần sizing/benchmark riêng cho browser tasks, SQL license, NAT và egress. File không khẳng định mức giá hay tổng chi phí. |

Không thêm SQS, Lambda, DynamoDB, Cognito, OpenSearch hoặc S3 React hosting vào đường chạy bắt buộc: code hiện dùng Hangfire SQL, EF SQL Server và xác thực cookie. Tách worker ra ECS service riêng có thể là bước sau, nhưng phải thêm cấu hình host/job và kiểm thử trước khi thể hiện như một khả năng đã có.

## Ranh giới code hiện tại và phần cần làm trước production

Đã có trong repo: ASP.NET Core 10 modular monolith, static frontend và Admin assets cùng origin, SQL/EF migrations, Hangfire, SourceGovernor/leases/checkpoints, canonical content và ownership/grants, native crawlers, gateway contracts/bridge, Dockerfiles và quality CI. Source of truth là code và cấu hình trong checkout tại ngày xuất file; các blueprint cũ có thể mô tả tính năng chưa triển khai.

Trước khi áp dụng thiết kế cần triển khai và nghiệm thu:

1. IaC cho network/IAM/ALB/ECS/RDS/EFS/endpoints/logs/alarms/backup; GitHub OIDC và release workflow. SQL integration tests là release gate đề xuất; CI hiện tại chủ yếu build và kiểm tra offline/UI, không thay kiểm chứng RDS thực tế.
2. Chuyển từ SQL Server local integrated authentication sang credential phù hợp RDS trong Secrets Manager; bật SQL TLS và xác minh chứng chỉ. Không đưa tài khoản Windows local lên AWS.
3. Principal runtime tối thiểu và principal migration riêng. Code hiện `PrepareSchemaIfNecessary=true` của Hangfire: phải quyết định schema bootstrap/hardening trước khi khóa DDL runtime, không mặc định rằng việc này đã hoàn tất.
4. Mount EFS keyring, quyền POSIX/access point và KMS/IAM tương ứng; bảo vệ keyring riêng với browser sessions. Kiểm tra cookie/CSRF qua CloudFront–ALB và cấu hình trusted forwarded headers nếu triển khai cần sử dụng forwarded scheme/client IP; không tin header do client tùy ý gửi.
5. Canary 2 API replicas, kiểm thử fencing/cancel/revoke/cooldown, migration serialization, retry/failover DB, DNS gateway và resource limits cho Chromium. App/gateway ephemeral storage không phải backup; browser session cần cơ chế cấp lại hoặc lưu bền được thiết kế riêng nếu bật nguồn cần đăng nhập.
6. Bật từng nguồn/AI/email theo cấu hình, quyền truy cập và hạn mức đã nghiệm thu. App SMTP/checkout là tích hợp tùy chọn, không được tự bật trong phương án này. Nếu dùng SMTP, thêm egress đúng port/provider thay vì giả định mọi kết nối đều là HTTPS.
7. Chạy restore drill SQL + keyring; đối soát grants, tombstones và suppression trước mở lại writers. Chốt retention và đo RPO/RTO; cross-region/cross-account copy và vault lock cần chính sách riêng, không mặc định đã bật.

Gateway failover chỉ giúp với một số lỗi tiến trình, transport hoặc provider đủ điều kiện. Hai cổng cùng upstream có thể hỏng đồng thời. Agent Reach hiện bổ sung discovery/metadata, chưa thay crawler bình luận mọi mạng xã hội. Login, challenge, 401/403, 429/Retry-After, hết budget, quyền bị thu hồi và cursor sai phải được xử lý theo hợp đồng dừng; không dùng gateway/NAT khác để vượt chặn. Không cam kết luôn lấy được toàn bộ dữ liệu social.

## Đối chiếu với mã nguồn

- [Program.cs](../../../backend/src/TopProblem.Api/Program.cs): DI, cookie/CSRF, Hangfire, Data Protection, migration và static assets.
- [CrawlGateways.cs](../../../backend/src/TopProblem.Infrastructure/CrawlGateways.cs): routing/fallback, transports, cursor, payload bounds và circuit state.
- [SourceCollector.cs](../../../backend/src/TopProblem.Infrastructure/SourceCollector.cs): nguồn và page collection.
- [Jobs.cs](../../../backend/src/TopProblem.Api/Jobs.cs): job chạy collector/phân tích; [ThreadIntelligence.cs](../../../backend/src/TopProblem.Infrastructure/ThreadIntelligence.cs) và [ResearchAnswers.cs](../../../backend/src/TopProblem.Infrastructure/ResearchAnswers.cs): ứng dụng lưu trạng thái/kết quả AI vào SQL.
- [Agent Reach bridge](../../../tools/agent-reach/bridge.py): HTTP gateway và discovery public-only.
- [App Dockerfile](../../../infra/docker/Dockerfile) và [gateway Dockerfile](../../../infra/docker/Dockerfile.crawl-gateway): hai loại image trong phương án ECR.
- [Quality CI](../../../.github/workflows/quality-build.yml), [audit hiện hành](../brandtracker-agent-reach-audit-2026-11-17.vi.md), [vận hành gateway](../../operations/crawl-gateways.vi.md).

## Nguồn kỹ thuật đã kiểm tra

- [AWS: ECS outbound networking và NAT theo AZ](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/networking-outbound.html).
- [AWS: ALB với ECS và target type IP](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/alb.html).
- [AWS: giới hạn truy cập CloudFront origin ALB](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html).
- [AWS: ECS service discovery qua Cloud Map](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-discovery.html).
- [AWS: Bedrock Converse request/response](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html).
- [AWS: EFS volumes với ECS/Fargate](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/efs-volumes.html).
- [AWS: RDS for SQL Server](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_SQLServer.html) và [Multi-AZ SQL Server](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_SQLServerMultiAZ.html).
- [AWS: Backup feature availability theo resource/region](https://docs.aws.amazon.com/aws-backup/latest/devguide/backup-feature-availability.html).
- [draw.io: tên shapes AWS4](https://github.com/jgraph/drawio/blob/dev/src/main/webapp/js/diagramly/sidebar/Sidebar-AWS4.js).

## Xuất lại file

Từ thư mục project, trên Windows có Python + Pillow và Arial:

```powershell
python tools/architecture/export_aws_clean_drawio.py
```

Lệnh trên xuất draw.io, PNG/SVG và `brandtracker-aws-architecture.validation.json`: 23 node gồm User, 20 đường nối đen mảnh 1.0, 16 marker chia thành 8 nhóm số, không có nhãn giải thích và 2 AZ nền xanh; ngoài AWS chỉ có User/GitHub Actions. Kiểm tra XML, image embedding, parent/child, điểm đầu/cuối, không dùng port hoặc ×2 và không có đường đi đè icon/tên dịch vụ/tiêu đề vùng. Đã xem trực quan bản PNG; máy không có draw.io Desktop CLI để đối chiếu render native. Đây là xuất tài liệu, không phải triển khai AWS.

Để xuất lại bộ bốn trang cũ:

```powershell
python tools/architecture/export_aws_drawio.py
```

Lệnh tạo draw.io XML, 4 bộ PNG/SVG và validation report; không gọi AWS, không đọc secrets và không khởi chạy ứng dụng. Đã kiểm tra IDs duy nhất, endpoints tồn tại, node trong trang, chiều cao nhãn và xem trực quan các preview. Chưa dùng draw.io Desktop để nghiệm thu render native AWS icons; đây không phải kiểm thử deploy AWS.
