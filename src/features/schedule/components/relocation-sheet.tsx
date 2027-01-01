'use client';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import type { Relocation } from '@/features/schedule/hooks/use-schedule-edit';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';

const labels = {
  title: { de: 'Neuen Ort mitteilen?', en: 'Announce the new place?', fr: 'Annoncer le lieu ?' },
  place: { de: 'Neuer Ort: {to}', en: 'New place: {to}', fr: 'Nouveau lieu : {to}' },
  onePerson: {
    de: 'Eine Person ist angemeldet oder hat eine Erinnerung gesetzt.',
    en: 'One person is enrolled or has set a reminder.',
    fr: 'Une personne est inscrite ou a activé un rappel.',
  },
  people: {
    de: '{affected} Personen sind angemeldet oder haben eine Erinnerung gesetzt.',
    en: '{affected} people are enrolled or have set a reminder.',
    fr: '{affected} personnes sont inscrites ou ont activé un rappel.',
  },
  reached: {
    de: 'Ein Push erreicht {reached} davon.',
    en: 'A push reaches {reached} of them.',
    fr: 'Un push en atteint {reached}.',
  },
  saveAndNotify: {
    de: 'Speichern und mitteilen',
    en: 'Save and announce',
    fr: 'Enregistrer et annoncer',
  },
  saveOnly: { de: 'Nur speichern', en: 'Only save', fr: 'Seulement enregistrer' },
} satisfies Record<string, StaticTranslationString>;

/** Asks the organiser whether the people of the block hear about its new place, before it is saved. */
export const RelocationSheet: React.FC<{
  relocation: Relocation | undefined;
  onAnswer: (notifyPeople: boolean) => void;
  onClose: () => void;
  locale: Locale;
}> = ({ relocation, onAnswer, onClose, locale }) => {
  const affected = relocation?.affected ?? 0;
  return (
    <BottomSheet
      open={relocation !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={labels.title[locale]}
    >
      <p className="text-[15px] font-semibold text-green-900">
        {labels.place[locale].replace('{to}', () => relocation?.place ?? '')}
      </p>
      <p className="mt-1 text-[15px] text-green-700">
        {labels[affected === 1 ? 'onePerson' : 'people'][locale].replace(
          '{affected}',
          String(affected),
        )}{' '}
        {labels.reached[locale].replace('{reached}', String(relocation?.reached ?? 0))}
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <Button type="button" variant="primary" size="touch" onClick={() => onAnswer(true)}>
          {labels.saveAndNotify[locale]}
        </Button>
        <Button type="button" variant="outlined" size="touch" onClick={() => onAnswer(false)}>
          {labels.saveOnly[locale]}
        </Button>
      </div>
    </BottomSheet>
  );
};
