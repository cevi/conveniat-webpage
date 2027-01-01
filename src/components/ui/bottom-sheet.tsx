'use client';

import type { PeekSheetProperties } from '@/components/ui/peek-sheet';
import { PeekSheet } from '@/components/ui/peek-sheet';
import { useAnchoredPosition } from '@/hooks/use-anchored-position';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { fitToVisualViewport } from '@/utils/fit-to-visual-viewport';
import { cn } from '@/utils/tailwindcss-override';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { PanInfo } from 'framer-motion';
import { motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import type React from 'react';
import { useRef, type RefObject } from 'react';

const closeLabel: StaticTranslationString = {
  de: 'Schliessen',
  en: 'Close',
  fr: 'Fermer',
};

/** A popup fades in where it is; a sheet comes up from below. */
const motionFrom = (popup: boolean): { opacity?: number; y: number | string } =>
  popup ? { opacity: 0, y: -4 } : { y: '100%' };

const motionDuration = (popup: boolean): number => (popup ? 0.12 : 0.24);

/** how far, or how fast, the sheet has to be pulled down before it lets go */
const CLOSE_OFFSET = 96;
const CLOSE_VELOCITY = 500;

interface SheetTitleProperties {
  title: string;
  /** a ✕ beside the title; a sheet that ends in its own "Abbrechen" can leave it out */
  showClose?: boolean | undefined;
  /** before the title, e.g. the avatar of the chat a sheet of actions is about */
  leading?: React.ReactNode;
  /**
   * after the title, before the ✕: a quiet action on the whole sheet that is always there, like
   * "Zurücksetzen" of a filter, so the sheet keeps its height whether it applies or not
   */
  trailing?: React.ReactNode;
  /** a smaller line under the title, e.g. "Gruppe · stummgeschaltet" */
  description?: string | undefined;
}

const SheetTitleRow: React.FC<SheetTitleProperties> = ({
  title,
  showClose = true,
  leading,
  trailing,
  description,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  return (
    <div className="flex min-h-11 items-center gap-3 px-5 pt-1 pb-2">
      {leading}
      <div className="min-w-0 flex-1">
        <DialogPrimitive.Title
          className={
            description === undefined && leading === undefined
              ? 'font-heading text-heading text-[22px] leading-7 font-extrabold'
              : 'font-heading text-heading truncate text-[17px] leading-6 font-bold'
          }
        >
          {title}
        </DialogPrimitive.Title>
        {description !== undefined && (
          <DialogPrimitive.Description className="truncate text-[13px] text-green-700">
            {description}
          </DialogPrimitive.Description>
        )}
      </div>
      {trailing}
      {showClose && (
        <DialogPrimitive.Close
          aria-label={closeLabel[locale]}
          className="focus-visible:focus-surface bg-quiet hover:bg-chip flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900 transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </DialogPrimitive.Close>
      )}
    </div>
  );
};

interface ModalSheetProperties extends SheetTitleProperties {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** stays at the foot of the sheet while its content scrolls, e.g. the action it ends in */
  footer?: React.ReactNode;
  /**
   * names the sheet for screen readers only, where its content says what it is about, e.g. the
   * message a sheet of message actions shows at its top
   */
  hideTitle?: boolean;
  /** On a desktop, open as a popup under this element, usually the button that opens it. */
  anchor?: RefObject<HTMLElement | null>;
  /**
   * keeps the sheet at its full height whatever its content, for content that changes while the
   * sheet is open, like a search that filters a list or tabs, so the sheet does not jump with it
   */
  fullHeight?: boolean;
  children: React.ReactNode;
}

const ModalSheet: React.FC<ModalSheetProperties> = ({
  open,
  onOpenChange,
  title,
  showClose,
  footer,
  leading,
  trailing,
  description,
  hideTitle = false,
  anchor,
  fullHeight = false,
  children,
}) => {
  const isDesktop = useIsDesktop();
  const popup = anchor !== undefined && isDesktop;
  const position = useAnchoredPosition(popup ? anchor : undefined, open);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion() ?? false;
  // Radix hands focus back to a Dialog.Trigger only, and these sheets open from a long press, a
  // row's button or a key, so the sheet remembers what had focus itself
  const openerReference = useRef<HTMLElement | undefined>(undefined);
  // whether the last input before the sheet closed was a finger or a mouse rather than a key:
  // after typing in the sheet's search, Chromium would otherwise ring the opener after a tap
  const closedByPointerReference = useRef(false);

  const onDragEnd = (_: unknown, info: PanInfo): void => {
    if (info.offset.y > CLOSE_OFFSET || info.velocity.y > CLOSE_VELOCITY) onOpenChange(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* a popup leaves the page as it is; a click beside it still closes it */}
        <DialogPrimitive.Overlay
          className={cn('fixed inset-0 z-[200]', popup ? 'bg-transparent' : 'bg-green-900/40')}
        />
        <DialogPrimitive.Content
          asChild
          // the title names the sheet; a description is read with it where there is one
          {...(description === undefined ? { 'aria-describedby': undefined } : {})}
          onOpenAutoFocus={() => {
            closedByPointerReference.current = false;
            const opener = document.activeElement;
            openerReference.current =
              opener instanceof HTMLElement && opener !== document.body ? opener : undefined;
          }}
          onCloseAutoFocus={(event) => {
            const opener = openerReference.current;
            if (opener?.isConnected !== true) return;
            event.preventDefault();
            // `focusVisible` is not in TypeScript's DOM types yet; a browser without it ignores it
            const options: FocusOptions & { focusVisible: boolean } = {
              preventScroll: true,
              focusVisible: !closedByPointerReference.current,
            };
            opener.focus(options);
          }}
          onPointerDownOutside={() => {
            closedByPointerReference.current = true;
          }}
          onPointerDownCapture={() => {
            closedByPointerReference.current = true;
          }}
          onKeyDownCapture={() => {
            closedByPointerReference.current = false;
          }}
        >
          <motion.div
            // the keyboard only shrinks the visual viewport, so the sheet follows it rather than
            // the bottom of the page, which stays behind the keyboard with its search and button
            ref={fitToVisualViewport}
            className={cn(
              'fixed z-[201] flex flex-col bg-white focus:outline-none',
              popup
                ? // as wide as `POPUP_WIDTH_REM` in `useAnchoredPosition` says
                  'border-line w-[min(30rem,calc(100vw-1rem))] rounded-[14px] border pt-3 shadow-xl'
                : 'inset-x-0 bottom-[var(--visual-viewport-bottom,0px)] mx-auto max-h-[calc(var(--visual-viewport-height,100dvh)*0.9)] w-full max-w-xl rounded-t-[24px] pb-[env(safe-area-inset-bottom)]',
              !popup && fullHeight && 'h-[calc(var(--visual-viewport-height,100dvh)*0.9)]',
              // measured once it is open: unseen until it knows where its button is
              popup && position === undefined && 'invisible',
            )}
            style={
              popup && position !== undefined
                ? {
                    top: position.top,
                    bottom: position.bottom,
                    right: position.right,
                    maxHeight: position.maxHeight,
                  }
                : {}
            }
            initial={reduceMotion ? false : motionFrom(popup)}
            animate={popup ? { opacity: 1, y: 0 } : { y: 0 }}
            transition={{
              type: 'tween',
              duration: reduceMotion ? 0 : motionDuration(popup),
              ease: 'easeOut',
            }}
            drag={popup ? false : 'y'}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            {/* the grabber and the title row are where a thumb pulls the sheet down */}
            <div
              className="shrink-0 touch-none"
              onPointerDown={(event) => {
                if (!popup) dragControls.start(event);
              }}
            >
              {!popup && (
                <div className="flex justify-center pt-2 pb-1">
                  <span aria-hidden="true" className="bg-rail h-1 w-9 rounded-full" />
                </div>
              )}
              {hideTitle ? (
                <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
              ) : (
                <SheetTitleRow
                  title={title}
                  description={description}
                  leading={leading}
                  trailing={trailing}
                  showClose={showClose}
                />
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
              {children}
            </div>

            {footer !== undefined && (
              <div className="border-line shrink-0 border-t px-5 py-3">{footer}</div>
            )}
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

type ModalProperties = ModalSheetProperties & { modal?: true };
type NonModalProperties = Omit<PeekSheetProperties, 'header'> &
  Pick<SheetTitleProperties, 'title' | 'description' | 'leading' | 'showClose'> & { modal: false };

const isNonModal = (
  properties: ModalProperties | NonModalProperties,
): properties is NonModalProperties => properties.modal === false;

/**
 * A sheet that slides up from the bottom, for a choice or a set of filters that belongs to the
 * page underneath: the page stays in sight, dimmed. It closes with its ✕, a tap on the dimmed
 * page, Escape, or by pulling it down at its grabber. Focus stays inside while it is open and
 * returns to what opened it.
 *
 * Given an `anchor`, the same sheet opens on a desktop as a popup under that element, the
 * button that opened it, with the same title, content and footer; on a phone it stays a sheet.
 * The one component for both, so a choice reads alike on every screen.
 *
 * With `modal={false}` it is about something on a page that stays in use, like a place on the map:
 * nothing is dimmed, and the page above it takes every touch. It opens at its peek, which ends with
 * the part of the content marked by `SHEET_PEEK_ATTRIBUTE`. It is pulled up to half and full height
 * as far as there is more to show, and closes with its ✕, Escape or by pulling it down; a sheet
 * that is the page's own list, always there, leaves the ✕ out with `showClose={false}`. From
 * Tailwind's `xl` up it is a panel docked to the left of the page's positioned container.
 */
export const BottomSheet: React.FC<ModalProperties | NonModalProperties> = (properties) => {
  if (!isNonModal(properties)) return <ModalSheet {...properties} />;
  const { title, description, leading, showClose, ...sheet } = properties;
  return (
    <PeekSheet
      {...sheet}
      header={
        <SheetTitleRow
          title={title}
          description={description}
          leading={leading}
          showClose={showClose}
        />
      }
    />
  );
};
