# Connector readiness

| Connector | Code | Live | Trạng thái hiện tại | Owner |
|---|---|---|---|---|
| Reddit public JSON | Adapter C# search/thread + bounded collection | Chưa test | ImplementedNotLiveVerified; morechildren chưa expand | huyplay |
| Arctic Shift | Adapter C# archive posts/comments | Chưa test | ImplementedNotLiveVerified; một page, cap rõ | huyplay |
| Import JSON / fixture | Validator, schema, CLI và website form | Không phải live | Contract ready; staging/persistence chưa có | khanhvuong2005 |
| Facebook/TikTok/YouTube | Chưa triển khai | Không | Deferred | huyplay |

Không có connector Ready. Contract fixtures chứng minh mapping/error handling; chưa chứng minh live access.
Xem docs/references/audit.md cho upstream commit, license evidence và phần đã dùng.

Leader cần xác minh: access method, query scope/sorts/window, comment/reply pagination,
rate limits/challenge behavior, export/storage/AI processing, license và cách xóa dữ liệu.
Ghi URL nguồn, ngày kiểm tra, version repo và kết quả smoke test có budget.
Thiếu parent/replies → incomplete/contextMissing; dừng bởi cap không gọi là complete.
Không log cookies, tokens, PII; không vượt CAPTCHA/login wall/rate limit.

Nguồn tham khảo cho việc audit, không phải kết luận về repo mẫu chưa được cung cấp:
[Reddit API docs](https://www.reddit.com/dev/api/),
[Data API Terms](https://redditinc.com/policies/data-api-terms).
Điều khoản API cần thỏa thuận riêng cho commercial use; leader phải xác định điều kiện áp dụng
cho phương thức thực tế. Chưa xác nhận quyền hoặc live coverage của dự án.
