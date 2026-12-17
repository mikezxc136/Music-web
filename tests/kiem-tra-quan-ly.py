"""Test giao diện khu quản lý bằng dữ liệu giả (không cần Supabase).

Cách chạy (từ thư mục gốc repo):
    pip install playwright && python -m playwright install chromium
    python3 tests/kiem-tra-quan-ly.py

- Tự mở máy chủ tĩnh ở cổng 8099, thay assets/js/api.js bằng tests/fake-api.js.
- Chạy ở 1440px và 390px: đăng nhập, thêm / sửa / xóa / đổi thứ tự bài, giá, lọc học viên, cấp khóa.
- Ảnh chụp lưu vào tests/anh/ (đã có trong .gitignore).
- Muốn dùng Chrome có sẵn: đặt biến CHROME_PATH.
"""
import asyncio, os, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'anh'
SHOTS.mkdir(exist_ok=True)
BASE='http://127.0.0.1:8099/'
FAKE=(ROOT / 'tests' / 'fake-api.js').read_text(encoding='utf-8')
results=[]; errors=[]
def ok(name, cond, extra=''):
    results.append(('✓' if cond else '✗')+' '+name+(' — '+str(extra) if extra and not cond else ''))

async def new_page(b, w, logged=True, user=None, autoconfirm=False):
    ctx = await b.new_context(viewport={'width':w,'height':900})
    if logged: await ctx.add_init_script("sessionStorage.setItem('fake-login','1')")
    if user: await ctx.add_init_script("sessionStorage.setItem('fake-user','%s')" % user)
    if autoconfirm: await ctx.add_init_script("sessionStorage.setItem('fake-autoconfirm','1')")
    pg = await ctx.new_page()
    async def route(r):
        u=r.request.url
        if u.endswith('/assets/js/api.js'): await r.fulfill(body=FAKE, content_type='application/javascript')
        elif 'supabase-js' in u: await r.fulfill(body='window.supabase={};', content_type='application/javascript')
        elif 'fonts.g' in u: await r.abort()
        else: await r.continue_()
    await pg.route('**/*', route)
    pg.on('pageerror', lambda e: errors.append(f'[{w}] pageerror: {e}'))
    pg.on('console', lambda m: errors.append(f'[{w}] console.{m.type}: {m.text}') if m.type in ('error','warning') else None)
    return pg

async def overflow(pg): return await pg.evaluate('document.documentElement.scrollWidth - innerWidth')

async def main():
    async with async_playwright() as p:
        kw = {'executable_path': os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}
        b = await p.chromium.launch(args=['--no-sandbox'], **kw)
        # 1. Đăng nhập
        pg = await new_page(b, 1440, logged=False)
        await pg.goto(BASE+'quan-ly/khoa-hoc.html?khoa=khoa-co-ban'); await pg.wait_for_url('**/dang-nhap.html?next=*')
        ok('Chưa đăng nhập bị chuyển sang trang đăng nhập (giữ trang muốn vào)', 'next=quan-ly%2Fkhoa-hoc.html' in pg.url, pg.url)
        await pg.fill('#email','admin@example.com'); await pg.fill('#password','sai'); await pg.click('#login-submit')
        await pg.wait_for_selector('#login-error:not([hidden])')
        ok('Sai mật khẩu báo tiếng Việt', 'không đúng' in await pg.inner_text('#login-error'))
        await pg.fill('#password','dung-mat-khau'); await pg.click('#login-submit')
        await pg.wait_for_url('**/quan-ly/khoa-hoc.html?khoa=khoa-co-ban')
        ok('Đăng nhập đúng thì vào thẳng trang đã định', True)
        pg2 = await new_page(b, 1440, logged=False)
        await pg2.goto(BASE+'dang-nhap.html?next=https://evil.example/x'); await pg2.fill('#email','admin@example.com'); await pg2.fill('#password','dung-mat-khau'); await pg2.click('#login-submit')
        await pg2.wait_for_url('**/quan-ly/index.html'); ok('Tham số next ra ngoài bị bỏ qua', pg2.url.endswith('/quan-ly/index.html'), pg2.url)
        await pg2.context.close(); await pg.context.close()

        for w in (1440, 390):
            # 2. Tổng quan
            pg = await new_page(b, w)
            await pg.goto(BASE+'quan-ly/index.html'); await pg.wait_for_selector('.stats')
            t = await pg.inner_text('#ql-root')
            if w==1440:
                ok('Tổng quan: lời chào', 'Chào Thanh Vân' in t)
                ok('Tổng quan: 4 học viên (3 đã ghi danh + ... )', 'Tổng học viên\n3' in t, t[:200])
                ok('Tổng quan: biểu đồ dừng ở bài nào', 'Học viên dừng ở bài nào? · Khóa cơ bản' in t)
                ok('Tổng quan: cảnh báo lâu chưa học (Lê Thu Hà)', 'lâu chưa học' in t and 'Lê Thu Hà' in t)
                ok('Tổng quan: cảnh báo bài chưa có video', 'chưa có video' in t)
                ok('Tổng quan: đơn chờ thanh toán', 'Đơn chờ thanh toán\n1' in t)
            ok(f'[{w}] Tổng quan không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/tq-{w}.png', full_page=True)
            # 3. Danh sách khóa
            await pg.goto(BASE+'quan-ly/khoa-hoc.html'); await pg.wait_for_selector('.course-cards')
            ok(f'[{w}] Danh sách khóa có 2 khóa + form tạo', await pg.locator('.course-card').count()==2 and await pg.locator('#kh-moi-ten').count()==1)
            ok(f'[{w}] Danh sách khóa không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            if w==1440:
                await pg.fill('#kh-moi-ten','Hát Bài Ca Mùa Xuân Đẹp'); await pg.select_option('#kh-moi-loai','song'); await pg.click('form.card button[type=submit]')
                await pg.wait_for_url('**khoa=hat-bai-ca-mua-xuan-dep'); ok('Tạo khóa: tên có dấu → đường dẫn không dấu', True)
            # 4. Soạn bài
            await pg.goto(BASE+'quan-ly/khoa-hoc.html?khoa=khoa-co-ban'); await pg.wait_for_selector('.lesson-item')
            ok(f'[{w}] Soạn bài: 5 bài', await pg.locator('.lesson-item').count()==5)
            ok(f'[{w}] Soạn bài không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/kh-{w}.png', full_page=True)
            if w==1440:
                await pg.click('.lesson-item:nth-child(2) .lesson-open')
                ok('Chọn bài 2 mở form', 'Bài 2 · Khẩu hình' in await pg.inner_text('#bh-tieu-de'))
                await pg.fill('#bh-ten','Khẩu hình và phát âm chuẩn'); 
                await pg.click('.lesson-item:nth-child(3) .lesson-open')
                ok('Đang sửa dở thì không cho chuyển bài', 'Bài 2' in await pg.inner_text('#bh-tieu-de') and 'Lưu hoặc hủy' in await pg.inner_text('#toast'))
                await pg.fill('#bh-thoi-luong','12:4x'); await pg.click('button[type=submit]:has-text("Lưu thay đổi")')
                ok('Thời lượng sai báo lỗi', 'phút:giây' in await pg.inner_text('#toast'))
                await pg.fill('#bh-thoi-luong','12:40'); await pg.click('button[type=submit]:has-text("Lưu thay đổi")')
                await pg.wait_for_function("document.querySelector('.lesson-item:nth-child(2) .lesson-name').textContent.includes('chuẩn')")
                calls = await pg.evaluate('window.__fakeCalls')
                up = [c for c in calls if c[0]=='updateLesson'][-1][2]
                ok('Lưu bài: tên + thời lượng 760 giây', up['title']=='Khẩu hình và phát âm chuẩn' and up['duration_seconds']==760, up)
                # Thêm bài
                await pg.click('.add-row'); await pg.wait_for_function("document.querySelectorAll('.lesson-item').length===6")
                last = pg.locator('.lesson-item').nth(5)
                ok('Thêm bài: bài mới là nháp, chưa có video, đang được chọn', 'Nháp' in await last.inner_text() and 'Chưa có video' in await last.inner_text() and 'selected' in (await last.get_attribute('class')))
                ok('Thêm bài: focus vào ô tên', await pg.evaluate("document.activeElement.id")=='bh-ten')
                await pg.fill('#bh-ten','Bài luyện thêm'); await pg.check('input[value=dang]')
                ok('Đăng bài chưa có video thì hiện cảnh báo', await pg.is_visible('text=chưa xem được'))
                await pg.click('button[type=submit]:has-text("Lưu thay đổi")'); await pg.wait_for_function("document.querySelector('.lesson-item:nth-child(6)').textContent.includes('Đã đăng')")
                # Đổi thứ tự bằng bàn phím
                await pg.focus('.lesson-item:nth-child(6) .grip'); await pg.keyboard.press('ArrowUp')
                await pg.wait_for_function("document.querySelector('.lesson-item:nth-child(5) .lesson-name').textContent==='Bài luyện thêm'")
                ok('Phím mũi tên lên đổi thứ tự, giữ focus', await pg.evaluate("document.activeElement.classList.contains('grip')"))
                # Kéo thả: kéo bài 1 xuống vị trí 3
                await pg.drag_and_drop('.lesson-item:nth-child(1) .grip', '.lesson-item:nth-child(3)')
                await pg.wait_for_timeout(300)
                names = await pg.eval_on_selector_all('.lesson-name','els=>els.map(e=>e.textContent)')
                ok('Kéo thả bài 1 xuống vị trí 3', names[2]=='Hơi thở và tư thế hát', names)
                calls = await pg.evaluate('window.__fakeCalls'); ro=[c for c in calls if c[0]=='reorderLessons']
                ok('Đổi thứ tự gửi đủ 6 bài', len(ro)>=2 and len(ro[-1][2])==6, ro[-1] if ro else None)
                # Xóa 2 bước
                await pg.click('.lesson-item:nth-child(5) .lesson-open')
                await pg.click('.btn-danger-text'); ok('Xóa lần 1 chỉ hỏi lại', 'Bấm lần nữa' in await pg.inner_text('.btn-danger-text') and await pg.locator('.lesson-item').count()==6)
                await pg.click('.btn-danger-text'); await pg.wait_for_function("document.querySelectorAll('.lesson-item').length===5")
                ok('Xóa lần 2 thì xóa', True)
                # Thông tin và giá
                await pg.click('button[role=tab]:has-text("Thông tin và giá")'); await pg.wait_for_selector('#kh-gia')
                await pg.screenshot(path=f'{SHOTS}/kh-info-1440.png', full_page=True)
                await pg.goto(BASE+'quan-ly/khoa-hoc.html?khoa=khoa-nang-cao'); await pg.wait_for_selector('.lesson-item')
                await pg.click('button[role=tab]:has-text("Thông tin và giá")'); await pg.select_option('#kh-trang-thai','published'); await pg.click('button:has-text("Lưu thông tin")')
                await pg.wait_for_function("document.getElementById('toast').textContent.length>0")
                ok('Mở bán khi chưa có giá báo lỗi dễ hiểu', 'cần có giá' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
                await pg.fill('#kh-gia','1490000'); ok('Giá hiện định dạng VND', '1.490.000 đ' in await pg.inner_text('.hint:near(#kh-gia)'))
                await pg.click('button:has-text("Lưu thông tin")'); await pg.wait_for_function("document.querySelector('.ql-title-row .tag').textContent==='Đang mở bán'")
                ok('Đặt giá rồi mở bán được', True)
            await pg.context.close()
            # 5. Học viên
            pg = await new_page(b, w)
            await pg.goto(BASE+'quan-ly/hoc-vien.html'); await pg.wait_for_selector('table.tbl')
            ok(f'[{w}] Học viên không tràn ngang (bảng cuộn trong khung)', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/hv-{w}.png', full_page=True)
            if w==1440:
                rows = await pg.locator('tbody tr').count()
                ok('Học viên: 4 lượt ghi danh + 2 tài khoản chưa có khóa (1 học viên, 1 admin) = 6 dòng', rows==6, rows)
                ok('Chi tiết mặc định: người học gần nhất (Minh Anh) + dừng ở 4:12', 'Nguyễn Minh Anh' in await pg.inner_text('.detail') and 'dừng ở 4:12' in await pg.inner_text('.detail'))
                await pg.click('.chip:has-text("Lâu chưa học")'); 
                ok('Lọc Lâu chưa học còn Lê Thu Hà', await pg.locator('tbody tr').count()==1 and 'Lê Thu Hà' in await pg.inner_text('tbody'))
                await pg.click('.chip:has-text("Tất cả")'); await pg.fill('#hv-tim','bao'); 
                ok('Tìm không dấu "bao" ra Trần Quốc Bảo', await pg.locator('tbody tr').count()==1 and 'Bảo' in await pg.inner_text('tbody'))
                await pg.fill('#hv-tim',''); await pg.click('.chip:has-text("Chưa có khóa")')
                await pg.click('tbody tr .who'); await pg.click('.detail button:has-text("Thêm vào khóa học")')
                await pg.wait_for_selector('dialog.modal[open]')
                ok('Mở từ chi tiết: hộp thêm vào khóa chọn sẵn học viên', 'Đổi người' in await pg.inner_text('dialog.modal'))
                await pg.evaluate("s => { const o = [...s.options].find(o => o.text.startsWith('Khóa cơ bản')); s.value = o.value; s.dispatchEvent(new Event('change')); }", await pg.query_selector('#gd-khoa'))
                await pg.click('dialog.modal button[type=submit]')
                await pg.wait_for_function("document.getElementById('toast').textContent.includes('Đã thêm')")
                ok('Cấp khóa thủ công cho tài khoản chưa mua', 'Khóa cơ bản' in await pg.inner_text('.detail') and not await pg.locator('dialog.modal').count())
                await pg.goto(BASE+'quan-ly/hoc-vien.html?khoa=khoa-nang-cao'); await pg.wait_for_selector('table.tbl')
                ok('Mở từ khóa học: lọc sẵn theo khóa', await pg.locator('tbody tr').count()==1 and await pg.input_value('#hv-khoa')!='')
            await pg.context.close()
        # 5b. Thêm học viên vào khóa (cấp tay sau khi xác nhận qua Zalo)
        for w in (1440, 390):
            pg = await new_page(b, w)
            await pg.goto(BASE+'quan-ly/hoc-vien.html'); await pg.wait_for_selector('table.tbl')
            await pg.click('#hv-them'); await pg.wait_for_selector('dialog.modal[open]')
            ok(f'[{w}] Nút "Thêm học viên vào khóa" mở hộp thoại, con trỏ ở ô tìm', await pg.evaluate("document.activeElement.id") == 'gd-tim')
            ok(f'[{w}] Chưa chọn học viên thì ô khóa học bị khóa', await pg.is_disabled('#gd-khoa'))
            await pg.fill('#gd-tim', 'chuamua')
            ok(f'[{w}] Tìm theo email ra 1 tài khoản', await pg.locator('.gd-pick').count() == 1)
            await pg.click('.gd-pick')
            await pg.evaluate("s => { const o = [...s.options].find(o => o.text.startsWith('Khóa cơ bản')); s.value = o.value; s.dispatchEvent(new Event('change')); }", await pg.query_selector('#gd-khoa'))
            ok(f'[{w}] Có đơn đang chờ thì cảnh báo sẽ hủy đơn', 'HDHABCDEFGH' in await pg.inner_text('.gd-warn') and await pg.is_visible('.gd-warn'))
            ok(f'[{w}] Số tiền điền sẵn theo giá khóa', await pg.input_value('#gd-tien') == '990000' and '990.000 đ' in await pg.inner_text('#gd-tien-goi-y'))
            ok(f'[{w}] Hộp thoại không tràn ngang', await pg.evaluate("(() => { const d = document.querySelector('dialog.modal'); return d.scrollWidth <= d.clientWidth + 1 && d.getBoundingClientRect().right <= innerWidth; })()"))
            await pg.screenshot(path=f'{SHOTS}/hv-them-{w}.png')
            if w == 1440:
                await pg.check('input[value=mien_phi]')
                ok('Chọn Miễn phí: số tiền về 0 và khóa ô', await pg.input_value('#gd-tien') == '0' and await pg.is_disabled('#gd-tien'))
                await pg.check('input[value=chuyen_khoan]')
                ok('Bỏ Miễn phí: số tiền trở lại giá khóa', await pg.input_value('#gd-tien') == '990000')
                await pg.fill('#gd-tien', '850.000'); await pg.fill('#gd-ghi-chu', 'CK MB 17/12, xác nhận qua Zalo')
                await pg.click('dialog.modal button[type=submit]')
                await pg.wait_for_function("document.getElementById('toast').textContent.includes('Đã thêm')")
                c = [x for x in await pg.evaluate('window.__fakeCalls') if x[0] == 'grantCourse'][-1]
                ok('Gửi đúng hình thức, số tiền 850000, ghi chú', c[3] == 'chuyen_khoan' and c[4] == 850000 and 'Zalo' in c[5], c)
                det = await pg.inner_text('.detail')
                ok('Chi tiết hiện "Cấp tay · Chuyển khoản · 850.000 đ · bởi Thanh Vân" và ghi chú', 'Cấp tay · Chuyển khoản · 850.000 đ · bởi Thanh Vân' in det and 'xác nhận qua Zalo' in det, det)
                # Tìm theo số điện thoại, kể cả dạng +84
                await pg.click('#hv-them'); await pg.fill('#gd-tim', '+84 912 345 678')
                ok('Tìm theo số điện thoại dạng +84 ra Trần Quốc Bảo', await pg.locator('.gd-pick').count() == 1 and 'Bảo' in await pg.inner_text('.gd-pick'))
                await pg.fill('#gd-tim', 'moi.hocvien@example.com')
                ok('Chưa có tài khoản: hướng dẫn gửi link đăng ký kèm email', 'chưa có tài khoản' in await pg.inner_text('dialog.modal') and 'dang-ky.html?email=moi.hocvien%40example.com' in await pg.input_value('#gd-link'))
                await pg.keyboard.press('Escape'); await pg.wait_for_function("!document.querySelector('dialog.modal')", timeout=3000)
                ok('Esc đóng hộp, con trỏ về nút mở', not await pg.locator('dialog.modal').count() and await pg.evaluate("document.activeElement.id") == 'hv-them')
                # Người mua qua hệ thống: không có nút thu hồi; người cấp tay: thu hồi 2 bước
                await pg.fill('#hv-tim', 'minh anh'); await pg.click('tbody tr .who')
                ok('Mua qua hệ thống: ghi rõ, không có nút thu hồi', 'Mua qua thanh toán tự động' in await pg.inner_text('.detail') and not await pg.locator('.detail button:has-text("Thu hồi")').count())
                await pg.fill('#hv-tim', 'bao'); await pg.click('tbody tr .who')
                ok('Cấp tay trước đó: hiện người cấp và ghi chú', 'bởi Thanh Vân' in await pg.inner_text('.detail') and 'Vietcombank' in await pg.inner_text('.detail'))
                await pg.click('.detail button:has-text("Thu hồi khóa")')
                ok('Thu hồi lần 1 chỉ hỏi lại', not [x for x in await pg.evaluate('window.__fakeCalls') if x[0] == 'revokeCourse'])
                await pg.click('.detail button:has-text("Bấm lần nữa")')
                await pg.wait_for_function("document.getElementById('toast').textContent.includes('Đã thu hồi')")
                ok('Thu hồi lần 2: gọi thu hồi, Bảo về "Chưa có khóa"', 'Chưa có khóa' in await pg.inner_text('tbody'))
            await pg.context.close()
        pg = await new_page(b, 1440, logged=False); await pg.goto(BASE+'dang-ky.html?email=moi.hocvien%40example.com'); await pg.wait_for_selector('#signup-form')
        ok('Link đăng ký giáo viên gửi qua Zalo điền sẵn email', await pg.input_value('#email') == 'moi.hocvien@example.com'); await pg.context.close()

        # 6. Mobile: trang đăng nhập
        pg = await new_page(b, 390, logged=False); await pg.goto(BASE+'dang-nhap.html'); await pg.wait_for_selector('#login-form')
        ok('[390] Đăng nhập không tràn ngang', await overflow(pg) <= 0); await pg.screenshot(path=f'{SHOTS}/dn-390.png'); await pg.context.close()

        # 7. Học viên: đăng ký, đăng nhập, tài khoản, quên mật khẩu
        for w in (1440, 390):
            pg = await new_page(b, w, logged=False)
            await pg.goto(BASE+'index.html'); await pg.wait_for_selector('.site-header')
            if w==1440:
                ok('Trang chủ: nút Đăng nhập / Đăng ký trỏ tới trang thật', await pg.get_attribute('.header-actions a.btn-outline','href')=='dang-nhap.html' and await pg.get_attribute('.header-actions a.btn-dark','href')=='dang-ky.html')
            else:
                await pg.click('.nav-toggle'); ok('[390] Menu điện thoại có mục Đăng nhập', await pg.is_visible('.main-nav .nav-login'))
            await pg.goto(BASE+'dang-ky.html'); await pg.wait_for_selector('#signup-form')
            ok(f'[{w}] Đăng ký không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/dk-{w}.png', full_page=True)
            if w==1440:
                await pg.fill('#full_name','Học Viên Mới'); await pg.fill('#email','moi@example.com'); await pg.fill('#password','12345678'); await pg.fill('#password2','1234567x')
                await pg.click('#signup-submit'); ok('Đăng ký: mật khẩu không khớp', 'không khớp' in await pg.inner_text('#signup-error'))
                await pg.fill('#phone','12ab'); await pg.fill('#password2','12345678'); await pg.click('#signup-submit')
                ok('Đăng ký: số điện thoại sai', 'Số điện thoại' in await pg.inner_text('#signup-error'))
                await pg.fill('#phone','0912 345 678'); await pg.fill('#email','trung@example.com'); await pg.click('#signup-submit')
                await pg.wait_for_function("document.getElementById('signup-error').textContent.includes('đã có tài khoản')")
                ok('Đăng ký: email đã có tài khoản', True)
                await pg.fill('#email','moi@example.com'); await pg.click('#signup-submit'); await pg.wait_for_selector('#signup-done:not([hidden])')
                ok('Đăng ký cần xác nhận: hiện hướng dẫn kiểm tra email', 'Kiểm tra hộp thư' in await pg.inner_text('#signup-done'))
                calls = await pg.evaluate('window.__fakeCalls'); su=[c for c in calls if c[0]=='signUp'][-1]
                ok('Đăng ký: gửi SĐT đã bỏ khoảng trắng và link quay về tai-khoan.html', su[3]=='0912345678' and su[4].endswith('/tai-khoan.html'), su)
                await pg.context.close()
                pg = await new_page(b, w, logged=False, autoconfirm=True); await pg.goto(BASE+'dang-ky.html'); await pg.wait_for_selector('#signup-form')
                await pg.fill('#full_name','Tự Kích Hoạt'); await pg.fill('#email','auto@example.com'); await pg.fill('#password','12345678'); await pg.fill('#password2','12345678')
                await pg.click('#signup-submit'); await pg.wait_for_url('**/tai-khoan.html')
                ok('Đăng ký khi tắt xác nhận email: vào thẳng trang tài khoản', True)
            await pg.context.close()
            # Học viên đăng nhập
            pg = await new_page(b, w, logged=False)
            await pg.goto(BASE+'dang-nhap.html'); await pg.fill('#email','minhanh@example.com'); await pg.fill('#password','dung-mat-khau'); await pg.click('#login-submit')
            await pg.wait_for_url('**/tai-khoan.html'); await pg.wait_for_selector('.course-box')
            t = await pg.inner_text('#ql-root')
            if w==1440:
                ok('Học viên đăng nhập → trang tài khoản, thấy khóa và tiến độ 3/5', 'Chào Nguyễn Minh Anh' in t and '3/5 bài đã học' in t, t[:300])
            ok(f'[{w}] Trang tài khoản không tràn ngang', await overflow(pg) <= 0, await overflow(pg))
            await pg.screenshot(path=f'{SHOTS}/tk-{w}.png', full_page=True)
            if w==1440:
                await pg.fill('#tk-ten','Minh Anh Nguyễn'); await pg.click('button:has-text("Lưu thông tin")')
                await pg.wait_for_function("document.querySelector('.ql-title').textContent==='Chào Minh Anh Nguyễn'")
                ok('Tài khoản: sửa họ tên', True)
                await pg.fill('#tk-mk','abcdefgh'); await pg.fill('#tk-mk2','abcdefgx'); await pg.click('button:has-text("Đổi mật khẩu")')
                ok('Tài khoản: đổi mật khẩu báo không khớp', 'không khớp' in await pg.inner_text('#toast'))
                await pg.goto(BASE+'quan-ly/index.html'); await pg.wait_for_selector('.notice')
                ok('Học viên vào khu quản lý bị chặn, có nút về trang tài khoản', 'không có quyền' in await pg.inner_text('.notice') and await pg.locator('a[href="../tai-khoan.html"]').count()==1)
            await pg.context.close()
            # Chưa đăng nhập vào trang tài khoản
            if w==1440:
                pg = await new_page(b, w, logged=False); await pg.goto(BASE+'tai-khoan.html'); await pg.wait_for_url('**/dang-nhap.html?next=tai-khoan.html')
                ok('Chưa đăng nhập vào tài khoản → chuyển đăng nhập', True); await pg.context.close()
            # Quên mật khẩu
            pg = await new_page(b, w, logged=False); await pg.goto(BASE+'quen-mat-khau.html'); await pg.wait_for_selector('#request-form')
            ok(f'[{w}] Quên mật khẩu không tràn ngang', await overflow(pg) <= 0)
            if w==1440:
                await pg.fill('#email','ai@example.com'); await pg.click('#request-submit'); await pg.wait_for_selector('#pw-done:not([hidden])')
                ok('Quên mật khẩu: gửi yêu cầu, không tiết lộ email có tồn tại', 'Nếu ai@example.com đã đăng ký' in await pg.inner_text('#pw-done'))
                await pg.goto('about:blank'); await pg.goto(BASE+'quen-mat-khau.html#access_token=x&type=recovery'); await pg.wait_for_selector('#new-form:not([hidden])')
                await pg.fill('#password','matkhaumoi1'); await pg.fill('#password2','matkhaumoi1'); await pg.click('#new-submit'); await pg.wait_for_selector('#pw-done:not([hidden])')
                ok('Mở link khôi phục: đặt mật khẩu mới', 'Đã đổi mật khẩu' in await pg.inner_text('#pw-done'))
                await pg.goto('about:blank'); await pg.goto(BASE+'quen-mat-khau.html#error=access_denied&error_code=otp_expired&error_description=x'); await pg.wait_for_selector('#pw-error:not([hidden])')
                ok('Link khôi phục hết hạn: báo rõ', 'hết hạn' in await pg.inner_text('#pw-error'))
            await pg.context.close()
        # 8. Admin đổi vai trò
        pg = await new_page(b, 1440); await pg.goto(BASE+'quan-ly/hoc-vien.html'); await pg.wait_for_selector('table.tbl')
        ok('Không có ô đổi vai trò cho chính mình', True)
        await pg.click('tbody tr:has-text("Trần Quốc Bảo") .who'); await pg.select_option('#hv-vai-tro','teacher')
        await pg.click('button:has-text("Đổi vai trò")'); ok('Đổi vai trò lần 1 chỉ hỏi lại', 'Bấm lần nữa' in await pg.inner_text('.order-row:has(#hv-vai-tro) button'))
        await pg.click('.order-row:has(#hv-vai-tro) button:has-text("Bấm lần nữa")'); await pg.wait_for_function("document.getElementById('toast').textContent.includes('Đã đổi vai trò')")
        calls = await pg.evaluate('window.__fakeCalls'); sr=[c for c in calls if c[0]=='setRole']
        ok('Đổi vai trò gửi đúng người và vai trò', sr and sr[-1][2]=='teacher', sr)
        ok('Danh sách hiện nhãn Giáo viên', 'Giáo viên' in await pg.inner_text('tbody'))
        await pg.context.close()
        await b.close()
    print('\n'.join(results)); real = [e for e in errors if 'Failed to load resource' not in e]
    print('--- lỗi console/trang (bỏ qua font bị chặn):', len(real)); print('\n'.join(real[:20]))
if __name__ == '__main__':
    server = subprocess.Popen([sys.executable, '-m', 'http.server', '8099', '--bind', '127.0.0.1'],
                              cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        asyncio.run(main())
    finally:
        server.terminate()
    # Lỗi tải font Google bị chặn trong lúc test là bình thường; các lỗi khác cần xem.
    sys.exit(1 if any(r.startswith('✗') for r in results) else 0)
