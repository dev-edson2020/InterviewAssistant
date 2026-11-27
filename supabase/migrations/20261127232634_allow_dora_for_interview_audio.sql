begin;

alter table public.interview_audio_jobs
  drop constraint interview_audio_jobs_voice_check,
  add constraint interview_audio_jobs_voice_check
    check (voice in ('pm_alex', 'pm_santa', 'pf_dora'));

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

commit;
