# GitNexus Engineering Plan — Phòng lab đồ thị nâng cao

> Nghiệm chứng tại `3841b0978ab2ce8627acc0846e3fe8b225b7cbaa`, index hiện hành và runner schema4. Evidence provenance schema2 gắn trong §11.

## 1. Mục tiêu

Nâng trải nghiệm điều tra dữ liệu với tìm kiếm nút, điều hướng lịch sử lựa chọn, nhãn dễ đọc và chuyển động 3D ổn định. Bản đầu ưu tiên các thao tác dùng thường xuyên trong phòng lab thương hiệu.

## 2. Hành vi hiện tại

[verified] `renderEvidenceGraph` nối GraphLens, Lab, labels theo brand và GraphRenderer. `GraphMotion3D.create.update` gọi `graphData` và warmup khi mỗi lần draw, bao gồm thay màu metadata. `select` làm các nút khác chuyển xám. Tooltip dùng text-safe DOM. Camera transition180ms và overlay halo cập nhật qua tick/control.

[verified] Drawer thống kê, chọn bài, inspector, Lab và bộ lọc hiện hữu đã có owner lifecycle. `GraphWorkspace` có search trong bộ lọc, còn lối tìm nút và focus nhanh trên canvas chưa có command bar.

## 3. Kiến trúc liên quan

Dùng frontend vanilla và vendor self-hosted `3d-force-graph@1.80.2`. View mới nhận callbacks. Controller quản lý tập nhìn thấy và lịch sử trong phiên. Renderer quản lý camera, tọa độ, nhãn và tài nguyên WebGL. Hợp đồng dữ liệu/quyền được tái sử dụng từ projection hiện tại.

## 4. Kết quả GitNexus và khảo sát UI

[graph] `impact(renderEvidenceGraph)` trả CRITICAL,3 caller trực tiếp và10 luồng. Các caller mở từ hội thoại/live/search được đối chiếu source. `impact(create, graph-motion-3d.js)` trả CRITICAL,12 caller và19 luồng với giới hạn receiver resolution. Phần lớn cạnh cùng tên được rà qua adapter/callback và tests.

[verified] GitNexus upstream pin `a3eb34b27c99fa21a3448691e0d93eb3d4325852` có focus node, lựa chọn đồng bộ inspector, force/tree/circles, highlight và pause. Tham khảo panel tham chiếu nhiều mục, thanh công cụ và mức độ rõ của trạng thái. BrandTracker triển khai mã nguyên bản trên engine đang dùng. [GraphCanvas](https://github.com/abhigyanpatwari/GitNexus/blob/a3eb34b27c99fa21a3448691e0d93eb3d4325852/gitnexus-web/src/components/GraphCanvas.tsx). [References panel](https://github.com/abhigyanpatwari/GitNexus/blob/main/gitnexus-web/src/components/CodeReferencesPanel.tsx). [Upstream license](https://github.com/abhigyanpatwari/GitNexus/blob/a3eb34b27c99fa21a3448691e0d93eb3d4325852/LICENSE).

## 5. PDG ở mức statement

[graph] Control slice của3D xác nhận guard hidden/paused/reduced/disposed. Data-flow `selectedId` trả0 cạnh, nên điều hướng được kiểm chứng bằng source và browser. [verified] `update` trước đây tạo lại node từ tọa độ cũ nhưng bỏ velocity và gọi lại graphData ngay cả khi cùng topology. Presentation-only update cần refresh style trong scene đang có.

## 6. Thay đổi đề xuất

- Thanh điều tra mới có tìm nút trong tập đang hiển thị, tối đa8 kết quả, loại nút, lịch sử trước/sau, tiêu điểm, fit và trạng thái chuyển động.
- Search là điều hướng cục bộ. Chọn kết quả đồng bộ inspector và camera. Lịch sử tối đa40 ID, bỏ qua ID đã bị lọc, xóa khi dataset thay.
- 3D giữ object/tọa độ và velocity của nút còn lại. Cùng topology chỉ đổi presentation. Nút được chọn và lân cận trực tiếp giữ màu nhận diện, đường liên quan nổi rõ.
- Nhãn projection DOM tối đa8, ưu tiên điểm chọn rồi lân cận và vài điểm quan trọng. Nội dung dùng textContent, vị trí theo camera, nhãn ẩn nếu ra ngoài vùng nhìn. Overlay có ngữ nghĩa nhận diện, engine tự dừng theo vòng đời.
- Chuyển động camera ngắn, phản hồi thao tác rõ và hủy được bởi tương tác mới. Reduced motion tức thời, pause đóng băng mô phỏng, tab ẩn dừng vòng lặp. CSS chrome dùng semantic tokens, focus và mobile390px.

## 7. Trình tự triển khai

1. Commit kế hoạch và giao Gemini12 task view/CSS cho thanh điều tra và chrome. Codex làm controller search/history. Kiểm thử chọn nút, filter và dispose qua entrypoint graph.
2. Nâng3D scene update, highlight và labels. Chạy test đối chứng presentation update khi paused, retained nodes và label safety. Giữ fallback2D hiện hữu.
3. Tích hợp và QC visual, keyboard, reduced motion, 390/1280/1600px, sơ đồ lớn có giới hạn. Chạy hồi quy labels/review/pins/AI/Admin và full test suite.
4. Backup SQL, build Docker API, smoke đọc dữ liệu thật, so counts trước/sau. Commit từng lô, kiểm tra diff/index rồi push main.

## 8. Kiểm thử

Các tests cụ thể và lệnh nằm trong §11. Dùng fixture tự tạo cho graph/AI. Browser kiểm tra bounding boxes, DOM safe text, lựa chọn và source coordinates. Test3D cần WebGL thực qua software Chromium. Thêm ca đối chứng để phân biệt cảnh presentation-only bị restart.

## 9. Rủi ro và tác động

CRITICAL ở renderer và3D create yêu cầu source caller review, impact trước sửa và gate trước commit. Camera tween/overlay phải giải phóng cùng scene. Dữ liệu50/160 giới hạn và trạng thái context được giữ qua GraphLens. Chuyển độ phân giải/theme cần hồi quy vì native control/canvas có lifecycle riêng.

## 10. File dự kiến

Các file sửa và tạo được liệt kê trong §11. Backend nghiệp vụ dùng các endpoint hiện hành. CSS mới scope vào workbench/graph.

## 11. Implementation context

```json
{
  "implementation_context": {
    "task_summary": "Premium graph workbench release 1 with professional navigation and stable 3D motion",
    "acceptance_criteria": [
      "Bounded local node search and keyboard selection history",
      "3D labels and actual selected neighbors highlighted",
      "Presentation updates preserve coordinates and pause state",
      "Reduced motion, hidden routes, fallback and disposal pass",
      "Existing review, exact selection, labels and Admin flows pass"
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "3841b0978ab2ce8627acc0846e3fe8b225b7cbaa",
      "generated_plan_path": "docs/plans/2026-11-08-gitnexus-plan-premium-graph-lab.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "0a9c85780067d9afcd0764f307b60891e3cee927ee11eaeb5ec7826d10fd82cd"
      },
      "cited_path_manifest": [
        {
          "path": "frontend/public/analysis-graph.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b94c9fbe848ff6293a547756630fe70266359b4af09040b32370bcf711e5a9f6",
          "index_digest": "sha256:b94c9fbe848ff6293a547756630fe70266359b4af09040b32370bcf711e5a9f6",
          "worktree_digest": "sha256:b94c9fbe848ff6293a547756630fe70266359b4af09040b32370bcf711e5a9f6",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-data-lab.css",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:9e897d23727f4ff35e428c7bc2a82369b214da0270319ecb202f0c726d5ce047",
          "index_digest": "sha256:9e897d23727f4ff35e428c7bc2a82369b214da0270319ecb202f0c726d5ce047",
          "worktree_digest": "sha256:9e897d23727f4ff35e428c7bc2a82369b214da0270319ecb202f0c726d5ce047",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-motion-3d.css",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:aecae67d64571bfae4e2a42de81ea3a7f82276dbaac208dfe803e61ab5a3e65e",
          "index_digest": "sha256:aecae67d64571bfae4e2a42de81ea3a7f82276dbaac208dfe803e61ab5a3e65e",
          "worktree_digest": "sha256:aecae67d64571bfae4e2a42de81ea3a7f82276dbaac208dfe803e61ab5a3e65e",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-motion-3d.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:60797aced33f3854a04df397525259a12ea13a2b26f4b1194a0d8b526db3be6c",
          "index_digest": "sha256:60797aced33f3854a04df397525259a12ea13a2b26f4b1194a0d8b526db3be6c",
          "worktree_digest": "sha256:60797aced33f3854a04df397525259a12ea13a2b26f4b1194a0d8b526db3be6c",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-motion.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
          "index_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
          "worktree_digest": "sha256:d3bb5a4e8b3e2a83742d8b751270b6e07b5acf251cec169cb8194064b4a8e1aa",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-renderer.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7e16a9f8fed2d69021ac2c1ad636920f7d88e998406672db21760751028fc130",
          "index_digest": "sha256:7e16a9f8fed2d69021ac2c1ad636920f7d88e998406672db21760751028fc130",
          "worktree_digest": "sha256:7e16a9f8fed2d69021ac2c1ad636920f7d88e998406672db21760751028fc130",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/public/graph-workspace-ux.js",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d772fb96b60d48ca7428306c0f4b946ef339602f6220d76a80688b575d905a1b",
          "index_digest": "sha256:d772fb96b60d48ca7428306c0f4b946ef339602f6220d76a80688b575d905a1b",
          "worktree_digest": "sha256:d772fb96b60d48ca7428306c0f4b946ef339602f6220d76a80688b575d905a1b",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/tests/graph-3d-ui.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:ccb3eacb0e2a52e80721129e37d57c3750ac662020ae7371cceb86b77178ef8e",
          "index_digest": "sha256:ccb3eacb0e2a52e80721129e37d57c3750ac662020ae7371cceb86b77178ef8e",
          "worktree_digest": "sha256:ccb3eacb0e2a52e80721129e37d57c3750ac662020ae7371cceb86b77178ef8e",
          "untracked_digest": "absent"
        },
        {
          "path": "frontend/tests/graph-data-lab-ui.cjs",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:fa1d60aaa597fe32f0581f9e7bd3f3e0806b59d3f928ad60e0eec6b219b262fb",
          "index_digest": "sha256:fa1d60aaa597fe32f0581f9e7bd3f3e0806b59d3f928ad60e0eec6b219b262fb",
          "worktree_digest": "sha256:fa1d60aaa597fe32f0581f9e7bd3f3e0806b59d3f928ad60e0eec6b219b262fb",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "renderEvidenceGraph",
        "file": "frontend/public/analysis-graph.js",
        "lines": "8-165",
        "role": "integration and graph lifecycle"
      },
      {
        "symbol": "create",
        "file": "frontend/public/graph-motion-3d.js",
        "lines": "3-76",
        "role": "3D motion and rendering"
      }
    ],
    "related_symbols": [
      {
        "symbol": "GraphWorkspace.mount",
        "relationship": "called by renderer",
        "relevance": "native inspector and drawers"
      },
      {
        "symbol": "GraphRenderer.create",
        "relationship": "creates 2D/3D adapter",
        "relevance": "fallback and camera forwarding"
      }
    ],
    "execution_path": [
      "open existing projection",
      "mount local workbench controls",
      "search/select actual visible node",
      "camera focuses with reduced-motion policy",
      "filter updates preserve retained positions",
      "dispose listeners and graphics on replacement"
    ],
    "pdg_constraints": [
      {
        "description": "hidden/paused/reduced/disposed guards control renderer activity",
        "affected_statements": [
          "frontend/public/graph-motion-3d.js:23",
          "frontend/public/graph-motion-3d.js:30",
          "frontend/public/graph-motion-3d.js:74"
        ],
        "implementation_consequence": "all new overlays and camera frames honor lifecycle guards"
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "pure DOM view with callback controller",
        "example_location": "frontend/public/graph-review-controller.js",
        "usage_guidance": "Gemini creates view; Codex owns state and graph interaction"
      }
    ],
    "files_to_modify": [
      {
        "file": "frontend/public/analysis-graph.js",
        "symbols": [
          "renderEvidenceGraph"
        ],
        "intended_change": "mount workbench, route selection and motion state, dispose"
      },
      {
        "file": "frontend/public/graph-motion-3d.js",
        "symbols": [
          "create"
        ],
        "intended_change": "preserve scene coordinates, selection neighborhood and projected labels"
      },
      {
        "file": "frontend/public/graph-motion-3d.css",
        "symbols": [],
        "intended_change": "bounded labels and motion styling"
      },
      {
        "file": "frontend/public/index.html",
        "symbols": [],
        "intended_change": "load scoped workbench scripts and CSS"
      },
      {
        "file": "frontend/public/graph-workbench-view.js",
        "symbols": [],
        "intended_change": "new Gemini pure DOM command and navigation bar"
      },
      {
        "file": "frontend/public/graph-workbench-view.css",
        "symbols": [],
        "intended_change": "new scoped chrome and responsive layout"
      },
      {
        "file": "frontend/public/graph-workbench.js",
        "symbols": [],
        "intended_change": "new bounded search/history lifecycle controller"
      }
    ],
    "tests": [
      {
        "file": "frontend/tests/graph-workbench-ui.cjs",
        "scenarios": [
          "keyboard search, history and missing filtered node",
          "XSS text and empty/limited results",
          "theme/mobile/zoom and input shortcut exclusion",
          "no writes or provider calls from navigation"
        ]
      },
      {
        "file": "frontend/tests/graph-3d-premium-ui.cjs",
        "scenarios": [
          "coordinate preservation for presentation-only updates",
          "selection-neighbor labels bounded to8",
          "pause/reduced/hidden and update/dispose",
          "2D fallback regression"
        ]
      }
    ],
    "verification_commands": [
      "node --test frontend/tests/*.test.cjs",
      "node frontend/tests/graph-workbench-ui.cjs",
      "node frontend/tests/graph-3d-ui.cjs",
      "node frontend/tests/graph-3d-premium-ui.cjs",
      "./scripts/dev.sh test"
    ],
    "risks": [
      "renderEvidenceGraph CRITICAL direct3 processes10",
      "3D create CRITICAL direct12 processes19, dynamic receiver limits",
      "Canvas space and overlays on mobile",
      "WebGL scene lifetime and camera cancellation"
    ],
    "assumptions": [
      "Existing vendor exposes graph2ScreenCoords, cameraPosition, incremental graphData and color accessors; verify on pinned local runtime",
      "Browser test Chromium supports software WebGL; verify fixture"
    ],
    "open_questions": [],
    "avoid": [
      "No upstream application source in runtime",
      "No changes to review/quota/ownership contracts",
      "No per-frame network or AI calls",
      "No customer text or pins in persistent browser storage",
      "No generated plan mutation"
    ]
  }
}
```

## 12. Giả định và roadmap tiếp theo

[assumed] Pinned renderer hỗ trợ các accessor dùng trong engine mới, được kiểm chứng trên WebGL test trước tích hợp.

Đợt tiếp theo hướng tới docking Explorer–inspector–AI co giãn, đối chiếu nhiều thẻ nguồn, lịch sử điều tra lưu server và timeline theo snapshot quan sát. Thiết kế timeline cần phân biệt thời gian bài đăng, thời gian thu thập và thay đổi counter. Các mục này sẽ có kế hoạch API/quyền riêng sau nghiệm thu bản đầu.

## 13. Definition of Done

Search/history/camera dùng được qua graph entrypoint, source text an toàn, nhãn/hop đúng dữ liệu hiện hữu. Presentation update giữ vị trí, selected context và pause. Reduced/hidden/dispose/fallback đạt. Gemini receipt và QC ghi rõ phạm vi. Full test và local Docker đạt, commits đã push. Roadmap docking/timeline được ghi là phần tiếp theo.
