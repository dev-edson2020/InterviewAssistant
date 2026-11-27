import { writeFileSync } from 'node:fs';

const expectedUrl = 'https://bvhoxbqroxqvslbibdvr.supabase.co';
const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

if (supabaseUrl !== expectedUrl) {
  throw new Error('SUPABASE_URL deve apontar para o projeto InterviewAssistant.');
}

if (!publishableKey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey) ||
    publishableKey === 'sb_publishable_REPLACE_ME') {
  throw new Error('SUPABASE_PUBLISHABLE_KEY deve conter uma chave publicável do Supabase.');
}

writeFileSync(
  new URL('../public/auth-config.local.json', import.meta.url),
  JSON.stringify({ supabaseUrl, publishableKey }, null, 2) + '\n',
);
