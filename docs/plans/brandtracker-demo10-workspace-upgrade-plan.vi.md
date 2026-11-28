# Kế hoạch Chi tiết Đồng bộ Hóa Giao diện `/research`, `/conversations`, `/explore` & Các Trang Liên quan theo Metronic Demo 10

Tài liệu này ánh xạ **toàn bộ 23 tệp giao diện gốc** trong `template-dashboard/demo10/dist/account/*`, `pages/user-profile/*` và `apps/projects/*` vào hệ thống màn hình nghiệp vụ của **BrandTracker**, bảo toàn 100% API, ID DOM, phân quyền sở hữu riêng tư và hợp đồng kiểm thử E2E.

## 1. Ma trận Ánh xạ 23 File Template Demo 10

| Nhóm trang BrandTracker | Route | Template Demo 10 áp dụng | Thành phần chính |
|---|---|---|---|
| **Theo dõi Thương hiệu** | `/research` | `apps/projects/project.html`, `pages/user-profile/campaigns.html`, `apps/projects/budget.html`, `apps/projects/activity.html`, `apps/projects/settings.html` | Monitor Navbar Card (`symbol-70px`, 3 ô `border-dashed`, `#topic-result-picker`, `nav-line-tabs-2x` 6 tab), Campaign Sidebar Cards (`.topic-choice`), Coverage & Watch Budget (`budget.html`), History Timeline (`activity.html`). |
| **Kho Hội thoại & Đọc bài** | `/conversations`, `/threads/:id` | `pages/user-profile/overview.html`, `pages/user-profile/documents.html`, `account/logs.html`, `apps/projects/project.html` | Library Hub Header Card (3 ô `border-dashed` + Quick Source Filter Pills 5 kênh), Feeds Article Cards (`overview.html` Feeds Widget 2/3, 3 `.conversation-key-metric`, mở gọn `< 500px`), Thread Reader Workspace (`project.html` + Nested Social Replies). |
| **Phân tích & Đồ thị Bằng chứng** | `/explore`, `/problems`, `/graph` | `apps/projects/targets.html`, `apps/projects/settings.html`, `pages/user-profile/overview.html`, `pages/user-profile/documents.html` | `#workspace-context-nav` gạch chân 2px, Executive Hero Card (`.eyebrow`, `h1`, `.hero-description` + 3 ô `border-dashed`), Query Studio (`settings.html`), Target Finding Cards (`targets.html`, 0 thẻ `<img>`), Graph Canvas (`--graph-bg: #fafbfd`). |
| **Thu thập Trực tiếp & Nguồn** | `/collect`, `/collected`, `/sources`, `/audiences` | `apps/projects/settings.html`, `apps/projects/budget.html`, `apps/projects/files.html`, `account/api-keys.html`, `account/logs.html`, `pages/user-profile/followers.html` | Sticky Launch Composer (`#live-search-start-top` luôn trong viewport + `collectionScope` kiểu `budget.html`), Collection Results & File Import (`files.html`), Source Queue & API Keys (`logs.html`, `api-keys.html`), Community Cards (`followers.html`). |
| **Tài khoản & Sao kê Gói** | `/account` | `account/overview.html`, `account/billing.html`, `account/statements.html`, `account/security.html`, `account/settings.html`, `account/activity.html` | Đồng bộ cả 5 phân mục của `/account`: Tổng quan (`overview.html`), Gói & Hạn mức (`billing.html`), Thông báo Email (`activity.html`), Bảo mật (`security.html` + `settings.html`), Đơn hàng trả trước (`statements.html`). |

## 2. Hợp đồng Kiểm thử Bắt buộc Bảo toàn
1. Không có `id` trùng lặp trên toàn tài liệu (`research-answer-ui.cjs`).
2. `0` thẻ `<img>` trong `#discovery-results` và `.bt-collection-result` (`research-answer-ui.cjs`, `collection-workspace-ui.cjs`).
3. `.conversation-card` giữ `<details>` + `<summary>` + 3 `.conversation-key-metric`, chiều cao khi mở thông số `< 500px`, không tự cuộn trang (`conversations-ui.cjs`).
4. `#live-search-start-top` luôn nằm trong viewport khi chọn hồ sơ và cuộn trang `/collect` (`collection-workspace-ui.cjs`).
5. `#workspace-context-nav a` giữ nguyên thẻ `<a>` (`tabIndex = 0`, `role = null`), tương phản `>= 4.5:1`, cao `>= 44px` trên mobile (`workspace-navigation-ui.cjs`).
