/**
 * Construye la URL del avatar de un bot a partir del usuario de Discord. Los
 * avatares animados (`a_`) se sirven como GIF y el resto como PNG.
 */
export function buildBotAvatarUrl(user: { id: string; avatar?: string | null }): string | null {
  const avatar = user.avatar;
  if (!avatar) {
    return null;
  }

  const extension = avatar.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/avatars/${user.id}/${avatar}.${extension}?size=128`;
}
