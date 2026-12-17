-- =====================================================================
-- 0005 — Cấp khóa thủ công có ghi nhận
--
-- Phương án dự phòng cho thanh toán tự động: học viên chuyển khoản hoặc đóng tiền rồi xác nhận
-- với giáo viên (qua Zalo, điện thoại…), admin vào khu quản lý cấp khóa cho họ.
--
-- - enrollments thêm: granted_by (ai cấp), grant_method, grant_amount_vnd, grant_note.
--   Dòng có order_id là mua qua hệ thống; dòng có granted_by là cấp tay.
-- - Cấp / thu hồi chỉ qua RPC admin_grant_course / admin_revoke_course (chỉ admin). Mỗi lần
--   đều ghi vào enrollment_events để tra lại. Bỏ quyền insert / delete enrollments trực tiếp.
-- - Cấp tay KHÔNG đánh dấu đơn nào là "đã thanh toán" (chỉ webhook đã xác thực được ghi).
--   Đơn đang chờ của học viên cho đúng khóa đó chuyển sang 'cancelled', để họ không chuyển
--   khoản lần nữa. Nếu họ vẫn chuyển, confirm_order_payment ghi 'not_payable' vào payment_events.
-- - Bỏ policy cho admin sửa bảng orders từ trình duyệt (không trang nào dùng).
--
-- Chạy sau 0004_video_mux.sql. Chạy lại nhiều lần không sao.
-- =====================================================================

-- ---------- Cột ghi nhận cấp tay ----------
alter table public.enrollments add column if not exists granted_by uuid references public.profiles (id) on delete set null;
alter table public.enrollments add column if not exists grant_method text;
alter table public.enrollments add column if not exists grant_amount_vnd integer;
alter table public.enrollments add column if not exists grant_note text;

alter table public.enrollments drop constraint if exists enrollments_grant_method_check;
alter table public.enrollments add constraint enrollments_grant_method_check
  check (grant_method is null or grant_method in ('chuyen_khoan', 'tien_mat', 'mien_phi', 'khac'));
alter table public.enrollments drop constraint if exists enrollments_grant_amount_check;
alter table public.enrollments add constraint enrollments_grant_amount_check
  check (grant_amount_vnd is null or grant_amount_vnd >= 0);
alter table public.enrollments drop constraint if exists enrollments_grant_note_check;
alter table public.enrollments add constraint enrollments_grant_note_check
  check (grant_note is null or char_length(grant_note) <= 500);

-- ---------- Nhật ký cấp / thu hồi ----------
-- Không gắn khóa ngoại để nhật ký còn lại cả khi tài khoản hoặc khóa đã bị xóa.
create table if not exists public.enrollment_events (
  id          bigint generated always as identity primary key,
  action      text not null check (action in ('grant', 'revoke')),
  user_id     uuid not null,
  course_id   uuid not null,
  method      text,
  amount_vnd  integer,
  note        text,
  actor_id    uuid,
  created_at  timestamptz not null default now()
);
create index if not exists enrollment_events_user_idx on public.enrollment_events (user_id, created_at desc);
create index if not exists enrollment_events_course_idx on public.enrollment_events (course_id, created_at desc);

alter table public.enrollment_events enable row level security;
drop policy if exists enrollment_events_select on public.enrollment_events;
create policy enrollment_events_select on public.enrollment_events for select to authenticated
  using (public.is_admin());
-- Chỉ ghi qua hai hàm bên dưới.
revoke insert, update, delete, truncate on public.enrollment_events from anon, authenticated;

-- ---------- Bỏ đường ghi trực tiếp ----------
drop policy if exists enrollments_admin_insert on public.enrollments;
drop policy if exists enrollments_admin_delete on public.enrollments;
drop policy if exists orders_admin_update on public.orders;

-- ---------- Cấp khóa ----------
create or replace function public.admin_grant_course(
  p_user_id    uuid,
  p_course_id  uuid,
  p_method     text,
  p_amount_vnd integer default null,
  p_note       text default null
)
returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare
  v_row  public.enrollments;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_amt  integer := p_amount_vnd;
begin
  if not public.is_admin() then
    raise exception 'Chỉ quản trị viên được cấp khóa học';
  end if;
  if p_method is null or p_method not in ('chuyen_khoan', 'tien_mat', 'mien_phi', 'khac') then
    raise exception 'Chọn hình thức thanh toán';
  end if;
  if p_method = 'mien_phi' then
    v_amt := 0;
  end if;
  if v_amt is not null and v_amt < 0 then
    raise exception 'Số tiền không hợp lệ';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Ghi chú dài tối đa 500 ký tự';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Không tìm thấy tài khoản học viên';
  end if;
  if not exists (select 1 from public.courses where id = p_course_id) then
    raise exception 'Không tìm thấy khóa học';
  end if;
  if exists (select 1 from public.enrollments where user_id = p_user_id and course_id = p_course_id) then
    raise exception 'Học viên đã có khóa này rồi';
  end if;

  insert into public.enrollments (user_id, course_id, granted_by, grant_method, grant_amount_vnd, grant_note)
  values (p_user_id, p_course_id, auth.uid(), p_method, v_amt, v_note)
  returning * into v_row;

  update public.orders set status = 'cancelled'
  where user_id = p_user_id and course_id = p_course_id and status = 'pending';

  insert into public.enrollment_events (action, user_id, course_id, method, amount_vnd, note, actor_id)
  values ('grant', p_user_id, p_course_id, p_method, v_amt, v_note, auth.uid());

  return v_row;
end $$;

-- ---------- Thu hồi khóa ----------
-- Dùng khi cấp nhầm. Tiến độ học vẫn giữ: cấp lại thì học tiếp được.
create or replace function public.admin_revoke_course(
  p_user_id   uuid,
  p_course_id uuid,
  p_note      text default null
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row  public.enrollments;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Chỉ quản trị viên được thu hồi khóa học';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Ghi chú dài tối đa 500 ký tự';
  end if;

  delete from public.enrollments
  where user_id = p_user_id and course_id = p_course_id
  returning * into v_row;
  if not found then
    raise exception 'Học viên không có khóa này';
  end if;

  insert into public.enrollment_events (action, user_id, course_id, method, amount_vnd, note, actor_id)
  values ('revoke', p_user_id, p_course_id, v_row.grant_method, v_row.grant_amount_vnd, v_note, auth.uid());
end $$;

revoke execute on function public.admin_grant_course(uuid, uuid, text, integer, text) from public, anon;
grant  execute on function public.admin_grant_course(uuid, uuid, text, integer, text) to authenticated;
revoke execute on function public.admin_revoke_course(uuid, uuid, text) from public, anon;
grant  execute on function public.admin_revoke_course(uuid, uuid, text) to authenticated;
