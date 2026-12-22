/* Khu quản lý — Khóa học: danh sách khóa, soạn bài học, thông tin và giá. */
(async function () {
  'use strict';
  var ql = window.HDH.ql, api = window.HDH.api, h = ql.h;

  var ctx = await ql.guard();
  if (!ctx) return;

  // Trạng thái trang soạn bài
  var S = { course: null, lessons: [], enrollCount: 0, selectedId: null, tab: 'bai-hoc', dirty: false };
  var dragId = null, busy = false;
  // Video (xem phần "Video bài giảng" bên dưới)
  var uploads = {};   // bài đang gửi file từ trang này: { pct, loaded, total, abort }
  var pollers = {};   // bài đang chờ Mux xử lý
  var posters = {};   // ảnh bìa có token, theo bài
  var VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|mts|m2ts|wmv|flv|3gp|mpe?g)$/i;

  var slug = ql.param('khoa');
  if (slug) await showCourse(slug);
  else await showList();

  function videoOf(l) {
    var v = l.lesson_videos;
    return Array.isArray(v) ? (v[0] || null) : (v || null);
  }
  // Có video xem được (kể cả khi đang xử lý bản thay thế).
  function hasVideo(l) {
    var v = videoOf(l);
    return Boolean(v && v.playback_id);
  }
  function lessonById(id) {
    return S.lessons.filter(function (x) { return x.id === id; })[0] || null;
  }
  function sortLessons(list) {
    return list.slice().sort(function (a, b) { return a.position - b.position; });
  }
  function blockIfDirty(what) {
    if (!S.dirty) return false;
    ql.toast('Lưu hoặc hủy thay đổi đang sửa trước khi ' + what + '.', true);
    return true;
  }

  /* ================= Danh sách khóa học ================= */
  async function showList() {
    var courses, lessons, enrollments;
    try {
      var r = await Promise.all([api.admin.listCourses(), api.admin.listLessons(), api.admin.listEnrollments()]);
      courses = r[0]; lessons = r[1]; enrollments = r[2];
    } catch (e) { ql.fatal(e); return; }

    var head = h('header', { class: 'ql-head' },
      h('div', { class: 'ql-head-text' },
        h('h1', { class: 'ql-title', text: 'Khóa học' }),
        h('p', { class: 'ql-sub', text: ctx.isAdmin
          ? 'Chọn một khóa để soạn bài, đặt giá và mở bán.'
          : 'Các khóa bạn đang dạy. Chọn một khóa để soạn bài.' })));

    var grid = h('div', { class: 'course-cards' });
    courses.forEach(function (c) {
      var ls = lessons.filter(function (l) { return l.course_id === c.id; });
      var pub = ls.filter(function (l) { return l.is_published; }).length;
      var n = enrollments.filter(function (e) { return e.course_id === c.id; }).length;
      grid.appendChild(h('article', { class: 'card course-card' },
        h('span', { class: 'muted small', text: ql.KIND[c.kind] || '' }),
        h('div', { class: 'row-line-name' }, h('h2', { style: 'margin: 0; font-size: 18px', text: c.title }), ql.statusTag(c.status)),
        h('span', { class: 'muted small', text: pub + ' bài đã đăng · ' + (ls.length - pub) + ' nháp · ' + n + ' học viên' }),
        h('span', { class: 'small', style: 'font-weight: 600', text: ql.fmtVnd(c.price_vnd) }),
        h('a', { class: 'btn btn-outline btn-sm', style: 'align-self: flex-start', href: '?khoa=' + encodeURIComponent(c.slug), text: 'Soạn bài' })));
    });

    var parts = [head];
    if (courses.length) parts.push(grid);
    else parts.push(h('div', { class: 'notice notice-info' }, h('span', { text: ctx.isAdmin
      ? 'Chưa có khóa học nào. Tạo khóa ở ô bên dưới, hoặc chạy file supabase/migrations/0002_seed_courses.sql để có sẵn Khóa cơ bản và Khóa nâng cao.'
      : 'Bạn chưa được giao dạy khóa nào. Nhờ quản trị gán bạn làm giáo viên của khóa.' })));
    if (ctx.isAdmin) parts.push(createCourseForm(courses));
    ql.root().replaceChildren.apply(ql.root(), parts);
  }

  function createCourseForm(courses) {
    var title = h('input', { class: 'input', id: 'kh-moi-ten', type: 'text', maxlength: '120', required: true, placeholder: 'Ví dụ: Luyện thanh buổi sáng' });
    var kind = h('select', { class: 'select', id: 'kh-moi-loai' },
      ['basic', 'advanced', 'song'].map(function (k) { return h('option', { value: k, text: ql.KIND[k] }); }));
    var btn = h('button', { class: 'btn btn-accent btn-sm', type: 'submit' }, ql.icon('plus'), 'Tạo khóa nháp');
    var form = h('form', { class: 'card', style: 'display: flex; flex-direction: column; gap: 16px', novalidate: true },
      h('div', null,
        h('h2', { class: 'card-title', text: 'Thêm khóa học' }),
        h('p', { class: 'muted small', style: 'margin: 4px 0 0', text: 'Khóa mới ở trạng thái nháp. Đặt giá và mở bán trong mục Thông tin và giá của khóa.' })),
      h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'kh-moi-ten', text: 'Tên khóa học' }), title),
        h('div', { class: 'field' }, h('label', { for: 'kh-moi-loai', text: 'Loại khóa' }), kind)),
      h('div', null, btn));
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var t = title.value.trim();
      if (!t) { ql.toast('Nhập tên khóa học.', true); title.focus(); return; }
      var taken = courses.map(function (c) { return c.slug; });
      var base = ql.slugify(t), s = base, i = 2;
      while (taken.indexOf(s) >= 0) s = base + '-' + (i++);
      var maxSort = courses.reduce(function (m, c) { return Math.max(m, c.sort_order || 0); }, 0);
      btn.disabled = true;
      try {
        await api.admin.createCourse({ slug: s, kind: kind.value, title: t, sort_order: maxSort + 1 });
        location.href = '?khoa=' + encodeURIComponent(s);
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        btn.disabled = false;
      }
    });
    return form;
  }

  /* ================= Một khóa học ================= */
  async function showCourse(slugValue) {
    try {
      S.course = await api.admin.getCourse(slugValue);
      if (!S.course) { ql.fatal('Không tìm thấy khóa học này, hoặc bạn không có quyền xem.'); return; }
      var r = await Promise.all([api.admin.listLessons(S.course.id), api.admin.listEnrollments()]);
      S.lessons = sortLessons(r[0]);
      S.enrollCount = r[1].filter(function (e) { return e.course_id === S.course.id; }).length;
    } catch (e) { ql.fatal(e); return; }
    S.selectedId = S.lessons.length ? S.lessons[0].id : null;
    document.title = S.course.title + ' — Khu quản lý Học Đàn Hát';
    render();
    // Video đang được Mux xử lý: theo dõi tới khi xong.
    S.lessons.forEach(function (l) {
      var st = videoState(l);
      if (st === 'processing' || st === 'uploading') poll(l.id);
    });
  }

  function render() {
    var c = S.course;
    var drafts = S.lessons.filter(function (l) { return !l.is_published; }).length;
    var head = h('header', { class: 'ql-head' },
      h('div', { class: 'ql-head-text' },
        h('nav', { class: 'crumbs', 'aria-label': 'Đường dẫn' },
          h('a', { href: 'khoa-hoc.html', text: 'Khóa học' }), h('span', { 'aria-hidden': 'true', text: '›' }),
          h('span', { 'aria-current': 'page', text: c.title })),
        h('div', { class: 'ql-title-row' }, h('h1', { class: 'ql-title', text: c.title }), ql.statusTag(c.status)),
        h('p', { class: 'ql-sub', text: S.lessons.length + ' bài học' + (drafts ? ' (' + drafts + ' nháp)' : '') +
          ' · ' + S.enrollCount + ' học viên · ' + ql.fmtVnd(c.price_vnd) })),
      h('div', { class: 'ql-actions' },
        h('button', { class: 'btn btn-accent btn-sm', type: 'button', onclick: addLesson }, ql.icon('plus'), 'Thêm bài học')));

    var tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Mục của khóa học' },
      tabButton('bai-hoc', 'Bài học'),
      ctx.isAdmin ? tabButton('thong-tin', 'Thông tin và giá') : null,
      h('a', { href: 'hoc-vien.html?khoa=' + encodeURIComponent(c.slug), text: 'Học viên của khóa' }));

    var panel = (S.tab === 'thong-tin' && ctx.isAdmin)
      ? infoPanel()
      : h('div', { class: 'cols', role: 'tabpanel' }, lessonsPanel(), editorPanel());
    ql.root().replaceChildren(head, tabs, panel);
  }

  function tabButton(id, label) {
    return h('button', {
      type: 'button', role: 'tab', 'aria-selected': S.tab === id ? 'true' : 'false', text: label,
      onclick: function () {
        if (S.tab === id || blockIfDirty('chuyển mục')) return;
        S.tab = id;
        render();
      }
    });
  }

  /* ---------- Danh sách bài học ---------- */
  function lessonsPanel() {
    var list = h('ol', { class: 'lesson-list' });
    S.lessons.forEach(function (l, i) { list.appendChild(lessonItem(l, i)); });
    return h('section', { class: 'card lessons-panel', 'aria-labelledby': 'kh-ds' },
      h('div', { class: 'card-head' },
        h('h2', { class: 'card-title', id: 'kh-ds', text: 'Bài học' }),
        S.lessons.length > 1 ? h('span', { class: 'muted small', text: 'Kéo tay cầm để đổi thứ tự' }) : null),
      S.lessons.length ? list : h('p', { class: 'empty', style: 'padding: 12px 8px', text: 'Khóa chưa có bài học nào.' }),
      h('button', { class: 'add-row', type: 'button', onclick: addLesson }, ql.icon('plus'), 'Thêm bài học mới'));
  }

  function lessonItem(l, i) {
    var selected = l.id === S.selectedId;
    var li = h('li', { class: 'lesson-item' + (selected ? ' selected' : ''), 'data-id': l.id });
    var grip = h('button', {
      class: 'icon-btn grip', type: 'button',
      'aria-label': 'Đổi thứ tự bài ' + (i + 1) + ', ' + l.title + '. Dùng phím mũi tên lên hoặc xuống.'
    }, ql.icon('grip', 16));
    grip.addEventListener('pointerdown', function () { li.setAttribute('draggable', 'true'); });
    grip.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
      ev.preventDefault();
      move(l.id, ev.key === 'ArrowUp' ? -1 : 1);
    });
    li.addEventListener('dragstart', function (ev) {
      if (blockIfDirty('đổi thứ tự')) { ev.preventDefault(); return; }
      dragId = l.id;
      li.classList.add('dragging');
      ev.dataTransfer.effectAllowed = 'move';
      try { ev.dataTransfer.setData('text/plain', l.id); } catch (_) { /* bỏ qua */ }
    });
    li.addEventListener('dragend', function () {
      li.removeAttribute('draggable');
      li.classList.remove('dragging');
      dragId = null;
      clearDragOver();
    });
    li.addEventListener('dragover', function (ev) {
      if (!dragId || dragId === l.id) return;
      ev.preventDefault();
      clearDragOver();
      li.classList.add('drag-over');
    });
    li.addEventListener('dragleave', function () { li.classList.remove('drag-over'); });
    li.addEventListener('drop', function (ev) {
      ev.preventDefault();
      clearDragOver();
      if (!dragId || dragId === l.id) return;
      var ids = S.lessons.map(function (x) { return x.id; });
      var moving = dragId;
      ids.splice(ids.indexOf(moving), 1);
      ids.splice(S.lessons.map(function (x) { return x.id; }).indexOf(l.id), 0, moving);
      saveOrder(ids, moving);
    });

    var meta = h('span', { class: 'lesson-meta' },
      l.duration_seconds !== null && l.duration_seconds !== undefined ? h('span', { text: ql.fmtDuration(l.duration_seconds) }) : null,
      l.is_free_preview ? h('span', { class: 'tag tag-try', text: 'Học thử' }) : null,
      l.is_published ? h('span', { class: 'tag tag-ok', text: 'Đã đăng' }) : h('span', { class: 'tag tag-draft', text: 'Nháp' }),
      videoTag(l));

    li.append(grip,
      h('span', { class: 'lesson-num' + (l.is_published ? '' : ' draft'), 'aria-hidden': 'true', text: String(i + 1) }),
      h('button', {
        class: 'lesson-open', type: 'button', 'aria-current': selected ? 'true' : null,
        onclick: function () { select(l.id); }
      }, h('span', { class: 'lesson-name', text: l.title }), meta));
    return li;
  }

  function clearDragOver() {
    document.querySelectorAll('.lesson-item.drag-over').forEach(function (el) { el.classList.remove('drag-over'); });
  }

  function select(id) {
    if (id === S.selectedId) return;
    if (blockIfDirty('chuyển sang bài khác')) return;
    S.selectedId = id;
    render();
    var t = document.getElementById('bh-ten');
    if (t) t.focus();
  }

  function move(id, delta) {
    if (blockIfDirty('đổi thứ tự')) return;
    var ids = S.lessons.map(function (x) { return x.id; });
    var from = ids.indexOf(id), to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    saveOrder(ids, id);
  }

  async function saveOrder(ids, focusId) {
    if (busy) return;
    busy = true;
    var byId = {};
    S.lessons.forEach(function (l) { byId[l.id] = l; });
    S.lessons = ids.map(function (id, i) { var l = byId[id]; l.position = i + 1; return l; });
    render();
    var g = document.querySelector('.lesson-item[data-id="' + CSS.escape(focusId) + '"] .grip');
    if (g) g.focus();
    try {
      await api.admin.reorderLessons(S.course.id, ids);
      ql.toast('Đã lưu thứ tự bài học');
    } catch (e) {
      ql.toast(ql.friendly(e), true);
      try { S.lessons = sortLessons(await api.admin.listLessons(S.course.id)); } catch (_) { /* giữ nguyên */ }
      render();
    } finally {
      busy = false;
    }
  }

  async function addLesson() {
    if (busy || blockIfDirty('thêm bài mới')) return;
    busy = true;
    var pos = S.lessons.reduce(function (m, l) { return Math.max(m, l.position); }, 0) + 1;
    try {
      var l = await api.admin.createLesson(S.course.id, pos, 'Bài học mới');
      l.lesson_videos = null;
      S.lessons.push(l);
      S.selectedId = l.id;
      S.tab = 'bai-hoc';
      render();
      var t = document.getElementById('bh-ten');
      if (t) { t.focus(); t.select(); }
      ql.toast('Đã thêm bài nháp mới. Đặt tên rồi bấm Lưu.');
    } catch (e) {
      ql.toast(ql.friendly(e), true);
    } finally {
      busy = false;
    }
  }

  /* ---------- Form sửa bài học ---------- */
  function editorPanel() {
    var l = S.lessons.filter(function (x) { return x.id === S.selectedId; })[0];
    if (!l) {
      return h('section', { class: 'card editor' },
        h('p', { class: 'empty', text: 'Bấm “Thêm bài học” để tạo bài đầu tiên. Bài mới ở trạng thái nháp, học viên chưa thấy cho tới khi bạn đăng.' }));
    }
    var idx = S.lessons.indexOf(l);

    var title = h('input', { class: 'input', id: 'bh-ten', type: 'text', maxlength: '200', required: true, value: l.title });
    var summary = h('textarea', { class: 'textarea', id: 'bh-mo-ta', rows: '3', maxlength: '500' });
    summary.value = l.summary || '';
    var dur = h('input', { class: 'input', id: 'bh-thoi-luong', type: 'text', inputmode: 'numeric', placeholder: 'Ví dụ 12:40', value: ql.fmtDuration(l.duration_seconds), style: 'max-width: 200px' });
    var free = h('input', { type: 'checkbox', id: 'bh-hoc-thu', checked: l.is_free_preview });
    var rDraft = h('input', { type: 'radio', name: 'bh-trang-thai', value: 'nhap', checked: !l.is_published });
    var rPub = h('input', { type: 'radio', name: 'bh-trang-thai', value: 'dang', checked: l.is_published });
    var pubWarn = h('p', { class: 'hint', style: 'margin: 0; color: var(--warn)', text: 'Bài này chưa có video: học viên sẽ thấy bài trong danh sách nhưng chưa xem được.' });
    function syncWarn() { pubWarn.hidden = !(rPub.checked && !hasVideo(l)); }
    syncWarn();
    S.syncWarn = syncWarn;

    var saveBtn = h('button', { class: 'btn btn-accent btn-sm', type: 'submit', text: 'Lưu thay đổi' });
    var delLabel = h('span', { text: 'Xóa bài học' });
    var del = h('button', { class: 'btn-danger-text', type: 'button' }, ql.icon('trash'), delLabel);
    var armed = false, armTimer;
    del.addEventListener('click', async function () {
      if (!armed) {
        armed = true;
        del.classList.add('confirm');
        delLabel.textContent = 'Bấm lần nữa để xóa hẳn (mất cả tiến độ học viên của bài này)';
        armTimer = setTimeout(function () { armed = false; del.classList.remove('confirm'); delLabel.textContent = 'Xóa bài học'; }, 5000);
        return;
      }
      clearTimeout(armTimer);
      del.disabled = true;
      try {
        await api.admin.deleteLesson(l.id);
        var i = S.lessons.indexOf(l);
        S.lessons.splice(i, 1);
        S.selectedId = S.lessons.length ? S.lessons[Math.min(i, S.lessons.length - 1)].id : null;
        S.dirty = false;
        render();
        ql.toast('Đã xóa bài học');
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        del.disabled = false;
      }
    });

    var orderRow = h('div', { class: 'order-row' },
      h('span', { class: 'muted small', text: 'Vị trí ' + (idx + 1) + '/' + S.lessons.length }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Chuyển bài lên trên', disabled: idx === 0, onclick: function () { move(l.id, -1); } }, ql.icon('up')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Chuyển bài xuống dưới', disabled: idx === S.lessons.length - 1, onclick: function () { move(l.id, 1); } }, ql.icon('down')));

    var form = h('form', { class: 'card editor', 'aria-labelledby': 'bh-tieu-de', novalidate: true },
      h('div', { style: 'display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; align-items: flex-end' },
        h('div', null,
          h('span', { class: 'muted small', text: 'Đang sửa' }),
          h('h2', { class: 'editor-title', id: 'bh-tieu-de', text: 'Bài ' + (idx + 1) + ' · ' + l.title })),
        orderRow),
      h('div', { class: 'field' }, h('label', { for: 'bh-ten', text: 'Tên bài học' }), title),
      h('div', { class: 'field' },
        h('label', { for: 'bh-mo-ta', text: 'Mô tả ngắn' }), summary,
        h('span', { class: 'hint', text: 'Hiện dưới tên bài trên trang khóa học.' })),
      h('div', { class: 'field' },
        h('label', { for: 'bh-thoi-luong', text: 'Thời lượng' }), dur,
        h('span', { class: 'hint', text: 'Phút:giây, ví dụ 12:40. Sẽ tự điền khi có video.' })),
      videoField(l),
      h('div', { class: 'field' },
        h('span', { class: 'field-label', text: 'Tài liệu đính kèm' }),
        h('p', { class: 'notice notice-info', style: 'margin: 0', text: 'Sắp có: đính kèm lời bài hát, sheet nhạc, nhạc đệm để học viên tải về luyện tập.' })),
      h('label', { class: 'check', for: 'bh-hoc-thu' }, free,
        h('span', { style: 'display: flex; flex-direction: column; gap: 2px' },
          h('span', { style: 'font-weight: 600', text: 'Cho xem thử miễn phí' }),
          h('span', { class: 'muted small', text: 'Người chưa mua khóa cũng xem được bài này (khi bài đã đăng và khóa đang mở bán).' }))),
      h('fieldset', { class: 'plain' },
        h('legend', { text: 'Trạng thái' }),
        h('label', { class: 'radio' }, rDraft, h('span', null, h('strong', { text: 'Nháp' }), h('span', { class: 'muted', text: ' — chỉ giáo viên và quản trị thấy' }))),
        h('label', { class: 'radio' }, rPub, h('span', null, h('strong', { text: 'Đã đăng' }), h('span', { class: 'muted', text: ' — học viên đã mua thấy ngay' }))),
        pubWarn),
      h('div', { class: 'form-foot' }, del,
        h('div', { class: 'ql-actions' },
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Hủy thay đổi', onclick: function () { S.dirty = false; render(); } }),
          saveBtn)));

    form.addEventListener('input', function () { S.dirty = true; });
    form.addEventListener('change', function () { S.dirty = true; syncWarn(); });
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var t = title.value.trim();
      if (!t) { ql.toast('Tên bài học không được để trống.', true); title.focus(); return; }
      var secs = ql.parseDuration(dur.value);
      if (secs !== null && isNaN(secs)) { ql.toast('Thời lượng ghi theo dạng phút:giây, ví dụ 12:40.', true); dur.focus(); return; }
      saveBtn.disabled = true;
      try {
        var updated = await api.admin.updateLesson(l.id, {
          title: t,
          summary: summary.value.trim(),
          duration_seconds: secs,
          is_free_preview: free.checked,
          is_published: rPub.checked
        });
        Object.assign(l, updated);
        S.dirty = false;
        render();
        ql.toast('Đã lưu bài học');
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        saveBtn.disabled = false;
      }
    });
    return form;
  }

  /* ---------- Video bài giảng (Mux) ----------
     Trình duyệt gửi file thẳng lên Mux qua upload_url do Edge Function mux-upload cấp.
     Mux xử lý xong thì báo về webhook (mux-webhook), trang này hỏi lại trạng thái mỗi 5 giây. */
  window.addEventListener('beforeunload', function (ev) {
    if (Object.keys(uploads).length) { ev.preventDefault(); ev.returnValue = ''; }
  });

  // 'sending' | 'none' | 'uploading' | 'processing' | 'ready' | 'errored'
  function videoState(l) {
    if (uploads[l.id]) return 'sending';
    var v = videoOf(l);
    if (!v) return 'none';
    return v.status || (v.playback_id ? 'ready' : 'none');
  }

  function videoTag(l) {
    var st = videoState(l);
    if (st === 'sending' || st === 'uploading' || st === 'processing') return h('span', { class: 'tag tag-soft', text: 'Đang xử lý video' });
    if (st === 'errored') return h('span', { class: 'tag tag-warn', text: 'Video lỗi' });
    return hasVideo(l) ? null : h('span', { class: 'tag tag-warn', text: 'Chưa có video' });
  }

  function setVideo(l, v) {
    l.lesson_videos = v || null;
    if (v && v.status === 'ready' && v.duration_seconds) l.duration_seconds = v.duration_seconds;
  }

  function fmtBytes(n) {
    if (!n) return '0 MB';
    if (n >= 1073741824) return (n / 1073741824).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' GB';
    return Math.max(1, Math.round(n / 1048576)).toLocaleString('vi-VN') + ' MB';
  }

  // Vẽ lại ô video và dòng bài trong danh sách, không đụng tới các ô đang sửa dở.
  function refreshVideo(id) {
    var l = lessonById(id);
    if (!l) return;
    var box = document.querySelector('.video-field[data-id="' + CSS.escape(id) + '"]');
    if (box) box.replaceWith(videoField(l));
    var li = document.querySelector('.lesson-item[data-id="' + CSS.escape(id) + '"]');
    if (li) li.replaceWith(lessonItem(l, S.lessons.indexOf(l)));
    if (S.syncWarn && S.selectedId === id) S.syncWarn();
  }

  function videoField(l) {
    var v = videoOf(l), st = videoState(l), up = uploads[l.id];
    var oldStillUsed = v && v.playback_id && st !== 'ready';

    var thumb = h('div', { class: 'media-thumb' + (hasVideo(l) ? ' has' : ''), 'aria-hidden': 'true' }, ql.icon(hasVideo(l) ? 'play' : 'video', 22));
    var fileInput = h('input', { type: 'file', accept: 'video/*', hidden: true, tabindex: '-1' });
    // Chọn file không tính là "đang sửa dở" form bài học.
    fileInput.addEventListener('input', function (ev) { ev.stopPropagation(); });
    fileInput.addEventListener('change', function (ev) {
      ev.stopPropagation();
      var f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (f) startUpload(l, f);
    });
    function pickButton(label) {
      return h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: function () { fileInput.click(); } }, ql.icon('upload', 16), label);
    }

    var title, sub, actions = [], progress = null;
    if (st === 'sending') {
      title = 'Đang tải lên: ' + (up.name || 'video');
      sub = 'Đừng đóng trang này tới khi tải xong. Bạn vẫn sửa được các ô khác.';
      var pctText = h('span', { class: 'video-pct', text: up.pct + '% · ' + fmtBytes(up.loaded) + ' / ' + fmtBytes(up.total) });
      var barFill = h('span', { style: 'width: ' + up.pct + '%' });
      var bar = h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Tiến độ tải video', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(up.pct) }, barFill);
      up.ui = { text: pctText, fill: barFill, bar: bar };
      progress = h('div', { class: 'video-progress' }, bar, pctText);
      actions.push(h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Hủy tải lên', onclick: function () { if (up.abort) up.abort(); } }));
    } else if (st === 'processing') {
      title = 'Mux đang xử lý video';
      sub = 'Thường mất 1–5 phút. Trang tự cập nhật khi xong, bạn có thể làm việc khác.';
    } else if (st === 'uploading') {
      title = 'Lượt tải lên trước chưa hoàn tất';
      sub = 'Có thể trang đã bị đóng giữa chừng. Hãy tải lại video.';
      actions.push(pickButton('Tải lại video'));
    } else if (st === 'errored') {
      title = 'Video bị lỗi';
      sub = (v && v.error_message) || 'Mux không xử lý được file này.';
      actions.push(pickButton('Tải video khác'));
    } else if (st === 'ready') {
      title = 'Video đã sẵn sàng' + (v.duration_seconds ? ' · ' + ql.fmtDuration(v.duration_seconds) : '');
      sub = 'Học viên đã mua xem được khi bài ở trạng thái Đã đăng.';
      actions.push(
        h('a', { class: 'btn btn-outline btn-sm', href: '../hoc.html?bai=' + encodeURIComponent(l.id), target: '_blank', rel: 'noopener' }, ql.icon('play', 14), 'Xem thử'),
        pickButton('Thay video'),
        removeButton(l));
      showPoster(l, v, thumb);
    } else {
      title = 'Chưa có video';
      sub = 'Chọn file video trên máy (MP4, MOV…). File gửi thẳng lên Mux.';
      actions.push(pickButton('Tải video lên'));
    }
    if (oldStillUsed) sub += ' Video cũ vẫn phát bình thường cho tới khi có bản mới.';

    var box = h('div', { class: 'field video-field', 'data-id': l.id },
      h('span', { class: 'field-label', text: 'Video bài giảng' }),
      h('div', { class: 'media-box' },
        thumb,
        h('div', { class: 'media-text' },
          h('span', { class: 'media-title', role: 'status', text: title }),
          h('span', { class: 'muted small', style: 'overflow-wrap: anywhere', text: sub }),
          progress),
        actions.length ? h('div', { class: 'media-actions' }, actions) : null),
      fileInput,
      h('span', { class: 'hint', style: 'display: flex; align-items: center; gap: 6px' }, ql.icon('lock', 14), 'Video phát qua đường dẫn có hạn, chỉ người có quyền mới mở được.'));

    if ((st === 'processing' || st === 'uploading') && !pollers[l.id]) poll(l.id);
    return box;
  }

  function showPoster(l, v, thumb) {
    function put(url) {
      var img = h('img', { src: url, alt: '', loading: 'lazy' });
      img.addEventListener('error', function () { thumb.replaceChildren(ql.icon('play', 22)); });
      thumb.replaceChildren(img);
    }
    var cached = posters[l.id];
    if (cached && cached.pid === v.playback_id) { put(cached.url); return; }
    api.getPlayback(l.id).then(function (p) {
      posters[l.id] = { pid: p.playback_id, url: p.poster_url };
      if (document.contains(thumb)) put(p.poster_url);
    }).catch(function () { /* giữ icon */ });
  }

  function removeButton(l) {
    var label = h('span', { text: 'Gỡ video' });
    var btn = h('button', { class: 'btn-danger-text', type: 'button' }, ql.icon('trash'), label);
    var armed = false, timer;
    btn.addEventListener('click', async function () {
      if (!armed) {
        armed = true;
        btn.classList.add('confirm');
        label.textContent = 'Bấm lần nữa để gỡ và xóa video trên Mux';
        timer = setTimeout(function () { armed = false; btn.classList.remove('confirm'); label.textContent = 'Gỡ video'; }, 5000);
        return;
      }
      clearTimeout(timer);
      btn.disabled = true;
      try {
        await api.admin.deleteVideo(l.id);
        setVideo(l, null);
        delete posters[l.id];
        refreshVideo(l.id);
        ql.toast('Đã gỡ video khỏi bài học');
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        btn.disabled = false;
      }
    });
    return btn;
  }

  async function startUpload(l, file) {
    if (uploads[l.id]) return;
    if (!(/^video\//.test(file.type) || VIDEO_EXT.test(file.name))) {
      ql.toast('File này không phải video. Hãy chọn file MP4, MOV, MKV…', true);
      return;
    }
    var up = uploads[l.id] = { pct: 0, loaded: 0, total: file.size, abort: null, name: file.name };
    refreshVideo(l.id);
    try {
      var r = await api.admin.createVideoUpload(l.id);
      var task = api.admin.uploadVideoFile(r.upload_url, file, function (loaded, total) {
        up.loaded = loaded;
        up.total = total;
        up.pct = total ? Math.min(100, Math.floor(loaded * 100 / total)) : 0;
        if (up.ui && document.contains(up.ui.bar)) {
          up.ui.fill.style.width = up.pct + '%';
          up.ui.bar.setAttribute('aria-valuenow', String(up.pct));
          up.ui.text.textContent = up.pct + '% · ' + fmtBytes(loaded) + ' / ' + fmtBytes(total);
        }
      });
      up.abort = task.abort;
      await task.done;
      delete uploads[l.id];
      setVideo(l, Object.assign({}, videoOf(l) || {}, { provider: 'mux', status: 'processing', error_message: null }));
      refreshVideo(l.id);
      ql.toast('Đã tải lên xong. Mux đang xử lý video…');
      poll(l.id);
    } catch (e) {
      delete uploads[l.id];
      try { setVideo(l, await api.admin.getLessonVideo(l.id)); } catch (_) { /* giữ trạng thái cũ */ }
      refreshVideo(l.id);
      ql.toast(ql.friendly(e), e.code !== 'ABORTED');
    }
  }

  function poll(id) {
    if (pollers[id]) return;
    var started = Date.now();
    function stop() { clearInterval(pollers[id]); delete pollers[id]; }
    pollers[id] = setInterval(async function () {
      var l = lessonById(id);
      if (!l || uploads[id] || Date.now() - started > 30 * 60000) { stop(); return; }
      var v;
      try { v = await api.admin.getLessonVideo(id); } catch (_) { return; /* thử lại lần sau */ }
      var before = videoState(l);
      setVideo(l, v);
      var after = videoState(l);
      if (after === 'processing' || after === 'uploading') return;
      stop();
      if (after === before) return;
      if (after === 'ready') ql.toast('Video bài “' + l.title + '” đã sẵn sàng');
      if (after === 'errored') ql.toast('Video bài “' + l.title + '” bị lỗi, hãy tải lại.', true);
      // Không có ô nào đang sửa dở thì vẽ lại cả trang để cập nhật thời lượng.
      if (!S.dirty && S.tab === 'bai-hoc') render(); else refreshVideo(id);
    }, 5000);
  }

  /* ---------- Thông tin và giá (chỉ admin) ---------- */
  function infoPanel() {
    var c = S.course;
    var title = h('input', { class: 'input', id: 'kh-ten', type: 'text', maxlength: '120', required: true, value: c.title });
    var summary = h('textarea', { class: 'textarea', id: 'kh-tom-tat', rows: '2', maxlength: '300' });
    summary.value = c.summary || '';
    var desc = h('textarea', { class: 'textarea', id: 'kh-mo-ta', rows: '5', maxlength: '5000' });
    desc.value = c.description || '';
    var price = h('input', { class: 'input', id: 'kh-gia', type: 'number', min: '0', step: '1000', inputmode: 'numeric', placeholder: 'Ví dụ 990000', value: c.price_vnd === null || c.price_vnd === undefined ? '' : String(c.price_vnd) });
    var priceHint = h('span', { class: 'hint' });
    function syncPrice() {
      var v = price.value.trim();
      priceHint.textContent = v === '' ? 'Để trống nếu chưa có giá. Khóa chưa có giá thì chưa mở bán được.' : '= ' + ql.fmtVnd(Number(v));
    }
    syncPrice();
    price.addEventListener('input', syncPrice);
    var status = h('select', { class: 'select', id: 'kh-trang-thai' },
      ['draft', 'published', 'archived'].map(function (s) { return h('option', { value: s, text: ql.STATUS[s].label }); }));
    status.value = c.status;

    var songFields = null, artist, genre, level;
    if (c.kind === 'song') {
      artist = h('input', { class: 'input', id: 'kh-ca-si', type: 'text', maxlength: '120', value: c.song_artist || '' });
      genre = h('select', { class: 'select', id: 'kh-the-loai' },
        h('option', { value: '', text: 'Chưa chọn' }),
        [['nhac-tre', 'Nhạc trẻ'], ['tru-tinh', 'Trữ tình'], ['nhac-trinh', 'Nhạc Trịnh']].map(function (g) { return h('option', { value: g[0], text: g[1] }); }));
      genre.value = c.song_genre || '';
      level = h('select', { class: 'select', id: 'kh-do-kho' },
        h('option', { value: '', text: 'Chưa chọn' }),
        ['Cơ bản', 'Trung bình', 'Nâng cao'].map(function (x) { return h('option', { value: x, text: x }); }));
      level.value = c.song_level || '';
      songFields = h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'kh-ca-si', text: 'Ca sĩ thể hiện' }), artist),
        h('div', { class: 'field' }, h('label', { for: 'kh-the-loai', text: 'Thể loại' }), genre),
        h('div', { class: 'field' }, h('label', { for: 'kh-do-kho', text: 'Độ khó' }), level));
    }

    var saveBtn = h('button', { class: 'btn btn-accent btn-sm', type: 'submit', text: 'Lưu thông tin' });
    var form = h('form', { class: 'card editor', role: 'tabpanel', style: 'flex: none', novalidate: true },
      h('div', null,
        h('span', { class: 'muted small', text: ql.KIND[c.kind] || '' }),
        h('h2', { class: 'editor-title', text: 'Thông tin và giá' })),
      h('div', { class: 'field' }, h('label', { for: 'kh-ten', text: 'Tên khóa học' }), title),
      h('div', { class: 'field' }, h('label', { for: 'kh-tom-tat', text: 'Tóm tắt' }), summary,
        h('span', { class: 'hint', text: 'Một hai câu giới thiệu, hiện trên thẻ khóa học.' })),
      h('div', { class: 'field' }, h('label', { for: 'kh-mo-ta', text: 'Mô tả chi tiết' }), desc),
      songFields,
      h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'kh-gia', text: 'Giá (đồng)' }), price, priceHint),
        h('div', { class: 'field' }, h('label', { for: 'kh-trang-thai', text: 'Trạng thái' }), status,
          h('span', { class: 'hint', text: 'Nháp: chỉ bạn thấy. Đang mở bán: khách thấy và mua được. Ngừng bán: không bán nữa, học viên đã mua vẫn học tiếp.' }))),
      h('p', { class: 'notice notice-info', style: 'margin: 0', text: 'Trang chủ hiện vẫn là nội dung soạn sẵn. Ở bước tiếp theo, trang chủ sẽ lấy khóa học, giá và trạng thái từ đây.' }),
      h('div', { class: 'form-foot', style: 'justify-content: flex-end' },
        h('div', { class: 'ql-actions' },
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', text: 'Hủy thay đổi', onclick: function () { S.dirty = false; render(); } }),
          saveBtn)));

    form.addEventListener('input', function () { S.dirty = true; });
    form.addEventListener('change', function () { S.dirty = true; });
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var t = title.value.trim();
      if (!t) { ql.toast('Tên khóa học không được để trống.', true); title.focus(); return; }
      var pv = price.value.trim();
      var p = pv === '' ? null : Number(pv);
      if (p !== null && (!Number.isInteger(p) || p < 0)) { ql.toast('Giá phải là số tiền nguyên, không âm.', true); price.focus(); return; }
      var fields = { title: t, summary: summary.value.trim(), description: desc.value.trim(), price_vnd: p, status: status.value };
      if (c.kind === 'song') {
        fields.song_artist = artist.value.trim() || null;
        fields.song_genre = genre.value || null;
        fields.song_level = level.value || null;
      }
      saveBtn.disabled = true;
      try {
        S.course = await api.admin.updateCourse(c.id, fields);
        S.dirty = false;
        render();
        ql.toast('Đã lưu thông tin khóa học');
      } catch (e) {
        ql.toast(ql.friendly(e), true);
        saveBtn.disabled = false;
      }
    });
    return form;
  }
})();
