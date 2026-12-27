create function public.interview_audio_obsolete_allowed(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.interview_audio_jobs old_job
    where old_job.user_id = auth.uid() and old_job.status = 'ready' and old_job.storage_path = p_path
      and exists (
        select 1 from public.interview_audio_jobs new_job
        join storage.objects obj on obj.bucket_id = 'interview-audios' and obj.name = new_job.storage_path
        where new_job.user_id = old_job.user_id and new_job.response_id = old_job.response_id
          and new_job.status = 'ready' and (new_job.created_at,new_job.id) > (old_job.created_at,old_job.id)
      )
  );
$$;
revoke all on function public.interview_audio_obsolete_allowed(text) from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_obsolete_allowed(text) to authenticated;

alter policy interview_audio_storage_delete on storage.objects using (
  bucket_id = 'interview-audios' and
  (public.interview_deletion_path_allowed(name) or public.interview_audio_obsolete_allowed(name))
);
alter policy interview_audio_storage_delete_guard on storage.objects using (
  bucket_id <> 'interview-audios' or public.interview_deletion_path_allowed(name) or public.interview_audio_obsolete_allowed(name)
);

create function public.interview_audio_obsolete_paths()
returns table(path text) language sql stable security definer set search_path = '' as $$
  select j.storage_path from public.interview_audio_jobs j
  join storage.objects obj on obj.bucket_id = 'interview-audios' and obj.name = j.storage_path
  where j.user_id = auth.uid() and j.status = 'ready' and public.interview_audio_obsolete_allowed(j.storage_path)
  order by j.created_at, j.id;
$$;
revoke all on function public.interview_audio_obsolete_paths() from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_obsolete_paths() to authenticated;

create function public.interview_audio_obsolete_finalize()
returns integer language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); removed integer;
begin
  if actor is null then raise exception 'audio_session_required' using errcode = '42501'; end if;
  perform interview_private.deletion_lock(actor);
  with cleared as (
    delete from public.interview_audio_jobs j
    where j.user_id = actor and j.status = 'ready'
      and public.interview_audio_obsolete_allowed(j.storage_path)
      and not exists (select 1 from storage.objects obj where obj.bucket_id = 'interview-audios' and obj.name = j.storage_path)
    returning j.id
  ) select count(*)::integer into removed from cleared;
  if removed > 0 then
    update interview_private.audio_budget set reservations = greatest(1,reservations - removed) where user_id = actor;
  end if;
  return removed;
end;
$$;
revoke all on function public.interview_audio_obsolete_finalize() from public, anon, authenticated, service_role;
grant execute on function public.interview_audio_obsolete_finalize() to authenticated;