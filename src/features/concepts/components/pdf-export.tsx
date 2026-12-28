'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { boxClassNames, mutedClassName } from '@/features/concepts/components/concept-styles';
import { conceptText } from '@/features/concepts/texts';
import { noConnectionTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

const outlinedGreen = 'h-[44px] border-[1.5px] border-[#23704a] text-[#23704a]';

const saveFile = (file: Blob, name: string): void => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // the browser reads the file after the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const PdfButton: React.FC<{ isOpen: boolean; onToggle: () => void }> = ({
  isOpen,
  onToggle,
}) => {
  const { locale } = useConcept().page;
  return (
    <Button
      variant="outlined"
      size="touch"
      className={cn(outlinedGreen, 'shrink-0')}
      aria-expanded={isOpen}
      aria-label={conceptText('exportPdf', locale)}
      onClick={onToggle}
    >
      <span className="lg:hidden">PDF</span>
      <span className="max-lg:hidden">{conceptText('exportPdf', locale)}</span>
    </Button>
  );
};

/** Asks whether the answers go into the PDF, then downloads it. */
export const PdfPanel: React.FC = () => {
  const { slug, locale, viewer } = useConcept().page;
  const [withAnswers, setWithAnswers] = useState(true);
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'offline'>('idle');
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;

  const download = async (): Promise<void> => {
    setState('loading');
    try {
      const response = await fetch(
        `/api/concepts/${slug}/pdf${withAnswers ? '' : '?answers=false'}`,
      );
      if (!response.ok) {
        setState('failed');
        return;
      }
      saveFile(await response.blob(), `${slug}.pdf`);
      setState('idle');
    } catch {
      setState('offline');
    }
  };

  return (
    <div
      className={cn(
        boxClassNames.closed,
        'mb-[14px] flex flex-wrap items-center justify-between gap-x-[20px] gap-y-[12px] rounded-[12px] border px-[16px] py-[14px]',
      )}
    >
      <label className="flex cursor-pointer items-start gap-[11px]">
        <input
          type="checkbox"
          checked={withAnswers}
          onChange={(event) => setWithAnswers(event.target.checked)}
          className="mt-[1px] h-[22px] w-[22px] shrink-0 accent-[#23704a]"
        />
        <span>
          <span className="block font-bold">{conceptText('exportAnswers', locale)}</span>
          <span className={mutedClassName}>
            {conceptText(seesOthers ? 'exportHint' : 'exportHintOwn', locale)}
          </span>
        </span>
      </label>
      <Button
        variant="primary"
        size="touch"
        className="h-[44px]"
        disabled={state === 'loading'}
        aria-busy={state === 'loading'}
        onClick={() => void download()}
      >
        {conceptText('downloadPdf', locale)}
      </Button>
      {(state === 'failed' || state === 'offline') && (
        <p role="alert" className="text-danger-text w-full text-[14px]">
          {state === 'failed'
            ? conceptText('exportFailed', locale)
            : noConnectionTranslation[locale]}
        </p>
      )}
    </div>
  );
};
