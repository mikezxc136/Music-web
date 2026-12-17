/* Trang đăng nhập dùng chung. Giáo viên / admin vào khu quản lý, học viên vào trang tài khoản. */
(function () {
  'use strict';
  var api = window.HDH.api, ql = window.HDH.ql, h = ql.h;

  var form = document.getElementById('login-form');
  var errorBox = document.getElementById('login-error');
  var submit = document.getElementById('login-submit');

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  // Chỉ chuyển tới trang của chính website (chặn chuyển hướng ra ngoài).
  var next = new URLSearchParams(location.search).get('next') || '';
  var nextIsAdmin = /^quan-ly\/[a-z0-9-]+\.html(\?[a-z0-9=&%._-]*)?$/i.test(next);
  var nextIsLearn = /^(hoc\.html\?bai=[0-9a-f-]{36}|tai-khoan\.html)$/i.test(next);

  async function route() {
    var profile = await api.getMyProfile();
    var staff = profile && (profile.role === 'admin' || profile.role === 'teacher');
    if (staff) location.replace(nextIsAdmin || nextIsLearn ? next : 'quan-ly/index.html');
    else location.replace(nextIsLearn ? next : 'tai-khoan.html');
  }

  if (!api.isConfigured()) {
    showError('Chưa cấu hình backend: kiểm tra assets/js/config.js.');
    submit.disabled = true;
    return;
  }

  // Đã đăng nhập từ trước thì chuyển thẳng.
  api.getUser().then(function (user) { if (user) return route(); }).catch(function () { /* chưa đăng nhập */ });

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    errorBox.hidden = true;
    var email = form.email.value.trim();
    var password = form.password.value;
    if (!email || !password) { showError('Nhập email và mật khẩu.'); return; }
    submit.disabled = true;
    submit.textContent = 'Đang đăng nhập…';
    try {
      await api.signIn(email, password);
      await route();
    } catch (e) {
      showError(ql.friendly(e));
    } finally {
      submit.disabled = false;
      submit.textContent = 'Đăng nhập';
    }
  });
})();
