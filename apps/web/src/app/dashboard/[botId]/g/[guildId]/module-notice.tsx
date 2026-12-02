import Link from 'next/link';
import { Alert } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { isAlwaysEnabled } from '@betterbot/db/modules';

/**
 * Aviso que muestran las páginas de configuración cuando su módulo está
 * desactivado en el servidor. La configuración puede editarse igualmente.
 */
export async function ModuleNotice({
  botId,
  guildDiscordId,
  guildRecordId,
  module,
}: {
  botId: string;
  guildDiscordId: string;
  guildRecordId: string;
  module: string;
}) {
  if (isAlwaysEnabled(module)) {
    return null;
  }

  const setting = await prisma.moduleSetting.findUnique({
    where: { guildId_module: { guildId: guildRecordId, module } },
    select: { enabled: true },
  });

  if (setting?.enabled) {
    return null;
  }

  return (
    <div className="mb-6">
      <Alert variant="warning">
        Este módulo está desactivado en el servidor: el bot no ejecuta sus comandos ni responde a
        sus eventos. Puedes configurarlo igualmente y{' '}
        <Link
          href={`/dashboard/${botId}/g/${guildDiscordId}/modules`}
          className="font-medium underline"
        >
          activarlo en Módulos
        </Link>
        .
      </Alert>
    </div>
  );
}
