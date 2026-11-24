# Agent Reach trong BrandTracker

Bridge JSON cho cổng crawl bổ sung. Upstream **1.6.1**, commit
`c70ae6da5d39bc90e09ad2ae0575ccc89f31e284`; dependencies chốt trong `constraints.txt`.
Clone phân tích nằm tại `D:/AWS/agent-reach`. Khi chuyển máy chỉ cần repo BrandTracker và cài requirements; không phụ thuộc đường dẫn clone.

Đọc [phân tích toàn project và quyết định tích hợp](../../docs/architecture/brandtracker-agent-reach-audit-2026-11-17.vi.md)
và [hướng dẫn vận hành](../../docs/operations/crawl-gateways.vi.md).

| Thao tác | Khả năng của bridge hiện tại |
|---|---|
| YouTube search | yt-dlp, relevance/all |
| Facebook / Reddit search | Public web qua Agent Reach; không mở browser/nhập cookie |
| TikTok / Threads search | Web search có ràng buộc domain; discovery, không phải native ranking |
| YouTube fetch | Metadata bài/video; luôn cảnh báo chưa có bình luận |
| Facebook/TikTok/Threads/Reddit comments | Giữ adapter BrandTracker hiện có; bridge này chưa thay thế |

Sort/timeRange khác relevance/all trả `GatewayUnsupportedScope`; không giả vờ áp dụng bộ lọc.
Không gọi setup/update/login, không cài OpenCLI hoặc tự nhập phiên trình duyệt.
CLI con dùng state riêng `.local/crawl-gateway-state` (hoặc `CRAWL_GATEWAY_STATE_DIR`),
không dùng profile cá nhân. Không gọi transcription/AI tính phí.

## Local Windows

Từ root project, PowerShell:

```powershell
python -m venv .local/agent-reach
.local/agent-reach/Scripts/python.exe -m pip install -r tools/agent-reach/requirements.txt
.local/agent-reach/Scripts/python.exe -m pip check
'{"operation":"fetch","source":"youtube","postId":"jNQXAC9IVRw"}' | .local/agent-reach/Scripts/python.exe tools/agent-reach/bridge.py
```

Ghép nhóm `CrawlGateways` trong `config.example.json` vào cấu hình private của API;
giữ nguyên các nhóm cấu hình sẵn có. Đổi đường dẫn nếu checkout khác `D:/AWS/brand-tracker`.
Linux/macOS dùng executable `.local/agent-reach/bin/python`.

Chạy bridge HTTP trực tiếp khi cần (token lấy từ môi trường, không đưa vào command line):

```powershell
.local/agent-reach/Scripts/python.exe tools/agent-reach/bridge.py --serve --port 8091
```

`CRAWL_GATEWAY_API_KEY` bắt buộc ít nhất 32 ký tự. Mặc định chỉ bind loopback.
`GET /health/live` chỉ xác nhận tiến trình; `POST /v1/execute` yêu cầu `X-Api-Key`.

## Kiểm thử offline

```powershell
python -m unittest discover -s tools/agent-reach -p test_bridge.py -v
dotnet test backend/tests/TopProblem.Tests --filter FullyQualifiedName~CrawlGateway
```

Test SQL dùng `TOPPROBLEM_TEST_SQL`, tạo database riêng; cần SQL Server 2022+ do schema nền.
Test bridge dùng fixture và loopback; không crawl nền tảng.

## Cập nhật

Không dùng `agent-reach update` trong job. Clone/review commit mới, cập nhật pin và dependency snapshot,
chạy contracts + smoke công khai theo từng nguồn, sau đó triển khai canary. Giữ image cũ để rollback.
Thay pin không tự nâng các container đang chạy.
