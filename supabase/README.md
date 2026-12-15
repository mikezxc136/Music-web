# Backend — Supabase

Backend của Học Đàn Hát chạy hoàn toàn trên Supabase: đăng nhập (Auth), database Postgres
và phân quyền bằng Row Level Security. Website tĩnh trên GitHub Pages gọi thẳng Supabase
bằng **publishable key** (`sb_publishable_…`); không có server riêng.

## Cài đặt lần đầu

1. Mở Supabase Dashboard → **SQL Editor**.
2. Dán toàn bộ `migrations/0001_init.sql` → Run.
3. Dán toàn bộ `migrations/0002_seed_courses.sql` → Run.
4. Dán toàn bộ `migrations/0003_quan_ly.sql` → Run (cần cho khu quản lý).
5. Vào **Project Settings → API Keys**, copy **Publishable key** (`sb_publishable_…`) dán vào
   `assets/js/config.js` (mục `supabaseAnonKey`). Khóa này được phép công khai.
   **Không bao giờ** dán secret key (`sb_secret_…`) vào đó.
6. Vào **Authentication → URL Configuration**, đặt Site URL là địa chỉ website
   (ví dụ `https://mikezxc136.github.io/Music-web/`).

Không chạy lại `0001_init.sql` lần thứ hai (sẽ báo lỗi "already exists"). `0003` chạy lại không
sao. Thay đổi schema về sau viết thành file mới `0004_...sql`, không sửa file cũ.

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
| Xem mọi đơn hàng, cấp/thu hồi quyền học, đổi vai trò | | | | ✔ |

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

## Bí mật

- `anon key`: công khai, nằm trong `assets/js/config.js`.
- `service role key`, mật khẩu database, `DATABASE_URL`: chỉ nằm trong `.env` trên máy và trong
  Secrets của Edge Function. Không bao giờ đưa vào HTML/JS hay commit lên GitHub.
