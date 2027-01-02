/**
 * What each collection holds about people. `personal` is anything that names, reaches or describes
 * somebody: every read of it under somebody's rights is an entry of the audit log, and every refusal
 * one as well, see `audit-log-plugin.ts`. `none` is content the camp publishes, or that says
 * nothing about anybody. A collection missing here counts as `personal`, and the test
 * `personal-data-coverage.test.ts` fails until somebody decides.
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

/**
 * What each model of Postgres holds about people, and how a read of it is accounted for:
 * - `none`: nothing about a person, or counts alone
 * - `owner-only`: only ever shown to the person it is about, so a read reveals nobody else
 * - `internal`: only our own server code reads it, nothing hands it to anybody
 * - `published`: deliberately shown to everybody in the app
 * - `admin-only`: shown to the full admins alone, in a view of the admin panel and not through a
 *   procedure; whoever holds such a login may read everything else as well
 * - `audited`: shown to others; the procedures that do it are in `PERSONAL_DATA_PROCEDURES` of
 *   `src/trpc/middleware/audit-personal-data.ts`, which names the model, and the test
 *   `personal-data-coverage.test.ts` checks that one does
 */
export const PRISMA_MODEL_PERSONAL_DATA = {
  // read at `/admin/audit-log`, whose opening and export are entries themselves
  AuditEvent: 'internal',
  AuditAddress: 'internal',
  // the list of admin sessions
  AdminSession: 'admin-only',
  // the list of blocked people
  UserBlock: 'admin-only',
  Chat: 'audited',
  AddressBookEntry: 'audited',
  // the code behind a QR code; redeeming it is the read
  ChatInvite: 'owner-only',
  ChatMembership: 'audited',
  Message: 'audited',
  MessageContent: 'audited',
  MessageEvent: 'audited',
  MessageReaction: 'audited',
  // counted per document in the admin panel, never listed
  DocumentDownload: 'internal',
  ForumPost: 'audited',
  ForumPostAssignment: 'audited',
  ThreadSubscription: 'owner-only',
  ForumAuditEvent: 'audited',
  ForumFlag: 'audited',
  ForumRemoval: 'audited',
  MaterialCategory: 'none',
  MaterialItem: 'none',
  MaterialLoan: 'audited',
  MaterialIncident: 'audited',
  PhotoContest: 'none',
  // the entries of a contest, shown to everybody with the id of who sent them
  PhotoContestImage: 'published',
  PhotoContestVote: 'owner-only',
  PushNotificationLog: 'audited',
  // the queue of pushes not sent yet
  PushNotification: 'internal',
  Enrollment: 'audited',
  Star: 'owner-only',
  ScheduleReminder: 'owner-only',
  ScheduleReminderDelivery: 'internal',
  HofShiftQuota: 'none',
  HofShiftQuotaSettings: 'none',
  User: 'audited',
  EmergencyPhoneNumber: 'audited',
  PresenceLog: 'audited',
  // read by the export of the Besuchstag, an entry of `auditedBillingEndpoints`
  VisitDayRegistration: 'internal',
  VisitDayVisitor: 'internal',
} as const satisfies Record<
  string,
  'none' | 'owner-only' | 'internal' | 'published' | 'admin-only' | 'audited'
>;
