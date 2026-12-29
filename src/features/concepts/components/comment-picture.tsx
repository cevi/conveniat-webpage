'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  changeClassNames,
  mutedClassName,
  pinClassName,
  pinColorClassNames,
  stepNumberClassName,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { EditableText } from '@/features/concepts/components/editable-text';
import { PictureDialog } from '@/features/concepts/components/picture-dialog';
import { InlineText, opensNewTab } from '@/features/concepts/components/rich-text';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptMark, ConceptPicture, ConceptPin } from '@/features/concepts/types';
import { SPOT_DRAFT } from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import { ArrowUpRight } from 'lucide-react';
import type React from 'react';
import { useState, useSyncExternalStore } from 'react';

export const pictureUrl = (slug: string, key: string, size: 'page' | 'still'): string =>
  `/api/concepts/${slug}/images/${key}${size === 'page' ? '' : `?size=${size}`}`;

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
  const badge = cn(
    stepNumberClassName,
    'shadow-[0_0_0_2px_#fff] max-sm:h-[17px] max-sm:w-[17px] max-sm:text-[11px]',
  );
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
      className="pointer-events-none absolute rounded-[7px] border-2 border-[#5f8bd0] shadow-[0_0_0_1.5px_#fff]"
      style={{ ...at(mark), width: `${mark.width}%`, height: `${mark.height}%` }}
    >
      <span className={cn(badge, 'absolute -top-[11px] -right-[9px]')}>{mark.number}</span>
    </span>
  );
};

/** Puts the tip of a bubble on its spot. At the top and the right edge it stays in the picture. */
const tipAt = ({ x, y }: { x: number; y: number }): React.CSSProperties => ({
  left: `min(${x}%, 100% - 26px)`,
  top: `max(${y}%, 26px)`,
});
const pinOnPictureClassName =
  'absolute z-1 -translate-y-full shadow-[0_0_0_2px_#fff,0_2px_6px_#0005]';

const Pin: React.FC<{ pin: ConceptPin; isHighlighted: boolean; label: string }> = ({
  pin,
  isHighlighted,
  label,
}) => {
  const { showNote } = useConcept();
  return (
    <button
      type="button"
      data-pin={pin.id}
      aria-label={label}
      onClick={() => showNote(pin.id)}
      className={cn(
        pinClassName,
        pinColorClassNames[pin.closed === undefined ? 'open' : 'closed'],
        pinOnPictureClassName,
        // as large as a thumb where there is one
        'pointer-coarse:before:absolute pointer-coarse:before:-inset-[11px]',
        isHighlighted && 'outline-[3px] outline-offset-[3px] outline-[#cf6fa3] outline-solid',
      )}
      style={tipAt(pin)}
    >
      {pin.number}
    </button>
  );
};

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const onReducedMotion = (onChange: () => void): (() => void) => {
  const query = globalThis.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** Whether a GIF runs: until somebody says so, it does unless they asked for less motion. */
const usePlaying = (): { isPlaying: boolean; choice: boolean | undefined; toggle: () => void } => {
  const [choice, setChoice] = useState<boolean>();
  const isReduced = useSyncExternalStore(
    onReducedMotion,
    () => globalThis.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const isPlaying = choice ?? !isReduced;
  return { isPlaying, choice, toggle: () => setChoice(!isPlaying) };
};

type NumberedMark = ConceptMark & { number: number };

/** The picture itself with its marks and comments, and with a button that stops a GIF. */
const PictureFrame: React.FC<{
  picture: ConceptPicture;
  marks: NumberedMark[];
  /** what lies over the picture and takes the clicks beside the comments */
  renderSurface: (image: React.ReactNode) => React.ReactNode;
  /** the text for whoever does not see it, unless the button around it says it already */
  alt: string;
  children?: React.ReactNode;
}> = ({ picture, marks, renderSurface, alt, children }) => {
  const { page, feedback, openNote } = useConcept();
  const { isPlaying, choice, toggle } = usePlaying();
  const { slug, locale } = page;
  const size = page.dimensions[picture.key];

  if (size === undefined) {
    return (
      <p
        data-label
        className="border-line bg-quiet rounded-[8px] border border-dashed px-[14px] py-[30px] text-center text-[14px]"
      >
        {conceptText('missingPicture', locale, { key: picture.key })}
      </p>
    );
  }
  return (
    <>
      <div className="relative">
        {renderSurface(
          <picture>
            {size.isAnimated && choice === undefined && (
              <source media={REDUCED_MOTION} srcSet={pictureUrl(slug, picture.key, 'still')} />
            )}
            <img
              src={pictureUrl(
                slug,
                picture.key,
                size.isAnimated && choice === false ? 'still' : 'page',
              )}
              alt={alt}
              width={size.width}
              height={size.height}
              loading="lazy"
              className="block h-auto w-full rounded-[8px] border border-[#cfd9d3]"
            />
          </picture>,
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
              isHighlighted={pin.id === openNote}
              label={conceptText('pin', locale, { n: pin.number })}
            />
          ))}
        {children}
      </div>
      {size.isAnimated && (
        <button
          type="button"
          className={cn(textButtonClassName, 'relative z-1 text-left text-[#53655b]')}
          onClick={toggle}
        >
          {conceptText(isPlaying ? 'pauseGif' : 'playGif', locale)}
        </button>
      )}
    </>
  );
};

/**
 * The caption of a picture that leads somewhere. The link reaches over the whole figure, below the
 * comments, so the picture and its caption are one target for the mouse and the keyboard.
 */
const PictureLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => {
  const { locale } = useConcept().page;
  const isNewTab = opensNewTab(href);
  return (
    <a
      href={href}
      className="[overflow-wrap:anywhere] text-[#35598f] underline underline-offset-2 outline-none after:absolute after:-inset-[4px] after:rounded-[10px] after:outline-[#5f8bd0] hover:after:bg-[#5f8bd0]/10 focus-visible:after:outline-2"
      {...(isNewTab ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      {children}
      {isNewTab && (
        <>
          {/* the arrow never stands on a line of its own */}
          {'\u00A0'}
          <ArrowUpRight
            role="img"
            aria-label={conceptText('newTab', locale)}
            className="inline h-[0.95em] w-[0.95em] align-[-0.12em]"
          />
        </>
      )}
    </a>
  );
};

/**
 * A picture in the text. A click opens it large, where it can be commented on, or follows the link
 * the text gives it.
 */
export const CommentPicture: React.FC<{
  picture: ConceptPicture;
  marks?: NumberedMark[];
  /** a picture that left the page shows its comments and takes no new ones */
  isFormer?: boolean;
}> = ({ picture, marks = [], isFormer = false }) => {
  const { page, openPicture, shownPicture } = useConcept();
  const topicKey = page.pictures.find(({ key }) => key === picture.key)?.topicKey ?? '';
  const { href } = picture;
  const caption =
    picture.captionChange === undefined ? (
      picture.caption
    ) : (
      <InlineText nodes={picture.captionChange} />
    );
  return (
    <figure
      className="relative isolate"
      data-picture={picture.key}
      {...(picture.change === undefined ? {} : { 'data-change': picture.change })}
      // a picture that was taken out is no longer a part of the page
      {...(picture.change === 'removed' ? { 'data-label': true } : {})}
    >
      {picture.change !== undefined && (
        <p
          data-label
          className={cn(
            changeClassNames[picture.change],
            'mb-[5px] w-fit rounded-[5px] px-[8px] text-[13px] font-semibold no-underline',
          )}
        >
          {conceptText(picture.change === 'added' ? 'pictureAdded' : 'pictureRemoved', page.locale)}
        </p>
      )}
      <PictureFrame
        picture={picture}
        marks={marks}
        alt=""
        renderSurface={(image) =>
          href === undefined ? (
            <button
              type="button"
              aria-label={conceptText('openPicture', page.locale, { caption: picture.caption })}
              className="block w-full cursor-zoom-in rounded-[8px]"
              onClick={() => openPicture(picture.key)}
            >
              {image}
            </button>
          ) : (
            image
          )
        }
      />
      {(picture.caption !== '' || href !== undefined) && (
        <figcaption
          className={cn(
            mutedClassName,
            'mt-[5px] text-[14px] leading-[1.45] [overflow-wrap:anywhere]',
          )}
        >
          <EditableText topicKey={topicKey} source={picture.source} kind="line">
            {href === undefined ? (
              caption
            ) : (
              <PictureLink href={href}>{picture.caption === '' ? href : caption}</PictureLink>
            )}
          </EditableText>
        </figcaption>
      )}
      {shownPicture === picture.key && (
        <PictureDialog picture={picture} marks={marks} isFormer={isFormer} />
      )}
    </figure>
  );
};

/**
 * The open picture people comment on: a click puts a numbered comment on the spot. With the
 * keyboard the arrow keys move the spot and Enter places it.
 */
export const LargePicture: React.FC<{
  picture: ConceptPicture;
  marks: NumberedMark[];
  takesComments: boolean;
}> = ({ picture, marks, takesComments }) => {
  const { page, drafts } = useConcept();
  const [cursor, setCursor] = useState<{ x: number; y: number }>();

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
  const isSpotHere =
    takesComments && spot?.picture === picture.key && drafts.texts[SPOT_DRAFT] !== undefined;

  return (
    <PictureFrame
      picture={picture}
      marks={marks}
      alt={takesComments ? '' : picture.caption}
      renderSurface={(image) =>
        takesComments ? (
          <button
            type="button"
            aria-label={conceptText('commentPicture', page.locale, { caption: picture.caption })}
            className="block w-full cursor-crosshair! rounded-[8px]"
            onClick={placeByClick}
            onKeyDown={moveCursor}
            onBlur={() => setCursor(undefined)}
          >
            {image}
          </button>
        ) : (
          image
        )
      }
    >
      {isSpotHere && (
        <span
          aria-hidden="true"
          className={cn(
            pinClassName,
            pinColorClassNames.open,
            pinOnPictureClassName,
            'pointer-events-none',
          )}
          style={tipAt(spot)}
        >
          +
        </span>
      )}
      {cursor !== undefined && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#cf6fa3] shadow-[0_0_0_2px_#fff]"
          style={at(cursor)}
        />
      )}
    </PictureFrame>
  );
};
