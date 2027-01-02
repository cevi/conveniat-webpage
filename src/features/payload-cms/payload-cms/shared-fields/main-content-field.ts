import { environmentVariables } from '@/config/environment-variables';
import { accordion } from '@/features/payload-cms/payload-cms/shared-blocks/accordion';
import { approvedFormSubmissionsBlock } from '@/features/payload-cms/payload-cms/shared-blocks/approved-form-submissions-block';
import { callToActionBlock } from '@/features/payload-cms/payload-cms/shared-blocks/call-to-action-block';
import { campScheduleEntryBlock } from '@/features/payload-cms/payload-cms/shared-blocks/camp-schedule-entry.block';
import { cardGridBlock } from '@/features/payload-cms/payload-cms/shared-blocks/card-grid-block';
import { contactPersonBlock } from '@/features/payload-cms/payload-cms/shared-blocks/contact-person-block';
import { countdownBlock } from '@/features/payload-cms/payload-cms/shared-blocks/countdown-block';
import { detailsTable } from '@/features/payload-cms/payload-cms/shared-blocks/details-table';
import { donationBarometerBlock } from '@/features/payload-cms/payload-cms/shared-blocks/donation-barometer-block';
import { donationCtaBlock } from '@/features/payload-cms/payload-cms/shared-blocks/donation-cta-block';
import { factListBlock } from '@/features/payload-cms/payload-cms/shared-blocks/fact-list-block';
import { featuredSectionBlock } from '@/features/payload-cms/payload-cms/shared-blocks/featured-section-block';
import { fileDownloadBlock } from '@/features/payload-cms/payload-cms/shared-blocks/file-download-block';
import { formBlock } from '@/features/payload-cms/payload-cms/shared-blocks/form-block';
import { heroSectionBlock } from '@/features/payload-cms/payload-cms/shared-blocks/hero-section-block';
import { hofDashboardBlock } from '@/features/payload-cms/payload-cms/shared-blocks/hof-dashboard-block';
import { instagramEmbedBlock } from '@/features/payload-cms/payload-cms/shared-blocks/instagram-embed-block';
import { lokalheldenWidgetBlock } from '@/features/payload-cms/payload-cms/shared-blocks/lokalhelden-widget-block';
import { mediaTextBlock } from '@/features/payload-cms/payload-cms/shared-blocks/media-text-block';
import { newsCardBlock } from '@/features/payload-cms/payload-cms/shared-blocks/news-card-block';
import { photoCarouselBlock } from '@/features/payload-cms/payload-cms/shared-blocks/photo-carousel-block';
import { photoContestBlock } from '@/features/payload-cms/payload-cms/shared-blocks/photo-contest-block';
import { photoGalleryBlock } from '@/features/payload-cms/payload-cms/shared-blocks/photo-gallery-block';
import { posterHeroBlock } from '@/features/payload-cms/payload-cms/shared-blocks/poster-hero-block';
import { processStepsBlock } from '@/features/payload-cms/payload-cms/shared-blocks/process-steps-block';
import { richTextArticleBlock } from '@/features/payload-cms/payload-cms/shared-blocks/rich-text-article-block';
import { sectionSeparatorBlock } from '@/features/payload-cms/payload-cms/shared-blocks/section-separator-block';
import { singlePictureBlock } from '@/features/payload-cms/payload-cms/shared-blocks/single-picture-block';
import { sponsorGridBlock } from '@/features/payload-cms/payload-cms/shared-blocks/sponsor-grid-block';
import { summaryBoxBlock } from '@/features/payload-cms/payload-cms/shared-blocks/summary-box-block';
import { swisstopoMapEmbedBlock } from '@/features/payload-cms/payload-cms/shared-blocks/swisstopo-embed-block';
import { tabsBlock } from '@/features/payload-cms/payload-cms/shared-blocks/tabs-block';
import { timelineEntries } from '@/features/payload-cms/payload-cms/shared-blocks/timeline-entries';
import { twoColumnBlock } from '@/features/payload-cms/payload-cms/shared-blocks/two-column-block';
import { visitDayFinderBlock } from '@/features/payload-cms/payload-cms/shared-blocks/visit-day-finder-block';
import { whiteSpaceBlock } from '@/features/payload-cms/payload-cms/shared-blocks/white-space-block';
import { youtubeEmbedBlock } from '@/features/payload-cms/payload-cms/shared-blocks/youtube-embed-block';
import type { Block, BlocksField, Field } from 'payload';

export const mainContentBlocks: Block[] = [
  heroSectionBlock,
  posterHeroBlock,
  sectionSeparatorBlock,
  richTextArticleBlock,
  mediaTextBlock,
  processStepsBlock,
  factListBlock,
  visitDayFinderBlock,
  formBlock,
  approvedFormSubmissionsBlock,
  photoCarouselBlock,
  photoGalleryBlock,
  photoContestBlock,
  hofDashboardBlock,
  singlePictureBlock,
  youtubeEmbedBlock,
  instagramEmbedBlock,
  swisstopoMapEmbedBlock,
  fileDownloadBlock,
  detailsTable,
  accordion,
  summaryBoxBlock,
  timelineEntries,
  countdownBlock,
  whiteSpaceBlock,
  callToActionBlock,
  donationCtaBlock,
  donationBarometerBlock,
  lokalheldenWidgetBlock,
  newsCardBlock,
  campScheduleEntryBlock,
  cardGridBlock,
  contactPersonBlock,
  twoColumnBlock,
  sponsorGridBlock,
  featuredSectionBlock,
  tabsBlock,
];

/**
 * The content blocks an editor is offered: the Hof dashboard and the Besuchstag search only where
 * they are switched on.
 */
export const mainContentBlockOptions: NonNullable<BlocksField['filterOptions']> = () => {
  const hidden = new Set<string>([
    ...(environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD ? [] : [hofDashboardBlock.slug]),
    ...(environmentVariables.FEATURE_ENABLE_VISIT_DAY ? [] : [visitDayFinderBlock.slug]),
  ]);
  if (hidden.size === 0) return true;
  return mainContentBlocks.map((block) => block.slug).filter((slug) => !hidden.has(slug));
};

export const mainContentField: Field = {
  name: 'mainContent',
  type: 'blocks',
  required: true,
  localized: true,
  admin: {
    initCollapsed: true,
    description: {
      en: 'The main content of the page',
      de: 'Der Hauptinhalt der Seite',
      fr: 'Le contenu principal de la page',
    },
  },
  defaultValue: [
    {
      blockType: 'richTextSection',
      richTextSection: {
        root: {
          children: [
            {
              children: [
                {
                  detail: 0,
                  format: 0,
                  mode: 'normal',
                  style: '',
                  text: 'This is a new page, please edit me!',
                  type: 'text',
                  version: 1,
                },
              ],
              format: '',
              indent: 0,
              type: 'paragraph',
              version: 1,
              textFormat: 0,
              textStyle: '',
            },
          ],
          format: '',
          indent: 0,
          type: 'root',
          version: 1,
        },
      },
      blockName: 'Main Page Content',
    },
  ],
  blocks: mainContentBlocks,
  filterOptions: mainContentBlockOptions,
};
