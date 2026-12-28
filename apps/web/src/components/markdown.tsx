import { Fragment, type ReactNode } from 'react';
import { parseMarkdown, type InlineNode, type MarkdownBlock } from '@/lib/update/markdown';

const headingClasses: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'text-xl font-semibold',
  2: 'text-lg font-semibold',
  3: 'text-base font-semibold',
  4: 'text-sm font-semibold',
  5: 'text-sm font-medium',
  6: 'text-xs font-semibold uppercase tracking-wide text-text-muted',
};

function renderInline(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{node.value}</Fragment>;
      case 'code':
        return (
          <code
            key={key}
            className="rounded bg-surface-overlay px-1 py-0.5 font-mono text-[0.85em] text-text-primary"
          >
            {node.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-text-primary">
            {renderInline(node.children, key)}
          </strong>
        );
      case 'emphasis':
        return (
          <em key={key} className="italic">
            {renderInline(node.children, key)}
          </em>
        );
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noreferrer noopener"
            className="break-words text-accent underline"
          >
            {renderInline(node.children, key)}
          </a>
        );
    }
  });
}

function renderHeading(level: 1 | 2 | 3 | 4 | 5 | 6, children: ReactNode, key: number): ReactNode {
  const className = `break-words text-text-primary ${headingClasses[level]}`;
  switch (level) {
    case 1:
      return (
        <h1 key={key} className={className}>
          {children}
        </h1>
      );
    case 2:
      return (
        <h2 key={key} className={className}>
          {children}
        </h2>
      );
    case 3:
      return (
        <h3 key={key} className={className}>
          {children}
        </h3>
      );
    case 4:
      return (
        <h4 key={key} className={className}>
          {children}
        </h4>
      );
    case 5:
      return (
        <h5 key={key} className={className}>
          {children}
        </h5>
      );
    case 6:
      return (
        <h6 key={key} className={className}>
          {children}
        </h6>
      );
  }
}

function renderBlock(block: MarkdownBlock, key: number): ReactNode {
  switch (block.type) {
    case 'heading':
      return renderHeading(block.level, renderInline(block.children, `h-${key}`), key);
    case 'paragraph':
      return (
        <p key={key} className="break-words text-sm text-text-secondary">
          {renderInline(block.children, `p-${key}`)}
        </p>
      );
    case 'list': {
      const items = block.items.map((item, itemIndex) => (
        <li key={itemIndex} className="break-words pl-1">
          {renderInline(item, `li-${key}-${itemIndex}`)}
        </li>
      ));
      return block.ordered ? (
        <ol key={key} className="list-decimal space-y-1 pl-5 text-sm text-text-secondary">
          {items}
        </ol>
      ) : (
        <ul key={key} className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {items}
        </ul>
      );
    }
    case 'code':
      return (
        <pre
          key={key}
          className="overflow-x-auto rounded-md border border-border-subtle bg-surface-overlay p-3 font-mono text-xs text-text-primary"
        >
          <code className="font-mono">{block.value}</code>
        </pre>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="border-l-2 border-border-strong pl-3 text-sm text-text-secondary"
        >
          {renderInline(block.children, `q-${key}`)}
        </blockquote>
      );
    case 'hr':
      return <hr key={key} className="border-border-subtle" />;
  }
}

export function Markdown({ markdown }: { markdown: string }) {
  const blocks = parseMarkdown(markdown);
  if (blocks.length === 0) {
    return null;
  }
  return (
    <div className="min-w-0 space-y-3 break-words text-sm text-text-secondary">
      {blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}
