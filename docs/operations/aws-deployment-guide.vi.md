# Hướng dẫn Triển khai BrandTracker lên AWS (`ap-southeast-1`)

Tài liệu này hướng dẫn từng bước triển khai hệ thống BrandTracker lên AWS theo đúng sơ đồ kiến trúc Multi-AZ (`ap-southeast-1`) bằng bộ hạ tầng `infra/aws/cloudformation-commercial.yaml`, `scripts/ecs_rollout.py` và GitHub Actions `.github/workflows/aws-deploy.yml`.

---

## Tổng quan Quy trình 7 Bước

1. **Bước 1:** Chuẩn bị công cụ máy trạm, bật quyền model **Amazon Bedrock** và xác thực tên miền **ACM SSL + Amazon SES**.
2. **Bước 2:** Tạo **4 kho chứa image Amazon ECR** (`web`, `worker`, `sentiment`, `crawl-gateway`) và đẩy bản image đầu tiên kèm mã băm `@sha256:...`.
3. **Bước 3:** Khởi tạo hạ tầng **CloudFormation** (`WebDesiredCount=0`, `WorkerDesiredCount=0` để chờ tạo bảng SQL an toàn).
4. **Bước 4:** Chạy one-shot ECS Fargate Task để **tạo bảng cơ sở dữ liệu (`--migrate`)** và **khởi tạo tài khoản Quản trị viên đầu tiên (`--bootstrap-admin`)**.
5. **Bước 5:** Mở lưu lượng dịch vụ ECS (`WebDesiredCount=2`, `WorkerDesiredCount=1`) và trỏ tên miền DNS (`Route 53` / `Cloudflare`).
6. **Bước 6:** Đăng nhập `/admin/cloud` để bật khóa `X-Origin-Verify`, cấu hình cổng thanh toán SePay/VNPay, OAuth và chạy **Kiểm tra (`AwsSigV4` Probe)** cho toàn bộ 15 dịch vụ.
7. **Bước 7:** Thiết lập **GitHub Actions OIDC** để tự động kiểm thử, migrate và rollout không gián đoạn từ lần phát hành thứ 2 trở đi.

---

## Bước 1 — Chuẩn bị Tài khoản AWS, Chứng chỉ SSL (ACM) & Quyền Amazon Bedrock

Chạy các lệnh dưới đây trên **PowerShell (`pwsh`)** tại thư mục gốc dự án `d:\AWS\brand-tracker`:

```powershell
$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME = "prod"   # Chọn "staging" (tiết kiệm chi phí, Single-AZ RDS) hoặc "prod" (Multi-AZ đầy đủ)
$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
$ECR_REGISTRY = "$ACCOUNT_ID.dkr.ecr.$env:AWS_REGION.amazonaws.com"
Write-Host "Account: $ACCOUNT_ID | Registry: $ECR_REGISTRY"
```

### 1.1. Yêu cầu chứng chỉ SSL (AWS Certificate Manager — ACM)
1. Yêu cầu chứng chỉ công khai tại vùng **`ap-southeast-1`** cho đúng subdomain **`brandtracker.zill.vn`** (không cần wildcard nếu chỉ chạy 1 subdomain này):
   ```powershell
   $CERT_ARN = (aws acm request-certificate `
     --region ap-southeast-1 `
     --domain-name "brandtracker.zill.vn" `
     --validation-method DNS `
     --query CertificateArn --output text).Trim()
   Write-Host "CertificateArn: $CERT_ARN"
   ```
2. Mở **AWS Console -> Certificate Manager (`ap-southeast-1`)**, bấm vào chứng chỉ vừa tạo để lấy thông tin bản ghi `CNAME` xác thực, rồi vào **Cloudflare (zone `zill.vn`) -> DNS -> Records** thêm bản ghi đó (lưu ý `Name` trên Cloudflare chỉ cần dán phần tiền tố trước `.zill.vn`, ví dụ `_xxxx.brandtracker`, và **bắt buộc để `DNS only` — Mây xám ⬜**) cho đến khi AWS báo trạng thái **`Issued`**.
   *(Nếu bạn không dùng Cloudflare Proxy mà muốn gắn Custom Domain trực tiếp lên CloudFront, mới cần tạo thêm 1 chứng chỉ ACM thứ hai tại vùng `us-east-1`).*

### 1.2. Mở quyền truy cập mô hình Amazon Bedrock & Amazon SES
- **Amazon Bedrock (`ap-southeast-1`):** Vào **Bedrock Console -> Model access**, đảm bảo tài khoản đã kích hoạt quyền gọi:
  - Extraction: `apac.anthropic.claude-3-5-sonnet-20241022-v2:0` (hoặc Claude Sonnet 4 / Amazon Nova Pro).
  - Embedding: `amazon.titan-embed-text-v2:0`.
- **Amazon SES (`ap-southeast-1`):** Vào **SES Console -> Verified identities**, xác thực tên miền gửi thư `zill.vn` (hoặc `brandtracker.zill.vn`), dán các bản ghi DKIM `CNAME` vào Cloudflare ở chế độ **DNS only (Mây xám ⬜)** và xin thoát chế độ Sandbox (**Request production access**) để gửi email hóa đơn/khôi phục mật khẩu tới mọi khách hàng.

---

## Bước 2 — Tạo 4 Kho Amazon ECR & Đẩy Bộ Image Khởi đầu

Hệ thống sử dụng 4 container độc lập định nghĩa sẵn trong `infra/docker/`:
- `brandtracker-web` (`infra/docker/Dockerfile.web` — đóng gói cả `.NET 10 API`, Web Product v8.2 và Admin Portal v9.5)
- `brandtracker-worker` (`infra/docker/Dockerfile.worker` — Hangfire Worker + Playwright Browser)
- `brandtracker-sentiment` (`infra/docker/Dockerfile.sentiment` — ONNX INT8 Local Sentiment Sidecar `:5192`)
- `brandtracker-crawl-gateway` (`infra/docker/Dockerfile.crawl-gateway` — Cụm ECS Crawl Primary/Backup `:8091`)

```powershell
cd D:\AWS\brand-tracker

# 0. Khai báo lại biến cho phiên PowerShell hiện tại & kiểm tra đăng nhập AWS
$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME = "prod"   # Chọn "staging" hoặc "prod"
$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($ACCOUNT_ID)) {
  throw "Chưa xác thực AWS CLI. Hãy chạy 'aws configure' hoặc 'aws sso login' trước."
}
$ECR_REGISTRY = "$ACCOUNT_ID.dkr.ecr.$env:AWS_REGION.amazonaws.com"
Write-Host "Account: $ACCOUNT_ID | Registry: $ECR_REGISTRY" -ForegroundColor Green

# 1. Tạo 4 ECR Repositories (bật quét lỗ hổng tự động khi push)
foreach ($repo in @("brandtracker-web", "brandtracker-worker", "brandtracker-sentiment", "brandtracker-crawl-gateway")) {
  aws ecr describe-repositories --repository-names $repo --region $env:AWS_REGION 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    aws ecr create-repository `
      --repository-name $repo `
      --image-scanning-configuration scanOnPush=true `
      --encryption-configuration encryptionType=AES256 `
      --region $env:AWS_REGION | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Không tạo được ECR repository $repo" }
  }
}

# 2. Đăng nhập Docker vào Amazon ECR (đảm bảo Docker Desktop đang chạy)
aws ecr get-login-password --region $env:AWS_REGION | docker login --username AWS --password-stdin $ECR_REGISTRY
if ($LASTEXITCODE -ne 0) { throw "Docker login thất bại." }

# 3. Build, Push cả 4 image và lấy URI bất biến theo chuẩn @sha256:...
$TAG = "init-$(Get-Date -Format 'yyyyMMddHHmm')"
$IMAGE_DIGESTS = @{}

foreach ($comp in @("web", "worker", "sentiment", "crawl-gateway")) {
  $repo = "brandtracker-$comp"
  $taggedImage = "$ECR_REGISTRY/${repo}:$TAG"
  docker build -f "infra/docker/Dockerfile.$comp" -t $taggedImage .
  if ($LASTEXITCODE -ne 0) { throw "Docker build thất bại tại $comp" }
  docker push $taggedImage
  if ($LASTEXITCODE -ne 0) { throw "Docker push thất bại tại $comp" }
  $digest = (aws ecr describe-images --repository-name $repo --image-ids imageTag=$TAG --query "imageDetails[0].imageDigest" --output text --region $env:AWS_REGION).Trim()
  if ([string]::IsNullOrWhiteSpace($digest)) { throw "Không lấy được digest cho $repo" }
  $IMAGE_DIGESTS[$comp] = "$ECR_REGISTRY/${repo}@$digest"
  Write-Host "$comp -> $($IMAGE_DIGESTS[$comp])" -ForegroundColor Green
}
```

---

## Bước 3 — Khởi tạo Stack Hạ tầng CloudFormation (74 Tài nguyên)

Ở lần chạy đầu tiên, đặt `WebDesiredCount=0` và `WorkerDesiredCount=0` để RDS SQL Server khởi tạo xong và chạy migration trước khi mở nhận lưu lượng (thời gian tạo RDS SQL Server thường mất khoảng **12–18 phút**).

> **Lựa chọn CloudFront vs Cloudflare Proxy (Phương án A):**  
> - Nếu tên miền của bạn dùng **Cloudflare Proxy (mây cam ☁️)** làm CDN & TLS ở lớp ngoài (khuyên dùng để tránh 2 lớp CDN chồng chéo), hãy đặt **`EnableCloudFront=false`** ở dưới — ALB vẫn giữ **AWS WAF (`AlbWebAcl`)** và chứng chỉ HTTPS **`CertificateArn`** đầy đủ.  
> - Nếu không dùng Cloudflare Proxy và muốn chạy qua CloudFront trước ALB, giữ **`EnableCloudFront=true`**.

```powershell
$STACK_NAME = "brandtracker-$ENV_NAME"
$OPS_EMAIL  = "ops@yourdomain.com"   # Email nhận cảnh báo AWS Budgets (80%/100%) & ALB 5xx qua SNS

aws cloudformation deploy `
  --region $env:AWS_REGION `
  --stack-name $STACK_NAME `
  --template-file infra/aws/cloudformation-commercial.yaml `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides `
    EnvironmentName=$ENV_NAME `
    WebImageUri=$($IMAGE_DIGESTS["web"]) `
    WorkerImageUri=$($IMAGE_DIGESTS["worker"]) `
    SentimentImageUri=$($IMAGE_DIGESTS["sentiment"]) `
    CrawlGatewayImageUri=$($IMAGE_DIGESTS["crawl-gateway"]) `
    CertificateArn=$CERT_ARN `
    WebDesiredCount=0 `
    WorkerDesiredCount=0 `
    CrawlDesiredCount=1 `
    EnableCloudFront=false `
    MonthlyBudgetUsd=200 `
    AlertNotificationEmail=$OPS_EMAIL
```

> **Lưu ý:** Kiểm tra hộp thư `$OPS_EMAIL` và bấm **Confirm subscription** trong email từ **AWS Notifications** để kích hoạt nhận cảnh báo từ SNS Topic & AWS Budgets.

Xem các đầu ra (`Outputs`) của Stack sau khi hoàn tất:
```powershell
aws cloudformation describe-stacks --stack-name $STACK_NAME --region $env:AWS_REGION --query "Stacks[0].Outputs" --output table
```

---

## Bước 4 — Chạy EF Core Migration (`--migrate`) & Khởi tạo Tài khoản Admin

Cơ sở dữ liệu RDS nằm trong **Isolated Private DB Subnets** (không mở ra Internet công cộng), do đó ta chạy migration trực tiếp từ một Fargate Task nội bộ trong VPC:

```powershell
$CLUSTER = "brandtracker-$ENV_NAME"
$WEB_SVC = "brandtracker-$ENV_NAME-web"

# Lấy cấu hình mạng Private App Subnet & Task Definition của Web Service
$SVC_JSON = aws ecs describe-services --cluster $CLUSTER --services $WEB_SVC --region $env:AWS_REGION | ConvertFrom-Json
$TASK_DEF = $SVC_JSON.services[0].taskDefinition
$NET_CFG  = ($SVC_JSON.services[0].networkConfiguration | ConvertTo-Json -Compress)

# 4.1. Chạy EF Core SQL Migration (--migrate)
$MIGRATE_OVERRIDES = '{"containerOverrides":[{"name":"web","command":["--migrate"]}]}'
$MIGRATE_TASK = (aws ecs run-task `
  --cluster $CLUSTER `
  --launch-type FARGATE `
  --task-definition $TASK_DEF `
  --network-configuration $NET_CFG `
  --overrides $MIGRATE_OVERRIDES `
  --query "tasks[0].taskArn" --output text --region $env:AWS_REGION).Trim()

Write-Host "Đang chờ Migration Task hoàn tất: $MIGRATE_TASK ..."
aws ecs wait tasks-stopped --cluster $CLUSTER --tasks $MIGRATE_TASK --region $env:AWS_REGION

$EXIT_CODE = (aws ecs describe-tasks --cluster $CLUSTER --tasks $MIGRATE_TASK --query "tasks[0].containers[?name=='web'].exitCode | [0]" --output text --region $env:AWS_REGION).Trim()
Write-Host "Migration ExitCode: $EXIT_CODE (0 = Thành công)"
```

### 4.2. Tạo tài khoản Admin đầu tiên (`--bootstrap-admin`)
Ứng dụng hỗ trợ cờ `--bootstrap-admin` tự sinh mật khẩu ngẫu nhiên an toàn cho `admin@brandtracker.local` và lưu vào ổ đĩa mã hóa EFS `/app/state/dataprotection/admin-bootstrap.txt` (không in mật khẩu thô ra CloudWatch Logs):

```powershell
$BOOT_OVERRIDES = '{"containerOverrides":[{"name":"web","command":["--bootstrap-admin"],"environment":[{"name":"Business__BootstrapFile","value":"/app/state/dataprotection/admin-bootstrap.txt"}]}]}'
$BOOT_TASK = (aws ecs run-task `
  --cluster $CLUSTER `
  --launch-type FARGATE `
  --task-definition $TASK_DEF `
  --network-configuration $NET_CFG `
  --overrides $BOOT_OVERRIDES `
  --query "tasks[0].taskArn" --output text --region $env:AWS_REGION).Trim()

aws ecs wait tasks-stopped --cluster $CLUSTER --tasks $BOOT_TASK --region $env:AWS_REGION
```

---

## Bước 5 — Mở Lưu lượng Web/Worker (`DesiredCount`) & Cấu hình Cloudflare DNS/Proxy

1. **Nâng số lượng container chạy thường trực** (`WebDesiredCount=2` trải đều 2 AZ cho `prod`, hoặc `1` cho `staging`; `WorkerDesiredCount=1`). *(Mặc định theo Phương án A dùng Cloudflare Proxy ☁️ + ALB đặt `EnableCloudFront=false`)*:
   ```powershell
   aws cloudformation deploy `
     --region $env:AWS_REGION `
     --stack-name $STACK_NAME `
     --template-file infra/aws/cloudformation-commercial.yaml `
     --capabilities CAPABILITY_NAMED_IAM `
     --parameter-overrides `
       EnvironmentName=$ENV_NAME `
       WebImageUri=$($IMAGE_DIGESTS["web"]) `
       WorkerImageUri=$($IMAGE_DIGESTS["worker"]) `
       SentimentImageUri=$($IMAGE_DIGESTS["sentiment"]) `
       CrawlGatewayImageUri=$($IMAGE_DIGESTS["crawl-gateway"]) `
       CertificateArn=$CERT_ARN `
       WebDesiredCount=2 `
       WorkerDesiredCount=1 `
       CrawlDesiredCount=1 `
       EnableCloudFront=false `
       MonthlyBudgetUsd=200 `
       AlertNotificationEmail=$OPS_EMAIL
   ```
   *(Nếu không dùng Cloudflare Proxy mà muốn chạy `CloudFront -> ALB`, đặt `EnableCloudFront=true`, thêm `OriginCustomDomain="origin.yourdomain.com"`, trỏ `origin.yourdomain.com` `DNS only ⬜` vào `AlbDnsName`, gắn chứng chỉ ACM `us-east-1` + CNAME trên CloudFront rồi trỏ tên miền chính vào `CloudFrontDomainName` ở trạng thái `DNS only ⬜`).*

2. **Trỏ & cấu hình Cloudflare cho subdomain `brandtracker.zill.vn` (Phương án A → AWS ALB):**
   - **DNS -> Records (zone `zill.vn`):**
     - Tạo bản ghi `CNAME`:
       - **Type:** `CNAME`
       - **Name:** `brandtracker` *(tương ứng `brandtracker.zill.vn`)*
       - **Target:** `<AlbDnsName từ CloudFormation Outputs>`
       - **Proxy status:**
         - Chọn **Proxied (Mây cam ☁️)** nếu muốn dùng Cloudflare CDN/DDoS/Caching, hoặc
         - Chọn **DNS only (Mây xám ⬜)** nếu chỉ dùng Cloudflare để trỏ DNS trực tiếp vào AWS ALB + AWS WAF *(cách đơn giản nhất: giữ nguyên HTTPS end-to-end từ trình duyệt thẳng tới ALB, không cần cấu hình Transform Rule, Cache Rule hay chỉnh Rate Limit bên dưới)*.
     - Giữ bản ghi xác thực **ACM SSL (`_xxxx.brandtracker`)** và **Amazon SES (DKIM/SPF/DMARC)** ở trạng thái **DNS only (Mây xám ⬜)**.
   - **Chỉ áp dụng 3 mục sau nếu bạn bật `Proxied (Mây cam ☁️)`:**
     - **SSL/TLS -> Overview:** Chọn chế độ **`Full (strict)`** *(bắt buộc — tuyệt đối không chọn `Flexible` để tránh lỗi vòng lặp `ERR_TOO_MANY_REDIRECTS` khi ALB chuyển hướng `80 -> 443`)*.
     - **Caching -> Cache Rules:** Tạo rule **`Bypass cache`** khi `URI Path starts with /api` hoặc `URI Path starts with /admin` để không cache API, phiên đăng nhập, OAuth và webhook thanh toán SePay/VNPay. Bật **WebSockets** + **HTTP/2** + **HTTP/3** ở mục **Network** để giữ kết nối SSE `/api/events/stream`.
     - *(Tùy chọn khóa bypass ALB bằng Transform Rule)*: Trong **Cloudflare -> Rules -> Transform Rules -> Modify Request Header**, thêm rule **Set static** header `X-Origin-Verify` với giá trị `secret` lấy từ `/brandtracker/$ENV_NAME/origin-verify-secret` trước khi bật nút khóa trên `/admin/cloud` (hoặc giới hạn Security Group `AlbSecurityGroup` trên AWS chỉ mở cổng `80`/`443` cho dải IP Cloudflare).

3. **Đọc mật khẩu Admin khởi tạo lần đầu và xóa tệp tạm trên EFS:**
   - Bật ECS Exec hoặc đọc nhanh từ container `worker` (có sẵn `/bin/sh`) và xóa tệp ngay sau khi đổi mật khẩu tại `/account`:
     ```powershell
     aws ecs update-service --cluster $CLUSTER --service "brandtracker-$ENV_NAME-worker" --enable-execute-command --region $env:AWS_REGION | Out-Null
     $WORKER_TASK = (aws ecs list-tasks --cluster $CLUSTER --service-name "brandtracker-$ENV_NAME-worker" --query "taskArns[0]" --output text --region $env:AWS_REGION).Trim()
     aws ecs execute-command --cluster $CLUSTER --task $WORKER_TASK --container worker --interactive --command "cat /app/state/dataprotection/admin-bootstrap.txt && rm -f /app/state/dataprotection/admin-bootstrap.txt" --region $env:AWS_REGION
     ```

---

## Bước 6 — Cấu hình Hậu Triển khai trên Giao diện `/admin/cloud`

Sau khi đăng nhập tài khoản Admin và đổi mật khẩu tại `/account`, truy cập **`https://brandtracker.zill.vn/admin/cloud`** (hoặc mục **Cấu hình, AWS & Nội dung -> Kiến trúc AWS & Công tắc Dịch vụ**):

1. **Khóa bảo vệ tầng biên & Rate Limit cho Cloudflare (`CloudFront CDN, AWS WAF & ALB Shield` + `Chính sách HTTP Security`):**
   - Lấy giá trị khóa `secret` từ Secrets Manager `/brandtracker/<env>/origin-verify-secret`:
     ```powershell
     aws secretsmanager get-secret-value --secret-id "/brandtracker/$ENV_NAME/origin-verify-secret" --query SecretString --output text --region $env:AWS_REGION
     ```
   - Nếu trỏ **DNS only (Mây xám ⬜)** hoặc bật **Proxied (Mây cam ☁️)** nhưng **chưa** tạo Transform Rule trên Cloudflare, hãy giữ công tắc **Bắt buộc header X-Origin-Verify = Tắt** để tránh lỗi `403` toàn trang. Chỉ bật khi đã cấu hình Transform Rule trên Cloudflare hoặc dùng CloudFront.
   - Nếu bật **Proxied (Mây cam ☁️)**: bấm **Chính sách HTTP Security →** trên cùng thẻ và nâng **Giới hạn đăng nhập/phút (`authPermitPerMinute`)** từ `10` lên **`50–60`** (vì nhiều người dùng có thể đi chung IP edge Cloudflare khi gọi `/api/account/login`), đồng thời bật **WAF Rate Limiting Rules** ngay trên Cloudflare theo IP thật của khách hàng. *(Nếu dùng **DNS only ⬜** thì giữ mặc định `10` bình thường).*
2. **OAuth 2.0 (nếu dùng Google & GitHub Login):**
   - Bấm **Cấu hình OAuth Gateways →** trên thẻ `Đăng nhập OAuth 2.0`, đặt `PublicBaseUrl` thành **`https://brandtracker.zill.vn`** để khớp Callback URL dưới Cloudflare.
3. **Kết nối Cụm ECS Crawl Primary & Backup (`Cụm ECS Crawl Gateway Primary & Backup`):**
   - Lấy `apiKey` từ Secrets Manager `/brandtracker/<env>/crawl-gateway-secrets`, bấm **Cấu hình** trên thẻ **Cụm ECS Crawl Gateway Primary & Backup**:
     - Primary Endpoint: `http://crawl-primary.brandtracker.internal:8091`
     - Backup Endpoint: `http://crawl-backup.brandtracker.internal:8091`
     - Dán `apiKey` vào cả hai trường Bearer Token và lưu lại -> Bấm **Kiểm tra** để xác nhận kết nối nội bộ qua AWS Cloud Map.
4. **Kích hoạt Cảnh báo & Email (`Amazon SNS`, `Amazon CloudWatch`, `Amazon SES v2`):**
   - Dán `AlertsTopicArn` (từ CloudFormation Outputs) vào thẻ **Amazon SNS Cảnh Báo Vận Hành & Webhook**, bấm **Kiểm tra**.
   - Mở thẻ **Amazon SES v2 & Transactional Email**, chọn chế độ `Amazon SES v2 HTTPS API (SigV4)`, nhập địa chỉ gửi đã xác thực (ví dụ `noreply@zill.vn`) và bấm **Gửi Email thử**.
5. **Đặt Cầu chì Ngân sách AI (`AWS Budgets & Cầu Chì Ngân Sách AI`):**
   - Nhập trần chi phí ngày/tháng bằng VNĐ và bật `Hard-Stop` để bảo vệ hóa đơn Bedrock tuyệt đối.
6. **Mở bán Gói Dịch vụ (`Cổng Thanh Toán Thương Mại`):**
   - Nhấn nút chuyển sang `/admin/plans` để tạo gói dịch vụ, nhập thông tin **VietQR SePay** / **VNPay** và bật công tắc **Mở Checkout**.

---

## Bước 7 — Tự động hóa CI/CD Không Gián đoạn qua GitHub Actions OIDC

Workflow `.github/workflows/aws-deploy.yml` đã được cấu hình sẵn để chạy:
`Kiểm thử Build & UI -> Kiểm thử SQL -> Build & Push 4 ECR Images theo Digest -> Chạy Migration Task -> Cập nhật Web & Worker kèm Rollback tự động (scripts/ecs_rollout.py)`.

1. **Tạo OIDC Identity Provider & IAM Role `GitHubActionsDeployRole` trong AWS:**
   - Trong **IAM -> Identity providers**, thêm Provider `OpenID Connect`:
     - Provider URL: `https://token.actions.githubusercontent.com`
     - Audience: `sts.amazonaws.com`
   - Tạo IAM Role tin cậy kho GitHub của bạn (`repo:<org>/<repo>:*`) kèm quyền đẩy vào 4 kho ECR `brandtracker-*` và quyền ECS (`DescribeServices`, `DescribeTaskDefinition`, `RegisterTaskDefinition`, `RunTask`, `DescribeTasks`, `UpdateService`, `iam:PassRole` cho `EcsExecutionRole` & `EcsTaskRole`).
2. **Khai báo Secret trong GitHub Repository:**
   - Vào **GitHub -> Settings -> Environments**, tạo 2 môi trường `staging` và `prod`.
   - Trong mỗi môi trường, thêm Secret:
     - `AWS_DEPLOY_ROLE_ARN`: `arn:aws:iam::<ACCOUNT_ID>:role/<TEN_ROLE_OIDC>`
3. **Vận hành hàng ngày:**
   - Mỗi khi đẩy code lên nhánh `main` hoặc bấm **Run workflow** tại tab **Actions -> Build, verify and deploy to ECS** (chọn `staging` hoặc `prod`), hệ thống tự động chạy migration mới và cập nhật rolling không làm rớt phiên đăng nhập người dùng (nhờ khóa `DataProtection` nằm trên ổ đĩa dùng chung Amazon EFS).
