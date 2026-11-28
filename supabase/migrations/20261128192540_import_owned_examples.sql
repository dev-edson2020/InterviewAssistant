-- A marker survives deletion of individual examples, preventing resurrection.
create table interview_private.example_imports (
  user_id uuid primary key references auth.users(id) on delete cascade,
  imported_at timestamptz not null default now()
);
alter table interview_private.example_imports enable row level security;
revoke all on interview_private.example_imports from public, anon, authenticated;

create function public.interview_import_examples(p_examples jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  example jsonb;
  answer jsonb;
  preparation_id uuid;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  if exists (select 1 from interview_private.example_imports where user_id = actor) then return; end if;
  if p_examples is null or jsonb_typeof(p_examples) <> 'array' or jsonb_array_length(p_examples) <> 5
     or octet_length(p_examples::text) > 150000 then
    raise exception 'Invalid examples' using errcode = '22023';
  end if;
  insert into interview_private.example_imports(user_id) values (actor);
  for example in select value from jsonb_array_elements(p_examples) loop
    if jsonb_typeof(example->'responses') <> 'array' or jsonb_array_length(example->'responses') > 30
       or jsonb_typeof(example->'topics') <> 'array' then
      raise exception 'Invalid example' using errcode = '22023';
    end if;
    insert into public.preparations(user_id, title, summary, icon, topics, color)
      values (actor, example->>'title', example->>'summary', example->>'icon',
              (select p.topics from jsonb_populate_record(null::public.preparations, jsonb_build_object('topics', example->'topics')) p), example->>'color')
      returning id into preparation_id;
    for answer in select value from jsonb_array_elements(example->'responses') loop
      insert into public.responses(user_id, preparation_id, title, content, category, icon, color)
        values (actor, preparation_id, answer->>'title', answer->>'answer',
                coalesce(nullif(answer->>'category', ''), 'Geral'), answer->>'icon', answer->>'color');
    end loop;
  end loop;
end $$;
revoke all on function public.interview_import_examples(jsonb) from public, anon;
grant execute on function public.interview_import_examples(jsonb) to authenticated;
