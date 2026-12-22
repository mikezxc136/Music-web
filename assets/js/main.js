(function () {
  'use strict';

  /* ----- Menu trên điện thoại ----- */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('main-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ----- Bài học thử: có mã bài trong data.js thì mở trang học, chưa có thì báo "sắp ra mắt" ----- */
  document.querySelectorAll('[data-trial]').forEach(function (a) {
    if (window.HDH_TRIAL_LESSON) a.href = 'hoc.html?bai=' + encodeURIComponent(window.HDH_TRIAL_LESSON);
    else a.setAttribute('data-soon', 'Bài học thử');
  });

  /* ----- Nội dung khóa học: hai tab ----- */
  var outlineTabs = document.querySelectorAll('#outline-tabs button');
  function showOutline(id) {
    outlineTabs.forEach(function (b) {
      var on = b.getAttribute('aria-controls') === id;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      document.getElementById(b.getAttribute('aria-controls')).hidden = !on;
    });
  }
  outlineTabs.forEach(function (b) {
    b.addEventListener('click', function () { showOutline(b.getAttribute('aria-controls')); });
  });
  document.querySelectorAll('[data-outline]').forEach(function (a) {
    a.addEventListener('click', function () { showOutline(a.getAttribute('data-outline')); });
  });

  /* ----- Danh sách bài hát + bộ lọc thể loại ----- */
  var songs = window.HDH_SONGS || [];
  var genres = window.HDH_GENRES || [];
  var grid = document.getElementById('song-grid');
  var tabs = document.getElementById('song-tabs');
  var current = 'all';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function formatPrice(p) {
    return typeof p === 'number' ? p.toLocaleString('vi-VN') + ' đ' : '[GIÁ] đ';
  }

  function songCard(s) {
    var card = el('article', 'song-card');

    var img = el('img', 'song-cover');
    img.src = s.cover || 'assets/img/bia/dia-than.svg';
    img.alt = '';
    img.width = 300;
    img.height = 220;
    img.loading = 'lazy';

    var body = el('div', 'song-body');
    body.appendChild(el('h3', 'h3', s.title));
    body.appendChild(el('span', 'small-note', s.artist + ' · ' + s.level));

    var foot = el('div', 'song-foot');
    foot.appendChild(el('span', 'song-price', formatPrice(s.price)));
    var buy = el('a', 'btn btn-soft btn-sm', 'Học bài này');
    buy.href = '#';
    buy.setAttribute('aria-label', 'Học bài ' + s.title);
    buy.setAttribute('data-soon', 'Đăng ký mua bài hát');
    foot.appendChild(buy);
    body.appendChild(foot);

    card.appendChild(img);
    card.appendChild(body);
    return card;
  }

  function renderSongs() {
    if (!grid) return;
    grid.textContent = '';
    var list = songs.filter(function (s) { return current === 'all' || s.genre === current; });
    if (!list.length) {
      grid.appendChild(el('p', 'songs-empty', 'Chưa có bài hát trong thể loại này.'));
      return;
    }
    list.forEach(function (s) { grid.appendChild(songCard(s)); });
  }

  function renderTabs() {
    if (!tabs) return;
    genres.forEach(function (g) {
      var b = el('button', '', g.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', g.id === current ? 'true' : 'false');
      b.addEventListener('click', function () {
        current = g.id;
        tabs.querySelectorAll('button').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
        renderSongs();
      });
      tabs.appendChild(b);
    });
  }

  renderTabs();
  renderSongs();

  /* ----- Các nút chưa nối chức năng (đăng nhập, đăng ký, thanh toán) ----- */
  var toast = document.getElementById('toast');
  var toastTimer;
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-soon]');
    if (!a || !toast) return;
    e.preventDefault();
    toast.textContent = a.getAttribute('data-soon') + ' — tính năng sắp ra mắt.';
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2600);
  });

  /* ----- Năm ở footer ----- */
  var y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
})();
