import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../generated/sqlite/index';

const ROOT = resolve(import.meta.dirname, '..');
const DB_FILE = resolve(ROOT, 'test-votes.db');
// En Windows el fichero puede seguir bloqueado unos instantes tras desconectar.
const REMOVE_OPTIONS = { force: true, maxRetries: 10, retryDelay: 200 };
const URL = `file:${DB_FILE.replace(/\\/g, '/')}`;

let client: PrismaClient;
let botId = '';
let guildId = '';

beforeAll(() => {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(`${DB_FILE}${suffix}`, REMOVE_OPTIONS);
  }

  const prismaCli = resolve(ROOT, 'node_modules', 'prisma', 'build', 'index.js');
  const source = resolve(ROOT, 'prisma', 'schema.prisma');
  const tempSchema = resolve(ROOT, 'test-votes.prisma');

  const schema = readFileSync(source, 'utf8').replace(
    /(datasource\s+db\s*\{[^}]*?provider\s*=\s*)"[^"]*"/s,
    '$1"sqlite"',
  );
  writeFileSync(tempSchema, schema, 'utf8');

  execFileSync(
    process.execPath,
    [prismaCli, 'db', 'push', '--skip-generate', '--schema', tempSchema],
    {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL: URL },
      stdio: 'pipe',
    },
  );

  rmSync(tempSchema, { force: true });

  client = new PrismaClient({ datasources: { db: { url: URL } } });
});

afterAll(async () => {
  await client?.$disconnect();
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    if (existsSync(`${DB_FILE}${suffix}`)) {
      rmSync(`${DB_FILE}${suffix}`, REMOVE_OPTIONS);
    }
  }
});

async function setup() {
  const user = await client.user.create({
    data: {
      email: `test-${Date.now()}@example.com`,
      username: `test${Date.now()}`,
      passwordHash: 'x',
    },
  });

  const bot = await client.bot.create({
    data: {
      ownerId: user.id,
      name: 'Bot',
      discordAppId: `app-${Date.now()}`,
      tokenEnc: 'x',
    },
  });

  const guild = await client.guild.create({
    data: { botId: bot.id, discordId: `g-${Date.now()}`, name: 'Guild' },
  });

  botId = bot.id;
  guildId = guild.id;
  return { user, bot, guild };
}

describe('PollVote', () => {
  it('impide que un usuario vote dos veces la misma opción', async () => {
    await setup();

    const poll = await client.poll.create({
      data: {
        botId,
        guildId,
        channelId: 'c1',
        question: '¿Sí o no?',
        multi: true,
        options: { create: [{ label: 'Sí', position: 0 }] },
      },
      include: { options: true },
    });

    const optionId = poll.options[0]!.id;

    await client.pollVote.create({ data: { pollId: poll.id, optionId, userId: 'u1' } });

    await expect(
      client.pollVote.create({ data: { pollId: poll.id, optionId, userId: 'u1' } }),
    ).rejects.toThrow();
  });

  it('permite votar varias opciones en modo múltiple', async () => {
    await setup();

    const poll = await client.poll.create({
      data: {
        botId,
        guildId,
        channelId: 'c2',
        question: 'Elige varias',
        multi: true,
        options: {
          create: [
            { label: 'A', position: 0 },
            { label: 'B', position: 1 },
          ],
        },
      },
      include: { options: true },
    });

    await client.pollVote.create({
      data: { pollId: poll.id, optionId: poll.options[0]!.id, userId: 'u1' },
    });
    await client.pollVote.create({
      data: { pollId: poll.id, optionId: poll.options[1]!.id, userId: 'u1' },
    });

    const votes = await client.pollVote.count({ where: { pollId: poll.id, userId: 'u1' } });
    expect(votes).toBe(2);
  });

  it('borra los votos en cascada al eliminar la encuesta', async () => {
    await setup();

    const poll = await client.poll.create({
      data: {
        botId,
        guildId,
        channelId: 'c3',
        question: 'Temporal',
        options: { create: [{ label: 'A', position: 0 }] },
      },
      include: { options: true },
    });

    await client.pollVote.create({
      data: { pollId: poll.id, optionId: poll.options[0]!.id, userId: 'u1' },
    });

    await client.poll.delete({ where: { id: poll.id } });

    const remaining = await client.pollVote.count({ where: { pollId: poll.id } });
    expect(remaining).toBe(0);
  });
});

describe('SuggestionVote', () => {
  async function createSuggestion() {
    const { bot, guild } = await setup();
    return client.suggestion.create({
      data: {
        botId: bot.id,
        guildId: guild.id,
        number: 1,
        authorId: 'author',
        content: 'Una idea',
      },
    });
  }

  it('impide votar dos veces la misma sugerencia', async () => {
    const suggestion = await createSuggestion();

    await client.suggestionVote.create({
      data: { suggestionId: suggestion.id, userId: 'u1', value: 1 },
    });

    await expect(
      client.suggestionVote.create({
        data: { suggestionId: suggestion.id, userId: 'u1', value: -1 },
      }),
    ).rejects.toThrow();
  });

  it('actualiza el voto existente sin duplicarlo', async () => {
    const suggestion = await createSuggestion();

    await client.suggestionVote.create({
      data: { suggestionId: suggestion.id, userId: 'u1', value: 1 },
    });

    await client.suggestionVote.update({
      where: { suggestionId_userId: { suggestionId: suggestion.id, userId: 'u1' } },
      data: { value: -1 },
    });

    const votes = await client.suggestionVote.findMany({ where: { suggestionId: suggestion.id } });
    expect(votes).toHaveLength(1);
    expect(votes[0]?.value).toBe(-1);
  });

  it('permite a varios usuarios votar la misma sugerencia', async () => {
    const suggestion = await createSuggestion();

    await client.suggestionVote.create({
      data: { suggestionId: suggestion.id, userId: 'u1', value: 1 },
    });
    await client.suggestionVote.create({
      data: { suggestionId: suggestion.id, userId: 'u2', value: 1 },
    });

    const count = await client.suggestionVote.count({ where: { suggestionId: suggestion.id } });
    expect(count).toBe(2);
  });
});
