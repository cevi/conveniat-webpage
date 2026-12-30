'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { toolbarButtonClassName } from '@/features/concepts/components/concept-styles';
import { EditBar, EditButton } from '@/features/concepts/components/edit-bar';
import { Intro } from '@/features/concepts/components/intro';
import { PdfExport } from '@/features/concepts/components/pdf-export';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import { History } from 'lucide-react';
import type React from 'react';

export const HISTORY_BUTTON_ID = 'verlauf-oeffnen';

/** Opens the history of the page. */
const HistoryButton: React.FC = () => {
  const { page, openHistory } = useConcept();
  const label = conceptText('history', page.locale);
  return (
    <Button
      id={HISTORY_BUTTON_ID}
      variant="plain"
      size="touch"
      className={toolbarButtonClassName}
      aria-label={label}
      title={label}
      onClick={() => openHistory()}
    >
      <History aria-hidden="true" />
      <span className="max-lg:hidden">{label}</span>
    </Button>
  );
};

/**
 * What can be done with the page, at the foot of the window wherever somebody reads. While the text
 * is edited it says so in the same place. It is the last thing on the page and only sticks, so at
 * the end it stands below the sheet and covers nothing.
 */
export const Toolbar: React.FC = () => {
  const { page, editor } = useConcept();
  if (page.isReadOnly) return;
  return (
    // in the middle of the sheet, without the column of the notes beside it
    <div
      className={cn(
        'pointer-events-none sticky bottom-[max(16px,env(safe-area-inset-bottom))] z-10 mt-[24px] flex justify-center px-[8px] max-sm:pb-[16px] sm:mr-[217px] sm:px-0 lg:mr-[290px]',
        // an open field has its own button to finish, which has to stay in reach on a phone
        editor.field !== undefined && 'invisible',
      )}
    >
      {editor.isOn ? (
        <EditBar />
      ) : (
        <div className="pointer-events-auto flex items-center rounded-[18px] border border-[#cfd9d3] bg-white p-[4px] shadow-lg lg:gap-[2px]">
          <EditButton />
          <HistoryButton />
          <PdfExport />
          <Intro />
        </div>
      )}
    </div>
  );
};
