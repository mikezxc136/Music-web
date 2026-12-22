/* Trang học (hoc.html?bai=<mã bài>): xem video bài giảng, danh sách bài của khóa, tự lưu tiến độ.
   Quyền xem do máy chủ quyết định (Edge Function mux-playback + can_view_lesson trong database).
   Trang này chỉ hiển thị kết quả và không tự cho ai xem. */
(async function () {
  'use strict';
  var api = window.HDH.api, ql = window.HDH.ql, h = ql.h;

  // Trình duyệt nào không tự phát được HLS (Chrome / Firefox máy tính) mới nạp hls.js.
  // Khóa phiên bản và mã băm (SRI): file trên CDN bị sửa thì trình duyệt từ chối chạy.
  var HLS_SRC = 'https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js';
  var HLS_SRI = 'sha384-OYXwUsBNRex9vwWB4Qxhv5BJQXmysScivKT6Q/AC3xiCOcczxtUcVMrTZ4DbM7M2';
  var KIND_ANCHOR = { basic: 'co-ban', advanced: 'nang-cao', song: 'bai-hat' };
  // Safari trên Mac, mọi trình duyệt trên iPhone / iPad (đều dùng nhân WebKit).
  var APPLE = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

  var lessonId = ql.param('bai') || '';
  var here = 'hoc.html?bai=' + encodeURIComponent(lessonId);
  var actionsBox = document.getElementById('hoc-actions');

  if (!api.isConfigured()) { ql.fatal('Chưa cấu hình backend: kiểm tra assets/js/config.js.'); return; }
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) { ql.fatal('Đường dẫn bài học không đúng. Hãy mở bài từ trang Tài khoản.'); return; }

  /* ---------- Tải dữ liệu ---------- */
  var user = null, profile = null, lesson, lessons, enrolled = false, progByLesson = {};
  try {
    user = await api.getUser();
    var r = await Promise.all([api.getLesson(lessonId), user ? api.getMyProfile() : null]);
    lesson = r[0]; profile = r[1];
  } catch (e) { topActions(); ql.fatal(e); return; }
  var staff = Boolean(profile && (profile.role === 'admin' || profile.role === 'teacher'));
  topActions();
  if (!lesson || !lesson.courses) {
    ql.fatal(user ? 'Không tìm thấy bài học này, hoặc bài chưa mở cho bạn.'
      : 'Không tìm thấy bài học này. Nếu bạn đã mua khóa, hãy đăng nhập để xem.');
    return;
  }
  var course = lesson.courses;
  try {
    var r2 = await Promise.all([api.listLessons(course.id), user ? api.listMyCourses() : [], user ? api.listMyProgress() : []]);
    lessons = r2[0].slice().sort(function (a, b) { return a.position - b.position; });
    enrolled = r2[1].some(function (e) { return e.courses && e.courses.id === course.id; });
    r2[2].forEach(function (p) { progByLesson[p.lesson_id] = p; });
  } catch (e) { ql.fatal(e); return; }
  if (!lessons.some(function (l) { return l.id === lesson.id; })) lessons.push(lesson);
  var idx = lessons.map(function (l) { return l.id; }).indexOf(lesson.id);
  var prev = lessons[idx - 1] || null, next = lessons[idx + 1] || null;
  var canSave = Boolean(user) && !staff;   // không ghi tiến độ của giáo viên / admin khi xem thử

  function canPlay(l) {
    return staff || (enrolled && l.is_published !== false) || (l.is_free_preview && course.status === 'published');
  }
  function stateOf(l) {
    var p = progByLesson[l.id];
    return p && p.completed_at ? 'done' : (p && p.position_seconds > 0 ? 'doing' : 'todo');
  }

  document.title = lesson.title + ' — ' + course.title + ' — Học Đàn Hát';

  /* ---------- Khung trang ---------- */
  var player = h('div', { class: 'player' }, h('p', { class: 'player-msg', text: 'Đang tải video…' }));
  var note = h('p', { class: 'player-note', hidden: true });
  var nextBtn = next ? h('a', { class: 'btn btn-accent btn-sm next', href: 'hoc.html?bai=' + encodeURIComponent(next.id) }, 'Bài tiếp theo', ql.icon('right', 16)) : null;
  var sideList = h('ol', { class: 'learn-list' });
  var sideProgress = h('div');

  var head = h('header', { class: 'ql-head' },
    h('div', { class: 'ql-head-text' },
      h('nav', { class: 'crumbs', 'aria-label': 'Đường dẫn' },
        user ? h('a', { href: 'tai-khoan.html', text: 'Khóa học của tôi' }) : h('a', { href: 'index.html#' + (KIND_ANCHOR[course.kind] || 'co-ban'), text: 'Các khóa học' }),
        h('span', { 'aria-hidden': 'true', text: '›' }),
        h('span', { text: course.title })),
      h('h1', { class: 'ql-title', text: lesson.title }),
      h('div', { class: 'learn-meta', style: 'font-size: 14.5px' },
        h('span', { text: 'Bài ' + (idx + 1) + '/' + lessons.length }),
        lesson.duration_seconds ? h('span', { text: '· ' + ql.fmtDuration(lesson.duration_seconds) }) : null,
        lesson.is_free_preview ? h('span', { class: 'tag tag-try', text: 'Học thử' }) : null,
        lesson.is_published === false ? h('span', { class: 'tag tag-draft', text: 'Nháp — học viên chưa thấy' }) : null)));

  var main = h('div', { class: 'col-main' },
    player, note,
    lesson.summary ? h('p', { class: 'lead', style: 'margin: 0', text: lesson.summary }) : null,
    h('nav', { class: 'learn-nav', 'aria-label': 'Chuyển bài' },
      prev ? h('a', { class: 'btn btn-outline btn-sm', href: 'hoc.html?bai=' + encodeURIComponent(prev.id) }, ql.icon('left', 16), 'Bài trước') : null,
      nextBtn));

  var side = h('div', { class: 'col-side' },
    h('section', { class: 'card', 'aria-labelledby': 'hoc-noi-dung', style: 'display: flex; flex-direction: column; gap: 14px; padding-left: 14px; padding-right: 14px' },
      h('h2', { class: 'card-title', id: 'hoc-noi-dung', style: 'padding: 0 10px', text: 'Nội dung khóa học' }),
      sideProgress,
      h('nav', { 'aria-label': 'Bài học trong khóa' }, sideList)));

  renderSide();
  ql.root().replaceChildren(head, h('div', { class: 'cols' }, main, side));

  /* ---------- Danh sách bài bên cạnh ---------- */
  function renderSide() {
    if (enrolled && canSave) {
      var done = lessons.filter(function (l) { return stateOf(l) === 'done'; }).length;
      var pct = lessons.length ? Math.round(done * 100 / lessons.length) : 0;
      sideProgress.replaceChildren(h('div', { style: 'display: flex; flex-direction: column; gap: 6px; padding: 0 10px' },
        ql.bar(pct), h('span', { class: 'muted small', text: done + '/' + lessons.length + ' bài đã học · ' + pct + '%' })));
    }
    sideList.replaceChildren.apply(sideList, lessons.map(function (l, i) {
      var cur = l.id === lesson.id, st = stateOf(l), open = canPlay(l);
      return h('li', { class: cur ? 'current' : null },
        h('span', { class: 'step-dot' + (st === 'done' ? ' done' : st === 'doing' ? ' doing' : ''), 'aria-hidden': 'true' },
          st === 'done' ? ql.icon('check', 16) : (open ? ql.icon('play', 12) : ql.icon('lock', 14))),
        h('a', { class: 'learn-link', href: 'hoc.html?bai=' + encodeURIComponent(l.id), 'aria-current': cur ? 'page' : null },
          h('span', { class: 'learn-name', text: (i + 1) + '. ' + l.title }),
          h('span', { class: 'learn-meta' },
            l.duration_seconds ? h('span', { text: ql.fmtDuration(l.duration_seconds) }) : null,
            st === 'done' ? h('span', { text: '· Đã học xong' }) : null,
            !enrolled && !staff && l.is_free_preview ? h('span', { class: 'tag tag-try', text: 'Học thử' }) : null,
            !open ? h('span', { text: '· Cần mua khóa' }) : null)));
    }));
  }

  function topActions() {
    var items = [];
    if (user) {
      if (staff) items.push(h('a', { class: 'btn btn-outline btn-sm', href: 'quan-ly/index.html', text: 'Khu quản lý' }));
      items.push(h('a', { class: 'btn btn-outline btn-sm', href: 'tai-khoan.html', text: 'Khóa học của tôi' }));
      items.push(h('button', { class: 'btn btn-text btn-sm', type: 'button', text: 'Đăng xuất', onclick: async function () {
        try { await api.signOut(); } catch (_) { /* vẫn chuyển trang */ }
        location.href = 'index.html';
      } }));
    } else {
      items.push(h('a', { class: 'btn btn-outline btn-sm', href: 'dang-nhap.html?next=' + encodeURIComponent(here), text: 'Đăng nhập' }));
      items.push(h('a', { class: 'btn btn-accent btn-sm', href: 'dang-ky.html', text: 'Đăng ký' }));
    }
    actionsBox.replaceChildren.apply(actionsBox, items);
  }

  /* ---------- Thông báo trong khung video ---------- */
  function message(title, text, buttons) {
    player.classList.add('is-msg');
    player.replaceChildren(h('div', { class: 'player-msg', role: 'status' },
      buttons && buttons.lock ? ql.icon('lock', 28) : null,
      h('strong', { text: title }),
      text ? h('span', { text: text }) : null,
      buttons && buttons.list.length ? h('div', { class: 'ql-actions' }, buttons.list) : null));
  }
  function showBlocked(e) {
    var code = e && e.code;
    var shop = h('a', { class: 'btn btn-accent btn-sm', href: 'index.html#' + (KIND_ANCHOR[course.kind] || 'co-ban'), text: 'Xem khóa học' });
    if (code === 'NO_ACCESS') {
      message('Bài này dành cho học viên đã mua khóa học',
        user ? 'Tài khoản của bạn chưa có khóa “' + course.title + '”.' : 'Nếu bạn đã mua khóa, hãy đăng nhập để học tiếp.',
        { lock: true, list: user ? [shop] : [h('a', { class: 'btn btn-accent btn-sm', href: 'dang-nhap.html?next=' + encodeURIComponent(here), text: 'Đăng nhập' }), h('a', { class: 'btn btn-outline btn-sm', href: shop.getAttribute('href'), text: 'Xem khóa học' })] });
    } else if (code === 'NO_VIDEO') {
      message('Bài này chưa có video', 'Giáo viên đang cập nhật, bạn quay lại sau nhé.', { list: nextBtn ? [h('a', { class: 'btn btn-accent btn-sm', href: nextBtn.getAttribute('href'), text: 'Sang bài tiếp theo' })] : [] });
    } else if (code === 'NO_SESSION') {
      message('Phiên đăng nhập đã hết', 'Hãy đăng nhập lại để xem tiếp.', { list: [h('a', { class: 'btn btn-accent btn-sm', href: 'dang-nhap.html?next=' + encodeURIComponent(here), text: 'Đăng nhập' })] });
    } else {
      message('Chưa mở được video', ql.friendly(e), { list: [h('button', { class: 'btn btn-accent btn-sm', type: 'button', text: 'Thử lại', onclick: function () { location.reload(); } })] });
    }
  }

  /* ---------- Trình phát ---------- */
  var pb;
  try { pb = await api.getPlayback(lesson.id); } catch (e) { showBlocked(e); return; }

  var video = h('video', {
    controls: true, playsinline: true, preload: 'metadata', poster: pb.poster_url || null,
    controlslist: 'nodownload', 'aria-label': 'Video bài ' + lesson.title
  });
  video.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
  player.classList.remove('is-msg');
  player.replaceChildren(video);

  var hls = null;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = HLS_SRC; s.integrity = HLS_SRI; s.crossOrigin = 'anonymous';
      s.onload = function () { resolve(window.Hls); };
      s.onerror = function () { reject(new Error('Không tải được trình phát video. Kiểm tra mạng rồi thử lại.')); };
      document.head.appendChild(s);
    });
  }
  async function attach(url, startAt, onResume) {
    if (hls) { hls.destroy(); hls = null; }
    if (startAt) {
      video.addEventListener('loadedmetadata', function once() {
        video.removeEventListener('loadedmetadata', once);
        if (startAt < video.duration - 5) { video.currentTime = startAt; if (onResume) onResume(); }
      });
    }
    if (!/\.m3u8(\?|$)/.test(url)) { video.src = url; return; }
    // Safari / iPhone / iPad: trình phát HLS sẵn có là tốt nhất. Trình duyệt khác: hls.js.
    var nativeHls = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    var mse = 'MediaSource' in window || 'ManagedMediaSource' in window;
    if (nativeHls && (APPLE || !mse)) { video.src = url; return; }
    var Hls = await loadHls();
    if (!Hls || !Hls.isSupported()) {
      if (nativeHls) { video.src = url; return; }
      throw new Error('Trình duyệt này chưa phát được video. Hãy dùng Chrome, Safari, Edge hoặc Firefox bản mới.');
    }
    hls = new Hls({ capLevelToPlayerSize: true });
    hls.on(Hls.Events.ERROR, function (_ev, data) { if (data && data.fatal) recover(); });
    hls.loadSource(url);
    hls.attachMedia(video);
  }

  // Link xem có hạn: để trang mở quá lâu thì xin link mới và phát tiếp đúng chỗ.
  var lastRecover = 0;
  async function recover() {
    if (Date.now() - lastRecover < 60000) {
      message('Video bị gián đoạn', 'Kiểm tra kết nối mạng rồi tải lại trang.', { list: [h('button', { class: 'btn btn-accent btn-sm', type: 'button', text: 'Tải lại trang', onclick: function () { location.reload(); } })] });
      return;
    }
    lastRecover = Date.now();
    var at = video.currentTime || 0;
    try {
      pb = await api.getPlayback(lesson.id);
      await attach(pb.stream_url, at);
    } catch (e) { showBlocked(e); }
  }
  video.addEventListener('error', function () { if (!hls) recover(); });

  // Học tiếp từ chỗ dừng lần trước.
  var p0 = progByLesson[lesson.id];
  var resumeAt = canSave && p0 && !p0.completed_at && p0.position_seconds > 5 ? p0.position_seconds : 0;
  function showResumeNote() {
    note.replaceChildren(
      h('span', { text: 'Đang học tiếp từ ' + ql.fmtDuration(resumeAt) + '.' }),
      h('button', { class: 'text-btn', type: 'button', text: 'Xem từ đầu', onclick: function () { video.currentTime = 0; note.hidden = true; video.focus(); } }));
    note.hidden = false;
  }
  try { await attach(pb.stream_url, resumeAt, showResumeNote); } catch (e) { showBlocked(e); return; }

  /* ---------- Lưu tiến độ ---------- */
  // Lưu mỗi 15 giây khi đang xem, khi tạm dừng, khi rời trang; xem tới 90% là hoàn thành.
  var completed = Boolean(p0 && p0.completed_at), lastSaved = -1, lastSaveAt = 0;
  function save(force) {
    if (!canSave || !video.duration || !isFinite(video.duration)) return;
    var pos = Math.floor(video.currentTime);
    var reached = video.currentTime / video.duration >= 0.9;
    var newlyDone = reached && !completed;
    if (!force && !newlyDone && Math.abs(pos - lastSaved) < 5) return;
    lastSaved = pos; lastSaveAt = Date.now();
    if (newlyDone) completed = true;
    api.saveProgress(lesson.id, pos, reached).then(function () {
      var p = progByLesson[lesson.id] = progByLesson[lesson.id] || {};
      p.position_seconds = pos;
      if (reached && !p.completed_at) { p.completed_at = new Date().toISOString(); renderSide(); ql.toast('Đã học xong bài này'); }
      else if (!p.completed_at) renderSide();
    }).catch(function () {
      if (newlyDone) completed = false;   // lần sau lưu lại
    });
  }
  video.addEventListener('timeupdate', function () {
    if (Date.now() - lastSaveAt > 15000 || (!completed && video.duration && video.currentTime / video.duration >= 0.9)) save(false);
  });
  video.addEventListener('pause', function () { if (!video.ended) save(true); });
  video.addEventListener('ended', function () {
    save(true);
    if (nextBtn) nextBtn.focus();
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') save(true); });
})();
