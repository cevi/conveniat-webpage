'use client';

import { NavLink } from '@/components/footer/nav-link';
import { ChoiceListEditor } from '@/components/ui/choice-list-editor';
import { useAlertAccess } from '@/hooks/use-alert-access';
import { useRailPins } from '@/hooks/use-rail-pins';
import { useWristbandAccess } from '@/hooks/use-wristband-access';
import type { RailPinId } from '@/lib/rail-pins';
import { RAIL_PIN_IDS } from '@/lib/rail-pins';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { LucideIcon } from 'lucide-react';
import { Nfc, Package, QrCode, RadioTower, Settings, SlidersHorizontal } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

/** The switches of this deployment that decide whether a pin exists at all. */
export interface RailPinFlags {
  /** the Materialdepot, see `FEATURE_ENABLE_MATERIAL_MANAGEMENT` */
  materialEnabled: boolean;
  /** the NFC wristbands, see `FEATURE_ENABLE_NFC_WRISTBANDS` */
  wristbandsEnabled: boolean;
}

interface RailPin {
  href: string;
  icon: LucideIcon;
  label: StaticTranslationString;
}

/** Every page the rail can pin, in the order the editor offers them. */
export const RAIL_PINS: Record<RailPinId, RailPin> = {
  einsatzzentrale: {
    href: '/app/einsatzzentrale',
    icon: RadioTower,
    // a soft hyphen, so the name takes two lines of the narrow rail and breaks at the right place
    label: {
      de: 'Einsatz\u00ADzentrale',
      en: 'Einsatz\u00ADzentrale',
      fr: 'Einsatz\u00ADzentrale',
    },
  },
  material: {
    href: '/app/material',
    icon: Package,
    label: { de: 'Materialdepot', en: 'Material depot', fr: 'Dépôt de matériel' },
  },
  wristbands: {
    href: '/app/wristbands',
    icon: Nfc,
    label: { de: 'Armbänder', en: 'Wristbands', fr: 'Bracelets' },
  },
  qr: {
    // the chat opens its QR sheet for this parameter
    href: '/app/chat?qr=mine',
    icon: QrCode,
    label: { de: 'Mein QR-Code', en: 'My QR code', fr: 'Mon code QR' },
  },
  settings: {
    href: '/app/settings',
    icon: Settings,
    label: { de: 'Einstellungen', en: 'Settings', fr: 'Paramètres' },
  },
};

const texts = {
  customize: {
    de: 'Seitenleiste anpassen',
    en: 'Customize the sidebar',
    fr: 'Personnaliser la barre latérale',
  },
  description: {
    de: 'Gilt auf allen deinen Computern. Die Tabs darüber bleiben.',
    en: 'Applies on all your computers. The tabs above stay.',
    fr: "S'applique sur tous tes ordinateurs. Les onglets au-dessus restent.",
  },
  pinned: { de: 'Angeheftet', en: 'Pinned', fr: 'Épinglé' },
  nonePinned: {
    de: 'Nichts angeheftet, die Seitenleiste zeigt nur die Tabs.',
    en: 'Nothing pinned, the sidebar shows only the tabs.',
    fr: 'Rien d’épinglé, la barre latérale ne montre que les onglets.',
  },
} satisfies Record<string, StaticTranslationString>;

/**
 * The pinned pages this user sees on the rail and the ones they could pin: a pin whose feature is
 * off, or that the user has no access to, stays hidden but keeps its place. Undefined for a guest
 * and while the choice is not known.
 *
 * @param flags - the switches of this deployment
 * @param enabled - whether the rail is on the screen; a phone asks for nothing
 */
export const useShownRailPins = (
  flags: RailPinFlags,
  enabled: boolean,
):
  | (ReturnType<typeof useRailPins> & {
      chosen: readonly RailPinId[];
      available: RailPinId[];
      shown: RailPinId[];
    })
  | undefined => {
  const pins = useRailPins(enabled);
  const alertAccess = useAlertAccess();
  const wristbands = useWristbandAccess(flags.wristbandsEnabled && enabled);
  const { chosen } = pins;
  if (chosen === undefined) return undefined;

  const isAvailable: Record<RailPinId, boolean> = {
    einsatzzentrale: alertAccess === 'read' || alertAccess === 'handle',
    material: flags.materialEnabled,
    wristbands: wristbands !== undefined,
    qr: true,
    settings: true,
  };
  const available = RAIL_PIN_IDS.filter((id) => isAvailable[id]);
  return { ...pins, chosen, available, shown: chosen.filter((id) => available.includes(id)) };
};

/**
 * The pages a user pinned below the tabs of the desktop rail, behind a line, and at the rail's
 * foot the way to choose them. Only on a desktop: the bar along the bottom of a phone keeps the
 * tabs the CMS sets.
 */
export const RailPins: React.FC<{
  locale: Locale;
  pins: NonNullable<ReturnType<typeof useShownRailPins>>;
  /** the href of the tab or pin of the page shown */
  currentHref: string;
}> = ({ locale, pins, currentHref }) => {
  const [isEditing, setIsEditing] = useState(false);
  const customizeButton = useRef<HTMLButtonElement>(null);

  return (
    <>
      {pins.shown.length > 0 && (
        <div aria-hidden="true" className="bg-line mx-auto hidden h-0.5 w-12 flex-none xl:block" />
      )}
      {pins.shown.map((id) => {
        const pin = RAIL_PINS[id];
        return (
          <NavLink
            key={id}
            href={pin.href}
            icon={pin.icon}
            label={pin.label[locale]}
            isCurrent={currentHref === pin.href}
            color={undefined}
            className="hidden xl:flex xl:h-auto xl:w-full xl:flex-none"
          />
        );
      })}
      <button
        ref={customizeButton}
        type="button"
        aria-label={texts.customize[locale]}
        title={texts.customize[locale]}
        onClick={() => setIsEditing(true)}
        className="focus-visible:focus-surface hover:bg-quiet mx-auto mt-auto hidden size-11 flex-none cursor-pointer items-center justify-center rounded-full text-gray-400 xl:flex"
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
      </button>
      <ChoiceListEditor
        locale={locale}
        open={isEditing}
        onOpenChange={setIsEditing}
        anchor={customizeButton}
        title={texts.customize[locale]}
        description={texts.description[locale]}
        chosenLabel={texts.pinned[locale]}
        noneChosenText={texts.nonePinned[locale]}
        entryOf={(id) => ({
          icon: RAIL_PINS[id].icon,
          // the editor has room for the name on one line
          label: RAIL_PINS[id].label[locale].replaceAll('\u00AD', ''),
        })}
        chosen={pins.chosen}
        shown={pins.shown}
        available={pins.available}
        defaults={pins.defaults}
        isCustomized={pins.isCustomized}
        saveFailed={pins.saveFailed}
        onChange={pins.setChosen}
      />
    </>
  );
};
