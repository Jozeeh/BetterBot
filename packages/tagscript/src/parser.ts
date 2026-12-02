export type NodeType = 'text' | 'block';

export interface TextNode {
  type: 'text';
  value: string;
}

export interface BlockNode {
  type: 'block';
  /** Nombre del bloque, en minúsculas. */
  name: string;
  /** Parámetros entre paréntesis. */
  params: string[];
  /** Contenido tras los dos puntos. Puede contener bloques anidados. */
  payload: Node[];
}

export type TagNode = TextNode | BlockNode;

export interface ParseIssue {
  message: string;
  position: number;
}

export interface ParseResult {
  nodes: TagNode[];
  issues: ParseIssue[];
}

const MAX_DEPTH = 32;

/**
 * Parser de TagScript. Convierte el texto en un árbol de nodos, respetando el
 * anidamiento de bloques y devolviendo los problemas encontrados en lugar de
 * lanzar una excepción, para que el editor pueda señalarlos.
 */
export function parse(source: string): ParseResult {
  const issues: ParseIssue[] = [];
  let index = 0;

  function parseNodes(depth: number, stopAtBrace: boolean): Node[] {
    const nodes: TagNode[] = [];
    let buffer = '';

    const flush = () => {
      if (buffer.length > 0) {
        nodes.push({ type: 'text', value: buffer });
        buffer = '';
      }
    };

    while (index < source.length) {
      const char = source[index];

      if (char === '\\' && source[index + 1] === '{') {
        buffer += '{';
        index += 2;
        continue;
      }

      if (char === '{') {
        if (depth >= MAX_DEPTH) {
          issues.push({ message: 'Anidamiento demasiado profundo', position: index });
          buffer += char;
          index += 1;
          continue;
        }

        flush();
        const start = index;
        index += 1;

        const nameMatch = /^[a-zA-Z0-9_!+.-]+/.exec(source.slice(index));
        if (!nameMatch) {
          issues.push({ message: 'Bloque sin nombre', position: start });
          buffer += '{';
          continue;
        }

        const name = nameMatch[0].toLowerCase();
        index += nameMatch[0].length;

        const params: string[] = [];
        if (source[index] === '(') {
          const close = findClosing(source, index, '(', ')');
          if (close === -1) {
            issues.push({ message: 'Paréntesis sin cerrar', position: index });
            buffer += source.slice(start);
            index = source.length;
            break;
          }
          const rawParams = source.slice(index + 1, close);
          params.push(...splitParams(rawParams));
          index = close + 1;
        }

        let payload: TagNode[] = [];
        if (source[index] === ':') {
          index += 1;
          const inner = parseNodes(depth + 1, true);
          payload = inner;
          if (source[index] === '}') {
            index += 1;
          } else {
            issues.push({ message: 'Bloque sin cerrar', position: start });
          }
        } else if (source[index] === '}') {
          index += 1;
        } else {
          issues.push({ message: 'Bloque sin cerrar', position: start });
        }

        nodes.push({ type: 'block', name, params, payload });
        continue;
      }

      if (char === '}' && stopAtBrace) {
        flush();
        return nodes;
      }

      buffer += char;
      index += 1;
    }

    flush();
    return nodes;
  }

  const nodes = parseNodes(0, false);
  return { nodes, issues };
}

type Node = TagNode;

function findClosing(source: string, start: number, open: string, close: string): number {
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === open) {
      depth += 1;
    } else if (source[i] === close) {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }
  return -1;
}

function splitParams(raw: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of raw) {
    if (char === '(' || char === '{') {
      depth += 1;
    } else if (char === ')' || char === '}') {
      depth -= 1;
    }

    if (char === '|' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  if (current.trim().length > 0) {
    parts.push(current.trim());
  }

  return parts;
}
