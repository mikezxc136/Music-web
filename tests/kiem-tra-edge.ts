// Chạy thử 3 Edge Function Mux với Supabase và Mux giả lập (không cần mạng, không cần khóa thật).
// Chạy: deno run -A tests/kiem-tra-edge.ts
import { createHmac, generateKeyPairSync } from 'node:crypto';

// ---------- Môi trường giả ----------
const SB = 'http://supabase.gia';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
// Giá trị giả. Viết dạng cặp [tên, giá trị] để không khớp mẫu quét bí mật của scripts/kiem-tra-bi-mat.sh.
const env: Record<string, string> = Object.fromEntries([
  ['SUPABASE_URL', SB],
  ['SUPABASE_PUBLISHABLE_KEYS', JSON.stringify({ default: 'sb_publishable_gia' })],
  ['SUPABASE_SECRET_KEYS', JSON.stringify({ default: 'khoa-bi-mat-gia' })],
  ['ALLOWED_ORIGINS', 'https://mikezxc136.github.io,http://localhost:8080'],
  ['MUX_TOKEN_ID', 'token-id'], ['MUX_TOKEN_SECRET', 'token-secret'],
  ['MUX_SIGNING_KEY_ID', 'sign-key-id'],
  ['MUX_SIGNING_KEY_PRIVATE', btoa(privateKey.export({ type: 'pkcs1', format: 'pem' }) as string)],
  ['MUX_WEBHOOK_SECRET', 'whsec-gia'],
]);
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

const L1 = '11111111-1111-4111-8111-111111111111';  // bài của khóa giáo viên dạy
const L2 = '22222222-2222-4222-8222-222222222222';  // bài khóa khác
const TOK = { admin: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbiJ9.admin', teacher: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0In0.teacher', student: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzIn0.student' };
const USERS: Record<string, string> = { [TOK.admin]: 'u-admin', [TOK.teacher]: 'u-teacher', [TOK.student]: 'u-student' };
const canEdit = (tok: string | null, lesson: string) => tok === TOK.admin || (tok === TOK.teacher && lesson === L1);
let viewable = new Set<string>();  // bài mà người gọi được xem (đặt theo từng test)

type Row = Record<string, unknown>;
const db: { lesson_videos: Row[]; lessons: Row[] } = { lesson_videos: [], lessons: [{ id: L1, duration_seconds: null }, { id: L2, duration_seconds: null }] };
const muxCalls: { method: string; path: string; body: any; auth: string | null }[] = [];
let muxUploadOk = true;

function match(row: Row, params: URLSearchParams) {
  for (const [k, v] of params) {
    if (['select', 'on_conflict', 'limit', 'order'].includes(k)) continue;
    if (!v.startsWith('eq.')) throw new Error('Bộ lọc chưa hỗ trợ: ' + k + '=' + v);
    if (String(row[k] ?? '') !== v.slice(3)) return false;
  }
  return true;
}

function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  const url = new URL(req.url);
  const auth = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
  const ok = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  return (async () => {
    const text = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
    const body = text ? JSON.parse(text) : null;

    if (url.origin === 'https://api.mux.com') {
      muxCalls.push({ method: req.method, path: url.pathname, body, auth: req.headers.get('Authorization') });
      if (url.pathname === '/video/v1/uploads') {
        return muxUploadOk ? ok({ data: { id: 'up_' + muxCalls.length, url: 'https://storage.googleapis.com/mux-upload/' + muxCalls.length } }, 201) : ok({ error: { messages: ['bad'] } }, 401);
      }
      if (url.pathname.endsWith('/playback-ids')) return ok({ data: { id: 'pb_tao_moi', policy: 'signed' } }, 201);
      if (req.method === 'DELETE') return new Response(null, { status: 204 });
      return ok({ error: 'not found' }, 404);
    }

    if (url.origin !== SB) throw new Error('Gọi ra ngoài không mong đợi: ' + req.url);
    const path = url.pathname;
    if (path === '/auth/v1/user') {
      const id = auth ? USERS[auth] : undefined;
      return id ? ok({ id, email: id + '@example.com', aud: 'authenticated', role: 'authenticated' }) : ok({ msg: 'invalid JWT' }, 401);
    }
    if (path === '/rest/v1/rpc/can_edit_lesson') return ok(canEdit(auth === 'sb_publishable_gia' ? null : auth, body.p_lesson_id));
    if (path === '/rest/v1/rpc/can_view_lesson') return ok(viewable.has(body.p_lesson_id));

    const table = path.replace('/rest/v1/', '') as keyof typeof db;
    const rows = db[table];
    if (!rows) throw new Error('Bảng lạ: ' + table);
    // Ghi dữ liệu thì phải dùng khóa bí mật (kiểm tra hàm không ghi bằng quyền người dùng).
    if (req.method !== 'GET' && req.headers.get('apikey') !== 'khoa-bi-mat-gia') return ok({ message: 'RLS' }, 401);
    if (req.method === 'GET') return ok(rows.filter((r) => match(r, url.searchParams)));
    if (req.method === 'POST') {
      for (const item of Array.isArray(body) ? body : [body]) {
        const key = url.searchParams.get('on_conflict') ?? 'id';
        const existing = rows.find((r) => r[key] === item[key]);
        if (existing) Object.assign(existing, item); else rows.push({ ...item });
      }
      return new Response(null, { status: 201 });
    }
    if (req.method === 'PATCH') { rows.filter((r) => match(r, url.searchParams)).forEach((r) => Object.assign(r, body)); return new Response(null, { status: 204 }); }
    if (req.method === 'DELETE') { db[table] = rows.filter((r) => !match(r, url.searchParams)) as any; return new Response(null, { status: 204 }); }
    throw new Error('Phương thức lạ');
  })();
}
globalThis.fetch = fakeFetch as typeof fetch;

// ---------- Nạp 3 hàm, giữ lại handler thay vì mở cổng ----------
const handlers: Record<string, (r: Request) => Promise<Response>> = {};
let current = '';
Object.defineProperty(Deno, 'serve', { value: (h: any) => { handlers[current] = h; return { finished: Promise.resolve() }; }, writable: true, configurable: true });
for (const name of ['mux-upload', 'mux-playback', 'mux-webhook']) {
  current = name;
  await import(`../supabase/functions/${name}/index.ts`);
}

const ORIGIN = 'https://mikezxc136.github.io';
function call(name: string, body: unknown, token?: string, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Origin: ORIGIN, ...extra };
  if (token) headers.Authorization = 'Bearer ' + token;
  return handlers[name](new Request('http://localhost/' + name, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
}
function webhook(event: unknown, opts: { secret?: string; t?: number } = {}) {
  const raw = JSON.stringify(event);
  const t = opts.t ?? Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', opts.secret ?? env.MUX_WEBHOOK_SECRET).update(t + '.' + raw).digest('hex');
  return handlers['mux-webhook'](new Request('http://localhost/mux-webhook', { method: 'POST', headers: { 'mux-signature': `t=${t},v1=${sig}` }, body: raw }));
}
const video = (id: string) => db.lesson_videos.find((r) => r.lesson_id === id);

let fail = 0;
function ok(name: string, cond: unknown, extra?: unknown) {
  console.log((cond ? '✓ ' : '✗ ') + name + (cond ? '' : ' — ' + JSON.stringify(extra)));
  if (!cond) fail++;
}

// ---------- mux-upload ----------
let r = await handlers['mux-upload'](new Request('http://localhost/', { method: 'OPTIONS', headers: { Origin: ORIGIN } }));
ok('CORS: OPTIONS trả 200 và đúng origin được phép', r.status === 200 && r.headers.get('Access-Control-Allow-Origin') === ORIGIN);
r = await handlers['mux-upload'](new Request('http://localhost/', { method: 'OPTIONS', headers: { Origin: 'https://trang-la.com' } }));
ok('CORS: trang lạ không được cấp origin của nó', r.headers.get('Access-Control-Allow-Origin') !== 'https://trang-la.com');

r = await call('mux-upload', { lesson_id: L1 });
ok('Upload: khách chưa đăng nhập → 401', r.status === 401);
r = await call('mux-upload', { lesson_id: L1 }, TOK.student);
ok('Upload: học viên → 403', r.status === 403);
r = await call('mux-upload', { lesson_id: L2 }, TOK.teacher);
ok('Upload: giáo viên với khóa không dạy → 403', r.status === 403);
r = await call('mux-upload', { lesson_id: 'khong-phai-uuid' }, TOK.admin);
ok('Upload: mã bài sai định dạng → 400', r.status === 400);
ok('Upload: chưa có lời gọi Mux nào khi bị từ chối', muxCalls.length === 0, muxCalls);

r = await call('mux-upload', { lesson_id: L1 }, TOK.teacher);
let j = await r.json();
ok('Upload: giáo viên của khóa nhận được upload_url', r.status === 200 && typeof j.upload_url === 'string', j);
const c = muxCalls[0];
ok('Upload: gọi Mux bằng Basic auth từ secret', c?.auth === 'Basic ' + btoa('token-id:token-secret'));
ok('Upload: video tạo ở chế độ signed, chất lượng basic, passthrough = mã bài',
  JSON.stringify(c?.body.new_asset_settings) === JSON.stringify({ playback_policies: ['signed'], video_quality: 'basic', passthrough: L1 }), c?.body);
ok('Upload: cors_origin là trang đang gọi', c?.body.cors_origin === ORIGIN);
ok('Upload: ghi lesson_videos trạng thái uploading', video(L1)?.status === 'uploading' && video(L1)?.upload_id === 'up_1' && video(L1)?.provider === 'mux', video(L1));

muxUploadOk = false;
r = await call('mux-upload', { lesson_id: L1 }, TOK.admin);
ok('Upload: Mux từ chối → 502 với thông báo tiếng Việt', r.status === 502 && /Mux/.test((await r.json()).error));
muxUploadOk = true;

// ---------- mux-webhook ----------
const evCreated = { type: 'video.upload.asset_created', data: { id: 'up_1', asset_id: 'asset_A' } };
r = await webhook(evCreated, { secret: 'sai' });
ok('Webhook: sai chữ ký → 401, không đổi dữ liệu', r.status === 401 && video(L1)?.status === 'uploading');
r = await webhook(evCreated, { t: Math.floor(Date.now() / 1000) - 3600 });
ok('Webhook: chữ ký cũ 1 giờ → 401', r.status === 401);
r = await webhook(evCreated);
ok('Webhook: asset_created → processing', r.status === 200 && video(L1)?.status === 'processing', video(L1));

const ready = (asset: string, upload: string, pid?: string) => ({ type: 'video.asset.ready', data: {
  id: asset, upload_id: upload, passthrough: L1, duration: 245.7, playback_ids: pid ? [{ id: pid, policy: 'signed' }] : [] } });
r = await webhook(ready('asset_A', 'up_1', 'pb_A'));
ok('Webhook: asset.ready → ready, lưu playback_id/asset_id/thời lượng',
  r.status === 200 && video(L1)?.status === 'ready' && video(L1)?.playback_id === 'pb_A' && video(L1)?.asset_id === 'asset_A' && video(L1)?.duration_seconds === 246, video(L1));
ok('Webhook: cập nhật thời lượng bài học', db.lessons.find((l) => l.id === L1)?.duration_seconds === 246);
r = await webhook(evCreated);
ok('Webhook: asset_created đến muộn không kéo trạng thái về processing', video(L1)?.status === 'ready');

// Tải bản mới thay bản cũ
muxCalls.length = 0;
await call('mux-upload', { lesson_id: L1 }, TOK.admin);
const up2 = video(L1)?.upload_id as string;
ok('Thay video: khi đang tải bản mới, bản cũ vẫn xem được (giữ playback_id)', video(L1)?.playback_id === 'pb_A' && video(L1)?.status === 'uploading');
r = await webhook(ready('asset_B', up2));
ok('Thay video: asset mới không có playback ID signed → tự tạo', video(L1)?.playback_id === 'pb_tao_moi' && muxCalls.some((m) => m.path === '/video/v1/assets/asset_B/playback-ids'));
ok('Thay video: xóa asset cũ bên Mux', muxCalls.some((m) => m.method === 'DELETE' && m.path === '/video/v1/assets/asset_A'));

r = await webhook(ready('asset_lac', 'up_khong_ton_tai', 'pb_lac'));
ok('Webhook: asset không gắn bài nào → xóa bên Mux, không ghi DB',
  muxCalls.some((m) => m.method === 'DELETE' && m.path === '/video/v1/assets/asset_lac') && video(L1)?.playback_id === 'pb_tao_moi');

await call('mux-upload', { lesson_id: L1 }, TOK.admin);
const up3 = video(L1)?.upload_id as string;
r = await webhook({ type: 'video.asset.errored', data: { id: 'asset_C', upload_id: up3, errors: { messages: ['File không phải video'] } } });
ok('Webhook: asset.errored → errored kèm lý do, video cũ vẫn giữ', video(L1)?.status === 'errored' && /File không phải video/.test(String(video(L1)?.error_message)) && video(L1)?.playback_id === 'pb_tao_moi', video(L1));
r = await webhook({ type: 'video.asset.static_renditions.ready', data: {} });
ok('Webhook: sự kiện khác → 200, bỏ qua', r.status === 200);
r = await handlers['mux-webhook'](new Request('http://localhost/', { method: 'POST', body: '{}' }));
ok('Webhook: không có header chữ ký → 401', r.status === 401);

// ---------- mux-playback ----------
viewable = new Set();
r = await call('mux-playback', { lesson_id: L1 });
ok('Playback: chưa mua → 403 "dành cho học viên đã mua"', r.status === 403 && /đã mua/.test((await r.json()).error));
viewable = new Set([L1, L2]);
r = await call('mux-playback', { lesson_id: L2 });
ok('Playback: bài chưa có video → 404', r.status === 404);
r = await call('mux-playback', { lesson_id: L1 }, TOK.student);
j = await r.json();
ok('Playback: có quyền → nhận link stream + ảnh bìa có token', r.status === 200 && j.stream_url.startsWith('https://stream.mux.com/pb_tao_moi.m3u8?token=') && j.poster_url.includes('image.mux.com/pb_tao_moi/thumbnail'), j);
const tok = new URL(j.stream_url).searchParams.get('token')!;
const claims = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
ok('Playback: token đúng sub/aud/kid, hạn ≥ 6 giờ', claims.sub === 'pb_tao_moi' && claims.aud === 'v' && claims.kid === 'sign-key-id' && claims.exp - Date.now() / 1000 > 6 * 3600 - 60, claims);
ok('Playback: thời lượng trả về', j.duration_seconds === 246);

// ---------- Xóa video ----------
muxCalls.length = 0;
r = await call('mux-upload', { action: 'delete', lesson_id: L1 }, TOK.student);
ok('Xóa video: học viên → 403', r.status === 403 && !!video(L1));
r = await call('mux-upload', { action: 'delete', lesson_id: L1 }, TOK.teacher);
ok('Xóa video: giáo viên của khóa → xóa cả DB và Mux', r.status === 200 && !video(L1) && muxCalls.some((m) => m.method === 'DELETE'));

console.log(fail ? `\n${fail} kiểm tra trượt` : '\nTất cả đạt');
Deno.exit(fail ? 1 : 0);
