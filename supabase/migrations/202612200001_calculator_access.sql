begin;

create table public.calculator_access (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  enabled_tools text[] not null check (
    enabled_tools <@ array['steel', 'concrete', 'brick', 'plaster', 'paint', 'boq', 'cost', 'analyzer', 'bbs', 'draftroom']::text[]
  )
);

alter table public.calculator_access enable row level security;
revoke all on public.calculator_access from public, anon, authenticated;
grant select, insert, update on public.calculator_access to authenticated;

create policy "users and admins can read calculator access"
  on public.calculator_access for select to authenticated
  using (user_id = auth.uid() or public.is_buildwise_admin());
create policy "admins can insert calculator access"
  on public.calculator_access for insert to authenticated
  with check (public.is_buildwise_admin());
create policy "admins can update calculator access"
  on public.calculator_access for update to authenticated
  using (public.is_buildwise_admin())
  with check (public.is_buildwise_admin());

drop function public.get_buildwise_login_credentials(integer);

create function public.get_buildwise_login_credentials(p_offset integer default 0)
returns table (
  display_name text,
  username text,
  email text,
  birth_date date,
  mobile_last4 text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  mobile_number text,
  user_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_buildwise_admin() then
    raise exception 'Admin access is required.' using errcode = '42501';
  end if;

  return query
  select p.display_name, p.username, u.email::text, p.birth_date,
    p.mobile_last4, p.created_at, u.last_sign_in_at,
    coalesce(m.mobile_number, case
      when u.phone_confirmed_at is not null
        and u.phone ~ '^\+?[1-9][0-9]{7,14}$'
        and (p.mobile_last4 is null or right(u.phone, 4) = p.mobile_last4)
      then '+' || ltrim(u.phone, '+')
    end), p.user_id
  from public.profiles p
  join auth.users u on u.id = p.user_id
  left join public.registration_mobile_numbers m on m.user_id = p.user_id
  where p.registration_complete
  order by p.created_at desc, p.user_id desc
  limit 51 offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.get_buildwise_login_credentials(integer) from public, anon, authenticated;
grant execute on function public.get_buildwise_login_credentials(integer) to authenticated;

create function public.has_calculator_access(p_calculator text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is not null and coalesce(
    (select p_calculator = any(a.enabled_tools)
     from public.calculator_access a where a.user_id = auth.uid()),
    p_calculator in ('steel', 'concrete', 'brick', 'plaster', 'paint', 'boq', 'cost', 'analyzer'),
    false
  );
$$;

revoke all on function public.has_calculator_access(text) from public, anon;
grant execute on function public.has_calculator_access(text) to authenticated;

create policy "calculator access required for new saved calculations"
  on public.calculations as restrictive for insert to authenticated
  with check (public.has_calculator_access(calculator_type));
create policy "bbs access required for new schedules"
  on public.bbs_schedules as restrictive for insert to authenticated
  with check (public.has_calculator_access('bbs'));
create policy "bbs access required for schedule updates"
  on public.bbs_schedules as restrictive for update to authenticated
  using (public.has_calculator_access('bbs'));
create policy "bbs access required for new bar marks"
  on public.bbs_items as restrictive for insert to authenticated
  with check (public.has_calculator_access('bbs'));
create policy "bbs access required for bar mark updates"
  on public.bbs_items as restrictive for update to authenticated
  using (public.has_calculator_access('bbs'));

create or replace function public.consume_ai_usage(
  p_user_id uuid,
  p_action text,
  p_daily_limit integer default 5
)
returns table(allowed boolean, used integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  used_count integer;
begin
  if p_user_id is null then
    raise exception 'user identity required';
  end if;
  if p_action not in ('ai_assistant','drawing_analysis') then
    raise exception 'unsupported AI action';
  end if;
  if p_daily_limit is null or p_daily_limit < 1 then
    raise exception 'daily limit must be positive';
  end if;
  if p_action = 'drawing_analysis' and exists (
    select 1 from public.calculator_access a
    where a.user_id = p_user_id and not ('analyzer' = any(a.enabled_tools))
  ) then
    raise exception 'AI Drawing Analyzer is disabled for this account.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id::text, extract(epoch from day_start)::bigint)
  );
  select count(*)::integer into used_count
    from public.usage_events u
   where u.user_id = p_user_id
     and u.action in ('ai_assistant','drawing_analysis')
     and u.occurred_at >= day_start;

  if used_count >= p_daily_limit then
    return query select false, used_count, day_start + interval '1 day';
    return;
  end if;

  insert into public.usage_events(user_id, action, outcome)
  values (p_user_id, p_action, 'allowed');
  return query select true, used_count + 1, day_start + interval '1 day';
end
$$;

commit;
