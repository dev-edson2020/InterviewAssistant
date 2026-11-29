begin;

-- Keep legacy preferences and job history intact during the transition.
alter table public.interview_user_preferences
  add column edge_voice text not null default 'pt-BR-AntonioNeural'
    check (edge_voice ~ '^pt-BR-[A-Za-z0-9]+Neural$' and length(edge_voice) <= 100),
  add column generation_speed numeric(3,2) not null default 0.90
    check (generation_speed between 0.65 and 1.00);

alter table public.interview_audio_jobs drop constraint interview_audio_jobs_voice_check;
alter table public.interview_audio_jobs add constraint interview_audio_jobs_voice_check
  check (voice in ('pm_alex','pm_santa','pf_dora') or
    (voice ~ '^pt-BR-[A-Za-z0-9]+Neural$' and length(voice) <= 100));

-- One atomic catalog per owner: a failed refresh leaves the previous catalog intact.
create table public.interview_edge_voice_catalog (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  voices jsonb not null check (jsonb_typeof(voices) = 'array' and octet_length(voices::text) <= 1048576),
  updated_at timestamptz not null default now()
);
alter table public.interview_edge_voice_catalog enable row level security;
revoke all on public.interview_edge_voice_catalog from public, anon, authenticated;
grant select, insert, update on public.interview_edge_voice_catalog to authenticated;
create policy edge_catalog_select on public.interview_edge_voice_catalog for select to authenticated
  using ((select auth.uid()) = user_id);
create policy edge_catalog_insert on public.interview_edge_voice_catalog for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy edge_catalog_update on public.interview_edge_voice_catalog for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- The function body is retained from the latest queue migration, including its deletion lock.
create or replace function public.interview_audio_claim(p_voice text, p_speed numeric)
returns table (job_id uuid, claim_id uuid, object_path text, content text)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); job public.interview_audio_jobs%rowtype; source text;
  claim uuid := gen_random_uuid(); object_name text;
begin
  if actor is null then raise exception 'audio_session_required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  if p_voice is null or not (p_voice in ('pm_alex','pm_santa','pf_dora') or
    (p_voice ~ '^pt-BR-[A-Za-z0-9]+Neural$' and length(p_voice) <= 100))
    or p_speed is null or p_speed not between 0.65 and 1 then
    raise exception 'audio_voice_configuration' using errcode = '22023';
  end if;
  insert into public.interview_audio_workers (user_id,seen_at) values (actor,now())
    on conflict (user_id) do update set seen_at = excluded.seen_at;
  update public.interview_audio_jobs set status = case when attempts < 3 then 'pending' else 'failed' end,
    lease_until = null, error_message = 'interrupted', updated_at = now()
    where user_id = actor and status = 'processing' and lease_until <= now();
  select j.* into job from public.interview_audio_jobs j
    where j.user_id = actor and j.status = 'pending' and j.available_at <= now()
    order by j.created_at for update skip locked limit 1;
  if not found then return; end if;
  select r.content into source from public.responses r where
    r.user_id = actor and r.id = job.response_id and r.preparation_id = job.preparation_id;
  if not found or sha256(convert_to(source, 'UTF8')) <> job.source_hash then
    update public.interview_audio_jobs set status = 'failed', error_message = 'response_changed', updated_at = now() where id = job.id;
    return;
  end if;
  insert into interview_private.audio_budget as budget (user_id, reservations)
    values (actor, 1) on conflict (user_id) do update set reservations = budget.reservations + 1
    where budget.reservations < 350;
  if not found then
    update public.interview_audio_jobs set status = 'failed', error_message = 'storage_limit', updated_at = now() where id = job.id;
    return;
  end if;
  object_name := concat_ws('/', actor, job.preparation_id, job.response_id, job.id, claim, 'audio.mp3');
  update public.interview_audio_jobs set status = 'processing', attempts = attempts + 1,
    lease_id = claim, lease_until = now() + interval '3 minutes', upload_path = object_name,
    voice = p_voice, speed = p_speed, error_message = null, updated_at = now() where id = job.id;
  return query select job.id, claim, object_name, source;
end $$;
commit;
