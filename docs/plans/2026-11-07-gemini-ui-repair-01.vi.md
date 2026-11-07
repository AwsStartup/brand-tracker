# Gemini repair batch 01 — findings from Codex QC

UI batch 01 đã hoàn thành đúng 5 file. Codex đã review diff, chạy 13 JS tests + 7 browser fixtures + actual SQL login/tracker + 18 route/size/theme combinations. Flow đang pass, nhưng CHƯA chấp nhận lô UI vì lỗi bên dưới. Sửa trọn lô R01–R06 rồi dừng. Chỉ sửa 4 enterprise-*.css hiện có; không sửa index, JS, backend, tests, docs, config, secrets. Không commit/reset. Không chạy test:local hoặc đọc credential. Không chỉ báo plan.

## R01 — Không che layout overflow

Xóa overflow-x:hidden và max-width:100vw áp đặt lên html/body trong enterprise-tokens.css và enterprise-evidence.css. Brief đã cấm dùng overflow:hidden để che nội dung. Codex đã tắt các guard này bằng CSS runtime và kiểm tra 18 tổ hợp vẫn không overflow; không cần chúng. Giữ clipping cục bộ nếu thực sự là thành phần scroll, không làm mất focus ring.

## R02 — Mobile backdrop và touch targets

QC screenshot thực drawer-dark.png cho thấy backdrop thành một dải xanh 34px phía trên vì nó là button chịu height/background global. Định nghĩa #studio-backdrop rõ ràng: position fixed, inset toolbar-height 0 0 0, height:auto, width:auto, min-height:0, padding:0, margin:0, background rgba(...), border0, box-shadow:none, đủ specificity thắng old theme/button hover; cả dark/light và hover/active. Vùng che phải phủ toàn bộ phần viewport dưới toolbar, đóng được khi bấm vùng dưới cùng. Giữ [hidden] hiệu lực.

Ở <=760px, các nút navigation/toolbar/primary actions/input/select dùng touch hit area >=44px; toolbar có thể giữ52px nếu controls44px vừa. Không áp44px lên checkbox/radio boxes, nhưng label có vùng bấm đủ rộng.

## R03 — Contrast thực, bỏ comment tự tuyên bố chưa đo

Codex tính được các cặp hiện tại KHÔNG đạt normal text 4.5:1:
- --bt-status-success #059669 trên #ecfdf5 =3.58:1.
- --bt-status-info #0284c7 trên #f0f9ff =3.84:1.
- .topic-claim.violet > span #8b5cf6 trên #f3f5f8 =3.88:1.
- dark active nav #3b82f6 trên #1d2c47 =3.80:1.
Chọn màu text/token phù hợp cả theme (có thể tách accent text và accent fill). Đo bằng công thức WCAG, đừng chỉ ghi verified trong comment. Focus/interactive states cũng đọc rõ. Placeholder là nội dung hướng dẫn thì không dùng token disabled quá nhạt. Dùng token inference màu violet thay hardcode một màu cho2theme. Primary foreground/background phải tương phản; không gây thay đổi màu semantic graph/canvas.

## R04 — Keyboard focus

#discovery-query và .discovery-input input đang có outline:none!important với specificity thắng các rule :focus-visible khác. Xóa suppression hoặc thêm rule đúng specificity cho :focus-visible. Không dùng outline:none trừ khi replacement ring hiện hữu. Body/parent clipping không cắt ring. Các control icon-only giữ aria-label sẵn có (không sửa DOM).

## R05 — Multiline controls và native inputs

Global button height:34px khiến .topic-choice chứa kind/name/question bị bó 34px, thấy rõ tracker dài trong screenshot. Chuyển base button sang height:auto + min-height, white-space normal/overflow-wrap cho multiline content controls (giữ nowrap cho toolbar/tab khi cần). .topic-choice phải fit toàn bộ nội dung; topic title/question vẫn đọc được ở 390/768/1440. Không hide thông tin để ép vừa.
Global input/select/textarea width100%,min-height34,padding7x11 áp lên checkbox/radio/range/color/file. Scope text-like inputs hoặc reset rõ checkbox/radio (kích thước18px,min-height:0,padding0,width18,margin hợp lý); preserve graph and native source option hit areas. Không thay semantics/logic.

## R06 — Theme cascade consistency

Computed body hiện vẫn #f5f5f7 / #262631 do CSS cũ specificity cao hơn; nhiều body --muted overrides làm bridges không đồng nhất. Bổ sung bridge có selector phù hợp cho :root[data-theme] body, canvas/text/neutral tokens; giữ semantic graph palette. Sidebar/main/toolbar và các primary actions của topic/research phải cùng hệ token. Không lạm dụng !important; dùng selectors có ý nghĩa, không override mọi div/section. Xóa no-op --graph-border-preserve:1 (không có tác dụng bảo vệ graph) và 2 class selectors .conversation-post-body/.signal-counterexamples không có trong DOM hiện tại nếu không cần.

## Kết thúc

Hoàn thành cả6 sửa, chạy npm --prefix frontend test một lần, báo file/sửa/contrast measurement và dừng. Codex sẽ rebuild, test browser/SQL và QC lại, không cần bạn đọc artifacts hoặc secrets.

## Kết quả nghiệm thu

Đã triển khai, sửa theo QC và tích hợp local. Xem [báo cáo Codex QC](../architecture/brandtracker-gemini-ui-qc-2026-11-07.vi.md) để biết phạm vi, kiểm thử và giới hạn.
