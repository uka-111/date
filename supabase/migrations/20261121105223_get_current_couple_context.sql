create or replace function public.get_current_couple_context()
returns table (
  couple_id uuid,
  user_id uuid,
  identity public.partner_identity,
  display_name text,
  active_member_count bigint
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    cm.couple_id,
    cm.user_id,
    cm.identity,
    p.display_name,
    count(*) over () as active_member_count
  from public.couple_members as cm
  join public.profiles as p on p.id = cm.user_id
  where auth.uid() is not null
    and cm.couple_id = public.current_couple_id()
    and cm.left_at is null
  order by cm.joined_at asc;
$$;

revoke all on function public.get_current_couple_context() from public, anon;
grant execute on function public.get_current_couple_context() to authenticated;
