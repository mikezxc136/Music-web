/* API giả để test giao diện khu quản lý, không gọi mạng. */
(function () {
  var now = Date.now(), day = 86400000;
  function ago(ms) { return new Date(now - ms).toISOString(); }
  function uid(n) { return '00000000-0000-4000-8000-' + String(n).padStart(12, '0'); }
  var C1 = uid(101), C2 = uid(102);
  var courses = [
    { id: C1, slug: 'khoa-co-ban', kind: 'basic', title: 'Khóa cơ bản', summary: 'Cho người mới', description: '', price_vnd: 990000, status: 'published', teacher_id: null, sort_order: 1, created_at: ago(30*day) },
    { id: C2, slug: 'khoa-nang-cao', kind: 'advanced', title: 'Khóa nâng cao', summary: '', description: '', price_vnd: null, status: 'draft', teacher_id: null, sort_order: 2, created_at: ago(30*day) }
  ];
  var titles1 = ['Hơi thở và tư thế hát', 'Khẩu hình và phát âm', 'Cao độ và cảm âm', 'Nhịp phách cơ bản', 'Hoàn thiện bài hát đầu tiên'];
  var lessons = titles1.map(function (t, i) { return { id: uid(200 + i), course_id: C1, position: i + 1, title: t, summary: '', duration_seconds: 600 + i * 60, is_free_preview: i === 0, is_published: true, lesson_videos: i < 2 ? { provider: 'bunny', video_ref: 'abc-' + i } : null }; });
  lessons.push({ id: uid(260), course_id: C2, position: 1, title: 'Mở rộng quãng giọng', summary: '', duration_seconds: null, is_free_preview: false, is_published: true, lesson_videos: null });
  lessons.push({ id: uid(261), course_id: C2, position: 2, title: 'Bài nháp nâng cao', summary: '', duration_seconds: null, is_free_preview: false, is_published: false, lesson_videos: null });
  var ADMIN = uid(1);
  var profiles = [
    { id: ADMIN, role: 'admin', full_name: 'Thanh Vân', email: 'admin@example.com', phone: null, created_at: ago(40*day) },
    { id: uid(2), role: 'student', full_name: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: '0900000001', created_at: ago(14*day) },
    { id: uid(3), role: 'student', full_name: 'Trần Quốc Bảo', email: 'bao@example.com', phone: null, created_at: ago(30*day) },
    { id: uid(4), role: 'student', full_name: 'Lê Thu Hà', email: 'ha@example.com', phone: null, created_at: ago(21*day) },
    { id: uid(5), role: 'student', full_name: '', email: 'chuamua@example.com', phone: null, created_at: ago(2*day) }
  ];
  var enrollments = [
    { user_id: uid(2), course_id: C1, order_id: null, created_at: ago(14*day) },
    { user_id: uid(3), course_id: C1, order_id: null, created_at: ago(30*day) },
    { user_id: uid(4), course_id: C1, order_id: null, created_at: ago(21*day) },
    { user_id: uid(4), course_id: C2, order_id: null, created_at: ago(3*day) }
  ];
  var progress = [];
  function prog(u, l, sec, done, at) { progress.push({ user_id: u, lesson_id: l, position_seconds: sec, completed_at: done ? at : null, updated_at: at }); }
  prog(uid(2), uid(200), 600, true, ago(5*day)); prog(uid(2), uid(201), 660, true, ago(3*day)); prog(uid(2), uid(202), 720, true, ago(2*3600000)); prog(uid(2), uid(203), 252, false, ago(3600000));
  [200,201,202,203,204].forEach(function (n, i) { prog(uid(3), uid(n), 600, true, ago((10 - i) * day)); });
  prog(uid(4), uid(200), 600, true, ago(9*day));
  var orders = [{ id: uid(900), code: 'HDHABCDEFGH', user_id: uid(5), course_id: C1, amount_vnd: 990000, status: 'pending', expires_at: new Date(now + day).toISOString(), created_at: ago(3600000) }];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function wait(v) { return new Promise(function (r) { setTimeout(function () { r(clone(v)); }, 30); }); }
  function fail(code, message) { var e = new Error(message); e.code = code; return Promise.reject(e); }
  var logged = sessionStorage.getItem('fake-login') === '1';
  var me = sessionStorage.getItem('fake-user') || ADMIN;   // test đặt 'fake-user' để đăng nhập bằng học viên
  function myProfile() { return profiles.filter(function (p) { return p.id === me; })[0]; }
  window.__fakeCalls = [];
  function log(name, args) { window.__fakeCalls.push([name].concat(args || [])); }

  window.HDH = window.HDH || {};
  window.HDH.api = {
    isConfigured: function () { return true; },
    signIn: function (email, pw) {
      log('signIn', [email]);
      if (pw !== 'dung-mat-khau') return fail('', 'Invalid login credentials');
      me = /^admin/.test(email) ? ADMIN : uid(2);
      sessionStorage.setItem('fake-login', '1'); sessionStorage.setItem('fake-user', me); logged = true; return wait({});
    },
    signOut: function () { sessionStorage.removeItem('fake-login'); logged = false; return wait(null); },
    getUser: function () { return wait(logged ? { id: me, email: myProfile().email } : null); },
    getMyProfile: function () { return wait(logged ? myProfile() : null); },
    signUp: function (email, pw, name, phone, redirectTo) {
      log('signUp', [email, name, phone, redirectTo]);
      if (email === 'trung@example.com') return wait({ user: { identities: [] }, session: null });
      if (sessionStorage.getItem('fake-autoconfirm') === '1') {
        sessionStorage.setItem('fake-login', '1'); sessionStorage.setItem('fake-user', uid(5)); return wait({ user: { identities: [{}] }, session: {} });
      }
      return wait({ user: { identities: [{}] }, session: null });
    },
    requestPasswordReset: function (email, redirectTo) { log('requestPasswordReset', [email, redirectTo]); return wait({}); },
    updatePassword: function (pw) { log('updatePassword'); if (!logged) return fail('', 'Auth session missing!'); return wait({}); },
    onAuthEvent: function (cb) {
      if (/type=recovery/.test(location.hash)) { sessionStorage.setItem('fake-login', '1'); logged = true; setTimeout(function () { cb('PASSWORD_RECOVERY', {}); }, 50); }
      return { data: { subscription: { unsubscribe: function () {} } } };
    },
    updateMyProfile: function (f) { log('updateMyProfile', [f]); Object.assign(myProfile(), { full_name: f.full_name, phone: f.phone }); return wait(myProfile()); },
    listMyCourses: function () {
      return wait(enrollments.filter(function (e) { return e.user_id === me; }).map(function (e) {
        return { created_at: e.created_at, courses: courses.filter(function (c) { return c.id === e.course_id; })[0] };
      }));
    },
    listMyProgress: function () { return wait(progress.filter(function (p) { return p.user_id === me; })); },
    listLessons: function (cid) {
      return wait(lessons.filter(function (l) { return l.course_id === cid && l.is_published; }).map(function (l) {
        return { id: l.id, position: l.position, title: l.title, summary: l.summary, duration_seconds: l.duration_seconds, is_free_preview: l.is_free_preview };
      }));
    },
    admin: {
      listCourses: function () { return wait(courses); },
      getCourse: function (slug) { return wait(courses.filter(function (c) { return c.slug === slug; })[0] || null); },
      createCourse: function (f) { log('createCourse', [f]); var c = Object.assign({ id: uid(150 + courses.length), price_vnd: null, status: 'draft', created_at: new Date().toISOString() }, f); courses.push(c); return wait(c); },
      updateCourse: function (id, f) { log('updateCourse', [id, f]); var c = courses.filter(function (x) { return x.id === id; })[0];
        if (f.status === 'published' && (f.price_vnd === null || f.price_vnd === undefined)) return fail('23514', 'new row for relation "courses" violates check constraint "published_needs_price"');
        Object.assign(c, f); return wait(c); },
      listLessons: function (cid) { return wait(lessons.filter(function (l) { return !cid || l.course_id === cid; }).sort(function (a, b) { return a.position - b.position; })); },
      createLesson: function (cid, pos, title) { log('createLesson', [cid, pos, title]); var l = { id: uid(300 + lessons.length), course_id: cid, position: pos, title: title, summary: '', duration_seconds: null, is_free_preview: false, is_published: false, lesson_videos: null }; lessons.push(l); var r = clone(l); delete r.lesson_videos; return wait(r); },
      updateLesson: function (id, f) { log('updateLesson', [id, f]); var l = lessons.filter(function (x) { return x.id === id; })[0]; Object.assign(l, f); var r = clone(l); delete r.lesson_videos; return wait(r); },
      deleteLesson: function (id) { log('deleteLesson', [id]); lessons = lessons.filter(function (x) { return x.id !== id; }); return wait({ id: id }); },
      reorderLessons: function (cid, ids) { log('reorderLessons', [cid, ids]); ids.forEach(function (id, i) { lessons.filter(function (x) { return x.id === id; })[0].position = i + 1; }); return wait(null); },
      listProfiles: function () { return wait(profiles); },
      listEnrollments: function () { return wait(enrollments); },
      setRole: function (id, role) { log('setRole', [id, role]); profiles.filter(function (p) { return p.id === id; })[0].role = role; return wait({ id: id, role: role }); },
      grantCourse: function (u, c) { log('grantCourse', [u, c]); enrollments.push({ user_id: u, course_id: c, order_id: null, created_at: new Date().toISOString() }); return wait({}); },
      listProgress: function () { return wait(progress); },
      listOrders: function (s) { return wait(orders.filter(function (o) { return !s || o.status === s; })); }
    }
  };
})();
