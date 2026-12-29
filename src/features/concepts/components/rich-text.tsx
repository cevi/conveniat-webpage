'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  changeClassNames,
  referenceClassName,
} from '@/features/concepts/components/concept-styles';
import { EditableText, isInField } from '@/features/concepts/components/editable-text';
import { FlowBlock } from '@/features/concepts/components/flow-block';
import { PictureRow } from '@/features/concepts/components/picture-row';
import { SectionHeading } from '@/features/concepts/components/section-heading';
import { StepsBlock } from '@/features/concepts/components/steps-block';
import { inlineToText } from '@/features/concepts/markdown/inline-text';
import { conceptText } from '@/features/concepts/texts';
import type {
  ConceptBlock,
  ConceptCell,
  ConceptChange,
  ConceptInline,
  ConceptReference,
} from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import { ArrowUpRight, FileText } from 'lucide-react';
import type React from 'react';

/** A source: a mark with the document and the chapter, and a link when the document has an address. */
const Reference: React.FC<{ reference: ConceptReference }> = ({ reference }) => {
  const { locale } = useConcept().page;
  const { href, title, chapter } = reference;
  const content = (
    <>
      <FileText
        role="img"
        aria-label={conceptText('source', locale)}
        className="mt-[0.22em] h-[0.95em] w-[0.95em] shrink-0 text-[#53655b]"
      />
      <span className="min-w-0 self-baseline">
        {title}
        {chapter !== undefined && (
          <span className="font-normal text-[#53655b]">{` ${chapter}`}</span>
        )}
        {href !== undefined && (
          <>
            {/* the arrow never stands on a line of its own */}
            {'\u00A0'}
            <ArrowUpRight
              role="img"
              aria-label={conceptText('newTab', locale)}
              className="inline h-[0.85em] w-[0.85em] align-[-0.08em] text-[#53655b]"
            />
          </>
        )}
      </span>
    </>
  );
  if (href === undefined) return <span className={referenceClassName}>{content}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(referenceClassName, 'hover:bg-[#e6ece8]')}
    >
      {content}
    </a>
  );
};

/**
 * A part of the text the history shows as put in or taken out. What was taken out is not a part of
 * the page any more, so no comment is looked for in it.
 */
export const Changed: React.FC<{
  change: ConceptChange | undefined;
  isInline?: boolean;
  children: React.ReactNode;
}> = ({ change, isInline = false, children }) => {
  if (change === undefined) return children;
  const Tag = change === 'added' ? 'ins' : 'del';
  return (
    <Tag
      data-change={change}
      {...(change === 'removed' ? { 'data-label': true } : {})}
      className={cn(
        changeClassNames[change],
        isInline
          ? 'rounded-[3px] box-decoration-clone px-[1px]'
          : 'mb-[10px] block rounded-[6px] px-[8px] py-[4px] shadow-none [&>:last-child]:mb-0',
      )}
    >
      {children}
    </Tag>
  );
};

/** A link leads to a new tab, unless it stays on the page or calls: a call leaves an empty tab behind. */
export const opensNewTab = (href: string): boolean => !href.startsWith('#') && !/^tel:/i.test(href);

/** Running text. The parser lets through nothing but these nodes and checked links. */
export const InlineText: React.FC<{ nodes: ConceptInline[] }> = ({ nodes }) =>
  nodes.map((node, index) => {
    const key = `${index}-${node.type}`;
    switch (node.type) {
      case 'text': {
        return node.value;
      }
      case 'code': {
        return (
          <code key={key} className="bg-quiet rounded-[4px] px-[5px] py-[1px] text-[0.9em]">
            {node.value}
          </code>
        );
      }
      case 'break': {
        return <br key={key} />;
      }
      case 'strong': {
        return (
          <strong key={key}>
            <InlineText nodes={node.children} />
          </strong>
        );
      }
      case 'emphasis': {
        return (
          <em key={key}>
            <InlineText nodes={node.children} />
          </em>
        );
      }
      case 'reference': {
        return <Reference key={key} reference={node} />;
      }
      case 'added':
      case 'removed': {
        return (
          <Changed key={key} change={node.type} isInline>
            <InlineText nodes={node.children} />
          </Changed>
        );
      }
      case 'link': {
        return (
          <a
            key={key}
            href={node.href}
            className="text-[#35598f] underline underline-offset-2"
            {...(opensNewTab(node.href) ? { target: '_blank', rel: 'noreferrer' } : {})}
          >
            <InlineText nodes={node.children} />
          </a>
        );
      }
    }
  });

const Cell: React.FC<{ cell: ConceptCell; topicKey: string }> = ({ cell, topicKey }) => (
  <EditableText topicKey={topicKey} source={cell.source} kind="cell">
    <InlineText nodes={cell.children} />
  </EditableText>
);

const ConceptTable: React.FC<{
  block: Extract<ConceptBlock, { type: 'table' }>;
  topicKey: string;
}> = ({ block, topicKey }) => (
  <div className="border-line mb-[10px] overflow-x-auto rounded-[8px] border">
    <table className="w-full border-collapse text-left text-[14.5px]">
      <thead className="bg-quiet">
        <tr>
          {block.header.map((cell, index) => (
            <th key={index} className="px-[12px] py-[8px] font-bold">
              <Cell cell={cell} topicKey={topicKey} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-line border-t">
            {row.map((cell, index) => (
              <td key={index} className="px-[12px] py-[8px] align-top">
                <Cell cell={cell} topicKey={topicKey} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Block: React.FC<{ block: ConceptBlock; topicKey: string }> = ({ block, topicKey }) => {
  switch (block.type) {
    case 'paragraph': {
      return (
        <p className="mb-[10px]">
          <InlineText nodes={block.children} />
        </p>
      );
    }
    case 'heading': {
      return (
        <SectionHeading
          as={block.level === 3 ? 'h3' : 'h4'}
          anchor={block.anchor}
          title={inlineToText(block.children)}
          className="text-heading font-body text-[17px] leading-[1.3] font-bold"
          isTarget
          wrapperClassName="mt-[16px] mb-[6px] first:mt-0"
        >
          <InlineText nodes={block.children} />
        </SectionHeading>
      );
    }
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List
          className={`mb-[10px] pl-[20px] ${block.ordered ? 'list-decimal' : 'list-disc'}`}
          {...(block.ordered && block.start !== 1 ? { start: block.start } : {})}
        >
          {block.items.map((item, index) => (
            <li key={index} className="mb-[5px] [&>p]:mb-0">
              <PlainBlocks blocks={item} topicKey={topicKey} />
            </li>
          ))}
        </List>
      );
    }
    case 'table': {
      return <ConceptTable block={block} topicKey={topicKey} />;
    }
    case 'quote': {
      return (
        <blockquote className="border-line mb-[10px] border-l-[4px] pl-[14px] text-[#53655b]">
          <PlainBlocks blocks={block.children} topicKey={topicKey} />
        </blockquote>
      );
    }
    case 'code': {
      return (
        <pre className="bg-quiet mb-[10px] overflow-x-auto rounded-[8px] px-[14px] py-[10px] text-[13.5px]">
          <code>{block.value}</code>
        </pre>
      );
    }
    case 'divider': {
      return <hr className="border-line my-[16px]" />;
    }
    case 'pictures': {
      return <PictureRow pictures={block.pictures} />;
    }
    case 'steps': {
      return <StepsBlock block={block} topicKey={topicKey} />;
    }
    case 'flow': {
      return <FlowBlock block={block} topicKey={topicKey} />;
    }
    default: {
      // a question, a task or a note to the app team stands in a topic itself, never in a text
      return;
    }
  }
};

/** What is inside of a list or a quote, which is changed as a whole. */
const PlainBlocks: React.FC<{ blocks: ConceptBlock[]; topicKey: string }> = ({
  blocks,
  topicKey,
}) =>
  blocks.map((block, index) => (
    <Changed key={index} change={block.change}>
      <Block block={block} topicKey={topicKey} />
    </Changed>
  ));

/** What cannot be changed in one piece: a table by its cells, a flow by its boxes, pictures by their captions. */
const HAS_PIECES = new Set<ConceptBlock['type']>(['table', 'pictures', 'steps', 'flow']);

/**
 * The blocks of a text, one below the other, each of which can be changed in place. An open field
 * may hold several of them, once somebody typed a second paragraph; the first gives it its place.
 */
export const Blocks: React.FC<{
  blocks: ConceptBlock[];
  topicKey: string;
  /** whether a block has to stay one line, like a step, which is an item of a list */
  isLine?: boolean;
}> = ({ blocks, topicKey, isLine = false }) => {
  const { field } = useConcept().editor;
  const isOpen = (block: ConceptBlock): boolean =>
    !HAS_PIECES.has(block.type) && isInField(field, topicKey, block.source);
  const first = blocks.findIndex((block) => isOpen(block));
  return blocks.map((block, index) => {
    const content = (
      <Changed key={index} change={block.change}>
        <Block block={block} topicKey={topicKey} />
      </Changed>
    );
    if (HAS_PIECES.has(block.type)) return content;
    if (isOpen(block) && index !== first) return;
    return (
      <EditableText
        // the field keeps its place on the page, and with it the cursor
        key={index === first ? 'field' : index}
        topicKey={topicKey}
        source={block.source}
        kind={isLine || block.type === 'heading' ? 'line' : 'text'}
      >
        {content}
      </EditableText>
    );
  });
};
