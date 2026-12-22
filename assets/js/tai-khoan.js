/* Trang tài khoản học viên: khóa học của tôi, tiến độ, thông tin cá nhân, đổi mật khẩu. */
(async function () {
  'use strict';
  // Đọc lỗi trong link xác nhận email (nếu có) trước khi thư viện Supabase xóa nó khỏi địa chỉ.
  var linkError = /error_description=|error_code=/.test(location.hash || '');

  var api = window.HDH.api, ql = window.HDH.ql, h = ql.h;

  document.getElementById('logout').addEventListener('click', async function () {
    try { await api.signOut(); } catch (_) { /* vẫn chuyển trang */ }
    location.href = 'index.html';
  });

  if (!api.isConfigured()) { ql.fatal('Chưa cấu hình backend: kiểm tra assets/js/config.js.'); return; }

  var user;
  try { user = await api.getUser(); } catch (e) { ql.fatal(e); return; }
  if (!user) {
    if (linkError) {
      ql.fatal('Link xác nhận đã hết hạn hoặc đã được dùng. Hãy thử đăng nhập; nếu tài khoản chưa kích hoạt, đăng ký lại để nhận thư mới.');
      return;
    }
    location.replace('dang-nhap.html?next=tai-khoan.html');
    return;
  }

  var profile, enrollments, progress, lessonsByCourse = {};
  try {
    var r = await Promise.all([api.getMyProfile(), api.listMyCourses(), api.listMyProgress()]);
    profile = r[0] || {}; enrollments = (r[1] || []).filter(function (e) { return e.courses; }); progress = r[2] || [];
    var lists = await Promise.all(enrollments.map(function (e) { return api.listLessons(e.courses.id); }));
    enrollments.forEach(function (e, i) { lessonsByCourse[e.courses.id] = lists[i]; });
  } catch (e) { ql.fatal(e); return; }

  var progByLesson = {};
  progress.forEach(function (p) { progByLesson[p.lesson_id] = p; });
  var name = ql.displayName(profile.email ? profile : { email: user.email, full_name: profile.full_name });

  /* ---------- Đầu trang ---------- */
  var parts = [h('header', { class: 'ql-head' },
    h('div', { class: 'ql-head-text' },
      h('h1', { class: 'ql-title', text: 'Chào ' + name }),
      h('p', { class: 'ql-sub', text: user.email })))];

  if (profile.role === 'admin' || profile.role === 'teacher') {
    parts.push(h('div', { class: 'notice notice-info' },
      h('span', { text: 'Bạn đang dùng tài khoản ' + (ql.ROLE[profile.role] || '').toLowerCase() + '.' }),
      h('a', { class: 'btn btn-accent btn-sm', style: 'align-self: flex-start', href: 'quan-ly/index.html', text: 'Vào khu quản lý' })));
  }

  /* ---------- Khóa học của tôi ---------- */
  var coursesCard = h('section', { class: 'card', 'aria-labelledby': 'tk-khoa', style: 'display: flex; flex-direction: column; gap: 16px' },
    h('h2', { class: 'card-title', id: 'tk-khoa', text: 'Khóa học của tôi' }));
  if (!enrollments.length) {
    coursesCard.append(
      h('p', { class: 'muted', style: 'margin: 0', text: 'Bạn chưa có khóa học nào.' }),
      h('a', { class: 'btn btn-accent btn-sm', style: 'align-self: flex-start', href: 'index.html#co-ban', text: 'Xem các khóa học' }));
  } else {
    enrollments.forEach(function (e, idx) {
      var c = e.courses;
      var lessons = (lessonsByCourse[c.id] || []).slice().sort(function (a, b) { return a.position - b.position; });
      function stateOf(l) {
        var p = progByLesson[l.id];
        return p && p.completed_at ? 'done' : (p && p.position_seconds > 0 ? 'doing' : 'todo');
      }
      var doneN = lessons.filter(function (l) { return stateOf(l) === 'done'; }).length;
      var pct = lessons.length ? Math.round(doneN * 100 / lessons.length) : 0;

      // Học tiếp: bài đang xem dở gần nhất, nếu không có thì bài đầu tiên chưa học xong.
      var doing = lessons.filter(function (l) { return stateOf(l) === 'doing'; })
        .sort(function (a, b) { return String(progByLesson[b.id].updated_at || '').localeCompare(String(progByLesson[a.id].updated_at || '')); })[0];
      var target = doing || lessons.filter(function (l) { return stateOf(l) !== 'done'; })[0] || lessons[0];
      var cta = null;
      if (target) {
        var n = lessons.indexOf(target) + 1;
        var label = doneN === lessons.length ? 'Xem lại từ bài 1' : (doneN === 0 && !doing ? 'Bắt đầu học' : 'Học tiếp: Bài ' + n);
        cta = h('a', { class: 'btn btn-sm ' + (idx === 0 ? 'btn-accent' : 'btn-outline'), href: 'hoc.html?bai=' + encodeURIComponent(target.id) }, ql.icon('play', 14), label);
      }

      coursesCard.appendChild(h('div', { class: 'course-box' },
        ql.KIND[c.kind] && ql.KIND[c.kind] !== c.title ? h('span', { class: 'muted small', text: ql.KIND[c.kind] }) : null,
        h('div', { class: 'course-box-top' }, h('span', { text: c.title }), h('span', { text: lessons.length ? pct + '%' : '' })),
        ql.bar(pct, true),
        h('span', { class: 'muted small', text: lessons.length ? doneN + '/' + lessons.length + ' bài đã học' : 'Khóa đang được cập nhật bài học.' }),
        cta,
        lessons.length ? h('ol', { class: 'step-list' }, lessons.map(function (l, i) {
          var state = stateOf(l);
          return h('li', null,
            h('span', { class: 'step-dot' + (state === 'done' ? ' done' : state === 'doing' ? ' doing' : ''), 'aria-hidden': 'true' },
              state === 'done' ? ql.icon('check', 16) : (state === 'doing' ? ql.icon('play', 12) : null)),
            h('a', { class: 'step-text', href: 'hoc.html?bai=' + encodeURIComponent(l.id) },
              h('strong', { style: 'font-weight: 600', text: (i + 1) + ' · ' + l.title }),
              h('span', { class: state === 'done' ? 'ok' : null, text:
                state === 'done' ? 'Đã học xong' : state === 'doing' ? 'Đang học' : (l.duration_seconds ? ql.fmtDuration(l.duration_seconds) : 'Chưa học') })));
        })) : null));
    });
  }

  /* ---------- Thông tin cá nhân ---------- */
  var nameInput = h('input', { class: 'input', id: 'tk-ten', type: 'text', autocomplete: 'name', maxlength: '100', value: profile.full_name || '' });
  var phoneInput = h('input', { class: 'input', id: 'tk-sdt', type: 'tel', autocomplete: 'tel', maxlength: '15', value: profile.phone || '' });
  var saveInfo = h('button', { class: 'btn btn-accent btn-sm', type: 'submit', text: 'Lưu thông tin' });
  var infoForm = h('form', { class: 'card', 'aria-labelledby': 'tk-info', novalidate: true, style: 'display: flex; flex-direction: column; gap: 16px' },
    h('h2', { class: 'card-title', id: 'tk-info', text: 'Thông tin cá nhân' }),
    h('div', { class: 'field' }, h('label', { for: 'tk-ten', text: 'Họ và tên' }), nameInput),
    h('div', { class: 'field' }, h('label', { for: 'tk-sdt', text: 'Số điện thoại' }), phoneInput),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Email' }), h('span', { class: 'muted', style: 'overflow-wrap: anywhere', text: user.email })),
    h('div', null, saveInfo));
  infoForm.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var n = nameInput.value.trim(), p = phoneInput.value.replace(/[\s.-]/g, '');
    if (!n) { ql.toast('Nhập họ và tên.', true); nameInput.focus(); return; }
    if (p && !/^(\+84|84|0)\d{9,10}$/.test(p)) { ql.toast('Số điện thoại không hợp lệ (ví dụ 0912345678).', true); phoneInput.focus(); return; }
    saveInfo.disabled = true;
    try {
      await api.updateMyProfile({ full_name: n, phone: p || null });
      document.querySelector('.ql-title').textContent = 'Chào ' + n;
      ql.toast('Đã lưu thông tin');
    } catch (e) {
      ql.toast(ql.friendly(e), true);
    } finally {
      saveInfo.disabled = false;
    }
  });

  /* ---------- Đổi mật khẩu ---------- */
  var pw1 = h('input', { class: 'input', id: 'tk-mk', type: 'password', autocomplete: 'new-password', minlength: '8' });
  var pw2 = h('input', { class: 'input', id: 'tk-mk2', type: 'password', autocomplete: 'new-password' });
  var savePw = h('button', { class: 'btn btn-outline btn-sm', type: 'submit', text: 'Đổi mật khẩu' });
  var pwForm = h('form', { class: 'card', 'aria-labelledby': 'tk-pw', novalidate: true, style: 'display: flex; flex-direction: column; gap: 16px' },
    h('h2', { class: 'card-title', id: 'tk-pw', text: 'Đổi mật khẩu' }),
    h('div', { class: 'field' }, h('label', { for: 'tk-mk', text: 'Mật khẩu mới' }), pw1, h('span', { class: 'hint', text: 'Ít nhất 8 ký tự.' })),
    h('div', { class: 'field' }, h('label', { for: 'tk-mk2', text: 'Nhập lại mật khẩu mới' }), pw2),
    h('div', null, savePw));
  pwForm.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (pw1.value.length < 8) { ql.toast('Mật khẩu cần ít nhất 8 ký tự.', true); pw1.focus(); return; }
    if (pw1.value !== pw2.value) { ql.toast('Hai lần nhập mật khẩu không khớp.', true); pw2.focus(); return; }
    savePw.disabled = true;
    try {
      await api.updatePassword(pw1.value);
      pw1.value = ''; pw2.value = '';
      ql.toast('Đã đổi mật khẩu');
    } catch (e) {
      ql.toast(ql.friendly(e), true);
    } finally {
      savePw.disabled = false;
    }
  });

  parts.push(h('div', { class: 'cols' },
    h('div', { class: 'col-main' }, coursesCard),
    h('div', { class: 'col-side' }, infoForm, pwForm)));
  ql.root().replaceChildren.apply(ql.root(), parts);
})();
