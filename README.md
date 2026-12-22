# Học Đàn Hát — Website khóa học thanh nhạc

Giao diện tĩnh host trên GitHub Pages, backend chạy trên Supabase.
Không cần cài đặt hay build — chỉ là HTML, CSS và JavaScript thuần.

## Cấu trúc

```
NGON-NGU-THIET-KE.md     Chuẩn giao diện: màu, chữ, thành phần, hình ảnh
index.html               Trang chủ
assets/css/styles.css    Giao diện chung và trang chủ; đổi màu tại khối :root ở đầu file
assets/js/data.js        Danh sách bài hát và mã bài học thử của trang chủ
assets/js/main.js        Menu điện thoại, tab, bộ lọc bài hát, thông báo "sắp ra mắt"
assets/img/bia/          Hình vẽ sẵn, dùng khi chưa có ảnh thật
assets/img/              Logo, favicon; thêm ảnh giáo viên và ảnh bìa bài hát vào đây
.nojekyll                Báo GitHub Pages phục vụ file nguyên trạng, không qua Jekyll
```

## Xem thử trên máy

Mở thẳng file `index.html` bằng trình duyệt, hoặc chạy trong thư mục dự án:

```bash
python3 -m http.server 8080
# rồi mở http://localhost:8080
```

## Đưa lên GitHub Pages

1. Tạo một repository trống trên GitHub (ví dụ `web-music`).
2. Trong thư mục dự án:

   ```bash
   git init -b main
   git config core.hooksPath .githooks   # bật kiểm tra bí mật trước mỗi commit
   bash scripts/kiem-tra-bi-mat.sh       # phải báo sạch rồi mới commit
   git add .
   git commit -m "Trang chủ tĩnh Học Đàn Hát"
   git remote add origin https://github.com/<tài-khoản>/<tên-repo>.git
   git push -u origin main
   ```

3. Trên GitHub: **Settings → Pages → Source: Deploy from a branch**, chọn nhánh `main`,
   thư mục `/ (root)`, rồi bấm Save.
4. Từ đó mỗi lần push vào `main`, website tự cập nhật tại
   `https://<tài-khoản>.github.io/<tên-repo>/`.

Lưu ý: với tài khoản GitHub miễn phí, repository phải để public thì mới dùng được Pages.

## Tài khoản

- Học viên: đăng ký ở `dang-ky.html`, đăng nhập ở `dang-nhap.html`, quên mật khẩu ở `quen-mat-khau.html`,
  sau khi đăng nhập vào `tai-khoan.html`.
- Giáo viên / admin: đăng nhập cùng trang, được chuyển vào `quan-ly/`.
- Cấu hình email và link quay về: xem `supabase/README.md`, mục Đăng nhập, đăng ký và email.

## Khu quản lý

Giáo viên và admin đăng nhập tại `dang-nhap.html`, rồi vào `quan-ly/`: tổng quan, soạn bài học,
đặt giá và mở bán, xem học viên và tiến độ, thêm học viên vào khóa bằng tay (khi họ đã chuyển khoản
và xác nhận qua Zalo). Cần chạy các migration `0003`–`0005` và tạo tài khoản admin (xem
`supabase/README.md`).

## Video bài giảng (Mux)

- Giáo viên / admin tải video trong `quan-ly/khoa-hoc.html` (chọn bài → Tải video lên). File đi thẳng
  từ trình duyệt lên Mux, không qua GitHub hay Supabase.
- Học viên xem ở `hoc.html?bai=<mã bài>` (mở từ trang tài khoản). Link video có hạn, chỉ cấp cho người
  có quyền; tiến độ tự lưu. Bài học thử xem được không cần đăng nhập.
- Cài đặt (tài khoản Mux, khóa, webhook, deploy): xem `supabase/README.md`, mục Video bài giảng.

## Backend

Backend chạy trên Supabase. Cách cài đặt, phân quyền và luồng thanh toán: xem `supabase/README.md`.

## Nội dung cần điền

Tìm các chỗ trong ngoặc vuông để thay bằng nội dung thật:

- `index.html`: `[GIÁ]`, `[SỐ BÀI]`, `[THỜI LƯỢNG]`, `[GIỚI THIỆU NGẮN…]`, `[SỐ NĂM DẠY]`,
  `[TRƯỜNG, BẰNG CẤP]`, `[EMAIL]`, `[ĐỊA CHỈ]`; ảnh cô Thanh Vân (thay hai hình trong `assets/img/bia/`)
- `index.html`, đang ẩn bằng `hidden`: khối "Học viên nói gì", câu hỏi hoàn tiền. Có nội dung thật thì bỏ `hidden`
- `assets/js/data.js`: tên bài hát, ca sĩ, giá, ảnh bìa; `HDH_TRIAL_LESSON` (mã bài học thử, sau khi đã có video)

## Chưa có trong giai đoạn này

Các nút Đăng ký khóa học và Học bài này trên trang chủ hiện chỉ báo "tính năng sắp ra mắt". Nút Học
thử cũng vậy cho tới khi điền `HDH_TRIAL_LESSON`. Chưa có trang mua khóa; webhook thanh toán QR chờ chọn nhà cung cấp. Học viên chỉ có khóa
khi admin cấp thủ công (Khu quản lý → Học viên → Thêm học viên vào khóa).
