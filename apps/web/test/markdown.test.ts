import { describe, expect, it } from 'vitest';
import {
  isSafeUrl,
  parseInline,
  parseMarkdown,
  type InlineNode,
  type MarkdownBlock,
} from '../src/lib/update/markdown';

function textOf(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
        case 'code':
          return node.value;
        case 'strong':
        case 'emphasis':
        case 'link':
          return textOf(node.children);
      }
    })
    .join('');
}

function blockText(block: MarkdownBlock | undefined): string {
  if (!block) {
    return '';
  }
  switch (block.type) {
    case 'heading':
    case 'paragraph':
    case 'blockquote':
      return textOf(block.children);
    case 'list':
      return block.items.map((item) => textOf(item)).join(' ');
    case 'code':
      return block.value;
    case 'hr':
      return '';
  }
}

describe('parser de Markdown para notas de release', () => {
  it('reconoce encabezados de nivel 1 a 6', () => {
    const blocks = parseMarkdown('# Uno\n\n## Dos\n\n###### Seis');
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 1 });
    expect(blocks[1]).toMatchObject({ type: 'heading', level: 2 });
    expect(blocks[2]).toMatchObject({ type: 'heading', level: 6 });
    expect(blockText(blocks[1])).toBe('Dos');
  });

  it('reconoce listas ordenadas y no ordenadas', () => {
    const unordered = parseMarkdown('- Uno\n- **Dos**\n* Tres');
    expect(unordered).toHaveLength(1);
    expect(unordered[0]).toMatchObject({ type: 'list', ordered: false });
    if (unordered[0]?.type === 'list') {
      expect(unordered[0].items).toHaveLength(3);
      expect(textOf(unordered[0].items[0] ?? [])).toBe('Uno');
      expect(unordered[0].items[1]?.[0]).toMatchObject({ type: 'strong' });
    }

    const ordered = parseMarkdown('1. Primero\n2. Segundo');
    expect(ordered[0]).toMatchObject({ type: 'list', ordered: true });
    if (ordered[0]?.type === 'list') {
      expect(ordered[0].items).toHaveLength(2);
    }
  });

  it('procesa negrita, cursiva y código inline', () => {
    const inline = parseInline('Hola **mundo** *cruel* `código`');
    expect(inline).toEqual([
      { type: 'text', value: 'Hola ' },
      { type: 'strong', children: [{ type: 'text', value: 'mundo' }] },
      { type: 'text', value: ' ' },
      { type: 'emphasis', children: [{ type: 'text', value: 'cruel' }] },
      { type: 'text', value: ' ' },
      { type: 'code', value: 'código' },
    ]);
  });

  it('convierte enlaces http y https válidos', () => {
    const blocks = parseMarkdown('Ver [la release](https://github.com/Jozeeh/BetterBot/releases)');
    expect(blocks[0]).toMatchObject({ type: 'paragraph' });
    if (blocks[0]?.type === 'paragraph') {
      expect(blocks[0].children).toHaveLength(2);
      expect(blocks[0].children[1]).toMatchObject({
        type: 'link',
        href: 'https://github.com/Jozeeh/BetterBot/releases',
      });
    }
  });

  it('rechaza enlaces con esquemas no permitidos y los deja como texto', () => {
    const blocks = parseMarkdown('[peligro](javascript:alert(1)) y [datos](data:text/html,hola)');
    expect(blocks[0]).toMatchObject({ type: 'paragraph' });
    if (blocks[0]?.type === 'paragraph') {
      expect(blocks[0].children.every((node) => node.type === 'text')).toBe(true);
      expect(blockText(blocks[0])).toContain('javascript:alert(1)');
    }
    expect(JSON.stringify(blocks)).not.toContain('"type":"link"');
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,hola')).toBe(false);
    expect(isSafeUrl('https://example.com')).toBe(true);
  });

  it('convierte URLs sueltas en enlaces y respeta la puntuación final', () => {
    const inline = parseInline('Mira https://example.com/nota.');
    expect(inline).toEqual([
      { type: 'text', value: 'Mira ' },
      {
        type: 'link',
        href: 'https://example.com/nota',
        children: [{ type: 'text', value: 'https://example.com/nota' }],
      },
      { type: 'text', value: '.' },
    ]);
  });

  it('extrae bloques de código con lenguaje opcional', () => {
    const blocks = parseMarkdown('```bash\npnpm install\npnpm build\n```');
    expect(blocks).toEqual([
      {
        type: 'code',
        language: 'bash',
        value: 'pnpm install\npnpm build',
      },
    ]);

    const plain = parseMarkdown('```\nsin lenguaje\n```');
    expect(plain[0]).toMatchObject({ type: 'code', language: null });
  });

  it('une un párrafo multilínea en un solo bloque', () => {
    const blocks = parseMarkdown('Primera línea\nsegunda línea\n\nOtro párrafo');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ type: 'paragraph' });
    expect(blockText(blocks[0])).toBe('Primera línea segunda línea');
  });

  it('soporta citas y separadores', () => {
    const blocks = parseMarkdown('> Nota importante\n\n---');
    expect(blocks[0]).toMatchObject({ type: 'blockquote' });
    expect(blocks[1]).toEqual({ type: 'hr' });
  });

  it('parsea el formato de las notas de release de GitHub', () => {
    const notes = [
      "## What's Changed",
      '* feat: actualización desde el panel by @Jozeeh in https://github.com/Jozeeh/BetterBot/pull/6',
      '* fix: evita recargar en bucle by @Jozeeh in https://github.com/Jozeeh/BetterBot/pull/5',
      '',
      '**Full Changelog**: https://github.com/Jozeeh/BetterBot/commits/v1.0.0',
    ].join('\n');

    const blocks = parseMarkdown(notes);

    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 2 });
    expect(blocks[1]).toMatchObject({ type: 'list', ordered: false });
    if (blocks[1]?.type === 'list') {
      expect(blocks[1].items).toHaveLength(2);
    }

    const serialized = JSON.stringify(blocks);
    expect(serialized).toContain('"href":"https://github.com/Jozeeh/BetterBot/pull/6"');
    expect(serialized).toContain(
      '"type":"strong","children":[{"type":"text","value":"Full Changelog"}]',
    );
  });
});
