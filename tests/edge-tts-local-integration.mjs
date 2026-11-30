// Run only against a disposable local Supabase instance after applying local migrations.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const url = process.env.TEST_SUPABASE_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? '')) throw new Error('Apenas Supabase local em 127.0.0.1 é permitido.');
const serviceKey = process.env.TEST_SUPABASE_SERVICE_KEY;
const anonKey = process.env.TEST_SUPABASE_ANON_KEY;
const mp3Path = process.env.TEST_EDGE_MP3;
const python = process.env.TEST_EDGE_PYTHON;
const duration = Number(process.env.TEST_EDGE_DURATION);
if (!serviceKey || !anonKey || !mp3Path || !python || !Number.isFinite(duration) || duration <= 0 || duration > 600)
  throw new Error('Informe as chaves locais, TEST_EDGE_MP3, TEST_EDGE_DURATION e TEST_EDGE_PYTHON.');
const audio = await readFile(mp3Path);
if (audio.length < 1024 || audio.length > 2097152) throw new Error('MP3 de teste fora do limite.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, options);
const anonymous = createClient(url, anonKey, options);
const password = `Local-only-${randomUUID()}!`;
const clients = [];
for (const suffix of ['one', 'two']) {
  const email = `edge-${suffix}-${randomUUID()}@example.test`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = createClient(url, anonKey, options);
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  clients.push({ client, id: login.data.user.id });
}
const [one, two] = clients;
const checked = result => { if (result.error) throw result.error; return result.data; };

checked(await one.client.from('interview_user_preferences').upsert({
  user_id: one.id, edge_voice: 'pt-BR-AntonioNeural', generation_speed: 0.9, playback_speed: 1.25,
}));
const saved = checked(await one.client.from('interview_user_preferences')
  .select('edge_voice,generation_speed,playback_speed').eq('user_id', one.id).single());
assert.equal(saved.edge_voice, 'pt-BR-AntonioNeural');
assert.equal(Number(saved.generation_speed), 0.9);
assert.equal(Number(saved.playback_speed), 1.25);
assert.deepEqual(checked(await two.client.from('interview_user_preferences').select('user_id').eq('user_id', one.id)), []);
assert.ok((await anonymous.from('interview_user_preferences').select('user_id')).error);

checked(await one.client.from('interview_edge_voice_catalog').upsert({
  user_id: one.id, voices: [{ id: 'pt-BR-AntonioNeural', gender: 'Male', sample: 'YWJj' }],
}));
assert.deepEqual(checked(await two.client.from('interview_edge_voice_catalog').select('user_id').eq('user_id', one.id)), []);
assert.ok((await two.client.from('interview_edge_voice_catalog').insert({ user_id: one.id, voices: [] })).error);

const preparation = checked(await one.client.from('preparations').insert({ title: 'Teste local Edge TTS' }).select('id').single());
const response = checked(await one.client.from('responses').insert({
  preparation_id: preparation.id, title: 'Resposta local', content: 'Texto sintético de teste.', category: 'Geral',
}).select('id').single());
const jobId = randomUUID();
assert.equal(checked(await one.client.rpc('interview_audio_enqueue', { p_response: response.id, p_job: jobId, p_replace: false })), jobId);
assert.equal(checked(await one.client.rpc('interview_audio_enqueue', { p_response: response.id, p_job: jobId, p_replace: false })), jobId);
assert.ok((await two.client.rpc('interview_audio_enqueue', { p_response: response.id, p_job: randomUUID(), p_replace: false })).error);
const claims = checked(await one.client.rpc('interview_audio_claim', { p_voice: saved.edge_voice, p_speed: Number(saved.generation_speed) }));
assert.equal(claims.length, 1);
const claim = claims[0];
assert.equal(claim.job_id, jobId);
assert.deepEqual(checked(await two.client.rpc('interview_audio_claim', { p_voice: saved.edge_voice, p_speed: 0.9 })), []);
checked(await one.client.storage.from('interview-audios').upload(claim.object_path, audio, { contentType: 'audio/mpeg', upsert: false }));
assert.equal(checked(await one.client.rpc('interview_audio_finish', { p_job: jobId, p_claim: claim.claim_id, p_duration: duration })), true);
assert.equal(checked(await one.client.rpc('interview_audio_finish', { p_job: jobId, p_claim: claim.claim_id, p_duration: duration })), true);
const signed = checked(await one.client.storage.from('interview-audios').createSignedUrl(claim.object_path, 60));
const fetched = await fetch(signed.signedUrl);
assert.equal(fetched.status, 200);
assert.deepEqual(Buffer.from(await fetched.arrayBuffer()), audio);
assert.ok((await two.client.storage.from('interview-audios').createSignedUrl(claim.object_path, 60)).error);
assert.ok((await anonymous.storage.from('interview-audios').createSignedUrl(claim.object_path, 60)).error);

// A second job follows the real Python agent path, including real Edge synthesis.
const generatedResponse = checked(await one.client.from('responses').insert({
  preparation_id: preparation.id, title: 'Geração real', content: 'Sou desenvolvedor e gosto de resolver problemas em equipe. Tenho experiência com aplicações web e bancos de dados. '.repeat(5), category: 'Geral',
}).select('id').single());
const generatedId = randomUUID();
checked(await one.client.rpc('interview_audio_enqueue', { p_response: generatedResponse.id, p_job: generatedId, p_replace: false }));
const [generatedClaim] = checked(await one.client.rpc('interview_audio_claim', { p_voice: saved.edge_voice, p_speed: 0.9 }));
assert.equal(generatedClaim.job_id, generatedId);
const session = checked(await one.client.auth.getSession()).session;
const worker = spawn(python, [fileURLToPath(new URL('./edge-tts-local-worker.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'pipe'] });
let workerOutput = '';
worker.stdout.on('data', data => { workerOutput += data.toString(); });
worker.stderr.on('data', data => { workerOutput += data.toString(); });
worker.stdin.end(JSON.stringify({ url, key: anonKey, token: session.access_token, voice: saved.edge_voice, speed: 0.9, job: generatedClaim }));
const workerCode = await new Promise((resolve, reject) => { worker.on('error', reject); worker.on('close', resolve); });
if (workerCode !== 0) throw new Error(`Agente local falhou: ${workerOutput}`);
const generated = checked(await one.client.from('interview_audio_jobs').select('status,storage_path,duration_seconds,voice')
  .eq('id', generatedId).single());
assert.equal(generated.status, 'ready', workerOutput);
assert.equal(generated.voice, saved.edge_voice);
assert.ok(Number(generated.duration_seconds) > 10, 'A resposta longa não deve resultar em um áudio curto.');
const generatedUrl = checked(await one.client.storage.from('interview-audios').createSignedUrl(generated.storage_path, 60));
const generatedAudio = await fetch(generatedUrl.signedUrl);
assert.equal(generatedAudio.status, 200);
assert.ok((await generatedAudio.arrayBuffer()).byteLength > 1024);
assert.ok((await two.client.storage.from('interview-audios').createSignedUrl(generated.storage_path, 60)).error);
console.log('Preferências, isolamento, deduplicação, fila, geração Edge, upload, conclusão e URL assinada locais: OK');
