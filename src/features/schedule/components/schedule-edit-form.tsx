'use client';
import { Button } from '@/components/ui/buttons/button';
import { FactRow } from '@/components/ui/fact-row';
import { textInputClassName } from '@/components/ui/field';
import { MarkdownEditor } from '@/components/ui/markdown-editor';
import { SectionLabel } from '@/components/ui/section-label';
import { PlacePickerSheet } from '@/features/schedule/components/place-picker-sheet';
import type { EditData } from '@/features/schedule/hooks/use-schedule-edit';
import type { CourseStatus } from '@/features/schedule/types/course-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Clock, Languages, Lock, MapPin, Users } from 'lucide-react';
import type React from 'react';
import { useId, useState } from 'react';

const labels = {
  description: { de: 'Beschreibung', en: 'Description', fr: 'Description' },
  targetGroup: { de: 'Zielgruppe', en: 'Target Group', fr: 'Groupe cible' },
  changePlace: { de: 'Ändern', en: 'Change', fr: 'Modifier' },
  changePlaceLabel: { de: 'Ort ändern', en: 'Change the place', fr: 'Modifier le lieu' },
  noPlace: { de: 'Kein Ort', en: 'No place', fr: 'Aucun lieu' },
  place: { de: 'Ort', en: 'Place', fr: 'Lieu' },
  maxParticipants: {
    de: 'Maximale Anzahl Teilnehmende',
    en: 'Maximum number of participants',
    fr: 'Nombre maximum de participants',
  },
  unlimited: { de: 'Ohne Limit', en: 'No limit', fr: 'Sans limite' },
  minimumEnrolled: {
    de: 'Mindestens {{count}}, so viele sind angemeldet.',
    en: 'At least {{count}}, that many are enrolled.',
    fr: 'Au moins {{count}}, autant sont inscrits.',
  },
  fixed: { de: 'Fest', en: 'Fixed', fr: 'Fixe' },
  fixedNote: {
    de: 'Titel, Zeit und Organisatoren ändern nur die Admins.',
    en: 'Only the admins change the title, the time and the organisers.',
    fr: 'Seuls les admins modifient le titre, l’horaire et les organisateurs.',
  },
  lockedText: {
    de: 'Dieser Text hat Formatierungen, die hier verloren gingen. Ihn ändern nur die Admins.',
    en: 'This text has formatting that would be lost here. Only the admins change it.',
    fr: 'Ce texte contient une mise en forme qui serait perdue ici. Seuls les admins le modifient.',
  },
} satisfies Record<string, StaticTranslationString>;

/** Says which language an edit changes, where that is not obvious: by the reader's language. */
const languageNotes = {
  untranslated: {
    de: '',
    en: 'You are editing the German text. This block has no English translation.',
    fr: 'Tu modifies le texte allemand. Ce bloc n’a pas de traduction française.',
  },
  translated: {
    de: '',
    en: 'You are editing the English text. The other languages stay as they are.',
    fr: 'Tu modifies le texte français. Les autres langues ne changent pas.',
  },
} satisfies Record<string, StaticTranslationString>;

const NoteLine: React.FC<{ icon: typeof Lock; children: React.ReactNode }> = ({
  icon: Icon,
  children,
}) => (
  <p className="flex items-start gap-2 px-1 text-[13px] leading-[18px] text-green-700">
    <Icon className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
    {children}
  </p>
);

/** One text of the block: its editor, or why it cannot be edited here. */
const EditableTextField: React.FC<{
  label: string;
  text: NonNullable<CourseStatus['editing']>['description'] | undefined;
  value: string;
  onChange: (value: string) => void;
  rows: number;
  locale: Locale;
}> = ({ label, text, value, onChange, rows, locale }) => {
  if (text === undefined) return <></>;
  if (!text.isEditable) {
    return (
      <section>
        <SectionLabel>{label}</SectionLabel>
        <div className="bg-quiet mt-2 rounded-[14px] px-2.5 py-3">
          <NoteLine icon={Lock}>{labels.lockedText[locale]}</NoteLine>
        </div>
      </section>
    );
  }
  const note = languageNotes[text.locale === locale ? 'translated' : 'untranslated'][locale];
  return (
    <div className="space-y-2">
      <MarkdownEditor label={label} value={value} onChange={onChange} rows={rows} />
      {note !== '' && <NoteLine icon={Languages}>{note}</NoteLine>}
    </div>
  );
};

/** What the organisers of a block change in the app, and what only the admins do. */
export const ScheduleEditForm: React.FC<{
  courseStatus: CourseStatus | undefined;
  data: EditData;
  onChange: (change: Partial<EditData>) => void;
  /** the name of the place chosen */
  placeTitle: string | undefined;
  /** the day and time of the block, as its page shows them */
  time: string;
  locale: Locale;
}> = ({ courseStatus, data, onChange, placeTitle, time, locale }) => {
  const [isPicking, setIsPicking] = useState(false);
  const limitId = useId();
  const enrolledCount = courseStatus?.enrolledCount ?? 0;

  return (
    <div className="space-y-4">
      <EditableTextField
        label={labels.description[locale]}
        text={courseStatus?.editing?.description}
        value={data.description}
        onChange={(description) => onChange({ description })}
        rows={6}
        locale={locale}
      />
      <EditableTextField
        label={labels.targetGroup[locale]}
        text={courseStatus?.editing?.targetGroup}
        value={data.targetGroup}
        onChange={(targetGroup) => onChange({ targetGroup })}
        rows={3}
        locale={locale}
      />

      <div className="border-line overflow-hidden rounded-[14px] border bg-white">
        <FactRow
          icon={MapPin}
          title={placeTitle ?? labels.noPlace[locale]}
          sub={labels.place[locale]}
          action={
            <Button
              type="button"
              variant="quiet"
              size="touch"
              aria-label={labels.changePlaceLabel[locale]}
              onClick={() => setIsPicking(true)}
            >
              {labels.changePlace[locale]}
            </Button>
          }
        />
        {courseStatus?.enableEnrolment === true && (
          <FactRow
            icon={Users}
            title={<label htmlFor={limitId}>{labels.maxParticipants[locale]}</label>}
          >
            <input
              id={limitId}
              type="number"
              inputMode="numeric"
              min={Math.max(1, enrolledCount)}
              value={data.maxParticipants === 0 ? '' : data.maxParticipants}
              onChange={(event) =>
                onChange({ maxParticipants: Number.parseInt(event.target.value, 10) || 0 })
              }
              className={cn(textInputClassName, 'mt-1')}
              placeholder={labels.unlimited[locale]}
            />
            {enrolledCount > 0 && (
              <p className="font-body mt-1 text-[13px] text-green-700">
                {labels.minimumEnrolled[locale].replace('{{count}}', String(enrolledCount))}
              </p>
            )}
          </FactRow>
        )}
      </div>

      <section>
        <SectionLabel>{labels.fixed[locale]}</SectionLabel>
        <div className="bg-quiet mt-2 overflow-hidden rounded-[14px]">
          <FactRow
            icon={Clock}
            title={<span className="tabular-nums">{time}</span>}
            sub={labels.fixedNote[locale]}
            action={<Lock className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />}
          />
        </div>
      </section>

      <PlacePickerSheet
        open={isPicking}
        onOpenChange={setIsPicking}
        selectedId={data.locationId}
        onSelect={(locationId) => onChange({ locationId })}
        locale={locale}
      />
    </div>
  );
};
