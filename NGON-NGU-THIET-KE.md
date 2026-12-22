# Học Đàn Hát — Ngôn ngữ thiết kế

> Phòng tập hát ấm nắng: cô giáo đứng gần, khóa học bày rõ ràng, một phím đàn vàng chỉ chỗ bấm.

**Nền:** sáng · **Màu chủ đạo:** vàng – be – nâu · **Phiên bản:** 3 (bản lai), 2026-12-22

**Trạng thái:** chủ dự án đã chốt ngày 2026-12-22. Trang chủ trên web theo đúng spec này. Khu quản lý, tài khoản và trang học đã dùng bộ màu, chữ và menu ngang; phần nội dung còn dùng thẻ, sẽ chuyển dần theo cột "Trang làm việc". Biến ở mục 10 nằm trong `:root` của `assets/css/styles.css`.

Trang này bán khóa học, không bán đồ vật. Người xem cần tin cô giáo, hiểu mình sẽ hát được gì và so sánh được giá trước khi trả tiền. Vì vậy: gương mặt cô giáo và bài học thử đứng đầu trang, khóa học bày thành thẻ cạnh nhau, giá luôn nằm sát nút đăng ký. Sự gọn gàng giữ lại từ bản tối giản: ít màu, chữ rõ, không bóng đổ, mỗi vùng một nút vàng.

## 1. Hai chế độ

| | Trang bán hàng | Trang làm việc |
|---|---|---|
| Màn | Trang chủ, chi tiết khóa | Thanh toán, góc học tập, trang học, khu quản lý |
| Mục tiêu | Thuyết phục, giúp chọn khóa | Làm xong việc nhanh |
| Thẻ | Có, cho thứ mua được và cảm nhận học viên | Không, nhóm bằng đường kẻ và khoảng trắng |
| Hình | Ảnh thật hoặc bìa vẽ sẵn ở mọi thẻ | Chỉ khi là nội dung (video, mã QR) |
| Canh chữ | Trái | Trái; riêng thanh toán canh giữa |
| Đệm trên dưới mỗi khối | 80px (khối phụ 64px) | 56–64px |

## 2. Màu

Chỉ dùng các mã dưới đây.

| Tên | Mã | Biến CSS | Vai trò |
|---|---|---|---|
| Vàng phím | `#F2B84B` | `--accent` | Nền nút chính, nút phát, vạch mục đang chọn, viền thẻ được gợi ý, mảng màu trong bìa. Không dùng cho chữ |
| Vàng rê | `#E3A63A` | `--accent-hover` | Nền nút vàng khi rê chuột; nét phụ trong bìa |
| Mực nâu | `#2B1A0C` | `--ink` | Chữ chính, tiêu đề, phím đen, nhãn đè trên bìa |
| Nâu khói | `#5A4430` | `--ink-2` | Chữ phụ, mô tả |
| Nâu tro | `#77604A` | `--ink-3` | Số thứ tự, chú thích. Chỉ trên nền ngà hoặc be |
| Nâu viền | `#6B4416` | `--brown` | Viền và chữ nút phụ, dấu tích, thanh tiến độ, vòng focus |
| Mật ong | `#8A5A0B` | `--link` | Link trong chữ |
| Ngà | `#FFFBF0` | `--ivory` | Nền thẻ, thanh điều hướng, ô nhập, khối xen kẽ, chữ trên nền tối |
| Be | `#F5EDDB` | `--sand` | Nền trang mặc định, chân trang |
| Kem vàng | `#FAE6B1` | `--butter` | Nền khối "Ba bước", nền bìa vẽ sẵn. Không đặt nút vàng lên trên |
| Be đậm | `#E8DCC3` | `--sand-2` | Nền nút tiện ích, nền thanh tiến độ |
| Đường kẻ | `#DDCFB2` | `--line` | Viền thẻ, đường kẻ 1px |
| Viền ô nhập | `#8C7458` | `--line-input` | Viền ô nhập, viền nét đứt của chỗ chờ nội dung |
| Nâu gỗ | `#3A2313` | `--wood` | Khối tối, thanh bài học thử. Chữ `#FFFBF0`, chữ phụ `#E9D9B8`, viền nút phụ `#C9B28A`, nét phụ trong bìa `#5B4128` |
| Xanh xong | `#4B6324` | `--done` | Chỉ cho trạng thái hoàn thành, đang bán. Nền nhãn: `--done-bg` `#EAF1DC` |
| Đỏ gạch | `#A1400F` | `--warn` | Chỉ cho cảnh báo và lỗi. Nền nhãn: `--warn-bg` `#FCE8D8` |

Nhịp nền: Be và Ngà xen kẽ. Mỗi trang tối đa một khối Kem vàng và một khối Nâu gỗ.

## 3. Chữ

Phông **Be Vietnam Pro**, độ đậm 400 và 600. Độ đậm 300 chỉ dùng ở trang làm việc, cho câu dẫn cỡ 21.

| Vai trò | Cỡ | Dòng | Đậm | Giãn chữ |
|---|---|---|---|---|
| Tiêu đề trang | `clamp(34px, 4.4vw, 56px)` | 1.16 | 600 | -0.024em |
| Tiêu đề khối | `clamp(30px, 3.4vw, 40px)` | 1.2 | 600 | -0.02em |
| Tên khóa, giá | 28px | 1.25 | 600 | -0.016em |
| Câu dẫn đầu trang | 21px | 1.45 | 400 | -0.012em |
| Tên bài, kết quả học | 21px | 1.38 | 600 | -0.014em |
| Nội dung | 17px | 1.53 | 400 | -0.012em |
| Nút lớn | 17px | – | 600 | -0.012em |
| Chữ phụ, menu | 14px | 1.43 | 400 | -0.008em |
| Nhãn, pháp lý | 12px | 1.4 | 400 hoặc 600 | 0 |

- Dòng không thấp hơn 1.16, vì dấu tiếng Việt chồng hai tầng.
- Dùng `text-wrap: balance` cho tiêu đề, `pretty` cho đoạn văn. Dùng `&nbsp;` để giữ cụm từ như "hát hay", "hơi thở".
- Không viết hoa toàn bộ. Không đặt dòng nhãn nhỏ phía trên tiêu đề khối.

## 4. Hình khối và khoảng cách

| Thành phần | Bo góc |
|---|---|
| Thẻ, khung ảnh lớn, khung video | 16px |
| Ô nhập, hộp thoại, ảnh nhỏ trong trang làm việc | 8px |
| Nút, nhãn, ảnh tròn | 980px |

- Bề rộng nội dung 1200px, lề hai bên 24px.
- Thang khoảng cách: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 80. Khe giữa các thẻ 24px (thẻ bài hát 20px, điện thoại 14px). Đệm trong thẻ 24px.
- Không bóng đổ. Thẻ tách nền bằng viền 1px và nền ngà. Ngoại lệ: mã QR lớn ở trang thanh toán, `3px 5px 30px rgba(43,26,12,.22)`.
- Vùng bấm tối thiểu 44px, nút lớn cao 48px.

## 5. Thành phần

**Nút.** Chính: nền vàng, chữ mực nâu. Phụ: viền nâu 1px, nền trong. Tiện ích: nền be đậm, chữ 14px. Mỗi nhóm nút chỉ một nút vàng.

**Khung đầu trang.** Hai cột. Trái: lời hứa, câu dẫn có tên cô Thanh Vân, cặp nút, hai cam kết ngắn. Phải: ảnh cô giáo, bên dưới là thanh bài học thử nền nâu gỗ với nút phát tròn 56px, dưới cùng là dải phím đàn cao 56px.

**Thẻ khóa học.** Thứ tự cố định: bìa 5:3 → dành cho ai (14px) → tên khóa (28px) → mô tả 2 dòng → ba điều học được có dấu tích → giá và số bài → nút → link xem chi tiết. Nút nằm sát đáy để thẳng hàng giữa các thẻ. Khóa nên học trước có viền vàng 2px, nhãn "Nên bắt đầu ở đây" và là thẻ duy nhất có nút vàng.

**Thẻ bài hát.** Bìa 4:3 → tên bài → ca sĩ · trình độ → giá và nút "Học bài này". Máy tính 4 cột, điện thoại 2 cột.

**Khối giáo viên.** Ảnh bên trái; bên phải là tên, giới thiệu và bảng nhãn–giá trị (kinh nghiệm, đào tạo, liên hệ). Đặt ngay sau các thẻ khóa học.

**Nội dung và kết quả.** Tab theo khóa. Trái: "Học xong khóa này, bạn sẽ…" chữ 21/600. Phải: danh sách bài, bài học thử có link.

**Cảm nhận học viên.** Lời nhận xét 21px, ảnh tròn 48px, tên, khóa đã học. Chưa có nội dung thật thì viền nét đứt và chữ trong ngoặc vuông trên bản thiết kế; trên web thật thì ẩn cả khối. Không dùng sao đánh giá hay con số chưa có nguồn.

**Tab và bộ lọc.** Mục đang chọn chữ 600 với vạch dưới 3px vàng; mục khác chữ 400 nâu khói.

**Hỏi đáp.** Dùng `<details>`, chỉ có đường kẻ, câu đầu mở sẵn. Số điện thoại tư vấn nằm cạnh.

**Khối kêu gọi cuối.** Nền nâu gỗ, nhắc lại giá, nút vàng "Đăng ký" và nút phụ "Học thử trước".

**Trạng thái (trang làm việc).** Chấm 8px và chữ 14px. Thanh tiến độ 4px luôn kèm con số. Ô nhập cao 48px, nhãn nằm trên.

## 6. Hình ảnh

- **Ưu tiên ảnh thật:** cô Thanh Vân nhìn vào ống kính hoặc đang hát, đang dạy bên đàn. Ánh sáng ấm, nền gọn, không ảnh kho.
- **Bìa vẽ sẵn khi chưa có ảnh:** hình phẳng, hình học, 3–4 màu trong bảng, một vật ở giữa, không chữ. Đã có trong `assets/img/bia/`: vòng hơi thở (cơ bản), bậc phím đi lên (nâng cao), khuông nhạc (bài hát), đĩa than, sóng âm, trăng trên nước, micro. Có ảnh thật thì ảnh thay bìa.
- **Phím đàn là dấu nhận diện:** một phím Đô giữa màu vàng. Trang bán hàng dùng dải nhỏ dưới khung đầu trang; góc học tập dùng 7 phím cho 7 ngày trong tuần. Phím đen phải đúng vị trí thật (nhóm 2 và nhóm 3).
- Icon nét mảnh 1.5–2.2px, dùng ít. Không emoji, không gradient.

## 7. Thứ tự khối của trang chủ

1. Lời hứa, cô giáo, bài học thử
2. Ba thẻ khóa học có giá
3. Giáo viên
4. Nội dung và kết quả từng khóa
5. Học theo bài hát
6. Cảm nhận học viên
7. Ba bước bắt đầu
8. Hỏi đáp
9. Kêu gọi đăng ký

Người xem phải thấy được giá và nút đăng ký sau nhiều nhất một lần cuộn trên máy tính.

## 8. Nên và không nên

**Nên**
- Đặt giá cạnh nút đăng ký, kèm "mua một lần, xem trọn đời".
- Nói bằng kết quả người học nhận được: "Hát đúng cao độ và nhịp".
- Gọi tên cô Thanh Vân ở những chỗ cần sự tin tưởng.
- Để placeholder `[GIÁ]`, `[SỐ BÀI]` khi chưa có số thật.

**Không nên**
- Bịa số học viên, đánh giá, ưu đãi hay đồng hồ đếm ngược.
- Đặt hai nút vàng cạnh nhau, hoặc cho mọi thẻ đều có nút vàng.
- Dùng thẻ cho nội dung không bấm hay không mua được. Ngoại lệ: cảm nhận học viên.
- Bọc thẻ trong thẻ, viền trái màu, bóng đổ, chữ xám nhạt.

## 9. Khả năng truy cập

Chữ tương phản từ 4.5:1 (cỡ 24px trở lên từ 3:1). Mỗi trang một `<h1>`. Dùng đúng `<button>`, `<a href>`, `<label>`. Nút chỉ có icon phải có `aria-label`, hình trang trí `aria-hidden="true"`. Focus: viền 2px nâu, cách 3px; trên nền tối dùng vàng. Kiểm tra ở 1440px và 390px, không tràn ngang.

## 10. Biến CSS

```css
:root {
  --accent: #F2B84B;  --accent-hover: #E3A63A;
  --ink: #2B1A0C;     --ink-2: #5A4430;   --ink-3: #77604A;
  --brown: #6B4416;   --link: #8A5A0B;    --wood: #3A2313;
  --ivory: #FFFBF0;   --sand: #F5EDDB;    --sand-2: #E8DCC3;  --butter: #FAE6B1;
  --line: #DDCFB2;    --line-input: #8C7458;
  --on-wood-2: #E9D9B8; --on-wood-line: #C9B28A;
  --done: #4B6324;    --done-bg: #EAF1DC; --warn: #A1400F;    --warn-bg: #FCE8D8;

  --radius-card: 16px; --radius-input: 8px; --radius-pill: 980px;
  --container: 1200px;
  --font: 'Be Vietnam Pro', system-ui, sans-serif;
}
```

## 11. Câu lệnh mẫu khi vibecode

- "Làm thẻ khóa học theo mục 5 của NGON-NGU-THIET-KE.md: nền `--ivory`, viền 1px `--line`, bo `--radius-card`, bìa 5:3, giá 28/600 ngay trên nút."
- "Thêm khối mới vào trang bán hàng: nền xen kẽ với khối liền trước, đệm 80px, tiêu đề 40/600 canh trái, tối đa một nút vàng."
- "Làm màn quản lý mới ở chế độ trang làm việc: không thẻ, nhóm bằng đường kẻ `--line`, tiêu đề 40/600, bảng dùng `<table>`."
