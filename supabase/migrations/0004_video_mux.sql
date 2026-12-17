-- =====================================================================
-- 0004 — Video bài giảng qua Mux
-- Chạy MỘT LẦN, sau 0003, trong Supabase Dashboard → SQL Editor. Chạy lại không sao.
--
-- Luồng:
--   1. Giáo viên chọn file → Edge Function mux-upload tạo "direct upload" bên Mux,
--      ghi một dòng lesson_videos trạng thái 'uploading' (lưu upload_id).
--   2. Trình duyệt gửi file thẳng lên Mux (không qua Supabase).
--   3. Mux gọi webhook mux-webhook: 'processing' khi có asset, 'ready' khi xử lý xong
--      (lưu playback_id, thời lượng), 'errored' nếu lỗi.
--   4. Người được xem bài (can_view_lesson) xin link qua Edge Function mux-playback,
--      nhận token ký RS256 có hạn. playback_id một mình không xem được vì video ở chế độ "signed".
-- =====================================================================

alter table public.lesson_videos alter column video_ref drop not null;

alter table public.lesson_videos add column if not exists status text not null default 'ready';
alter table public.lesson_videos add column if not exists upload_id text;
alter table public.lesson_videos add column if not exists asset_id text;
alter table public.lesson_videos add column if not exists playback_id text;
alter table public.lesson_videos add column if not exists duration_seconds int;
alter table public.lesson_videos add column if not exists error_message text;

alter table public.lesson_videos drop constraint if exists lesson_videos_status_check;
alter table public.lesson_videos add constraint lesson_videos_status_check
  check (status in ('uploading', 'processing', 'ready', 'errored'));

create index if not exists lesson_videos_upload_idx on public.lesson_videos (upload_id);
create index if not exists lesson_videos_asset_idx on public.lesson_videos (asset_id);

-- Chỉ coi là "có video" khi video đã sẵn sàng phát.
-- (Giao diện quản lý vẫn đọc được các dòng đang tải / đang xử lý để hiện trạng thái.)

-- Người được sửa bài học: admin, hoặc giáo viên của khóa chứa bài.
create or replace function public.can_edit_lesson(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson_id
      and (public.is_admin() or public.teaches_course(l.course_id))
  )
$$;

revoke execute on function public.can_edit_lesson(uuid) from public, anon;
grant  execute on function public.can_edit_lesson(uuid) to authenticated;

-- can_view_lesson (từ 0003) được Edge Function mux-playback gọi thay cho người xem,
-- kể cả khách chưa đăng nhập (để xem bài học thử).
grant execute on function public.can_view_lesson(uuid) to anon, authenticated;
