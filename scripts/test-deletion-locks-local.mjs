// Runs only against the explicitly named local Docker container.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const container = 'supabase_db_local-concurrency-test';
function sql(query) {
  return new Promise((resolve, reject) => {
    const proc = spawn('docker', ['exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt']);
    let output = '';
    proc.stdout.on('data', (data) => output += data);
    proc.stderr.on('data', (data) => output += data);
    proc.on('error', reject);
    proc.on('close', (code) => code === 0 ? resolve(output) : reject(new Error(output)));
    proc.stdin.end(query);
  });
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
for (const stage of (process.env.LOCK_TEST_CASE ? [process.env.LOCK_TEST_CASE] : ['claim', 'fail', 'finish', 'edit'])) {
  const user = randomUUID(), prep = randomUUID(), response = randomUUID(), job = randomUUID(), lease = randomUUID();
  const processing = stage === 'fail' || stage === 'finish';
  await sql(`insert into auth.users(id) values ('${user}');
    insert into public.preparations(id,user_id,title) values ('${prep}','${user}','Fixture');
    insert into public.responses(id,user_id,preparation_id,title,content) values ('${response}','${user}','${prep}','Fixture','Texto');
    insert into public.interview_audio_jobs(id,user_id,preparation_id,response_id,source_hash,status,lease_id,lease_until,attempts)
      values ('${job}','${user}','${prep}','${response}',sha256(convert_to('Texto','UTF8')),
        '${processing ? 'processing' : 'pending'}',${processing ? `'${lease}'` : 'null'},${processing ? "now()+interval '3 minutes'" : 'null'},${processing ? '1' : '0'});`);
  const actor = `select set_config('request.jwt.claim.sub','${user}',true);`;
  const del = sql(`begin; set local deadlock_timeout='200ms'; set local statement_timeout='5s'; ${actor}
    select interview_private.deletion_lock('${user}'); select pg_sleep(1);
    select public.interview_deletion_begin('${prep}','${response}'); commit;`);
  await delay(250);
  const operation = stage === 'claim' ? "select * from public.interview_audio_claim('pf_dora',0.82);"
    : stage === 'fail' ? `select public.interview_audio_fail('${job}','${lease}','upload_failed',true);`
    : stage === 'finish' ? `select public.interview_audio_finish('${job}','${lease}',1);`
    : `update public.responses set title='Outra' where id='${response}';`;
  const worker = sql(`begin; set local deadlock_timeout='200ms'; set local statement_timeout='5s'; ${actor} ${operation} commit;`)
    .catch((error) => {
      // The fence can reject a later edit; deadlock and timeout remain failures.
      if (stage === 'edit' && error.message.includes('interview_deletion_in_progress')) return 'fenced';
      throw error;
    });
  await Promise.all([del, worker]);
  const result = await sql(`select set_config('request.jwt.claim.sub','${user}',false); select public.interview_deletion_finish();
    select count(*) from public.responses where id='${response}';`);
  assert.match(result, /t\s+0\s*$/);
}

// Storage probes the caller's permissions inside a savepoint and rolls it
// back before the internal metadata insert. Simulate deletion in that gap.
if (!process.env.LOCK_TEST_CASE) {
  const user = randomUUID(), prep = randomUUID(), response = randomUUID(), job = randomUUID(), lease = randomUUID();
  const path = `${user}/${prep}/${response}/${job}/${lease}/audio.mp3`;
  await sql(`insert into auth.users(id) values ('${user}');
    insert into public.preparations(id,user_id,title) values ('${prep}','${user}','Fixture');
    insert into public.responses(id,user_id,preparation_id,title,content) values ('${response}','${user}','${prep}','Fixture','Texto');
    insert into public.interview_audio_jobs(id,user_id,preparation_id,response_id,source_hash,status,lease_id,lease_until,attempts,upload_path)
    values ('${job}','${user}','${prep}','${response}',sha256(convert_to('Texto','UTF8')),'processing','${lease}',now()+interval '3 minutes',1,'${path}');`);
  const actor = `select set_config('request.jwt.claim.sub','${user}',true);`;
  const writer = sql(`begin; set local statement_timeout='5s'; ${actor}
    savepoint permission_probe; select public.interview_audio_upload_allowed('${path}'); rollback to permission_probe;
    select pg_sleep(1); insert into storage.objects(bucket_id,name) values ('interview-audios','${path}'); commit;`)
    .then(() => { throw new Error('A gravação de metadados após a exclusão foi aceita.'); })
    .catch((error) => {
      if (!error.message.includes('audio_upload_unavailable')) throw error;
    });
  await delay(250);
  await sql(`begin; ${actor} select public.interview_deletion_begin('${prep}','${response}');
    select public.interview_deletion_finish(); commit;`);
  await writer;
  const remaining = await sql(`select count(*) from storage.objects where bucket_id='interview-audios' and name='${path}';`);
  assert.equal(remaining.trim(), '0');
}
console.log('Bloqueios locais: reserva, falha, finalização, edição, metadados e recuperação verificados.');
