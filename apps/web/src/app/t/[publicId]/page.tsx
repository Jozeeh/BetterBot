import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { isValidPublicId, isPubliclyVisible, previewContent, sharePath } from '@betterbot/core';

export const dynamic = 'force-dynamic';

interface SharedTag {
  name: string;
  content: string;
  uses: number;
  nsfw: boolean;
  shared: boolean;
  publicId: string | null;
  aliases: Array<{ name: string }>;
  bot: { name: string };
}

async function loadTag(publicId: string): Promise<SharedTag | null> {
  if (!isValidPublicId(publicId)) {
    return null;
  }

  return prisma.tag.findFirst({
    where: { publicId, shared: true },
    select: {
      name: true,
      content: true,
      uses: true,
      nsfw: true,
      shared: true,
      publicId: true,
      aliases: { select: { name: true } },
      bot: { select: { name: true } },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  const tag = await loadTag(publicId);

  if (!tag || !isPubliclyVisible(tag)) {
    return { title: 'Tag no encontrado' };
  }

  const description = previewContent(tag.content);
  const url = sharePath(tag.publicId ?? publicId);

  return {
    title: `${tag.name} · Tag compartido`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: tag.name,
      description,
      url,
    },
  };
}

export default async function SharedTagPage({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const tag = await loadTag(publicId);

  if (!tag || !isPubliclyVisible(tag)) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-text-muted">Tag compartido</p>
        <h1 className="mt-2 font-mono text-2xl font-semibold text-text-primary">{tag.name}</h1>
        <p className="mt-2 text-sm text-text-secondary">
          Publicado desde {tag.bot.name} · {tag.uses} {tag.uses === 1 ? 'uso' : 'usos'}
        </p>
      </header>

      <article className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <pre className="whitespace-pre-wrap break-words font-mono text-sm text-text-primary">
          {tag.content}
        </pre>
      </article>

      {tag.aliases.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-medium text-text-primary">Aliases</h2>
          <div className="flex flex-wrap gap-2">
            {tag.aliases.map((alias) => (
              <code
                key={alias.name}
                className="rounded bg-surface-overlay px-2 py-0.5 text-xs text-text-secondary"
              >
                {alias.name}
              </code>
            ))}
          </div>
        </section>
      )}

      <footer className="mt-10 border-t border-border-subtle pt-4 text-xs text-text-muted">
        <p>
          Para usar este tag en tu servidor, un administrador puede volver a compartirlo o importar
          su contenido manualmente.
        </p>
      </footer>
    </main>
  );
}
