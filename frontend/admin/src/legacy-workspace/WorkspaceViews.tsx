import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';

// Route views rendered by the React workspace. Native feature controllers own their API calls and interactive results.

function ContextNavigation() {
  return (
    <nav id="workspace-context-nav" aria-label="Các chức năng trong khu vực" hidden />
  );
}

function StatusMessage() {
  return (
    <div id="message" role="alert" aria-live="polite" />
  );
}

function ExploreHeading() {
  return (
    <section className="hero page-view" data-page="explore">
      <div className="eyebrow">KHÁM PHÁ</div>
      <h1>Theo dõi vấn đề. Cải thiện thương hiệu.</h1>
      <p className="hero-description">Thu gom vấn đề về thương hiệu, doanh nghiệp và cá nhân có thương hiệu, kèm bằng chứng và giải pháp đề xuất.</p>
    </section>
  );
}

function DiscoveryForm() {
  return (
    <section id="discovery" className="discovery">
      <h1 className="results-heading" hidden>Vấn đề &amp; bằng chứng</h1>
      <form id="discovery-form" className="discovery-form">
        <div className="discovery-input">
          <span className="search-icon" aria-hidden="true">◎</span>
          <Input id="discovery-query" required maxLength={500} placeholder="Người dùng đang gặp khó khăn gì với các công cụ lập trình AI?" aria-label="Câu hỏi nghiên cứu" />
          <kbd>⌘ K</kbd>
        </div>
        <div className="search-options">
          <label className="pill-select">
            <span aria-hidden="true">◈</span>
            <select id="discovery-source" aria-label="Nguồn bằng chứng" className="metronic-native-select">
              <option value="">Tất cả nguồn</option>
              <option value="reddit-archive">Reddit archive</option>
              <option value="hackernews">Hacker News</option>
              <option value="youtube">YouTube</option>
              <option value="tiktok">TikTok</option>
              <option value="threads">Threads</option>
              <option value="facebook">Facebook</option>
              <option value="reddit">Reddit live</option>
              <option value="fixture">Dữ liệu mô phỏng</option>
              <option value="legacy">Dữ liệu đã nhập</option>
            </select>
          </label>
          <label className="pill-select">
            <select id="discovery-audience" aria-label="Nhóm nghiên cứu" className="metronic-native-select">
              <option value="">Tất cả cộng đồng</option>
            </select>
          </label>
          <label className="pill-select">
            <select id="discovery-intent" aria-label="Mục đích nghiên cứu" className="metronic-native-select">
              <option value="">Mọi góc nhìn</option>
              <option value="pain">Khó khăn được nêu</option>
              <option value="needs">Nhu cầu</option>
              <option value="solutions">Giải pháp được nhắc</option>
              <option value="counterexamples">Ý kiến phản biện</option>
              <option value="questions">Câu hỏi</option>
              <option value="entities">Sản phẩm / đối tượng</option>
            </select>
          </label>
          <Button type="button" className="filter-toggle" data-nav="audiences" variant="ghost">Tạo nhóm</Button>
          <Button id="toggle-filters" className="filter-toggle" type="button" aria-expanded="false" aria-controls="discovery-filters" variant="ghost">Bộ lọc nâng cao</Button>
          <span className="hint">Tìm trong dữ liệu đã phân tích</span>
        </div>
        <div id="studio-active-filters" className="studio-active-filters" aria-label="Bộ lọc đang áp dụng" />
        <div id="discovery-filters" className="filters" hidden>
          <label>
            {"Bằng chứng từ ngày"}
            <Input id="discovery-from" type="date" />
          </label>
          <label>
            {"Đến trước ngày"}
            <Input id="discovery-to" type="date" />
          </label>
          <label>
            {"Nhóm vấn đề"}
            <select id="discovery-category" className="metronic-native-select">
              <option value="">Tất cả nhóm</option>
              <option value="Cost">Chi phí</option>
              <option value="Performance">Hiệu năng</option>
              <option value="Reliability">Độ ổn định</option>
              <option value="Availability">Khả năng tiếp cận</option>
              <option value="Privacy">Quyền riêng tư</option>
              <option value="UX">Trải nghiệm sử dụng</option>
              <option value="Safety">An toàn</option>
              <option value="Workflow">Quy trình làm việc</option>
              <option value="Other">Khác</option>
            </select>
          </label>
          <label>
            {"Góc nhìn người viết"}
            <select id="discovery-stance" className="metronic-native-select">
              <option value="">Tất cả góc nhìn</option>
              <option value="ReportsProblem">Nêu vấn đề / nhu cầu</option>
              <option value="Agrees">Đồng tình</option>
              <option value="Contradicts">Phản biện</option>
              <option value="SuggestsSolution">Đề xuất giải pháp</option>
              <option value="Asks">Đặt câu hỏi</option>
              <option value="Unknown">Chưa rõ</option>
            </select>
          </label>
          <label>
            {"Cảm xúc"}
            <select id="discovery-sentiment" className="metronic-native-select">
              <option value="">Tất cả cảm xúc</option>
              <option value="Negative">Tiêu cực</option>
              <option value="Neutral">Trung lập</option>
              <option value="Positive">Tích cực</option>
              <option value="Mixed">Nhiều cảm xúc</option>
              <option value="Unknown">Chưa rõ</option>
            </select>
          </label>
          <label>
            {"Thông tin muốn tìm"}
            <select id="discovery-claim" className="metronic-native-select">
              <option value="">Tất cả thông tin</option>
              <option value="Need">Nhu cầu</option>
              <option value="Solution">Giải pháp đã nhắc đến</option>
              <option value="Impact">Ảnh hưởng / hậu quả</option>
              <option value="Entity">Sản phẩm / đối tượng</option>
            </select>
          </label>
          <label>
            {"Chủ đề đã gán"}
            <Input id="discovery-topic" maxLength={250} placeholder="Ví dụ: Công nghệ" list="topic-suggestions" />
            <datalist id="topic-suggestions">
              <option value="Công nghệ" />
              <option value="Kinh doanh" />
              <option value="Tài chính" />
              <option value="Giáo dục" />
              <option value="Sức khỏe" />
              <option value="Di chuyển" />
              <option value="Giải trí &amp; đời sống" />
            </datalist>
          </label>
          <label>
            {"Cộng đồng / kênh"}
            <Input id="discovery-community" maxLength={200} placeholder="Tên cộng đồng hoặc mã kênh" />
          </label>
          <label>
            {"Loại nội dung"}
            <select id="discovery-kind" className="metronic-native-select">
              <option value="">Bài viết và bình luận</option>
              <option value="Post">Bài viết</option>
              <option value="Comment">Bình luận / phản hồi</option>
            </select>
          </label>
          <label>
            {"Người viết đang nói về ai?"}
            <select id="discovery-experience" className="metronic-native-select">
              <option value="">Tất cả</option>
              <option value="self">AI: trải nghiệm bản thân</option>
              <option value="other">AI: trải nghiệm người khác</option>
              <option value="unknown">AI: chưa xác định</option>
            </select>
          </label>
          <label>
            {"Ngữ cảnh đã thu thập"}
            <select id="discovery-context" className="metronic-native-select">
              <option value="">Tất cả</option>
              <option value="true">Đủ theo giới hạn xử lý</option>
              <option value="false">Còn thiếu ngữ cảnh</option>
            </select>
          </label>
          <div className="filter-reset">
            <Button type="button" id="reset-discovery-filters" className="secondary" variant="outline">Xóa bộ lọc</Button>
            <span className="hint">Nhãn AI cần được kiểm tra cùng lời gốc.</span>
          </div>
        </div>
        <div className="search-bottom">
          <span>Khám phá từ những câu chuyện thật</span>
          <Button id="discovery-submit">Tìm kiếm</Button>
        </div>
      </form>
      <div className="connection">
        <span className="green-dot" />
        <span id="status">Đang kết nối dữ liệu…</span>
      </div>
    </section>
  );
}

function ExploreHome() {
  return (
    <section className="page-view home-content" data-page="explore">
      <section className="recent-section">
        <div className="section-title">
          <div>
            <div className="eyebrow">THƯ VIỆN</div>
            <h2>Hội thoại gần đây</h2>
          </div>
          <Button className="secondary" data-nav="conversations" variant="outline">Xem tất cả →</Button>
        </div>
        <div id="home-recent" className="recent-grid">
          <div className="empty">Đang tải hội thoại đã thu thập…</div>
        </div>
      </section>
    </section>
  );
}

function ProblemResults() {
  return (
    <section className="page-view" data-page="problems" hidden>
      <div className="results-layout">
        <div>
          <section className="insight-summary">
            <div className="eyebrow">✧ KHÁM PHÁ CÓ BẰNG CHỨNG</div>
            <h2 id="discovery-title">Phân tích phản hồi đã thu thập</h2>
            <p id="discovery-status" role="status">Nhập câu hỏi để tìm trong các hội thoại đã được phân tích.</p>
            <details className="search-scope-details">
              <summary>Xem phạm vi dữ liệu tìm kiếm</summary>
              <div className="summary-stats">
                <div>
                  <strong id="found-count">—</strong>
                  <span>Kết quả trả về</span>
                </div>
                <div>
                  <strong id="indexed-count">—</strong>
                  <span>Đoạn đã phân tích</span>
                </div>
                <div>
                  <strong id="vector-count">—</strong>
                  <span>Có thể tìm theo ngữ nghĩa</span>
                </div>
              </div>
            </details>
          </section>
          <Button id="open-discovery-network" className="secondary" hidden variant="outline">Xem mạng liên kết kết quả ↗</Button>
          <details className="studio-summary">
            <summary>Phân loại kết quả</summary>
            <Card asChild><section id="discovery-overview" className="panel evidence-overview card" hidden aria-label="Tổng quan kết quả đã trả về" /></Card>
          </details>
          <details className="studio-summary">
            <summary>Tổng hợp nhu cầu &amp; góc nhìn</summary>
            <Card asChild><section id="research-brief" className="panel research-brief card" hidden aria-label="Bản đánh giá cơ hội từ bằng chứng" /></Card>
          </details>
          <div className="section-title result-tabs">
            <h2>Kết quả</h2>
            <Button className="secondary" id="aside-filter" hidden variant="outline">Tinh chỉnh bộ lọc</Button>
          </div>
          <div id="evidence-selection" className="evidence-selection" role="status" tabIndex={-1} />
          <div id="discovery-results">
            <div className="empty">
              <span className="empty-icon">◎</span>
              <h3>Bắt đầu bằng điều bạn muốn hiểu</h3>
              <p>Ví dụ: “Những khó khăn khi sử dụng công cụ lập trình AI”.</p>
            </div>
          </div>
        </div>
        <aside className="studio-inspector" id="studio-inspector" aria-labelledby="studio-inspector-title" hidden>
          <div className="inspector-heading">
            <div>
              <span className="eyebrow">ĐỐI CHIẾU NGUỒN GỐC</span>
              <h2 id="studio-inspector-title" tabIndex={-1}>Bằng chứng</h2>
            </div>
            <Button id="studio-inspector-close" className="studio-icon-button" aria-label="Đóng bằng chứng" data-icon="close" variant="ghost" />
          </div>
          <div id="studio-inspector-content" />
        </aside>
      </div>
    </section>
  );
}

function Conversations() {
  return (
    <section className="page-view" data-page="conversations" hidden>
      <div className="page-heading">
        <div className="eyebrow">THƯ VIỆN HỘI THOẠI</div>
        <h1>Thư viện hội thoại</h1>
        <p>Xem nhanh số liệu từng bài viết. Mở bài viết để đọc bình luận và phân tích.</p>
      </div>
      <Card className="conversation-search-guide">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="hint">Tìm hội thoại bên dưới chỉ tra cứu kho đã thu thập. Để tìm bài mới, hệ thống sẽ truy cập trang tìm kiếm của từng mạng xã hội.</p>
          <Button type="button" className="secondary" data-native-search="" variant="outline">Tìm bài mới trên mạng xã hội →</Button>
        </CardContent>
      </Card>
      <Card asChild><form id="search-form" className="panel card">
        <div className="searchbar">
          <Input id="query" placeholder="Tìm từ khóa trong nội dung…" aria-label="Từ khóa tìm hội thoại" />
          <Button>Tìm hội thoại →</Button>
        </div>
        <div className="filters">
          <label>
            {"Nguồn"}
            <select id="source" className="metronic-native-select">
              <option value="">Tất cả</option>
              <option value="reddit-archive">Reddit archive</option>
              <option value="hackernews">Hacker News</option>
              <option value="youtube">YouTube</option>
              <option value="tiktok">TikTok</option>
              <option value="threads">Threads</option>
              <option value="facebook">Facebook</option>
              <option value="reddit">Reddit live</option>
              <option value="legacy">Dữ liệu đã nhập</option>
              <option value="fixture">Dữ liệu mô phỏng</option>
            </select>
          </label>
          <label>
            {"Tìm từ khóa trong"}
            <select id="kind" className="metronic-native-select">
              <option value="">Bài viết + bình luận</option>
              <option value="Comment">Bình luận / phản hồi</option>
              <option value="Post">Bài viết</option>
            </select>
          </label>
          <label>
            {"Cộng đồng / kênh"}
            <Input id="community" placeholder="Ví dụ: electricvehicles" />
          </label>
          <label>
            {"Chủ đề"}
            <Input id="topic-filter" placeholder="Chủ đề đã gán" />
          </label>
        </div>
      </form></Card>
      <div className="section-title">
        <h2>Hội thoại đã thu thập</h2>
        <div className="conversation-list-controls">
          <span id="result-count" />
          <label>
            {"Sắp xếp"}
            <select id="conversation-sort" className="metronic-native-select">
              <option value="newest">Ngày đăng mới nhất</option>
              <option value="collected">Vừa thu thập</option>
            </select>
          </label>
        </div>
      </div>
      <p className="conversation-sort-note hint">Mới → cũ · Dùng ngày thu thập khi nguồn không cung cấp ngày đăng.</p>
      <div id="feedback-search-motion" />
      <div id="results" />
      <div className="pagination">
        <Button id="prev" className="secondary" disabled variant="outline">← Trước</Button>
        <span id="page-label">Trang 1</span>
        <Button id="next" className="secondary" disabled variant="outline">Sau →</Button>
      </div>
    </section>
  );
}

function Audiences() {
  return (
    <section className="page-view" data-page="audiences" hidden>
      <div className="page-heading">
        <div className="eyebrow">NGUỒN HỘI THOẠI CHO THƯƠNG HIỆU</div>
        <h1>Nhóm nguồn nâng cao</h1>
        <p>Gom cộng đồng và kênh để lọc phản hồi về đối tượng thương hiệu trong thư viện đã thu thập.</p>
      </div>
      <div className="research-steps">
        <span>
          <b>01</b>
          {" Chọn cộng đồng"}
        </span>
        <span>
          <b>02</b>
          {" Tìm theo mục đích"}
        </span>
        <span>
          <b>03</b>
          {" Đọc bằng chứng gốc"}
        </span>
      </div>
      <div className="source-grid">
        <Card asChild><section className="panel card">
          <div className="eyebrow">CẤU HÌNH NHÓM NGUỒN</div>
          <h2>Tạo nhóm nguồn</h2>
          <form id="audience-form">
            <label>
              {"Tên nhóm"}
              <Input id="audience-name" required maxLength={120} placeholder="Ví dụ: Cộng đồng người dùng AWS" />
            </label>
            <div className="split">
              <label>
                {"Nguồn cộng đồng"}
                <select id="audience-source" className="metronic-native-select">
                  <option value="reddit-archive">Reddit archive</option>
                  <option value="reddit">Reddit live</option>
                  <option value="hackernews">Hacker News</option>
                  <option value="youtube">YouTube</option>
                  <option value="tiktok">TikTok</option>
                  <option value="threads">Threads</option>
                  <option value="facebook">Facebook</option>
                  <option value="fixture">Dữ liệu mô phỏng</option>
                  <option value="legacy">Dữ liệu đã nhập</option>
                </select>
              </label>
              <label>
                {"Tên cộng đồng / mã kênh"}
                <Input id="audience-community" maxLength={128} placeholder="Tên đúng như trong hội thoại" />
              </label>
            </div>
            <Button id="audience-add" type="button" className="secondary" variant="outline">＋ Thêm vào nhóm</Button>
            <p id="audience-draft-count" className="hint" role="status" />
            <div id="audience-draft" className="audience-draft" />
            <Button id="audience-save">Lưu nhóm nguồn</Button>
            <p className="hint">Nhóm giúp lọc dữ liệu đã có. Để thu thập thêm, mở Nguồn dữ liệu.</p>
          </form>
          <p id="audience-status" role="status" />
        </section></Card>
        <Card asChild><section className="panel card">
          <div className="section-title">
            <div>
              <div className="eyebrow">TRONG THƯ VIỆN CỦA BẠN</div>
              <h2>Cộng đồng đã thu thập</h2>
            </div>
            <Button id="research-refresh" className="secondary" variant="outline">Cập nhật</Button>
          </div>
          <p>Chọn để thêm vào nhóm đang tạo.</p>
          <div id="research-communities" className="research-communities" />
          <p id="research-catalog-note" className="hint" />
        </section></Card>
      </div>
      <div className="section-title">
        <h2>Nhóm nguồn đã lưu</h2>
        <span className="hint">Cấu hình lọc theo cộng đồng và kênh</span>
      </div>
      <div id="audience-list" className="audience-list" />
    </section>
  );
}

function Sources() {
  return (
    <section className="page-view" data-page="sources" hidden>
      <div className="page-heading">
        <div className="eyebrow">KHÔNG GIAN NGHIÊN CỨU</div>
        <h1>Nguồn dữ liệu</h1>
        <p>Thêm hội thoại, theo dõi tiến độ và quản lý dữ liệu của bạn.</p>
      </div>
      <Card asChild><section className="panel scheduled-collection card">
        <div className="section-title">
          <div>
            <div className="eyebrow">THU THẬP TỰ ĐỘNG · KHÔNG GỌI AI</div>
            <h2>Lịch thu thập</h2>
          </div>
          <Button id="schedules-refresh" className="secondary" variant="outline">Cập nhật lịch</Button>
        </div>
        <p>Tìm bài mới, cập nhật bài đang theo dõi và tiếp tục các lượt còn thiếu comment trong giới hạn đã đặt. AI chỉ chạy khi bạn chủ động phân tích; tìm kiếm ngữ nghĩa có thể gọi embedding.</p>
        <p id="schedule-engine" className="hint" role="status">Đang kiểm tra bộ lập lịch…</p>
        <details>
          <summary>＋ Tạo / chỉnh lịch thu thập</summary>
          <form id="schedule-form">
            <div className="filters">
              <label>
                {"Tên lịch"}
                <Input id="schedule-name" required maxLength={120} placeholder="Ví dụ: Phản hồi FPT Internet" />
              </label>
              <label>
                {"Chế độ"}
                <select id="schedule-mode" className="metronic-native-select">
                  <option value="topic">Tìm bài theo chủ đề</option>
                  <option value="listing">Theo dõi danh sách / subreddit</option>
                </select>
              </label>
              <label>
                {"Nguồn theo dõi"}
                <select id="schedule-source" className="metronic-native-select" />
              </label>
              <label>
                {"Chủ đề / từ khóa"}
                <Input id="schedule-query" maxLength={250} required placeholder="Ví dụ: FPT Internet mất kết nối" />
              </label>
              <label>
                {"Thứ tự bài"}
                <select id="schedule-sort" className="metronic-native-select" />
              </label>
              <label>
                {"Thời gian bài đăng"}
                <select id="schedule-time" className="metronic-native-select" />
              </label>
              <label>
                {"Subreddit"}
                <Input id="schedule-community" disabled maxLength={32} placeholder="Ví dụ: aws" />
              </label>
              <label>
                {"Lặp lại sau"}
                <select id="schedule-interval" className="metronic-native-select" defaultValue="360">
                  <option value="60">Mỗi giờ</option>
                  <option value="120">Mỗi 2 giờ</option>
                  <option value="360">Mỗi 6 giờ</option>
                  <option value="720">Mỗi 12 giờ</option>
                  <option value="1440">Mỗi ngày</option>
                  <option value="10080">Mỗi tuần</option>
                </select>
              </label>
              <label>
                {"Tác vụ tối đa mỗi lượt"}
                <Input id="schedule-posts" type="number" min="1" max="10" required defaultValue="2" />
              </label>
              <label>
                {"Bình luận mới tối đa mỗi tác vụ"}
                <Input id="schedule-comments" type="number" min="1" max="200" required defaultValue="50" />
              </label>
              <label>
                {"Lượt tải mỗi tác vụ"}
                <Input id="schedule-requests" type="number" min="1" max="100" required defaultValue="30" />
              </label>
            </div>
            <p id="schedule-source-help" className="hint" />
            <div className="audience-actions">
              <Button id="schedule-save">Bật lịch thu thập</Button>
              <Button id="schedule-cancel-edit" type="button" className="secondary" hidden variant="outline">Hủy chỉnh sửa</Button>
            </div>
          </form>
        </details>
        <p className="hint">Lịch chạy khi server đang mở. Top/Hot là thứ hạng do nguồn cung cấp, chưa phải tốc độ tăng trưởng do BrandTracker đo. Job đã đưa vào hàng đợi không bị hủy khi tắt lịch.</p>
        <p id="schedule-status" role="status" />
        <div id="schedule-list" className="schedule-list" />
      </section></Card>
      <div className="source-grid">
        <Card asChild><section className="panel card">
          <div className="eyebrow">THU THẬP</div>
          <h2>Thu thập hội thoại</h2>
          <form id="crawl-form">
            <label>
              {"Nguồn thu thập"}
              <select id="crawl-source" className="metronic-native-select" defaultValue="auto">
                <option value="auto">Tự nhận diện từ URL</option>
                <option value="reddit-archive">Reddit · Arctic Shift archive</option>
                <option value="hackernews">Hacker News</option>
                <option value="youtube">YouTube · Comment công khai</option>
                <option value="tiktok">TikTok · Comment công khai</option>
                <option value="threads">Threads · Bài viết và reply</option>
                <option value="facebook">Facebook · Bài viết, bình luận và reply</option>
                <option value="reddit">Reddit · Live</option>
              </select>
            </label>
            <label>
              {"URL bài viết"}
              <Input id="url" type="url" placeholder="https://www.reddit.com/r/…/comments/…" required />
            </label>
            <label>
              {"Chủ đề nghiên cứu"}
              <Input id="topic" maxLength={250} placeholder="Để trống để phân loại bằng quy tắc" />
            </label>
            <div className="split">
              <label>
                {"Bình luận tối đa"}
                <Input id="max-comments" type="number" min="1" max="5000" defaultValue="500" />
              </label>
              <label>
                {"Lượt tải tối đa"}
                <Input id="max-requests" type="number" min="1" max="500" defaultValue="40" />
              </label>
            </div>
            <Button id="crawl-button">Thu thập hội thoại</Button>
          </form>
          <p id="crawl-help" className="hint" />
          <div id="run" />
        </section></Card>
        <Card asChild><section className="panel card">
          <div className="eyebrow">THU THẬP HÀNG LOẠT</div>
          <h2>Thu thập nhiều hội thoại</h2>
          <p>Trộn URL nhiều nền tảng, mỗi dòng một bài, tối đa 50 bài. Tự nhận diện nguồn; giới hạn bên trái áp dụng cho từng bài.</p>
          <label>
            {"Danh sách URL"}
            <Textarea id="batch-urls" rows={5} placeholder="https://www.reddit.com/comments/…/" />
          </label>
          <div id="crawl-import-tools" />
          <div className="audience-actions">
            <Button id="crawl-preview-button" type="button" className="secondary" variant="outline">Kiểm tra danh sách</Button>
            <Button id="batch-button">Đưa danh sách vào hàng đợi</Button>
          </div>
          <div id="crawl-url-preview" />
          <p id="batch-result" role="status" />
          <details>
            <summary>Lấy danh sách bài từ subreddit</summary>
            <label>
              {"Tên subreddit"}
              <Input id="discover-community" placeholder="Ví dụ: redditdev" />
            </label>
            <div className="split">
              <label>
                {"Sắp xếp"}
                <select id="discover-sort" className="metronic-native-select">
                  <option value="new">Mới nhất</option>
                  <option value="hot">Hot</option>
                  <option value="top">Top</option>
                </select>
              </label>
              <label>
                {"Khoảng thời gian"}
                <select id="discover-time" className="metronic-native-select">
                  <option value="day">Ngày</option>
                  <option value="week">Tuần</option>
                  <option value="month">Tháng</option>
                  <option value="all">Tất cả</option>
                </select>
              </label>
            </div>
            <Button id="discover-button" className="secondary" variant="outline">Lấy 25 bài</Button>
            <Button id="discover-next" className="secondary" disabled variant="outline">Trang tiếp</Button>
            <p id="discover-result" className="hint" />
          </details>
        </section></Card>
        <Card asChild><section className="panel card">
          <h2>Hàng đợi gần đây</h2>
          <Button id="refresh-runs" className="secondary" variant="outline">Cập nhật</Button>
          <div id="run-list" />
        </section></Card>
        <Card asChild><section className="panel card">
          <h2>Bắt đầu với demo</h2>
          <p>6 bình luận tự tạo, gồm reply ngắn, giải pháp, quan điểm khác và một parent bị thiếu.</p>
          <Button id="demo" className="secondary" variant="outline">Tạo dữ liệu mô phỏng</Button>
        </section></Card>
        <Card asChild><details className="panel card">
          <summary>Nhập JSON từ crawler gốc</summary>
          <p>Hỗ trợ NDJSON: mỗi dòng một object. Comment thiếu quan hệ sẽ giữ trạng thái thiếu ngữ cảnh.</p>
          <Input type="file" id="import-file" accept=".json,.jsonl,.ndjson" />
          <label className="check">
            <input id="rights" type="checkbox" />
            {"Tôi có quyền lưu và xử lý dữ liệu này."}
          </label>
          <Button id="import-preview" className="secondary" variant="outline">Kiểm tra file</Button>
          <Button id="import-save" className="secondary" variant="outline">Nhập dữ liệu</Button>
          <pre id="import-result" />
        </details></Card>
        <Card asChild><details className="panel card">
          <summary>Kết nối API</summary>
          <label>
            {"API key (nếu server yêu cầu)"}
            <Input id="api-key" type="password" autoComplete="off" />
          </label>
          <Button id="connect" className="secondary" variant="outline">Kết nối</Button>
          <p className="hint">Key chỉ giữ trong bộ nhớ của tab.</p>
        </details></Card>
      </div>
    </section>
  );
}

function Graph() {
  return (
    <section className="page-view" data-page="graph" hidden>
      <div className="page-heading">
        <div className="eyebrow">MẠNG PHÂN TÍCH HỘI THOẠI</div>
        <h1>Đồ thị bằng chứng</h1>
        <p id="graph-context">Chọn hội thoại để khám phá các nhánh thảo luận, tín hiệu và bằng chứng.</p>
      </div>
      <div id="graph-post-picker" />
      <Card asChild><section className="panel graph-canvas card">
        <div id="problem-graph" />
        <div id="graph-empty" className="empty">
          <span className="empty-icon">◉</span>
          <h2>Đồ thị bắt đầu từ một cuộc hội thoại</h2>
          <p>Mở một hội thoại để xem mạng bình luận và các lớp thông tin. Những phân tích đã có sẽ xuất hiện cùng bằng chứng.</p>
          <Button data-nav="conversations">Chọn hội thoại →</Button>
        </div>
      </section></Card>
      <p className="hint">Đường nối thể hiện liên hệ với trích dẫn, không phải quan hệ nhân quả đã được xác nhận.</p>
    </section>
  );
}

function Thread() {
  return (
    <Card asChild><section id="thread" className="panel thread page-view card" data-page="thread" hidden>
      <Button id="close-thread" className="secondary close" variant="outline">Đóng ×</Button>
      <div className="eyebrow">HỘI THOẠI &amp; NGỮ CẢNH</div>
      <h2 id="thread-title" />
      <div id="thread-loading-motion" />
      <div id="thread-body" />
      <p id="thread-coverage" />
      <Button type="button" data-nav="graph" className="secondary" variant="outline">Mở mạng phân tích ↗</Button>
      <Button id="export-thread" className="secondary" variant="outline">Tải hội thoại JSON</Button>
      <div id="metrics" className="metrics" />
      <section id="comment-quality" aria-live="polite" />
      <p className="comment-order">Bình luận nổi bật · Điểm cao trước trong từng nhánh</p>
      <div id="thread-comments" />
      <details className="thread-analysis">
        <summary>Phân tích &amp; đồ thị</summary>
        <section className="intelligence">
          <div className="eyebrow">PHÂN TÍCH CÓ DẪN CHỨNG</div>
          <h2>Vấn đề và bằng chứng</h2>
          <p id="ai-ready" className="hint" />
          <div className="analysis-controls">
            <label>
              {"Số nội dung tối đa"}
              <Input id="analysis-budget" type="number" min="1" max="100" defaultValue="20" />
            </label>
            <Button id="analyze-thread">Phân tích hội thoại</Button>
            <Button id="cancel-analysis" className="secondary" hidden variant="outline">Dừng phân tích</Button>
          </div>
          <p id="analysis-status" role="status" />
          <div id="analysis-metrics" className="metrics" />
          <div id="analysis-results" />
          <Button type="button" data-nav="graph" className="secondary" variant="outline">Xem đồ thị bằng chứng ↗</Button>
        </section>
      </details>
    </section></Card>
  );
}

function Research() {
  return (
    <section className="page-view" data-page="research" hidden />
  );
}

function Crm() {
  return (
    <section className="page-view crm-page" data-page="crm" id="crm-workspace" hidden />
  );
}

export function WorkspaceViews() {
  return <>
    <ContextNavigation />
    <StatusMessage />
    <ExploreHeading />
    <DiscoveryForm />
    <ExploreHome />
    <ProblemResults />
    <Conversations />
    <Audiences />
    <Sources />
    <Graph />
    <Thread />
    <Research />
    <Crm />
  </>;
}
