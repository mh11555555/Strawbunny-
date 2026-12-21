-- Let the notify function find phones as the signed-in person (no admin key needed):
-- you may look up your own phones and your partner's, and forget an expired one.
create or replace function push_subs_for(target uuid) returns table (endpoint text, sub jsonb)
language sql stable security definer set search_path = public as $$
  select p.endpoint, p.sub from push_subs p
  where p.user_id = target
    and (target = auth.uid() or exists (select 1 from profiles where id = target and couple_id = my_couple()))
$$;

create or replace function forget_push_sub(ep text) returns void
language sql security definer set search_path = public as $$
  delete from push_subs p
  where p.endpoint = ep
    and (p.user_id = auth.uid() or exists (select 1 from profiles where id = p.user_id and couple_id = my_couple()))
$$;

revoke execute on function push_subs_for(uuid), forget_push_sub(text) from public, anon;
grant execute on function push_subs_for(uuid), forget_push_sub(text) to authenticated;
