# Backend BrandTracker

Mã C#/.NET 10 nằm trong `src/`; test xUnit nằm trong `tests/`; công cụ đánh giá .NET nằm trong `tools/`.

| Thư mục | Trách nhiệm |
|---|---|
| `src/TopProblem.Core` | Domain model, contracts, cấu trúc hội thoại và phạm vi nghiên cứu |
| `src/TopProblem.Infrastructure` | EF/SQL migrations, crawler, retrieval, AI providers, storage |
| `src/TopProblem.Api` | HTTP API, tài khoản/quota, Hangfire jobs và static-file hosting |
| `tests/TopProblem.Tests` | Unit, SQL integration và API integration tests |
| `tests/fixtures` | Dữ liệu chuẩn hóa tổng hợp dùng chung cho test |
| `tools/TopProblem.Evaluation` | Công cụ console đánh giá pipeline .NET |

Tên assembly/namespace `TopProblem.*` giữ tương thích job và migration cũ; sản phẩm là BrandTracker. Mã frontend không nằm trong backend: API đọc `../../frontend/public` tính từ thư mục backend và đóng gói asset vào `wwwroot` khi publish.

Chạy từ root repo:

```bash
./scripts/dotnet.sh build BrandTracker.slnx
./scripts/dev.sh test
```

Để debug API trên host, xem [chạy local trên Mac](../docs/operations/local-macos.vi.md). Docker là cách chạy toàn bộ stack đã cấu hình sẵn.

CRM native nằm trong `Crm*` ở cả ba project: domain, cấu hình EF/composite owner FK và service/endpoints. Migration `NativeBrandCrm` thêm năm bảng riêng; không đổi/xóa bảng cũ. [Hợp đồng API](../docs/architecture/brandtracker-crm-api.v1.md) mô tả quyền đọc/ghi và retry. `CrmTests` có 10 test, gồm SQL và HTTP cookie/CSRF.
