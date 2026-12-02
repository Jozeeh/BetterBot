import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prisma, resetPrismaClient } from '@betterbot/db/client';
import { resolveFromRoot } from '../paths';
import { lockInstall, readInstallState, type InstallState } from './state';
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

function buildEnvFile(state: InstallState, appKey: string): string {
  const lines = [
    '# Archivo generado durante la instalación.',
    'NODE_ENV=production',
    `APP_URL=${state.instance?.url ?? 'http://localhost:3000'}`,
    `APP_KEY=${appKey}`,
    `DATABASE_PROVIDER=${state.database?.provider ?? 'postgresql'}`,
    `DATABASE_URL=${state.database?.url ?? ''}`,
    `DATA_DIR=./data`,
    `STORAGE_DIR=./storage`,
    `INSTANCE_MODE=${state.instance?.mode ?? 'lite'}`,
    `TZ=${state.instance?.timezone ?? 'UTC'}`,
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
  const result = await provisionDatabase({ provider, url: databaseUrl });

  if (result.code !== 0) {
    throw new Error(
      `No se pudo crear el esquema (código ${result.code}): ${result.stderr || result.stdout || 'sin salida'}`,
    );
  }
}

export async function runInstallation(): Promise<InstallResult> {
  const warnings: string[] = [];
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

  const appKey = generateKey();
  const envContent = buildEnvFile(state, appKey);
  await writeFile(resolveFromRoot('.env'), envContent, 'utf8');

  // El archivo acaba de escribirse: se recarga la configuración y se descarta el
  // cliente anterior para que las siguientes consultas usen la base definitiva.
  await resetPrismaClient();

  await applySchema(state.database.url, state.database.provider);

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
