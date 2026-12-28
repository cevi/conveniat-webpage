'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  boxClassName,
  boxClassNames,
  labelClassName,
  labelClassNames,
  topicTitleClassName,
} from '@/features/concepts/components/concept-styles';
import { PictureViewer } from '@/features/concepts/components/picture-viewer';
import { QuestionBox } from '@/features/concepts/components/question-box';
import { Blocks } from '@/features/concepts/components/rich-text';
import { TopicMargin } from '@/features/concepts/components/topic-margin';
import { topicAnchor } from '@/features/concepts/markdown/visible-topics';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptBlock, ConceptTopic } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const TopicBlock: React.FC<{ block: ConceptBlock; topicKey: string }> = ({ block, topicKey }) => {
  const { locale } = useConcept().page;
  if (block.type === 'question') return <QuestionBox question={block} topicKey={topicKey} />;
  if (block.type === 'appTeam') {
    return (
      <div className={cn(boxClassName, boxClassNames.appTeam, 'my-[14px]')}>
        <p className={cn(labelClassName, labelClassNames.appTeam, 'mb-[4px]')}>
          {conceptText('appTeam', locale)}
        </p>
        <Blocks blocks={block.children} topicKey={topicKey} />
      </div>
    );
  }
  return <Blocks blocks={[block]} topicKey={topicKey} />;
};

/**
 * One topic: its pictures on the left, its text and questions in the middle, what people wrote on
 * the right. A wide screenshot with steps takes the place of both columns.
 */
export const TopicSection: React.FC<{ topic: ConceptTopic }> = ({ topic }) => {
  const { key, title, blocks } = topic;
  const isWide = blocks.some(({ type }) => type === 'steps');
  const pictures = isWide
    ? []
    : blocks.flatMap((block) => (block.type === 'pictures' ? block.pictures : []));
  const text = isWide ? blocks : blocks.filter(({ type }) => type !== 'pictures');

  return (
    <section
      id={topicAnchor(key)}
      className="mt-[38px] scroll-mt-[12px] border-t-2 border-[#dbe3de] pt-[26px]"
    >
      <h2 className={topicTitleClassName}>{title}</h2>
      <div
        className={cn(
          'grid items-start gap-[14px] min-[1081px]:gap-[26px] sm:max-[1080px]:gap-[20px]',
          pictures.length === 0
            ? 'min-[1081px]:grid-cols-[minmax(0,1fr)_250px]'
            : 'min-[1081px]:grid-cols-[270px_minmax(0,1fr)_250px] sm:max-[1080px]:grid-cols-[220px_minmax(0,1fr)]',
        )}
      >
        {pictures.length > 0 && (
          <div className="top-[16px] max-sm:mx-auto max-sm:w-full max-sm:max-w-[290px] sm:sticky sm:max-[1080px]:row-span-2">
            <PictureViewer pictures={pictures} topicKey={key} />
          </div>
        )}
        <div className="min-w-0">
          {text.map((block, index) => (
            <TopicBlock key={index} block={block} topicKey={key} />
          ))}
        </div>
        <TopicMargin
          topicKey={key}
          topicTitle={title}
          questionKeys={blocks.flatMap((block) => (block.type === 'question' ? [block.key] : []))}
        />
      </div>
    </section>
  );
};
