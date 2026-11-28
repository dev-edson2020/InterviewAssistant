insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.preparations(user_id,title,summary,icon,topics) values ('00000000-0000-4000-8000-000000000001','Personal','Existing','java','{}');
create function public.test_examples() returns jsonb language sql as $$
select jsonb_agg(jsonb_build_object('title','Example ' || n, 'summary','Example', 'icon','java', 'topics',jsonb_build_array('java'), 'responses',jsonb_build_array(jsonb_build_object('title','Answer','answer','Content','category','Geral','icon','code')))) from generate_series(1,5) n
$$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select public.interview_import_examples(public.test_examples());
select public.interview_import_examples(public.test_examples());
do $$ begin
 if (select count(*) from public.preparations where user_id=auth.uid()) <> 6 or (select count(*) from public.responses where user_id=auth.uid()) <> 5 then raise exception 'duplicate import or personal data lost'; end if;
end $$;
insert into auth.users values ('00000000-0000-4000-8000-000000000004');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
do $$ begin
  begin
    perform public.interview_import_examples(jsonb_build_array('{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb));
    raise exception 'invalid import unexpectedly succeeded';
  exception when not_null_violation then null;
  end;
  if exists (select 1 from interview_private.example_imports where user_id=auth.uid()) or
     exists (select 1 from public.preparations where user_id=auth.uid()) then
    raise exception 'failed import was not rolled back';
  end if;
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
delete from public.preparations where user_id=auth.uid() and title='Example 1';
select public.interview_import_examples(public.test_examples());
do $$ begin if (select count(*) from public.preparations where user_id=auth.uid()) <> 5 then raise exception 'deleted example resurrected'; end if; end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select public.interview_import_examples(public.test_examples());
do $$ begin
 if (select count(*) from public.preparations where user_id=auth.uid()) <> 5 or (select count(*) from public.responses where user_id=auth.uid()) <> 5 then raise exception 'second owner failed'; end if;
 if (select count(*) from public.preparations where user_id='00000000-0000-4000-8000-000000000001') <> 5 then raise exception 'other owner changed'; end if;
end $$;
