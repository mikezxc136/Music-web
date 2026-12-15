/* Lớp gọi backend (Supabase) cho toàn bộ website.
   Cần nạp trước file này, theo đúng thứ tự:
     <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
     <script src="assets/js/config.js"></script>
     <script src="assets/js/api.js"></script>

   Trang nằm trong thư mục con (quan-ly/) thì dùng đường dẫn ../assets/js/...

   Chỉ dùng publishable key (công khai). Mọi kiểm tra quyền nằm ở Row Level Security
   trong database — xem supabase/migrations/. */
(function () {
  'use strict';

  var cfg = window.HDH_CONFIG || {};
  var client = null;

  function isConfigured() {
    return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  }

  function db() {
    if (!isConfigured()) {
      throw new Error('Chưa cấu hình backend: điền supabaseUrl và supabaseAnonKey trong assets/js/config.js');
    }
    if (/^sb_secret_/.test(cfg.supabaseAnonKey)) {
      throw new Error('Sai khóa: config.js đang chứa secret key (sb_secret_). Chỉ dùng publishable key (sb_publishable_).');
    }
    if (!client) client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    return client;
  }

  // Trả về data, hoặc ném lỗi kèm mã lỗi (err.code) để giao diện đổi sang câu tiếng Việt dễ hiểu.
  async function run(query) {
    var res = await query;
    if (res.error) {
      var err = new Error(res.error.message || 'Có lỗi xảy ra, vui lòng thử lại');
      err.code = res.error.code || '';
      err.details = res.error.details || '';
      throw err;
    }
    return res.data;
  }

  // Giống run, nhưng báo lỗi khi không có dòng nào bị ảnh hưởng (bị phân quyền chặn hoặc không tồn tại).
  async function runRows(query, message) {
    var rows = await run(query);
    if (!rows || (Array.isArray(rows) && rows.length === 0)) {
      var err = new Error(message);
      err.code = 'NO_ROWS';
      throw err;
    }
    return Array.isArray(rows) ? rows[0] : rows;
  }

  var LESSON_FIELDS = 'id, course_id, position, title, summary, duration_seconds, is_free_preview, is_published, updated_at';
  var COURSE_FIELDS = 'id, slug, kind, title, summary, description, price_vnd, status, teacher_id, cover_url, ' +
    'song_artist, song_genre, song_level, sort_order, created_at, updated_at';

  var api = {
    isConfigured: isConfigured,

    /* ----- Tài khoản ----- */
    // Đăng ký luôn tạo tài khoản học viên (database ép vai trò student).
    // redirectTo: trang mở ra khi bấm link xác nhận trong email.
    // Trả về { user, session }: session = null nghĩa là cần xác nhận email trước khi đăng nhập.
    signUp: function (email, password, fullName, phone, redirectTo) {
      return run(db().auth.signUp({
        email: email,
        password: password,
        options: { data: { full_name: fullName || '', phone: phone || '' }, emailRedirectTo: redirectTo }
      }));
    },
    // Gửi email đặt lại mật khẩu. Không báo email có tồn tại hay không.
    requestPasswordReset: function (email, redirectTo) {
      return run(db().auth.resetPasswordForEmail(email, { redirectTo: redirectTo }));
    },
    updatePassword: function (password) {
      return run(db().auth.updateUser({ password: password }));
    },
    // callback(event, session); event: 'SIGNED_IN', 'SIGNED_OUT', 'PASSWORD_RECOVERY', ...
    onAuthEvent: function (callback) {
      return db().auth.onAuthStateChange(function (event, session) { callback(event, session); });
    },
    // Chỉ sửa được họ tên và số điện thoại của chính mình.
    updateMyProfile: async function (fields) {
      var user = await api.getUser();
      if (!user) { var e = new Error('Auth session missing'); e.code = 'NO_SESSION'; throw e; }
      return runRows(db().from('profiles')
        .update({ full_name: fields.full_name, phone: fields.phone })
        .eq('id', user.id).select('id, role, full_name, email, phone'),
        'Không lưu được thông tin cá nhân.');
    },
    signIn: function (email, password) {
      return run(db().auth.signInWithPassword({ email: email, password: password }));
    },
    signOut: async function () {
      var res = await db().auth.signOut();
      if (res.error) throw new Error(res.error.message);
    },
    getUser: async function () {
      var res = await db().auth.getUser();
      return res.data ? res.data.user : null;
    },
    // Hồ sơ + vai trò ('student' | 'teacher' | 'admin') của người đang đăng nhập.
    getMyProfile: async function () {
      var user = await api.getUser();
      if (!user) return null;
      return run(db().from('profiles').select('*').eq('id', user.id).single());
    },
    onAuthChange: function (callback) {
      return db().auth.onAuthStateChange(function (_event, session) {
        callback(session ? session.user : null);
      });
    },

    /* ----- Khóa học ----- */
    // kind: 'basic' | 'advanced' | 'song' (bỏ trống = tất cả khóa đang mở bán)
    listCourses: function (kind) {
      var q = db().from('courses')
        .select('id, slug, kind, title, summary, price_vnd, cover_url, song_artist, song_genre, song_level')
        .eq('status', 'published')
        .order('sort_order');
      if (kind) q = q.eq('kind', kind);
      return run(q);
    },
    getCourse: function (slug) {
      return run(db().from('courses').select('*').eq('slug', slug).single());
    },
    listLessons: function (courseId) {
      return run(db().from('lessons')
        .select('id, position, title, summary, duration_seconds, is_free_preview')
        .eq('course_id', courseId)
        .order('position'));
    },
    // Chỉ trả về dữ liệu nếu đã mua khóa, hoặc là bài học thử.
    getLessonVideo: function (lessonId) {
      return run(db().from('lesson_videos').select('provider, video_ref').eq('lesson_id', lessonId).maybeSingle());
    },
    listTeachers: function () {
      return run(db().from('teacher_profiles')
        .select('user_id, display_name, bio, photo_url')
        .eq('is_listed', true)
        .order('sort_order'));
    },

    /* ----- Mua khóa & học ----- */
    // Trả về đơn hàng: dùng order.code làm nội dung chuyển khoản, order.amount_vnd làm số tiền.
    createOrder: function (courseId) {
      return run(db().rpc('create_order', { p_course_id: courseId }));
    },
    getOrder: function (orderId) {
      return run(db().from('orders').select('id, code, amount_vnd, status, paid_at, expires_at, course_id').eq('id', orderId).single());
    },
    listMyOrders: function () {
      return run(db().from('orders')
        .select('id, code, amount_vnd, status, paid_at, created_at, courses(title, slug)')
        .order('created_at', { ascending: false }));
    },
    listMyCourses: async function () {
      var user = await api.getUser();
      if (!user) return [];
      return run(db().from('enrollments')
        .select('created_at, courses(id, slug, kind, title, summary, cover_url)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }));
    },
    saveProgress: function (lessonId, positionSeconds, completed) {
      return run(db().rpc('save_lesson_progress', {
        p_lesson_id: lessonId,
        p_position_seconds: Math.floor(positionSeconds || 0),
        p_completed: Boolean(completed)
      }));
    },
    listMyProgress: function () {
      return run(db().from('lesson_progress').select('lesson_id, position_seconds, completed_at'));
    },

    /* ----- Khu quản lý (giáo viên / admin) -----
       Giao diện chỉ ẩn / hiện nút. Quyền thật do Row Level Security trong database quyết định:
       giáo viên chỉ thấy và sửa khóa mình dạy, admin thấy tất cả. */
    admin: {
      listCourses: function () {
        return run(db().from('courses').select(COURSE_FIELDS).order('sort_order').order('created_at'));
      },
      getCourse: function (slug) {
        return run(db().from('courses').select(COURSE_FIELDS).eq('slug', slug).maybeSingle());
      },
      // Chỉ admin. fields: { slug, kind, title, ... }. Khóa mới luôn ở trạng thái nháp.
      createCourse: function (fields) {
        return run(db().from('courses').insert(Object.assign({}, fields, { status: 'draft' })).select(COURSE_FIELDS).single());
      },
      updateCourse: function (id, fields) {
        return runRows(db().from('courses').update(fields).eq('id', id).select(COURSE_FIELDS),
          'Không lưu được khóa học: bạn không có quyền hoặc khóa không còn tồn tại.');
      },
      // courseId bỏ trống = bài học của mọi khóa mình được xem. Kèm thông tin video (nếu có).
      listLessons: function (courseId) {
        var q = db().from('lessons').select(LESSON_FIELDS + ', lesson_videos(provider, video_ref)')
          .order('position');
        if (courseId) q = q.eq('course_id', courseId);
        return run(q);
      },
      // Bài mới luôn là nháp, đặt ở cuối khóa.
      createLesson: function (courseId, position, title) {
        return run(db().from('lessons').insert({
          course_id: courseId, position: position, title: title, is_published: false
        }).select(LESSON_FIELDS).single());
      },
      updateLesson: function (id, fields) {
        return runRows(db().from('lessons').update(fields).eq('id', id).select(LESSON_FIELDS),
          'Không lưu được bài học: bạn không có quyền hoặc bài không còn tồn tại.');
      },
      deleteLesson: function (id) {
        return runRows(db().from('lessons').delete().eq('id', id).select('id'),
          'Không xóa được bài học: bạn không có quyền hoặc bài không còn tồn tại.');
      },
      // ids: toàn bộ id bài học của khóa, theo thứ tự mới.
      reorderLessons: function (courseId, ids) {
        return run(db().rpc('reorder_lessons', { p_course_id: courseId, p_lesson_ids: ids }));
      },
      listProfiles: function () {
        return run(db().from('profiles').select('id, role, full_name, email, phone, created_at'));
      },
      listEnrollments: function () {
        return run(db().from('enrollments').select('user_id, course_id, order_id, created_at'));
      },
      // Chỉ admin: đổi vai trò 'student' | 'teacher' | 'admin'. Database chặn người không phải admin.
      setRole: function (userId, role) {
        return runRows(db().from('profiles').update({ role: role }).eq('id', userId).select('id, role'),
          'Không đổi được vai trò: bạn không có quyền hoặc tài khoản không còn tồn tại.');
      },
      // Chỉ admin: cấp khóa học thủ công (ví dụ khi học viên chuyển khoản sai nội dung).
      grantCourse: function (userId, courseId) {
        return run(db().from('enrollments').insert({ user_id: userId, course_id: courseId }).select().single());
      },
      listProgress: function () {
        return run(db().from('lesson_progress').select('user_id, lesson_id, position_seconds, completed_at, updated_at'));
      },
      listOrders: function (status) {
        var q = db().from('orders')
          .select('id, code, user_id, course_id, amount_vnd, status, paid_at, expires_at, created_at')
          .order('created_at', { ascending: false });
        if (status) q = q.eq('status', status);
        return run(q);
      }
    }
  };

  window.HDH = window.HDH || {};
  window.HDH.api = api;
})();
