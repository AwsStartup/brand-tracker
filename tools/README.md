# Công cụ BrandTracker

| Thư mục | Vai trò |
|---|---|
| `dev` | Quản lý Docker local, kiểm tra SQL, bootstrap admin, chạy test và tạo cấu hình host |
| `native-search` | Playwright search/session helpers; package Node dùng cho browser tests |
| `research-evaluation` | Chấm hợp đồng retrieval/answer, paired review và export đánh giá |
| `comment-quality` | Baseline phân loại tiếng Việt chạy offline, có dependency Python riêng |
| `local-semantic` | Dịch vụ semantic tùy chọn, có model/dependency riêng |
| `data-recovery` | Công cụ vận hành phục hồi dữ liệu |

Các công cụ ML Python không bắt buộc để khởi động stack. Công cụ console .NET được chuyển sang `backend/tools/TopProblem.Evaluation`.
