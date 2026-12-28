'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { GuestNameForm } from '@/features/concepts/components/guest-name-form';
import { useGuestName } from '@/features/concepts/hooks/use-guest-name';
import { conceptText } from '@/features/concepts/texts';
import { PencilLine } from 'lucide-react';
import type React from 'react';

const NAME_FIELD_ID = 'text-bearbeiten-name';

/** Whether the viewer may change the text at all, which the server says by sending it along. */
export const useMayEdit = (): boolean => Object.keys(useConcept().page.markdowns).length > 0;

/** Switches the page to editing, so nobody changes a text by a touch while reading. */
export const EditButton: React.FC = () => {
  const { page, editor } = useConcept();
  const mayEdit = useMayEdit();
  if (!mayEdit || editor.isOn) return;
  return (
    <Button
      variant="outlined"
      size="touch"
      className="h-[44px]"
      onClick={() => editor.setIsOn(true)}
    >
      <PencilLine aria-hidden="true" className="h-[17px] w-[17px]" />
      {conceptText('editText', page.locale)}
    </Button>
  );
};

/** Says that the page is being edited, and ends it. A guest says who they are first. */
export const EditBar: React.FC = () => {
  const { page, editor } = useConcept();
  const { name, save } = useGuestName();
  if (!editor.isOn) return;
  const { locale, viewer } = page;
  return (
    <div className="rounded-[12px] border border-[#c5d5ee] bg-[#eef3fb] px-[14px] py-[10px] text-[14.5px] shadow-lg">
      {viewer.kind === 'guest' && name === undefined ? (
        <GuestNameForm
          name={undefined}
          firstFieldId={NAME_FIELD_ID}
          onSave={save}
          onCancel={() => editor.setIsOn(false)}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[8px]">
          <p className="min-w-[200px] flex-1">{conceptText('editingHint', locale)}</p>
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
