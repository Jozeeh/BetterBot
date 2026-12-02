import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const port = 3400;
const base = `http://localhost:${port}`;

function extractActionId(html) {
  const match = html.match(/name="\$ACTION_ID_([a-f0-9]+)"/);
  return match ? match[1] : null;
}

async function login() {
  const page = await fetch(`${base}/login`);
  const html = await page.text();
  const actionId = extractActionId(html);

  const form = new FormData();
  form.set(`$ACTION_ID_${actionId}`, '');
  form.set('email', 'admin@betterbot.local');
  form.set('password', 'Girasol#2026Verde');

  const res = await fetch(`${base}/login`, {
    method: 'POST',
    body: form,
    redirect: 'manual',
    headers: { origin: base, host: `localhost:${port}` },
  });

  return (res.headers.get('set-cookie') ?? '').split(';')[0];
}

/**
 * Invoca una Server Action como lo hace el navegador: con la cabecera
 * Next-Action y el cuerpo multipart que React envía.
 */
async function callAction(actionId, args, cookie) {
  const form = new FormData();
  form.set('0', JSON.stringify(args));

  return fetch(`${base}/`, {
    method: 'POST',
    body: form,
    redirect: 'manual',
    headers: {
      origin: base,
      host: `localhost:${port}`,
      cookie,
      'next-action': actionId,
    },
  });
}

const server = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stderr.on('data', (d) => process.stderr.write(`[srv] ${d}`));

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

try {
  const start = Date.now();
  while (Date.now() - start < 40000) {
    try {
      const probe = await fetch(`${base}/login`);
      if (probe.ok) break;
    } catch {
      /* esperando */
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  const cookie = await login();
  record('inicia sesión', cookie.startsWith('bb_session='));

  const botId = process.argv[2];
  const guildId = '999888777666555444';

  const page = await fetch(`${base}/dashboard/${botId}/g/${guildId}/automod`, {
    headers: { cookie },
  });
  const html = await page.text();
  record(
    'carga la página de automod',
    page.status === 200 && html.includes('Spam de mensajes'),
    `status=${page.status}`,
  );
} finally {
  server.kill();
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones correctas`);
process.exit(failed.length === 0 ? 0 : 1);
