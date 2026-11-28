-- Disposable base reconstructed from the read-only production schema metadata.
create table public.preparations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 title text not null check (char_length(title) between 1 and 70 and title ~ '[^[:space:]]'),
 summary text not null default 'Preparação pessoal', icon text not null default 'combined' constraint preparations_icon_check check (icon ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
 topics text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id,id)
);
create table public.responses (
 id uuid primary key default gen_random_uuid(), preparation_id uuid not null, user_id uuid not null default auth.uid() references auth.users(id),
 title text not null check (char_length(title) between 1 and 100 and title ~ '[^[:space:]]'),
 content text not null check (char_length(content) between 1 and 10000 and content ~ '[^[:space:]]'),
 category text not null default 'Geral' check (char_length(category) between 1 and 60 and category ~ '[^[:space:]]'),
 icon text not null default 'sparkles' constraint responses_icon_check check (icon ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint responses_owned_preparation_fk foreign key (user_id,preparation_id) references public.preparations(user_id,id) on delete cascade
);
alter table public.preparations enable row level security;
alter table public.responses enable row level security;
create policy preparations_select_own on public.preparations for select to authenticated using (user_id = (select auth.uid()));
create policy preparations_insert_own on public.preparations for insert to authenticated with check (user_id = (select auth.uid()));
create policy preparations_update_own on public.preparations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy responses_select_own on public.responses for select to authenticated using (user_id = (select auth.uid()));
create policy responses_insert_own on public.responses for insert to authenticated with check (user_id = (select auth.uid()));
create policy responses_update_own on public.responses for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.preparations, public.responses to authenticated;
