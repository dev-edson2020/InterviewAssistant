begin;

create table public.interview_audio_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  preparation_id uuid not null,
  response_id uuid not null,
  source_hash bytea not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 3),
  available_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  upload_path text unique,
  storage_path text unique,
  voice text check (voice in ('pm_alex', 'pm_santa')),
  speed numeric check (speed between 0.65 and 1),
  duration_seconds numeric check (duration_seconds > 0 and duration_seconds <= 600),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, preparation_id) references public.preparations (user_id, id) on delete cascade,
  foreign key (user_id, response_id) references public.responses (user_id, id) on delete cascade,
  check ((status = 'ready') = (storage_path is not null)),
  check ((status = 'processing') = (lease_until is not null))
);
create unique index interview_audio_one_active on public.interview_audio_jobs (response_id)
  where status in ('pending', 'processing');
create index interview_audio_by_response on public.interview_audio_jobs (user_id, preparation_id, response_id, created_at desc);
create index interview_audio_queue on public.interview_audio_jobs (user_id, available_at, created_at)
  where status in ('pending', 'processing');

create table public.interview_audio_workers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  seen_at timestamptz not null
);
-- Count each attempted upload against its owner's quota, including interrupted uploads.
create schema if not exists interview_private;
create table interview_private.audio_budget (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reservations integer not null check (reservations between 1 and 350)
);
alter table interview_private.audio_budget enable row level security;
revoke all on interview_private.audio_budget from public, anon, authenticated, service_role;

alter table public.interview_audio_jobs enable row level security;
alter table public.interview_audio_workers enable row level security;
revoke all on public.interview_audio_jobs, public.interview_audio_workers from public, anon, authenticated, service_role;
grant select on public.interview_audio_jobs, public.interview_audio_workers to authenticated;
create policy interview_audio_read_own on public.interview_audio_jobs for select to authenticated using (user_id = (select auth.uid()));
create policy interview_audio_worker_read_own on public.interview_audio_workers for select to authenticated using (user_id = (select auth.uid()));

create function public.interview_audio_enqueue(p_response uuid, p_job uuid, p_replace boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  source public.responses%rowtype;
  digest bytea;
  existing uuid;
begin
  select * into source from public.responses
    where user_id = actor and id = p_response for update;
  if not found then raise exception 'audio_response_unavailable' using errcode = '42501'; end if;
  if length(btrim(source.content)) not between 1 and 3500 then
    raise exception 'audio_text_length' using errcode = '22023';
  end if;
  digest := sha256(convert_to(source.content, 'UTF8'));
  select id into existing from public.interview_audio_jobs
    where user_id = actor and response_id = source.id and
      (id = p_job or status in ('pending', 'processing') or
       (not p_replace and status = 'ready' and source_hash = digest))
    order by (id = p_job) desc, (status in ('pending','processing')) desc, created_at desc limit 1;
  if found then return existing; end if;
  perform 1 from auth.users where id = actor for update;
  if (select count(*) from public.interview_audio_jobs where user_id = actor and status in ('pending','processing')) >= 10 then
    raise exception 'audio_queue_full' using errcode = '22023';
  end if;
  if exists (select 1 from interview_private.audio_budget where user_id = actor and reservations >= 350) then
    raise exception 'audio_storage_limit' using errcode = '22023';
  end if;
  insert into public.interview_audio_jobs (id,user_id,preparation_id,response_id,source_hash)
    values (p_job,actor,source.preparation_id,source.id,digest);
  return p_job;
end $$;

create function public.interview_audio_claim(p_voice text, p_speed numeric)
returns table (job_id uuid, claim_id uuid, object_path text, content text)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  job public.interview_audio_jobs%rowtype;
  source text;
  claim uuid := gen_random_uuid();
  object_name text;
begin
  if actor is null then raise exception 'audio_session_required' using errcode = '42501'; end if;
  if p_voice is null or p_voice not in ('pm_alex','pm_santa') or p_speed is null or p_speed not between 0.65 and 1 then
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
    values (actor, 1)
    on conflict (user_id) do update set reservations = budget.reservations + 1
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

create function public.interview_audio_finish(p_job uuid, p_claim uuid, p_duration numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  job public.interview_audio_jobs%rowtype;
  source text;
begin
  select * into job from public.interview_audio_jobs where id = p_job and user_id = actor and lease_id = p_claim for update;
  if not found then return false; end if;
  if job.status = 'ready' then return true; end if;
  if job.status <> 'processing' or job.lease_until <= now() or p_duration is null or p_duration not between 0.01 and 600 then
    return false;
  end if;
  select r.content into source from public.responses r where
    r.user_id = actor and r.id = job.response_id and r.preparation_id = job.preparation_id for share;
  if not found or sha256(convert_to(source, 'UTF8')) <> job.source_hash then
    update public.interview_audio_jobs set status = 'failed', lease_until = null,
      error_message = 'response_changed', updated_at = now() where id = p_job;
    return false;
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'interview-audios'
    and name = job.upload_path and metadata->>'mimetype' = 'audio/mpeg'
    and (metadata->>'size')::bigint between 1 and 2097152) then return false; end if;
  update public.interview_audio_jobs set status = 'ready', lease_until = null,
    duration_seconds = p_duration, storage_path = upload_path, updated_at = now() where id = p_job;
  return true;
end $$;

create function public.interview_audio_fail(p_job uuid, p_claim uuid, p_error text, p_retry boolean)
returns void language sql security definer set search_path = '' as $$
  update public.interview_audio_jobs
    set status = case when p_retry and attempts < 3 then 'pending' else 'failed' end,
      available_at = now() + (attempts * interval '30 seconds'),
      error_message = case when p_error in ('kokoro_unavailable','invalid_mp3','upload_failed','finish_failed') then p_error else 'processing_failed' end,
      lease_until = null, updated_at = now()
    where user_id = auth.uid() and id = p_job and lease_id = p_claim
      and status = 'processing' and lease_until > now();
$$;

revoke all on function public.interview_audio_enqueue(uuid,uuid,boolean),
  public.interview_audio_claim(text,numeric), public.interview_audio_finish(uuid,uuid,numeric),
  public.interview_audio_fail(uuid,uuid,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_enqueue(uuid,uuid,boolean),
  public.interview_audio_claim(text,numeric), public.interview_audio_finish(uuid,uuid,numeric),
  public.interview_audio_fail(uuid,uuid,text,boolean) to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
  values ('interview-audios','interview-audios',false,2097152,array['audio/mpeg']);

-- Restrictive policies also fence this bucket off from other permissive storage policies.
create policy interview_audio_storage_anon_guard on storage.objects as restrictive for all to anon
  using (bucket_id <> 'interview-audios') with check (bucket_id <> 'interview-audios');
create policy interview_audio_storage_read_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'interview-audios' or exists (select 1 from public.interview_audio_jobs j
    where j.user_id = (select auth.uid()) and j.status = 'ready' and j.storage_path = objects.name));
create policy interview_audio_storage_insert_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'interview-audios' or exists (select 1 from public.interview_audio_jobs j
    where j.user_id = (select auth.uid()) and j.status = 'processing' and j.lease_until > now() and j.upload_path = objects.name));
create policy interview_audio_storage_update_guard on storage.objects as restrictive for update to anon,authenticated
  using (bucket_id <> 'interview-audios') with check (bucket_id <> 'interview-audios');
create policy interview_audio_storage_delete_guard on storage.objects as restrictive for delete to anon,authenticated
  using (bucket_id <> 'interview-audios');
create policy interview_audio_storage_read on storage.objects for select to authenticated using (bucket_id = 'interview-audios');
create policy interview_audio_storage_upload on storage.objects for insert to authenticated with check (bucket_id = 'interview-audios');

create function public.interview_audio_library(p_preparation uuid)
returns table (response_id uuid, state text, storage_path text, duration_seconds numeric, error_message text)
language sql stable security invoker set search_path = '' as $$
  select r.id,
    case
      when latest.status = 'processing' and latest.lease_until > now() then 'processing'
      when latest.status in ('pending','processing') and
        not exists (select 1 from public.interview_audio_workers w
          where w.user_id = r.user_id and w.seen_at > now() - interval '35 seconds') then 'waiting'
      when latest.status in ('pending','processing') then 'pending'
      else latest.status
    end, ready.storage_path, ready.duration_seconds, latest.error_message
  from public.responses r
  join lateral (select j.status,j.lease_until,j.error_message from public.interview_audio_jobs j
    where j.user_id = r.user_id and j.preparation_id = r.preparation_id and j.response_id = r.id
    order by j.created_at desc, j.id desc limit 1) latest on true
  left join lateral (select j.storage_path,j.duration_seconds from public.interview_audio_jobs j
    where j.user_id = r.user_id and j.preparation_id = r.preparation_id and j.response_id = r.id and j.status = 'ready'
    order by j.created_at desc, j.id desc limit 1) ready on true
  where r.user_id = auth.uid() and r.preparation_id = p_preparation
  order by r.id;
$$;
revoke all on function public.interview_audio_library(uuid) from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_library(uuid) to authenticated;
commit;
