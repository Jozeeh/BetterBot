import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prisma, resetPrismaClient } from '@betterbot/db/client';
import { resolveFromRoot, workspaceRoot } from '../paths';
import { isInstalled, lockInstall, readInstallState, type InstallState } from './state';
import { hashPassword } from '../auth/password';
import { encryptSecret } from '../crypto/secrets';

export interface InstallResult {
  ok: boolean;
  message: string;
  warnings: string[];
}

function generateKey(): string {
  return randomBytes(32).toString('base64');
}

const ENV_FILE = resolve(workspaceRoot(), '.env');

/**
 * Las claves gestionadas por la plataforma de despliegue tienen prioridad sobre
 * el archivo generado. En Docker el sistema de archivos es efímero, así que una
 * APP_KEY escrita en .env se perdería en el siguiente despliegue y dejaría
 * ilegibles los secretos ya cifrados.
 */
function platformSetting(key: string, fallback: string): string {
  const value = process.env[key];
  return value && value.trim() ? value : fallback;
}

function buildEnvFile(state: InstallState, appKey: string): string {
  const lines = [
    '# Archivo generado durante la instalación.',
    'NODE_ENV=production',
    `APP_URL=${platformSetting('APP_URL', state.instance?.url ?? 'http://localhost:3000')}`,
    `APP_KEY=${appKey}`,
    `DATABASE_PROVIDER=${platformSetting(
      'DATABASE_PROVIDER',
      state.database?.provider ?? 'postgresql',
    )}`,
    `DATABASE_URL=${platformSetting('DATABASE_URL', state.database?.url ?? '')}`,
    `DATA_DIR=${platformSetting('DATA_DIR', './data')}`,
    `STORAGE_DIR=${platformSetting('STORAGE_DIR', './storage')}`,
    `INSTANCE_MODE=${state.instance?.mode ?? 'lite'}`,
    `TZ=${platformSetting('TZ', state.instance?.timezone ?? 'UTC')}`,
  ];

  if (state.instance?.mode === 'scale') {
    lines.push('REDIS_URL=redis://localhost:6379');
  }

  return `${lines.join('\n')}\n`;
}

async function applySchema(
  databaseUrl: string,
  provider: 'postgresql' | 'mysql' | 'sqlite',
): Promise<void> {
  const { provisionDatabase } = await import('./provision');

  // Si la plataforma ya define la conexión, se usa esa: es la que el proceso
  // tiene disponible y la misma que quedará en el archivo de entorno.
  const url = platformSetting('DATABASE_URL', databaseUrl);
  const result = await provisionDatabase({ provider, url });

  if (result.code !== 0) {
    throw new Error(
      `No se pudo crear el esquema (código ${result.code}): ${result.stderr || result.stdout || 'sin salida'}`,
    );
  }
}

/**
 * Devuelve la clave de cifrado que debe usar la instancia. Prioriza la variable
 * de entorno (gestionada por la plataforma) y, si no existe, recupera la que ya
 * estuviera escrita en el archivo de entorno para no invalidar secretos previos.
 */
async function resolveAppKey(): Promise<string> {
  const fromEnv = process.env.APP_KEY;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv;
  }

  if (existsSync(ENV_FILE)) {
    const { readFile } = await import('node:fs/promises');
    const content = await readFile(ENV_FILE, 'utf8');
    const match = content.match(/^APP_KEY=(.+)$/m);
    const existing = match?.[1]?.trim();
    if (existing) {
      return existing;
    }
  }

  return generateKey();
}

export async function runInstallation(): Promise<InstallResult> {
  const warnings: string[] = [];

  // El estado del asistente se conserva tras instalar: sin esta comprobación
  // cualquiera podría volver a ejecutar la instalación sobre una instancia activa.
  if (await isInstalled()) {
    return { ok: false, message: 'La instancia ya está instalada', warnings };
  }

  const state = await readInstallState();

  if (!state) {
    return { ok: false, message: 'No hay un proceso de instalación en curso', warnings };
  }
  if (!state.database || !state.account || !state.instance) {
    return { ok: false, message: 'Faltan datos obligatorios de la instalación', warnings };
  }
  if (!state.passwordHash) {
    return { ok: false, message: 'Falta la contraseña del administrador', warnings };
  }

  // La clave de cifrado debe sobrevivir a los despliegues: se reutiliza la que
  // ya exista en el entorno o en el archivo anterior antes de crear una nueva.
  const appKey = await resolveAppKey();
  const envContent = buildEnvFile(state, appKey);
  await writeFile(ENV_FILE, envContent, 'utf8');

  // El archivo acaba de escribirse: se recarga la configuración y se descarta el
  // cliente anterior para que las siguientes consultas usen la base definitiva.
  await resetPrismaClient();

  await applySchema(
    state.database.url,
    platformSetting('DATABASE_PROVIDER', state.database.provider) as
      | 'postgresql'
      | 'mysql'
      | 'sqlite',
  );

  const user = await prisma.user.create({
    data: {
      email: state.account.email,
      username: state.account.username,
      passwordHash: state.passwordHash,
      isInstanceAdmin: true,
      locale: state.language ?? 'es',
      totpEnabled: false,
    },
  });

  const settings = [
    { key: 'instance.name', value: state.instance.name },
    { key: 'instance.url', value: state.instance.url },
    { key: 'instance.timezone', value: state.instance.timezone },
    { key: 'instance.mode', value: state.instance.mode },
    { key: 'instance.storage', value: state.instance.storage ?? 'local' },
    { key: 'instance.installedAt', value: new Date().toISOString() },
  ];

  for (const setting of settings) {
    await prisma.instanceSetting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: setting,
    });
  }

  const secrets = state.pendingSecrets ?? {};

  if (secrets.twitchClientId) {
    await prisma.integrationCredential.create({
      data: {
        service: 'twitch',
        secretEnc: encryptSecret(
          JSON.stringify({
            clientId: secrets.twitchClientId,
            clientSecret: secrets.twitchClientSecret ?? '',
          }),
          appKey,
        ),
      },
    });
  }

  if (secrets.youtubeApiKey) {
    await prisma.integrationCredential.create({
      data: {
        service: 'youtube',
        secretEnc: encryptSecret(JSON.stringify({ apiKey: secrets.youtubeApiKey }), appKey),
      },
    });
  }

  if (state.bot && secrets.botToken) {
    await prisma.bot.create({
      data: {
        ownerId: user.id,
        name: state.bot.name,
        discordAppId: state.bot.appId,
        tokenEnc: encryptSecret(secrets.botToken, appKey),
        publicKey: secrets.botPublicKey ?? null,
        clientSecretEnc: secrets.botClientSecret
          ? encryptSecret(secrets.botClientSecret, appKey)
          : null,
        status: 'pending',
      },
    });
  } else if (!state.bot) {
    warnings.push('No se configuró ningún bot durante la instalación.');
  }

  await lockInstall();

  return { ok: true, message: 'Instalación completada', warnings };
}

export async function createAdminPasswordHash(password: string): Promise<string> {
  return hashPassword(password);
}
