/* Trang đăng ký học viên. Mọi tài khoản tạo ở đây đều là học viên (database ép vai trò). */
(function () {
  'use strict';
  var api = window.HDH.api, ql = window.HDH.ql, h = ql.h;

  var form = document.getElementById('signup-form');
  var errorBox = document.getElementById('signup-error');
  var submit = document.getElementById('signup-submit');
  var done = document.getElementById('signup-done');

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    if (field) field.focus();
  }
  function absolute(path) { return new URL(path, location.href).href; }

  // Link giáo viên gửi qua Zalo có thể kèm sẵn email: dang-ky.html?email=...
  var preEmail = ql.param('email');
  if (preEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(preEmail)) form.elements.email.value = preEmail.slice(0, 254);

  if (!api.isConfigured()) {
    showError('Chưa cấu hình backend: kiểm tra assets/js/config.js.');
    submit.disabled = true;
    return;
  }

  // Đã đăng nhập thì sang trang tài khoản.
  api.getUser().then(function (user) { if (user) location.replace('tai-khoan.html'); }).catch(function () { /* chưa đăng nhập */ });

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    errorBox.hidden = true;
    var name = form.full_name.value.trim();
    var email = form.email.value.trim();
    var phone = form.phone.value.replace(/[\s.-]/g, '');
    var pw = form.password.value;
    var pw2 = form.password2.value;

    if (!name) return showError('Nhập họ và tên.', form.full_name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Email không hợp lệ.', form.email);
    if (phone && !/^(\+84|84|0)\d{9,10}$/.test(phone)) return showError('Số điện thoại không hợp lệ (ví dụ 0912345678).', form.phone);
    if (pw.length < 8) return showError('Mật khẩu cần ít nhất 8 ký tự.', form.password);
    if (pw !== pw2) return showError('Hai lần nhập mật khẩu không khớp.', form.password2);

    submit.disabled = true;
    submit.textContent = 'Đang tạo tài khoản…';
    try {
      var data = await api.signUp(email, pw, name, phone, absolute('tai-khoan.html'));
      // Supabase trả về tài khoản không có "identities" khi email đã được đăng ký.
      if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        showError('Email này đã có tài khoản. Hãy đăng nhập, hoặc dùng Quên mật khẩu.');
        return;
      }
      if (data && data.session) {
        // Dự án đang tắt bước xác nhận email: vào thẳng trang tài khoản.
        location.replace('tai-khoan.html');
        return;
      }
      form.hidden = true;
      done.replaceChildren(
        h('div', { class: 'notice notice-info', role: 'status' },
          h('strong', { text: 'Kiểm tra hộp thư của bạn' }),
          h('span', { text: 'Thư xác nhận đã được gửi tới ' + email + '. Bấm vào link trong thư để kích hoạt tài khoản. Không thấy thư? Xem cả mục Spam hoặc Quảng cáo.' })),
        h('a', { class: 'btn btn-outline btn-sm', href: 'dang-nhap.html', text: 'Tới trang đăng nhập' }));
      done.hidden = false;
    } catch (e) {
      showError(ql.friendly(e));
    } finally {
      submit.disabled = false;
      submit.textContent = 'Tạo tài khoản';
    }
  });
})();
