# Hướng dẫn Triển khai BrandTracker lên AWS (`brandtracker.zill.vn` · `ap-southeast-1`)

Tài liệu này hướng dẫn từng bước triển khai hệ thống BrandTracker lên AWS theo đúng hạ tầng `infra/aws/cloudformation-commercial.yaml`, `scripts/ecs_rollout.py` và GitHub Actions `.github/workflows/aws-deploy.yml`, cấu hình sẵn cho subdomain **`brandtracker.zill.vn`** trỏ DNS/Proxy qua **Cloudflare** (`zill.vn`) theo **Phương án A (Cloudflare → AWS ALB + AWS WAF)**.

> **Đặc điểm bộ lệnh bên dưới:** Mọi bước đều **tự nạp lại biến (`AWS_REGION`, `ACCOUNT_ID`, `CERT_ARN`, `ECR digest`)** từ tài khoản AWS của bạn — kể cả khi bạn đóng/mở cửa sổ PowerShell mới ở bất kỳ bước nào, lệnh vẫn chạy trơn tru.

---

## Tổng quan Quy trình 7 Bước

1. **Bước 1:** Đăng nhập AWS CLI, xin chứng chỉ SSL **ACM (`brandtracker.zill.vn`)**, xác thực CNAME trên **Cloudflare** và mở quyền **Amazon Bedrock / SES**.
2. **Bước 2:** Tạo **4 kho Amazon ECR** (`web`, `worker`, `sentiment`, `crawl-gateway`), build & push image từ Docker Desktop.
3. **Bước 3:** Tạo stack **CloudFormation** (`EnableCloudFront=false`, `WebDesiredCount=0`, `WorkerDesiredCount=0` để đợi RDS SQL Server khởi tạo xong).
4. **Bước 4:** Chạy tác vụ ECS one-shot trong VPC để **tạo bảng SQL Server (`--migrate`)** và **khởi tạo tài khoản Admin đầu tiên (`--bootstrap-admin`)**.
5. **Bước 5:** Mở lưu lượng ECS (`WebDesiredCount=2`, `WorkerDesiredCount=1`), trỏ DNS **`brandtracker.zill.vn`** trên Cloudflare vào ALB và lấy mật khẩu Admin lần đầu.
6. **Bước 6:** Truy cập `https://brandtracker.zill.vn/admin/cloud` cấu hình bảo mật Cloudflare/ALB, cụm Crawl Primary/Backup, SNS/SES/Budgets và cổng thanh toán.
7. **Bước 7:** Gắn **GitHub Actions OIDC** để các lần sửa code sau chỉ cần push lên `main` là tự động build & deploy.

---

## Bước 1 — Chuẩn bị AWS CLI, Chứng chỉ SSL (`brandtracker.zill.vn`) & Quyền Bedrock / SES

### 1.1. Kiểm tra đăng nhập AWS CLI & xin chứng chỉ SSL ACM (`ap-southeast-1`)
Mở **PowerShell** tại thư mục gốc `D:\AWS\brand-tracker` và copy toàn bộ khối lệnh sau:

```powershell
cd D:\AWS\brand-tracker
$env:AWS_REGION = "ap-southeast-1"

$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($ACCOUNT_ID)) {
  throw "Chưa đăng nhập AWS CLI. Hãy chạy 'aws configure' hoặc 'aws sso login' trước."
}
Write-Host "Account AWS: $ACCOUNT_ID | Region: $env:AWS_REGION" -ForegroundColor Green

# Kiểm tra xem brandtracker.zill.vn đã có chứng chỉ ACM chưa; nếu chưa thì yêu cầu mới
$CERT_ARN = (aws acm list-certificates --region $env:AWS_REGION `
  --query "CertificateSummaryList[?DomainName=='brandtracker.zill.vn'] | [0].CertificateArn" --output text).Trim()

if ([string]::IsNullOrWhiteSpace($CERT_ARN) -or $CERT_ARN -eq "None") {
  $CERT_ARN = (aws acm request-certificate `
    --region $env:AWS_REGION `
    --domain-name "brandtracker.zill.vn" `
    --validation-method DNS `
    --query CertificateArn --output text).Trim()
}
Write-Host "ACM CertificateArn: $CERT_ARN" -ForegroundColor Cyan

# Hiển thị bản ghi CNAME cần thêm vào Cloudflare để xác thực SSL
Start-Sleep -Seconds 3
aws acm describe-certificate --certificate-arn $CERT_ARN --region $env:AWS_REGION `
  --query "Certificate.{Status:Status,DomainValidationOptions:DomainValidationOptions[0].ResourceRecord}" --output json
```

### 1.2. Thêm bản ghi CNAME xác thực SSL trên Cloudflare (Zone `zill.vn`)
1. Copy giá trị **`Name`** và **`Value`** trong `ResourceRecord` ở kết quả trên.
2. Vào **Cloudflare Dashboard → chọn domain `zill.vn` → DNS → Records → Add record**:
   - **Type:** `CNAME`
   - **Name:** Dán phần tên trước `.zill.vn` (ví dụ nếu ACM trả `_abc123.brandtracker.zill.vn.` thì ô Name chỉ cần nhập `_abc123.brandtracker`)
   - **Target:** Dán nguyên giá trị `Value` (`_xyz456.acm-validations.aws.`)
   - **Proxy status:** **Tắt mây cam — chọn `DNS only` (Mây xám ⬜)** *(Bắt buộc! Nếu để mây cam ☁️ thì AWS không thể xác thực SSL).*
3. Chạy lệnh chờ tới khi chứng chỉ chuyển sang **`ISSUED`** (thường 1–3 phút):
   ```powershell
   $env:AWS_REGION = "ap-southeast-1"
   $CERT_ARN = (aws acm list-certificates --region $env:AWS_REGION --query "CertificateSummaryList[?DomainName=='brandtracker.zill.vn'] | [0].CertificateArn" --output text).Trim()
   aws acm wait certificate-validated --certificate-arn $CERT_ARN --region $env:AWS_REGION
   Write-Host "Chứng chỉ SSL brandtracker.zill.vn đã ISSUED! ARN: $CERT_ARN" -ForegroundColor Green
   ```

### 1.3. Bật quyền Amazon Bedrock & Amazon SES (`ap-southeast-1`)
- **Amazon Bedrock (`ap-southeast-1`):** Kiểm tra quyền model và **AWS Service Quotas → Amazon Bedrock (`ap-southeast-1`)** cho các model hoạt động tại Singapore:
  - Phân tích: `global.anthropic.claude-sonnet-4-6`, `global.anthropic.claude-haiku-4-5-20251001-v1:0` hoặc `apac.amazon.nova-pro-v1:0`
  - Vector Embedding: `cohere.embed-multilingual-v3` hoặc `global.cohere.embed-v4:0` *(lưu ý: `amazon.titan-embed-text-v2:0` không khả dụng tại `ap-southeast-1`; nếu tài khoản AWS mới bị quota Bedrock `0`, cần gửi yêu cầu tăng hạn mức Tokens/Requests per minute trên Service Quotas)*
- **Amazon SES (`ap-southeast-1`) *(tùy chọn gửi mail từ `zill.vn`)*:** Vào **SES Console → Verified identities**, tạo xác thực domain `zill.vn`, dán 3 bản ghi `CNAME` DKIM vào Cloudflare DNS ở chế độ **DNS only (Mây xám ⬜)** và bấm **Request production access** để thoát Sandbox.

---

## Bước 2 — Tạo 4 Kho Amazon ECR & Đẩy Image Khởi đầu

> **Điều kiện trước khi chạy:** Mở ứng dụng **Docker Desktop** và chờ tới khi Docker hiển thị trạng thái **Engine running**.

Copy chạy trọn khối lệnh dưới đây tại `D:\AWS\brand-tracker`:

```powershell
cd D:\AWS\brand-tracker

$env:AWS_REGION = "ap-southeast-1"
$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($ACCOUNT_ID)) {
  throw "Chưa đăng nhập AWS CLI. Hãy chạy 'aws configure' trước."
}
$ECR_REGISTRY = "$ACCOUNT_ID.dkr.ecr.$env:AWS_REGION.amazonaws.com"
Write-Host "Account: $ACCOUNT_ID | Registry: $ECR_REGISTRY" -ForegroundColor Green

# 1. Tạo 4 ECR Repositories (nếu chưa có)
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

# 2. Đăng nhập Docker vào ECR
aws ecr get-login-password --region $env:AWS_REGION | docker login --username AWS --password-stdin $ECR_REGISTRY
if ($LASTEXITCODE -ne 0) { throw "Docker login thất bại — kiểm tra Docker Desktop đã bật chưa." }

# 3. Build & Push 4 image lên ECR (quá trình build lần đầu mất ~10-20 phút do ONNX + Playwright)
$TAG = "init-$(Get-Date -Format 'yyyyMMddHHmm')"
foreach ($comp in @("web", "worker", "sentiment", "crawl-gateway")) {
  $repo = "brandtracker-$comp"
  $taggedImage = "$ECR_REGISTRY/${repo}:$TAG"
  Write-Host "`n>>> Building & pushing $taggedImage ..." -ForegroundColor Cyan

  docker build -f "infra/docker/Dockerfile.$comp" -t $taggedImage .
  if ($LASTEXITCODE -ne 0) { throw "Docker build thất bại tại $comp" }

  docker push $taggedImage
  if ($LASTEXITCODE -ne 0) { throw "Docker push thất bại tại $comp" }

  Write-Host "OK: $taggedImage" -ForegroundColor Green
}
```

---

## Bước 3 — Khởi tạo Stack CloudFormation (`EnableCloudFront=false` cho Cloudflare)

Ở lần chạy đầu tiên:
- Thay **`$OPS_EMAIL`** bằng địa chỉ email thật của bạn để nhận cảnh báo **AWS Budgets** (ngưỡng 80% & 100%) và lỗi ALB 5xx.
- Chọn `$ENV_NAME = "prod"` (Multi-AZ RDS + 2 NAT Gateway) hoặc `$ENV_NAME = "staging"` (Single-AZ RDS tiết kiệm chi phí thử nghiệm).
- Đặt **`EnableCloudFront=false`** theo Phương án A (dùng Cloudflare → thẳng ALB + AWS WAF), `WebDesiredCount=0` và `WorkerDesiredCount=0` để chờ tạo bảng SQL xong. Thời gian CloudFormation tạo RDS SQL Server thường mất **12–18 phút**.

```powershell
cd D:\AWS\brand-tracker

$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME   = "prod"                 # Đổi thành "staging" nếu muốn tiết kiệm chi phí test
$OPS_EMAIL  = "ops@zill.vn"          # SỬA THÀNH EMAIL THẬT CỦA BẠN để nhận cảnh báo AWS
$BUDGET_USD = 200
$STACK_NAME = "brandtracker-$ENV_NAME"

$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
$ECR_REGISTRY = "$ACCOUNT_ID.dkr.ecr.$env:AWS_REGION.amazonaws.com"

# Tự động lấy chứng chỉ ACM ISSUED cho brandtracker.zill.vn
$CERT_ARN = (aws acm list-certificates --region $env:AWS_REGION --certificate-statuses ISSUED `
  --query "CertificateSummaryList[?DomainName=='brandtracker.zill.vn'] | [0].CertificateArn" --output text).Trim()
if ([string]::IsNullOrWhiteSpace($CERT_ARN) -or $CERT_ARN -eq "None") {
  throw "Chứng chỉ ACM brandtracker.zill.vn chưa ở trạng thái ISSUED!"
}

# Tự động lấy digest mới nhất của 4 ECR image đã push ở Bước 2
function Get-LatestEcrUri($comp) {
  $repo = "brandtracker-$comp"
  $digest = (aws ecr describe-images --repository-name $repo --region $env:AWS_REGION `
    --query "sort_by(imageDetails,& imagePushedAt)[-1].imageDigest" --output text).Trim()
  if ([string]::IsNullOrWhiteSpace($digest) -or $digest -eq "None") {
    throw "Không tìm thấy image trong ECR $repo — kiểm tra lại Bước 2."
  }
  return "$ECR_REGISTRY/${repo}@$digest"
}

aws cloudformation deploy `
  --region $env:AWS_REGION `
  --stack-name $STACK_NAME `
  --template-file infra/aws/cloudformation-commercial.yaml `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides `
    EnvironmentName=$ENV_NAME `
    WebImageUri=$(Get-LatestEcrUri "web") `
    WorkerImageUri=$(Get-LatestEcrUri "worker") `
    SentimentImageUri=$(Get-LatestEcrUri "sentiment") `
    CrawlGatewayImageUri=$(Get-LatestEcrUri "crawl-gateway") `
    CertificateArn=$CERT_ARN `
    WebDesiredCount=0 `
    WorkerDesiredCount=0 `
    CrawlDesiredCount=1 `
    EnableCloudFront=false `
    MonthlyBudgetUsd=$BUDGET_USD `
    AlertNotificationEmail=$OPS_EMAIL
```

> **Nhớ kiểm tra hộp thư `$OPS_EMAIL`:** Bấm vào link **Confirm subscription** trong email từ **AWS Notifications** để kích hoạt nhận cảnh báo SNS & AWS Budgets.

Xem các đầu ra (`Outputs`) — đặc biệt ghi lại giá trị **`AlbDnsName`** để trỏ DNS ở Bước 5:
```powershell
aws cloudformation describe-stacks --stack-name "brandtracker-$ENV_NAME" --region ap-southeast-1 --query "Stacks[0].Outputs" --output table
```

---

## Bước 4 — Chạy EF Core Migration (`--migrate`) & Tạo Tài khoản Admin Đầu tiên

Cơ sở dữ liệu RDS nằm trong **Isolated Private DB Subnets** (không mở ra Internet), nên ta chạy migration qua một tác vụ Fargate nội bộ trong VPC. Khối lệnh sau dùng file tạm JSON nên chạy ổn định trên mọi phiên bản PowerShell Windows:

```powershell
$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME = "prod"   # Khớp với ENV_NAME ở Bước 3
$CLUSTER  = "brandtracker-$ENV_NAME"
$WEB_SVC  = "brandtracker-$ENV_NAME-web"

# Lấy Task Definition & cấu hình mạng Private App Subnet
$SVC_JSON = aws ecs describe-services --cluster $CLUSTER --services $WEB_SVC --region $env:AWS_REGION | ConvertFrom-Json
$TASK_DEF = $SVC_JSON.services[0].taskDefinition
$NET_FILE = "$env:TEMP\bt-ecs-net.json"
[System.IO.File]::WriteAllText($NET_FILE, ($SVC_JSON.services[0].networkConfiguration | ConvertTo-Json -Compress -Depth 6))

# 4.1. Chạy SQL Migration (--migrate)
$MIGRATE_FILE = "$env:TEMP\bt-ecs-migrate.json"
[System.IO.File]::WriteAllText($MIGRATE_FILE, '{"containerOverrides":[{"name":"web","command":["--migrate"]}]}')

$MIGRATE_TASK = (aws ecs run-task `
  --cluster $CLUSTER `
  --launch-type FARGATE `
  --task-definition $TASK_DEF `
  --network-configuration "file://$NET_FILE" `
  --overrides "file://$MIGRATE_FILE" `
  --query "tasks[0].taskArn" --output text --region $env:AWS_REGION).Trim()

Write-Host "Đang chạy Migration Task: $MIGRATE_TASK ..." -ForegroundColor Cyan
aws ecs wait tasks-stopped --cluster $CLUSTER --tasks $MIGRATE_TASK --region $env:AWS_REGION
$MIGRATE_CODE = (aws ecs describe-tasks --cluster $CLUSTER --tasks $MIGRATE_TASK --query "tasks[0].containers[?name=='web'].exitCode | [0]" --output text --region $env:AWS_REGION).Trim()
Write-Host "Migration ExitCode: $MIGRATE_CODE (0 = Thành công)" -ForegroundColor Green
if ($MIGRATE_CODE -ne "0") { throw "Migration thất bại! Kiểm tra CloudWatch Logs /ecs/brandtracker-$ENV_NAME." }

# 4.2. Tạo tài khoản Admin đầu tiên (--bootstrap-admin) -> lưu tạm an toàn trên ổ EFS
$BOOT_FILE = "$env:TEMP\bt-ecs-bootstrap.json"
[System.IO.File]::WriteAllText($BOOT_FILE, '{"containerOverrides":[{"name":"web","command":["--bootstrap-admin"],"environment":[{"name":"Business__BootstrapFile","value":"/app/state/dataprotection/admin-bootstrap.txt"}]}]}')

$BOOT_TASK = (aws ecs run-task `
  --cluster $CLUSTER `
  --launch-type FARGATE `
  --task-definition $TASK_DEF `
  --network-configuration "file://$NET_FILE" `
  --overrides "file://$BOOT_FILE" `
  --query "tasks[0].taskArn" --output text --region $env:AWS_REGION).Trim()

Write-Host "Đang tạo tài khoản Admin: $BOOT_TASK ..." -ForegroundColor Cyan
aws ecs wait tasks-stopped --cluster $CLUSTER --tasks $BOOT_TASK --region $env:AWS_REGION
$BOOT_CODE = (aws ecs describe-tasks --cluster $CLUSTER --tasks $BOOT_TASK --query "tasks[0].containers[?name=='web'].exitCode | [0]" --output text --region $env:AWS_REGION).Trim()
Write-Host "Bootstrap Admin ExitCode: $BOOT_CODE (0 = Thành công)" -ForegroundColor Green
```

---

## Bước 5 — Mở Lưu lượng Web/Worker & Trỏ `brandtracker.zill.vn` trên Cloudflare

### 5.1. Bật số lượng container chạy thực tế (`WebDesiredCount=2`, `WorkerDesiredCount=1`)
```powershell
cd D:\AWS\brand-tracker

$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME   = "prod"                 # Khớp với Bước 3
$OPS_EMAIL  = "ops@zill.vn"          # Khớp với Bước 3
$BUDGET_USD = 200
$STACK_NAME = "brandtracker-$ENV_NAME"

$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text).Trim()
$ECR_REGISTRY = "$ACCOUNT_ID.dkr.ecr.$env:AWS_REGION.amazonaws.com"
$CERT_ARN = (aws acm list-certificates --region $env:AWS_REGION --certificate-statuses ISSUED `
  --query "CertificateSummaryList[?DomainName=='brandtracker.zill.vn'] | [0].CertificateArn" --output text).Trim()

function Get-LatestEcrUri($comp) {
  $repo = "brandtracker-$comp"
  $digest = (aws ecr describe-images --repository-name $repo --region $env:AWS_REGION `
    --query "sort_by(imageDetails,& imagePushedAt)[-1].imageDigest" --output text).Trim()
  return "$ECR_REGISTRY/${repo}@$digest"
}

aws cloudformation deploy `
  --region $env:AWS_REGION `
  --stack-name $STACK_NAME `
  --template-file infra/aws/cloudformation-commercial.yaml `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides `
    EnvironmentName=$ENV_NAME `
    WebImageUri=$(Get-LatestEcrUri "web") `
    WorkerImageUri=$(Get-LatestEcrUri "worker") `
    SentimentImageUri=$(Get-LatestEcrUri "sentiment") `
    CrawlGatewayImageUri=$(Get-LatestEcrUri "crawl-gateway") `
    CertificateArn=$CERT_ARN `
    WebDesiredCount=$(if ($ENV_NAME -eq "prod") { 2 } else { 1 }) `
    WorkerDesiredCount=1 `
    CrawlDesiredCount=1 `
    EnableCloudFront=false `
    MonthlyBudgetUsd=$BUDGET_USD `
    AlertNotificationEmail=$OPS_EMAIL

# In địa chỉ ALB DNS để copy dán vào Cloudflare
$ALB_DNS = (aws cloudformation describe-stacks --stack-name $STACK_NAME --region $env:AWS_REGION `
  --query "Stacks[0].Outputs[?OutputKey=='AlbDnsName'] | [0].OutputValue" --output text).Trim()
Write-Host "`nALB DNS Name (Target để dán vào Cloudflare CNAME): $ALB_DNS" -ForegroundColor Yellow
```

### 5.2. Trỏ DNS & Cấu hình Cloudflare cho `brandtracker.zill.vn` (Phương án A)
Mở **Cloudflare Dashboard → domain `zill.vn`**:

1. **DNS → Records → Add record:**
   - **Type:** `CNAME`
   - **Name:** `brandtracker` *(hiển thị thành `brandtracker.zill.vn`)*
   - **Target:** Dán giá trị `$ALB_DNS` vừa in ở trên (dạng `brandtracker-prod-alb-xxxx.ap-southeast-1.elb.amazonaws.com`)
   - **Proxy status — Chọn 1 trong 2 chế độ:**
     - **Chế độ 1 — `DNS only` (Mây xám ⬜):** Trình duyệt đi HTTPS trực tiếp vào AWS ALB + AWS WAF (đơn giản nhất, **không cần** làm các bước Cache Rule / Transform Rule / tăng Rate Limit bên dưới).
     - **Chế độ 2 — `Proxied` (Mây cam ☁️):** Có thêm Cloudflare CDN/DDoS Proxy trước ALB; **bắt buộc làm thêm 3 cài đặt ngay dưới đây:**
       1. **SSL/TLS → Overview:** Chọn **`Full (strict)`** *(tuyệt đối không chọn `Flexible` kẻo bị vòng lặp chuyển hướng `ERR_TOO_MANY_REDIRECTS`)*.
       2. **Caching → Cache Rules → Create rule:** Đặt điều kiện `URI Path starts with /api` **OR** `URI Path starts with /admin` → chọn **`Bypass cache`**. Vào tab **Network** đảm bảo **HTTP/2**, **HTTP/3**, **WebSockets** đều bật.
       3. *(Khóa bypass ALB tùy chọn)*: Vào **Rules → Transform Rules → Modify Request Header** → thêm **Set static** header `X-Origin-Verify` = giá trị `secret` đọc từ Secrets Manager `/brandtracker/prod/origin-verify-secret` trước khi bật khóa tại Bước 6.

### 5.3. Lấy mật khẩu Admin lần đầu & xóa tệp tạm trên EFS
Chờ ~1–2 phút cho container `worker` lên trạng thái `RUNNING`, rồi chạy:

```powershell
$env:AWS_REGION = "ap-southeast-1"
$ENV_NAME = "prod"
$CLUSTER  = "brandtracker-$ENV_NAME"
$WORKER_SVC = "brandtracker-$ENV_NAME-worker"

aws ecs update-service --cluster $CLUSTER --service $WORKER_SVC --enable-execute-command --force-new-deployment --region $env:AWS_REGION | Out-Null
aws ecs wait services-stable --cluster $CLUSTER --services $WORKER_SVC --region $env:AWS_REGION
$WORKER_TASK = (aws ecs list-tasks --cluster $CLUSTER --service-name $WORKER_SVC --query "taskArns[0]" --output text --region $env:AWS_REGION).Trim()

# Đọc mật khẩu Admin (tách riêng vì ecs execute-command không chạy qua shell)
aws ecs execute-command --cluster $CLUSTER --task $WORKER_TASK --container worker --interactive `
  --command "cat /app/state/dataprotection/admin-bootstrap.txt" --region $env:AWS_REGION

# Sau khi copy được mật khẩu, chạy tiếp lệnh xóa tệp tạm
aws ecs execute-command --cluster $CLUSTER --task $WORKER_TASK --container worker --interactive `
  --command "rm -f /app/state/dataprotection/admin-bootstrap.txt" --region $env:AWS_REGION
```
> Mở **`https://brandtracker.zill.vn/sign-in`**, đăng nhập bằng `admin@brandtracker.local` + mật khẩu vừa đọc được, sau đó vào **`/account`** để đổi mật khẩu ngay lập tức.

---

## Bước 6 — Cấu hình Hậu Triển khai trên `https://brandtracker.zill.vn/admin/cloud`

Sau khi đăng nhập tài khoản Admin, truy cập **`https://brandtracker.zill.vn/admin/cloud`**:

1. **Bảo mật biên & Rate Limit (`CloudFront CDN, AWS WAF & ALB Shield` + `Chính sách HTTP Security`):**
   - Nếu bạn dùng **`DNS only` (Mây xám ⬜)** hoặc bật **`Proxied` (Mây cam ☁️)** mà **chưa** tạo Transform Rule trên Cloudflare: giữ công tắc **Bắt buộc header X-Origin-Verify = Tắt** (tránh lỗi `403` toàn site).
   - Nếu đang bật **`Proxied` (Mây cam ☁️)**: bấm **Chính sách HTTP Security →** trên cùng thẻ và tăng **Giới hạn đăng nhập/phút (`authPermitPerMinute`)** từ `10` lên **`50–60`** (do nhiều người dùng đi chung IP edge Cloudflare), đồng thời cấu hình **WAF Rate Limiting Rules** ngay trên Cloudflare theo IP thật của khách hàng.
2. **OAuth 2.0 (nếu bật Google / GitHub Login):**
   - Bấm **Cấu hình OAuth Gateways →** trên thẻ `Đăng nhập OAuth 2.0`, nhập `PublicBaseUrl` = **`https://brandtracker.zill.vn`**.
3. **Kết nối Cụm ECS Crawl Primary & Backup (`Cụm ECS Crawl Gateway Primary & Backup`):**
   - Lấy khóa `apiKey` bằng lệnh:
     ```powershell
     aws secretsmanager get-secret-value --secret-id "/brandtracker/prod/crawl-gateway-secrets" --query SecretString --output text --region ap-southeast-1
     ```
   - Bấm **Cấu hình** trên thẻ **Cụm ECS Crawl Gateway Primary & Backup**:
     - Primary Endpoint: `http://crawl-primary.brandtracker.internal:8091/v1/execute`
     - Backup Endpoint: `http://crawl-backup.brandtracker.internal:8091/v1/execute`
     - Dán `apiKey` vào cả hai trường Bearer Token → Lưu → Bấm **Kiểm tra**.
4. **Kích hoạt Cảnh báo & Email (`Amazon SNS`, `Amazon CloudWatch`, `Amazon SES v2`):**
   - Lấy `AlertsTopicArn` từ CloudFormation Outputs dán vào thẻ **Amazon SNS**, bấm **Kiểm tra**.
   - Mở thẻ **Amazon SES v2 & Transactional Email**, chọn `Amazon SES v2 HTTPS API (SigV4)`, nhập địa chỉ gửi đã xác thực (ví dụ `noreply@zill.vn`) và bấm **Gửi Email thử**.
5. **Đặt Cầu chì Ngân sách AI (`AWS Budgets & Cầu Chì Ngân Sách AI`):**
   - Nhập trần chi phí AI ngày/tháng bằng VNĐ và bật `Hard-Stop` để tự ngắt khi chạm ngưỡng.
6. **Mở bán Gói Dịch vụ (`Cổng Thanh Toán Thương Mại`):**
   - Sang **`https://brandtracker.zill.vn/admin/plans`** để tạo gói dịch vụ, nhập **VietQR SePay / VNPay** và bật công tắc **Mở Checkout**.

---

## Bước 7 — Tự động hóa CI/CD Không Gián đoạn qua GitHub Actions OIDC

Workflow `.github/workflows/aws-deploy.yml` tự động chạy theo luồng:
`Kiểm thử Build & UI → Kiểm thử SQL → Build & Push 4 ECR Images theo Digest → Chạy Migration Task → Cập nhật Web & Worker kèm Rollback tự động (scripts/ecs_rollout.py)`.

1. **Trong AWS IAM → Identity providers:** thêm Provider `OpenID Connect` cho `https://token.actions.githubusercontent.com` (`Audience: sts.amazonaws.com`) và tạo IAM Role tin cậy kho GitHub `AwsStartup/brand-tracker` (có quyền ECR `brandtracker-*`, ECS cluster `brandtracker-*`, và `iam:PassRole` tới `EcsExecutionRole` / `EcsTaskRole`).
2. **Trong GitHub → Settings → Environments (`staging` và `prod`):** thêm Secret **`AWS_DEPLOY_ROLE_ARN`** trỏ tới Role vừa tạo.
3. Từ nay về sau, mọi commit đẩy lên nhánh `main` (hoặc bấm **Run workflow**) sẽ tự động cập nhật mà không làm rớt phiên đăng nhập người dùng nhờ khóa `DataProtection` nằm trên EFS.
