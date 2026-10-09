# Audit repository tham khảo

Chủ dự án cung cấp 14 repo. Chỉ ba repo Reddit đã đọc sâu trong lượt này; các nguồn khác chỉ kiểm tra metadata/license phát hiện bởi GitHub và để sau MVP.
Không chạy nguyên Python/Node upstream, không vendor code. GitHub license metadata không phải kết luận quyền sử dụng dữ liệu. Commit snapshot lưu trong repositories.json.

| Repo / commit | License evidence | Phạm vi / quyết định |
|---|---|---|
| [Akhan521/Reddit-Crawler](https://github.com/Akhan521/Reddit-Crawler/tree/d8dfd98625c6bb8dacbd01936b4b8972237d416b) (`d8dfd98625c6`) | Không có license được GitHub nhận diện | README + reddit_crawler.py audited. PRAW, multi-thread collect → JSON → PyLucene/Flask. Chỉ tham khảo flow; không port source thiếu license, không fetch external URLs tùy ý như upstream. |
| [ArthurHeitmann/arctic_shift](https://github.com/ArthurHeitmann/arctic_shift/tree/1565f3456488a99c212166e5779dc0b87f622ad3) (`1565f3456488`) | Không có license được GitHub nhận diện | README + api/README.md audited. C# API client theo docs posts/search, comments/search; archive badge. Query cần subreddit/author; không dùng timestamp-only cursor làm mất tie. |
| [d3/d3](https://github.com/d3/d3/tree/ca958d45217b4c15332d971b935451a6d4c978f4) (`ca958d45217b`) | ISC | Deferred / metadata only. Chỉ tham khảo giai đoạn mở rộng; chưa đọc sâu hoặc tích hợp. |
| [dotnet/efcore](https://github.com/dotnet/efcore/tree/2892c33e249bff10930e49844a6ee411804494db) (`2892c33e249b`) | MIT | Deferred / metadata only. EF Core dùng Npgsql provider; Hangfire/SQL Server không chọn theo xác nhận chủ dự án. |
| [egbertbouman/youtube-comment-downloader](https://github.com/egbertbouman/youtube-comment-downloader/tree/9771beeb5be3c9648af011fe10cd813187550db0) (`9771beeb5be3`) | MIT | Deferred / metadata only. Chỉ tham khảo giai đoạn mở rộng; chưa đọc sâu hoặc tích hợp. |
| [galihkjaya/threadscraper](https://github.com/galihkjaya/threadscraper/tree/2bde447ebbdfabe45198e6267929e60930a9eebc) (`2bde447ebbdf`) | NOASSERTION | Deferred / metadata only. Chỉ tham khảo giai đoạn mở rộng; chưa đọc sâu hoặc tích hợp. |
| [HangfireIO/Hangfire](https://github.com/HangfireIO/Hangfire/tree/1d4778c23410b365b5f9ce35458202efe0b0f3ea) (`1d4778c23410`) | NOASSERTION | Deferred / metadata only. EF Core dùng Npgsql provider; Hangfire/SQL Server không chọn theo xác nhận chủ dự án. |
| [huggingface/transformers](https://github.com/huggingface/transformers/tree/4cc2aa84301c9aa210b5513dab9fefae03981f6e) (`4cc2aa84301c`) | Apache-2.0 | Deferred / metadata only. Ứng viên local AI cho member; chưa thêm runtime/model. License của framework không thay license model/dataset. |
| [josephrcox/easy-reddit-downloader](https://github.com/josephrcox/easy-reddit-downloader/tree/a4f452cde63a80e3be5f936b69a11abb9cde2f76) (`a4f452cde63a`) | package.json khai báo MIT; không có LICENSE file trong checkout | README, lib/api.js, lib/utils.js, package.json audited. Tham khảo search/.json và after fullname cursor; C# implementation độc lập, không vendor code/media download. |
| [maja-829/tiktok-comments-scraper](https://github.com/maja-829/tiktok-comments-scraper/tree/53d6805a8d2dfd849e0e02bcddec5ca1d21b880b) (`53d6805a8d2d`) | MIT | Deferred / metadata only. Chỉ tham khảo giai đoạn mở rộng; chưa đọc sâu hoặc tích hợp. |
| [microsoft/playwright](https://github.com/microsoft/playwright/tree/b28411b105a25fcd97014111764a1cf76f0c6bb0) (`b28411b105a2`) | Apache-2.0 | Deferred / metadata only. Chỉ dùng kiểm thử website local hiện tại; chưa dùng browser search/crawler runtime. |
| [mohdtalal3/facebook_post_comment_scraper](https://github.com/mohdtalal3/facebook_post_comment_scraper/tree/0c33360a15c1df52712b8abeaa13d38e79cc7ba5) (`0c33360a15c1`) | MIT | Deferred / metadata only. Chỉ tham khảo giai đoạn mở rộng; chưa đọc sâu hoặc tích hợp. |
| [pytorch/pytorch](https://github.com/pytorch/pytorch/tree/83441a98cd065f2a334a0b8c70bf0c00f0e4cd2e) (`83441a98cd06`) | NOASSERTION | Deferred / metadata only. Ứng viên local AI cho member; chưa thêm runtime/model. License của framework không thay license model/dataset. |
| [scikit-learn/scikit-learn](https://github.com/scikit-learn/scikit-learn/tree/e316dbeeebfd8f38cf293d6443ce81aaa33686d3) (`e316dbeeebfd`) | BSD-3-Clause | Deferred / metadata only. Ứng viên local AI cho member; chưa thêm runtime/model. License của framework không thay license model/dataset. |

## Reddit integration limits

Public JSON: chọn phương thức không OAuth của `josephrcox/easy-reddit-downloader`, cụ thể `downloadFromPostUrl` trong `lib/api.js` gọi permalink + `.json`. C# triển khai độc lập; không chạy Node upstream. Akhan dùng PRAW/OAuth, chỉ tham khảo flow.
Search mới nhất theo query/subreddit, time filter local, fullname cursor. CLI thread parser giữ nested replies, deleted text, null/negative score và more markers; CLI chưa mở rộng morechildren.
Website/Worker `RedditThreadSource` (#44) đã thêm morechildren tuần tự, budgets, checkpoint và PostgreSQL persistence cho bài/comment/reply. Đây là phần tự triển khai, không phải tính năng có sẵn của upstream downloader. [Mapping chi tiết và cấu hình không OAuth](../reddit-url-collection.md).
Arctic Shift: archived posts/comments; query cần subreddit, một bounded page (tối đa 100). Đầy page → PageLimit, không tự gọi là đủ. Score/count có thể là giá trị cũ/ban đầu của archive.
HTTP: allowlist hosts, không redirect, timeout 15s/attempt, tối đa 3 attempts cho network/5xx; 401/403/429 dừng với reason, không đổi IP/account để né.
CollectionService giới hạn posts/pages/comments/runtime ở CLI; source errors giữ dữ liệu partial và không fallback sang archive âm thầm.
Đã kiểm thử URL live do người dùng cung cấp ngày 09/10/2026: Reddit trả HTTP 403; run blocked/AccessDenied, 0 documents. Chưa có live content success và chưa xác minh quyền commercial/storage/AI processing cho use case. Các điểm này giữ mở trong #5/#27, không gắn Ready.

Nguồn API archive: [API README tại commit đã audit](https://github.com/ArthurHeitmann/arctic_shift/blob/1565f3456488a99c212166e5779dc0b87f622ad3/api/README.md).
