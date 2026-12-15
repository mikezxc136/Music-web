/* Cấu hình CÔNG KHAI của website — file này được commit và ai cũng đọc được.
   Chỉ đặt ở đây: địa chỉ dự án Supabase và anon (public) key.
   TUYỆT ĐỐI KHÔNG đặt service role key, mật khẩu database hay khóa thanh toán vào đây. */
window.HDH_CONFIG = {
  supabaseUrl: 'https://umdvbwcyumpoxqostshf.supabase.co',
  // Supabase Dashboard → Project Settings → API Keys → "Publishable key" (bắt đầu bằng sb_publishable_)
  // hoặc khóa "anon public" kiểu cũ (bắt đầu bằng eyJ). TUYỆT ĐỐI KHÔNG dán khóa bắt đầu bằng sb_secret_.
  supabaseAnonKey: 'sb_publishable_wnCpXM6lNz4PtqogEXsmFQ_RmK9czvl'
};
