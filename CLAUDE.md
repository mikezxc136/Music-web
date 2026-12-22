# Học Đàn Hát — hướng dẫn cho Claude

Website bán khóa học thanh nhạc của thương hiệu **Học Đàn Hát — Piano & Thanh Nhạc**.
Đây là dự án thật, mục tiêu là vận hành được ở mức production. Chủ dự án làm việc bằng tiếng Việt.

## Trạng thái hiện tại

**Giai đoạn 1–2.** Trang chủ (`index.html`) đã theo thiết kế chốt ngày 2026-12-22. Backend Supabase đã chạy migration `0001`
và đã test kết nối từ trang GitHub Pages bằng publishable key (phân quyền đúng).

**Khu quản lý bản 1 đã code** (theo mockup trên canvas thiết kế): `dang-nhap.html` và thư mục
`quan-ly/` gồm Tổng quan, Khóa học (soạn bài: thêm / sửa / xóa / đổi thứ tự / nháp / học thử;
thông tin và giá; tạo khóa), Học viên (tiến độ từng bài, lọc, thêm học viên vào khóa bằng tay, thu hồi).
Cần migration `0003`; cấp khóa tay có ghi nhận cần `0005`.
Chưa có: tài liệu đính kèm, trang đơn hàng, quyền xem học viên cho giáo viên không phải admin.

**Phía học viên:** đăng ký (`dang-ky.html`), đăng nhập dùng chung (`dang-nhap.html`), quên mật khẩu
(`quen-mat-khau.html`), trang tài khoản (`tai-khoan.html`: khóa của tôi, tiến độ, sửa thông tin, đổi
mật khẩu, nút Học tiếp), trang học `hoc.html?bai=<id>` (xem video, danh sách bài, tự lưu tiến độ).
Chưa có: mua khóa. Trang chủ vẫn dùng nội dung soạn sẵn (`data.js`), chưa lấy từ database. Webhook
thanh toán chưa viết.

**Video (Mux) đã code, chờ chủ dự án cài đặt:** chạy migration `0004`, tạo khóa Mux, chạy
`scripts/trien-khai-video.sh` (xem `supabase/README.md`, mục Video bài giảng). Trước khi cài xong,
nút tải video báo "Máy chủ chưa có chức năng mux-upload".

- Repo: https://github.com/mikezxc136/Music-web (nhánh `main`)
- Hosting: GitHub Pages, kiểu "Deploy from a branch" (`main`, thư mục gốc). Push vào `main` là lên web.
- Không có bước build, không có `package.json`. HTML, CSS, JavaScript thuần.
- Backend: **Supabase** (Auth + Postgres + Row Level Security). Không có server riêng; trình duyệt
  gọi thẳng Supabase bằng publishable key. Chi tiết: `supabase/README.md`.

## Sản phẩm

- Ba nhóm khóa học: **Khóa cơ bản**, **Khóa nâng cao**, **Học theo bài hát** (mua lẻ từng bài).
- Hình thức học: video quay sẵn, mua một lần xem trọn đời.
- Ba loại tài khoản: **học viên**, **giáo viên**, **admin**.
- Giáo viên: **Thanh Vân**, dùng tài khoản admin. Liên hệ công khai trên web: 0985 506 205.
- Thanh toán: chuyển khoản QR, tự động xác nhận (SePay hoặc payOS — chưa chọn).

## Cấu trúc

```
NGON-NGU-THIET-KE.md     Chuẩn giao diện (màu, chữ, thành phần). Đọc trước khi sửa giao diện
index.html               Trang chủ: đầu trang + bài học thử, 3 thẻ khóa học, giáo viên, nội dung từng khóa,
                         bài hát, 3 bước, hỏi đáp, kêu gọi. Giữ id co-ban, nang-cao, bai-hat (trang khác trỏ tới)
assets/css/styles.css    Nền tảng chung (biến trong :root, nút, tab, header, footer) và trang chủ
assets/js/data.js        Bài hát (HDH_SONGS, HDH_GENRES) và mã bài học thử của trang chủ (HDH_TRIAL_LESSON)
assets/js/main.js        Menu điện thoại, nút học thử, tab nội dung khóa, lọc bài hát, thông báo "sắp ra mắt"
assets/js/config.js      Cấu hình công khai: supabaseUrl, supabaseAnonKey (được commit)
assets/js/api.js         Lớp gọi backend: window.HDH.api (đăng nhập, khóa học, đơn hàng, tiến độ)
                         và window.HDH.api.admin cho khu quản lý
assets/css/quan-ly.css   CSS của khu quản lý và trang đăng nhập (nạp sau styles.css)
assets/js/quan-ly.js     Dùng chung khu quản lý: window.HDH.ql (h() dựng phần tử, guard() kiểm tra
                         đăng nhập, friendly() đổi lỗi sang tiếng Việt, enrollmentStats() tính tiến độ)
assets/js/ql-*.js        Script từng trang quản lý: ql-tong-quan, ql-khoa-hoc, ql-hoc-vien
assets/js/dang-nhap.js   Đăng nhập dùng chung: admin / giáo viên → quan-ly/, học viên → tai-khoan.html.
                         ?next= chỉ nhận quan-ly/… (cho staff), tai-khoan.html, hoc.html?bai=<uuid>
assets/js/dang-ky.js, quen-mat-khau.js, tai-khoan.js   Script của các trang tương ứng
dang-nhap.html           Đăng nhập (mọi vai trò)
dang-ky.html             Đăng ký: luôn tạo tài khoản học viên. Không có trang đăng ký admin (cố ý)
quen-mat-khau.html       Bước 1 gửi link qua email; bước 2 (mở từ link, #type=recovery) đặt mật khẩu mới
tai-khoan.html           Trang của học viên sau khi đăng nhập
hoc.html                 Trang học ?bai=<mã bài>: video (hls.js khi trình duyệt cần), danh sách bài, lưu tiến độ
assets/js/hoc.js         Script trang học. Quyền xem do Edge Function mux-playback quyết định
quan-ly/                 index.html (Tổng quan), khoa-hoc.html (?khoa=slug), hoc-vien.html (?khoa=, ?tinh-trang=)
tests/                   Test bằng dữ liệu giả, không cần mạng (xem mục Chạy và kiểm tra)
supabase/migrations/     SQL schema + phân quyền. File đã chạy thì không sửa, thêm file mới
supabase/functions/      Edge Functions (Deno, TypeScript): mux-upload, mux-playback, mux-webhook;
                         _shared/http.ts (CORS, kết nối Supabase, gọi Mux), _shared/mux.js (ký token, chữ ký webhook)
supabase/README.md       Cách cài backend, bảng phân quyền, luồng thanh toán
assets/img/              Logo, favicon. Ảnh bài hát đặt ở assets/img/songs/. Hình vẽ sẵn ở assets/img/bia/
.env.example             Mẫu biến môi trường (được commit)
.env                     Giá trị thật (KHÔNG commit, đã nằm trong .gitignore)
.nojekyll                Bắt buộc giữ, để GitHub Pages phục vụ file nguyên trạng
scripts/kiem-tra-bi-mat.sh  Quét bí mật trước khi commit / push (bắt buộc, xem mục Git)
scripts/trien-khai-video.sh Chủ dự án chạy trên máy: nạp khóa Mux từ .env vào Edge Function Secrets + deploy
.githooks/pre-commit     Hook tự chạy script trên; bật bằng `git config core.hooksPath .githooks`
```

## Chạy và kiểm tra

```bash
python3 -m http.server 8080    # rồi mở http://localhost:8080
```

Trước khi báo xong một thay đổi giao diện, phải mở trang và kiểm tra ở hai bề rộng: **1440px**
(máy tính) và **390px** (điện thoại). Kiểm tra: không tràn ngang, menu điện thoại mở được, bộ lọc
bài hát chạy, console không có lỗi. Trang chủ có test tự động:

```bash
python3 tests/kiem-tra-trang-chu.py
```

Khu quản lý có test tự động, không cần Supabase:

```bash
python3 tests/kiem-tra-quan-ly.py     # cần: pip install playwright && python -m playwright install chromium
```

Script thay `api.js` bằng `tests/fake-api.js` (dữ liệu giả, email `@example.com`), chạy ở 1440px và
390px, chụp ảnh vào `tests/anh/`. Sửa khu quản lý thì chạy lại; thêm chức năng thì thêm hàm giả vào
`fake-api.js` (cùng tên, cùng kiểu trả về với `api.js`) và thêm bước kiểm tra.

Phần video:

```bash
python3 tests/kiem-tra-video.py      # ô tải video + trang học; cần ffmpeg và npm (tạo luồng HLS mẫu, lấy hls.js)
node tests/kiem-tra-mux.mjs          # ký token RS256 và chữ ký webhook (supabase/functions/_shared/mux.js)
deno run -A tests/kiem-tra-edge.ts   # 3 Edge Function với Supabase + Mux giả lập
deno check supabase/functions/*/index.ts
```

Không có Deno thì chạy qua npm: `npx -y deno ...`. Sửa Edge Function thì chạy lại hai lệnh deno.

## Backend (Supabase)

- Bảng: `profiles` (vai trò), `teacher_profiles`, `courses`, `lessons`, `lesson_videos`, `orders`,
  `enrollments`, `lesson_progress`, `payment_events`. Tất cả bật RLS.
- Mọi lời gọi backend từ giao diện đi qua `window.HDH.api` trong `assets/js/api.js`. Không gọi
  `supabase.from(...)` rải rác trong các trang; cần hàm mới thì thêm vào `api.js`.
- Trang nào dùng backend thì nạp theo thứ tự: supabase-js (CDN) → `config.js` → `api.js`.
- Tạo đơn chỉ qua RPC `create_order` (giá do database quyết định). Xác nhận thanh toán chỉ qua
  `confirm_order_payment`, chỉ service role gọi được. Lưu tiến độ qua `save_lesson_progress`.
- Đổi schema: viết file mới `supabase/migrations/000N_ten.sql`, kèm policy RLS cho bảng mới.
  Bảng mới không có RLS là lỗi nghiêm trọng. Chủ dự án tự chạy SQL trong Supabase SQL Editor.
- Shell của Claude không kết nối được tới Supabase (mạng bị chặn), nên không tự chạy migration.
  Chủ dự án chạy SQL trong SQL Editor. Thử SQL trên Postgres cục bộ với schema `auth` giả lập trước
  khi giao. Để kiểm tra đọc dữ liệu và phân quyền, chạy `fetch` bằng publishable key trong trình duyệt
  tích hợp, từ trang trên GitHub Pages. Chỉ đọc; không tạo tài khoản hay dữ liệu khi chưa được đồng ý.
- Migration `0003_quan_ly.sql`: bài học có `is_published` (bài mới mặc định nháp, khách và học viên
  không thấy bài nháp), RPC `reorder_lessons` (đổi thứ tự trong một giao dịch), `profiles.email`
  (đồng bộ từ tài khoản đăng nhập, không sửa tay qua API được), học viên vẫn học tiếp khóa đã ngừng bán.
- Tài khoản: ai đăng ký cũng là học viên. Admin / giáo viên được nâng quyền bởi admin khác (trang
  Học viên → Vai trò tài khoản) hoặc bằng SQL cho admin đầu tiên. Không bao giờ làm trang hay tham số
  cho phép tự chọn vai trò khi đăng ký.
- Email xác nhận / đặt lại mật khẩu: link trỏ về `tai-khoan.html` và `quen-mat-khau.html` trên chính
  website, nên các địa chỉ đó phải nằm trong Authentication → URL Configuration → Redirect URLs.
  Dịch vụ email mặc định của Supabase chỉ gửi cho thành viên team dự án và giới hạn rất thấp; trước
  khi mở cho học viên thật phải cấu hình SMTP riêng (xem `supabase/README.md`).
- Khu quản lý chỉ ẩn / hiện nút theo vai trò (`guard()` trong `quan-ly.js`). Quyền thật là RLS:
  đừng bao giờ dựa vào việc ẩn nút để chặn thao tác.
- **Edge Functions** (`supabase/functions/`) là nơi duy nhất được dùng khóa bí mật. Deploy với
  `--no-verify-jwt` (dự án dùng publishable key kiểu mới); mỗi hàm tự kiểm tra người gọi: lấy JWT
  từ header, gọi RPC bằng quyền của chính người đó (`clientAs(jwt)`), chỉ dùng `adminClient()` sau khi
  đã kiểm tra quyền. Từ trình duyệt gọi qua `invoke()` trong `api.js`; hàm trả lỗi `{ error, code }`
  bằng tiếng Việt, `friendly()` hiện nguyên văn (cờ `err.vi`). Origin được phép nằm trong secret
  `ALLOWED_ORIGINS`; đổi tên miền thì phải cập nhật.
- **Video (migration `0004`):** `lesson_videos` có `status` (`uploading` → `processing` → `ready` /
  `errored`), `upload_id`, `asset_id`, `playback_id`, `duration_seconds`. Chỉ `mux-webhook` (đã kiểm
  chữ ký) ghi `ready` và `playback_id`. Thay video: bản cũ vẫn phát tới khi bản mới `ready`, rồi webhook
  xóa asset cũ trên Mux. RPC `can_edit_lesson` (giáo viên của khóa + admin) dùng cho tải / gỡ video;
  `can_view_lesson` quyết định ai xem được (khách gọi được, để xem bài học thử).
- **Cấp khóa tay (migration `0005`):** phương án dự phòng khi học viên trả tiền ngoài hệ thống (chuyển
  khoản rồi xác nhận qua Zalo, tiền mặt, tặng). Chỉ qua RPC `admin_grant_course` / `admin_revoke_course`
  (chỉ admin); không còn policy insert / delete thẳng vào `enrollments`, và đã bỏ policy cho admin sửa
  `orders`. `enrollments` có `granted_by`, `grant_method` ('chuyen_khoan' | 'tien_mat' | 'mien_phi' |
  'khac'), `grant_amount_vnd`, `grant_note`; nhật ký ở `enrollment_events`. Cấp tay không bao giờ ghi
  đơn là `paid`; đơn đang chờ của học viên cho khóa đó chuyển `cancelled`. Giao diện: hộp "Thêm học viên
  vào khóa" trong `ql-hoc-vien.js` (thẻ `<dialog>` gốc). Học viên chưa có tài khoản thì gửi link
  `dang-ky.html?email=…` (trang đăng ký điền sẵn email); admin không tạo tài khoản hộ.
- Không có `playback_id` = bài chưa có video (kể cả khi đang xử lý). Giao diện dùng điều kiện này cho
  nhãn "Chưa có video" và cảnh báo ở Tổng quan.
- Đã biết: giáo viên (không phải admin) chưa đọc được hồ sơ và tiến độ học viên của khóa mình, vì
  `profiles` và `lesson_progress` chỉ cho chính chủ và admin đọc. Trang Học viên hiện chỉ dành cho
  admin. Khi bổ sung, thêm policy giới hạn đúng học viên của khóa đó và chỉ lộ họ tên (dùng view),
  không lộ email hay số điện thoại.

## Thiết kế — đã được chủ dự án chốt 2026-12-22, giữ nguyên

**Đọc `NGON-NGU-THIET-KE.md` trước khi làm hoặc sửa giao diện.** File đó là chuẩn về màu, chữ, bo góc,
khoảng cách, thành phần, hình ảnh và thứ tự khối. Không đổi bảng màu, font hay bố cục trang chủ nếu
không được yêu cầu. Tóm tắt:

- Tone vàng – be – nâu: nền `--sand` và `--ivory` xen kẽ, chữ `--ink`, một nút vàng `--accent` mỗi nhóm.
- Font **Be Vietnam Pro**, độ đậm 400 và 600. Bo góc: thẻ `--radius-card`, ô nhập `--radius-input`,
  nút `--radius-pill`. Không bóng đổ, không gradient, không emoji.
- Trang bán hàng (trang chủ, chi tiết khóa) dùng thẻ và hình. Trang làm việc (khu quản lý, tài khoản,
  trang học) đã dùng bộ màu, chữ và thanh menu ngang mới; phần nội dung còn chia bằng `.card`, sẽ
  chuyển dần sang nhóm bằng đường kẻ như mockup trên canvas thiết kế.
- Chưa có ảnh thật thì dùng hình vẽ sẵn trong `assets/img/bia/` (SVG phẳng, đúng bảng màu).
- Khối "Học viên nói gì" và câu hỏi hoàn tiền đang có thuộc tính `hidden`: chỉ mở khi có nội dung thật.

## Quy ước code

- **Luôn dùng biến màu** trong `:root`, không viết mã hex mới rải rác trong CSS.
- **Tái dùng class có sẵn** trước khi tạo mới: `.btn` (`.btn-accent` chính, `.btn-outline` phụ,
  `.btn-soft` tiện ích, `.btn-text`, `.btn-sm`, `.btn-block`), `.text-link`, `.tabs-line`, `.container`,
  `.section`, `.section-sm`, `.band-ivory`, `.band-butter`, `.on-wood`, `.split`, `.h2`, `.h3`, `.lead`, `.ticks`.
- CSS theo từng khối có chú thích tiêu đề; thêm khối mới ở cuối, trước phần `@media`.
- Responsive bằng flex-wrap và grid. Hai điểm ngắt: 900px và 640px.
- JavaScript thuần trong IIFE, không framework, không thư viện ngoài. Tạo phần tử bằng
  `createElement` + `textContent`, **không dùng `innerHTML`** với dữ liệu.
  Ngoại lệ duy nhất: **hls.js** trên trang học, vì Chrome / Firefox máy tính cần nó để phát HLS. Chỉ
  nạp khi cần (Safari / iPhone phát sẵn), từ jsDelivr, **khóa phiên bản và mã băm SRI** (`HLS_SRC`,
  `HLS_SRI` trong `hoc.js`). Nâng phiên bản thì tính lại SRI từ file trong gói npm; test
  `kiem-tra-video.py` tự kiểm tra mã băm khớp.
- Edge Functions viết TypeScript cho Deno (`npm:` import). Phần thuần mã hóa để ở `.js` dùng Web Crypto,
  để chạy được cả bằng Node khi test.
- Trang mới: copy phần `<head>`, header và footer từ `index.html` để giữ đồng nhất. Khi sửa header
  hoặc footer thì sửa ở mọi trang.
- Đường dẫn file luôn **tương đối** (`assets/...`, không có `/` ở đầu), vì trang chạy dưới
  `mikezxc136.github.io/Music-web/`.
- Toàn bộ nội dung hiển thị viết bằng **tiếng Việt có dấu**, `lang="vi"`. Tên file và id không dấu,
  viết thường, nối bằng gạch ngang (`khoa-co-ban`).
- Tiền: số nguyên VND, hiển thị bằng `toLocaleString('vi-VN') + ' đ'`.

## Khả năng truy cập — bắt buộc

- Dùng đúng thẻ: `<a href>` để điều hướng, `<button>` cho hành động, `<label>` cho ô nhập.
- Nút chỉ có icon phải có `aria-label`. SVG trang trí có `aria-hidden="true"`.
- Chữ đạt tương phản 4.5:1. Vùng bấm tối thiểu 44px.
- Giữ kiểu viền focus (`:focus-visible`) và link "Bỏ qua, tới nội dung chính".

## Nội dung và placeholder

Chỗ nào chưa có thông tin thật thì để trong ngoặc vuông viết hoa: `[GIÁ]`, `[SỐ BÀI]`,
`[TÊN BÀI HÁT]`, `[TÊN GIÁO VIÊN]`, `[SỐ ĐIỆN THOẠI / ZALO]`…

**Không bao giờ bịa** giá, số học viên, đánh giá, tên giáo viên, tên bài hát hay thông tin liên hệ.
Thiếu thì giữ placeholder và hỏi chủ dự án.

Nút chưa có chức năng thật (đăng nhập, đăng ký, mua khóa, học thử) mang thuộc tính
`data-soon="Tên tính năng"` để hiện thông báo "sắp ra mắt". Khi làm xong tính năng thì gỡ
thuộc tính này và trỏ `href` tới trang thật. Nút học thử mang `data-trial`: tự mở bài khi
`HDH_TRIAL_LESSON` trong `data.js` có mã bài, chưa có thì báo "sắp ra mắt".

## Bảo mật — không được vi phạm

- **Không commit `.env`**, không in giá trị trong `.env` ra log, không dán vào câu trả lời.
- `assets/js/config.js` chỉ được chứa **publishable key** (`sb_publishable_…`, hoặc anon key kiểu cũ `eyJ…`).
  **Secret key (`sb_secret_…`) chỉ nằm trong `.env`**; thấy nó trong file nào khác thì gỡ ra ngay và báo chủ dự án.
- **Không đưa bí mật vào HTML/JS phía trình duyệt.** Mọi thứ trong repo này và trên GitHub Pages
  đều công khai. Mật khẩu database, service role key, khóa API thanh toán chỉ được dùng ở server.
- Kiểm tra quyền (học viên / giáo viên / admin) phải thực hiện ở server hoặc bằng luật phân quyền
  của database. Ẩn nút ở giao diện không phải là phân quyền.
- Trạng thái "đã thanh toán" chỉ được ghi từ webhook đã xác thực chữ ký, không bao giờ từ trình duyệt.
- Video trả phí phải phát qua link có ký và hết hạn, không để link file công khai. Video tạo với
  `playback_policies: ['signed']`; token do `mux-playback` ký, hạn tối thiểu 6 giờ.
- Khóa Mux (`MUX_TOKEN_SECRET`, `MUX_SIGNING_KEY_PRIVATE`, `MUX_WEBHOOK_SECRET`) chỉ nằm trong Supabase
  Edge Function Secrets và `.env` trên máy chủ dự án. Không yêu cầu chủ dự án dán khóa vào chat.

## Git và kiểm tra trước khi push — bắt buộc

Repo là **public**: thứ gì đã push coi như ai cũng đọc được, kể cả khi xóa ở commit sau
(lịch sử git vẫn giữ lại).

- Chỉ commit và push khi chủ dự án yêu cầu. Push vào `main` là lên web ngay.
- Commit bằng tiếng Việt, ngắn gọn, nói rõ thay đổi gì. Ví dụ: `Thêm trang đăng nhập`.
- Sau khi clone, bật hook một lần: `git config core.hooksPath .githooks`. Hook chạy
  `scripts/kiem-tra-bi-mat.sh` trước mỗi commit và chặn commit nếu phát hiện bí mật.

Trước **mỗi** lần commit và push, làm đủ các bước sau:

1. `bash scripts/kiem-tra-bi-mat.sh` phải báo sạch. Không tắt hook, không dùng `--no-verify`.
   Script báo nhầm thì sửa nội dung cho hết khớp mẫu (ví dụ bỏ chuỗi kết nối mẫu), không nới script.
2. Đọc `git status` và `git diff --cached --stat`, xem từng file sẽ đẩy lên. Không được có `.env`,
   file sao lưu database, file xuất danh sách học viên hay đơn hàng (`.csv`, `.xlsx`).
3. `assets/js/config.js` chỉ chứa `supabaseUrl` và publishable key (`sb_publishable_…`).
4. Không đưa dữ liệu thật của học viên (họ tên, email, số điện thoại, đơn hàng, ảnh chụp khu quản lý
   có dữ liệu thật) vào code, file SQL seed, tài liệu hay commit message. Dữ liệu minh họa dùng tên
   giả và email `@example.com`.
5. Không ghi đường dẫn máy cá nhân, email cá nhân hay thông tin tài khoản của chủ dự án vào repo.
   Thông tin liên hệ đã công khai trên web (tên cô Thanh Vân, số 0985 506 205) thì được.
6. Có gì đáng ngờ: dừng lại, không push, báo chủ dự án.

Nếu lỡ push một bí mật: **đổi khóa ngay** trong Supabase (Project Settings → API Keys) hoặc dịch vụ
tương ứng, rồi mới gỡ khỏi code. Chỉ xóa ở commit sau là không đủ.

## Lộ trình

1. **Web tĩnh (đang làm):** trang chủ ✔, đăng nhập ✔, đăng ký ✔, khu quản lý bản 1 ✔, tài khoản
   học viên ✔, trang học ✔. Tiếp theo: trang chi tiết từng khóa, trang mua khóa. Bổ sung hình ảnh thật
   và chỉnh lại header, footer theo yêu cầu chủ dự án.
2. **Backend:** schema + phân quyền ✔, kết nối ✔, khu quản lý dùng thật ✔. Tiếp theo: trang chủ
   lấy khóa học và bài hát từ database thay cho `data.js`; trang đơn hàng cho admin.
3. **Thanh toán QR:** tạo mã QR theo đơn, webhook xác nhận, tự mở khóa học.
4. **Video:** Mux (phát có ký) + Edge Functions + trang học + lưu tiến độ ✔ (đã code, đã test với
   dữ liệu giả). Tiếp theo: chủ dự án cài đặt Mux và deploy, thử với video thật; tài liệu đính kèm.
5. **Production:** tên miền riêng, hosting chính thức, sao lưu, theo dõi lỗi.

## Việc còn mở — hỏi chủ dự án, đừng tự quyết

- Nhà cung cấp QR: SePay hay payOS.
- Nơi lưu video: **đã chọn Mux** cho mọi bài (kể cả bài học thử). Phương án nhúng Google Drive cho
  bài học thử đã bàn nhưng không dùng; đổi thì hỏi chủ dự án.
- Hosting production và tên miền.
- Cấp khóa tay: có cho giáo viên (không phải admin) cấp khóa của mình không; có cho admin tạo tài khoản
  hộ học viên (cần Edge Function dùng secret key, và cách gửi mật khẩu tạm) không. Hiện: chỉ admin cấp,
  học viên tự đăng ký.
- Khi nào chuyển sang framework có build. Hiện giữ HTML thuần cho tới khi backend được chốt;
  không tự ý thêm framework, bundler hay thư viện.

## Cách làm việc với chủ dự án

- Trả lời bằng tiếng Việt, ngắn gọn, nói kết quả trước.
- Giao diện mới: đưa bản xem trước để duyệt rồi mới làm rộng ra.
- Thay đổi khó đảo ngược (cấu trúc database, đổi công nghệ, xóa dữ liệu, thanh toán) phải hỏi trước.
