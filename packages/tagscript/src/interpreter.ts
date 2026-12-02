import { parse, type BlockNode, type TagNode } from './parser';
import {
  createContext,
  DEFAULT_LIMITS,
  type ExecutionLimits,
  type ExecutionResult,
  type SideEffect,
  type TagContext,
} from './context';

type BlockHandler = (node: BlockNode, context: TagContext, state: ExecutionState) => string;

interface ExecutionState {
  blocks: number;
  sideEffects: SideEffect[];
  limits: ExecutionLimits;
  exceeded: boolean;
}

function randomItem(list: string): string {
  const items = list.includes('~') ? list.split('~') : list.split(',');
  const cleaned = items.map((item) => item.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return '';
  }
  return cleaned[Math.floor(Math.random() * cleaned.length)] ?? '';
}

function toNumber(value: string): number | null {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function ordinal(value: number): string {
  const suffixes: Record<string, string> = {
    '1': 'st',
    '2': 'nd',
    '3': 'rd',
  };
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${value}th`;
  }
  return `${value}${suffixes[String(value % 10)] ?? 'th'}`;
}

const handlers: Record<string, BlockHandler> = {
  '!': (node, context, state) => evaluateBlock(node, context, state),
  '+': (node, context, state) => evaluateBlock(node, context, state),
  '.': (node, context, state) => evaluateBlock(node, context, state),
  '?': (node, context, state) => evaluateBlock(node, context, state),
  '=': (node, context, state) => evaluateBlock(node, context, state),

  args: (_node, context) => context.args,
  message: (_node, context) => context.message,
  mention: (_node, context) => context.mention || (context.userId ? `<@${context.userId}>` : ''),
  uses: (_node, context) => String(context.uses),
  unix: (_node, context) => String(context.unix),

  user: (node, context) => {
    const option = (node.params[0] ?? '').toLowerCase();
    switch (option) {
      case 'id':
        return context.userId;
      case 'name':
      case 'nick':
        return context.userName;
      case 'mention':
        return context.userId ? `<@${context.userId}>` : '';
      default:
        return context.userName;
    }
  },

  channel: (node, context) => {
    const option = (node.params[0] ?? '').toLowerCase();
    switch (option) {
      case 'id':
        return context.channelId;
      case 'mention':
        return context.channelId ? `<#${context.channelId}>` : '';
      default:
        return context.channelName;
    }
  },

  server: (node, context) => {
    const option = (node.params[0] ?? '').toLowerCase();
    switch (option) {
      case 'id':
        return context.serverId;
      case 'members':
        return String(context.memberCount);
      default:
        return context.serverName;
    }
  },

  upper: (node, context, state) => resolvePayload(node, context, state).toUpperCase(),
  lower: (node, context, state) => resolvePayload(node, context, state).toLowerCase(),
  title: (node, context, state) =>
    resolvePayload(node, context, state).replace(/\b\w/g, (char) => char.toUpperCase()),
  trim: (node, context, state) => resolvePayload(node, context, state).trim(),
  len: (node, context, state) => String(resolvePayload(node, context, state).length),
  reverse: (node, context, state) => [...resolvePayload(node, context, state)].reverse().join(''),
  urlencode: (node, context, state) => encodeURIComponent(resolvePayload(node, context, state)),

  replace: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    const [search, replacement] = node.params;
    if (!search) {
      return payload;
    }
    return payload.split(search).join(replacement ?? '');
  },

  slice: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    const from = toNumber(node.params[0] ?? '');
    const to = toNumber(node.params[1] ?? '');
    if (from === null) {
      return payload;
    }
    return to === null ? payload.slice(from) : payload.slice(from, to);
  },

  random: (node, context, state) => randomItem(resolvePayload(node, context, state)),
  rand: (node, context, state) => randomItem(resolvePayload(node, context, state)),

  math: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    const value = evaluateMath(payload);
    return value === null ? '0' : String(value);
  },

  range: (node) => {
    const from = toNumber(node.params[0] ?? '') ?? 1;
    const to = toNumber(node.params[1] ?? '') ?? 10;
    const step = Math.abs(toNumber(node.params[2] ?? '') ?? 1) || 1;
    const values: number[] = [];
    if (from <= to) {
      for (let current = from; current <= to; current += step) {
        values.push(current);
      }
    } else {
      for (let current = from; current >= to; current -= step) {
        values.push(current);
      }
    }
    return values.join(', ');
  },

  ord: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    const value = toNumber(payload);
    return value === null ? payload : ordinal(value);
  },

  if: (node, context, state) => {
    const condition = resolvePayloadText(node.params[0] ?? '', context, state);
    const [thenBranch, elseBranch] = splitBranches(node);

    if (isTruthy(condition)) {
      return thenBranch ? renderNodes(thenBranch, context, state) : '';
    }
    return elseBranch ? renderNodes(elseBranch, context, state) : '';
  },

  else: () => '',

  and: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    return String(payload.split('|').every((part) => isTruthy(part)));
  },

  or: (node, context, state) => {
    const payload = resolvePayload(node, context, state);
    return String(payload.split('|').some((part) => isTruthy(part)));
  },

  not: (node, context, state) => String(!isTruthy(resolvePayload(node, context, state))),

  color: (node, context, state) => {
    const payload = resolvePayload(node, context, state).trim();
    if (/^#?[0-9a-f]{6}$/i.test(payload)) {
      context.color = payload.startsWith('#') ? payload : `#${payload}`;
    }
    return '';
  },

  delete: (_node, _context, state) => {
    state.sideEffects.push({ type: 'delete' });
    return '';
  },

  react: (node, context, state) => {
    const emoji = resolvePayload(node, context, state).trim();
    if (emoji) {
      state.sideEffects.push({ type: 'react', emoji });
    }
    return '';
  },

  send: (node, context, state) => {
    const content = resolvePayload(node, context, state);
    if (content) {
      state.sideEffects.push({ type: 'send', content });
    }
    return '';
  },

  dm: (node, context, state) => {
    const content = resolvePayload(node, context, state);
    if (content) {
      state.sideEffects.push({ type: 'dm', content });
    }
    return '';
  },

  redirect: (node, context, state) => {
    const target = resolvePayload(node, context, state).trim();
    if (target) {
      state.sideEffects.push({ type: 'redirect', target });
    }
    return '';
  },

  require: (node, context, state) => {
    const condition = resolvePayload(node, context, state).trim();
    if (!isTruthy(condition)) {
      state.sideEffects.push({ type: 'require', condition });
    }
    return '';
  },

  silent: () => '',
  stop: (_node, _context, state) => {
    state.exceeded = true;
    return '';
  },
};

function splitBranches(node: BlockNode): [TagNode[] | null, TagNode[] | null] {
  const index = node.payload.findIndex((child) => child.type === 'block' && child.name === 'else');
  if (index === -1) {
    return [node.payload, null];
  }

  const thenBranch = node.payload.slice(0, index);
  const elseNode = node.payload[index] as BlockNode;
  return [thenBranch, elseNode.payload];
}

export function isTruthy(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return !['', 'false', '0', 'no', 'null', 'undefined'].includes(normalized);
}

function evaluateMath(expression: string): number | null {
  const tokens = expression.match(/\d+(\.\d+)?|[+\-*/%()]/g);
  if (!tokens) {
    return null;
  }

  let position = 0;

  function parseExpression(): number {
    let value = parseTerm();
    while (position < tokens!.length) {
      const token = tokens![position];
      if (token === '+' || token === '-') {
        position += 1;
        const right = parseTerm();
        value = token === '+' ? value + right : value - right;
        continue;
      }
      break;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseFactor();
    while (position < tokens!.length) {
      const token = tokens![position];
      if (token === '*' || token === '/' || token === '%') {
        position += 1;
        const right = parseFactor();
        if (token === '*') value *= right;
        else if (token === '/') value = right === 0 ? 0 : value / right;
        else value = right === 0 ? 0 : value % right;
        continue;
      }
      break;
    }
    return value;
  }

  function parseFactor(): number {
    const token = tokens![position];
    if (token === '(') {
      position += 1;
      const value = parseExpression();
      if (tokens![position] === ')') {
        position += 1;
      }
      return value;
    }
    if (token === '-') {
      position += 1;
      return -parseFactor();
    }
    position += 1;
    return Number(token ?? 0);
  }

  try {
    const result = parseExpression();
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

function resolvePayload(node: BlockNode, context: TagContext, state: ExecutionState): string {
  return renderNodes(node.payload, context, state);
}

function resolvePayloadText(raw: string, context: TagContext, state: ExecutionState): string {
  const { nodes } = parse(raw);
  return renderNodes(nodes, context, state);
}

function renderNodes(nodes: TagNode[], context: TagContext, state: ExecutionState): string {
  let output = '';

  for (const node of nodes) {
    if (state.exceeded) {
      break;
    }

    if (node.type === 'text') {
      output += node.value;
      continue;
    }

    state.blocks += 1;
    if (state.blocks > state.limits.maxBlocks) {
      state.exceeded = true;
      break;
    }

    output += evaluateBlock(node, context, state);

    if (output.length > state.limits.maxOutput) {
      state.exceeded = true;
      output = output.slice(0, state.limits.maxOutput);
      break;
    }
  }

  return output;
}

function evaluateBlock(node: BlockNode, context: TagContext, state: ExecutionState): string {
  const handler = handlers[node.name];
  if (!handler) {
    return '';
  }
  return handler(node, context, state);
}

/**
 * Ejecuta un tag completo con un contexto dados. El resultado incluye la salida
 * de texto y los efectos secundarios solicitados por el tag.
 */
export function runTag(
  source: string,
  context: TagContext = createContext(),
  limits: Partial<ExecutionLimits> = {},
): ExecutionResult {
  const { nodes } = parse(source);
  const state: ExecutionState = {
    blocks: 0,
    sideEffects: [],
    limits: { ...DEFAULT_LIMITS, ...limits },
    exceeded: false,
  };

  const output = renderNodes(nodes, context, state);

  return {
    output: output.slice(0, state.limits.maxOutput),
    sideEffects: state.sideEffects,
    exceeded: state.exceeded,
  };
}

export { handlers as blockHandlers };
