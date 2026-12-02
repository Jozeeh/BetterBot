import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const dataDir = resolve(root, 'data');
const envFile = resolve(root, '.env');
const port = 3200;
const base = `http://localhost:${port}`;

function clean() {
  rmSync(resolve(dataDir, 'install-state.json'), { force: true });
  rmSync(resolve(dataDir, 'install.lock'), { force: true });
  rmSync(resolve(dataDir, 'smoke.db'), { force: true });
  if (existsSync(envFile)) {
    rmSync(envFile, { force: true });
  }
}

async function waitForServer(timeoutMs = 40000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(`${base}/install`);
      if (response.ok) return true;
    } catch {
      // servidor aún no disponible
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function extractActionId(html) {
  const match = html.match(/name="\$ACTION_ID_([a-f0-9]+)"/);
  return match ? match[1] : null;
}

async function submit(path) {
  const html = await (await fetch(`${base}${path}`)).text();
  const actionId = extractActionId(html);
  if (!actionId) {
    throw new Error(`No se encontró la acción del formulario en ${path}`);
  }

  const form = new FormData();
  form.set(`$ACTION_ID_${actionId}`, '');
  return { form, actionId };
}

async function post(path, fields = {}) {
  const { form } = await submit(path);
  for (const [key, value] of Object.entries(fields)) {
    form.set(key, value);
  }

  return fetch(`${base}${path}`, {
    method: 'POST',
    body: form,
    redirect: 'manual',
    headers: { origin: base, host: `localhost:${port}` },
  });
}

async function main() {
  clean();
  const secret = randomBytes(32).toString('base64');

  const server = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      APP_KEY: secret,
      DATA_DIR: './data',
      STORAGE_DIR: './storage',
      DATABASE_PROVIDER: 'sqlite',
      DATABASE_URL: `file:${resolve(dataDir, 'smoke.db')}`,
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  server.stderr.on('data', (d) => process.stderr.write(`[srv] ${d}`));

  const results = [];
  const record = (name, ok, detail = '') => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    if (!(await waitForServer())) {
      record('el servidor inicia', false);
      return 1;
    }
    record('el servidor inicia', true);

    let html = await (await fetch(`${base}/install`)).text();
    record('el paso de requisitos carga', html.includes('Comprobación del sistema'));

    let res = await post('/install');
    record(
      'avanza al paso de idioma',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/language'),
    );

    res = await post('/install/language', { language: 'es' });
    record(
      'guarda el idioma',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/database'),
    );

    res = await post('/install/database', { provider: 'sqlite', path: './data/smoke.db' });
    record(
      'guarda la base de datos',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/account'),
    );

    res = await post('/install/account', {
      email: 'admin@betterbot.local',
      username: 'admin',
      password: 'Girasol#2026Verde',
      passwordConfirm: 'Girasol#2026Verde',
    });
    record(
      'guarda el administrador',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/instance'),
    );

    res = await post('/install/instance', {
      name: 'BetterBot',
      url: base,
      timezone: 'Europe/Madrid',
      mode: 'lite',
      storage: 'local',
    });
    record(
      'guarda la instancia',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/integrations'),
    );

    res = await post('/install/integrations');
    record(
      'omite las integraciones',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/bot'),
    );

    res = await post('/install/bot');
    record(
      'omite el bot',
      res.status === 303 && (res.headers.get('location') ?? '').includes('/install/summary'),
    );

    res = await post('/install/summary');
    record(
      'ejecuta la instalación',
      res.status === 303,
      `status=${res.status} location=${res.headers.get('location') ?? ''}`,
    );

    record('crea install.lock', existsSync(resolve(dataDir, 'install.lock')));
    record('crea la base de datos', existsSync(resolve(dataDir, 'smoke.db')));
    record('escribe el archivo .env', existsSync(envFile));

    // Con la instancia instalada, el asistente y la antigua ruta del aviso llevan al login.
    const lockedRoutes = [];
    for (const path of ['/install', '/install/locked']) {
      const direct = await fetch(`${base}${path}`, { redirect: 'manual' });
      const followed = await fetch(`${base}${path}`);
      lockedRoutes.push({
        path,
        ok:
          (direct.status === 307 || direct.status === 303) &&
          new URL(direct.headers.get('location') ?? '', base).pathname === '/login' &&
          followed.status === 200 &&
          new URL(followed.url).pathname === '/login',
        detail: `${path}: ${direct.status} -> ${direct.headers.get('location') ?? ''}`,
      });
    }
    record(
      'el instalador queda bloqueado y redirige al login',
      lockedRoutes.every((route) => route.ok),
      lockedRoutes.map((route) => route.detail).join(', '),
    );

    html = await (await fetch(`${base}/login`)).text();
    const loginAction = extractActionId(html);
    const loginForm = new FormData();
    loginForm.set(`$ACTION_ID_${loginAction}`, '');
    loginForm.set('email', 'admin@betterbot.local');
    loginForm.set('password', 'Girasol#2026Verde');

    res = await fetch(`${base}/login`, {
      method: 'POST',
      body: loginForm,
      redirect: 'manual',
      headers: { origin: base, host: `localhost:${port}` },
    });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
    record('inicia sesión', res.status === 303 && cookie.startsWith('bb_session='));

    res = await fetch(`${base}/dashboard`, {
      headers: { cookie },
      redirect: 'manual',
    });
    const dashboardHtml = res.status === 200 ? await res.text() : '';
    record(
      'accede al panel',
      res.status === 200 && dashboardHtml.includes('Bots conectados'),
      `status=${res.status}`,
    );

    res = await fetch(`${base}/dashboard`, { redirect: 'manual' });
    record(
      'protege el panel sin sesión',
      res.status === 307 || res.status === 303,
      `status=${res.status}`,
    );

    res = await fetch(`${base}/dashboard/bots/new`, { headers: { cookie }, redirect: 'manual' });
    const newBotHtml = res.status === 200 ? await res.text() : '';
    record(
      'carga el formulario de alta de bot',
      res.status === 200 && newBotHtml.includes('Añadir bot'),
      `status=${res.status}`,
    );

    res = await fetch(`${base}/dashboard/bot-inexistente`, {
      headers: { cookie },
      redirect: 'manual',
    });
    record('devuelve 404 para un bot inexistente', res.status === 404, `status=${res.status}`);

    const badForm = new FormData();
    badForm.set(`$ACTION_ID_${loginAction}`, '');
    badForm.set('email', 'admin@betterbot.local');
    badForm.set('password', 'ClaveIncorrecta#2026');

    res = await fetch(`${base}/login`, {
      method: 'POST',
      body: badForm,
      redirect: 'manual',
      headers: { origin: base, host: `localhost:${port}` },
    });
    record(
      'rechaza credenciales inválidas',
      (res.headers.get('location') ?? '').includes('error=invalid'),
      res.headers.get('location') ?? '',
    );
  } finally {
    server.kill();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} comprobaciones correctas`);
  return failed.length === 0 ? 0 : 1;
}

process.exit(await main());
