# Xuất bộ đánh giá từ nghiên cứu đã lưu

> **Phạm vi BrandTracker (07/11/2026):** [Đặc tả hiện hành](../product/brandtracker-product-scope.vi.md) là nguồn ưu tiên. Tài liệu này lưu thiết kế hoặc kết quả kỹ thuật theo thời điểm viết; các hướng startup, nghiên cứu thị trường tổng quát và roadmap cũ không thuộc phạm vi sản phẩm hiện tại. Tên kỹ thuật cũ trong lệnh/cấu hình được giữ để tương thích.

Trong **Nghiên cứu → Tổng quan**, mở bản tổng hợp đã lưu vào chủ đề, chọn **Xuất bộ đánh giá** dưới phần Kết quả nguồn. Tải JSON về máy, không gọi AI, không crawl, không trừ lượt và không tự gửi dữ liệu đi đâu.

File gồm câu hỏi tại thời điểm tổng hợp, bản tổng hợp, toàn bộ 2–5 câu trả lời nguồn, các nội dung phụ thuộc còn hiệu lực và hash quan sát. Giữ usage gốc để đối chiếu, không thay bằng usage=0 của lần đọc lịch sử. Đổi tên/câu hỏi chủ đề sau đó không thay câu hỏi trong bộ đánh giá cũ.

Ngữ cảnh gồm title/body, quan hệ parent/post, nguồn, ngày đăng, score và reported comments nếu có. Đây là toàn văn của các dòng phụ thuộc đã lưu, có thể rộng hơn đoạn gửi vào model; **không phải toàn bộ hội thoại hoặc bản sao chính xác prompt**. Không xuất author, raw payload, owner key hay request key. Text và permalink vẫn có thể chứa thông tin cá nhân: kiểm tra trước khi chia sẻ. File đã tải không tự thu hồi nếu nguồn thay đổi sau này.

## Quyền và tính nhất quán

`GET /api/account/research-topics/{topicId}/answers/{answerId}/evaluation` yêu cầu phiên tài khoản, ownership của chủ đề và mọi lượt nguồn; kết quả tổng hợp phải được lưu vào chủ đề. Không có đặc quyền đọc chéo chủ sở hữu cho admin. Response là JSON attachment và `Cache-Control: no-store`.

Giao dịch RepeatableRead giữ nhất quán các dòng đã đọc trong quá trình kiểm tra và tuần tự hóa. Kiểm tra lịch sử và observation hash của mọi dependency; nguồn thay đổi/bị gỡ/không khả dụng trả 409, thiếu quyền/không tìm thấy trả 404. Giữ query filter hiện có. Không cắt nhỏ hoặc bỏ qua nguồn lỗi để vẫn xuất thành công. Tối đa 1.000 dependency và 2 MB JSON; quá giới hạn trả 409. Bản sao cache không được dùng như một mẫu độc lập.

## Chuẩn bị phiếu từ nhiều file xuất

```powershell
python tools/research-evaluation/import_snapshot.py artifacts/private/export-1.json artifacts/private/export-2.json --output-dir artifacts/private/annotations-new
```

Công cụ offline tạo `cases.draft.json`, `pairs.json` và manifest hash đầu vào. Phát hiện mẫu trùng, provenance/câu hỏi không khớp và thiếu context; không ghi đè công việc gán nhãn. Không dùng file tải thật làm fixture công khai hoặc commit vào Git.

Người gán nhãn đọc câu hỏi và nguồn **trước khi xem kết luận AI**. Đã có [phiếu gán nhãn offline](../operations/source-annotation.vi.md) để thao tác qua giao diện, không cần sửa JSON thủ công:

```powershell
python tools/research-evaluation/annotate.py prepare --cases artifacts/private/annotations-new/cases.draft.json --output-dir artifacts/private/source-form-new
```

Mở `source-form-new/annotate.html`, gán nhãn và tải file tiến độ. Các trường cần xác định:

- `slice`: nhóm ca, chẳng hạn teencode/phủ định/phản chứng/thiếu ngữ cảnh.
- `label_source`: bước finalize ghi mã người gán nhãn đã khai báo; không tự coi nhãn là đã phân xử.
- `answerable`: true/false theo nguồn. Null nghĩa chưa biết, không phải false.
- `required_aspects`: các ý bắt buộc nếu nguồn đủ trả lời; mảng rỗng nếu không đủ.
- `judgments`: mức liên quan 0–3 cho từng nội dung, theo rubric trong bộ đánh giá truy hồi. Không lấy score/react làm relevance grade.
- `split`: mặc định development. Khi tạo test, tách theo hội thoại/copy group và kiểm tra cả tập development; không đổi group ID để tránh kiểm tra leakage.

Không suy ra nhãn đúng từ status, citation hoặc kết luận model. Kiểm tra file nhãn đã tải bằng finalize rồi tạo phiếu A/B:

```powershell
python tools/research-evaluation/annotate.py finalize --cases artifacts/private/annotations-new/cases.draft.json --labels artifacts/private/source-labels-lan.json --output-dir artifacts/private/labeled-new
python tools/research-evaluation/paired.py prepare --cases artifacts/private/labeled-new/cases.reviewed.json --pairs artifacts/private/annotations-new/pairs.json --split all --review-source human --output-dir artifacts/private/review-new
```

`paired.py prepare` từ chối bản draft còn nhãn null. Quy trình hai reviewer và scorer ở [đánh giá A/B](paired-synthesis-evaluation.vi.md). Giữ nhãn chuẩn/private key tách khỏi người chấm A/B; chỉ gửi phiếu có phạm vi dữ liệu đã được phép chia sẻ.

## Giới hạn và kiểm chứng

Chỉ xuất kết quả tổng hợp hoàn tất đã được lưu: không dùng mẫu này tính tỷ lệ thành công mọi lượt hoặc bỏ qua lượt lỗi trong đánh giá production. Muốn đo thất bại cần lập danh sách ca trước khi chạy và lưu cả execution_status=failed. Đây cũng không phải retrieval trace/ranking để đo recall hoặc nDCG.

Đã kiểm tra SQL/HTTP quyền sở hữu, response private, nguồn đổi/gỡ/thiếu, không xuất quá kích thước, bảo toàn scope/usage và không có AI/quota write. Playwright kiểm tra tải đúng JSON, lỗi stale, đổi lựa chọn khi tải, giao diện mobile/theme; Python kiểm tra pending labels, provenance, trùng mẫu và chống ghi đè. JSON fixture do API test xuất đã nhập thành công qua CLI. Toàn bộ là kiểm thử hợp đồng bằng dữ liệu mô phỏng, chưa phải đo accuracy trên ca khách hàng.

Bước tiếp theo: chọn ca thực tế theo startup/feedback và nguồn, gán nhãn độc lập, chấm A/B và phân tích lỗi trước khi điều chỉnh layer/prompt. Chưa có nhãn thật thì các số chất lượng vẫn là unknown.
