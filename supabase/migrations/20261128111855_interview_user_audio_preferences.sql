create table public.interview_user_preferences (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 voice text not null default 'pf_dora' check (voice in ('pf_dora','pm_alex','pm_santa')),
 playback_speed numeric(3,2) not null default 1.00 check (playback_speed between 0.50 and 2.00)
);
alter table public.interview_user_preferences enable row level security;
revoke all on public.interview_user_preferences from public, anon, authenticated;
grant select, insert, update on public.interview_user_preferences to authenticated;
create policy preferences_select_own on public.interview_user_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy preferences_insert_own on public.interview_user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy preferences_update_own on public.interview_user_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
