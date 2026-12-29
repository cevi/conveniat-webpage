'use client';

import type { ConceptPageData } from '@/features/concepts/components/concept-context';
import { useConcept } from '@/features/concepts/components/concept-context';
import {
  boxClassName,
  boxClassNames,
  labelClassName,
  labelClassNames,
  readerChipClassName,
} from '@/features/concepts/components/concept-styles';
import { EditableText } from '@/features/concepts/components/editable-text';
import { Blocks, Changed, InlineText } from '@/features/concepts/components/rich-text';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useSetItemClosed } from '@/features/concepts/hooks/use-concept-feedback';
import { TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { conceptText, entryAuthor, formatConceptTime } from '@/features/concepts/texts';
import type { ConceptClosing } from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { Check, ClipboardCheck } from 'lucide-react';
import type React from 'react';

const doneText = ({ at, by, isViaClaude }: ConceptClosing, locale: Locale): string => {
  const date = formatConceptTime(at, locale);
  return by === undefined
    ? conceptText('taskDone', locale, { date })
    : conceptText('taskDoneBy', locale, { name: entryAuthor({ by, isViaClaude }, locale), date });
};

const TaskRow: React.FC<{ task: ConceptPageData['tasks'][number] }> = ({ task }) => {
  const { page, feedback } = useConcept();
  const { slug, locale, viewer, isReadOnly } = page;
  const setClosed = useSetItemClosed(slug);
  const done = feedback.tasks.find(({ key }) => key === task.key)?.done;
  // the box shows the tap at once, the name follows from the server
  const isDone = setClosed.isPending ? setClosed.variables.isClosed : done !== undefined;
  const canTick = viewer.kind === 'user' && !isReadOnly;

  return (
    <li className="border-b border-[#ecd5ae] py-[10px] last:border-0 last:pb-[2px]">
      <label
        className={cn(
          'grid grid-cols-[24px_minmax(0,1fr)] gap-[11px] font-bold',
          canTick ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        <span className="relative h-[24px] w-[24px]">
          <input
            type="checkbox"
            checked={isDone}
            disabled={!canTick}
            onChange={(event) => {
              if (setClosed.isPending) return;
              const target = { kind: 'task', key: task.key } as const;
              setClosed.mutate({ slug, target, isClosed: event.target.checked });
            }}
            className="peer h-[24px] w-[24px] appearance-none rounded-[6px] border-2 border-[#b98f5e] bg-white checked:bg-[#f3ddb8] enabled:cursor-pointer disabled:border-[#d9bd94]"
          />
          <Check
            aria-hidden="true"
            strokeWidth={3.5}
            className="pointer-events-none absolute inset-[3px] hidden h-[18px] w-[18px] text-[#7d5622] peer-checked:block"
          />
        </span>
        <span className={cn(isDone && 'text-[#53655b] line-through')}>
          <EditableText topicKey={task.topicKey} source={task.titleSource} kind="line">
            <InlineText nodes={task.title} />
          </EditableText>
        </span>
      </label>
      <div className="pl-[35px] [&>:last-child]:mb-0">
        {done === undefined ? (
          <Blocks blocks={task.children} topicKey={task.topicKey} />
        ) : (
          <p
            data-label
            className={cn(readerChipClassName, 'mt-[4px] rounded-[10px] [overflow-wrap:anywhere]')}
          >
            {doneText(done, locale)}
          </p>
        )}
        {setClosed.error !== null && (
          <p role="alert" className="text-danger-text text-[14px]">
            {userErrorMessage(setClosed.error, locale, conceptErrorTexts)}
          </p>
        )}
      </div>
    </li>
  );
};

/** The tasks for the readers, with one tick for everybody. */
export const TaskList: React.FC = () => {
  const { locale, tasks } = useConcept().page;
  if (tasks.length === 0) return;
  return (
    <section
      className={cn(
        boxClassName,
        boxClassNames.task,
        'my-[16px] grid gap-[14px] sm:grid-cols-[36px_minmax(0,1fr)]',
      )}
    >
      <span
        aria-hidden="true"
        className="grid h-[36px] w-[36px] place-items-center rounded-[10px] bg-[#f3ddb8] text-[#7d5622] max-sm:hidden"
      >
        <ClipboardCheck className="h-[20px] w-[20px]" />
      </span>
      <div>
        <h2 className={cn(labelClassName, labelClassNames.task, 'font-body')}>
          {conceptText('tasks', locale)}
        </h2>
        <ul data-place={TASKS_PLACE} className="mt-[6px]">
          {tasks.map((task) => (
            <Changed key={task.key} change={task.change}>
              <TaskRow task={task} />
            </Changed>
          ))}
        </ul>
      </div>
    </section>
  );
};
