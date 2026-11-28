\set ON_ERROR_STOP on
insert into auth.users(id, email) values
('00000000-0000-4000-8000-000000000001','one@example.invalid'),
('00000000-0000-4000-8000-000000000002','two@example.invalid'),
('00000000-0000-4000-8000-000000000003','three@example.invalid');
create function public.test_examples() returns jsonb language sql as $$
 select jsonb_agg(jsonb_build_object('title','Example '||n,'summary','Example','icon','java','topics',jsonb_build_array('java'),
 'responses',jsonb_build_array(jsonb_build_object('title','Answer','answer','Content','category','Geral','icon','code')))) from generate_series(1,5) n
$$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
insert into public.preparations(id,title) values ('10000000-0000-4000-8000-000000000001','Personal');
select public.interview_import_examples(public.test_examples());
select public.interview_import_examples(public.test_examples());
do $$ begin
 if (select count(*) from public.preparations) <> 6 or (select count(*) from public.responses) <> 5 then raise exception 'duplicate or missing data'; end if;
 if (select count(*) from public.interview_audio_jobs) <> 0 then raise exception 'import enqueued audio'; end if;
end $$;
select public.interview_deletion_begin((select id from public.preparations where title='Example 1'), null);
select public.interview_deletion_finish();
select public.interview_import_examples(public.test_examples());
do $$ begin if (select count(*) from public.preparations) <> 5 then raise exception 'deleted example recreated'; end if; end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select public.interview_import_examples(public.test_examples());
do $$ begin
 if (select count(*) from public.preparations) <> 5 or (select count(*) from public.responses) <> 5 then raise exception 'second owner import failed'; end if;
 if exists (select 1 from public.preparations where id='10000000-0000-4000-8000-000000000001') then raise exception 'RLS exposed another user'; end if;
 update public.preparations set title='Unauthorized' where id='10000000-0000-4000-8000-000000000001';
 if found then raise exception 'RLS allowed cross-user update'; end if;
end $$;
reset role;
do $$ begin if (select title from public.preparations where id='10000000-0000-4000-8000-000000000001') <> 'Personal' then raise exception 'personal data changed'; end if; end $$;
