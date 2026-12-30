'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { toolbarButtonClassName } from '@/features/concepts/components/concept-styles';
import { GuestNameForm } from '@/features/concepts/components/guest-name-form';
import { useGuestName } from '@/features/concepts/hooks/use-guest-name';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import { PencilLine } from 'lucide-react';
import type React from 'react';

const NAME_FIELD_ID = 'text-bearbeiten-name';

/** Whether the viewer may change the text at all, which the server says by sending it along. */
export const useMayEdit = (): boolean => Object.keys(useConcept().page.markdowns).length > 0;

/** Switches the page to editing, so nobody changes a text by a touch while reading. */
export const EditButton: React.FC = () => {
  const { page, editor } = useConcept();
  const mayEdit = useMayEdit();
  if (!mayEdit) return;
  return (
    <>
      <Button
        variant="plain"
        size="touch"
        className={cn(toolbarButtonClassName, 'max-lg:px-[12px]')}
        onClick={() => editor.setIsOn(true)}
      >
        <PencilLine aria-hidden="true" />
        {conceptText('editText', page.locale)}
      </Button>
      <span aria-hidden="true" className="mx-[2px] h-[24px] w-px bg-[#d5dcd8]" />
    </>
  );
};

/** Says that the page is being edited, and ends it. A guest says who they are first. */
export const EditBar: React.FC = () => {
  const { page, editor } = useConcept();
  const { name, save } = useGuestName();
  const { locale, viewer } = page;
  return (
    <div className="pointer-events-auto max-h-[calc(100svh-80px)] w-full max-w-[620px] overflow-y-auto rounded-[18px] border border-[#c5d5ee] bg-[#eef3fb] py-[8px] pr-[8px] pl-[16px] text-[14.5px] leading-[1.4] shadow-lg">
      {viewer.kind === 'guest' && name === undefined ? (
        <GuestNameForm
          name={undefined}
          firstFieldId={NAME_FIELD_ID}
          onSave={save}
          onCancel={() => editor.setIsOn(false)}
        />
      ) : (
        <div className="flex items-center gap-[16px]">
          <p className="min-w-0 flex-1">{conceptText('editingHint', locale)}</p>
          <Button
            variant="outlined"
            size="touch"
            className="h-[44px]"
            onClick={() => editor.setIsOn(false)}
          >
            {conceptText('editDone', locale)}
          </Button>
        </div>
      )}
    </div>
  );
};
