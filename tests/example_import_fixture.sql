-- Isolated PostgreSQL fixture for the migration; not a substitute for Supabase integration tests.
create role anon;
create role authenticated;
create schema auth;
create schema interview_private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function interview_private.deletion_lock(uuid) returns void language sql as $$ select pg_advisory_xact_lock(hashtextextended($1::text, 0)) $$;
create table public.preparations(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), title text not null, summary text not null, icon text not null, topics text[] not null, color text);
create table public.responses(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), preparation_id uuid not null references public.preparations(id) on delete cascade, title text not null, content text not null, category text not null, icon text not null, color text);
