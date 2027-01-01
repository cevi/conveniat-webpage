'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { SectionLabel } from '@/components/ui/section-label';
import { Switch } from '@/components/ui/switch';
import type { Locale, StaticTranslationString } from '@/types/types';
import { moveChoice, toggleChoice } from '@/utils/choice-order';
import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type React from 'react';
import type { RefObject } from 'react';

const texts = {
  more: { de: 'Weitere', en: 'More', fr: 'Autres' },
  moveUp: { de: 'nach oben', en: 'up', fr: 'vers le haut' },
  moveDown: { de: 'nach unten', en: 'down', fr: 'vers le bas' },
  reset: { de: 'Standard wiederherstellen', en: 'Restore default', fr: 'Rétablir par défaut' },
  done: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
  saveFailed: {
    de: 'Konnte nicht gespeichert werden. Versuche es nochmals.',
    en: 'Could not be saved. Try again.',
    fr: "N'a pas pu être enregistré. Réessaie.",
  },
} satisfies Record<string, StaticTranslationString>;

/** An entry the user can choose: its icon and its name. */
export interface ChoiceListEntry {
  icon: LucideIcon;
  label: string;
}

const ChoiceRow: React.FC<{
  entry: ChoiceListEntry;
  checked: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}> = ({ entry, checked, onToggle, children }) => (
  <li className="flex min-h-14 items-center gap-3 px-4 py-2">
    <IconTile icon={entry.icon} />
    {/* balanced, so "Mein QR-Code" breaks before the word and not at its hyphen */}
    <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium text-balance text-green-900">
      {entry.label}
    </span>
    {children}
    <Switch
      checked={checked}
      onCheckedChange={onToggle}
      aria-label={entry.label}
      className="ml-1"
    />
  </li>
);

/**
 * The sheet that picks entries and their order, like the Schnellzugriff on Home or the pages
 * pinned to the rail: the chosen entries on top in their order with buttons to move them, the
 * others below. A change shows right away, so the sheet needs no "Speichern".
 */
export const ChoiceListEditor = <Id extends string>({
  locale,
  open,
  onOpenChange,
  anchor,
  title,
  description,
  chosenLabel,
  noneChosenText,
  entryOf,
  chosen,
  shown,
  available,
  defaults,
  isCustomized,
  saveFailed,
  onChange,
}: {
  locale: Locale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: RefObject<HTMLElement | null>;
  title: string;
  description: string;
  /** the heading over the chosen entries, like "Auf Home" */
  chosenLabel: string;
  /** what shows in place of the chosen entries while there are none */
  noneChosenText: string;
  entryOf: (id: Id) => ChoiceListEntry;
  /** the chosen entries, hidden ones included, so a change keeps them */
  chosen: readonly Id[];
  /** the chosen entries shown here, in their order */
  shown: readonly Id[];
  /** every entry available here, in the catalog's order */
  available: readonly Id[];
  /** what "Standard wiederherstellen" brings back */
  defaults: readonly Id[];
  isCustomized: boolean;
  saveFailed: boolean;
  onChange: (next: readonly Id[]) => void;
}): React.ReactElement => {
  const visible = new Set(available);
  const more = available.filter((id) => !chosen.includes(id));

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      anchor={anchor}
      footer={
        <div className="flex gap-2">
          <Button
            variant="outlined"
            size="touch"
            className="flex-1"
            disabled={!isCustomized}
            onClick={() => onChange(defaults)}
          >
            {texts.reset[locale]}
          </Button>
          <Button
            variant="primary"
            size="touch"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            {texts.done[locale]}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {saveFailed && (
          <p role="alert" className="text-danger-text text-[15px]">
            {texts.saveFailed[locale]}
          </p>
        )}
        <section className="space-y-2">
          <SectionLabel as="h3">{chosenLabel}</SectionLabel>
          {shown.length === 0 ? (
            <p className="text-[15px] text-green-700">{noneChosenText}</p>
          ) : (
            <Card as="ul" divided>
              {shown.map((id, index) => {
                const entry = entryOf(id);
                return (
                  <ChoiceRow
                    key={id}
                    entry={entry}
                    checked
                    onToggle={() => onChange(toggleChoice(chosen, id))}
                  >
                    <Button
                      variant="plain"
                      size="touchIcon"
                      aria-label={`${entry.label} ${texts.moveUp[locale]}`}
                      disabled={index === 0}
                      onClick={() => onChange(moveChoice(chosen, id, -1, visible))}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="plain"
                      size="touchIcon"
                      aria-label={`${entry.label} ${texts.moveDown[locale]}`}
                      disabled={index === shown.length - 1}
                      onClick={() => onChange(moveChoice(chosen, id, 1, visible))}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </ChoiceRow>
                );
              })}
            </Card>
          )}
        </section>

        {more.length > 0 && (
          <section className="space-y-2">
            <SectionLabel as="h3">{texts.more[locale]}</SectionLabel>
            <Card as="ul" divided>
              {more.map((id) => (
                <ChoiceRow
                  key={id}
                  entry={entryOf(id)}
                  checked={false}
                  onToggle={() => onChange(toggleChoice(chosen, id))}
                />
              ))}
            </Card>
          </section>
        )}
      </div>
    </BottomSheet>
  );
};
