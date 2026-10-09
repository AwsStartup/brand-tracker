# AWS deployment — ASP.NET Core website

Website C# ASP.NET Core 10 + Blazor SSR; Web/Worker images riêng. PostgreSQL + EF Core + queue PostgreSQL.
Templates và workflow đã được chuẩn bị; **chưa tạo tài nguyên hoặc deploy AWS**, chưa kiểm thử trên account thật.
Website hiện là synthetic preview. Authentication/domain ingestion/classifier chưa hoàn tất: không mở như sản phẩm production.

## Hạ tầng và cost boundary

`infra/aws/foundation.json` tạo ECR repositories (Web/Worker/Migration), ECS cluster, log group,
ALB HTTPS, security groups, RDS PostgreSQL private/encrypted, backup 7 ngày, Secrets Manager và task roles.
Nhận VPC, hai public/private subnets thuộc ít nhất hai AZ, ACM certificate và client CIDR.
Private subnets cần NAT cho crawler/ECR hoặc các VPC endpoints thích hợp cho dịch vụ AWS; crawler vẫn cần Internet egress.
Không tạo VPC/NAT/DNS/ACM tự động. ALB chỉ cho phép HTTPS từ CIDR người dùng nhập; tasks không có public IP.

RDS mặc định db.t4g.micro, Single AZ; đây là cấu hình preview để review, không phải sizing production.
MultiAZ là parameter. ALB/Fargate/RDS/NAT/CloudWatch/Secrets Manager có chi phí; chưa ước tính khi chưa có region/traffic.
RDS deletion protection bật, DB snapshot khi xóa/thay; ECR/logs/secrets retain. Xóa stack không đồng nghĩa ngừng toàn bộ chi phí.

`infra/aws/services.json` tạo task definitions Web/Worker/Migration và services. WebDesiredCount mặc định 0 để
bootstrap migrations trước, sau đó chỉnh 1+. WorkerDesiredCount giữ 0 tới khi có dispatcher/real handlers.
Static SSR không cần sticky sessions. DataProtectionKeys lưu DB khi ConnectionStrings__BrandTracker có cấu hình.
RDS connection VerifyFull dùng CA bundle trong image; cập nhật cert trước CA rotation.

## Thứ tự triển khai lần đầu (leader thực hiện khi đã chọn account/region)

1. Chuẩn bị account/region, domain, ACM certificate, VPC/subnets/egress; đặt AWS Budget phù hợp.
2. Tạo CloudFormation **change set** cho foundation.json, điền parameters thật, xem resource/cost/IAM rồi mới execute.
3. Tạo GitHub environment `aws-staging` và IAM OIDC role theo mẫu dưới. Giới hạn environment deployment branch = main.
   Nếu gói GitHub hỗ trợ required reviewers, bật reviewer khác tác giả; không giả định đã enforced.
4. Điền environment vars từ outputs foundation: AWS_REGION, AWS_ROLE_ARN, ECR_WEB_REPOSITORY,
   ECR_WORKER_REPOSITORY, ECR_MIGRATION_REPOSITORY. Đây là repository **names**, không phải URI.
5. Chạy workflow `AWS delivery` trên main, `deploy_web=false`: CI pass rồi build/push 3 images;
   digest hiển thị trong run summary. Chưa tự tạo stack hay chạy migrations.
6. Tạo change set services.json với các outputs foundation, private subnets và ba image digests;
   giữ WebDesiredCount=0, WorkerDesiredCount=0. Execute sau review.
7. Chạy đúng **một** MigrationTask bằng ECS RunTask/Fargate trong private subnets, AppSecurityGroup,
   assignPublicIp=DISABLED. Image CLI đã có command `migrate` và BRANDTRACKER_DB từ secret.
   Đợi task stopped, container exitCode=0 và kiểm tra log; nếu lỗi, không tăng WebDesiredCount.
8. Update services stack WebDesiredCount=1; chờ ECS stable và ALB /health/serving 200.
   Tạo DNS alias domain ACM → ALB. Kiểm tra HTTPS, CSS, form antiforgery, rollout/restart và logs.
9. Điền ECS_CLUSTER và ECS_WEB_SERVICE vào GitHub vars. Các lần sau có thể chạy `deploy_web=true`
   **chỉ khi schema tương thích đã migrate**. Chưa tự migrate schema trong workflow.

`/health/live`: process. `/health/serving`: Web và DataProtection key table (nếu cấu hình DB).
`/health/ready`: vẫn 503 vì nghiệp vụ MVP chưa nối đầy đủ. ALB probe serving để chạy preview trung thực;
đổi domain readiness gate khi hoàn tất MVP, không đổi 503 thành 200 chỉ để gọi sản phẩm ready.

## OIDC trust policy (thay ACCOUNT_ID bằng tài khoản thật)

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {"Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"},
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {"StringEquals": {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": "repo:AwsStartup/brand-tracker:environment:aws-staging"
    }}
  }]
}
```

Create OIDC provider nếu chưa có. Không dùng long-lived AWS access keys trong GitHub.
Role permission policy phải scope theo 3 ECR ARN và ECS service thực:

- ecr:GetAuthorizationToken resource `*` (AWS yêu cầu); describe repositories/images, upload layers,
  PutImage, BatchGetImage và BatchCheckLayerAvailability scope theo 3 repository ARN.
- ecs:DescribeServices/UpdateService scope đúng service/cluster; DescribeTaskDefinition/RegisterTaskDefinition
  theo resource support của AWS; không grant DeleteService hoặc quyền CloudFormation trong delivery role.
- iam:PassRole chỉ ExecutionRoleArn và TaskRoleArn, condition iam:PassedToService=ecs-tasks.amazonaws.com.
- ecs wait dùng DescribeServices. Role không được đọc nội dung secrets; ECS execution role đọc đúng ConnectionSecretArn.

Workflow chỉ main, dùng OIDC, image immutable SHA tag → digest, chạy CI trước, rollout hiện chỉ Web.
Worker image có thể publish nhưng chưa deploy handler giả. `scripts/aws_release.py` giữ task settings,
update image, wait stable và kiểm tra task ARN; phát hiện rollback/failure thì restore task revision trước.
Không rollback database tự động. Việc cập nhật task ARN ngoài CloudFormation tạo drift có chủ đích ở TaskDefinition;
trước lần apply services stack tiếp theo, cập nhật image digests trong parameter set để không quay về image cũ.

## Trước pilot/production

- BT-007 auth/tenant enforcement; chỉ synthetic preview được truy cập hiện tại, không có crawl endpoint công khai.
- Tách DB migration/admin credentials và app role tối thiểu. Template bootstrap hiện dùng cùng database owner;
  chưa đủ least privilege cho production. Thay ConnectionSecret với app role sau provisioning/grants.
- Hoàn thiện queue handler/fairness, crawl limits/deletion và CI E2E nghiệp vụ.
- Rotate DatabaseCredentials + DB password + ConnectionSecret đồng bộ, restart tasks; template chưa có rotation Lambda.
- Thử backup/restore và migration compatibility, secret/key recovery; DataProtection key XML chưa mã hóa riêng ngoài RDS encryption.
- AWS scan results, CloudWatch alarms, autoscaling/WAF và target sizing dựa trên measurements thực; chưa có SLA/cost benchmark.

Nguồn: [ECS task roles](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-iam-roles.html),
[Fargate task parameters](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html),
[GitHub OIDC AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).

## Reddit URL collection (issue #44)

Services stack có parameter `TrustedProxyCidr`: network đáng tin của ALB, truyền vào Hosting__TrustedProxyCidr
để ASP.NET nhận X-Forwarded-Proto đúng khi TLS terminate ở ALB. Không dùng 0.0.0.0/0 để tin mọi nguồn.
Đọc [URL collection](reddit-url-collection.md) trước khi bật Reddit__Enabled. Template hiện không cấu hình
operator key và giữ collection tắt. Phải cấp operator secret/tenant/brand và quyền GetSecretValue chính xác,
chạy migration RedditThreadCollections, sau đó mới bật Web/Worker ở staging. Chưa thực hiện deployment.
