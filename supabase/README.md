# Backend — Supabase

Backend của Học Đàn Hát chạy hoàn toàn trên Supabase: đăng nhập (Auth), database Postgres
và phân quyền bằng Row Level Security. Website tĩnh trên GitHub Pages gọi thẳng Supabase
bằng **publishable key** (`sb_publishable_…`); không có server riêng.

## Cài đặt lần đầu

1. Mở Supabase Dashboard → **SQL Editor**.
2. Dán toàn bộ `migrations/0001_init.sql` → Run.
3. Dán toàn bộ `migrations/0002_seed_courses.sql` → Run.
4. Dán toàn bộ `migrations/0003_quan_ly.sql` → Run (cần cho khu quản lý).
   Rồi `migrations/0004_video_mux.sql` → Run (cần cho video, xem mục Video bài giảng).
   Rồi `migrations/0005_cap_khoa_thu_cong.sql` → Run (cấp khóa tay có ghi nhận, xem mục bên dưới).
5. Vào **Project Settings → API Keys**, copy **Publishable key** (`sb_publishable_…`) dán vào
   `assets/js/config.js` (mục `supabaseAnonKey`). Khóa này được phép công khai.
   **Không bao giờ** dán secret key (`sb_secret_…`) vào đó.
6. Vào **Authentication → URL Configuration**, đặt Site URL là địa chỉ website
   (ví dụ `https://mikezxc136.github.io/Music-web/`).

Không chạy lại `0001_init.sql` lần thứ hai (sẽ báo lỗi "already exists"). `0003`, `0004`, `0005` chạy
lại không sao. Thay đổi schema về sau viết thành file mới `0006_...sql`, không sửa file cũ.

## Đăng nhập, đăng ký và email

Các trang `dang-ky.html`, `quen-mat-khau.html` gửi email có link quay về website. Cần cấu hình:

1. **Authentication → URL Configuration**
   - Site URL: `https://mikezxc136.github.io/Music-web/`
   - Redirect URLs: thêm `https://mikezxc136.github.io/Music-web/**` (và `http://localhost:8080/**`
     nếu thử trên máy). Thiếu bước này, link trong email sẽ trỏ sai trang.
2. **Gửi email (SMTP).** Dịch vụ email mặc định của Supabase chỉ gửi tới email của thành viên team
   dự án, số lượng mỗi giờ rất ít, và không dành cho chạy thật. Trước khi mở cho học viên thật:
   **Authentication → Emails → SMTP Settings**, bật Custom SMTP với một dịch vụ gửi email
   (Resend, Brevo, Mailtrap…), rồi nâng giới hạn ở **Authentication → Rate Limits**.
3. **Thử nghiệm khi chưa có SMTP:** có thể tạm tắt **Confirm email** (Authentication → Sign In /
   Providers → Email). Khi tắt, đăng ký xong là vào thẳng trang tài khoản. Nhớ bật lại trước khi
   mở cho học viên thật, nếu không ai cũng đăng ký được bằng email của người khác.
4. Nên dịch mẫu email sang tiếng Việt ở **Authentication → Emails → Templates**.

## Tạo tài khoản admin và giáo viên

Ai đăng ký cũng là **học viên**. Tạo tài khoản cho giáo viên / admin:

1. **Authentication → Users → Add user → Create new user**: nhập email, mật khẩu, tích
   **Auto Confirm User**.
2. Nâng quyền bằng SQL Editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'email-cua-ban@example.com');

update public.profiles set role = 'teacher'
where id = (select id from auth.users where email = 'email-giao-vien@example.com');
```

Đăng nhập tại `dang-nhap.html` trên website; tài khoản admin / giáo viên được chuyển vào `quan-ly/`.
Khi đã có một admin, các tài khoản khác đổi vai trò được ở `quan-ly/hoc-vien.html` (chọn người →
Vai trò tài khoản). Không có trang đăng ký admin: mọi người đăng ký đều là học viên.

## Mở bán một khóa

```sql
update public.courses set price_vnd = 990000, status = 'published' where slug = 'khoa-co-ban';
```

(Số tiền trên chỉ là ví dụ cú pháp.) Khóa chưa có giá không mở bán được.

## Ai được làm gì

| | Khách | Học viên | Giáo viên | Admin |
|---|---|---|---|---|
| Xem khóa đang mở bán, danh sách bài học | ✔ | ✔ | ✔ | ✔ |
| Xem video bài học thử | ✔ | ✔ | ✔ | ✔ |
| Xem video khóa đã mua | | ✔ | | ✔ |
| Tạo đơn hàng (`create_order`) | | ✔ | ✔ | ✔ |
| Sửa bài học, video của khóa mình dạy | | | ✔ | ✔ |
| Xem danh sách học viên của khóa mình dạy | | | ✔ | ✔ |
| Tạo khóa, đặt giá, mở bán | | | | ✔ |
| Xem mọi đơn hàng, cấp/thu hồi quyền học (có ghi nhận), đổi vai trò | | | | ✔ |

Không ai (kể cả admin từ trình duyệt) tự đánh dấu "đã thanh toán" được. Việc đó chỉ xảy ra qua
hàm `confirm_order_payment`, chỉ service role gọi được.

## Luồng thanh toán

1. Học viên bấm mua → frontend gọi `create_order(course_id)` → nhận `code` (ví dụ `HDH7K2M9QXA`)
   và `amount_vnd`. Giá do database quyết định.
2. Frontend hiện mã QR chuyển khoản với nội dung = `code`, số tiền = `amount_vnd`.
3. Ngân hàng báo có tiền → nhà cung cấp (SePay / payOS) gọi webhook.
4. Webhook (Supabase Edge Function, **chưa viết** — chờ chọn nhà cung cấp) xác thực chữ ký rồi gọi
   `confirm_order_payment(code, số tiền, provider, mã giao dịch, payload)` bằng service role key.
5. Hàm đánh dấu đơn `paid` và ghi danh học viên. Gọi lặp không ghi nhận hai lần.
   Mọi lần gọi được lưu ở bảng `payment_events` để đối soát.

## Cấp khóa thủ công (phương án dự phòng)

Dùng khi học viên đã trả tiền ngoài hệ thống: chuyển khoản rồi xác nhận với giáo viên qua Zalo,
đóng tiền mặt, hoặc được tặng khóa. Cũng là cách bán khóa trong lúc thanh toán QR tự động chưa chạy.

1. Học viên tự tạo tài khoản ở `dang-ky.html`. Nếu chưa có, trong hộp "Thêm học viên vào khóa"
   gõ email của họ, bấm **Sao chép link**, gửi qua Zalo (link điền sẵn email).
2. Admin vào **Khu quản lý → Học viên → Thêm học viên vào khóa** (hoặc chọn học viên → Thêm vào khóa
   học), tìm theo email / số điện thoại / tên, chọn khóa, hình thức (chuyển khoản, tiền mặt, miễn phí /
   tặng, khác), số tiền đã nhận và ghi chú → **Cấp khóa**. Học viên vào học được ngay.
3. Cấp nhầm: chọn học viên → **Thu hồi khóa** (bấm hai lần). Tiến độ học vẫn được giữ nếu cấp lại.

Database (migration 0005) lưu ai cấp, hình thức, số tiền, ghi chú vào `enrollments`, và mỗi lần cấp /
thu hồi vào bảng `enrollment_events` (chỉ admin đọc). Cấp tay **không** đánh dấu đơn nào là "đã thanh
toán" (chỉ webhook làm được); đơn đang chờ của học viên cho khóa đó bị hủy để họ không chuyển khoản lần
nữa. Chỉ tài khoản quản trị cấp được; giáo viên không phải admin thì chưa.

## Video bài giảng (Mux)

Video lưu ở **Mux**, chế độ phát có ký (signed): chỉ ai có token do máy chủ cấp mới xem được,
token hết hạn sau vài giờ. Không có link file công khai.

```
Giáo viên chọn file ──► mux-upload (kiểm tra quyền, xin Mux địa chỉ tải lên)
        │                        └─► lesson_videos.status = 'uploading'
        └── trình duyệt gửi file thẳng lên Mux
Mux xử lý xong ──► mux-webhook (kiểm tra chữ ký) ──► status 'ready', lưu playback_id, thời lượng
Học viên mở hoc.html ──► mux-playback (can_view_lesson) ──► link .m3u8 có token, hạn ≥ 6 giờ
```

Ba Edge Function nằm ở `functions/`: `mux-upload` (giáo viên của khóa và admin: tạo phiên tải lên,
gỡ video), `mux-playback` (ai được xem thì cấp link, kể cả khách với bài học thử), `mux-webhook`
(chỉ nhận yêu cầu có chữ ký của Mux). Phần mã hóa dùng chung ở `functions/_shared/`.

### Cài đặt lần đầu

1. **Database:** chạy `migrations/0004_video_mux.sql` trong SQL Editor.
2. **Tài khoản Mux:** đăng ký ở dashboard.mux.com. Gói Free giữ được tối đa 10 video; nhiều hơn thì
   thêm thẻ (trả theo dùng: lưu trữ và phút xem, có hạn mức miễn phí hằng tháng).
3. **Access Token:** Settings → Access Tokens → Generate new token, môi trường Production, quyền
   **Mux Video: Read + Write**. Ghi Token ID và Token Secret vào `.env` (`MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`).
4. **Signing Key:** Settings → Signing Keys → Generate new key (Video). Ghi Key ID và Base64 private
   key vào `.env` (`MUX_SIGNING_KEY_ID`, `MUX_SIGNING_KEY_PRIVATE`, dán nguyên một dòng).
5. **Webhook:** Settings → Webhooks → chọn môi trường Production → Create new webhook, URL:
   `https://umdvbwcyumpoxqostshf.supabase.co/functions/v1/mux-webhook`. Ghi Signing Secret vào
   `.env` (`MUX_WEBHOOK_SECRET`). Tạo trước khi deploy được, vì URL cố định.
6. **Deploy** (trên máy có Node.js, từ thư mục gốc repo):

   ```bash
   npx supabase@3.6.0 login             # một lần, mở trình duyệt để đăng nhập Supabase
   bash scripts/trien-khai-video.sh     # nạp khóa vào Edge Function Secrets + deploy 3 function
   ```

   CLI hỏi xác nhận (y/N) trước mỗi thay đổi. Không dùng CLI được thì làm tay: Dashboard →
   Edge Functions → Secrets, thêm 6 biến (`MUX_*` và `ALLOWED_ORIGINS`, xem `.env.example`).
7. **Thử:** đăng nhập admin → Khóa học → chọn bài → Tải video lên. Thanh tiến độ chạy tới 100%, rồi
   "Mux đang xử lý video", 1–5 phút sau thành "Video đã sẵn sàng". Bấm Xem thử.

Sau khi đã nạp vào Supabase, có thể xóa các dòng `MUX_*` khỏi `.env` trên máy. Muốn đổi khóa thì
tạo khóa mới trên Mux, chạy lại script, rồi xóa khóa cũ trên Mux.

### Khi có sự cố

- "Máy chủ chưa có chức năng mux-…": chưa deploy Edge Function (bước 6).
- Tải lên xong nhưng mãi "Mux đang xử lý": webhook chưa tới. Xem Mux → Webhooks (lịch sử gửi) và
  Supabase → Edge Functions → mux-webhook → Logs. Hay gặp nhất: sai `MUX_WEBHOOK_SECRET` (trả 401).
- "Mux chưa nhận tạo phiên tải lên": sai Access Token hoặc token thiếu quyền Write.
- Học viên mở bài báo lỗi máy chủ: kiểm tra `MUX_SIGNING_KEY_ID` / `MUX_SIGNING_KEY_PRIVATE`
  (Logs của mux-playback).
- Tải video từ trang chạy ở địa chỉ khác (ví dụ tên miền riêng): thêm địa chỉ đó vào
  `ALLOWED_ORIGINS`, chạy lại script.

### Thử trên máy, không cần mạng

```bash
node tests/kiem-tra-mux.mjs                 # ký token RS256, kiểm chữ ký webhook
deno run -A tests/kiem-tra-edge.ts          # 3 function với Supabase và Mux giả lập
python3 tests/kiem-tra-video.py             # giao diện tải video và trang học (cần ffmpeg, npm)
```

## Bí mật

- `anon key`: công khai, nằm trong `assets/js/config.js`.
- `service role key`, mật khẩu database, `DATABASE_URL`: chỉ nằm trong `.env` trên máy và trong
  Secrets của Edge Function. Không bao giờ đưa vào HTML/JS hay commit lên GitHub.
- Khóa Mux (`MUX_TOKEN_SECRET`, `MUX_SIGNING_KEY_PRIVATE`, `MUX_WEBHOOK_SECRET`): chỉ nằm trong
  Edge Function Secrets (và `.env` tạm thời trên máy). Edge Function tự có khóa Supabase, không cần nạp.
