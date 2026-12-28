import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { isValidPublicId, isPubliclyVisible, previewContent, sharePath } from '@betterbot/core';
import { ThemeToggle } from '@/components/theme-toggle';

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
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="border-b border-border-subtle bg-surface-raised px-6 py-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4">
          <span className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-md bg-accent text-sm font-bold text-white">
              BB
            </span>
            <span className="text-sm font-semibold tracking-tight text-text-primary">BetterBot</span>
          </span>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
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
                  className="rounded border border-border-subtle bg-surface-overlay px-2 py-0.5 text-xs text-text-secondary"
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
    </div>
  );
}
