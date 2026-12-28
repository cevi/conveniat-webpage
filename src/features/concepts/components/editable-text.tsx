'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import { TextField } from '@/features/concepts/components/text-field';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptSource } from '@/features/concepts/types';
import type { OpenTextField, TextFieldKind } from '@/features/concepts/utils/text-session';
import { fieldValue, shownPlace } from '@/features/concepts/utils/text-session';
import type React from 'react';

/** Whether a piece of the shown text is inside of the open field. */
export const isInField = (
  field: OpenTextField | undefined,
  topicKey: string,
  source: ConceptSource | undefined,
): boolean => {
  if (field?.topicKey !== topicKey || source === undefined) return false;
  const { start, end } = shownPlace(field);
  return source.start >= start && source.start < Math.max(end, start + 1);
};

/**
 * A piece of the page's own text. While the page is being edited a click on it opens it in place;
 * a button lies over it, so links in the text do not lead away.
 */
export const EditableText: React.FC<{
  topicKey: string;
  source: ConceptSource | undefined;
  kind: TextFieldKind;
  children: React.ReactNode;
}> = ({ topicKey, source, kind, children }) => {
  const { page, editor } = useConcept();
  const { field, isOn, open } = editor;
  const markdown = page.markdowns[topicKey];
  if (!isOn || source === undefined || markdown === undefined) return children;

  if (field !== undefined && isInField(field, topicKey, source)) {
    return (
      <TextField
        open={field}
        label={conceptText('editField', page.locale, { text: fieldValue(field).slice(0, 60) })}
      />
    );
  }
  return (
    <span className="relative block rounded-[4px] shadow-[0_0_0_4px_#f1f5fc,0_0_0_5px_#c5d5ee]">
      {children}
      <button
        type="button"
        aria-label={conceptText('editField', page.locale, {
          text: markdown.slice(source.start, source.end).slice(0, 60),
        })}
        className="absolute -inset-[4px] cursor-text rounded-[6px] hover:bg-[#5f8bd0]/10"
        onClick={() => open(topicKey, kind, source)}
      />
    </span>
  );
};
