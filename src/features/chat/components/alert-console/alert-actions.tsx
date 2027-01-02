'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button, buttonVariants } from '@/components/ui/buttons/button';
import { ListRow } from '@/components/ui/list-row';
import { toast } from '@/components/ui/toast';
import { AddMemberSheet } from '@/features/chat/components/alert-console/add-member-sheet';
import { CallReporterButton } from '@/features/chat/components/alert-console/alert-reporter-card';
import { useAlertReporter } from '@/features/chat/hooks/use-alert-reporter';
import type { Locale, StaticTranslationString } from '@/types/types';
import { mapPositionHref } from '@/utils/map-position';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type { LucideIcon } from 'lucide-react';
import { Copy, EllipsisVertical, Lock, LockOpen, Navigation, UserPlus } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useRef, useState } from 'react';

const texts = {
  navigate: { de: 'Navigieren', en: 'Navigate', fr: 'Itinéraire' },
  navigateDetail: {
    de: 'Der Weg auf der Karte',
    en: 'The way there on the map',
    fr: 'Le chemin sur la carte',
  },
  close: { de: 'Abschliessen', en: 'Close', fr: 'Clore' },
  closeRow: { de: 'Alarm abschliessen', en: 'Close the alert', fr: 'Clore l’alerte' },
  closeDetail: {
    de: 'Sperrt den Chat für alle. Wiederöffnen geht jederzeit.',
    en: 'Locks the chat for everybody. It can be reopened at any time.',
    fr: 'Verrouille le chat pour tout le monde. Il peut être rouvert à tout moment.',
  },
  closeQuestion: {
    de: 'Alarm von {name} abschliessen?',
    en: 'Close the alert of {name}?',
    fr: 'Clore l’alerte de {name} ?',
  },
  closeConsequence: {
    de: 'Niemand kann mehr in den Chat schreiben, auch {name} nicht. Du kannst den Alarm jederzeit wiederöffnen.',
    en: 'Nobody can write in the chat any more, {name} included. You can reopen the alert at any time.',
    fr: 'Plus personne ne peut écrire dans le chat, {name} compris. Tu peux rouvrir l’alerte à tout moment.',
  },
  reopen: { de: 'Wiederöffnen', en: 'Reopen', fr: 'Rouvrir' },
  reopenRow: { de: 'Alarm wiederöffnen', en: 'Reopen the alert', fr: 'Rouvrir l’alerte' },
  reopenDetail: {
    de: '{name} kann dann wieder schreiben.',
    en: '{name} can write again then.',
    fr: '{name} pourra de nouveau écrire.',
  },
  reopenQuestion: {
    de: 'Alarm von {name} wiederöffnen?',
    en: 'Reopen the alert of {name}?',
    fr: 'Rouvrir l’alerte de {name} ?',
  },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  failed: {
    de: 'Das ging nicht. Versuche es nochmals.',
    en: 'That did not work. Please try again.',
    fr: "Cela n'a pas marché. Réessaie.",
  },
  addPerson: { de: 'Person hinzufügen', en: 'Add a person', fr: 'Ajouter une personne' },
  addPersonDetail: {
    de: 'Z.B. die Sanität, die unterwegs ist',
    en: 'E.g. the first aiders on their way',
    fr: 'P. ex. les samaritains en route',
  },
  copyCoordinates: {
    de: 'Koordinaten kopieren',
    en: 'Copy the coordinates',
    fr: 'Copier les coordonnées',
  },
  copied: { de: 'Koordinaten kopiert', en: 'Coordinates copied', fr: 'Coordonnées copiées' },
  more: { de: 'Weitere Aktionen', en: 'More actions', fr: 'Autres actions' },
} satisfies Record<string, StaticTranslationString>;

/** Fills in whose alert it is; a function, as a name may hold a `$`. */
const withName = (text: string, name: string): string => text.replace('{name}', () => name);

interface AlertActionProperties {
  chatId: string;
  /** whose alert it is, short */
  name: string;
  location: { latitude: number; longitude: number } | undefined;
  isClosed: boolean;
  /** whether the user answers, calls and closes, as the Einsatzzentrale does */
  canHandle: boolean;
  onClose: () => Promise<void>;
  onReopen: () => Promise<void>;
  locale: Locale;
}

/** Asks before it closes or reopens, with whose alert it is in the question. */
const StatusDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isClosed: boolean;
  name: string;
  onConfirm: () => void;
  locale: Locale;
}> = ({ open, onOpenChange, isClosed, name, onConfirm, locale }) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {withName((isClosed ? texts.reopenQuestion : texts.closeQuestion)[locale], name)}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {withName((isClosed ? texts.reopenDetail : texts.closeConsequence)[locale], name)}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{texts.cancel[locale]}</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>
          {isClosed ? <LockOpen aria-hidden="true" /> : <Lock aria-hidden="true" />}
          {(isClosed ? texts.reopen : texts.close)[locale]}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

/** Closing or reopening, after the question, with a toast when it fails. */
const useStatusChange = ({
  isClosed,
  onClose,
  onReopen,
  locale,
}: Pick<AlertActionProperties, 'isClosed' | 'onClose' | 'onReopen' | 'locale'>): {
  isAsking: boolean;
  ask: () => void;
  setAsking: (open: boolean) => void;
  confirm: () => void;
} => {
  const [isAsking, setIsAsking] = useState(false);
  const confirm = (): void => {
    (isClosed ? onReopen() : onClose()).catch((error: unknown) => {
      toast.error(userErrorMessage(error, locale, {}, texts.failed));
    });
  };
  return { isAsking, ask: () => setIsAsking(true), setAsking: setIsAsking, confirm };
};

const ActionRow: React.FC<{
  icon: LucideIcon;
  title: string;
  detail?: string;
  onClick?: () => void;
  href?: string;
  className?: string;
}> = ({ icon: Icon, title, detail, onClick, href, className }) => {
  const content = (
    <>
      <Icon className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-green-900">{title}</span>
        {detail !== undefined && <span className="block text-[13px] text-green-700">{detail}</span>}
      </span>
    </>
  );
  const rowClassName = cn('-mx-5 w-[calc(100%+2.5rem)] px-5', className);
  if (href !== undefined) {
    return (
      <ListRow href={href} className={rowClassName}>
        {content}
      </ListRow>
    );
  }
  return (
    <ListRow onClick={onClick} className={rowClassName}>
      {content}
    </ListRow>
  );
};

/**
 * The ⋯ of an alert: what is done with it less often than calling. On a phone closing sits here;
 * on a desktop, where the button row has room for it, the way on the map does instead.
 */
export const AlertMoreActions: React.FC<AlertActionProperties & { className?: string }> = ({
  className,
  ...properties
}) => {
  const { chatId, name, location, isClosed, canHandle, locale } = properties;
  const buttonReference = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const status = useStatusChange(properties);

  // a reader without a place has nothing to do here
  if (!canHandle && location === undefined) return <></>;

  const copyCoordinates = (): void => {
    if (location === undefined) return;
    const text = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
    setIsOpen(false);
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(texts.copied[locale]))
      .catch(() => toast.info(text));
  };

  return (
    <>
      <button
        ref={buttonReference}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={texts.more[locale]}
        className={cn(
          'focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900',
          className,
        )}
      >
        <EllipsisVertical className="h-[22px] w-[22px]" aria-hidden="true" />
      </button>
      <BottomSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={texts.more[locale]}
        hideTitle
        anchor={buttonReference}
      >
        {canHandle && !isClosed && (
          <ActionRow
            icon={UserPlus}
            title={texts.addPerson[locale]}
            detail={texts.addPersonDetail[locale]}
            onClick={() => {
              setIsOpen(false);
              setIsAdding(true);
            }}
          />
        )}
        {location !== undefined && (
          <>
            <ActionRow
              icon={Navigation}
              title={texts.navigate[locale]}
              detail={texts.navigateDetail[locale]}
              href={mapPositionHref(location.latitude, location.longitude)}
              className="hidden xl:flex"
            />
            <ActionRow
              icon={Copy}
              title={texts.copyCoordinates[locale]}
              detail={`${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`}
              onClick={copyCoordinates}
            />
          </>
        )}
        {canHandle && (
          <ActionRow
            icon={isClosed ? LockOpen : Lock}
            title={(isClosed ? texts.reopenRow : texts.closeRow)[locale]}
            detail={withName((isClosed ? texts.reopenDetail : texts.closeDetail)[locale], name)}
            onClick={() => {
              setIsOpen(false);
              status.ask();
            }}
            className="xl:hidden"
          />
        )}
      </BottomSheet>
      <AddMemberSheet
        chatId={chatId}
        locale={locale}
        open={isAdding}
        onOpenChange={setIsAdding}
        anchor={buttonReference}
      />
      <StatusDialog
        open={status.isAsking}
        onOpenChange={status.setAsking}
        isClosed={isClosed}
        name={name}
        onConfirm={status.confirm}
        locale={locale}
      />
    </>
  );
};

/** Reopens a closed alert after the question, from the notice that stands for its composer. */
export const ReopenAlertButton: React.FC<AlertActionProperties> = (properties) => {
  const { name, isClosed, locale } = properties;
  const status = useStatusChange(properties);
  return (
    <>
      <Button variant="outlined" size="touch" className="w-full" onClick={status.ask}>
        <LockOpen aria-hidden="true" />
        {texts.reopen[locale]}
      </Button>
      <StatusDialog
        open={status.isAsking}
        onOpenChange={status.setAsking}
        isClosed={isClosed}
        name={name}
        onConfirm={status.confirm}
        locale={locale}
      />
    </>
  );
};

/**
 * The row under the map strip: calling as the one primary action for the Einsatzzentrale, the way
 * there on a phone, and closing on a desktop; a closed alert is reopened where its composer was.
 * Readers get the way there alone.
 */
export const AlertActionBar: React.FC<AlertActionProperties> = (properties) => {
  const { chatId, name, location, isClosed, canHandle, locale } = properties;
  const status = useStatusChange(properties);
  const reporter = useAlertReporter(chatId);
  if (!canHandle && location === undefined) return <></>;
  // while the number loads, the call keeps its place; without a number and a place, a phone has
  // nothing to show here, as closing sits in the ⋯
  const hasCall = canHandle && (reporter === undefined || typeof reporter.phoneNumber === 'string');
  const showsOnPhone = hasCall || location !== undefined;
  const showsOnDesktop = !canHandle || hasCall || !isClosed;

  const buttonClassName = 'min-w-0 flex-1';
  return (
    <div
      className={cn('border-line gap-2 border-b bg-white px-4 py-3', {
        flex: showsOnPhone,
        hidden: !showsOnPhone,
        'xl:flex': showsOnDesktop,
        'xl:hidden': !showsOnDesktop,
      })}
    >
      {canHandle && (
        <CallReporterButton chatId={chatId} locale={locale} className={buttonClassName} />
      )}
      {location !== undefined && (
        <Link
          href={mapPositionHref(location.latitude, location.longitude)}
          className={cn(buttonVariants({ variant: 'outlined', size: 'touch' }), buttonClassName, {
            'xl:hidden': canHandle,
          })}
        >
          <Navigation aria-hidden="true" />
          {texts.navigate[locale]}
        </Link>
      )}
      {canHandle && !isClosed && (
        <button
          type="button"
          onClick={status.ask}
          className={cn(
            buttonVariants({ variant: 'outlined', size: 'touch' }),
            buttonClassName,
            'hidden xl:inline-flex',
          )}
        >
          <Lock aria-hidden="true" />
          {texts.close[locale]}
        </button>
      )}
      <StatusDialog
        open={status.isAsking}
        onOpenChange={status.setAsking}
        isClosed={isClosed}
        name={name}
        onConfirm={status.confirm}
        locale={locale}
      />
    </div>
  );
};
