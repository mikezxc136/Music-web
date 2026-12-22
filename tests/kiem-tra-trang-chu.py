"""Test trang chủ (không cần Supabase): python3 tests/kiem-tra-trang-chu.py
Kiểm tra ở 1440, 820 và 390px: không tràn ngang, tab nội dung, lọc bài hát, bài học thử, neo, khối đang ẩn.
Muốn dùng Chrome có sẵn: đặt biến CHROME_PATH. Ảnh chụp lưu vào tests/anh/."""
import asyncio, os, re, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'anh'; SHOTS.mkdir(exist_ok=True)
BASE = 'http://127.0.0.1:8097/'
results = []; errors = []
def ok(name, cond, extra=''): results.append(('✓' if cond else '✗') + ' ' + name + (' — ' + str(extra) if extra and not cond else ''))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
        for w in (1440, 820, 390):
            pg = await b.new_page(viewport={'width': w, 'height': 900})
            await pg.route('**/*', lambda r: r.abort() if 'fonts.g' in r.request.url else r.continue_())
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
            await pg.goto(BASE + 'index.html'); await pg.wait_for_selector('.song-card')
            over = await pg.evaluate('document.documentElement.scrollWidth - innerWidth'); ok(f'[{w}] Không tràn ngang', over <= 0, over)
            ok(f'[{w}] Một h1, 4 bài hát', await pg.locator('h1').count() == 1 and await pg.locator('.song-card').count() == 4)
            small = await pg.evaluate("""[...document.querySelectorAll('a[href],button,summary')].filter(e => { const r = e.getBoundingClientRect(); return r.height && r.height < 43.5 && getComputedStyle(e).display !== 'inline'; }).map(e => e.textContent.trim().slice(0, 30))""")
            ok(f'[{w}] Vùng bấm từ 44px', [s for s in small if s != 'Bỏ qua, tới nội dung chính'] == [], small)
            await pg.click('#nang-cao [data-outline]'); ok(f'[{w}] Xem nội dung khóa nâng cao mở đúng tab', await pg.is_visible('#noi-dung-nang-cao') and not await pg.is_visible('#noi-dung-co-ban'))
            await pg.click('#outline-tabs button:first-child'); ok(f'[{w}] Quay lại tab cơ bản', await pg.is_visible('#noi-dung-co-ban'))
            await pg.click('#song-tabs button:has-text("Nhạc Trịnh")'); ok(f'[{w}] Lọc bài hát', await pg.locator('.song-card').count() == 1)
            await pg.click('#song-tabs button:has-text("Tất cả")')
            ok(f'[{w}] Neo cho các trang khác còn đủ', await pg.evaluate("['co-ban','nang-cao','bai-hat','giao-vien'].every(i => document.getElementById(i))"))
            ok(f'[{w}] Cảm nhận và hoàn tiền chưa có nội dung thì ẩn', not await pg.is_visible('#cam-nhan') and not await pg.is_visible('text=[CHÍNH SÁCH HOÀN TIỀN]'))
            await pg.click('.trial'); ok(f'[{w}] Chưa có bài học thử: báo sắp ra mắt', 'Bài học thử' in await pg.inner_text('#toast'))
            if w < 900:
                await pg.click('.nav-toggle'); ok(f'[{w}] Menu mở được, có Đăng nhập', await pg.is_visible('.main-nav .nav-login')); await pg.click('.nav-toggle')
            await pg.wait_for_timeout(2900); await pg.evaluate("document.activeElement.blur(); document.querySelectorAll('img').forEach(i => i.loading = 'eager')"); await pg.evaluate('scrollTo(0,0)'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'{SHOTS}/trang-chu-{w}.png', full_page=True); await pg.close()
        pg = await b.new_page()
        async def data(r): await r.fulfill(body=re.sub(r"HDH_TRIAL_LESSON = ''", "HDH_TRIAL_LESSON = 'ma-bai-1'", (ROOT / 'assets/js/data.js').read_text(encoding='utf-8')), content_type='application/javascript')
        await pg.route('**/data.js', data); await pg.goto(BASE + 'index.html')
        ok('Có mã bài học thử: nút mở trang học', await pg.get_attribute('.trial', 'href') == 'hoc.html?bai=ma-bai-1' and await pg.get_attribute('.trial', 'data-soon') is None)
        await b.close()

srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8097', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try: asyncio.run(main())
finally: srv.terminate()
print('\n'.join(results)); print('Lỗi trang:', errors or 'không')
sys.exit(1 if errors or any(r.startswith('✗') for r in results) else 0)
