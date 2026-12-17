// Test phần mã hóa của Edge Function Mux, không cần mạng.
// Chạy: node tests/kiem-tra-mux.mjs
import { generateKeyPairSync, createVerify, createHmac } from 'node:crypto';
import { importSigningKey, signPlaybackToken, verifyWebhookSignature } from '../supabase/functions/_shared/mux.js';

let fail = 0;
function ok(name, cond, extra) { console.log((cond ? '✓ ' : '✗ ') + name + (cond ? '' : ' — ' + (extra ?? ''))); if (!cond) fail++; }
const b64urlDecode = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// 1. Khóa giống Mux: PEM PKCS#1 rồi base64 cả file
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pkcs1Pem = privateKey.export({ type: 'pkcs1', format: 'pem' });
const pkcs8Pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const muxStyle = Buffer.from(pkcs1Pem).toString('base64');

for (const [label, input] of [['base64 của PEM PKCS#1 (dạng Mux trả về)', muxStyle], ['PEM PKCS#8 thô', pkcs8Pem]]) {
  const key = await importSigningKey(input);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = await signPlaybackToken(key, 'key-123', 'playback-abc', 'v', exp);
  const [h, p, s] = token.split('.');
  const verify = createVerify('RSA-SHA256'); verify.update(h + '.' + p);
  ok('Ký token RS256 kiểm được bằng public key — ' + label, verify.verify(publicKey, b64urlDecode(s)));
  const header = JSON.parse(b64urlDecode(h)), payload = JSON.parse(b64urlDecode(p));
  ok('Header có alg RS256 và kid — ' + label, header.alg === 'RS256' && header.kid === 'key-123');
  ok('Claims đúng sub/aud/exp/kid — ' + label, payload.sub === 'playback-abc' && payload.aud === 'v' && payload.exp === exp && payload.kid === 'key-123', JSON.stringify(payload));
}
let threw = false;
try { await importSigningKey(''); } catch { threw = true; }
ok('Thiếu khóa thì báo lỗi rõ', threw);

// 2. Chữ ký webhook
const secret = 'webhook-secret-thu';
const body = JSON.stringify({ type: 'video.asset.ready', data: { id: 'asset1' } });
const now = Math.floor(Date.now() / 1000);
const sig = createHmac('sha256', secret).update(now + '.' + body).digest('hex');
ok('Webhook đúng chữ ký được chấp nhận', await verifyWebhookSignature(body, `t=${now},v1=${sig}`, secret));
ok('Nhiều v1, một cái đúng vẫn được chấp nhận', await verifyWebhookSignature(body, `t=${now},v1=deadbeef,v1=${sig}`, secret));
ok('Sửa nội dung thì bị từ chối', !(await verifyWebhookSignature(body.replace('asset1', 'asset2'), `t=${now},v1=${sig}`, secret)));
ok('Sai secret thì bị từ chối', !(await verifyWebhookSignature(body, `t=${now},v1=${sig}`, 'secret-khac')));
const old = now - 3600, oldSig = createHmac('sha256', secret).update(old + '.' + body).digest('hex');
ok('Chữ ký quá 5 phút bị từ chối (chống gửi lại)', !(await verifyWebhookSignature(body, `t=${old},v1=${oldSig}`, secret)));
ok('Thiếu header bị từ chối', !(await verifyWebhookSignature(body, null, secret)));

console.log(fail ? `\n${fail} kiểm tra trượt` : '\nTất cả đạt');
process.exit(fail ? 1 : 0);
