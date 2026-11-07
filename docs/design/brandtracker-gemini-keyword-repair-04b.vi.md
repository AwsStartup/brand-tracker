# QC repair04b — SQL/browser và source review

Chỉ brand-identity.js/css; không sửa tests/API/seeds hoặc đọc artifacts/secret. Codex đã chạy browser SQL thật, kết quả chưa đạt. Sửa cả các mục rồi dừng.

1. applySeedTemplate hiện `activeDraft.canonicalName = activeDraft.canonicalName || def.canonicalName ...` giữ AWS dù mẫu có Amazon Web Services. Alias AWS trở thành trùng canonical, Save bị validation chặn. Áp dụng mẫu là thao tác rõ/đã confirm: phải dùng canonicalName của template cùng các field khác. Không tự lưu/duyệt.
2. saveProfile thành công hoặc409 gọi renderProfileTab khi isSaving=true rồi finally bật lại biến saveBtn cũ đã bị remove. Nút Save mới còn disabled. Finally phải đồng bộ đúng button hiện tại, hoặc hoàn tất trạng thái trước render, giữ guard actor/brand/gen và không đánh sạch edit phát sinh trong khi save.
3. biApiCall cần capture actorId/brandId/fetchGen ở ĐẦU lời gọi, kiểm tra chúng sau await CSRF và sau fetch. checkActorOrWipe hiện chỉ so currentActorId global với session mới nên requestA cũ vẫn pass khi dialogB đã mở. Đặc biệt401 cũ không được forceCloseAndWipeAll của B. 401 của lời gọi còn hiệu lực phải wipe. Thêm guard cả nested catch GET trong nhánh409, không showNotice cũ lên dialog mới.
4. Hiện backend705/705 đã đạt. Browser test Codex sẽ kiểm chứng Save sau ACK, raw input31 dòng, old-draft response, actor switch khi Save pending và late401 sau khi B đã đăng nhập. Không thay test để khớp lỗi. Hoàn tất syntax/18unit và nêu giới hạn browser; Codex chạy toàn bộ.

5. Thông điệp quan trọng cho người dùng: profile hiện dùng để lưu và thử mẫu, CHƯA áp vào crawler. Thêm câu rõ trong đầu dialog/profile: “Hồ sơ được lưu để kiểm tra và chuẩn bị truy vấn. Lượt thu thập hiện chưa sử dụng hồ sơ này.” Không để người dùng nghĩ đổi alias sẽ thay đổi các job đang chạy. Bản preview/query cũng phải nêu chưa chạy nguồn.
