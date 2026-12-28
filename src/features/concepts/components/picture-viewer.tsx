'use client';

import { CommentPicture, pictureUrl } from '@/features/concepts/components/comment-picture';
import { useConcept } from '@/features/concepts/components/concept-context';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptPicture } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** The pictures of a topic: one large, the others as thumbnails with their number of comments. */
export const PictureViewer: React.FC<{ pictures: ConceptPicture[]; topicKey: string }> = ({
  pictures,
  topicKey,
}) => {
  const { page, feedback, shownPictures, showPicture } = useConcept();
  const shown = pictures.find(({ key }) => key === shownPictures[topicKey]) ?? pictures[0];
  if (shown === undefined) return;

  return (
    <>
      <CommentPicture key={shown.key} picture={shown} />
      {pictures.length > 1 && (
        <div className="mt-[10px] flex flex-wrap gap-[8px] max-sm:justify-center">
          {pictures.map((picture, index) => {
            const comments = feedback.pins.filter((pin) => pin.picture === picture.key).length;
            return (
              <button
                key={picture.key}
                type="button"
                aria-pressed={picture === shown}
                aria-label={conceptText('picture', page.locale, {
                  n: index + 1,
                  caption: picture.caption,
                })}
                onClick={() => showPicture(topicKey, picture.key)}
                className={cn(
                  'relative h-[76px] w-[84px] max-w-[84px] min-w-[44px] flex-1 rounded-[8px] border-2',
                  picture === shown ? 'border-[#003d8f]' : 'border-transparent',
                )}
              >
                {page.dimensions[picture.key] !== undefined && (
                  // eslint-disable-next-line @next/next/no-img-element -- see `CommentPicture`
                  <img
                    src={pictureUrl(page.slug, picture.key, 'thumb')}
                    alt=""
                    loading="lazy"
                    className="h-full w-full rounded-[6px] border border-[#cfd9d3] object-cover object-top"
                  />
                )}
                {comments > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-[8px] -right-[6px] h-[19px] min-w-[19px] rounded-full bg-[#8a4b00] px-[4px] text-[11px] leading-[19px] font-bold text-white shadow-[0_0_0_2px_#fff]"
                  >
                    {comments}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
};
