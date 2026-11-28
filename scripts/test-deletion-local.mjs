// Requires the local Supabase URL and anon key in LOCAL_SUPABASE_URL / LOCAL_SUPABASE_ANON_KEY.
// Only accepts loopback URLs to prevent this test from touching a hosted project.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import http from 'node:http';

const base = new URL(process.env.LOCAL_SUPABASE_URL ?? '');
if (!['127.0.0.1', 'localhost'].includes(base.hostname)) throw new Error('O teste aceita apenas Supabase local.');
const key = process.env.LOCAL_SUPABASE_ANON_KEY;
if (!key) throw new Error('Chave local ausente.');

async function account() {
  const client = createClient(base.href, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signUp({ email: `${randomUUID()}@example.test`, password: 'LocalTest-123456!' });
  if (error || !data.session) throw error ?? new Error('Sessão de teste indisponível.');
  return client;
}
function check(result) { if (result.error) throw result.error; return result.data; }
const a = await account();
const b = await account();
async function prepare(client) {
  const prep = check(await client.from('preparations').insert({ title: 'Teste' }).select('id').single());
  const response = check(await client.from('responses').insert({ preparation_id: prep.id, title: 'Resposta', content: 'Texto de teste' }).select('id').single());
  return { prep: prep.id, response: response.id };
}
async function claim(client, item, replace) {
  check(await client.rpc('interview_audio_enqueue', { p_response: item.response, p_job: randomUUID(), p_replace: replace }));
  const jobs = check(await client.rpc('interview_audio_claim', { p_voice: 'pf_dora', p_speed: 0.82 }));
  assert.equal(jobs.length, 1);
  return jobs[0];
}
async function upload(client, item, replace) {
  const job = await claim(client, item, replace);
  check(await client.storage.from('interview-audios').upload(job.object_path, new Blob(['fake local audio'], { type: 'audio/mpeg' }), { contentType: 'audio/mpeg' }));
  return job;
}
const first = await prepare(a);
const other = await prepare(b);
const firstJob = await upload(a, first, false);
assert.equal(check(await a.rpc('interview_audio_finish', { p_job: firstJob.job_id, p_claim: firstJob.claim_id, p_duration: 1 })), true);
const inFlight = await claim(a, first, true);
const otherJob = await upload(b, other, false);
assert.equal(check(await b.rpc('interview_audio_finish', { p_job: otherJob.job_id, p_claim: otherJob.claim_id, p_duration: 1 })), true);
assert.ok((await b.rpc('interview_deletion_begin', { p_preparation: first.prep, p_response: first.response })).error);
const [uploadRace, beginRace] = await Promise.all([
  a.storage.from('interview-audios').upload(inFlight.object_path, new Blob(['fake local audio'], { type: 'audio/mpeg' }), { contentType: 'audio/mpeg' }),
  a.rpc('interview_deletion_begin', { p_preparation: first.prep, p_response: first.response }),
]);
check(beginRace);
await b.storage.from('interview-audios').remove([firstJob.object_path]);
assert.ok((await a.rpc('interview_audio_enqueue', { p_response: first.response, p_job: randomUUID(), p_replace: false })).error);
assert.equal(check(await a.rpc('interview_audio_finish', { p_job: inFlight.job_id, p_claim: inFlight.claim_id, p_duration: 1 })), false);
assert.equal(check(await a.rpc('interview_deletion_finish')), false);
const paths = check(await a.rpc('interview_deletion_paths')).map((item) => item.path);
assert.deepEqual(new Set(paths), new Set([firstJob.object_path, ...(uploadRace.error ? [] : [inFlight.object_path])]));
// A second invocation simulates recovery after the original client was interrupted.
assert.equal(check(await a.from('interview_deletions').select('preparation_id').single()).preparation_id, first.prep);
assert.equal(check(await a.storage.from('interview-audios').remove(paths)).length, paths.length);
assert.equal(check(await a.rpc('interview_deletion_finish')), true);
assert.equal(check(await a.from('responses').select('id').eq('id', first.response)).length, 0);
assert.equal(check(await b.from('responses').select('id').eq('id', other.response)).length, 1);
assert.ok(check(await b.storage.from('interview-audios').createSignedUrl(otherJob.object_path, 60)).signedUrl);
check(await a.rpc('interview_deletion_begin', { p_preparation: first.prep, p_response: null }));
assert.ok((await a.from('responses').insert({ preparation_id: first.prep, title: 'Tardia', content: 'Texto' })).error);
assert.equal(check(await a.rpc('interview_deletion_finish')), true);
assert.equal(check(await a.from('preparations').select('id').eq('id', first.prep)).length, 0);
assert.equal(check(await b.from('preparations').select('id').eq('id', other.prep)).length, 1);

// Exercise both lock orders: a worker reserving/retrying/finishing a job while
// another request begins deletion. A deadlock (40P01) or a stalled request fails.
async function bounded(promises) {
  let timer;
  try {
    const results = await Promise.race([
      Promise.all(promises),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Concorrência excedeu 10 segundos.')), 10000); }),
    ]);
    for (const result of results) assert.notEqual(result.error?.code, '40P01', result.error?.message);
    return results;
  } finally { clearTimeout(timer); }
}
async function finishPending(client) {
  for (;;) {
    const list = check(await client.rpc('interview_deletion_paths')).map((item) => item.path);
    if (list.length) { check(await client.storage.from('interview-audios').remove(list)); continue; }
    if (check(await client.rpc('interview_deletion_finish'))) return;
  }
}
for (const stage of ['claim', 'fail', 'finish', 'edit']) {
  const item = await prepare(a);
  const jobId = randomUUID();
  check(await a.rpc('interview_audio_enqueue', { p_response: item.response, p_job: jobId, p_replace: false }));
  let job;
  if (stage === 'fail' || stage === 'finish') {
    job = check(await a.rpc('interview_audio_claim', { p_voice: 'pf_dora', p_speed: 0.82 }))[0];
    assert.ok(job);
  }
  const operation = stage === 'claim' ? a.rpc('interview_audio_claim', { p_voice: 'pf_dora', p_speed: 0.82 })
    : stage === 'fail' ? a.rpc('interview_audio_fail', { p_job: job.job_id, p_claim: job.claim_id, p_error: 'upload_failed', p_retry: true })
    : stage === 'finish' ? a.rpc('interview_audio_finish', { p_job: job.job_id, p_claim: job.claim_id, p_duration: 1 })
    : a.from('responses').update({ title: 'Atualizada' }).eq('id', item.response);
  const results = await bounded([operation, a.rpc('interview_deletion_begin', { p_preparation: item.prep, p_response: item.response })]);
  check(results[1]);
  await finishPending(a);
}

// Hold a real HTTP upload open after its first bytes, delete the response, then
// finish the stream. A later completion must not make the object visible.
const slowItem = await prepare(a);
const slowJob = await claim(a, slowItem, false);
const session = check(await a.auth.getSession()).session;
const slowResult = new Promise((resolve, reject) => {
  const request = http.request(new URL(`/storage/v1/object/interview-audios/${slowJob.object_path}`, base), {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'audio/mpeg', 'Content-Length': '65536', 'x-upsert': 'false' },
  }, (response) => { response.resume(); response.on('end', () => resolve(response.statusCode)); });
  request.on('error', reject);
  request.write(Buffer.alloc(1024));
  setTimeout(async () => {
    try {
      check(await a.rpc('interview_deletion_begin', { p_preparation: slowItem.prep, p_response: slowItem.response }));
      await finishPending(a);
      request.end(Buffer.alloc(64512));
    } catch (error) { request.destroy(); reject(error); }
  }, 500);
});
const slowStatus = await slowResult;
assert.ok(slowStatus >= 400, `Upload terminou depois da exclusão com HTTP ${slowStatus}.`);
assert.ok((await a.storage.from('interview-audios').download(slowJob.object_path)).error);
console.log('Exclusão local: recuperação, bloqueios, upload lento e isolamento verificados.');
