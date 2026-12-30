'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { ConceptDialog, dialogTitleClassName } from '@/features/concepts/components/concept-dialog';
import {
  boxClassNames,
  mutedClassName,
  toolbarButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { useModal } from '@/features/concepts/hooks/use-modal';
import { conceptText } from '@/features/concepts/texts';
import { noConnectionTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { FileDown, Loader2 } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

const saveFile = (file: Blob, name: string): void => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // the browser reads the file after the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** Asks whether the answers go into the PDF, then downloads it and closes. */
const PdfDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { slug, locale, viewer } = useConcept().page;
  const dialog = useModal();
  const [withAnswers, setWithAnswers] = useState(true);
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'offline'>('idle');
  const request = useRef<AbortController>(undefined);
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;
  const isLoading = state === 'loading';
  const title = conceptText('exportPdf', locale);

  const download = async (): Promise<void> => {
    setState('loading');
    request.current = new AbortController();
    try {
      const response = await fetch(
        `/api/concepts/${slug}/pdf${withAnswers ? '' : '?answers=false'}`,
        { signal: request.current.signal },
      );
      if (!response.ok) {
        setState('failed');
        return;
      }
      saveFile(await response.blob(), `${slug}.pdf`);
      dialog.current?.close();
    } catch {
      setState('offline');
    }
  };

  return (
    <ConceptDialog
      dialog={dialog}
      title={title}
      onClose={() => {
        // whoever closes the window while the PDF is made does not want it any more
        request.current?.abort();
        onClose();
      }}
    >
      <h2 className={dialogTitleClassName}>{title}</h2>
      <label
        className={cn(
          boxClassNames.closed,
          'flex cursor-pointer items-start gap-[11px] rounded-[12px] border px-[16px] py-[14px]',
        )}
      >
        <input
          type="checkbox"
          checked={withAnswers}
          disabled={isLoading}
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
      {(state === 'failed' || state === 'offline') && (
        <p role="alert" className="text-danger-text text-[14px]">
          {state === 'failed'
            ? conceptText('exportFailed', locale)
            : noConnectionTranslation[locale]}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-[8px] max-sm:flex-col-reverse">
        <Button
          variant="outlined"
          size="touch"
          className="h-[46px]"
          onClick={() => dialog.current?.close()}
        >
          {conceptText('cancel', locale)}
        </Button>
        <Button
          variant="primary"
          size="touch"
          className="h-[46px]"
          autoFocus
          disabled={isLoading}
          aria-busy={isLoading}
          onClick={() => void download()}
        >
          {isLoading && <Loader2 aria-hidden="true" className="animate-spin" />}
          {conceptText(isLoading ? 'creatingPdf' : 'downloadPdf', locale)}
        </Button>
      </div>
    </ConceptDialog>
  );
};

/** Opens the window with the choice of what goes into the PDF. */
export const PdfExport: React.FC = () => {
  const { locale } = useConcept().page;
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        variant="plain"
        size="touch"
        className={toolbarButtonClassName}
        aria-haspopup="dialog"
        aria-label={conceptText('exportPdf', locale)}
        title={conceptText('exportPdf', locale)}
        onClick={() => setIsOpen(true)}
      >
        <FileDown aria-hidden="true" />
        <span className="max-lg:hidden">PDF</span>
      </Button>
      {isOpen && <PdfDialog onClose={() => setIsOpen(false)} />}
    </>
  );
};
