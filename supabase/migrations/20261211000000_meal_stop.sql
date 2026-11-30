-- MessFlow: stop a member's meals when their meal money runs out.
--
-- When a mess turns this on (Settings), the daily check stops the meals of any member whose meal money is
-- finished (balance <= 0): every meal that can still be cancelled (before its cutoff) goes off, and the member
-- can't turn meals or guests back on. When they pay and the deposit is approved, their meals come back on
-- (their normal pattern). The manager can also turn them back on by hand, and can exempt a member.
-- Meals already past their cutoff (khala may have cooked them) are never touched.

alter table public.messes add column if not exists auto_stop_meals boolean not null default false;
alter table public.mess_members
  add column if not exists meals_stopped_at timestamptz,
  add column if not exists meal_stop_exempt boolean not null default false;
-- meals the stop switched off (so turning back on restores exactly those, not meals the member turned off)
alter table public.meals add column if not exists stopped boolean not null default false;

create or replace function pg_temp.patch(p_fn regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_from in d) = 0 then
    raise exception 'patch: "%" not found in %', p_from, p_fn;
  end if;
  execute replace(d, p_from, p_to);
end $$;

-- 1. new days: a stopped member's normal meals are created switched off (and marked as stopped)
select pg_temp.patch('public.generate_daily_meals(date, uuid)',
  $p$insert into public.meals (mess_id, member_id, date, breakfast, lunch, dinner, source)
  select mm.mess_id, mm.id, p_date,
         mm.default_breakfast and ms.breakfast_enabled and not public.is_leave_meal(mm.mess_id, p_date, 'breakfast'),
         mm.default_lunch and not public.is_leave_meal(mm.mess_id, p_date, 'lunch'),
         mm.default_dinner and not public.is_leave_meal(mm.mess_id, p_date, 'dinner'), 'auto'$p$,
  $p$insert into public.meals (mess_id, member_id, date, breakfast, lunch, dinner, source, stopped)
  select mm.mess_id, mm.id, p_date,
         mm.meals_stopped_at is null and mm.default_breakfast and ms.breakfast_enabled and not public.is_leave_meal(mm.mess_id, p_date, 'breakfast'),
         mm.meals_stopped_at is null and mm.default_lunch and not public.is_leave_meal(mm.mess_id, p_date, 'lunch'),
         mm.meals_stopped_at is null and mm.default_dinner and not public.is_leave_meal(mm.mess_id, p_date, 'dinner'), 'auto',
         mm.meals_stopped_at is not null$p$);

-- 2. set_meal: a stopped member can't switch meals or guests on (turning off is fine); staff can do anything.
--    A day's row created on demand also starts switched off for a stopped member.
select pg_temp.patch('public.set_meal(uuid, date, boolean, boolean, boolean, integer, integer, integer)',
  $p$  if p_breakfast and not ms.breakfast_enabled then raise exception 'BREAKFAST_DISABLED'; end if;$p$,
  $p$  if p_breakfast and not ms.breakfast_enabled then raise exception 'BREAKFAST_DISABLED'; end if;
  if not v_staff and m.meals_stopped_at is not null and (
       p_breakfast or p_lunch or p_dinner
    or coalesce(p_guest_breakfast, 0) > 0 or coalesce(p_guest_lunch, 0) > 0 or coalesce(p_guest_dinner, 0) > 0
  ) then
    raise exception 'MEALS_STOPPED';
  end if;$p$);
select pg_temp.patch('public.set_meal(uuid, date, boolean, boolean, boolean, integer, integer, integer)',
  $p$  v_active := m.joined_on <= p_date and (m.left_on is null or m.left_on >= p_date);$p$,
  $p$  v_active := m.joined_on <= p_date and (m.left_on is null or m.left_on >= p_date) and m.meals_stopped_at is null;$p$);

-- 3. khala's counts: a stopped member's normal pattern doesn't count
select pg_temp.patch('public.kitchen_day(uuid, date)', 'coalesce(ml.breakfast, mm.default_breakfast and ms.breakfast_enabled)', 'coalesce(ml.breakfast, mm.meals_stopped_at is null and mm.default_breakfast and ms.breakfast_enabled)');
select pg_temp.patch('public.kitchen_day(uuid, date)', 'coalesce(ml.lunch, mm.default_lunch)', 'coalesce(ml.lunch, mm.meals_stopped_at is null and mm.default_lunch)');
select pg_temp.patch('public.kitchen_day(uuid, date)', 'coalesce(ml.dinner, mm.default_dinner)', 'coalesce(ml.dinner, mm.meals_stopped_at is null and mm.default_dinner)');

-- 4. khala comes after all: meals go back to the normal pattern, except for stopped members
select pg_temp.patch('public.cancel_cook_leave(uuid)',
  $p$    breakfast      = case when l.meal = 'breakfast' then mm.default_breakfast and ms.breakfast_enabled else ml.breakfast end,$p$,
  $p$    breakfast      = case when l.meal = 'breakfast' then mm.meals_stopped_at is null and mm.default_breakfast and ms.breakfast_enabled else ml.breakfast end,$p$);
select pg_temp.patch('public.cancel_cook_leave(uuid)',
  $p$    lunch          = case when l.meal = 'lunch' then mm.default_lunch else ml.lunch end,$p$,
  $p$    lunch          = case when l.meal = 'lunch' then mm.meals_stopped_at is null and mm.default_lunch else ml.lunch end,$p$);
select pg_temp.patch('public.cancel_cook_leave(uuid)',
  $p$    dinner         = case when l.meal = 'dinner' then mm.default_dinner else ml.dinner end,$p$,
  $p$    dinner         = case when l.meal = 'dinner' then mm.meals_stopped_at is null and mm.default_dinner else ml.dinner end,$p$);

-- 5. stop: every meal still before its cutoff goes off (from now on). Server only (the daily check).
create function public.stop_member_meals(p_member uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m public.mess_members;
  ms public.messes;
  v_now timestamp := now() at time zone 'Asia/Dhaka';
  v_today date := public.today_dhaka();
  v_n integer;
begin
  select * into m from public.mess_members where id = p_member for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if m.meals_stopped_at is not null then return 0; end if;
  select * into ms from public.messes where id = m.mess_id;
  update public.mess_members set meals_stopped_at = now() where id = m.id;
  update public.meals ml set
    breakfast       = case when v_now < ml.date + ms.breakfast_cutoff then false else ml.breakfast end,
    half_breakfast  = case when v_now < ml.date + ms.breakfast_cutoff then false else ml.half_breakfast end,
    guest_breakfast = case when v_now < ml.date + ms.breakfast_cutoff then 0 else ml.guest_breakfast end,
    lunch           = case when v_now < ml.date + ms.lunch_cutoff then false else ml.lunch end,
    half_lunch      = case when v_now < ml.date + ms.lunch_cutoff then false else ml.half_lunch end,
    guest_lunch     = case when v_now < ml.date + ms.lunch_cutoff then 0 else ml.guest_lunch end,
    dinner          = case when v_now < ml.date + ms.dinner_cutoff then false else ml.dinner end,
    half_dinner     = case when v_now < ml.date + ms.dinner_cutoff then false else ml.half_dinner end,
    guest_dinner    = case when v_now < ml.date + ms.dinner_cutoff then 0 else ml.guest_dinner end,
    stopped = true, source = 'manager', updated_by = null, updated_at = now()
  where ml.member_id = m.id and ml.date >= v_today
    and (v_now < ml.date + ms.breakfast_cutoff or v_now < ml.date + ms.lunch_cutoff or v_now < ml.date + ms.dinner_cutoff);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.stop_member_meals(uuid) from public, anon, authenticated;
grant execute on function public.stop_member_meals(uuid) to service_role;

-- 6. turn back on: the meals the stop switched off go back to the normal pattern (only those still before their
--    cutoff). The server calls it when an approved deposit covers the meal money; staff can also do it by hand.
create function public.resume_member_meals(p_member uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m public.mess_members;
  ms public.messes;
  v_now timestamp := now() at time zone 'Asia/Dhaka';
  v_today date := public.today_dhaka();
  v_n integer;
begin
  select * into m from public.mess_members where id = p_member for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  -- people in the app need the members or deposits permission; the server (no user) may always do it
  if auth.uid() is not null and not (public.has_perm(m.mess_id, 'members') or public.has_perm(m.mess_id, 'deposits')) then
    raise exception 'FORBIDDEN';
  end if;
  if m.meals_stopped_at is null then return 0; end if;
  select * into ms from public.messes where id = m.mess_id;
  update public.mess_members set meals_stopped_at = null where id = m.id;
  update public.meals ml set
    breakfast = case when v_now < ml.date + ms.breakfast_cutoff
                     then m.default_breakfast and ms.breakfast_enabled and not public.is_leave_meal(m.mess_id, ml.date, 'breakfast') else ml.breakfast end,
    lunch     = case when v_now < ml.date + ms.lunch_cutoff
                     then m.default_lunch and not public.is_leave_meal(m.mess_id, ml.date, 'lunch') else ml.lunch end,
    dinner    = case when v_now < ml.date + ms.dinner_cutoff
                     then m.default_dinner and not public.is_leave_meal(m.mess_id, ml.date, 'dinner') else ml.dinner end,
    stopped = false, source = 'manager', updated_by = auth.uid(), updated_at = now()
  where ml.member_id = m.id and ml.date >= v_today and ml.stopped;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.resume_member_meals(uuid) from public, anon;
grant execute on function public.resume_member_meals(uuid) to authenticated, service_role;
