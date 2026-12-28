'use client';

import { GUESTS_SEE_ANSWERS_BY_DEFAULT, MAX_GUEST_LINK_DAYS } from '@/features/concepts/constants';
import { requestGuestLinks } from '@/features/concepts/payload-cms/components/guest-link-request';
import { guestLinkTexts as texts } from '@/features/concepts/payload-cms/concept-admin-texts';
import type { GuestLinkSummary } from '@/features/concepts/payload-cms/concept-guest-link-endpoints';
import type { Locale } from '@/types/types';
import { campClockOf, campInstantOf } from '@/utils/camp-clock';
import { formatErrorText } from '@/utils/user-error-message';
import {
  Banner,
  Button,
  CheckboxInput,
  DatePicker,
  FieldLabel,
  TextInput,
  toast,
} from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

const DAY_MS = 24 * 60 * 60 * 1000;
const LAST_MINUTE_OF_DAY = 23 * 60 + 59;

/** Shows the address of a new link, which nobody can look up again. */
const NewLink: React.FC<{ label: string; url: string; locale: Locale; onDone: () => void }> = ({
  label,
  url,
  locale,
  onDone,
}) => {
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(url);
    toast.success(texts.copied[locale]);
  };
  return (
    <div className="flex max-w-2xl flex-col gap-5 pb-16">
      <TextInput
        path="guest-link-url"
        label={formatErrorText(texts.created[locale], { label })}
        value={url}
        readOnly
      />
      <Banner type="info">{texts.onlyOnce[locale]}</Banner>
      <div className="flex gap-3">
        <Button margin={false} onClick={() => void copy()}>
          {texts.copy[locale]}
        </Button>
        <Button margin={false} buttonStyle="secondary" onClick={onDone}>
          {texts.done[locale]}
        </Button>
      </div>
    </div>
  );
};

/** Asks for whom a guest link is and until when it works, then shows it once. */
export const GuestLinkForm: React.FC<{
  pageId: string;
  locale: Locale;
  onCreated: () => void;
  onDone: () => void;
}> = ({ pageId, locale, onCreated, onDone }) => {
  const [label, setLabel] = useState('');
  const [day, setDay] = useState(() => new Date(Date.now() + 30 * DAY_MS));
  const [lastDay] = useState(() => new Date(Date.now() + (MAX_GUEST_LINK_DAYS - 1) * DAY_MS));
  const [showAnswers, setShowAnswers] = useState<boolean>(GUESTS_SEE_ANSWERS_BY_DEFAULT);
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const create = async (): Promise<void> => {
    setIsBusy(true);
    setError(undefined);
    const endOfDay = campInstantOf(campClockOf(day).dayKey, LAST_MINUTE_OF_DAY) ?? day;
    const answer = await requestGuestLinks<{ link: GuestLinkSummary; url: string }>(
      `page/${pageId}`,
      locale,
      { label: label.trim(), expiresAt: endOfDay.toISOString(), showAnswers },
    );
    setIsBusy(false);
    if ('error' in answer) {
      setError(answer.error);
      return;
    }
    setUrl(answer.data.url);
    onCreated();
  };

  if (url !== undefined) return <NewLink label={label} url={url} locale={locale} onDone={onDone} />;

  return (
    <div className="flex max-w-2xl flex-col gap-6 pb-16">
      <TextInput
        path="guest-link-label"
        label={texts.label[locale]}
        description={texts.labelHint[locale]}
        value={label}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLabel(event.target.value)}
      />
      <div>
        <FieldLabel htmlFor="guest-link-expiry" label={texts.expires[locale]} />
        <DatePicker
          pickerAppearance="dayOnly"
          displayFormat="dd.MM.yyyy"
          value={day}
          minDate={new Date()}
          maxDate={lastDay}
          onChange={(date: Date | null) => {
            if (date !== null) setDay(date);
          }}
          overrides={{ id: 'guest-link-expiry' }}
        />
        <p className="mt-2 mb-0 text-xs text-(--theme-elevation-600)">
          {texts.expiresHint[locale]}
        </p>
      </div>
      <CheckboxInput
        id="guest-link-answers"
        label={texts.showAnswers[locale]}
        checked={showAnswers}
        onToggle={() => setShowAnswers((current) => !current)}
      />
      {error !== undefined && <Banner type="error">{error}</Banner>}
      <div className="flex gap-3">
        <Button
          margin={false}
          disabled={isBusy || label.trim() === ''}
          onClick={() => void create()}
        >
          {texts.create[locale]}
        </Button>
        <Button margin={false} buttonStyle="secondary" disabled={isBusy} onClick={onDone}>
          {texts.cancel[locale]}
        </Button>
      </div>
    </div>
  );
};
