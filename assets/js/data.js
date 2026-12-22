/* Dữ liệu bài hát cho section "Học theo bài hát".
   Sửa trực tiếp tại đây; sau này sẽ thay bằng dữ liệu từ database.

   - title:  tên bài hát
   - artist: ca sĩ thể hiện
   - genre:  "nhac-tre" | "tru-tinh" | "nhac-trinh"
   - level:  "Cơ bản" | "Trung bình" | "Nâng cao"
   - price:  giá bằng số (VND), ví dụ 199000. Để null nếu chưa có giá.
   - cover:  đường dẫn ảnh bìa, ví dụ "assets/img/songs/ten-bai.jpg". Chưa có ảnh thì dùng một
             hình vẽ sẵn trong assets/img/bia/ (dia-than, song-am, trang-nuoc, micro).
*/
window.HDH_GENRES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'nhac-tre', label: 'Nhạc trẻ' },
  { id: 'tru-tinh', label: 'Trữ tình' },
  { id: 'nhac-trinh', label: 'Nhạc Trịnh' }
];

window.HDH_SONGS = [
  { title: '[TÊN BÀI HÁT 1]', artist: '[CA SĨ]', genre: 'nhac-tre', level: 'Cơ bản', price: null, cover: 'assets/img/bia/dia-than.svg' },
  { title: '[TÊN BÀI HÁT 2]', artist: '[CA SĨ]', genre: 'tru-tinh', level: 'Trung bình', price: null, cover: 'assets/img/bia/song-am.svg' },
  { title: '[TÊN BÀI HÁT 3]', artist: '[CA SĨ]', genre: 'nhac-trinh', level: 'Nâng cao', price: null, cover: 'assets/img/bia/trang-nuoc.svg' },
  { title: '[TÊN BÀI HÁT 4]', artist: '[CA SĨ]', genre: 'nhac-tre', level: 'Cơ bản', price: null, cover: 'assets/img/bia/micro.svg' }
];

/* Bài học thử mở từ trang chủ: dán mã bài (phần sau "hoc.html?bai=" trên thanh địa chỉ).
   Bài phải ở trạng thái Đã đăng và bật "Cho xem thử miễn phí". Để '' thì nút Học thử báo "sắp ra mắt". */
window.HDH_TRIAL_LESSON = '';
