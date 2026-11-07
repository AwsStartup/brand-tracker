# UI05 — QC repair 01

Chỉ Gemini sửa 4 file UI05 đã giao. Codex đã chạy impact: begin CRITICAL (3 direct/18 flows), sync CRITICAL (3/11), reveal CRITICAL (4/16); disposeAll LOW (1/0). Các boundary dynamic đã kiểm chứng bằng app.search/openThread và test calls. Không sửa backend hoặc API/request integration.

Thực hiện trọn lô sau rồi bàn giao; không commit/push/Save All buffer khác.

1. QC114 trạng thái sau accept vẫn còn3 lỗi: thread source label YOUTUBE trong #thread-meta (xem DOM `.source-label`/class thật; hiện SPAN 10px, dark ratio3.25). Dùng semantic accent-text/secondary, nâng metadata ít nhất11px, topic-kind/plan-pill còn10px nâng11–12px.
2. Mobile390 controls: #crawl-source select32px, audiences `.community-choice`35px, thread collapsed summaries27.5px, các summaries sources/graph/account/pricing/admin43.5px. Cần computed border-box min-height44px, inline-flex/box-sizing khi cần, không đè [hidden]. Link CTA collected36px và thread “Mở bài gốc”19.2px cũng cần44px vùng bấm. Inline website trong brand CRM nằm ngoài scope, không sửa.
3. begin→finish→begin cùng host hiện finish xoá activeSessionsByHost nhưng giữ DOM/allSessions: begin sau finish phải dispose session cũ, chỉ1 wm-operation/host kể cả terminal state. Giữ map ownership tới dispose hoặc cơ chế tương đương; cleanup idempotent.
4. Actor transition phải so sánh cả member→null logout và null→member login, không điều kiện `actor !== null && currentActor !== null`. Đổi actor/route dispose mọi active và finished operation.
5. Pause/resume: sync gọi WAAPI.pause() khi hidden/reduced, nhưng không play() khi chạy lại. CSS dataset animation-play-state là đủ hoặc explicitly resume đúng animations khi running. Kiểm chứng getAnimations running>0 khi reduced tắt/offscreen trở lại. begin khi document.hidden phải sync ngay, không chờ observer. Không polling/timer.
6. reveal hiện GSAP tween không được quản lý, CSSfallback frame không huỷ khi disposeAll/route/reduced. Track hữu hạn reveal handles (GSAP hoặc WAAPI), cancel/restore inline props khi reduced/route/actor/disposeAll/visibility; không ẩn nội dung khi cancelled. Không ảnh hưởng tween ProcessingStudio. Có thể dùng WAAPI duy nhất với transform4px/opacity0.92→1,200ms, có fallback immediate nếu animate thiếu. Dọn registry sau finish/cancel, chỉ header/results mà Codex gọi. Không animate toàn page.
7. Thay `a.cancel?.() || a.pause?.()` (cancel trả undefined nên pause lại animation đã cancel) bằng lifecycle nhất quán; finish phải không còn running animation, skeleton removed, aria-busy=false, giữ text. Không tạo animation tự khởi động lại sau finish.
8. CSS rà soát chỉ --bt-* có định nghĩa, không hard-coded inherited light background gây dark failures. Xoá comments “guaranteed” nếu chưa có measured coverage; ghi design intent, Codex report mới là kết quả nghiệm thu.

Không tự sửa test để pass. Codex đang mở rộng test cho terminal replacement/logout/resume/reveal cleanup. Các file test hiện tại có synthetic fixture, không dùng secrets/SQL/provider. Chỉ gửi kết quả bạn thực sự chạy.

9. QC hồi quy graph-workspace-ui phát hiện canvas bị đẩy quá viewport: new bbox y164+h753=917 ở1440×900; tắt UI05 CSS vềy151+h749=900. `.page-view:not(#crm-workspace) .panel` đang thêm padding16px18px/border/margin vào `.graph-canvas.panel` làm lệch layout. Loại graph khỏi generic panel và page-heading spacing, giữ graph-workspace UX geometry đã có. Không thay canvas height JS hoặc sửa assertion viewport. Root giữ test gốc.

Codex nghiệm thu bổ sung: giữ native checkbox/radio, vùng bấm nằm ở label; bỏ viền lồng canvas và padding nhóm nút graph trên mobile. Giữ nguyên graph-workspace-ui assertions và tất cả tính năng graph.132 surface states, motion và18 regression modules cuối cùng đạt.
