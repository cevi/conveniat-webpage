import type { ConceptPageSlug } from '@/features/concepts/payload-cms/concept-page-names';
import type { CollectionSlug, GlobalSlug } from 'payload';

/** A page of the admin panel, as its address names it behind `/admin/`. */
type AdminPage =
  | `collections/${CollectionSlug}`
  | `globals/${GlobalSlug}`
  | 'access-overview'
  | 'forum-protocol'
  | 'material-setup'
  | 'schicht-kontingente'
  | 'story-board';

/** A topic of a concept page, by the address of the page and the key of the topic. */
export interface ConceptHelpTopic {
  page: ConceptPageSlug;
  topic: string;
}

const WRITING_THE_STORY: ConceptHelpTopic[] = [{ page: 'story', topic: 'schreiben' }];

/**
 * The topics that explain a page of the admin panel, the best one first. Whoever may read several
 * chooses from them in this order.
 */
const CONCEPT_HELP_TOPICS: Partial<Record<AdminPage, ConceptHelpTopic[]>> = {
  'collections/emergency-cards': [{ page: 'sicherheit', topic: 'anleitung' }],
  'globals/alert_settings': [{ page: 'sicherheit', topic: 'fragen-anpassen' }],
  'access-overview': [{ page: 'zugriffsrechte', topic: 'uebersicht' }],
  'globals/app-feature-flags': [{ page: 'feature-flags', topic: 'uebersicht' }],
  'collections/piket-schedules': [
    { page: 'lvz', topic: 'piket' },
    { page: 'sicherheit', topic: 'piket' },
  ],
  'collections/forum-topics': [{ page: 'lvz', topic: 'themen' }],
  'globals/forum-intro': [{ page: 'lvz', topic: 'einfuehrung' }],
  'forum-protocol': [{ page: 'lvz', topic: 'weg' }],
  'collections/camp-map-annotations': [
    { page: 'infrastruktur', topic: 'anl-karte' },
    { page: 'programm', topic: 'kategorien-orte' },
  ],
  'collections/documents': [{ page: 'infrastruktur', topic: 'anl-dok' }],
  'globals/hof-dashboard-settings': [
    { page: 'infrastruktur', topic: 'anl-hof' },
    { page: 'programm', topic: 'hof-termine' },
  ],
  'material-setup': [{ page: 'infrastruktur', topic: 'anl-depot' }],
  'collections/camp-schedule-entry': [{ page: 'programm', topic: 'aendern' }],
  'collections/camp-categories': [{ page: 'programm', topic: 'kategorien-orte' }],
  'collections/quartiere': [{ page: 'programm', topic: 'kategorien-orte' }],
  'collections/generic-page': [{ page: 'programm', topic: 'seiten' }],
  'collections/helper-shifts': [{ page: 'helfende', topic: 'erfassen' }],
  'schicht-kontingente': [{ page: 'helfende', topic: 'kontingente' }],
  'collections/helper-jobs': [{ page: 'helfende', topic: 'helfende' }],
  'story-board': WRITING_THE_STORY,
  'collections/story-events': WRITING_THE_STORY,
  'collections/story-figures': WRITING_THE_STORY,
  'collections/story-challenges': WRITING_THE_STORY,
  'collections/story-images': WRITING_THE_STORY,
};

/** The topics for the address of an admin page, whose lists and documents share them. */
export const conceptHelpTopicsOf = (segments: readonly string[]): ConceptHelpTopic[] =>
  (CONCEPT_HELP_TOPICS as Partial<Record<string, ConceptHelpTopic[]>>)[
    segments.slice(0, 2).join('/')
  ] ?? [];
