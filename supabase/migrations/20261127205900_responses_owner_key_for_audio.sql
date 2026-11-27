-- A non-partial unique index supplies the key referenced by interview_audio_jobs.
-- responses.id is already unique, so existing rows satisfy this index.
create unique index responses_user_id_id_key on public.responses (user_id, id);
