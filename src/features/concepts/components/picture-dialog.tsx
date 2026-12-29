'use client';

import { LargePicture } from '@/features/concepts/components/comment-picture';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName } from '@/features/concepts/components/concept-styles';
import { PinNote, SpotNote } from '@/features/concepts/components/note';
import { useModal } from '@/features/concepts/hooks/use-modal';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptMark, ConceptPicture } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import { X } from 'lucide-react';
import type React from 'react';

/** One picture as large as the screen allows, with its comments beside it. New ones start here. */
export const PictureDialog: React.FC<{
  picture: ConceptPicture;
  marks: (ConceptMark & { number: number })[];
  isFormer: boolean;
}> = ({ picture, marks, isFormer }) => {
  const { page, feedback, drafts, closePicture } = useConcept();
  const { locale } = page;
  const dialog = useModal();
  const { width, height } = page.dimensions[picture.key] ?? { width: 1, height: 1 };
  const pins = feedback.pins.filter((pin) => pin.picture === picture.key);
  const takesComments = !page.isReadOnly && !isFormer;
  return (
    <dialog
      ref={dialog}
      aria-label={picture.caption === '' ? conceptText('picture', locale) : picture.caption}
      onClose={closePicture}
      onClick={(event) => {
        // the dark ground around the dialog
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto h-fit max-h-[100dvh] w-fit max-w-[100vw] overflow-y-auto overscroll-contain bg-white text-[15px] leading-[1.55] text-[#22322a] shadow-2xl backdrop:bg-[#1c2923]/60 max-sm:h-[100dvh] max-sm:w-screen sm:max-h-[94dvh] sm:max-w-[94vw] sm:rounded-[14px]"
    >
      <div className="p-[14px] sm:p-[20px]">
        <div className="mb-[10px] flex items-start justify-between gap-[14px]">
          <p className={cn(mutedClassName, 'pt-[10px] text-[14px]')}>
            {takesComments ? conceptText('commentHint', locale) : picture.caption}
          </p>
          <button
            type="button"
            aria-label={conceptText('close', locale)}
            className="hover:bg-quiet grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[10px]"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden="true" className="h-[20px] w-[20px]" />
          </button>
        </div>
        <div className="grid items-start gap-[20px] md:grid-cols-[auto_300px]">
          <div
            className="mx-auto max-w-full"
            // as high as the screen, without cutting anything off a wide one
            style={{ width: `min(${width}px, 100%, ${(width / height) * 78}dvh)`, minWidth: 0 }}
          >
            <LargePicture picture={picture} marks={marks} takesComments={takesComments} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-[6px]">
            {drafts.spot?.picture === picture.key && takesComments && <SpotNote />}
            {pins.map((pin) => (
              <PinNote key={pin.id} pin={pin} isAtPicture />
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
};
