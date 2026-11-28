-- Minimal disposable PostgreSQL fixture matching the owner and ordering fields.
create role authenticated nologin;
create role anon nologin;
create schema auth;
create schema interview_private;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create function interview_private.deletion_lock(uuid) returns void language sql as $$ select pg_advisory_xact_lock(hashtextextended($1::text,761294)) $$;
create table public.preparations (id uuid primary key, user_id uuid not null, color text, sort_order integer);
create table public.responses (id uuid primary key, user_id uuid not null, preparation_id uuid not null references public.preparations(id), color text, sort_order integer);
alter table public.preparations enable row level security;
alter table public.responses enable row level security;
create policy own_preparations on public.preparations to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_responses on public.responses to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select on public.preparations, public.responses to authenticated;
insert into public.preparations(id,user_id) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),
('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002');
insert into public.responses(id,user_id,preparation_id) values
('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
