/**
 * What each collection holds about people. `personal` is anything that names, reaches or describes
 * somebody: every read of it under somebody's rights is an entry of the audit log, and every refusal
 * one as well, see `audit-log-plugin.ts`. `none` is content the camp publishes, or that says
 * nothing about anybody. A collection missing here counts as `personal`, and the test
 * `collection-personal-data.test.ts` fails until somebody decides.
 */
export const COLLECTION_PERSONAL_DATA = {
  // Webseite
  'generic-page': 'none',
  timeline: 'none',
  timelineCategory: 'none',
  'faq-categories': 'none',
  images: 'none',
  // what people uploaded, before anybody looked at it
  userSubmittedImages: 'personal',
  // the documents every Leitende may read; who downloaded one is in Postgres
  documents: 'none',
  permissions: 'none',
  // the files people attached to a form
  form_collection: 'personal',
  forms: 'none',
  'form-submissions': 'personal',

  // App
  'announcement-channels': 'none',
  'forum-topics': 'none',
  announcements: 'none',
  'emergency-cards': 'none',
  'photo-contests': 'none',
  'camp-map-annotations': 'none',
  'problem-lists': 'none',
  quartiere: 'none',
  'camp-categories': 'none',
  // the programme names its organisers, as the app shows them to everybody
  'camp-schedule-entry': 'none',
  'helper-jobs': 'none',
  'helper-shifts': 'none',
  'story-events': 'none',
  'story-figures': 'none',
  'story-challenges': 'none',
  'story-images': 'none',
  'piket-schedules': 'personal',
  'push-notification-subscriptions': 'personal',
  'chat-images': 'personal',

  // Backoffice
  users: 'personal',
  funktionen: 'personal',
  'presence-logs': 'personal',
  'bill-participants': 'personal',
  'visit-day-bills': 'personal',
  'visit-day-bill-events': 'personal',
  'bill-payments': 'personal',
  'bank-imports': 'personal',
  'bill-pdfs': 'personal',
  // the address administrators of each Hof
  hoefe: 'personal',
  'hof-regions': 'none',
  wristbands: 'personal',
  'wristband-helpers': 'personal',
  'concept-pages': 'none',
  'concept-images': 'none',
  'concept-feedback': 'personal',
  'concept-items': 'personal',
  'concept-text-changes': 'personal',
  'concept-guest-links': 'personal',
  'outgoing-emails': 'personal',
  'email-suppressions': 'personal',
  'smtp-bounce-mail-tracking': 'personal',
  'hof-dashboard-log': 'personal',
  'payload-workers': 'none',
  'access-grants': 'none',
  'payload-mcp-api-keys': 'personal',
  // what users export holds what whoever made it could read of them
  exports: 'personal',
  imports: 'personal',

  // added by plugins and by Payload
  'search-collection': 'none',
  go: 'none',
  'payload-kv': 'none',
  // the input of a job names the people it mails or bills
  'payload-jobs': 'personal',
  'payload-folders': 'none',
  'payload-locked-documents': 'none',
  // everybody reads their own alone
  'payload-preferences': 'none',
  'payload-migrations': 'none',
} as const satisfies Record<string, 'personal' | 'none'>;

/** Whether reading this collection is reading personal data; one nobody decided on is. */
export const holdsPersonalData = (slug: string): boolean =>
  (COLLECTION_PERSONAL_DATA as Record<string, 'personal' | 'none' | undefined>)[slug] !== 'none';
