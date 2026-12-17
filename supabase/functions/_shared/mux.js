// Mã hóa dùng chung cho các Edge Function Mux. Chỉ dùng Web Crypto, chạy được cả trong
// Deno (Supabase Edge Functions) lẫn Node 20+ (để test: tests/kiem-tra-mux.mjs).

const enc = new TextEncoder();

function base64ToBytes(b64) {
  const bin = atob(String(b64).replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function base64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function derLength(n) {
  if (n < 0x80) return Uint8Array.of(n);
  const bytes = [];
  while (n > 0) { bytes.unshift(n & 0xff); n >>= 8; }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function der(tag, content) {
  return concat(Uint8Array.of(tag), derLength(content.length), content);
}

// Khóa RSA kiểu PKCS#1 ("BEGIN RSA PRIVATE KEY") → PKCS#8, dạng Web Crypto nhận được.
function pkcs1ToPkcs8(pkcs1) {
  const version = Uint8Array.of(0x02, 0x01, 0x00);
  const rsaAlgorithm = Uint8Array.of(0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00);
  return der(0x30, concat(version, rsaAlgorithm, der(0x04, pkcs1)));
}

// Mux trả private key của signing key dưới dạng base64 của file PEM. Nhận cả PEM thô.
export async function importSigningKey(privateKey) {
  let pem = String(privateKey || '').trim();
  if (!pem) throw new Error('Thiếu MUX_SIGNING_KEY_PRIVATE');
  if (!pem.includes('BEGIN')) pem = new TextDecoder().decode(base64ToBytes(pem));
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  let keyDer = base64ToBytes(body);
  if (/BEGIN RSA PRIVATE KEY/.test(pem)) keyDer = pkcs1ToPkcs8(keyDer);
  return crypto.subtle.importKey('pkcs8', keyDer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

// Token xem video có ký của Mux: RS256, sub = playback ID,
// aud = 'v' (video), 't' (ảnh bìa), 's' (ảnh xem trước khi tua).
export async function signPlaybackToken(key, keyId, playbackId, aud, expiresAt) {
  const header = { alg: 'RS256', typ: 'JWT', kid: keyId };
  const payload = { sub: playbackId, aud, exp: expiresAt, kid: keyId };
  const input = base64url(enc.encode(JSON.stringify(header))) + '.' + base64url(enc.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(input)));
  return input + '.' + base64url(signature);
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Header "mux-signature: t=<timestamp>,v1=<hex HMAC-SHA256 của "<t>.<body thô>">".
// Từ chối nếu lệch quá toleranceSeconds (mặc định 5 phút) để chống gửi lại.
export async function verifyWebhookSignature(rawBody, header, secret, toleranceSeconds = 300, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  let timestamp = null;
  const signatures = [];
  for (const part of String(header).split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === 't') timestamp = Number(v);
    if (k === 'v1') signatures.push(v);
  }
  if (!timestamp || !signatures.length || Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = toHex(await crypto.subtle.sign('HMAC', key, enc.encode(timestamp + '.' + rawBody)));
  return signatures.some((s) => safeEqual(s, expected));
}
