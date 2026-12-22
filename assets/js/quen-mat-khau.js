/* Quên mật khẩu: bước 1 gửi link qua email, bước 2 (mở từ link) đặt mật khẩu mới. */
(function () {
  'use strict';
  // Đọc phần # của địa chỉ trước khi thư viện Supabase xử lý và xóa nó.
  var hash = location.hash || '';
  var fromLink = /type=recovery/.test(hash);
  var linkError = /error_description=|error_code=/.test(hash);

  var api = window.HDH.api, ql = window.HDH.ql, h = ql.h;
  var requestForm = document.getElementById('request-form');
  var newForm = document.getElementById('new-form');
  var errorBox = document.getElementById('pw-error');
  var done = document.getElementById('pw-done');
  var title = document.getElementById('pw-title');
  var lead = document.getElementById('pw-lead');

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    if (field) field.focus();
  }
  function showNewPasswordStep() {
    requestForm.hidden = true;
    newForm.hidden = false;
    title.textContent = 'Đặt mật khẩu mới';
    lead.textContent = 'Nhập mật khẩu mới cho tài khoản của bạn.';
  }
  function absolute(path) { return new URL(path, location.href).href; }

  if (!api.isConfigured()) {
    showError('Chưa cấu hình backend: kiểm tra assets/js/config.js.');
    return;
  }

  if (linkError) {
    showError('Link đặt lại mật khẩu đã hết hạn hoặc đã được dùng. Hãy gửi yêu cầu mới bên dưới.');
  } else if (fromLink) {
    showNewPasswordStep();
  }
  // Khởi tạo kết nối (xử lý link trong email) và bắt sự kiện khôi phục mật khẩu.
  try {
    api.onAuthEvent(function (event) { if (event === 'PASSWORD_RECOVERY') showNewPasswordStep(); });
  } catch (e) {
    showError(ql.friendly(e));
  }

  requestForm.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    errorBox.hidden = true;
    var email = requestForm.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Email không hợp lệ.', requestForm.email);
    var btn = document.getElementById('request-submit');
    btn.disabled = true;
    try {
      await api.requestPasswordReset(email, absolute('quen-mat-khau.html'));
      requestForm.hidden = true;
      done.replaceChildren(h('div', { class: 'notice notice-info', role: 'status' },
        h('strong', { text: 'Đã gửi yêu cầu' }),
        h('span', { text: 'Nếu ' + email + ' đã đăng ký, thư hướng dẫn đặt lại mật khẩu sẽ tới trong vài phút. Xem cả mục Spam. Link trong thư chỉ dùng được một lần.' })));
      done.hidden = false;
    } catch (e) {
      showError(ql.friendly(e));
    } finally {
      btn.disabled = false;
    }
  });

  newForm.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    errorBox.hidden = true;
    var pw = newForm.password.value, pw2 = newForm.password2.value;
    if (pw.length < 8) return showError('Mật khẩu cần ít nhất 8 ký tự.', newForm.password);
    if (pw !== pw2) return showError('Hai lần nhập mật khẩu không khớp.', newForm.password2);
    var btn = document.getElementById('new-submit');
    btn.disabled = true;
    try {
      await api.updatePassword(pw);
      var profile = null;
      try { profile = await api.getMyProfile(); } catch (_) { /* bỏ qua */ }
      var target = profile && (profile.role === 'admin' || profile.role === 'teacher') ? 'quan-ly/index.html' : 'tai-khoan.html';
      newForm.hidden = true;
      done.replaceChildren(
        h('div', { class: 'notice notice-info', role: 'status' }, h('strong', { text: 'Đã đổi mật khẩu.' }), h('span', { text: 'Bạn đang được đăng nhập bằng mật khẩu mới.' })),
        h('a', { class: 'btn btn-accent btn-sm', href: target, text: 'Tiếp tục' }));
      done.hidden = false;
    } catch (e) {
      showError(ql.friendly(e));
    } finally {
      btn.disabled = false;
    }
  });
})();
