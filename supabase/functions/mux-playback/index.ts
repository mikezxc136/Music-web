// Edge Function mux-playback — cấp link xem video có hạn.
//   { lesson_id } → { playback_id, stream_url, poster_url, duration_seconds, expires_at }
// Ai được xem do can_view_lesson() quyết định: admin, giáo viên của khóa, học viên đã mua,
// hoặc bất kỳ ai với bài học thử của khóa đang mở bán (kể cả khách chưa đăng nhập).
import { adminClient, bearer, clientAs, corsHeaders, fail, isAuthError, isUuid, json } from '../_shared/http.ts';
import { importSigningKey, signPlaybackToken } from '../_shared/mux.js';

let signingKey: CryptoKey | null = null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return fail(req, 405, 'Chỉ nhận POST');

  try {
    const body = await req.json().catch(() => ({}));
    const lessonId = body?.lesson_id;
    if (!isUuid(lessonId)) return fail(req, 400, 'Thiếu mã bài học.');

    // Kiểm tra quyền với chính người gọi (khách thì không có token).
    const { data: canView, error: permError } = await clientAs(bearer(req)).rpc('can_view_lesson', { p_lesson_id: lessonId });
    if (isAuthError(permError)) return fail(req, 401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 'NO_SESSION');
    if (permError) throw permError;
    if (!canView) return fail(req, 403, 'Bài này dành cho học viên đã mua khóa học.', 'NO_ACCESS');

    const { data: video, error } = await adminClient().from('lesson_videos')
      .select('playback_id, duration_seconds').eq('lesson_id', lessonId).maybeSingle();
    if (error) throw error;
    if (!video?.playback_id) return fail(req, 404, 'Bài học này chưa có video.', 'NO_VIDEO');

    const keyId = Deno.env.get('MUX_SIGNING_KEY_ID') ?? '';
    if (!keyId) throw new Error('Thiếu MUX_SIGNING_KEY_ID');
    signingKey ??= await importSigningKey(Deno.env.get('MUX_SIGNING_KEY_PRIVATE') ?? '');

    // Hạn token phải dài hơn thời lượng video (Mux yêu cầu). Tối thiểu 6 giờ.
    const duration = video.duration_seconds ?? 0;
    const expiresAt = Math.floor(Date.now() / 1000) + Math.max(6 * 3600, duration * 3);
    const pid = video.playback_id as string;
    const [videoToken, thumbToken] = await Promise.all([
      signPlaybackToken(signingKey, keyId, pid, 'v', expiresAt),
      signPlaybackToken(signingKey, keyId, pid, 't', expiresAt),
    ]);

    return json(req, 200, {
      playback_id: pid,
      stream_url: `https://stream.mux.com/${pid}.m3u8?token=${videoToken}`,
      poster_url: `https://image.mux.com/${pid}/thumbnail.webp?token=${thumbToken}`,
      duration_seconds: duration,
      expires_at: expiresAt,
    });
  } catch (e) {
    console.error('mux-playback lỗi', e);
    return fail(req, 500, 'Lỗi máy chủ khi mở video, vui lòng thử lại.', 'SERVER_ERROR');
  }
});
