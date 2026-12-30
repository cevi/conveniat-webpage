'use client';

import type { Course } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import { enrolPerson } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import {
  describeFreePlaces,
  enrolLabel,
  enrolledMessage,
  refusalMessage,
  participantsTexts as texts,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import { useUserSearch } from '@/features/payload-cms/payload-cms/components/shared/use-user-search';
import type { Locale } from '@/types/types';
import { formatUserFullName } from '@/utils/format-user-name';
import type { ReactSelectOption } from '@payloadcms/ui';
import { Banner, Button, Drawer, FieldLabel, ReactSelect, toast, useModal } from '@payloadcms/ui';
import { stringify } from 'qs-esm';
import type React from 'react';
import { useState } from 'react';
import type { OptionProps } from 'react-select';
import { components } from 'react-select';

const MAX_RESULTS = 20;

interface FoundUser {
  id: string;
  fullName?: string;
  nickname?: string | null;
  /** The names of the Höfe, which tell two people of the same name apart. */
  hoefe?: { name?: string }[];
}

interface PersonOption extends ReactSelectOption<string> {
  value: string;
  label: string;
  hoefe: string;
  /** What `react-select` reads to refuse an option. */
  isDisabled: boolean;
  /** Why it is refused. */
  note: string;
}

/** Every word has to match the name or the Ceviname, so "Ben Kakao" finds Ben Beispiel v/o Kakao. */
const toQuery = (term: string): string =>
  stringify({
    depth: 1,
    limit: MAX_RESULTS,
    select: { fullName: true, nickname: true, hoefe: true },
    populate: { hoefe: { name: true } },
    sort: 'fullName',
    where: {
      and: term
        .split(/\s+/)
        .filter((word) => word.toLowerCase() !== 'v/o')
        .map((word) => ({ or: [{ fullName: { like: word } }, { nickname: { like: word } }] })),
    },
  });

const PersonOptionRow: React.FC<OptionProps<PersonOption>> = ({ data, ...properties }) => (
  <components.Option {...properties} data={data}>
    <span className="flex items-center justify-between gap-3">
      <span>
        {data.label}
        <span className="block text-sm text-(--theme-elevation-600)">{data.hoefe}</span>
      </span>
      {data.isDisabled && (
        <span className="shrink-0 text-sm text-(--theme-elevation-500)">{data.note}</span>
      )}
    </span>
  </components.Option>
);

interface EnrolFormProperties {
  course: Course;
  enrolledIds: string[];
  /** How many places are left; undefined when the entry takes any number of people. */
  freePlaces: number | undefined;
  hidesHof: boolean;
  /** Reads the list again. */
  onEnrolled: () => Promise<void>;
  locale: Locale;
}

const EnrolForm: React.FC<EnrolFormProperties & { onClose: () => void }> = ({
  course,
  enrolledIds,
  freePlaces,
  hidesHof,
  onEnrolled,
  locale,
  onClose,
}) => {
  const { found, isLoading, search } = useUserSearch<FoundUser>(
    '/api',
    toQuery,
    texts.searchFailed[locale],
  );
  const [picked, setPicked] = useState<PersonOption[]>([]);
  const [refusals, setRefusals] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const options = found.map((user): PersonOption => {
    const name = formatUserFullName(user.fullName, user.nickname);
    return {
      value: user.id,
      label: name === '' ? texts.unknownName[locale] : name,
      hoefe: hidesHof ? '' : (user.hoefe ?? []).flatMap((hof) => hof.name ?? []).join(', '),
      isDisabled: enrolledIds.includes(user.id),
      note: texts.alreadyEnrolled[locale],
    };
  });
  const isTooMany = freePlaces !== undefined && picked.length > freePlaces;

  const enrol = async (): Promise<void> => {
    setIsBusy(true);
    const refused: PersonOption[] = [];
    const messages: string[] = [];
    // one after the other: each one takes a place, and the server counts them
    for (const person of picked) {
      const refusal = await enrolPerson(course, person.value);
      if (refusal === undefined) continue;
      refused.push(person);
      messages.push(refusalMessage(person.label, refusal.reason, refusal.conflict, locale));
    }
    const enrolledCount = picked.length - refused.length;
    if (enrolledCount > 0) toast.success(enrolledMessage(enrolledCount, locale));
    await onEnrolled();
    setPicked(refused);
    setRefusals(messages);
    setIsBusy(false);
    if (refused.length === 0) onClose();
  };

  return (
    <div className="flex max-w-2xl flex-col gap-5 pb-16">
      {freePlaces !== undefined && (
        <p className="m-0 text-(--theme-elevation-600)" role="status">
          {describeFreePlaces(freePlaces, picked.length, locale)}
        </p>
      )}
      <div>
        <FieldLabel htmlFor="participants-enrol" label={texts.people[locale]} />
        <ReactSelect
          inputId="participants-enrol"
          isMulti
          isClearable
          isSearchable
          disabled={isBusy}
          isLoading={isLoading}
          components={{ Option: PersonOptionRow }}
          // the server already matched the term
          filterOption={() => true}
          noOptionsMessage={({ inputValue }) =>
            texts[inputValue.trim() === '' ? 'typeToSearch' : 'nobodyFound'][locale]
          }
          onChange={(chosen) => {
            setPicked([chosen].flat() as PersonOption[]);
            setRefusals([]);
          }}
          onInputChange={search}
          options={options}
          placeholder={texts.searchPeople[locale]}
          value={picked}
        />
      </div>
      {refusals.length > 0 && (
        <div role="alert">
          <Banner type="error">
            {refusals.map((message) => (
              <span key={message} className="block">
                {message}
              </span>
            ))}
          </Banner>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          margin={false}
          disabled={isBusy || picked.length === 0 || isTooMany}
          onClick={() => void enrol()}
        >
          {isBusy ? texts.enrolling[locale] : enrolLabel(picked.length, locale)}
        </Button>
        <Button margin={false} buttonStyle="secondary" disabled={isBusy} onClick={onClose}>
          {texts.cancel[locale]}
        </Button>
      </div>
    </div>
  );
};

/** The button that opens the form to enrol people by hand, and the form. */
export const ParticipantsEnrolDrawer: React.FC<EnrolFormProperties & { isDisabled: boolean }> = ({
  isDisabled,
  ...form
}) => {
  const { closeModal, openModal } = useModal();
  // a fresh form for every opening
  const [opening, setOpening] = useState(0);
  const slug = `participants-enrol-${form.course.id}`;
  return (
    <>
      <Button
        margin={false}
        size="small"
        disabled={isDisabled}
        onClick={() => {
          setOpening((count) => count + 1);
          openModal(slug);
        }}
      >
        {texts.enrolPeople[form.locale]}
      </Button>
      <Drawer slug={slug} title={texts.enrolPeople[form.locale]}>
        <EnrolForm key={opening} {...form} onClose={() => closeModal(slug)} />
      </Drawer>
    </>
  );
};
