-- =====================================================================
-- 0003 — Khu quản lý giáo viên / admin
-- Chạy MỘT LẦN, sau 0001 và 0002, trong Supabase Dashboard → SQL Editor.
--
--   1. Bài học có trạng thái nháp / đã đăng. Bài nháp chỉ giáo viên và admin thấy.
--   2. Hàm reorder_lessons để đổi thứ tự bài học an toàn.
--   3. Email nằm trong hồ sơ để admin xem danh sách học viên.
--      Email đồng bộ từ tài khoản đăng nhập; không ai sửa tay qua API được.
--   4. Học viên đã mua vẫn học tiếp được khi khóa chuyển sang "ngừng bán".
-- =====================================================================

-- ---------- 1. Bài học nháp / đã đăng ----------
-- Bài học có sẵn được coi là đã đăng (giữ hành vi cũ); bài tạo mới mặc định là nháp.
alter table public.lessons add column if not exists is_published boolean not null default true;
alter table public.lessons alter column is_published set default false;

-- Khóa học: thêm học viên đã ghi danh vào danh sách được xem (kể cả khi khóa đã ngừng bán).
drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses for select to anon, authenticated
  using (
    status = 'published'
    or teacher_id = auth.uid()
    or public.is_admin()
    or public.is_enrolled(id)
  );

-- Bài học: khách chỉ thấy bài đã đăng của khóa đang mở bán; học viên thấy bài đã đăng của khóa đã mua.
drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to anon, authenticated
  using (
    public.is_admin()
    or public.teaches_course(course_id)
    or (
      is_published
      and (
        exists (select 1 from public.courses c where c.id = course_id and c.status = 'published')
        or public.is_enrolled(course_id)
      )
    )
  );

-- Quyền xem video: bài nháp chỉ giáo viên của khóa và admin xem được.
create or replace function public.can_view_lesson(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.lessons l
    join public.courses c on c.id = l.course_id
    where l.id = p_lesson_id
      and (
        public.is_admin()
        or c.teacher_id = auth.uid()
        or (l.is_published and l.is_free_preview and c.status = 'published')
        or (
          l.is_published
          and exists (
            select 1 from public.enrollments e
            where e.user_id = auth.uid() and e.course_id = c.id
          )
        )
      )
  )
$$;

-- ---------- 2. Đổi thứ tự bài học ----------
-- Nhận toàn bộ id bài học của khóa theo thứ tự mới. Chạy trong một giao dịch,
-- nên không bao giờ để hai bài trùng vị trí.
create or replace function public.reorder_lessons(p_course_id uuid, p_lesson_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if auth.uid() is null or not (public.is_admin() or public.teaches_course(p_course_id)) then
    raise exception 'Không có quyền sắp xếp bài học của khóa này';
  end if;

  select count(*) into v_count from public.lessons where course_id = p_course_id;

  if v_count <> coalesce(array_length(p_lesson_ids, 1), 0)
     or v_count <> (select count(distinct x) from unnest(p_lesson_ids) as x)
     or exists (
       select 1 from unnest(p_lesson_ids) as x
       where not exists (select 1 from public.lessons l where l.id = x and l.course_id = p_course_id)
     ) then
    raise exception 'Danh sách bài học không khớp với khóa học, vui lòng tải lại trang';
  end if;

  -- Dời tạm ra xa để tránh trùng (course_id, position) trong lúc đổi chỗ.
  update public.lessons set position = position + 100000 where course_id = p_course_id;

  update public.lessons l
  set position = o.ord
  from unnest(p_lesson_ids) with ordinality as o(id, ord)
  where l.id = o.id;
end $$;

revoke execute on function public.reorder_lessons(uuid, uuid[]) from public, anon;
grant  execute on function public.reorder_lessons(uuid, uuid[]) to authenticated;

-- ---------- 3. Email trong hồ sơ ----------
alter table public.profiles add column if not exists email text;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function public.sync_user_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_user_email();

revoke execute on function public.sync_user_email() from public, anon, authenticated;

-- Qua API chỉ được sửa các cột này của hồ sơ. Đổi vai trò vẫn chỉ admin làm được
-- (trigger protect_profile_role ở 0001). Email không sửa tay được.
revoke update on public.profiles from anon, authenticated;
grant  update (full_name, phone, avatar_url, role) on public.profiles to authenticated;
