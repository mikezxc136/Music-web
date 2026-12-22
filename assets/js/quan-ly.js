/* Dùng chung cho khu quản lý: kiểm tra đăng nhập, dựng phần tử, định dạng, tính tiến độ.
   Nạp sau supabase-js → config.js → api.js. Xuất ra window.HDH.ql.
   Mọi nội dung lấy từ database đều đưa vào trang bằng textContent (hàm h), không dùng innerHTML. */
(function () {
  'use strict';

  var api = window.HDH.api;

  /* ---------- Dựng phần tử ---------- */
  // h('a', { class: 'btn', href: 'x', text: 'Chữ', onclick: fn }, con1, [con2, con3])
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(el, c); }); return; }
    el.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  var ICONS = {
    plus: 'M12 5v14M5 12h14',
    check: 'M5 12.5l4.5 4.5L19 7',
    clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
    upload: 'M12 15V4M7 9l5-5 5 5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    up: 'M12 19V5M6 11l6-6 6 6',
    down: 'M12 5v14M6 13l6 6 6-6',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
    video: 'M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9l5 3-5 3z',
    file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5',
    grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    play: 'M8 5l12 7-12 7z',
    left: 'M15 6l-6 6 6 6',
    right: 'M9 6l6 6-6 6',
    x: 'M6 6l12 12M18 6L6 18',
    'user-plus': 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M19 8v6M16 11h6',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1'
  };
  function icon(name, size) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    var s = String(size || 18);
    svg.setAttribute('width', s); svg.setAttribute('height', s);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', name === 'play' ? 'currentColor' : 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'grip' ? '3.2' : '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICONS[name] || '');
    svg.appendChild(p);
    return svg;
  }

  /* ---------- Định dạng ---------- */
  var KIND = { basic: 'Khóa cơ bản', advanced: 'Khóa nâng cao', song: 'Học theo bài hát' };
  var STATUS = {
    draft: { label: 'Nháp', cls: 'tag tag-draft' },
    published: { label: 'Đang mở bán', cls: 'tag tag-ok' },
    archived: { label: 'Ngừng bán', cls: 'tag tag-soft' }
  };
  var ROLE = { admin: 'Quản trị', teacher: 'Giáo viên', student: 'Học viên' };
  // Hình thức khi admin cấp khóa tay (khớp CHECK trong migration 0005).
  var GRANT_METHOD = { chuyen_khoan: 'Chuyển khoản', tien_mat: 'Tiền mặt', mien_phi: 'Miễn phí / tặng', khac: 'Khác' };

  function statusTag(status) {
    var s = STATUS[status] || STATUS.draft;
    return h('span', { class: s.cls, text: s.label });
  }
  function fmtVnd(n) {
    return typeof n === 'number' ? n.toLocaleString('vi-VN') + ' đ' : 'Chưa đặt giá';
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDuration(sec) {
    if (sec === null || sec === undefined || isNaN(sec)) return '';
    sec = Math.max(0, Math.round(sec));
    var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return hh ? hh + ':' + pad2(mm) + ':' + pad2(ss) : mm + ':' + pad2(ss);
  }
  // "12:40" → 760, "1:02:05" → 3725, "12" → 720 (phút). Trống → null. Sai → NaN.
  function parseDuration(text) {
    text = String(text || '').trim();
    if (!text) return null;
    if (/^\d+$/.test(text)) return Number(text) * 60;
    var m = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (!m || Number(m[3]) > 59) return NaN;
    return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  function daysSince(iso) {
    if (!iso) return Infinity;
    return (Date.now() - new Date(iso).getTime()) / 86400000;
  }
  function timeAgo(iso) {
    if (!iso) return '';
    var diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60) return 'Vừa xong';
    if (diff < 3600) return Math.floor(diff / 60) + ' phút trước';
    if (diff < 86400) return Math.floor(diff / 3600) + ' giờ trước';
    var d = Math.floor(diff / 86400);
    if (d === 1) return 'Hôm qua';
    if (d < 30) return d + ' ngày trước';
    return new Date(iso).toLocaleDateString('vi-VN');
  }
  function displayName(p) {
    if (!p) return 'Học viên';
    if (p.full_name && p.full_name.trim()) return p.full_name.trim();
    if (p.email) return p.email.split('@')[0];
    return 'Học viên';
  }
  function initials(name) {
    var w = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return '?';
    if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
    return (w[w.length - 2][0] + w[w.length - 1][0]).toUpperCase();
  }
  // "Khóa Cơ Bản Đặc Biệt" → "khoa-co-ban-dac-biet"
  function slugify(text) {
    var s = String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
    return s || 'khoa-hoc';
  }
  function param(name) { return new URLSearchParams(location.search).get(name); }

  /* ---------- Lỗi dễ hiểu ---------- */
  var MIGRATION_MSG = 'Database chưa có bản cập nhật mới nhất. Hãy chạy các file còn thiếu trong ' +
    'supabase/migrations (theo thứ tự số) ở Supabase → SQL Editor, rồi tải lại trang.';
  function friendly(e) {
    var code = (e && e.code) || '';
    var msg = String((e && e.message) || e || '');
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    if (e && e.vi) return msg;  // Lỗi từ Edge Function / tải video: đã là câu tiếng Việt
    if (code === 'NO_ROWS' || code === 'P0001') return msg;
    if (code === '42703' || code === 'PGRST204' || code === 'PGRST202' || code === 'PGRST200' ||
        /is_published|reorder_lessons|column profiles\.email|profiles\.email|grant_method|admin_grant_course|admin_revoke_course/.test(msg)) return MIGRATION_MSG;
    if (code === '42501' || /permission denied|row-level security/i.test(msg)) return 'Bạn không có quyền thực hiện thao tác này.';
    if (code === '23514' && /published_needs_price/.test(msg)) return 'Chưa mở bán được: khóa học cần có giá trước.';
    if (code === '23514' && /slug/.test(msg)) return 'Đường dẫn khóa học chỉ gồm chữ thường không dấu, số và dấu gạch ngang.';
    if (code === '23514') return 'Dữ liệu chưa hợp lệ: ' + msg;
    if (code === '23505' && /slug/.test(msg)) return 'Đã có khóa học trùng tên đường dẫn, hãy đổi tên khóa.';
    if (code === '23505' && /enrollments/.test(msg)) return 'Học viên đã có khóa học này rồi.';
    if (code === '23505' && /position/.test(msg)) return 'Thứ tự bài học vừa thay đổi ở nơi khác, hãy tải lại trang.';
    if (code === '23505') return 'Dữ liệu bị trùng: ' + msg;
    if (code === 'PGRST116') return 'Không tìm thấy dữ liệu, hoặc bạn không có quyền xem.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    if (/Invalid login credentials/i.test(msg)) return 'Email hoặc mật khẩu không đúng.';
    if (/Email not confirmed/i.test(msg)) return 'Email chưa được xác nhận. Mở thư xác nhận trong hộp thư (kể cả mục Spam) rồi đăng nhập lại.';
    if (/User already registered|already been registered/i.test(msg)) return 'Email này đã có tài khoản. Hãy đăng nhập, hoặc dùng Quên mật khẩu.';
    if (/sending confirmation|sending recovery|Email address not authorized|sending .*email/i.test(msg)) {
      return 'Hệ thống chưa gửi được email. Vui lòng thử lại sau, hoặc liên hệ 0985 506 205 để được hỗ trợ.';
    }
    if (/Password should be at least (\d+)/i.test(msg)) return 'Mật khẩu cần ít nhất ' + msg.match(/at least (\d+)/i)[1] + ' ký tự.';
    if (/weak|pwned|known to be/i.test(msg) && /password/i.test(msg)) return 'Mật khẩu quá dễ đoán, hãy chọn mật khẩu khác.';
    if (/should be different from the old password/i.test(msg)) return 'Mật khẩu mới phải khác mật khẩu cũ.';
    if (/invalid format|validate email/i.test(msg)) return 'Email không hợp lệ.';
    if (/Auth session missing|JWT expired|refresh token/i.test(msg) || code === 'NO_SESSION') return 'Phiên đăng nhập đã hết, hãy đăng nhập lại.';
    if (/only request this after|rate limit|too many/i.test(msg)) return 'Bạn thao tác quá nhanh hoặc quá nhiều lần, vui lòng đợi một lát rồi thử lại.';
    return msg ? 'Có lỗi xảy ra: ' + msg : 'Có lỗi xảy ra, vui lòng thử lại.';
  }

  /* ---------- Thông báo nhỏ ---------- */
  var toastTimer;
  function toast(message, isError) {
    var el = document.getElementById('toast');
    if (!el) { el = h('div', { class: 'toast', id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(el); }
    el.textContent = message;
    el.classList.toggle('error', Boolean(isError));
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, isError ? 5000 : 2600);
  }

  function root() { return document.getElementById('ql-root'); }
  function fatal(e, withLogout) {
    var box = h('div', { class: 'notice', role: 'alert' }, h('strong', { text: typeof e === 'string' ? e : friendly(e) }));
    if (withLogout) box.appendChild(h('div', null, h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: logout, text: 'Đăng xuất' })));
    root().replaceChildren(box);
  }

  /* ---------- Đăng nhập & phân quyền giao diện ---------- */
  function loginUrl() {
    var file = location.pathname.split('/').pop() || 'index.html';
    return '../dang-nhap.html?next=' + encodeURIComponent('quan-ly/' + file + location.search);
  }
  async function logout() {
    try { await api.signOut(); } catch (e) { /* vẫn chuyển trang */ }
    location.href = '../dang-nhap.html';
  }
  // Trả về { user, profile, isAdmin } hoặc null (đã chuyển trang / báo lỗi).
  // Đây chỉ là lớp giao diện: quyền thật do Row Level Security quyết định.
  async function guard() {
    var btn = document.getElementById('ql-logout');
    if (btn) btn.addEventListener('click', logout);
    try {
      if (!api.isConfigured()) throw new Error('Chưa cấu hình backend: kiểm tra assets/js/config.js.');
      var user = await api.getUser();
      if (!user) { location.replace(loginUrl()); return null; }
      var profile = await api.getMyProfile();
      var role = profile && profile.role;
      var name = displayName(profile) || user.email;
      var elName = document.getElementById('ql-user-name');
      var elRole = document.getElementById('ql-user-role');
      var elAv = document.getElementById('ql-user-avatar');
      if (elName) elName.textContent = name;
      if (elRole) elRole.textContent = ROLE[role] || '';
      if (elAv) elAv.textContent = initials(name);
      if (role !== 'admin' && role !== 'teacher') {
        root().replaceChildren(h('div', { class: 'notice', role: 'alert' },
          h('strong', { text: 'Tài khoản này là tài khoản học viên, không có quyền vào khu quản lý.' }),
          h('div', { class: 'ql-actions' },
            h('a', { class: 'btn btn-accent btn-sm', href: '../tai-khoan.html', text: 'Tới trang tài khoản' }),
            h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: logout, text: 'Đăng xuất' }))));
        return null;
      }
      return { user: user, profile: profile, isAdmin: role === 'admin', name: name };
    } catch (e) {
      fatal(e);
      return null;
    }
  }

  /* ---------- Tính tiến độ ---------- */
  // Trả về một dòng cho mỗi lượt ghi danh (học viên × khóa học).
  function enrollmentStats(data) {
    var courseById = {}, profileById = {}, lessonsByCourse = {}, prog = {};
    (data.courses || []).forEach(function (c) { courseById[c.id] = c; });
    (data.profiles || []).forEach(function (p) { profileById[p.id] = p; });
    (data.lessons || []).filter(function (l) { return l.is_published !== false; })
      .sort(function (a, b) { return a.position - b.position; })
      .forEach(function (l) { (lessonsByCourse[l.course_id] = lessonsByCourse[l.course_id] || []).push(l); });
    (data.progress || []).forEach(function (p) { prog[p.user_id + '|' + p.lesson_id] = p; });

    return (data.enrollments || []).map(function (e) {
      var lessons = lessonsByCourse[e.course_id] || [];
      var done = 0, last = null, current = null, steps = [];
      lessons.forEach(function (l) {
        var p = prog[e.user_id + '|' + l.id];
        var state = 'todo';
        if (p) {
          if (p.completed_at) { done++; state = 'done'; }
          else if (p.position_seconds > 0) { state = 'doing'; if (!current) current = l; }
          var t = p.updated_at || p.completed_at;
          if (t && (!last || new Date(t) > new Date(last))) last = t;
        }
        steps.push({ lesson: l, state: state, progress: p || null });
      });
      var total = lessons.length;
      var finished = total > 0 && done >= total;
      return {
        userId: e.user_id,
        courseId: e.course_id,
        course: courseById[e.course_id] || null,
        profile: profileById[e.user_id] || null,
        enrolledAt: e.created_at,
        enrollment: e,
        done: done, total: total,
        pct: total ? Math.round(done * 100 / total) : 0,
        last: last, current: current, steps: steps,
        finished: finished,
        inactive: !finished && total > 0 && daysSince(last || e.created_at) >= 7
      };
    });
  }

  function bar(pct, big) {
    return h('div', { class: big ? 'bar bar-lg' : 'bar', role: 'presentation' },
      h('span', { style: 'width: ' + Math.max(0, Math.min(100, pct)) + '%' }));
  }

  window.HDH.ql = {
    h: h, icon: icon, bar: bar, statusTag: statusTag,
    KIND: KIND, STATUS: STATUS, ROLE: ROLE, GRANT_METHOD: GRANT_METHOD,
    fmtVnd: fmtVnd, fmtDuration: fmtDuration, parseDuration: parseDuration,
    timeAgo: timeAgo, daysSince: daysSince, displayName: displayName, initials: initials,
    slugify: slugify, param: param,
    friendly: friendly, toast: toast, fatal: fatal, root: root,
    guard: guard, logout: logout, enrollmentStats: enrollmentStats
  };
})();
