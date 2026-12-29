'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  boxClassName,
  boxClassNames,
  labelClassName,
  labelClassNames,
  topicTitleClassName,
} from '@/features/concepts/components/concept-styles';
import { EditableText } from '@/features/concepts/components/editable-text';
import { QuestionBox } from '@/features/concepts/components/question-box';
import { Blocks, Changed, InlineText } from '@/features/concepts/components/rich-text';
import { SectionHeading } from '@/features/concepts/components/section-heading';
import { SheetRow } from '@/features/concepts/components/sheet-row';
import { TextHistory } from '@/features/concepts/components/text-history';
import { TopicNotes } from '@/features/concepts/components/topic-notes';
import { topicAnchor } from '@/features/concepts/markdown/anchors';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptBlock, ConceptTopic } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const isBox = ({ type }: ConceptBlock): boolean => type === 'question' || type === 'appTeam';

/** The text between two boxes stays together, as an open field may hold several of its blocks. */
const TopicBlocks: React.FC<{ blocks: ConceptBlock[]; topicKey: string }> = ({
  blocks,
  topicKey,
}) => {
  const { locale } = useConcept().page;
  const groups: ConceptBlock[][] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (last?.[0] === undefined || isBox(block) || isBox(last[0])) groups.push([block]);
    else last.push(block);
  }
  return groups.map((group, index) => {
    const [box] = group;
    if (box?.type === 'question') {
      return (
        <Changed key={index} change={box.change}>
          <QuestionBox question={box} topicKey={topicKey} />
        </Changed>
      );
    }
    if (box?.type === 'appTeam') {
      return (
        <Changed key={index} change={box.change}>
          <div className={cn(boxClassName, boxClassNames.appTeam, 'my-[14px]')}>
            <p data-label className={cn(labelClassName, labelClassNames.appTeam, 'mb-[4px]')}>
              {conceptText('appTeam', locale)}
            </p>
            <Blocks blocks={box.children} topicKey={topicKey} />
          </div>
        </Changed>
      );
    }
    return <Blocks key={index} blocks={group} topicKey={topicKey} />;
  });
};

const picturesIn = (blocks: readonly ConceptBlock[]): string[] =>
  blocks.flatMap((block) => {
    if (block.type === 'pictures') return block.pictures.map(({ key }) => key);
    if (block.type === 'steps') return [block.picture.key];
    return block.type === 'question' || block.type === 'appTeam' ? picturesIn(block.children) : [];
  });

/** One topic: its text on the sheet, and next to it what readers wrote about it. */
export const TopicSection: React.FC<{ topic: ConceptTopic }> = ({ topic }) => {
  const { key, title, titleChange, titleSource, blocks } = topic;
  const { isOn: isEditing } = useConcept().editor;
  return (
    <section
      id={topicAnchor(key)}
      aria-label={title}
      data-place={key}
      // while the text is being edited a bar stays at the top
      className={isEditing ? 'scroll-mt-[86px]' : 'scroll-mt-[12px]'}
    >
      <SheetRow
        notes={
          <TopicNotes
            place={key}
            pictureKeys={picturesIn(blocks)}
            questionKeys={blocks.flatMap((block) => (block.type === 'question' ? [block.key] : []))}
          />
        }
      >
        <div className="border-t border-[#dbe3de] pt-[24px]">
          <SectionHeading
            as="h2"
            anchor={topicAnchor(key)}
            title={title}
            className={topicTitleClassName}
          >
            <EditableText topicKey={key} source={titleSource} kind="line">
              {titleChange === undefined ? title : <InlineText nodes={titleChange} />}
            </EditableText>
          </SectionHeading>
          <TextHistory topicKey={key} />
        </div>
        <TopicBlocks blocks={blocks} topicKey={key} />
      </SheetRow>
    </section>
  );
};
