import { describe, expect, it } from 'vitest';
import {
  buildEmbedMessagePayload,
  canSendEmbeds,
  computeChannelPermissions,
  extractMessageEmbed,
  isOwnMessage,
  isSnowflake,
  listSendableChannels,
  messageUrl,
  parseMessageReference,
  PermissionBits,
  toDiscordEmbed,
  type ApiChannel,
  type PermissionContext,
} from '../src/index';

const GUILD = '100000000000000001';
const BOT = '200000000000000002';
const ROLE = '300000000000000003';
const CHANNEL = '400000000000000004';
const MESSAGE = '500000000000000005';

const SEND = PermissionBits.ViewChannel | PermissionBits.SendMessages | PermissionBits.EmbedLinks;

function context(overrides: Partial<PermissionContext> = {}): PermissionContext {
  return {
    guildId: GUILD,
    ownerId: '999999999999999999',
    roles: [
      { id: GUILD, permissions: SEND.toString() },
      { id: ROLE, permissions: '0' },
    ],
    member: { userId: BOT, roles: [ROLE] },
    ...overrides,
  };
}

describe('identificadores de mensaje', () => {
  it('acepta solo identificadores numéricos de Discord', () => {
    expect(isSnowflake(MESSAGE)).toBe(true);
    expect(isSnowflake('1234')).toBe(false);
    expect(isSnowflake('abc000000000000000')).toBe(false);
    expect(isSnowflake('draft-1733150000000')).toBe(false);
    expect(isSnowflake('')).toBe(false);
  });

  it('interpreta el ID, el par canal-mensaje y el enlace', () => {
    expect(parseMessageReference(` ${MESSAGE} `)).toEqual({
      messageId: MESSAGE,
      channelId: null,
      guildId: null,
    });
    expect(parseMessageReference(`${CHANNEL}-${MESSAGE}`)).toEqual({
      messageId: MESSAGE,
      channelId: CHANNEL,
      guildId: null,
    });
    expect(
      parseMessageReference(`https://discord.com/channels/${GUILD}/${CHANNEL}/${MESSAGE}`),
    ).toEqual({ messageId: MESSAGE, channelId: CHANNEL, guildId: GUILD });
    expect(
      parseMessageReference(`https://canary.discord.com/channels/${GUILD}/${CHANNEL}/${MESSAGE}`),
    ).toEqual({ messageId: MESSAGE, channelId: CHANNEL, guildId: GUILD });
  });

  it('rechaza referencias que no son de un mensaje', () => {
    expect(parseMessageReference('hola')).toBeNull();
    expect(parseMessageReference('12345')).toBeNull();
    expect(
      parseMessageReference(`https://example.com/channels/${GUILD}/${CHANNEL}/${MESSAGE}`),
    ).toBeNull();
  });

  it('construye el enlace al mensaje', () => {
    expect(messageUrl(GUILD, CHANNEL, MESSAGE)).toBe(
      `https://discord.com/channels/${GUILD}/${CHANNEL}/${MESSAGE}`,
    );
  });
});

describe('permisos en canales', () => {
  it('usa los permisos base cuando no hay excepciones', () => {
    expect(canSendEmbeds(computeChannelPermissions({}, context()))).toBe(true);
  });

  it('aplica la denegación a @everyone', () => {
    const permissions = computeChannelPermissions(
      {
        permission_overwrites: [
          { id: GUILD, type: 0, allow: '0', deny: PermissionBits.SendMessages.toString() },
        ],
      },
      context(),
    );
    expect(canSendEmbeds(permissions)).toBe(false);
  });

  it('un rol del bot puede volver a permitir lo que @everyone deniega', () => {
    const permissions = computeChannelPermissions(
      {
        permission_overwrites: [
          { id: GUILD, type: 0, allow: '0', deny: SEND.toString() },
          { id: ROLE, type: 0, allow: SEND.toString(), deny: '0' },
        ],
      },
      context(),
    );
    expect(canSendEmbeds(permissions)).toBe(true);
  });

  it('la excepción del propio miembro prevalece sobre la de sus roles', () => {
    const permissions = computeChannelPermissions(
      {
        permission_overwrites: [
          { id: ROLE, type: 0, allow: SEND.toString(), deny: '0' },
          { id: BOT, type: 1, allow: '0', deny: PermissionBits.EmbedLinks.toString() },
        ],
      },
      context(),
    );
    expect(canSendEmbeds(permissions)).toBe(false);
  });

  it('el administrador ignora las excepciones', () => {
    const permissions = computeChannelPermissions(
      { permission_overwrites: [{ id: GUILD, type: 0, allow: '0', deny: SEND.toString() }] },
      context({
        roles: [
          { id: GUILD, permissions: '0' },
          { id: ROLE, permissions: (1n << 3n).toString() },
        ],
      }),
    );
    expect(canSendEmbeds(permissions)).toBe(true);
  });
});

describe('lista de canales', () => {
  const channels: ApiChannel[] = [
    { id: '400000000000000010', type: 4, name: 'Comunidad', position: 1 },
    { id: '400000000000000011', type: 4, name: 'Info', position: 0 },
    {
      id: '400000000000000012',
      type: 0,
      name: 'general',
      position: 0,
      parent_id: '400000000000000010',
    },
    {
      id: '400000000000000013',
      type: 5,
      name: 'anuncios',
      position: 0,
      parent_id: '400000000000000011',
    },
    {
      id: '400000000000000014',
      type: 0,
      name: 'reglas',
      position: 1,
      parent_id: '400000000000000011',
    },
    { id: '400000000000000015', type: 0, name: 'suelto', position: 5 },
    { id: '400000000000000016', type: 2, name: 'Voz', position: 0 },
    { id: '400000000000000017', type: 15, name: 'foro', position: 2 },
    {
      id: '400000000000000018',
      type: 0,
      name: 'privado',
      position: 2,
      parent_id: '400000000000000010',
      permission_overwrites: [{ id: GUILD, type: 0, allow: '0', deny: SEND.toString() }],
    },
  ];

  it('descarta categorías, voz y foros, y ordena como Discord', () => {
    const list = listSendableChannels(channels, null);
    expect(list.map((channel) => channel.name)).toEqual([
      'suelto',
      'anuncios',
      'reglas',
      'general',
      'privado',
    ]);
    expect(list[1]).toEqual({
      id: '400000000000000013',
      name: 'anuncios',
      type: 5,
      category: 'Info',
      categoryId: '400000000000000011',
    });
    expect(list[0]?.category).toBeNull();
  });

  it('oculta los canales en los que el bot no puede escribir', () => {
    const list = listSendableChannels(channels, context());
    expect(list.map((channel) => channel.name)).not.toContain('privado');
    expect(list).toHaveLength(4);
  });
});

describe('mensajes del bot', () => {
  it('reconoce los mensajes propios y descarta los de webhooks', () => {
    expect(isOwnMessage({ id: MESSAGE, channel_id: CHANNEL, author: { id: BOT } }, BOT)).toBe(true);
    expect(
      isOwnMessage({ id: MESSAGE, channel_id: CHANNEL, author: { id: '1'.repeat(18) } }, BOT),
    ).toBe(false);
    expect(
      isOwnMessage(
        { id: MESSAGE, channel_id: CHANNEL, author: { id: BOT }, webhook_id: '1'.repeat(18) },
        BOT,
      ),
    ).toBe(false);
  });

  it('extrae el embed enriquecido y lo convierte en borrador', () => {
    const result = extractMessageEmbed({
      id: MESSAGE,
      channel_id: CHANNEL,
      embeds: [
        {
          type: 'rich',
          title: 'Normas',
          description: 'Sé amable',
          color: 0x5865f2,
          fields: [{ name: 'Uno', value: 'Respeta', inline: true }],
          footer: { text: 'Equipo' },
          image: { url: 'https://ejemplo.com/a.png', width: 10, height: 10 },
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.title).toBe('Normas');
    expect(result.draft.color).toBe('#5865f2');
    expect(result.draft.image).toBe('https://ejemplo.com/a.png');
    expect(toDiscordEmbed(result.draft)).toEqual({
      title: 'Normas',
      description: 'Sé amable',
      color: 0x5865f2,
      footer: { text: 'Equipo' },
      image: { url: 'https://ejemplo.com/a.png' },
      fields: [{ name: 'Uno', value: 'Respeta', inline: true }],
    });
  });

  it('ignora las vistas previas de enlaces', () => {
    const result = extractMessageEmbed({
      id: MESSAGE,
      channel_id: CHANNEL,
      embeds: [{ type: 'link', title: 'Página', url: 'https://ejemplo.com' }],
    });
    expect(result).toEqual({ ok: false, error: 'El mensaje no contiene ningún embed' });
  });

  it('avisa cuando el mensaje no tiene embeds', () => {
    expect(extractMessageEmbed({ id: MESSAGE, channel_id: CHANNEL, embeds: [] }).ok).toBe(false);
    expect(extractMessageEmbed({ id: MESSAGE, channel_id: CHANNEL }).ok).toBe(false);
  });

  it('construye el cuerpo del mensaje sin menciones', () => {
    expect(buildEmbedMessagePayload({ title: 'Hola' })).toEqual({
      embeds: [{ title: 'Hola' }],
      allowed_mentions: { parse: [] },
    });
  });
});
