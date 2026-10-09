# ADR 0001: Reddit trước, crawler do leader tích hợp

Ngày: 09/10/2026. Trạng thái: accepted cho scope/backlog.

Context: nhóm 3 người cần chứng minh khen/chê đúng doanh nghiệp/cá nhân trước khi mở rộng.
Chủ dự án có repo mẫu lấy Reddit data không dùng OAuth và yêu cầu giao leader tích hợp sau.

Decision: .NET 10 modular monolith + worker; PostgreSQL; frontend dự kiến Blazor.
Reddit là connector live đầu tiên. Không implement crawler thay leader trong bootstrap.
Xây normalized contract + fixture trước; Reddit access method được lựa chọn sau source audit.
Phân loại target-aware gồm positive/negative/neutral/mixed/unknown, có evidence và review.

Consequences: kiểm thử core không chờ access; crawl live chưa nghiệm thu; nhiều mạng xã hội để sau.
Không lấy score/upvote thay sentiment, không dùng model chưa đo làm bằng chứng chất lượng sản phẩm.

Runtime: pin SDK 10.0.401 từ Microsoft release feed; .NET 10 thuộc LTS theo
[support policy](https://dotnet.microsoft.com/en-us/platform/support/policy).
Package thêm sau phải kiểm tra feed/compatibility và lock; không pin version theo trí nhớ.
