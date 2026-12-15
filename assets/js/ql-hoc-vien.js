/* Khu quản lý — Học viên và tiến độ. */
(async function () {
  'use strict';
  var ql = window.HDH.ql, api = window.HDH.api, h = ql.h;

  var ctx = await ql.guard();
  if (!ctx) return;

  if (!ctx.isAdmin) {
    ql.root().replaceChildren(
      h('h1', { class: 'ql-title', text: 'Học viên' }),
      h('div', { class: 'notice notice-info' }, h('span', { text: 'Trang này hiện chỉ dành cho tài khoản quản trị. Quyền xem học viên của khóa mình dạy cho giáo viên sẽ được bổ sung sau.' })));
    return;
  }

  var STATUSES = [
    ['tat-ca', 'Tất cả'], ['dang-hoc', 'Đang học'], ['hoan-thanh', 'Hoàn thành'],
    ['lau-chua-hoc', 'Lâu chưa học'], ['chua-co-khoa', 'Chưa có khóa']
  ];
  var D = null, rows = [];
  var F = { q: '', course: '', status: ql.param('tinh-trang') || 'tat-ca', sel: null };
  if (!STATUSES.some(function (s) { return s[0] === F.status; })) F.status = 'tat-ca';

  async function load() {
    var r = await Promise.all([
      api.admin.listCourses(), api.admin.listLessons(), api.admin.listEnrollments(),
      api.admin.listProgress(), api.admin.listProfiles()
    ]);
    D = { courses: r[0], lessons: r[1], enrollments: r[2], progress: r[3], profiles: r[4] };
    rows = ql.enrollmentStats(D).map(function (x) {
      x.key = x.userId + '|' + x.courseId;
      x.status = x.finished ? 'hoan-thanh' : (x.inactive ? 'lau-chua-hoc' : 'dang-hoc');
      return x;
    });
    var enrolled = {};
    rows.forEach(function (x) { enrolled[x.userId] = true; });
    // Tài khoản chưa có khóa nào (kể cả giáo viên / quản trị) cũng hiện, để cấp khóa hoặc đổi vai trò.
    D.profiles.forEach(function (p) {
      if (enrolled[p.id]) return;
      rows.push({ key: p.id + '|', userId: p.id, courseId: null, course: null, profile: p, enrolledAt: p.created_at,
        done: 0, total: 0, pct: 0, last: null, steps: [], finished: false, inactive: false, status: 'chua-co-khoa' });
    });
  }

  try { await load(); } catch (e) { ql.fatal(e); return; }

  var slugParam = ql.param('khoa');
  if (slugParam) {
    var pre = D.courses.filter(function (c) { return c.slug === slugParam; })[0];
    if (pre) F.course = pre.id;
  }

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
  }
  function matches(x, ignoreStatus) {
    if (F.course && x.courseId !== F.course) return false;
    if (!ignoreStatus && F.status !== 'tat-ca' && x.status !== F.status) return false;
    if (F.q) {
      var p = x.profile || {};
      if (fold([ql.displayName(p), p.email, p.phone].join(' ')).indexOf(fold(F.q)) < 0) return false;
    }
    return true;
  }
  function sorter(a, b) {
    var ta = a.last ? new Date(a.last).getTime() : 0, tb = b.last ? new Date(b.last).getTime() : 0;
    if (ta !== tb) return tb - ta;
    return ql.displayName(a.profile).localeCompare(ql.displayName(b.profile), 'vi');
  }

  /* ---------- Phần cố định ---------- */
  var students = rows.map(function (x) { return x.userId; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length;
  var head = h('header', { class: 'ql-head' },
    h('div', { class: 'ql-head-text' },
      h('h1', { class: 'ql-title', text: 'Học viên' }),
      h('p', { class: 'ql-sub', text: students + ' tài khoản. Chọn một người để xem tiến độ, cấp khóa hoặc đổi vai trò.' })));

  var search = h('input', { class: 'input', id: 'hv-tim', type: 'search', placeholder: 'Tên, email hoặc số điện thoại', autocomplete: 'off' });
  search.addEventListener('input', function () { F.q = search.value.trim(); update(); });
  var courseSel = h('select', { class: 'select', id: 'hv-khoa' },
    h('option', { value: '', text: 'Tất cả khóa học' }),
    D.courses.map(function (c) { return h('option', { value: c.id, text: c.title }); }));
  courseSel.value = F.course;
  courseSel.addEventListener('change', function () { F.course = courseSel.value; update(); });
  var statusSel = h('select', { class: 'select', id: 'hv-tinh-trang' },
    STATUSES.map(function (s) { return h('option', { value: s[0], text: s[1] }); }));
  statusSel.addEventListener('change', function () { F.status = statusSel.value; update(); });

  var filters = h('form', { class: 'filters', role: 'search', 'aria-label': 'Lọc học viên', onsubmit: function (ev) { ev.preventDefault(); } },
    h('div', { class: 'field grow' }, h('label', { for: 'hv-tim', text: 'Tìm học viên' }), search),
    h('div', { class: 'field' }, h('label', { for: 'hv-khoa', text: 'Khóa học' }), courseSel),
    h('div', { class: 'field' }, h('label', { for: 'hv-tinh-trang', text: 'Tình trạng' }), statusSel));
  var chipsEl = h('div', { class: 'chips-row', role: 'group', 'aria-label': 'Lọc nhanh theo tình trạng' });
  var tableBox = h('div', { class: 'card table-card' });
  var detailEl = h('section', { class: 'card detail' });

  ql.root().replaceChildren(head, filters, chipsEl, h('div', { class: 'cols' }, tableBox, detailEl));
  update();

  function update() {
    var list = rows.filter(function (x) { return matches(x); }).sort(sorter);
    if (!F.sel || !list.some(function (x) { return x.key === F.sel; })) F.sel = list.length ? list[0].key : null;
    statusSel.value = F.status;
    courseSel.value = F.course;
    chipsEl.replaceChildren.apply(chipsEl, STATUSES.map(function (s) {
      var n = rows.filter(function (x) { return matches(x, true) && (s[0] === 'tat-ca' || x.status === s[0]); }).length;
      return h('button', {
        class: 'chip', type: 'button', 'aria-pressed': F.status === s[0] ? 'true' : 'false', text: s[1] + ' · ' + n,
        onclick: function () { F.status = s[0]; update(); }
      });
    }));
    tableBox.replaceChildren(table(list));
    var d = detail();
    detailEl.replaceWith(d);
    detailEl = d;
  }

  /* ---------- Bảng ---------- */
  function table(list) {
    if (!list.length) {
      return h('p', { class: 'empty', style: 'padding: 24px', text: rows.length
        ? 'Không có học viên nào khớp bộ lọc.'
        : 'Chưa có học viên nào. Khi có người đăng ký, hoặc bạn cấp khóa thủ công cho một tài khoản, danh sách sẽ hiện ở đây.' });
    }
    var tbody = h('tbody');
    list.forEach(function (x) {
      var sel = x.key === F.sel;
      var name = ql.displayName(x.profile);
      var p = x.profile || {};
      tbody.appendChild(h('tr', { class: sel ? 'selected' : null },
        h('th', { scope: 'row' },
          h('button', { class: 'who', type: 'button', 'aria-current': sel ? 'true' : null, onclick: function () { F.sel = x.key; update(); } },
            h('span', { class: sel ? 'avatar avatar-accent' : 'avatar', 'aria-hidden': 'true', text: ql.initials(name) }),
            h('span', { class: 'who-text' },
              h('span', { class: 'who-name' }, name,
                p.role && p.role !== 'student' ? h('span', { class: 'tag tag-soft', style: 'margin-left: 8px', text: ql.ROLE[p.role] }) : null),
              h('span', { class: 'who-sub', text: p.email || ('Tham gia ' + ql.timeAgo(x.enrolledAt).toLowerCase()) })))),
        h('td', { style: 'font-size: 14.5px', text: x.course ? x.course.title : '—' }),
        h('td', null, progressCell(x)),
        h('td', null, lastCell(x))));
    });
    return h('table', { class: 'tbl' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col', style: 'width: 34%', text: 'Học viên' }),
        h('th', { scope: 'col', style: 'width: 26%', text: 'Khóa học' }),
        h('th', { scope: 'col', style: 'width: 22%', text: 'Tiến độ' }),
        h('th', { scope: 'col', style: 'width: 18%', text: 'Học lần cuối' }))),
      tbody);
  }

  function progressCell(x) {
    if (!x.course) return h('span', { class: 'muted', text: 'Chưa có khóa' });
    if (!x.total) return h('span', { class: 'muted', text: 'Khóa chưa có bài đã đăng' });
    var label = x.finished ? null : (x.done === 0 && !x.last ? 'Chưa bắt đầu' : x.done + '/' + x.total + ' bài · ' + x.pct + '%');
    return h('div', { class: 'progress-cell' },
      x.finished ? h('span', { class: 'tag tag-ok', style: 'align-self: flex-start', text: 'Hoàn thành' }) : h('span', { text: label }),
      ql.bar(x.pct));
  }
  function lastCell(x) {
    return h('div', { style: 'display: flex; flex-direction: column; gap: 4px; align-items: flex-start; font-size: 14.5px' },
      h('span', { class: x.last ? null : 'muted', text: x.last ? ql.timeAgo(x.last) : (x.course ? 'Chưa vào học' : '—') }),
      x.inactive ? h('span', { class: 'tag tag-warn', text: 'Lâu chưa học' }) : null);
  }

  /* ---------- Chi tiết học viên ---------- */
  function detail() {
    var x = rows.filter(function (r) { return r.key === F.sel; })[0];
    if (!x) return h('section', { class: 'card detail' }, h('p', { class: 'empty', text: 'Chọn một học viên để xem tiến độ từng bài.' }));
    var p = x.profile || {};
    var name = ql.displayName(p);
    var mine = rows.filter(function (r) { return r.userId === x.userId && r.course; });

    var sec = h('section', { class: 'card detail', 'aria-labelledby': 'hv-ten' },
      h('div', { class: 'detail-head' },
        h('span', { class: 'avatar avatar-accent avatar-lg', 'aria-hidden': 'true', text: ql.initials(name) }),
        h('div', { style: 'min-width: 0; display: flex; flex-direction: column' },
          h('h2', { id: 'hv-ten', style: 'margin: 0; font-size: 20px; font-weight: 800', text: name }),
          p.email ? h('span', { class: 'who-sub', text: p.email }) : null,
          p.phone ? h('span', { class: 'who-sub', text: p.phone }) : null,
          p.role && p.role !== 'student' ? h('span', { class: 'tag tag-soft', style: 'align-self: flex-start; margin-top: 4px', text: ql.ROLE[p.role] }) : null)));

    if (!mine.length) sec.appendChild(h('p', { class: 'muted', style: 'margin: 0', text: 'Tài khoản này chưa có khóa học nào.' }));

    mine.forEach(function (r) {
      var isSel = r.key === x.key;
      sec.appendChild(h('div', { class: 'course-box' },
        h('div', { class: 'course-box-top' }, h('span', { text: r.course.title }), h('span', { text: r.total ? r.pct + '%' : '—' })),
        ql.bar(r.pct, true),
        h('span', { class: 'muted small', text: (r.total ? r.done + '/' + r.total + ' bài · ' : '') + 'ghi danh ' + ql.timeAgo(r.enrolledAt).toLowerCase() }),
        isSel ? null : h('button', { class: 'btn btn-outline btn-sm', type: 'button', style: 'align-self: flex-start', text: 'Xem tiến độ khóa này', onclick: function () { F.sel = r.key; update(); } })));
      if (isSel) sec.appendChild(steps(r));
    });

    if (x.userId !== ctx.user.id) sec.appendChild(roleForm(x));

    var owned = mine.map(function (r) { return r.courseId; });
    var avail = D.courses.filter(function (c) { return owned.indexOf(c.id) < 0; });
    if (avail.length) {
      var pick = h('select', { class: 'select', id: 'hv-cap-khoa' }, avail.map(function (c) {
        return h('option', { value: c.id, text: c.title + (c.status !== 'published' ? ' (' + ql.STATUS[c.status].label.toLowerCase() + ')' : '') });
      }));
      var btn = h('button', { class: 'btn btn-outline btn-sm', type: 'submit' }, ql.icon('plus', 16), 'Cấp khóa');
      var form = h('form', { class: 'field', style: 'padding-top: 16px; border-top: 1px solid var(--line-soft)' },
        h('label', { for: 'hv-cap-khoa', text: 'Cấp khóa học thủ công' }),
        h('span', { class: 'hint', text: 'Dùng khi học viên đã chuyển khoản nhưng hệ thống chưa tự mở khóa. Không tạo đơn hàng.' }),
        h('div', { class: 'order-row' }, h('div', { style: 'flex: 1 1 180px' }, pick), btn));
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        btn.disabled = true;
        var courseId = pick.value;
        try {
          await api.admin.grantCourse(x.userId, courseId);
          await load();
          // Hiện lại người vừa được cấp khóa, kể cả khi đang lọc "Chưa có khóa".
          F.status = 'tat-ca';
          if (F.course && F.course !== courseId) F.course = '';
          F.sel = x.userId + '|' + courseId;
          update();
          ql.toast('Đã cấp khóa học');
        } catch (e) {
          ql.toast(ql.friendly(e), true);
          btn.disabled = false;
        }
      });
      sec.appendChild(form);
    }
    return sec;
  }

  // Đổi vai trò: bấm hai lần để xác nhận. Không cho tự đổi vai trò của chính mình.
  function roleForm(x) {
    var p = x.profile || {};
    var pick = h('select', { class: 'select', id: 'hv-vai-tro' },
      ['student', 'teacher', 'admin'].map(function (r) { return h('option', { value: r, text: ql.ROLE[r] }); }));
    pick.value = p.role || 'student';
    var label = h('span', { text: 'Đổi vai trò' });
    var btn = h('button', { class: 'btn btn-outline btn-sm', type: 'submit' }, label);
    var armed = false, timer;
    pick.addEventListener('change', function () { armed = false; label.textContent = 'Đổi vai trò'; });
    var form = h('form', { class: 'field', style: 'padding-top: 16px; border-top: 1px solid var(--line-soft)' },
      h('label', { for: 'hv-vai-tro', text: 'Vai trò tài khoản' }),
      h('span', { class: 'hint', text: 'Giáo viên: soạn bài cho khóa được giao. Quản trị: toàn quyền, gồm giá, cấp khóa và đổi vai trò người khác. Chỉ trao cho người tin cậy.' }),
      h('div', { class: 'order-row' }, h('div', { style: 'flex: 1 1 180px' }, pick), btn));
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var role = pick.value;
      if (role === (p.role || 'student')) { ql.toast('Chọn vai trò khác với vai trò hiện tại.', true); return; }
      if (!armed) {
        armed = true;
        label.textContent = 'Bấm lần nữa để đổi thành ' + ql.ROLE[role];
        timer = setTimeout(function () { armed = false; label.textContent = 'Đổi vai trò'; }, 5000);
        return;
      }
      clearTimeout(timer);
      btn.disabled = true;
      try {
        await api.admin.setRole(x.userId, role);
        await load();
        F.status = 'tat-ca';
        update();
        ql.toast('Đã đổi vai trò thành ' + ql.ROLE[role]);
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        btn.disabled = false;
      }
    });
    return form;
  }

  function steps(r) {
    if (!r.steps.length) return h('p', { class: 'muted small', style: 'margin: 0', text: 'Khóa này chưa có bài đã đăng.' });
    return h('div', null,
      h('h3', { style: 'margin: 0 0 6px; font-size: 15px; font-weight: 700', text: 'Tiến độ từng bài' }),
      h('ol', { class: 'step-list' }, r.steps.map(function (s, i) {
        var text = s.state === 'done' ? 'Đã xem xong'
          : s.state === 'doing' ? 'Đang xem · dừng ở ' + ql.fmtDuration(s.progress.position_seconds) +
            (s.lesson.duration_seconds ? ' / ' + ql.fmtDuration(s.lesson.duration_seconds) : '')
          : 'Chưa học';
        return h('li', null,
          h('span', { class: 'step-dot' + (s.state === 'done' ? ' done' : s.state === 'doing' ? ' doing' : ''), 'aria-hidden': 'true' },
            s.state === 'done' ? ql.icon('check', 16) : (s.state === 'doing' ? ql.icon('play', 12) : null)),
          h('span', { class: 'step-text' },
            h('strong', { style: 'font-weight: 600', text: (i + 1) + ' · ' + s.lesson.title }),
            h('span', { class: s.state === 'done' ? 'ok' : null, text: text })));
      })));
  }
})();
