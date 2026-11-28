import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const url = process.env.TEST_SUPABASE_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? '')) throw new Error('Apenas Supabase local é permitido.');
const admin = createClient(url, process.env.TEST_SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const password = 'Local-only-test-42!';
const clients = [];
for (const email of ['local-one@example.test', 'local-two@example.test']) {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = createClient(url, process.env.TEST_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  clients.push(client);
}
const examples = Array.from({ length: 5 }, (_, index) => ({ title: `Example ${index}`, summary: 'Local', icon: 'java', topics: ['java'], responses: [{ title: 'Answer', answer: 'Content', category: 'Geral', icon: 'code' }] }));
const results = await Promise.all([clients[0].rpc('interview_import_examples', { p_examples: examples }), clients[0].rpc('interview_import_examples', { p_examples: examples }), clients[1].rpc('interview_import_examples', { p_examples: examples })]);
for (const result of results) if (result.error) throw result.error;
const first = await clients[0].from('preparations').select('id,title');
const second = await clients[1].from('preparations').select('id,title');
if (first.error || second.error) throw first.error ?? second.error;
assert.equal(first.data.length, 5); assert.equal(second.data.length, 5);
const hidden = await clients[1].from('preparations').select('id').eq('id', first.data[0].id);
if (hidden.error) throw hidden.error;
assert.equal(hidden.data.length, 0);
const begin = await clients[0].rpc('interview_deletion_begin', { p_preparation: first.data[0].id, p_response: null });
if (begin.error) throw begin.error;
const finish = await clients[0].rpc('interview_deletion_finish');
if (finish.error || !finish.data) throw finish.error ?? new Error('Exclusão não concluída.');
const again = await clients[0].rpc('interview_import_examples', { p_examples: examples });
if (again.error) throw again.error;
const after = await clients[0].from('preparations').select('id');
if (after.error) throw after.error;
assert.equal(after.data.length, 4);
console.log('Auth, API, RLS, concorrência e exclusão sem recriação: OK');
