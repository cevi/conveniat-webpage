'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  mutedClassName,
  pinClassName,
  pinColorClassNames,
} from '@/features/concepts/components/concept-styles';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptMark, ConceptPicture, ConceptPin } from '@/features/concepts/types';
import { SPOT_DRAFT } from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

export const pictureElementId = (key: string): string => `bild-${key}`;
export const pinCardId = (id: string): string => `kommentar-${id}`;

export const pictureUrl = (slug: string, key: string, size: 'thumb' | 'page'): string =>
  `/api/concepts/${slug}/images/${key}${size === 'thumb' ? '?size=thumb' : ''}`;

/** How far an arrow key moves the spot, in percent; with Shift in larger steps. */
const STEP = 2;
const LARGE_STEP = 10;
const MIDDLE = { x: 50, y: 50 };

const ARROWS: Record<string, { x: number; y: number } | undefined> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const inPicture = (percent: number): number => Math.min(100, Math.max(0, percent));
const at = ({ x, y }: { x: number; y: number }): React.CSSProperties => ({
  left: `${x}%`,
  top: `${y}%`,
});

const StepMark: React.FC<{ mark: ConceptMark & { number: number } }> = ({ mark }) => {
  const badge =
    'grid h-[22px] w-[22px] place-items-center rounded-full bg-[#003d8f] text-[13px] font-bold text-white shadow-[0_0_0_2px_#fff] max-sm:h-[17px] max-sm:w-[17px] max-sm:text-[11px]';
  if (mark.width === undefined || mark.height === undefined) {
    return (
      <span
        aria-hidden="true"
        className={cn(badge, 'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2')}
        style={at(mark)}
      >
        {mark.number}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute rounded-[7px] border-[2.5px] border-[#003d8f] shadow-[0_0_0_1.5px_#fff]"
      style={{ ...at(mark), width: `${mark.width}%`, height: `${mark.height}%` }}
    >
      <span className={cn(badge, 'absolute -top-[11px] -right-[9px]')}>{mark.number}</span>
    </span>
  );
};

const Pin: React.FC<{ pin: ConceptPin; isHighlighted: boolean; label: string }> = ({
  pin,
  isHighlighted,
  label,
}) => (
  <button
    type="button"
    aria-label={label}
    onClick={() => {
      const card = document.querySelector<HTMLElement>(`#${CSS.escape(pinCardId(pin.id))}`);
      card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card?.focus({ preventScroll: true });
    }}
    className={cn(
      pinClassName,
      pinColorClassNames[pin.closed === undefined ? 'open' : 'closed'],
      'absolute -translate-x-1/2 -translate-y-1/2 shadow-[0_0_0_2px_#fff,0_2px_6px_#0005]',
      isHighlighted && 'outline-[3px] outline-offset-[3px] outline-[#003d8f] outline-solid',
    )}
    style={at(pin)}
  >
    {pin.number}
  </button>
);

/**
 * A picture people comment on: a click puts a numbered comment on the spot. With the keyboard the
 * arrow keys move the spot and Enter places it.
 */
export const CommentPicture: React.FC<{
  picture: ConceptPicture;
  marks?: (ConceptMark & { number: number })[];
  /** a picture that left the page shows its comments and takes no new ones */
  isFormer?: boolean;
}> = ({ picture, marks = [], isFormer = false }) => {
  const { page, feedback, drafts, highlightedPin } = useConcept();
  const [cursor, setCursor] = useState<{ x: number; y: number }>();
  const { slug, locale } = page;
  const size = page.dimensions[picture.key];

  if (size === undefined) {
    return (
      <p className="border-line bg-quiet rounded-[8px] border border-dashed px-[14px] py-[30px] text-center text-[14px]">
        {conceptText('missingPicture', locale, { key: picture.key })}
      </p>
    );
  }

  const takesComments = !page.isPreview && !isFormer;
  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- only for who may see the page
    <img
      src={pictureUrl(slug, picture.key, 'page')}
      alt={takesComments ? '' : picture.caption}
      width={size.width}
      height={size.height}
      loading="lazy"
      className="block h-auto w-full rounded-[8px] border border-[#cfd9d3]"
    />
  );

  const place = (spot: { x: number; y: number }): void => {
    setCursor(undefined);
    drafts.openSpot({ picture: picture.key, x: inPicture(spot.x), y: inPicture(spot.y) });
  };
  const placeByClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    // Enter and Space arrive as a click without a position
    if (event.detail === 0) {
      place(cursor ?? MIDDLE);
      return;
    }
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    place({
      x: ((event.clientX - left) / width) * 100,
      y: ((event.clientY - top) / height) * 100,
    });
  };
  const moveCursor = (event: React.KeyboardEvent): void => {
    const direction = ARROWS[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    const by = event.shiftKey ? LARGE_STEP : STEP;
    setCursor((current) => {
      const { x, y } = current ?? MIDDLE;
      return { x: inPicture(x + direction.x * by), y: inPicture(y + direction.y * by) };
    });
  };

  const { spot } = drafts;
  const isSpotHere = spot?.picture === picture.key && drafts.texts[SPOT_DRAFT] !== undefined;

  return (
    <figure id={pictureElementId(picture.key)} className="scroll-mt-[20px]">
      <div className="relative">
        {takesComments ? (
          <button
            type="button"
            aria-label={conceptText('commentPicture', locale, { caption: picture.caption })}
            className="block w-full cursor-crosshair! rounded-[8px]"
            onClick={placeByClick}
            onKeyDown={moveCursor}
            onBlur={() => setCursor(undefined)}
          >
            {image}
          </button>
        ) : (
          image
        )}
        {marks.map((mark, index) => (
          <StepMark key={index} mark={mark} />
        ))}
        {feedback.pins
          .filter((pin) => pin.picture === picture.key)
          .map((pin) => (
            <Pin
              key={pin.id}
              pin={pin}
              isHighlighted={pin.id === highlightedPin}
              label={conceptText('pin', locale, { n: pin.number })}
            />
          ))}
        {isSpotHere && (
          <span
            aria-hidden="true"
            className={cn(
              pinClassName,
              pinColorClassNames.open,
              'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 shadow-[0_0_0_2px_#fff,0_2px_6px_#0005]',
            )}
            style={at(spot)}
          >
            +
          </span>
        )}
        {cursor !== undefined && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#8a4b00] shadow-[0_0_0_2px_#fff]"
            style={at(cursor)}
          />
        )}
      </div>
      {picture.caption !== '' && (
        <figcaption className={cn(mutedClassName, 'mt-[5px] text-[14px] leading-[1.45]')}>
          {picture.caption}
        </figcaption>
      )}
    </figure>
  );
};
