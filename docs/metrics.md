# Metrics MVP

MetricCalculator đã triển khai công thức và tests trong Application. Website tính từ synthetic annotations;
chưa persist immutable snapshots hoặc chạy classifier. Pending review được tách khỏi classified và unknown.

Unit mặc định: distinct relevant comment/reply, đúng tenant/brand/window và analysis revision.
Posts hiển thị riêng; parent context không tăng count. Deleted/tombstone bị loại hoặc snapshot invalidated.

`classified = positive + negative + neutral + mixed`.
`positiveShare = positive / classified`, `negativeShare = negative / classified`.
Mẫu số 0 → null. Unknown/review pending báo riêng, không tự trở thành neutral.
UI luôn hiển thị count và denominator, status/version và origin fixture/import/live.
Mixed không chia đôi thành positive/negative. Aspect counts khác document counts.

Reddit score là net score có thể âm; không xem là số người cùng ý kiến.
Latest và highest-score trong mẫu là hai selections; union dedup. Count snapshot không cộng lịch sử.
Null metric giữ null. Không tính reach, thị phần hoặc ý kiến toàn thị trường từ mẫu crawl.
Trend để phase sau khi có window/query/filter/source comparability và đủ baseline.
