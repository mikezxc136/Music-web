// Dùng chung cho các Edge Function: CORS, trả JSON, kết nối Supabase, xác định người gọi.
// Chạy trong Supabase Edge Functions (Deno). Khóa bí mật chỉ đọc từ biến môi trường của Supabase.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

// Supabase tự cung cấp SUPABASE_URL và các khóa. Dự án dùng khóa kiểu mới
// (SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS dạng JSON); khóa cũ dùng làm dự phòng.
function pickKey(jsonName: string, legacyName: string): string {
  const raw = Deno.env.get(jsonName);
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      const value = keys.default ?? Object.values(keys)[0];
      if (value) return value;
    } catch { /* dùng khóa cũ */ }
  }
  return Deno.env.get(legacyName) ?? '';
}

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const PUBLISHABLE_KEY = pickKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const SECRET_KEY = pickKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

// Các trang web được phép gọi, ví dụ "https://mikezxc136.github.io,http://localhost:8080".
export const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean);

export function allowedOrigin(req: Request): string {
  const origin = req.headers.get('Origin') ?? '';
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  return ALLOWED_ORIGINS[0] ?? '*';
}

export function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function fail(req: Request, status: number, error: string, code = ''): Response {
  return json(req, status, { error, code });
}

// Token đăng nhập của người gọi (JWT). Khách chưa đăng nhập: null.
export function bearer(req: Request): string | null {
  const h = req.headers.get('Authorization') ?? '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  return /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(token) ? token : null;
}

// Kết nối với quyền của người gọi: Row Level Security và auth.uid() áp dụng như trên trình duyệt.
export function clientAs(jwt: string | null): SupabaseClient {
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: jwt ? { headers: { Authorization: `Bearer ${jwt}` } } : {},
  });
}

// Kết nối toàn quyền (bỏ qua Row Level Security). Chỉ dùng sau khi đã kiểm tra quyền.
export function adminClient(): SupabaseClient {
  if (!SECRET_KEY) throw new Error('Thiếu khóa bí mật của Supabase trong Edge Function');
  return createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function currentUser(jwt: string | null): Promise<{ id: string; email?: string } | null> {
  if (!jwt) return null;
  const { data, error } = await adminClient().auth.getUser(jwt);
  if (error || !data?.user) return null;
  return { id: data.user.id, email: data.user.email ?? undefined };
}

// Lỗi PGRST3xx của PostgREST = token đăng nhập hết hạn hoặc sai → người dùng cần đăng nhập lại.
export function isAuthError(e: { code?: string } | null | undefined): boolean {
  return !!e?.code && /^PGRST3/.test(e.code);
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

// Gọi API của Mux bằng Access Token (Basic auth). Chỉ dùng phía server.
export async function muxApi(path: string, init: RequestInit = {}): Promise<Response> {
  const id = Deno.env.get('MUX_TOKEN_ID') ?? '';
  const secret = Deno.env.get('MUX_TOKEN_SECRET') ?? '';
  if (!id || !secret) throw new Error('Thiếu MUX_TOKEN_ID / MUX_TOKEN_SECRET trong Edge Function Secrets');
  return fetch(`https://api.mux.com${path}`, {
    ...init,
    headers: {
      'Authorization': 'Basic ' + btoa(`${id}:${secret}`),
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

// Xóa asset bên Mux (bỏ qua lỗi "không tồn tại").
export async function deleteMuxAsset(assetId: string | null | undefined): Promise<void> {
  if (!assetId) return;
  const res = await muxApi(`/video/v1/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) console.error('Xóa asset Mux lỗi', assetId, res.status, await res.text());
}
