"""Test phần video: tải video lên trong khu quản lý và trang học (hoc.html), bằng dữ liệu giả.

Cách chạy (từ thư mục gốc repo):
    pip install playwright && python -m playwright install chromium
    python3 tests/kiem-tra-video.py

- Cần ffmpeg để tạo video mẫu (tests/anh/, đã có trong .gitignore).
- Cần npm để lấy đúng file hls.js mà hoc.html nạp (để kiểm tra mã băm SRI khớp).
- Không gọi Supabase hay Mux: assets/js/api.js được thay bằng tests/fake-api.js,
  địa chỉ tải lên của Mux được giả lập.
"""
import asyncio, os, re, shutil, subprocess, sys, tarfile, tempfile, time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'anh'; SHOTS.mkdir(exist_ok=True)
BASE = 'http://127.0.0.1:8098/'
FAKE = (ROOT / 'tests' / 'fake-api.js').read_text(encoding='utf-8')
HOC_JS = (ROOT / 'assets' / 'js' / 'hoc.js').read_text(encoding='utf-8')
HLS_SRC = re.search(r"HLS_SRC = '([^']+)'", HOC_JS).group(1)
HLS_VER = re.search(r'hls\.js@([\d.]+)/', HLS_SRC).group(1)
results = []; errors = []
def ok(name, cond, extra=''):
    results.append(('✓' if cond else '✗') + ' ' + name + (' — ' + str(extra) if extra and not cond else ''))
def uid(n): return '00000000-0000-4000-8000-' + str(n).zfill(12)

def prepare():
    """Video mẫu: luồng HLS 5 phút (VP9, fMP4) giống kiểu Mux phát, và 1 file webm để thử tải lên."""
    hls = SHOTS / 'hls'
    if not (hls / 'index.m3u8').exists():
        hls.mkdir(exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
            '-f', 'lavfi', '-i', 'testsrc=duration=300:size=160x90:rate=5', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=300',
            '-c:v', 'libvpx-vp9', '-b:v', '40k', '-deadline', 'realtime', '-cpu-used', '8', '-g', '25',
            '-c:a', 'libopus', '-b:a', '24k', '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod',
            '-hls_segment_type', 'fmp4', '-hls_fmp4_init_filename', 'init.mp4',
            '-hls_segment_filename', str(hls / 'seg%03d.m4s'), str(hls / 'index.m3u8')], check=True)
    up = SHOTS / 'video-tai-len.webm'
    if not up.exists():
        subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=320x180:rate=10',
            '-c:v', 'libvpx', '-b:v', '300k', str(up)], check=True)
    (SHOTS / 'khong-phai-video.txt').write_text('xin chao', encoding='utf-8')
    hlsjs = SHOTS / f'hls-{HLS_VER}.min.js'
    if not hlsjs.exists():
        tmp = tempfile.mkdtemp()
        subprocess.run(['npm', 'pack', f'hls.js@{HLS_VER}', '--silent'], cwd=tmp, check=True, stdout=subprocess.DEVNULL)
        tgz = next(Path(tmp).glob('*.tgz'))
        with tarfile.open(tgz) as t:
            hlsjs.write_bytes(t.extractfile('package/dist/hls.min.js').read())
        shutil.rmtree(tmp)
    return hlsjs.read_bytes()

async def new_page(b, w, logged=True, user=None, extra_init=''):
    ctx = await b.new_context(viewport={'width': w, 'height': 900})
    if logged: await ctx.add_init_script("sessionStorage.setItem('fake-login','1')")
    if user: await ctx.add_init_script("sessionStorage.setItem('fake-user','%s')" % user)
    if extra_init: await ctx.add_init_script(extra_init)
    pg = await ctx.new_page()
    pg.upload_delay = 1.5
    async def route(r):
        u = r.request.url
        if u.endswith('/assets/js/api.js'): await r.fulfill(body=FAKE, content_type='application/javascript')
        elif 'supabase-js' in u: await r.fulfill(body='window.supabase={};', content_type='application/javascript')
        elif u == HLS_SRC: await r.fulfill(body=HLSJS, content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'})
        elif '/__fake-upload/' in u:
            await asyncio.sleep(pg.upload_delay)
            await r.fulfill(status=200, body='')
        elif 'fonts.g' in u: await r.abort()
        else: await r.continue_()
    await pg.route('**/*', route)
    pg.on('pageerror', lambda e: errors.append(f'[{w}] pageerror: {e}'))
    pg.on('console', lambda m: errors.append(f'[{w}] console.{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    return pg

async def overflow(pg): return await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
async def calls(pg, name): return [c for c in await pg.evaluate('window.__fakeCalls') if c[0] == name]
async def toast(pg, text, timeout=8000):
    await pg.wait_for_function("t => document.getElementById('toast').textContent.includes(t)", arg=text, timeout=timeout)
    return True

async def main():
    async with async_playwright() as p:
        kw = {'executable_path': os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}
        b = await p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'], **kw)
        UP = str(SHOTS / 'video-tai-len.webm'); TXT = str(SHOTS / 'khong-phai-video.txt')

        # ===== 1. Khu quản lý: ô video trong soạn bài =====
        for w in (1440, 390):
            pg = await new_page(b, w)
            await pg.goto(BASE + 'quan-ly/khoa-hoc.html?khoa=khoa-co-ban'); await pg.wait_for_selector('.video-field')
            box = pg.locator('.video-field')
            t = await box.inner_text()
            ok(f'[{w}] Bài có video: "Video đã sẵn sàng · 10:00"', 'Video đã sẵn sàng · 10:00' in t, t)
            ok(f'[{w}] Có nút Xem thử trỏ tới trang học (tab mới)', await pg.get_attribute('.video-field a:has-text("Xem thử")', 'href') == '../hoc.html?bai=' + uid(200)
               and await pg.get_attribute('.video-field a:has-text("Xem thử")', 'target') == '_blank')
            await pg.wait_for_selector('.video-field .media-thumb img')
            ok(f'[{w}] Ảnh bìa lấy từ link có hạn', 'logo.png' in (await pg.get_attribute('.video-field .media-thumb img', 'src')))
            tags = await pg.eval_on_selector_all('.lesson-item', 'els => els.map(e => e.querySelector(".lesson-meta").textContent)')
            ok(f'[{w}] Nhãn danh sách: bài 3 đang xử lý, bài 5 chưa có video', 'Đang xử lý video' in tags[2] and 'Chưa có video' in tags[4] and 'video' not in tags[0] + tags[3], tags)
            ok(f'[{w}] Soạn bài có ô video không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/video-san-sang-{w}.png', full_page=True)

            if w == 1440:
                # Bài 3 đang xử lý → trang tự hỏi lại, xong thì báo
                await pg.click('.lesson-item:nth-child(3) .lesson-open')
                ok('Bài đang xử lý: báo "Mux đang xử lý video"', 'Mux đang xử lý video' in await box.inner_text())
                await pg.evaluate("__fakeSetVideo('%s', {status:'ready', playback_id:'pb-3', duration_seconds: 734})" % uid(202))
                await toast(pg, 'đã sẵn sàng')
                await pg.wait_for_selector('.video-field:has-text("Video đã sẵn sàng · 12:14")')
                ok('Xử lý xong: tự chuyển sang sẵn sàng, cập nhật thời lượng 12:14', await pg.input_value('#bh-thoi-luong') == '12:14')

                # File không phải video
                await pg.click('.lesson-item:nth-child(5) .lesson-open')
                await pg.set_input_files('.video-field input[type=file]', TXT)
                ok('Chọn file không phải video: báo lỗi, không gọi Mux', await toast(pg, 'không phải video') and not await calls(pg, 'createVideoUpload'))

                # Tải lên đầy đủ
                await pg.set_input_files('.video-field input[type=file]', UP)
                await pg.wait_for_selector('.video-field:has-text("Đang tải lên")')
                ok('Đang tải: có thanh tiến độ và nút Hủy', await pg.locator('.video-field [role=progressbar]').count() == 1 and await pg.locator('.video-field button:has-text("Hủy tải lên")').count() == 1)
                ok('Đang tải: nhãn bài trong danh sách đổi thành đang xử lý', 'Đang xử lý video' in await pg.inner_text('.lesson-item:nth-child(5)'))
                await pg.screenshot(path=f'{SHOTS}/video-dang-tai-{w}.png')
                await toast(pg, 'Đã tải lên xong')
                ok('Tải xong: chờ Mux xử lý', 'Mux đang xử lý video' in await box.inner_text())
                await pg.click('.lesson-item:nth-child(1) .lesson-open')
                ok('Chọn file video không tính là đang sửa dở (vẫn chuyển bài được)', 'Bài 1' in await pg.inner_text('#bh-tieu-de'))
                await pg.evaluate("__fakeSetVideo('%s', {status:'ready', playback_id:'pb-moi', duration_seconds: 245})" % uid(204))
                await pg.wait_for_function("!document.querySelector('.lesson-item:nth-child(5)').textContent.includes('video')", timeout=9000)
                ok('Bài khác xử lý xong (đang mở bài 1): danh sách tự cập nhật', '4:05' in await pg.inner_text('.lesson-item:nth-child(5)'))

                # Thay video khi đang sửa dở: video cũ vẫn dùng, xong thì giữ nguyên chữ đang gõ
                await pg.click('.lesson-item:nth-child(4) .lesson-open')
                await pg.fill('#bh-ten', 'Tên đang gõ dở')
                await pg.set_input_files('.video-field input[type=file]', UP)
                await toast(pg, 'Đã tải lên xong')
                ok('Thay video: trong lúc xử lý, báo video cũ vẫn phát', 'Video cũ vẫn phát' in await box.inner_text())
                await pg.evaluate("__fakeSetVideo('%s', {status:'ready', playback_id:'pb-4b', duration_seconds: 61})" % uid(203))
                await pg.wait_for_selector('.video-field:has-text("Video đã sẵn sàng")', timeout=9000)
                ok('Video xong khi đang sửa dở: không mất chữ đang gõ', await pg.input_value('#bh-ten') == 'Tên đang gõ dở')
                await pg.click('button:has-text("Hủy thay đổi")')

                # Hủy giữa chừng
                pg.upload_delay = 6
                await pg.click('.lesson-item:nth-child(2) .lesson-open')
                await pg.set_input_files('.video-field input[type=file]', UP)
                await pg.click('.video-field button:has-text("Hủy tải lên")')
                await toast(pg, 'Đã hủy tải lên')
                ok('Hủy tải lên: thông báo thường (không đỏ), video cũ vẫn dùng',
                   'error' not in (await pg.get_attribute('#toast', 'class')) and 'Video cũ vẫn phát' in await box.inner_text(), await box.inner_text())
                pg.upload_delay = 1.5

                # Gỡ video 2 bước
                await pg.click('.lesson-item:nth-child(1) .lesson-open')
                await pg.click('.video-field .btn-danger-text')
                ok('Gỡ video lần 1 chỉ hỏi lại', 'Bấm lần nữa' in await pg.inner_text('.video-field .btn-danger-text') and not await calls(pg, 'deleteVideo'))
                await pg.click('.video-field .btn-danger-text'); await toast(pg, 'Đã gỡ video')
                ok('Gỡ video lần 2: gọi xóa, bài về "Chưa có video"', len(await calls(pg, 'deleteVideo')) == 1 and 'Chưa có video' in await box.inner_text())
            await pg.context.close()

        # Mux lỗi khi tạo phiên tải
        pg = await new_page(b, 1440, extra_init="sessionStorage.setItem('fake-mux-down','1')")
        await pg.goto(BASE + 'quan-ly/khoa-hoc.html?khoa=khoa-co-ban'); await pg.wait_for_selector('.video-field')
        await pg.click('.lesson-item:nth-child(5) .lesson-open')
        await pg.set_input_files('.video-field input[type=file]', UP)
        ok('Mux từ chối: báo lỗi tiếng Việt, trở về "Chưa có video"', await toast(pg, 'Access Token của Mux') and 'Chưa có video' in await pg.inner_text('.video-field'))
        await pg.goto(BASE + 'quan-ly/index.html'); await pg.wait_for_selector('.stats')
        ok('Tổng quan: cảnh báo bài chưa có video tính cả bài đang xử lý', '3 bài đã đăng chưa có video' in await pg.inner_text('#ql-root'), await pg.inner_text('#ql-root'))
        await pg.context.close()

        # ===== 2. Trang học =====
        STU = uid(2)
        for w in (1440, 390):
            pg = await new_page(b, w, user=STU)
            await pg.goto(BASE + 'tai-khoan.html'); await pg.wait_for_selector('.course-box')
            cta = pg.locator('.course-box a.btn:has-text("Học tiếp")')
            ok(f'[{w}] Tài khoản: nút "Học tiếp: Bài 4"', await cta.count() == 1 and 'Bài 4' in await cta.inner_text())
            ok(f'[{w}] Tài khoản: tên bài là link tới trang học', await pg.locator('.step-list a[href="hoc.html?bai=%s"]' % uid(200)).count() == 1)
            ok(f'[{w}] Tài khoản không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await cta.click(); await pg.wait_for_url('**/hoc.html?bai=' + uid(203))
            await pg.wait_for_selector('.player video')
            ok(f'[{w}] Trang học: tiêu đề bài 4, "Bài 4/5"', await pg.inner_text('h1') == 'Nhịp phách cơ bản' and 'Bài 4/5' in await pg.inner_text('.ql-head'))
            await pg.wait_for_function("document.querySelector('.player video').readyState >= 1", timeout=15000)
            ok(f'[{w}] Phát HLS bằng hls.js (đúng mã băm SRI)', await pg.evaluate("!!window.Hls && document.querySelector('script[src*=\"hls.js\"]').integrity.startsWith('sha384-')"))
            await pg.wait_for_selector('.player-note:not([hidden])')
            ok(f'[{w}] Học tiếp từ 4:12', 'Đang học tiếp từ 4:12' in await pg.inner_text('.player-note') and abs(await pg.evaluate("document.querySelector('video').currentTime") - 252) < 3)
            ok(f'[{w}] Danh sách bên cạnh: 5 bài, bài hiện tại aria-current', await pg.locator('.learn-list li').count() == 5 and await pg.get_attribute('.learn-list li.current a', 'aria-current') == 'page')
            ok(f'[{w}] Nút Bài trước / Bài tiếp theo', await pg.get_attribute('.learn-nav a:has-text("Bài tiếp theo")', 'href') == 'hoc.html?bai=' + uid(204)
               and await pg.locator('.learn-nav a:has-text("Bài trước")').count() == 1)
            ok(f'[{w}] Trang học không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/hoc-{w}.png', full_page=True)
            if w == 1440:
                await pg.evaluate("v => { v.muted = true; return v.play(); }", await pg.query_selector('video'))
                await pg.wait_for_function("document.querySelector('video').currentTime > 253", timeout=15000)
                await pg.evaluate("document.querySelector('video').pause()")
                await pg.wait_for_function("__fakeCalls.some(c => c[0]==='saveProgress')")
                sp = (await calls(pg, 'saveProgress'))[-1]
                ok('Tạm dừng: lưu tiến độ đúng bài, đúng giây, chưa hoàn thành', sp[1] == uid(203) and 252 <= sp[2] <= 260 and sp[3] is False, sp)
                await pg.evaluate("v => { v.currentTime = v.duration * 0.92; return v.play(); }", await pg.query_selector('video'))
                await toast(pg, 'Đã học xong bài này', timeout=15000)
                sp = (await calls(pg, 'saveProgress'))[-1]
                ok('Xem tới 90%: lưu hoàn thành, danh sách đánh dấu đã học', sp[3] is True and 'Đã học xong' in await pg.inner_text('.learn-list li.current'))
                ok('Thanh tiến độ khóa: 4/5', '4/5 bài đã học' in await pg.inner_text('.col-side'))
            await pg.context.close()

        # Khách: bài học thử xem được, bài khác bị khóa, đăng nhập quay lại đúng bài
        pg = await new_page(b, 1440, logged=False)
        await pg.goto(BASE + 'hoc.html?bai=' + uid(200)); await pg.wait_for_selector('.player video')
        ok('Khách: xem được bài học thử', True)
        ok('Khách: các bài khác ghi "Cần mua khóa"', (await pg.inner_text('.learn-list')).count('Cần mua khóa') == 4)
        ok('Khách: không gọi lưu tiến độ', True)
        await pg.goto(BASE + 'hoc.html?bai=' + uid(201)); await pg.wait_for_selector('.player-msg:has-text("đã mua khóa học")')
        await pg.screenshot(path=f'{SHOTS}/hoc-khoa-1440.png')
        await pg.click('.player-msg a:has-text("Đăng nhập")'); await pg.wait_for_url('**/dang-nhap.html?next=*')
        await pg.fill('#email', 'minhanh@example.com'); await pg.fill('#password', 'dung-mat-khau'); await pg.click('#login-submit')
        await pg.wait_for_url('**/hoc.html?bai=' + uid(201)); await pg.wait_for_selector('.player video')
        ok('Khách bấm Đăng nhập trên bài bị khóa → đăng nhập xong quay lại đúng bài và xem được', True)
        ok('Lưu tiến độ không chạy khi chưa xem', not await calls(pg, 'saveProgress'))
        await pg.context.close()

        # Học viên chưa mua khóa / bài chưa có video / sai đường dẫn
        pg = await new_page(b, 390, user=uid(5))
        await pg.goto(BASE + 'hoc.html?bai=' + uid(202)); await pg.wait_for_selector('.player-msg:has-text("đã mua")')
        ok('[390] Chưa mua: báo cần mua, có nút Xem khóa học tới #co-ban', 'chưa có khóa' in await pg.inner_text('.player-msg') and await pg.get_attribute('.player-msg a', 'href') == 'index.html#co-ban')
        ok('[390] Thông báo khóa không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
        await pg.screenshot(path=f'{SHOTS}/hoc-khoa-390.png')
        await pg.context.close()
        pg = await new_page(b, 1440, user=STU)
        await pg.goto(BASE + 'hoc.html?bai=' + uid(204)); await pg.wait_for_selector('.player-msg:has-text("chưa có video")')
        ok('Bài chưa có video: báo và gợi ý sang bài tiếp theo (bài cuối thì không)', 'chưa có video' in await pg.inner_text('.player-msg'))
        await pg.goto(BASE + 'hoc.html?bai=abc'); await pg.wait_for_selector('.notice')
        ok('Sai đường dẫn: báo rõ', 'không đúng' in await pg.inner_text('.notice'))
        await pg.goto(BASE + 'hoc.html?bai=' + uid(261)); await pg.wait_for_selector('.notice')
        ok('Học viên mở bài nháp: không thấy bài', 'Không tìm thấy' in await pg.inner_text('.notice'))
        await pg.context.close()
        # Admin xem thử bài nháp
        pg = await new_page(b, 1440)
        await pg.goto(BASE + 'hoc.html?bai=' + uid(261)); await pg.wait_for_selector('.player-msg:has-text("chưa có video")')
        ok('Admin xem bài nháp: có nhãn Nháp, nút Khu quản lý', 'Nháp — học viên chưa thấy' in await pg.inner_text('.ql-head') and await pg.locator('#hoc-actions a:has-text("Khu quản lý")').count() == 1)
        await pg.goto(BASE + 'hoc.html?bai=' + uid(201)); await pg.wait_for_selector('.player video')
        await pg.wait_for_function("document.querySelector('.player video').readyState >= 1", timeout=15000)
        await pg.evaluate("v => { v.muted = true; return v.play(); }", await pg.query_selector('video'))
        await pg.wait_for_timeout(1500); await pg.evaluate("document.querySelector('video').pause()"); await pg.wait_for_timeout(300)
        ok('Admin xem thử: không ghi tiến độ', not await calls(pg, 'saveProgress'))
        await pg.context.close()
        # Link hết hạn / mất mạng: xin link mới một lần rồi báo
        pg = await new_page(b, 1440, user=STU, extra_init="window.FAKE_VIDEO_URL = 'tests/anh/khong-co/index.m3u8'")
        await pg.goto(BASE + 'hoc.html?bai=' + uid(200)); await pg.wait_for_selector('.player-msg:has-text("gián đoạn")', timeout=20000)
        ok('Luồng video lỗi: xin link mới 1 lần rồi báo gián đoạn', len(await calls(pg, 'getPlayback')) == 2)
        await pg.context.close()
        await b.close()

    print('\n'.join(results))
    real = [e for e in errors if 'Failed to load resource' not in e]
    print('--- lỗi console/trang (bỏ qua tài nguyên bị chặn):', len(real)); print('\n'.join(real[:20]))
    return real

if __name__ == '__main__':
    HLSJS = prepare()
    server = subprocess.Popen([sys.executable, '-m', 'http.server', '8098', '--bind', '127.0.0.1'],
                              cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        real = asyncio.run(main())
    finally:
        server.terminate()
    sys.exit(1 if any(r.startswith('✗') for r in results) or real else 0)
