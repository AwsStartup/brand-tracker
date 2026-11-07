# BrandTracker — chọn lọc thiết kế CRM và lộ trình UI

Ngày 07/11/2026. Quyết định người dùng: tiếp tục BrandTracker; triển khai một luồng CRM lưu thật; Gemini 3.8 Flash High làm UI theo lô, Codex quản lý kiến trúc/QC/tích hợp.

## Hướng sản phẩm

BrandTracker là CRM phục vụ người quản lý thương hiệu và xử lý phản hồi: **hồ sơ thương hiệu → vấn đề → hành động → nguồn bằng chứng → kết quả và lịch sử**. Giai đoạn đầu quản lý hồ sơ riêng của tài khoản đang đăng nhập. Không hiển thị workspace/đồng đội/quyền cộng tác khi backend chưa hỗ trợ. Không đổi bình luận mạng xã hội thành người liên hệ hoặc cơ hội bán hàng một cách tự động.

Quyết định này điều chỉnh baseline trong kế hoạch Twenty/AWS trước: giữ ứng dụng BrandTracker là giao diện chính và system of record cho luồng mới; app/connector Twenty là tích hợp tùy chọn sau khi có nhu cầu cụ thể. Không fork Twenty core hoặc chuyển stack chỉ để có hình thức giống CRM.

## Nguồn đã đọc và cách áp dụng

| Nguồn chính thức | Chọn áp dụng | Giới hạn / không chọn |
|---|---|---|
| [Twenty product](https://twenty.com/product) | Điều hướng theo đối tượng, bảng bản ghi, panel theo ngữ cảnh, hành động cạnh dữ liệu | Không sao chép sản phẩm/tên/thương hiệu hoặc đưa dữ liệu doanh nghiệp mẫu lên màn hình thật |
| [Twenty theming](https://docs.twenty.com/ui/theming), [tokens](https://docs.twenty.com/ui/tokens) | Semantic surface/text/border/action tokens, scope override, dark/light | API React/theme provider không chạy trực tiếp trong vanilla frontend; dùng hệ --bt-* hiện hữu |
| [Attio views](https://attio.com/help/reference/managing-your-data/views) | Table và board là hai cách xem cùng tập bản ghi; filter/sort có trạng thái rõ | Không gắn nhãn server-saved/shared views khi chỉ lưu sở thích hiển thị local |
| [AWS Cloudscape table view](https://cloudscape.design/patterns/resource-management/view/table-view/) | Toolbar có search/filter/action, số lượng/phân trang, phân biệt empty/error/loading | Không mang dashboard hạ tầng hoặc mọi thiết lập table phức tạp vào case workflow đầu tiên |
| [Salesforce datatable](https://developer.salesforce.com/docs/platform/lightning-component-reference/guide/lightning-datatable.html) | Dữ liệu có kiểu, tiêu đề cột, row actions và trạng thái edit/save rõ | Component này không hỗ trợ mobile; BrandTracker dùng bảng HTML có ngữ nghĩa và bố cục compact riêng, không copy nguyên component |

Đã đối chiếu source Twenty tag `twenty/v2.56.1`, commit `60b63bd116c1441ab77d1b14c4f81e8dfe75fe47`, thay vì lấy thông tin trên trang marketing làm hợp đồng SDK.

## Skills Twenty và Apple đã áp dụng chọn lọc

Đã đọc catalog `SKILLS.md`, skill `develop-app`, design reference `packages/twenty-agent-skills/references/design/front-component-ui.md`, icon dictionary và `qa-scout` trong checkout Twenty pin.

- **develop-app/design reference:** compact CRM layouts, semantic tokens, control reuse, minmax(0,1fr), nhãn input, trạng thái loading/empty/error/disabled/saving, keyboard/focus. Các lệnh scaffold/apply và yêu cầu import React/Twenty dành cho Twenty app, không áp vào BrandTracker native.
- **Icon dictionary:** giữ nhất quán khái niệm record/task/note/view/filter/status; không thêm bộ icon ngẫu nhiên. Hành động và trạng thái có nhãn văn bản.
- **qa-scout:** tham khảo cách QC theo diff, kiểm tra ghi dữ liệu và timeline, đối chiếu database và cửa sổ log. Không chạy nguyên workflow dành riêng CI Twenty/localhost3000 hoặc dùng credential mẫu của họ.
- **apple-design:** áp dụng accessibility/layout/typography/color, lists/tables, sidebar, dark mode, forms và generative-AI principles cho web. Tham khảo `accessibility.md › Vision`, `layout.md › Visual hierarchy`, `color.md › Inclusive color`, `dark-mode.md › Dark Mode colors`, `entering-data.md › Best practices`, `generative-ai.md › Best practices`. Không giả lập cửa sổ/macOS titlebar hoặc phủ glass lên vùng dữ liệu.

License Twenty đã kiểm tra: core chủ yếu AGPL và có vùng Enterprise; twenty-ui/toolkit có điều khoản riêng. Lô này dùng nguyên tắc thiết kế và code mới; không đưa code AGPL twenty-front vào BrandTracker, không tuyên bố tương thích API Twenty khi chưa cài SDK.

## Design thesis và hệ thống nền

Một không gian xử lý vấn đề yên tĩnh: danh sách giúp ưu tiên, panel giữ ngữ cảnh, bằng chứng giúp kiểm chứng, timeline giúp biết ai đã làm gì. Bản sắc BrandTracker nằm ở mối liên hệ vấn đề–nguồn–giải pháp, không nằm ở KPI trang trí.

| Vai trò | Light | Dark | Cặp tương phản tham chiếu |
|---|---|---|---|
| Canvas |#f8f9fa|#0b0d14|Nền trang |
| Panel |#ffffff|#131722|Nền bản ghi/form |
| Text primary |#121620|#f2f5fb|17.15/17.77 trên canvas |
| Text secondary |#485265|#9daac2|Đo trên surface thực tế khi QC |
| Primary action fill |#0f62fe|#2563eb|Chữ trắng:5.00/5.17 |
| Selected text |#0b57d0|#93c5fd|Trên selected surface:5.51/7.75 |

Dùng token trong `frontend/public/enterprise-tokens.css`. Text14px, controls13–14px, metadata12px, heading20–24px; Inter/Geist đã có, số liệu dùng tabular-nums. Radius6–8px, border mảnh, primary action tiết chế. Mục tiêu normal text≥4.5:1, focus/status indicators rõ, thao tác mobile chính44px. Các tỷ lệ trên là nền tham chiếu từ batch trước; vẫn phải đo computed styles ở component mới.

Desktop/tablet lớn:

```text
[ Sidebar ] [ CRM header: context + create/refresh           ]
[         ] [ Counts from SQL                              ]
[         ] [ Search / brand / stage / priority / sort      ]
[         ] [ Table or board           ][ Record inspector  ]
[         ] [ Range / pagination       ][ Actions/evidence  ]
[         ] [                         ][ Activity / result ]
```

Compact:

```text
[ Toolbar + drawer toggle ]
[ CRM header + primary action ]
[ Filters / table or board ]
[ Record detail on full width ]
[ Accessible tabs + actions ]
```

Không lấy mất vùng nội dung bằng nhiều sidebar cùng lúc. Form dài dùng cuộn tự nhiên, không cắt text để ép chiều cao. Bảng rộng có vùng scroll riêng và tên cột rõ; body không bị giấu overflow. Board phải có đường thay trạng thái bằng bàn phím, không phụ thuộc kéo thả. Motion chỉ hỗ trợ thay trạng thái, tôn trọng reduced motion.

## Luồng đã chọn cho lô triển khai

1. Tạo thương hiệu/doanh nghiệp/sản phẩm/thương hiệu cá nhân; tên, loại, website và mô tả lưu SQL.
2. Tạo vấn đề gắn thương hiệu, ưu tiên, hạn và trạng thái. List, filter, sort, table/board đọc cùng API có phân trang.
3. Mở panel bản ghi; thêm hành động và nguồn/ghi chú người dùng cung cấp.
4. Đánh dấu hành động hoàn thành, ghi kết quả rồi đóng vấn đề; còn hành động mở thì server từ chối với hướng dẫn cụ thể.
5. Reload vẫn giữ dữ liệu; lịch sử ghi lại thay đổi và ghi chú; mở lại không làm mất lịch sử kết quả cũ.

API có revision, retry idempotent, cookie/security stamp, CSRF, query theo owner và composite foreign keys. Admin không tự được đọc hồ sơ CRM của tài khoản khác. Nguồn người dùng cung cấp được ghi nhãn rõ; không tự xem đó là kết luận AI hoặc cáo buộc đã xác minh. CRUD không dùng AI/quota nghiên cứu.

Chi tiết: [API contract](../architecture/brandtracker-crm-api.v1.md), [8 task Gemini](brandtracker-crm-gemini-batch-02.vi.md).

## Roadmap UI toàn diện

| Lô | Nội dung | Điều kiện nghiệm thu |
|---|---|---|
| 02 — hiện tại | Brand/case/action/evidence/activity + bảng/board/detail/forms | SQL end-to-end, cách ly owner, retry/conflict, responsive/keyboard/light-dark, log không có lỗi mới |
| 03 | Nối phát hiện nghiên cứu vào draft case có người duyệt; hồ sơ thương hiệu có aliases và lịch sử monitor | Trích dẫn/suppression/owner được giữ, không tự biến suy luận thành sự thật |
| 04 | Contacts có chủ đích, danh sách công việc liên bản ghi, saved views server, tìm kiếm CRM | Quan hệ dữ liệu, filter scope, paging và quyền đọc ghi được test |
| 05 | Workspace, thành viên, assignment/roles, audit và shared views | Membership/revocation và toàn bộ dữ liệu/job/cache/retrieval được cách ly trước mở cộng tác |
| 06 | Onboarding/settings/account/admin và báo cáo thống nhất component system | Không KPI giả, trạng thái lỗi/phục hồi, accessibility và hiệu năng đủ gate |
| 07 | Đồng bộ Twenty tùy chọn và AWS staging | License/API/version pin, outbox/inbox, IaC/migration/restore/rollback theo kế hoạch riêng |

Mỗi lô có contract và file ownership trước, Gemini triển khai nhiều task rồi Codex mới QC cả lô. Không tiếp tục thêm override toàn cục; component CRM mới scope vào workspace. Chưa gọi toàn dự án là CRM đa doanh nghiệp chỉ vì lô đầu đã có bảng/board.
