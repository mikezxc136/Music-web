/* Khu quản lý — Tổng quan. */
(async function () {
  'use strict';
  var ql = window.HDH.ql, api = window.HDH.api, h = ql.h;

  var ctx = await ql.guard();
  if (!ctx) return;

  var data;
  try {
    var r = await Promise.all([
      api.admin.listCourses(),
      api.admin.listLessons(),
      api.admin.listEnrollments(),
      api.admin.listProgress(),
      api.admin.listProfiles(),
      ctx.isAdmin ? api.admin.listOrders('pending') : Promise.resolve([])
    ]);
    data = { courses: r[0], lessons: r[1], enrollments: r[2], progress: r[3], profiles: r[4], pending: r[5] };
  } catch (e) {
    ql.fatal(e);
    return;
  }

  var rows = ql.enrollmentStats(data);
  var courseById = {}, profileById = {}, lessonById = {};
  data.courses.forEach(function (c) { courseById[c.id] = c; });
  data.profiles.forEach(function (p) { profileById[p.id] = p; });
  data.lessons.forEach(function (l) { lessonById[l.id] = l; });
  var pending = data.pending.filter(function (o) { return new Date(o.expires_at) > new Date(); });

  function videoOf(l) {
    var v = l.lesson_videos;
    return Array.isArray(v) ? v[0] : v;
  }
  function unique(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }

  /* ---------- Đầu trang ---------- */
  var head = h('header', { class: 'ql-head' },
    h('div', { class: 'ql-head-text' },
      h('h1', { class: 'ql-title', text: 'Chào ' + ctx.name }),
      h('p', { class: 'ql-sub', text: 'Tình hình các khóa học và học viên của bạn.' })),
    h('div', { class: 'ql-actions' },
      h('a', { class: 'btn btn-outline btn-sm', href: '../index.html', text: 'Xem trang web' }),
      h('a', { class: 'btn btn-accent btn-sm', href: 'khoa-hoc.html' }, ql.icon('plus'), 'Soạn bài học')));

  /* ---------- Chỉ số ---------- */
  var students = unique(data.enrollments.map(function (e) { return e.user_id; }));
  var newStudents = unique(data.enrollments.filter(function (e) { return ql.daysSince(e.created_at) <= 7; })
    .map(function (e) { return e.user_id; }));
  var withLessons = rows.filter(function (x) { return x.total > 0; });
  var avg = withLessons.length ? Math.round(withLessons.reduce(function (s, x) { return s + x.pct; }, 0) / withLessons.length) : null;
  var finished = rows.filter(function (x) { return x.finished; }).length;
  var drafts = data.lessons.filter(function (l) { return !l.is_published; }).length;

  function stat(label, value, note) {
    return h('div', { class: 'stat' },
      h('span', { class: 'stat-label', text: label }),
      h('span', { class: 'stat-value', text: value }),
      h('span', { class: 'stat-note', text: note }));
  }
  var stats = h('div', { class: 'stats' },
    stat('Tổng học viên', String(students.length), newStudents.length ? '+' + newStudents.length + ' trong 7 ngày qua' : 'đã ghi danh ít nhất một khóa'),
    stat('Tiến độ trung bình', avg === null ? '—' : avg + '%', 'trên tất cả khóa học'),
    stat('Hoàn thành khóa', String(finished), 'lượt học viên học hết khóa'),
    ctx.isAdmin
      ? stat('Đơn chờ thanh toán', String(pending.length), 'trang đơn hàng sắp có')
      : stat('Bài học nháp', String(drafts), 'chưa đăng cho học viên'));

  /* ---------- Khóa học ---------- */
  var coursesCard = h('section', { class: 'card', 'aria-labelledby': 'tq-khoa' },
    h('div', { class: 'card-head' },
      h('h2', { class: 'card-title', id: 'tq-khoa', text: ctx.isAdmin ? 'Khóa học' : 'Khóa học của tôi' }),
      h('a', { class: 'link', href: 'khoa-hoc.html', text: 'Tất cả khóa học' })));
  if (!data.courses.length) {
    coursesCard.appendChild(h('p', { class: 'empty', text: 'Chưa có khóa học nào. Vào mục Khóa học để tạo khóa đầu tiên.' }));
  }
  data.courses.forEach(function (c) {
    var ls = data.lessons.filter(function (l) { return l.course_id === c.id; });
    var pub = ls.filter(function (l) { return l.is_published; }).length;
    var cr = rows.filter(function (x) { return x.courseId === c.id; });
    var cAvg = cr.length ? Math.round(cr.reduce(function (s, x) { return s + x.pct; }, 0) / cr.length) : null;
    coursesCard.appendChild(h('div', { class: 'row-line' },
      h('div', { class: 'row-line-main' },
        h('div', { class: 'row-line-name' }, h('span', { text: c.title }), ql.statusTag(c.status)),
        h('span', { class: 'muted small', text: pub + ' bài đã đăng · ' + (ls.length - pub) + ' nháp · ' + cr.length + ' học viên' })),
      h('div', { class: 'row-line-bar' },
        h('span', { text: cAvg === null ? 'Chưa có học viên' : 'Tiến độ trung bình ' + cAvg + '%' }),
        ql.bar(cAvg || 0)),
      h('a', { class: 'btn btn-outline btn-sm', href: 'khoa-hoc.html?khoa=' + encodeURIComponent(c.slug), text: 'Soạn bài' })));
  });

  /* ---------- Học viên dừng ở bài nào ---------- */
  var chartCourse = null, best = 0;
  data.courses.forEach(function (c) {
    var n = data.enrollments.filter(function (e) { return e.course_id === c.id; }).length;
    if (n > best) { best = n; chartCourse = c; }
  });
  var chart = h('section', { class: 'card', 'aria-labelledby': 'tq-chart' });
  chart.appendChild(h('div', { class: 'card-head' },
    h('h2', { class: 'card-title', id: 'tq-chart', text: 'Học viên dừng ở bài nào?' + (chartCourse ? ' · ' + chartCourse.title : '') })));
  if (!chartCourse) {
    chart.appendChild(h('p', { class: 'empty', text: 'Chưa có học viên để thống kê. Khi học viên bắt đầu học, biểu đồ sẽ hiện ở đây.' }));
  } else {
    chart.appendChild(h('p', { class: 'muted small', style: 'margin: 0 0 8px', text: 'Tỉ lệ học viên đã xem xong từng bài. Bài tụt mạnh là chỗ nên xem lại cách giảng hoặc chia nhỏ.' }));
    var enrolledHere = rows.filter(function (x) { return x.courseId === chartCourse.id; });
    data.lessons.filter(function (l) { return l.course_id === chartCourse.id && l.is_published; })
      .sort(function (a, b) { return a.position - b.position; })
      .forEach(function (l, i) {
        var doneN = enrolledHere.filter(function (x) {
          return x.steps.some(function (s) { return s.lesson.id === l.id && s.state === 'done'; });
        }).length;
        var pct = enrolledHere.length ? Math.round(doneN * 100 / enrolledHere.length) : 0;
        chart.appendChild(h('div', { class: 'chart-row' },
          h('span', { class: 'chart-label' }, h('strong', { text: 'Bài ' + (i + 1) }), ' · ' + l.title),
          h('div', { class: 'chart-bar' }, ql.bar(pct, true), h('span', { class: 'chart-value', text: pct + '%' }))));
      });
  }

  /* ---------- Cần chú ý ---------- */
  var alerts = h('section', { class: 'card', 'aria-labelledby': 'tq-alert' },
    h('h2', { class: 'card-title', id: 'tq-alert', style: 'margin-bottom: 12px', text: 'Cần chú ý' }));
  var alertCount = 0;
  function alertItem(iconName, warn, title, desc, extra, link) {
    alertCount++;
    alerts.appendChild(h('div', { class: 'alert-item' },
      h('span', { class: warn ? 'alert-icon warn' : 'alert-icon' }, ql.icon(iconName, 20)),
      h('div', { class: 'alert-body' },
        h('span', { class: 'alert-title', text: title }),
        desc ? h('span', { class: 'muted small', text: desc }) : null,
        extra || null,
        link ? h('a', { class: 'link', href: link.href, text: link.text }) : null)));
  }
  var idleMap = {};
  rows.filter(function (x) { return x.inactive; }).forEach(function (x) {
    var d = Math.floor(ql.daysSince(x.last || x.enrolledAt));
    if (!idleMap[x.userId] || idleMap[x.userId] < d) idleMap[x.userId] = d;
  });
  var idle = Object.keys(idleMap).sort(function (a, b) { return idleMap[b] - idleMap[a]; });
  if (idle.length) {
    alertItem('clock', true, idle.length + ' học viên lâu chưa học', 'Không vào học từ 7 ngày trở lên.',
      h('ul', { class: 'mini-list' }, idle.slice(0, 3).map(function (id) {
        return h('li', null, h('span', { text: ql.displayName(profileById[id]) }), h('span', { class: 'muted', text: idleMap[id] + ' ngày' }));
      })),
      { href: 'hoc-vien.html?tinh-trang=lau-chua-hoc', text: 'Xem tất cả →' });
  }
  var noVideo = data.lessons.filter(function (l) { var v = videoOf(l); return l.is_published && !(v && v.playback_id); });
  if (noVideo.length) {
    alertItem('video', true, noVideo.length + ' bài đã đăng chưa có video',
      'Học viên thấy bài nhưng chưa xem được. Mở bài trong mục Khóa học để tải video lên.',
      h('ul', { class: 'mini-list' }, noVideo.slice(0, 3).map(function (l) {
        var c = courseById[l.course_id];
        return h('li', null, h('span', { text: (c ? c.title + ' · ' : '') + l.title }));
      })), null);
  }
  if (ctx.isAdmin && pending.length) {
    alertItem('receipt', false, pending.length + ' đơn chờ thanh toán', 'Đơn đã tạo nhưng chưa nhận được tiền.', null, null);
  }
  if (!alertCount) alerts.appendChild(h('p', { class: 'empty', text: 'Không có việc gì cần xử lý.' }));

  /* ---------- Hoạt động gần đây ---------- */
  var events = [];
  data.progress.forEach(function (p) {
    if (!p.completed_at) return;
    var l = lessonById[p.lesson_id], c = l && courseById[l.course_id];
    events.push({ at: p.completed_at, who: p.user_id, text: ' xem xong ' + (l ? l.title : 'một bài học') + (c ? ' · ' + c.title : '') });
  });
  data.enrollments.forEach(function (e) {
    var c = courseById[e.course_id];
    events.push({ at: e.created_at, who: e.user_id, text: ' được ghi danh ' + (c ? c.title : 'một khóa học') });
  });
  data.profiles.forEach(function (p) {
    if (p.role === 'student') events.push({ at: p.created_at, who: p.id, text: ' tạo tài khoản' });
  });
  events.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
  var feed = h('section', { class: 'card', 'aria-labelledby': 'tq-feed' },
    h('h2', { class: 'card-title', id: 'tq-feed', style: 'margin-bottom: 4px', text: 'Hoạt động gần đây' }));
  if (!events.length) feed.appendChild(h('p', { class: 'empty', text: 'Chưa có hoạt động nào.' }));
  else feed.appendChild(h('ol', { class: 'feed' }, events.slice(0, 6).map(function (ev) {
    return h('li', null,
      h('span', null, h('strong', { text: ql.displayName(profileById[ev.who]) }), ev.text),
      h('span', { class: 'muted small', text: ql.timeAgo(ev.at) }));
  })));

  ql.root().replaceChildren(head, stats,
    h('div', { class: 'cols' },
      h('div', { class: 'col-main' }, coursesCard, chart),
      h('div', { class: 'col-side' }, alerts, feed)));
})();
