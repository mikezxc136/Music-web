// Edge Function mux-upload — chỉ giáo viên của khóa và admin.
//   { action: 'create', lesson_id }  → tạo phiên tải video thẳng lên Mux, trả { upload_url }.
//   { action: 'delete', lesson_id }  → xóa video của bài (cả bên Mux).
// Deploy với --no-verify-jwt: hàm tự kiểm tra người gọi bằng Supabase Auth và can_edit_lesson().
import {
  adminClient, allowedOrigin, bearer, clientAs, corsHeaders, currentUser,
  deleteMuxAsset, fail, isAuthError, isUuid, json, muxApi,
} from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return fail(req, 405, 'Chỉ nhận POST');

  try {
    const jwt = bearer(req);
    const user = await currentUser(jwt);
    if (!user) return fail(req, 401, 'Bạn cần đăng nhập bằng tài khoản giáo viên hoặc quản trị.', 'NO_SESSION');

    const body = await req.json().catch(() => ({}));
    const lessonId = body?.lesson_id;
    const action = body?.action ?? 'create';
    if (!isUuid(lessonId)) return fail(req, 400, 'Thiếu mã bài học.');

    const { data: canEdit, error: permError } = await clientAs(jwt).rpc('can_edit_lesson', { p_lesson_id: lessonId });
    if (isAuthError(permError)) return fail(req, 401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 'NO_SESSION');
    if (permError) throw permError;
    if (!canEdit) return fail(req, 403, 'Bạn không có quyền sửa video của bài này.', 'FORBIDDEN');

    const db = adminClient();

    if (action === 'delete') {
      const { data: row } = await db.from('lesson_videos').select('asset_id').eq('lesson_id', lessonId).maybeSingle();
      await deleteMuxAsset(row?.asset_id);
      const { error } = await db.from('lesson_videos').delete().eq('lesson_id', lessonId);
      if (error) throw error;
      return json(req, 200, { ok: true });
    }

    if (action !== 'create') return fail(req, 400, 'Thao tác không hợp lệ.');

    // Video ở chế độ "signed": chỉ phát được khi có token do mux-playback cấp.
    const res = await muxApi('/video/v1/uploads', {
      method: 'POST',
      body: JSON.stringify({
        cors_origin: allowedOrigin(req),
        new_asset_settings: {
          playback_policies: ['signed'],
          video_quality: 'basic',
          passthrough: lessonId,
        },
      }),
    });
    if (!res.ok) {
      console.error('Mux từ chối tạo upload', res.status, await res.text());
      return fail(req, 502, 'Mux chưa nhận tạo phiên tải lên. Kiểm tra Access Token của Mux.', 'MUX_ERROR');
    }
    const upload = (await res.json()).data as { id: string; url: string };

    // Giữ nguyên asset_id / playback_id cũ (nếu có) để video cũ vẫn xem được tới khi bản mới xử lý xong.
    const { error } = await db.from('lesson_videos').upsert({
      lesson_id: lessonId,
      provider: 'mux',
      upload_id: upload.id,
      status: 'uploading',
      error_message: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'lesson_id' });
    if (error) throw error;

    return json(req, 200, { upload_url: upload.url });
  } catch (e) {
    console.error('mux-upload lỗi', e);
    return fail(req, 500, 'Lỗi máy chủ khi xử lý video, vui lòng thử lại.', 'SERVER_ERROR');
  }
});
