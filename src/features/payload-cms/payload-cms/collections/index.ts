import { BankImportsCollection } from '@/features/billing-core/bank-imports-collection';
import { createBillPaymentsCollection } from '@/features/billing-core/bill-payments-collection';
import { campBillKind } from '@/features/billing/camp-bill-kind';
import { BillParticipantsCollection } from '@/features/billing/collections/bill-participants';
import { BillPdfsCollection } from '@/features/billing/collections/bill-pdfs-collection';
import { ConceptFeedbackCollection } from '@/features/concepts/payload-cms/concept-feedback-collection';
import { ConceptGuestLinksCollection } from '@/features/concepts/payload-cms/concept-guest-links-collection';
import { ConceptImagesCollection } from '@/features/concepts/payload-cms/concept-images-collection';
import { ConceptItemsCollection } from '@/features/concepts/payload-cms/concept-items-collection';
import { ConceptPagesCollection } from '@/features/concepts/payload-cms/concept-pages-collection';
import { ConceptTextChangesCollection } from '@/features/concepts/payload-cms/concept-text-changes-collection';
import { HofDashboardLogCollection } from '@/features/hof-dashboard/payload-cms/hof-dashboard-log-collection';
import { AccessGrantsCollection } from '@/features/payload-cms/payload-cms/collections/access-grants-collection';
import { AnnouncementChannelsCollection } from '@/features/payload-cms/payload-cms/collections/announcement-channels';
import { AnnouncementsCollection } from '@/features/payload-cms/payload-cms/collections/announcements';
import { CampCategoryCollection } from '@/features/payload-cms/payload-cms/collections/camp-category';
import { CampMapAnnotationsCollection } from '@/features/payload-cms/payload-cms/collections/camp-map-collection';
import { CampScheduleEntryCollection } from '@/features/payload-cms/payload-cms/collections/camp-schedule-entry-collection';
import { ChatImagesCollection } from '@/features/payload-cms/payload-cms/collections/chat-images-collection';
import { DocumentsCollection } from '@/features/payload-cms/payload-cms/collections/documents-collection';
import { EmailSuppressions } from '@/features/payload-cms/payload-cms/collections/email-suppressions';
import { EmergencyCardsCollection } from '@/features/payload-cms/payload-cms/collections/emergency-cards';
import { FaqCategoriesCollection } from '@/features/payload-cms/payload-cms/collections/faq-categories-collection';
import { FormCollection } from '@/features/payload-cms/payload-cms/collections/form-collection';
import { ForumTopicsCollection } from '@/features/payload-cms/payload-cms/collections/forum-topics';
import { FunktionenCollection } from '@/features/payload-cms/payload-cms/collections/funktionen-collection';
import { GenericPage as GenericPageCollection } from '@/features/payload-cms/payload-cms/collections/generic-page';
import { JobCollection } from '@/features/payload-cms/payload-cms/collections/helper-job-collection';
import { HelperShiftsCollection } from '@/features/payload-cms/payload-cms/collections/helper-shifts-collection';
import { HoefeCollection } from '@/features/payload-cms/payload-cms/collections/hoefe-collection';
import { HofRegionsCollection } from '@/features/payload-cms/payload-cms/collections/hof-regions-collection';
import { ImageCollection } from '@/features/payload-cms/payload-cms/collections/image-collection';
import { OutgoingEmails } from '@/features/payload-cms/payload-cms/collections/outgoing-emails';
import { PayloadWorkersCollection } from '@/features/payload-cms/payload-cms/collections/payload-workers';
import { PermissionsCollection } from '@/features/payload-cms/payload-cms/collections/permission-collection';
import { PhotoContestCollection } from '@/features/payload-cms/payload-cms/collections/photo-contest-collection';
import { PiketScheduleCollection } from '@/features/payload-cms/payload-cms/collections/piket-schedule-collection';
import { ProblemListsCollection } from '@/features/payload-cms/payload-cms/collections/problem-lists-collection';
import { PushNotificationSubscriptions } from '@/features/payload-cms/payload-cms/collections/push-notification-subscriptions';
import { QuartiereCollection } from '@/features/payload-cms/payload-cms/collections/quartiere-collection';
import { SmtpBounceMailTracking } from '@/features/payload-cms/payload-cms/collections/smtp-bounce-tracking';
import { TimelineCollection } from '@/features/payload-cms/payload-cms/collections/timeline';
import { TimelineEntryCategory } from '@/features/payload-cms/payload-cms/collections/timeline/timeline-entry-category';
import { UserCollection } from '@/features/payload-cms/payload-cms/collections/user-collection';
import { UserSubmittedImagesCollection } from '@/features/payload-cms/payload-cms/collections/user-submitted-images-collection';
import { asInstrumentalCollection } from '@/features/payload-cms/payload-cms/utils/instrumentalized-collection';
import { slugToUrlMapping } from '@/features/payload-cms/slug-to-url-mapping';
import { PresenceLogCollection } from '@/features/presence/payload-cms/collections/presence-log-collection';
import { StoryChallengesCollection } from '@/features/story/payload-cms/story-challenges-collection';
import { StoryEventsCollection } from '@/features/story/payload-cms/story-events-collection';
import { StoryFiguresCollection } from '@/features/story/payload-cms/story-figures-collection';
import { StoryImagesCollection } from '@/features/story/payload-cms/story-images-collection';
import { VisitDayBillEventsCollection } from '@/features/visit-day/billing/visit-day-bill-events';
import { visitDayBillKind } from '@/features/visit-day/billing/visit-day-bill-kind';
import { VisitDayBillsCollection } from '@/features/visit-day/billing/visit-day-bills-collection';
import { WristbandHelpersCollection } from '@/features/wristbands/payload-cms/wristband-helpers-collection';
import { WristbandsCollection } from '@/features/wristbands/payload-cms/wristbands-collection';
import type { RoutableCollectionConfigs } from '@/types/types';
import type { CollectionConfig } from 'payload';

// TODO: add slug validation enforcing uniqueness of slugs

/**
 * The order of this list is the order of the admin sidebar, see
 * `admin-panel-dashboard-groups.ts`. Keep the collections of one area together.
 */
const rawCollectionsConfig: CollectionConfig[] = [
  // Webseite
  GenericPageCollection,
  TimelineCollection,
  TimelineEntryCategory,
  FaqCategoriesCollection,
  ImageCollection,
  UserSubmittedImagesCollection,
  DocumentsCollection,
  PermissionsCollection,
  FormCollection,

  // App
  AnnouncementChannelsCollection,
  ForumTopicsCollection,
  AnnouncementsCollection,
  EmergencyCardsCollection,
  PhotoContestCollection,
  CampMapAnnotationsCollection,
  ProblemListsCollection,
  QuartiereCollection,
  CampCategoryCollection,
  CampScheduleEntryCollection,
  JobCollection,
  HelperShiftsCollection,
  StoryEventsCollection,
  StoryFiguresCollection,
  StoryChallengesCollection,
  StoryImagesCollection,
  PiketScheduleCollection,
  PushNotificationSubscriptions,

  // Backoffice
  UserCollection,
  FunktionenCollection,
  PresenceLogCollection,
  // the sidebar lists them in this order: the camp's, the Besuchstag's, then what both share
  BillParticipantsCollection,
  VisitDayBillsCollection,
  VisitDayBillEventsCollection,
  createBillPaymentsCollection([campBillKind, visitDayBillKind]),
  BankImportsCollection,
  BillPdfsCollection,
  HoefeCollection,
  HofRegionsCollection,
  WristbandsCollection,
  WristbandHelpersCollection,
  ConceptPagesCollection,
  ConceptImagesCollection,
  OutgoingEmails,
  EmailSuppressions,
  PayloadWorkersCollection,

  // internal, never shown in the admin panel
  AccessGrantsCollection,
  ChatImagesCollection,
  ConceptFeedbackCollection,
  ConceptTextChangesCollection,
  ConceptGuestLinksCollection,
  ConceptItemsCollection,
  HofDashboardLogCollection,
  SmtpBounceMailTracking,
];

/**
 * The configuration for the routable collections.
 *
 * This mapping defines the URL prefixes for the collections that should be routable.
 *
 * */
export const collectionsConfig: RoutableCollectionConfigs = rawCollectionsConfig.map(
  (collectionConfig: CollectionConfig) => {
    const collectionWithInstrumentation = asInstrumentalCollection(collectionConfig);
    const collectionSlug = collectionWithInstrumentation.slug;

    const foundMapping = slugToUrlMapping.find((mapping) => mapping.slug === collectionSlug);

    if (foundMapping === undefined) return collectionWithInstrumentation;
    return {
      urlPrefix: foundMapping.urlPrefix,
      payloadCollection: collectionWithInstrumentation,
    };
  },
);
