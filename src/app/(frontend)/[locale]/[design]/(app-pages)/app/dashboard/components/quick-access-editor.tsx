'use client';

import { tileOf } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/quick-access-tiles';
import { ChoiceListEditor } from '@/components/ui/choice-list-editor';
import type { QuickAccessTileId } from '@/features/settings/quick-access';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';
import type { RefObject } from 'react';

const texts = {
  title: {
    de: 'Schnellzugriff anpassen',
    en: 'Customize quick access',
    fr: "Personnaliser l'accès rapide",
  },
  description: {
    de: 'Gilt auf allen deinen Geräten.',
    en: 'Applies on all your devices.',
    fr: "S'applique sur tous tes appareils.",
  },
  shown: { de: 'Auf Home', en: 'On Home', fr: "Sur l'accueil" },
  noneShown: {
    de: 'Nichts ausgewählt, Home zeigt keinen Schnellzugriff.',
    en: 'Nothing chosen, Home shows no quick access.',
    fr: "Rien de choisi, l'accueil n'affiche pas d'accès rapide.",
  },
} satisfies Record<string, StaticTranslationString>;

/** The sheet behind "Anpassen" of the Schnellzugriff, see `ChoiceListEditor`. */
export const QuickAccessEditor: React.FC<{
  locale: Locale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: RefObject<HTMLElement | null>;
  /** the chosen tiles, hidden ones included, so a change keeps them */
  chosen: readonly QuickAccessTileId[];
  /** the chosen tiles Home shows, in their order */
  shown: readonly QuickAccessTileId[];
  /** every tile available here, in the catalog's order */
  available: readonly QuickAccessTileId[];
  /** what "Standard wiederherstellen" brings back */
  defaultTiles: readonly QuickAccessTileId[];
  isCustomized: boolean;
  saveFailed: boolean;
  onChange: (next: readonly QuickAccessTileId[]) => void;
}> = ({ locale, defaultTiles, ...properties }) => (
  <ChoiceListEditor
    {...properties}
    locale={locale}
    title={texts.title[locale]}
    description={texts.description[locale]}
    chosenLabel={texts.shown[locale]}
    noneChosenText={texts.noneShown[locale]}
    entryOf={(id) => {
      const tile = tileOf(id);
      return { icon: tile.icon, label: tile.label[locale] };
    }}
    defaults={defaultTiles}
  />
);
