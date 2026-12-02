import type { ReactNode } from 'react';
import { requireBotAccess } from '@/lib/auth/bot-access';

/**
 * Comprueba el acceso al bot una sola vez para todas sus páginas y avisa cuando
 * el rol es de solo lectura. Las acciones de escritura lo comprueban de nuevo en
 * el servidor; este aviso solo explica por qué se rechazarían.
 */
export default async function BotLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ botId: string }>;
}) {
  const { botId } = await params;
  const access = await requireBotAccess(botId);

  return (
    <>
      {!access.canWrite && (
        <div className="mx-auto w-full max-w-5xl px-6 pt-6">
          <p
            role="status"
            className="rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning"
          >
            Tienes acceso de solo lectura a este bot. Puedes consultar su configuración, pero no
            guardar cambios.
          </p>
        </div>
      )}
      {children}
    </>
  );
}
