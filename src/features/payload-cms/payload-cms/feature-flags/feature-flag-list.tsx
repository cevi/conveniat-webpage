'use client';

import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { featureFlagTexts as texts } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-page-texts';
import type { FeatureFlagSwitch } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-switches';
import {
  FEATURE_FLAG_GROUPS,
  toSwitchState,
} from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-switches';
import { FlagPanel, FlagRow } from '@/features/payload-cms/payload-cms/feature-flags/flag-panel';
import { GuideLink } from '@/features/payload-cms/payload-cms/feature-flags/guide-link';
import type { FeatureFlagName, FeatureFlagValues } from '@/lib/feature-flags';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Banner, toast } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { startTransition, useOptimistic, useState } from 'react';

const COLUMNS =
  'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_7rem_5.5rem]';

const withName = (text: string, name: string): string => text.replace('{name}', () => name);

const Switch: React.FC<{
  name: string;
  isOn: boolean;
  isDisabled: boolean;
  onClick: () => void;
  locale: Locale;
}> = ({ name, isOn, isDisabled, onClick, locale }) => (
  <span className="flex items-center justify-end gap-2.5">
    <span className={isOn ? 'font-semibold' : 'text-(--theme-elevation-600)'}>
      {texts[isOn ? 'on' : 'off'][locale]}
    </span>
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={name}
      disabled={isDisabled}
      onClick={onClick}
      className={cn(
        // the area to tap is taller than the switch
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-0 bg-(--theme-elevation-300) p-0.5 before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--theme-success-500) disabled:cursor-not-allowed disabled:opacity-50",
        { 'bg-(--theme-success-600)': isOn },
      )}
    >
      <span
        className={cn('block size-5 rounded-full bg-white shadow transition-transform', {
          'translate-x-5': isOn,
        })}
      />
    </button>
  </span>
);

/** What the confirmation is open for. */
interface Question {
  flag: FeatureFlagSwitch;
  turnOn: boolean;
}

/** Asks for one switch and saves it, and nothing else with it. */
const SwitchConfirmation: React.FC<{
  question: Question;
  url: string;
  onClose: () => void;
  onSaved: (question: Question) => void;
  locale: Locale;
}> = ({ question, url, onClose, onSaved, locale }) => {
  const { flag, turnOn } = question;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const save = async (): Promise<void> => {
    setIsSubmitting(true);
    setHasFailed(false);
    try {
      await fetchJson(url, 'POST', { [flag.name]: toSwitchState(flag.name, turnOn) });
    } catch (error: unknown) {
      console.error(error);
      setHasFailed(true);
      setIsSubmitting(false);
      return;
    }
    onSaved(question);
  };

  return (
    <ConfirmationModal
      isOpen
      onClose={onClose}
      onConfirm={save}
      title={withName(texts[turnOn ? 'askOn' : 'askOff'][locale], flag.label[locale])}
      message={
        turnOn
          ? texts.appliesToAll[locale]
          : `${flag.whenOff[locale]}\n\n${texts.appliesToAll[locale]}`
      }
      isSubmitting={isSubmitting}
      confirmLabel={texts[turnOn ? 'switchOn' : 'switchOff'][locale]}
      submittingText={texts.saving[locale]}
      confirmVariant={turnOn ? 'primary' : 'danger'}
      locale={locale}
    >
      {hasFailed ? (
        <div role="alert">
          <Banner type="error">{texts.failed[locale]}</Banner>
        </div>
      ) : undefined}
    </ConfirmationModal>
  );
};

/** The switches of the app. Each asks, then saves itself. */
export const FeatureFlagList: React.FC<{
  values: FeatureFlagValues;
  /** who changed a flag last and when, in words */
  changes: Partial<Record<string, { date: string; person: string }>>;
  canSwitch: boolean;
  /** where the flags are saved */
  url: string;
  guideUrl: string | undefined;
  locale: Locale;
}> = ({ values: loadedValues, changes, canSwitch, url, guideUrl, locale }) => {
  const router = useRouter();
  const [question, setQuestion] = useState<Question>();
  // shows a saved switch until the page has loaded again with it
  const [values, showSaved] = useOptimistic(
    loadedValues,
    (shown, [name, value]: [FeatureFlagName, boolean]) => ({ ...shown, [name]: value }),
  );

  const handleSaved = ({ flag, turnOn }: Question): void => {
    setQuestion(undefined);
    toast.success(withName(texts[turnOn ? 'isOn' : 'isOff'][locale], flag.label[locale]));
    startTransition(() => {
      showSaved([flag.name, toSwitchState(flag.name, turnOn)]);
      router.refresh();
    });
  };

  return (
    <>
      {FEATURE_FLAG_GROUPS.map(({ title, switches }) => (
        <FlagPanel
          key={title.de}
          title={title[locale]}
          headings={[texts.whenOff[locale], texts.changed[locale]]}
          columns={COLUMNS}
        >
          {switches
            .filter(({ parent }) => parent === undefined || toSwitchState(parent, values[parent]))
            .map((flag) => {
              const name = flag.label[locale];
              const isOn = toSwitchState(flag.name, values[flag.name]);
              const change = changes[flag.name];
              const isNested = flag.parent !== undefined;
              return (
                <FlagRow key={flag.name} columns={COLUMNS}>
                  <div className={cn('flex min-w-0 items-center gap-1.5', { 'pl-5': isNested })}>
                    <span className="font-semibold">{name}</span>
                    {flag.hint !== undefined && (
                      <InfoHint locale={locale}>{flag.hint[locale]}</InfoHint>
                    )}
                    <GuideLink
                      guideUrl={guideUrl}
                      section={flag.guide}
                      name={name}
                      locale={locale}
                    />
                  </div>
                  <div
                    className={cn('text-(--theme-elevation-600) max-md:order-3 max-md:col-span-2', {
                      'max-md:pl-5': isNested,
                    })}
                  >
                    <span className="md:hidden">{texts.whenOff[locale]}: </span>
                    {flag.whenOff[locale]}
                  </div>
                  <div className="min-w-0 text-sm text-(--theme-elevation-600) max-md:hidden">
                    {change === undefined ? (
                      <span className="text-(--theme-elevation-400)">–</span>
                    ) : (
                      <>
                        {change.date}
                        <span className="block break-words">{change.person}</span>
                      </>
                    )}
                  </div>
                  <Switch
                    name={name}
                    isOn={isOn}
                    isDisabled={!canSwitch}
                    onClick={() => setQuestion({ flag, turnOn: !isOn })}
                    locale={locale}
                  />
                </FlagRow>
              );
            })}
        </FlagPanel>
      ))}
      {question !== undefined && (
        <SwitchConfirmation
          question={question}
          url={url}
          onClose={() => setQuestion(undefined)}
          onSaved={handleSaved}
          locale={locale}
        />
      )}
    </>
  );
};
