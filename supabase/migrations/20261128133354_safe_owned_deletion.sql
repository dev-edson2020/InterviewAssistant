begin;

-- One durable deletion per owner; retaining the target until cleanup completes
-- makes retries safe and prevents a preparation from gaining new responses.
create table public.interview_deletions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preparation_id uuid not null,
  response_id uuid,
  created_at timestamptz not null default now()
);
alter table public.interview_deletions enable row level security;
revoke all on public.interview_deletions from public, anon, authenticated, service_role;
grant select on public.interview_deletions to authenticated;
create policy interview_deletions_read_own on public.interview_deletions for select to authenticated
  using (user_id = (select auth.uid()));

create function interview_private.deletion_lock(p_owner uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 761294));
$$;
revoke all on function interview_private.deletion_lock(uuid) from public, anon, authenticated, service_role;

create function interview_private.fence_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare target_response uuid;
begin
  if tg_table_name = 'responses' then target_response := new.id;
  else target_response := new.response_id; end if;
  perform interview_private.deletion_lock(new.user_id);
  if exists (select 1 from public.interview_deletions d where d.user_id = new.user_id
    and d.preparation_id = new.preparation_id
    and (d.response_id is null or d.response_id = target_response)) then
    raise exception 'interview_deletion_in_progress' using errcode = '55000';
  end if;
  return new;
end $$;
revoke all on function interview_private.fence_deletion() from public, anon, authenticated, service_role;
create trigger interview_response_deletion_fence before insert or update on public.responses
  for each row execute function interview_private.fence_deletion();
create trigger interview_job_deletion_fence before insert or update of status on public.interview_audio_jobs
  for each row when (new.status in ('pending', 'processing')) execute function interview_private.fence_deletion();

create or replace function public.interview_audio_enqueue(p_response uuid, p_job uuid, p_replace boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); source public.responses%rowtype; digest bytea; existing uuid;
begin
  if actor is null then raise exception 'audio_session_required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  select * into source from public.responses where user_id = actor and id = p_response for update;
  if not found then raise exception 'audio_response_unavailable' using errcode = '42501'; end if;
  if exists (select 1 from public.interview_deletions d where d.user_id = actor and d.preparation_id = source.preparation_id
    and (d.response_id is null or d.response_id = source.id)) then
    raise exception 'interview_deletion_in_progress' using errcode = '55000';
  end if;
  if length(btrim(source.content)) not between 1 and 3500 then raise exception 'audio_text_length' using errcode = '22023'; end if;
  digest := sha256(convert_to(source.content, 'UTF8'));
  select id into existing from public.interview_audio_jobs where user_id = actor and response_id = source.id and
    (id = p_job or status in ('pending', 'processing') or (not p_replace and status = 'ready' and source_hash = digest))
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

-- This is the caller's permission check. Storage can roll it back to a
-- savepoint, so the actual metadata write is fenced separately below.
create function public.interview_audio_upload_allowed(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then return false; end if;
  perform interview_private.deletion_lock(actor);
  return exists (select 1 from public.interview_audio_jobs j where j.user_id = actor
    and j.status = 'processing' and j.lease_until > now() and j.upload_path = p_path
    and not exists (select 1 from public.interview_deletions d where d.user_id = actor
      and d.preparation_id = j.preparation_id and (d.response_id is null or d.response_id = j.response_id)));
end $$;
revoke all on function public.interview_audio_upload_allowed(text) from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_upload_allowed(text) to authenticated;
drop policy interview_audio_storage_insert_guard on storage.objects;
create policy interview_audio_storage_insert_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'interview-audios' or public.interview_audio_upload_allowed(name));

-- Storage probes permissions in a savepoint, then writes metadata as its
-- internal role. Lock and recheck on the actual INSERT transaction as well.
-- This trigger applies only to the private interview audio bucket.
create function interview_private.fence_audio_object_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; owner_part text := split_part(new.name, '/', 1);
begin
  if owner_part !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'audio_upload_unavailable' using errcode = '42501';
  end if;
  owner_id := owner_part::uuid;
  perform interview_private.deletion_lock(owner_id);
  if not exists (select 1 from public.interview_audio_jobs j where j.user_id = owner_id
    and j.status = 'processing' and j.lease_until > now() and j.upload_path = new.name
    and not exists (select 1 from public.interview_deletions d where d.user_id = owner_id
      and d.preparation_id = j.preparation_id and (d.response_id is null or d.response_id = j.response_id))) then
    raise exception 'audio_upload_unavailable' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function interview_private.fence_audio_object_insert() from public, anon, authenticated, service_role;
create trigger interview_audio_object_insert_fence before insert on storage.objects
  for each row when (new.bucket_id = 'interview-audios') execute function interview_private.fence_audio_object_insert();

create function public.interview_deletion_path_allowed(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.interview_deletions d where d.user_id = auth.uid()
    and split_part(p_path, '/', 1) = d.user_id::text
    and split_part(p_path, '/', 2) = d.preparation_id::text
    and (d.response_id is null or split_part(p_path, '/', 3) = d.response_id::text));
$$;
revoke all on function public.interview_deletion_path_allowed(text) from public, anon, authenticated, service_role;
grant execute on function public.interview_deletion_path_allowed(text) to authenticated;
drop policy interview_audio_storage_delete_guard on storage.objects;
create policy interview_audio_storage_delete_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'interview-audios' or public.interview_deletion_path_allowed(name));
create policy interview_audio_storage_delete_anon_guard on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'interview-audios');
create policy interview_audio_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'interview-audios' and public.interview_deletion_path_allowed(name));
drop policy interview_audio_storage_read_guard on storage.objects;
create policy interview_audio_storage_read_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'interview-audios' or public.interview_deletion_path_allowed(name) or exists
    (select 1 from public.interview_audio_jobs j where j.user_id = (select auth.uid()) and j.status = 'ready' and j.storage_path = objects.name));

create function public.interview_deletion_begin(p_preparation uuid, p_response uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'session_required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  if not exists (select 1 from public.preparations p where p.user_id = actor and p.id = p_preparation) or
    (p_response is not null and not exists (select 1 from public.responses r where r.user_id = actor and r.preparation_id = p_preparation and r.id = p_response)) then
    raise exception 'record_unavailable' using errcode = '42501';
  end if;
  if exists (select 1 from public.interview_deletions d where d.user_id = actor and
      (d.preparation_id <> p_preparation or d.response_id is distinct from p_response)) then
    raise exception 'deletion_already_in_progress' using errcode = '55000';
  end if;
  insert into public.interview_deletions(user_id, preparation_id, response_id)
    values (actor, p_preparation, p_response) on conflict (user_id) do nothing;
  update public.interview_audio_jobs set status = 'failed', lease_until = null,
    error_message = 'deletion_requested', updated_at = now()
    where user_id = actor and preparation_id = p_preparation
      and (p_response is null or response_id = p_response) and status in ('pending','processing');
end $$;

create function public.interview_deletion_paths() returns table(path text)
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'interview-audios'
    and public.interview_deletion_path_allowed(o.name) order by o.name limit 100;
$$;

create function public.interview_deletion_finish() returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); item public.interview_deletions%rowtype;
begin
  if actor is null then raise exception 'session_required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  select * into item from public.interview_deletions where user_id = actor for update;
  if not found then return true; end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'interview-audios'
    and public.interview_deletion_path_allowed(o.name)) then return false; end if;
  if item.response_id is null then
    delete from public.preparations where user_id = actor and id = item.preparation_id;
  else
    delete from public.responses where user_id = actor and preparation_id = item.preparation_id and id = item.response_id;
  end if;
  delete from public.interview_deletions where user_id = actor;
  return true;
end $$;
revoke all on function public.interview_deletion_begin(uuid,uuid), public.interview_deletion_paths(), public.interview_deletion_finish() from public, anon, authenticated, service_role;
grant execute on function public.interview_deletion_begin(uuid,uuid), public.interview_deletion_paths(), public.interview_deletion_finish() to authenticated;
-- Take the owner lock before a statement can acquire any row lock. The row
-- fence still validates each target after the lock has been acquired.
create function interview_private.lock_current_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then perform interview_private.deletion_lock(auth.uid()); end if;
  return null;
end $$;
revoke all on function interview_private.lock_current_owner() from public, anon, authenticated, service_role;
create trigger interview_response_owner_lock before insert or update on public.responses
  for each statement execute function interview_private.lock_current_owner();
create trigger interview_job_owner_lock before insert or update on public.interview_audio_jobs
  for each statement execute function interview_private.lock_current_owner();

-- Claim and finish lock rows using SELECT FOR UPDATE before issuing an UPDATE;
-- acquire the same owner lock at entry, before any of those row locks.
create or replace function public.interview_audio_claim(p_voice text, p_speed numeric)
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
  perform interview_private.deletion_lock(actor);
  if p_voice is null or p_voice not in ('pm_alex','pm_santa','pf_dora') or p_speed is null or p_speed not between 0.65 and 1 then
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

create or replace function public.interview_audio_finish(p_job uuid, p_claim uuid, p_duration numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  job public.interview_audio_jobs%rowtype;
  source text;
begin
  if actor is null then return false; end if;
  perform interview_private.deletion_lock(actor);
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

create or replace function public.interview_audio_fail(p_job uuid, p_claim uuid, p_error text, p_retry boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then return; end if;
  perform interview_private.deletion_lock(actor);
  update public.interview_audio_jobs
    set status = case when p_retry and attempts < 3 then 'pending' else 'failed' end,
      available_at = now() + (attempts * interval '30 seconds'),
      error_message = case when p_error in ('kokoro_unavailable','invalid_mp3','upload_failed','finish_failed') then p_error else 'processing_failed' end,
      lease_until = null, updated_at = now()
    where user_id = actor and id = p_job and lease_id = p_claim
      and status = 'processing' and lease_until > now();
end $$;

commit;
