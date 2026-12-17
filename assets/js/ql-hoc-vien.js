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
      api.admin.listProgress(), api.admin.listProfiles(), api.admin.listOrders('pending')
    ]);
    D = { courses: r[0], lessons: r[1], enrollments: r[2], progress: r[3], profiles: r[4], pending: r[5] };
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
      h('p', { class: 'ql-sub', text: students + ' tài khoản. Chọn một người để xem tiến độ, thêm vào khóa hoặc đổi vai trò.' })),
    h('div', { class: 'ql-actions' },
      h('button', { class: 'btn btn-dark btn-sm', type: 'button', id: 'hv-them', onclick: function () { openGrant(null); } },
        ql.icon('user-plus', 18), 'Thêm học viên vào khóa')));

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
        grantInfo(r),
        h('div', { class: 'order-row' },
          isSel ? null : h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Xem tiến độ khóa này', onclick: function () { F.sel = r.key; update(); } }),
          r.enrollment && !r.enrollment.order_id ? revokeButton(r) : null)));
      if (isSel) sec.appendChild(steps(r));
    });

    if (x.userId !== ctx.user.id) sec.appendChild(roleForm(x));

    var owned = mine.map(function (r) { return r.courseId; });
    if (D.courses.some(function (c) { return owned.indexOf(c.id) < 0; })) {
      sec.appendChild(h('div', { class: 'field', style: 'padding-top: 16px; border-top: 1px solid var(--line-soft)' },
        h('span', { class: 'field-label', text: 'Thêm vào khóa học' }),
        h('span', { class: 'hint', text: 'Dùng khi học viên đã trả tiền ngoài hệ thống, ví dụ chuyển khoản rồi xác nhận với bạn qua Zalo.' }),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', style: 'align-self: flex-start', onclick: function () { openGrant(x.userId); } },
          ql.icon('plus', 16), 'Thêm vào khóa học')));
    }
    return sec;
  }

  /* ---------- Cấp khóa tay: thông tin và thu hồi ---------- */
  function profileName(id) {
    var p = D.profiles.filter(function (x) { return x.id === id; })[0];
    return p ? ql.displayName(p) : '';
  }
  function grantInfo(r) {
    var e = r.enrollment || {};
    if (e.order_id) return h('span', { class: 'grant-info', text: 'Mua qua thanh toán tự động' });
    var parts = ['Cấp tay'];
    if (e.grant_method) parts.push(ql.GRANT_METHOD[e.grant_method] || e.grant_method);
    if (typeof e.grant_amount_vnd === 'number' && e.grant_method !== 'mien_phi') parts.push(ql.fmtVnd(e.grant_amount_vnd));
    var by = e.granted_by ? profileName(e.granted_by) : '';
    if (by) parts.push('bởi ' + by);
    return h('div', { class: 'grant-info' },
      h('span', { text: parts.join(' · ') }),
      e.grant_note ? h('span', { class: 'grant-note', text: e.grant_note }) : null);
  }
  function revokeButton(r) {
    var label = h('span', { text: 'Thu hồi khóa' });
    var btn = h('button', { class: 'btn-danger-text', type: 'button' }, ql.icon('trash'), label);
    var armed = false, timer;
    btn.addEventListener('click', async function () {
      if (!armed) {
        armed = true;
        btn.classList.add('confirm');
        label.textContent = 'Bấm lần nữa để thu hồi ' + r.course.title;
        timer = setTimeout(function () { armed = false; btn.classList.remove('confirm'); label.textContent = 'Thu hồi khóa'; }, 5000);
        return;
      }
      clearTimeout(timer);
      btn.disabled = true;
      try {
        await api.admin.revokeCourse(r.userId, r.courseId, 'Thu hồi trong khu quản lý');
        await load();
        F.sel = null;
        F.status = 'tat-ca';
        update();
        ql.toast('Đã thu hồi ' + r.course.title + ' của ' + ql.displayName(r.profile));
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        btn.disabled = false;
      }
    });
    return btn;
  }

  /* ---------- Hộp "Thêm học viên vào khóa" ----------
     Học viên trả tiền ngoài hệ thống (chuyển khoản rồi báo qua Zalo, tiền mặt…): admin tìm tài khoản,
     chọn khóa, ghi hình thức và số tiền. Database ghi lại ai cấp (RPC admin_grant_course).
     Học viên chưa có tài khoản: gửi họ link đăng ký, đăng ký xong thì tìm lại. */
  function digits(v) {
    var d = String(v || '').replace(/\D/g, '');
    return d.indexOf('84') === 0 && d.length >= 11 ? '0' + d.slice(2) : d;
  }
  function coursesOf(uid) {
    return rows.filter(function (r) { return r.userId === uid && r.courseId; }).map(function (r) { return r.courseId; });
  }
  function findProfiles(q) {
    q = q.trim();
    if (q.length < 2) return [];
    var fq = fold(q), dq = digits(q);
    return D.profiles.filter(function (p) {
      if (dq.length >= 4 && digits(p.phone).indexOf(dq) >= 0) return true;
      return fold([ql.displayName(p), p.email].join(' ')).indexOf(fq) >= 0;
    }).slice(0, 6);
  }

  function openGrant(presetUserId) {
    var opener = document.activeElement;
    var st = { userId: presetUserId || null, amountTouched: false };
    var old = document.getElementById('hv-gd');
    if (old) old.remove();

    var dlg = h('dialog', { class: 'modal', id: 'hv-gd', 'aria-labelledby': 'gd-tieu-de' });
    var errBox = h('p', { class: 'form-error', role: 'alert', hidden: true });
    function showErr(msg, field) { errBox.textContent = msg; errBox.hidden = false; if (field) field.focus(); }

    // --- Học viên ---
    var whoBox = h('div', { class: 'field' });
    var q = h('input', { class: 'input', id: 'gd-tim', type: 'text', enterkeyhint: 'search', autocomplete: 'off', placeholder: 'Email, số điện thoại hoặc tên' });
    var countEl = h('span', { class: 'hint', 'aria-live': 'polite' });
    var results = h('div', { class: 'gd-results' });
    q.addEventListener('input', renderResults);
    q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });

    function signupLink() {
      var url = new URL('../dang-ky.html', location.href);
      var v = q.value.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) url.searchParams.set('email', v);
      return url.href;
    }
    function renderResults() {
      var v = q.value.trim();
      var found = findProfiles(v);
      results.replaceChildren();
      if (v.length < 2) { countEl.textContent = 'Gõ ít nhất 2 ký tự để tìm.'; return; }
      countEl.textContent = found.length ? found.length + ' tài khoản khớp' : 'Không tìm thấy tài khoản nào';
      found.forEach(function (p) {
        var n = coursesOf(p.id).length;
        results.appendChild(h('button', { class: 'gd-pick', type: 'button', onclick: function () { st.userId = p.id; renderWho(); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true', text: ql.initials(ql.displayName(p)) }),
          h('span', { class: 'who-text' },
            h('span', { class: 'who-name', text: ql.displayName(p) }),
            h('span', { class: 'who-sub', text: [p.email, p.phone].filter(Boolean).join(' · ') || 'Chưa có email' }),
            h('span', { class: 'who-sub', text: n ? 'Đang có ' + n + ' khóa' : 'Chưa có khóa nào' }))));
      });
      if (!found.length) {
        var linkInput = h('input', { class: 'input', id: 'gd-link', type: 'text', readonly: true, value: signupLink(), 'aria-label': 'Link đăng ký' });
        var copyBtn = h('button', { class: 'btn btn-outline btn-sm', type: 'button' }, ql.icon('copy', 16), 'Sao chép link');
        copyBtn.addEventListener('click', async function () {
          linkInput.value = signupLink();
          try { await navigator.clipboard.writeText(linkInput.value); ql.toast('Đã sao chép link đăng ký. Dán vào Zalo gửi học viên.'); }
          catch (_) { linkInput.focus(); linkInput.select(); ql.toast('Chưa sao chép tự động được. Link đã được chọn, bấm Ctrl/⌘ + C.'); }
        });
        var reloadBtn = h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Học viên đăng ký xong, tìm lại' });
        reloadBtn.addEventListener('click', async function () {
          reloadBtn.disabled = true;
          try { await load(); update(); renderResults(); } catch (e) { ql.toast(ql.friendly(e), true); }
          reloadBtn.disabled = false;
        });
        results.appendChild(h('div', { class: 'notice notice-info' },
          h('strong', { text: 'Người này chưa có tài khoản.' }),
          h('span', { text: 'Gửi họ link đăng ký qua Zalo. Họ tạo tài khoản xong (khoảng 1 phút) thì bấm tìm lại.' }),
          linkInput,
          h('div', { class: 'order-row' }, copyBtn, reloadBtn)));
      }
    }
    function renderWho() {
      errBox.hidden = true;
      if (st.userId) {
        var p = D.profiles.filter(function (x) { return x.id === st.userId; })[0] || {};
        whoBox.replaceChildren(
          h('span', { class: 'field-label', text: 'Học viên' }),
          h('div', { class: 'gd-chosen' },
            h('span', { class: 'avatar avatar-accent', 'aria-hidden': 'true', text: ql.initials(ql.displayName(p)) }),
            h('span', { class: 'who-text', style: 'flex: 1' },
              h('span', { class: 'who-name', text: ql.displayName(p) }),
              h('span', { class: 'who-sub', text: [p.email, p.phone].filter(Boolean).join(' · ') })),
            h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Đổi người', onclick: function () { st.userId = null; renderWho(); q.focus(); } })));
      } else {
        whoBox.replaceChildren(
          h('label', { for: 'gd-tim', text: 'Tìm học viên' }),
          q, countEl, results);
        renderResults();
      }
      renderCourses();
    }

    // --- Khóa học ---
    var courseSel = h('select', { class: 'select', id: 'gd-khoa' });
    var pendingNote = h('p', { class: 'hint gd-warn', hidden: true });
    function renderCourses() {
      var owned = st.userId ? coursesOf(st.userId) : [];
      var avail = D.courses.filter(function (c) { return owned.indexOf(c.id) < 0; });
      var keep = courseSel.value;
      courseSel.replaceChildren.apply(courseSel, [h('option', { value: '', text: st.userId ? (avail.length ? 'Chọn khóa học' : 'Học viên đã có tất cả các khóa') : 'Chọn học viên trước' })]
        .concat(avail.map(function (c) {
          return h('option', { value: c.id, text: c.title + (typeof c.price_vnd === 'number' ? ' · ' + ql.fmtVnd(c.price_vnd) : '') + (c.status !== 'published' ? ' (' + ql.STATUS[c.status].label.toLowerCase() + ')' : '') });
        })));
      courseSel.disabled = !st.userId || !avail.length;
      if (avail.some(function (c) { return c.id === keep; })) courseSel.value = keep;
      else if (avail.length === 1 && st.userId) courseSel.value = avail[0].id;
      onCourse();
    }
    function onCourse() {
      var c = D.courses.filter(function (x) { return x.id === courseSel.value; })[0];
      if (c && !st.amountTouched && method() !== 'mien_phi') amount.value = typeof c.price_vnd === 'number' ? String(c.price_vnd) : '';
      syncAmount();
      var o = c && st.userId && (D.pending || []).filter(function (x) { return x.user_id === st.userId && x.course_id === c.id; })[0];
      pendingNote.hidden = !o;
      pendingNote.textContent = o ? 'Học viên đang có đơn chờ thanh toán ' + o.code + ' cho khóa này. Cấp khóa sẽ hủy đơn đó để họ không chuyển khoản thêm lần nữa.' : '';
    }
    courseSel.addEventListener('change', onCourse);

    // --- Thanh toán ---
    var METHODS = ['chuyen_khoan', 'tien_mat', 'mien_phi', 'khac'];
    var radios = METHODS.map(function (m, i) {
      return h('input', { type: 'radio', name: 'gd-hinh-thuc', value: m, checked: i === 0 });
    });
    function method() { var r = radios.filter(function (x) { return x.checked; })[0]; return r ? r.value : 'khac'; }
    var amount = h('input', { class: 'input', id: 'gd-tien', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Ví dụ 990000' });
    var amountHint = h('span', { class: 'hint', id: 'gd-tien-goi-y' });
    amount.setAttribute('aria-describedby', 'gd-tien-goi-y');
    amount.addEventListener('input', function () { st.amountTouched = true; syncAmount(); });
    function syncAmount() {
      var free = method() === 'mien_phi';
      amount.disabled = free;
      if (free) amount.value = '0';
      var n = parseInt(amount.value.replace(/\D/g, ''), 10);
      amountHint.textContent = free ? 'Tặng khóa: ghi nhận 0 đ.' : (isNaN(n) ? 'Để trống nếu không muốn ghi số tiền.' : 'Ghi nhận ' + n.toLocaleString('vi-VN') + ' đ.');
    }
    radios.forEach(function (r) {
      r.addEventListener('change', function () {
        if (r.value !== 'mien_phi' && amount.value === '0' && !st.amountTouched) { amount.value = ''; onCourse(); return; }
        syncAmount();
      });
    });
    var note = h('textarea', { class: 'textarea', id: 'gd-ghi-chu', maxlength: '500', rows: '3', placeholder: 'Ví dụ: Chuyển khoản Vietcombank 17/12, đã xác nhận qua Zalo' });

    var submitBtn = h('button', { class: 'btn btn-dark btn-sm', type: 'submit', text: 'Cấp khóa' });
    function close() { dlg.close(); }
    var form = h('form', { class: 'modal-body', novalidate: true },
      h('div', { class: 'modal-head' },
        h('h2', { id: 'gd-tieu-de', text: 'Thêm học viên vào khóa' }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Đóng', onclick: close }, ql.icon('x', 20))),
      h('p', { class: 'hint', style: 'margin: -8px 0 0; font-size: 14px', text: 'Dùng khi học viên đã trả tiền ngoài hệ thống, ví dụ chuyển khoản rồi xác nhận với bạn qua Zalo. Hệ thống ghi lại người cấp, hình thức và số tiền.' }),
      whoBox,
      h('div', { class: 'field' }, h('label', { for: 'gd-khoa', text: 'Khóa học' }), courseSel, pendingNote),
      h('fieldset', { class: 'plain' },
        h('legend', { text: 'Hình thức thanh toán' }),
        h('div', { class: 'radio-row' }, radios.map(function (r) {
          return h('label', { class: 'radio' }, r, h('span', { text: ql.GRANT_METHOD[r.value] }));
        }))),
      h('div', { class: 'field' }, h('label', { for: 'gd-tien', text: 'Số tiền đã nhận (đ)' }), amount, amountHint),
      h('div', { class: 'field' }, h('label', { for: 'gd-ghi-chu', text: 'Ghi chú' }), note,
        h('span', { class: 'hint', text: 'Chỉ quản trị viên thấy. Không ghi số tài khoản hay mật khẩu vào đây.' })),
      errBox,
      h('div', { class: 'modal-foot' },
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Hủy', onclick: close }),
        submitBtn));

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      errBox.hidden = true;
      if (!st.userId) { showErr('Chọn học viên trước.', q); return; }
      var courseId = courseSel.value;
      if (!courseId) { showErr('Chọn khóa học.', courseSel); return; }
      var m = method();
      var raw = amount.value.replace(/\D/g, '');
      var amt = m === 'mien_phi' ? 0 : (raw ? parseInt(raw, 10) : null);
      if (amt !== null && amt > 1000000000) { showErr('Số tiền quá lớn, kiểm tra lại.', amount); return; }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang cấp…';
      try {
        await api.admin.grantCourse(st.userId, courseId, m, amt, note.value.trim());
        var c = D.courses.filter(function (x) { return x.id === courseId; })[0];
        var who = profileName(st.userId);
        var uid = st.userId;
        close();
        await load();
        F.status = 'tat-ca';
        F.q = '';
        search.value = '';
        if (F.course && F.course !== courseId) F.course = '';
        F.sel = uid + '|' + courseId;
        update();
        ql.toast('Đã thêm ' + who + ' vào ' + (c ? c.title : 'khóa học'));
      } catch (e) {
        showErr(ql.friendly(e));
        submitBtn.disabled = false;
        submitBtn.textContent = 'Cấp khóa';
      }
    });

    dlg.appendChild(form);
    dlg.addEventListener('close', function () {
      dlg.remove();
      if (opener && document.contains(opener)) opener.focus();
    });
    document.body.appendChild(dlg);
    renderWho();
    dlg.showModal();
    (st.userId ? courseSel : q).focus();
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
