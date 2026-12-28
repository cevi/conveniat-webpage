'use client';

import { CommentPicture } from '@/features/concepts/components/comment-picture';
import { useConcept } from '@/features/concepts/components/concept-context';
import type { ConceptPicture } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** Pictures side by side, up to four; on a phone they are swiped. A wide one has its own row. */
export const PictureRow: React.FC<{ pictures: ConceptPicture[] }> = ({ pictures }) => {
  const { dimensions } = useConcept().page;
  return (
    <div
      className={cn(
        'my-[14px] flex snap-x gap-[14px] overflow-x-auto pb-[4px] sm:grid sm:gap-x-[20px] sm:gap-y-[16px] sm:overflow-visible sm:pb-0',
        pictures.length > 3 ? 'sm:grid-cols-4' : 'sm:grid-cols-3',
      )}
    >
      {pictures.map((picture) => {
        const { width, height } = dimensions[picture.key] ?? { width: 1, height: 2 };
        return (
          <div
            key={picture.key}
            className={cn(
              'shrink-0 snap-center',
              width > height ? 'w-full sm:col-span-full' : 'w-[76%] sm:w-auto',
            )}
          >
            <CommentPicture picture={picture} />
          </div>
        );
      })}
    </div>
  );
};
