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
  var lessons = titles1.map(function (t, i) { return { id: uid(200 + i), course_id: C1, position: i + 1, title: t, summary: '', duration_seconds: 600 + i * 60, is_free_preview: i === 0, is_published: true, lesson_videos: (i < 2 || i === 3) ? { provider: 'mux', status: 'ready', playback_id: 'pb-' + i, duration_seconds: 600 + i * 60, error_message: null }
    : (i === 2 ? { provider: 'mux', status: 'processing', playback_id: null, duration_seconds: null, error_message: null } : null) }; });
  lessons.push({ id: uid(260), course_id: C2, position: 1, title: 'Mở rộng quãng giọng', summary: '', duration_seconds: null, is_free_preview: false, is_published: true, lesson_videos: null });
  lessons.push({ id: uid(261), course_id: C2, position: 2, title: 'Bài nháp nâng cao', summary: '', duration_seconds: null, is_free_preview: false, is_published: false, lesson_videos: null });
  var ADMIN = uid(1);
  var profiles = [
    { id: ADMIN, role: 'admin', full_name: 'Thanh Vân', email: 'admin@example.com', phone: null, created_at: ago(40*day) },
    { id: uid(2), role: 'student', full_name: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: '0900000001', created_at: ago(14*day) },
    { id: uid(3), role: 'student', full_name: 'Trần Quốc Bảo', email: 'bao@example.com', phone: '0912 345 678', created_at: ago(30*day) },
    { id: uid(4), role: 'student', full_name: 'Lê Thu Hà', email: 'ha@example.com', phone: null, created_at: ago(21*day) },
    { id: uid(5), role: 'student', full_name: '', email: 'chuamua@example.com', phone: null, created_at: ago(2*day) }
  ];
  var enrollments = [
    { user_id: uid(2), course_id: C1, order_id: uid(901), created_at: ago(14*day) },
    { user_id: uid(3), course_id: C1, order_id: null, created_at: ago(30*day), granted_by: uid(1), grant_method: 'chuyen_khoan', grant_amount_vnd: 990000, grant_note: 'CK Vietcombank, đã xác nhận qua Zalo' },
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
  function vfail(code, message) { var e = new Error(message); e.code = code; e.vi = true; return new Promise(function (_, rej) { setTimeout(function () { rej(e); }, 30); }); }
  function courseOf(l) { return courses.filter(function (c) { return c.id === l.course_id; })[0]; }
  function enrolledIn(cid) { return enrollments.some(function (e) { return e.user_id === me && e.course_id === cid; }); }
  function isStaff() { var p = logged && myProfile(); return Boolean(p && (p.role === 'admin' || p.role === 'teacher')); }
  // Gửi file thật bằng XHR như api.js (test chặn địa chỉ /__fake-upload/ và trả 200).
  function REAL_UPLOAD(url, file, onProgress) {
    var xhr = new XMLHttpRequest();
    var done = new Promise(function (resolve, reject) {
      xhr.open('PUT', url);
      xhr.upload.onprogress = function (ev) { if (onProgress) onProgress(ev.loaded, ev.lengthComputable ? ev.total : file.size); };
      xhr.onload = function () { if (xhr.status < 300) resolve(); else { var e = new Error('Mux không nhận file (mã ' + xhr.status + ').'); e.vi = true; reject(e); } };
      xhr.onerror = function () { var e = new Error('Mất kết nối khi đang tải video.'); e.vi = true; reject(e); };
      xhr.onabort = function () { var e = new Error('Đã hủy tải lên.'); e.code = 'ABORTED'; e.vi = true; reject(e); };
      xhr.send(file);
    });
    return { done: done, abort: function () { xhr.abort(); } };
  }
  var logged = sessionStorage.getItem('fake-login') === '1';
  var me = sessionStorage.getItem('fake-user') || ADMIN;   // test đặt 'fake-user' để đăng nhập bằng học viên
  function myProfile() { return profiles.filter(function (p) { return p.id === me; })[0]; }
  window.__fakeCalls = [];
  // Test giả lập webhook của Mux: __fakeSetVideo(mãBài, { status: 'ready', playback_id: ... })
  window.__fakeSetVideo = function (id, v) { var l = lessons.filter(function (x) { return x.id === id; })[0]; l.lesson_videos = v ? Object.assign({}, l.lesson_videos || {}, v) : null; if (v && v.duration_seconds) l.duration_seconds = v.duration_seconds; };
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
      return wait(lessons.filter(function (l) { return l.course_id === cid && (l.is_published || isStaff()); }).map(function (l) {
        return { id: l.id, position: l.position, title: l.title, summary: l.summary, duration_seconds: l.duration_seconds, is_free_preview: l.is_free_preview, is_published: l.is_published };
      }));
    },
    getLesson: function (id) {
      var l = lessons.filter(function (x) { return x.id === id; })[0];
      if (!l) return wait(null);
      var c = courseOf(l);
      var visible = isStaff() || (l.is_published && (c.status === 'published' || enrolledIn(c.id)));
      if (!visible) return wait(null);
      return wait({ id: l.id, course_id: l.course_id, position: l.position, title: l.title, summary: l.summary, duration_seconds: l.duration_seconds,
        is_free_preview: l.is_free_preview, is_published: l.is_published, courses: { id: c.id, slug: c.slug, kind: c.kind, title: c.title, status: c.status } });
    },
    // Giống can_view_lesson + Edge Function mux-playback.
    getPlayback: function (id) {
      log('getPlayback', [id]);
      var l = lessons.filter(function (x) { return x.id === id; })[0];
      var c = l && courseOf(l);
      var ok = l && (isStaff() || (l.is_published && l.is_free_preview && c.status === 'published') || (l.is_published && enrolledIn(c.id)));
      if (!ok) return vfail('NO_ACCESS', 'Bài này dành cho học viên đã mua khóa học.');
      var v = l.lesson_videos;
      if (!v || !v.playback_id) return vfail('NO_VIDEO', 'Bài học này chưa có video.');
      return wait({ playback_id: v.playback_id, stream_url: window.FAKE_VIDEO_URL || 'tests/anh/hls/index.m3u8?token=gia', poster_url: (location.pathname.indexOf('/quan-ly/') >= 0 ? '../' : '') + 'assets/img/logo.png', duration_seconds: v.duration_seconds });
    },
    saveProgress: function (id, pos, done) {
      log('saveProgress', [id, pos, done]);
      if (!logged) return fail('P0001', 'Bạn cần đăng nhập');
      var p = progress.filter(function (x) { return x.user_id === me && x.lesson_id === id; })[0];
      if (!p) { p = { user_id: me, lesson_id: id, position_seconds: 0, completed_at: null }; progress.push(p); }
      p.position_seconds = pos; p.updated_at = new Date().toISOString();
      if (done && !p.completed_at) p.completed_at = p.updated_at;
      return wait(null);
    },
    admin: {
      getLessonVideo: function (id) { var l = lessons.filter(function (x) { return x.id === id; })[0]; return wait(l ? l.lesson_videos : null); },
      createVideoUpload: function (id) {
        log('createVideoUpload', [id]);
        if (sessionStorage.getItem('fake-mux-down') === '1') return vfail('MUX_ERROR', 'Mux chưa nhận tạo phiên tải lên. Kiểm tra Access Token của Mux.');
        var l = lessons.filter(function (x) { return x.id === id; })[0];
        l.lesson_videos = Object.assign({}, l.lesson_videos || {}, { provider: 'mux', status: 'uploading', error_message: null });
        return wait({ upload_url: location.origin + '/__fake-upload/' + id });
      },
      deleteVideo: function (id) { log('deleteVideo', [id]); lessons.filter(function (x) { return x.id === id; })[0].lesson_videos = null; return wait({ ok: true }); },
      uploadVideoFile: REAL_UPLOAD,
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
      // Giống RPC admin_grant_course (migration 0005)
      grantCourse: function (u, c, m, amt, note) {
        log('grantCourse', [u, c, m, amt, note]);
        var pr = myProfile();
        if (!pr || pr.role !== 'admin') return fail('P0001', 'Chỉ quản trị viên được cấp khóa học');
        if (enrollments.some(function (e) { return e.user_id === u && e.course_id === c; })) return fail('P0001', 'Học viên đã có khóa này rồi');
        enrollments.push({ user_id: u, course_id: c, order_id: null, created_at: new Date().toISOString(), granted_by: me,
          grant_method: m, grant_amount_vnd: m === 'mien_phi' ? 0 : amt, grant_note: note || null });
        orders.forEach(function (o) { if (o.user_id === u && o.course_id === c && o.status === 'pending') o.status = 'cancelled'; });
        return wait({});
      },
      revokeCourse: function (u, c, note) {
        log('revokeCourse', [u, c, note]);
        var i = enrollments.findIndex(function (e) { return e.user_id === u && e.course_id === c; });
        if (i < 0) return fail('P0001', 'Học viên không có khóa này');
        enrollments.splice(i, 1);
        return wait(null);
      },
      listProgress: function () { return wait(progress); },
      listOrders: function (s) { return wait(orders.filter(function (o) { return !s || o.status === s; })); }
    }
  };
})();
