import type { AppMenu } from '@/features/payload-cms/payload-types';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { StaticTranslationString } from '@/types/types';

/** The built-in entries of the app's menu by id, as the menu and the CMS name them. */
export const APP_MENU_ENTRY_LABELS = {
  schedule: APP_SCREEN_NAMES.schedule,
  map: APP_SCREEN_NAMES.map,
  helperShifts: APP_SCREEN_NAMES['helper-portal'],
  story: APP_SCREEN_NAMES.story,
  challenges: APP_SCREEN_NAMES.challenges,
  chat: APP_SCREEN_NAMES.chat,
  forum: APP_SCREEN_NAMES.forum,
  upload: APP_SCREEN_NAMES['upload-images'],
  photoContest: APP_SCREEN_NAMES['photo-contest'],
  emergency: APP_SCREEN_NAMES.emergency,
  material: APP_SCREEN_NAMES.material,
  einsatzzentrale: APP_SCREEN_NAMES.einsatzzentrale,
  wristbands: APP_SCREEN_NAMES.wristbands,
  settings: APP_SCREEN_NAMES.settings,
  webContent: { de: 'Web Inhalte', en: 'Web Content', fr: 'Contenu Web' },
} as const satisfies Record<string, StaticTranslationString>;

export type AppMenuEntryId = keyof typeof APP_MENU_ENTRY_LABELS;

export const APP_MENU_ENTRY_IDS = Object.keys(APP_MENU_ENTRY_LABELS) as AppMenuEntryId[];

/** The headings that come translated; any other one the editors write themselves. */
export const APP_MENU_HEADINGS = {
  camp: { de: 'Lager', en: 'Camp', fr: 'Camp' },
  exchange: { de: 'Austausch', en: 'Community', fr: 'Échanges' },
  help: { de: 'Hilfe', en: 'Help', fr: 'Aide' },
  team: { de: 'Mein Team', en: 'My Team', fr: 'Mon équipe' },
} as const satisfies Record<string, StaticTranslationString>;

export type AppMenuHeadingId = keyof typeof APP_MENU_HEADINGS;

export type AppMenuGroup = NonNullable<AppMenu['groups']>[number];
export type AppMenuEntry = NonNullable<AppMenuGroup['entries']>[number];

/** The menu until the editors arrange their own. */
export const DEFAULT_APP_MENU_GROUPS: AppMenuGroup[] = [
  {
    heading: 'camp',
    entries: [
      { entry: 'schedule' },
      { entry: 'map' },
      { entry: 'helperShifts' },
      { entry: 'story' },
      { entry: 'challenges' },
    ],
  },
  {
    heading: 'exchange',
    entries: [
      { entry: 'chat' },
      { entry: 'forum' },
      { entry: 'upload' },
      { entry: 'photoContest' },
    ],
  },
  { heading: 'help', entries: [{ entry: 'emergency' }, { entry: 'material' }] },
  { heading: 'team', entries: [{ entry: 'einsatzzentrale' }, { entry: 'wristbands' }] },
  { heading: 'none', entries: [{ entry: 'settings' }, { entry: 'webContent' }] },
];

/** The groups of the menu: the editors' own, or the default while there is none. */
export const appMenuGroupsOf = (groups: AppMenu['groups']): AppMenuGroup[] =>
  Array.isArray(groups) && groups.length > 0 ? groups : DEFAULT_APP_MENU_GROUPS;
