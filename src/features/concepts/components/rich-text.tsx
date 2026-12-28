'use client';

import { PictureViewer } from '@/features/concepts/components/picture-viewer';
import { StepsBlock } from '@/features/concepts/components/steps-block';
import type { ConceptBlock, ConceptInline } from '@/features/concepts/types';
import type React from 'react';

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
      case 'link': {
        const isOnThisPage = node.href.startsWith('#');
        return (
          <a
            key={key}
            href={node.href}
            className="text-[#003d8f] underline underline-offset-2"
            {...(isOnThisPage ? {} : { target: '_blank', rel: 'noreferrer' })}
          >
            <InlineText nodes={node.children} />
          </a>
        );
      }
    }
  });

const ConceptTable: React.FC<{ block: Extract<ConceptBlock, { type: 'table' }> }> = ({ block }) => (
  <div className="border-line mb-[10px] overflow-x-auto rounded-[8px] border">
    <table className="w-full border-collapse text-left text-[14.5px]">
      <thead className="bg-quiet">
        <tr>
          {block.header.map((cell, index) => (
            <th key={index} className="px-[12px] py-[8px] font-bold">
              <InlineText nodes={cell} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-line border-t">
            {row.map((cell, index) => (
              <td key={index} className="px-[12px] py-[8px] align-top">
                <InlineText nodes={cell} />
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
      const Heading = block.level === 3 ? 'h3' : 'h4';
      return (
        <Heading className="text-heading font-body mt-[16px] mb-[6px] text-[17px] leading-[1.3] font-bold first:mt-0">
          <InlineText nodes={block.children} />
        </Heading>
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
              <Blocks blocks={item} topicKey={topicKey} />
            </li>
          ))}
        </List>
      );
    }
    case 'table': {
      return <ConceptTable block={block} />;
    }
    case 'quote': {
      return (
        <blockquote className="border-line mb-[10px] border-l-[4px] pl-[14px] text-[#53655b]">
          <Blocks blocks={block.children} topicKey={topicKey} />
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
      return (
        <div className="my-[14px] max-w-[270px]">
          <PictureViewer pictures={block.pictures} topicKey={topicKey} />
        </div>
      );
    }
    case 'steps': {
      return <StepsBlock block={block} topicKey={topicKey} />;
    }
    default: {
      // a question, a task or a note to the app team stands in a topic itself, never in a text
      return;
    }
  }
};

/** The blocks of a text, one below the other. */
export const Blocks: React.FC<{ blocks: ConceptBlock[]; topicKey: string }> = ({
  blocks,
  topicKey,
}) => blocks.map((block, index) => <Block key={index} block={block} topicKey={topicKey} />);
