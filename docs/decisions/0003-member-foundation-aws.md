# ADR 0003: Website ASP.NET Core, PostgreSQL và AWS

Ngày 09/10/2026; quyết định theo xác nhận trực tiếp của chủ dự án.

- Website chính là ASP.NET Core + Blazor, không phải CLI hoặc Python/Node app.
- Static SSR ở nền đầu tiên: form POST/antiforgery, không cần SignalR circuit hoặc sticky sessions.
  Khi thêm interactive server components phải đánh giá scale-out/session/reconnect riêng.
- Giữ PostgreSQL + EF Core + queue PostgreSQL; không dùng SQL Server/Hangfire dù nằm trong repo tham khảo.
- Chọn ECS Fargate containers, ECR, RDS PostgreSQL, HTTPS ALB, Secrets Manager và CloudWatch.
- Shared DataProtectionKeys lưu PostgreSQL để form tokens dùng được sau rollout/giữa replicas.
  Database encryption/access control bảo vệ key store; chưa bổ sung envelope encryption cho key XML.
- AWS templates nhận VPC/subnets/ACM đã chuẩn bị; không tự tạo tài nguyên, nâng quota hoặc phát sinh chi phí.
- Reddit public JSON và archive là adapters khác nhau. Không tự fallback qua archive khi Reddit chặn.
- C# tự implement mapping/protocol. Không vendor source không có license rõ hoặc chạy nguyên upstream scripts.

Queue+contracts là foundation: member triển khai domain persistence/auth/UI/classifier; chưa nghiệm thu MVP.
