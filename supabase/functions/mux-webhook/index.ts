// Edge Function mux-webhook — Mux gọi vào đây khi video được tải lên, xử lý xong hoặc lỗi.
// Mọi yêu cầu phải có chữ ký "mux-signature" hợp lệ (MUX_WEBHOOK_SECRET), nếu không bị từ chối.
// Gọi lặp lại nhiều lần vẫn an toàn.
import { adminClient, deleteMuxAsset, muxApi } from '../_shared/http.ts';
import { verifyWebhookSignature } from '../_shared/mux.js';

type Json = Record<string, any>;

function reply(status: number, body: Json) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'Chỉ nhận POST' });

  const raw = await req.text();
  const valid = await verifyWebhookSignature(raw, req.headers.get('mux-signature'), Deno.env.get('MUX_WEBHOOK_SECRET') ?? '');
  if (!valid) return reply(401, { error: 'Chữ ký không hợp lệ' });

  let event: Json;
  try { event = JSON.parse(raw); } catch { return reply(400, { error: 'Nội dung không hợp lệ' }); }
  const type: string = event.type ?? '';
  const data: Json = event.data ?? {};
  const db = adminClient();

  try {
    switch (type) {
      case 'video.upload.asset_created': {
        await db.from('lesson_videos').update({ status: 'processing', updated_at: new Date().toISOString() })
          .eq('upload_id', data.id).eq('status', 'uploading');
        break;
      }
      case 'video.upload.cancelled':
      case 'video.upload.errored': {
        await db.from('lesson_videos').update({
          status: 'errored', error_message: 'Tải lên bị hủy hoặc lỗi. Hãy tải lại video.', updated_at: new Date().toISOString(),
        }).eq('upload_id', data.id);
        break;
      }
      case 'video.asset.ready': {
        const { data: row } = await db.from('lesson_videos').select('lesson_id, asset_id')
          .eq('upload_id', data.upload_id ?? '').maybeSingle();
        if (!row) {
          // Asset không còn gắn với bài nào (bài đã xóa, hoặc đã có bản tải sau) → xóa để khỏi tốn lưu trữ.
          await deleteMuxAsset(data.id);
          break;
        }
        let playbackId: string | undefined = (data.playback_ids ?? []).find((p: Json) => p.policy === 'signed')?.id;
        if (!playbackId) {
          const res = await muxApi(`/video/v1/assets/${encodeURIComponent(data.id)}/playback-ids`, {
            method: 'POST', body: JSON.stringify({ policy: 'signed' }),
          });
          if (!res.ok) throw new Error('Không tạo được playback ID có ký: ' + res.status);
          playbackId = (await res.json()).data?.id;
        }
        const duration = Math.round(Number(data.duration) || 0) || null;
        const { error } = await db.from('lesson_videos').update({
          asset_id: data.id, playback_id: playbackId, video_ref: playbackId, duration_seconds: duration,
          status: 'ready', error_message: null, updated_at: new Date().toISOString(),
        }).eq('lesson_id', row.lesson_id);
        if (error) throw error;
        if (duration) await db.from('lessons').update({ duration_seconds: duration }).eq('id', row.lesson_id);
        if (row.asset_id && row.asset_id !== data.id) await deleteMuxAsset(row.asset_id);  // bản cũ đã được thay
        break;
      }
      case 'video.asset.errored': {
        const messages = (data.errors?.messages ?? []).join('; ');
        await db.from('lesson_videos').update({
          status: 'errored',
          error_message: 'Mux không xử lý được video' + (messages ? ': ' + messages : '.'),
          updated_at: new Date().toISOString(),
        }).eq('upload_id', data.upload_id ?? '');
        break;
      }
      case 'video.asset.deleted': {
        // Ai đó xóa video trực tiếp trên trang Mux: gỡ khỏi bài học để không phát link hỏng.
        await db.from('lesson_videos').update({ asset_id: null, playback_id: null, video_ref: null, updated_at: new Date().toISOString() })
          .eq('asset_id', data.id);
        break;
      }
      default:
        break; // Sự kiện khác: bỏ qua.
    }
    return reply(200, { ok: true });
  } catch (e) {
    console.error('mux-webhook lỗi', type, e);
    return reply(500, { error: 'Lỗi xử lý' }); // Mux sẽ gửi lại sau.
  }
});
