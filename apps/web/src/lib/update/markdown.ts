export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'emphasis'; children: InlineNode[] }
  | { type: 'link'; href: string; children: InlineNode[] };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'code'; language: string | null; value: string }
  | { type: 'blockquote'; children: InlineNode[] }
  | { type: 'hr' };

/** Solo se permiten enlaces con esquema http o https. */
export function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function stripTrailingUrl(url: string): string {
  let result = url;
  while (result.length > 0) {
    const last = result[result.length - 1];
    if (last === undefined) {
      break;
    }
    if ('.,;:!?'.includes(last)) {
      result = result.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const open = (result.match(/\(/g) ?? []).length;
      const close = (result.match(/\)/g) ?? []).length;
      if (close > open) {
        result = result.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return result;
}

function mergeTextNodes(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];
  for (const node of nodes) {
    const previous = merged[merged.length - 1];
    if (node.type === 'text' && previous?.type === 'text') {
      merged[merged.length - 1] = { type: 'text', value: previous.value + node.value };
    } else {
      merged.push(node);
    }
  }
  return merged;
}

/** Convierte el texto de un bloque en nodos inline (código, énfasis y enlaces). */
export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buffer = '';
  let index = 0;

  const flush = () => {
    if (buffer.length > 0) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (index < text.length) {
    const char = text[index] ?? '';

    if (char === '`') {
      const end = text.indexOf('`', index + 1);
      if (end > index + 1) {
        flush();
        nodes.push({ type: 'code', value: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    if (char === '[') {
      const labelEnd = text.indexOf('](', index + 1);
      if (labelEnd !== -1) {
        const urlEnd = text.indexOf(')', labelEnd + 2);
        if (urlEnd !== -1) {
          const label = text.slice(index + 1, labelEnd);
          const url = text.slice(labelEnd + 2, urlEnd).trim();
          if (label.length > 0 && url.length > 0) {
            flush();
            if (isSafeUrl(url)) {
              nodes.push({ type: 'link', href: url, children: parseInline(label) });
            } else {
              // Un enlace con esquema no permitido se conserva como texto plano.
              nodes.push({ type: 'text', value: text.slice(index, urlEnd + 1) });
            }
            index = urlEnd + 1;
            continue;
          }
        }
      }
    }

    if (char === 'h' && (text.startsWith('http://', index) || text.startsWith('https://', index))) {
      const match = /^https?:\/\/[^\s<>]+/.exec(text.slice(index));
      if (match) {
        const url = stripTrailingUrl(match[0]);
        if (url.length > 'https://'.length) {
          flush();
          nodes.push({ type: 'link', href: url, children: [{ type: 'text', value: url }] });
          index += url.length;
          continue;
        }
      }
    }

    if ((char === '*' || char === '_') && text[index + 1] === char) {
      const marker = char + char;
      const end = text.indexOf(marker, index + 2);
      if (end > index + 2) {
        flush();
        nodes.push({ type: 'strong', children: parseInline(text.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    if (char === '*' || char === '_') {
      const previous = text[index - 1] ?? '';
      const next = text[index + 1] ?? '';
      const insideWord = char === '_' && /[A-Za-z0-9]/.test(previous) && /[A-Za-z0-9]/.test(next);
      const end = text.indexOf(char, index + 1);
      if (!insideWord && end > index + 1 && next !== ' ' && next !== char) {
        const content = text.slice(index + 1, end);
        if (content.length > 0 && !content.startsWith(' ')) {
          flush();
          nodes.push({ type: 'emphasis', children: parseInline(content) });
          index = end + 1;
          continue;
        }
      }
    }

    buffer += char;
    index += 1;
  }

  flush();
  return mergeTextNodes(nodes);
}

const fencePattern = /^\s*```\s*([\w+-]*)\s*$/;
const headingPattern = /^(#{1,6})\s+(.+?)\s*$/;
const hrPattern = /^([-*_])(?:\s*\1){2,}$/;
const blockquotePattern = /^\s*>\s?/;
const unorderedItemPattern = /^\s*[-*+]\s+(.*)$/;
const orderedItemPattern = /^\s*\d+[.)]\s+(.*)$/;

function isBlockStart(line: string): boolean {
  const trimmed = line.trim();
  return (
    fencePattern.test(line) ||
    headingPattern.test(line) ||
    hrPattern.test(trimmed) ||
    blockquotePattern.test(line) ||
    unorderedItemPattern.test(line) ||
    orderedItemPattern.test(line)
  );
}

/** Parser puro de Markdown con los bloques que usan las notas de release de GitHub. */
export function parseMarkdown(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = fencePattern.exec(line);
    if (fence) {
      const language = fence[1]?.trim() || null;
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !fencePattern.test(lines[index] ?? '')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      blocks.push({ type: 'code', language, value: codeLines.join('\n') });
      continue;
    }

    const heading = headingPattern.exec(line);
    if (heading) {
      const level = Math.min(6, heading[1]?.length ?? 1) as 1 | 2 | 3 | 4 | 5 | 6;
      const title = (heading[2] ?? '').replace(/\s+#+\s*$/, '').trim();
      blocks.push({ type: 'heading', level, children: parseInline(title) });
      index += 1;
      continue;
    }

    if (hrPattern.test(line.trim())) {
      blocks.push({ type: 'hr' });
      index += 1;
      continue;
    }

    if (blockquotePattern.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && blockquotePattern.test(lines[index] ?? '')) {
        quoteLines.push((lines[index] ?? '').replace(blockquotePattern, ''));
        index += 1;
      }
      blocks.push({
        type: 'blockquote',
        children: parseInline(quoteLines.join(' ').trim()),
      });
      continue;
    }

    const unordered = unorderedItemPattern.test(line);
    const ordered = !unordered && orderedItemPattern.test(line);
    if (unordered || ordered) {
      const pattern = unordered ? unorderedItemPattern : orderedItemPattern;
      const rawItems: string[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? '';
        if (!current.trim()) {
          break;
        }
        const match = pattern.exec(current);
        if (match) {
          rawItems.push((match[1] ?? '').trim());
          index += 1;
          continue;
        }
        if (rawItems.length > 0 && /^\s+/.test(current) && !isBlockStart(current)) {
          rawItems[rawItems.length - 1] =
            `${rawItems[rawItems.length - 1] ?? ''} ${current.trim()}`;
          index += 1;
          continue;
        }
        break;
      }
      blocks.push({
        type: 'list',
        ordered,
        items: rawItems.map((item) => parseInline(item)),
      });
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? '';
      if (!current.trim()) {
        break;
      }
      if (paragraphLines.length > 0 && isBlockStart(current)) {
        break;
      }
      paragraphLines.push(current.trim());
      index += 1;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInline(paragraphLines.join(' ')),
    });
  }

  return blocks;
}
