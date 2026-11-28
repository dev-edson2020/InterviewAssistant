-- Column privileges complement the existing owner-scoped RLS policies.
grant insert (color), update (color) on public.preparations to authenticated;
grant insert (color), update (color) on public.responses to authenticated;

-- The definer is needed for the private owner lock and for the sort_order
-- update. Every query is explicitly scoped to auth.uid().
create or replace function public.interview_reorder_cards(p_preparation uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); expected integer; actual integer;
begin
  if actor is null or p_ids is null or array_position(p_ids, null) is not null
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'Invalid order' using errcode = '22023';
  end if;
  -- Match deletion and response triggers: advisory lock precedes row locks.
  perform interview_private.deletion_lock(actor);
  if p_preparation is null then
    perform 1 from public.preparations where user_id = actor order by id for update;
    select count(*) into expected from public.preparations where user_id = actor;
    select count(*) into actual from public.preparations where user_id = actor and id = any(p_ids);
    if expected <> cardinality(p_ids) or actual <> expected then
      raise exception 'Collection changed or unavailable' using errcode = '22023';
    end if;
    update public.preparations p set sort_order = x.position - 1
      from unnest(p_ids) with ordinality x(id, position) where p.id = x.id and p.user_id = actor;
  else
    if not exists (select 1 from public.preparations where id = p_preparation and user_id = actor) then
      raise exception 'Collection unavailable' using errcode = '22023';
    end if;
    perform 1 from public.responses where user_id = actor and preparation_id = p_preparation order by id for update;
    select count(*) into expected from public.responses where user_id = actor and preparation_id = p_preparation;
    select count(*) into actual from public.responses where user_id = actor and preparation_id = p_preparation and id = any(p_ids);
    if expected <> cardinality(p_ids) or actual <> expected then
      raise exception 'Collection changed or unavailable' using errcode = '22023';
    end if;
    update public.responses r set sort_order = x.position - 1
      from unnest(p_ids) with ordinality x(id, position)
      where r.id = x.id and r.user_id = actor and r.preparation_id = p_preparation;
  end if;
end $$;
revoke all on function public.interview_reorder_cards(uuid, uuid[]) from public, anon;
grant execute on function public.interview_reorder_cards(uuid, uuid[]) to authenticated;
