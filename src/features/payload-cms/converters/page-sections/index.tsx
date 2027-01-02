import type {
  ContentBlockTypeNames,
  SectionRenderer,
} from '@/features/payload-cms/converters/page-sections/content-blocks';
import {
  AccordionBlock,
  DetailsTable,
  RenderApprovedFormSubmissions,
  RenderCallToAction,
  RenderCampScheduleEntry,
  RenderCardGrid,
  RenderContactPerson,
  RenderCountdown,
  RenderDonationBarometer,
  RenderDonationCta,
  RenderFactList,
  RenderFeaturedSection,
  RenderFileDownload,
  RenderFormBlock,
  RenderHeroSection,
  RenderHofDashboardBlock,
  RenderInstagramEmbed,
  RenderLokalheldenWidget,
  RenderMediaText,
  RenderNewsCard,
  RenderPhotoCarousel,
  RenderPhotoContestBlock,
  RenderPhotoGallery,
  RenderPosterHero,
  RenderProcessSteps,
  RenderRichTextSection,
  RenderSectionSeparatorBlock,
  RenderSinglePicture,
  RenderSponsorGrid,
  RenderTabsBlock,
  RenderTimelineEntries,
  RenderVisitDayFinder,
  RenderWhiteSpace,
  RenderYoutubeEmbed,
  SummaryBlock,
  SwisstopoInlineMapSection,
} from '@/features/payload-cms/converters/page-sections/content-blocks';
import type { ContentBlock } from '@/features/payload-cms/converters/page-sections/section-wrapper';
import { RenderTwoColumnBlock } from '@/features/payload-cms/converters/page-sections/two-column-block';
import type { LocalizedPageType } from '@/types/types';
import type React from 'react';

/**
 * A React component responsible for rendering the page sections of type blocks: ContentBlock.
 * This component is used to render the main content of a page.
 *
 * @param sectionProperties
 */
export const PageSectionsConverter: React.FC<
  LocalizedPageType & {
    blocks?: ContentBlock[] | null;
    sectionClassName?: string;
    sectionOverrides?: { [key in ContentBlockTypeNames]?: string };
    renderInPreviewMode?: boolean;
  }
> = (sectionProperties) => {
  const { blocks } = sectionProperties;

  if (!blocks) return <></>;

  const componentMap: Record<ContentBlockTypeNames, SectionRenderer<never> | undefined> = {
    richTextSection: RenderRichTextSection,
    formBlock: RenderFormBlock,
    approvedFormSubmissionsBlock: RenderApprovedFormSubmissions,
    photoCarousel: RenderPhotoCarousel,
    photoGallery: RenderPhotoGallery,
    photoContestBlock: RenderPhotoContestBlock,
    hofDashboardBlock: RenderHofDashboardBlock,
    singlePicture: RenderSinglePicture,
    youtubeEmbed: RenderYoutubeEmbed,
    instagramEmbed: RenderInstagramEmbed,
    swisstopoEmbed: SwisstopoInlineMapSection,
    fileDownload: RenderFileDownload,
    detailsTable: DetailsTable,
    accordion: AccordionBlock,
    summaryBox: SummaryBlock,
    timelineEntries: RenderTimelineEntries,
    countdown: RenderCountdown,
    whiteSpace: RenderWhiteSpace,
    callToAction: RenderCallToAction,
    donationCta: RenderDonationCta,
    donationBarometer: RenderDonationBarometer,
    lokalheldenWidget: RenderLokalheldenWidget,
    newsCard: RenderNewsCard,
    campScheduleEntryBlock: RenderCampScheduleEntry,
    twoColumnBlock: RenderTwoColumnBlock,
    cardGrid: RenderCardGrid,
    contactPerson: RenderContactPerson,
    sponsorGrid: RenderSponsorGrid,
    featuredSection: RenderFeaturedSection,
    tabsBlock: RenderTabsBlock,
    heroSection: RenderHeroSection,
    posterHero: RenderPosterHero,
    mediaText: RenderMediaText,
    processSteps: RenderProcessSteps,
    factList: RenderFactList,
    visitDayFinder: RenderVisitDayFinder,
    sectionSeparator: RenderSectionSeparatorBlock,
  };

  return (
    // A heading that lives in its own block would otherwise sit the same
    // distance from the section above it as from the content it introduces.
    <div className="[&>section[data-heading-only]+section]:mt-3">
      {blocks.map((block) => {
        const BlockComponent = componentMap[block.blockType];
        if (BlockComponent === undefined)
          return <div key={block.id}>Unknown Block Type: {block.blockType}</div>;
        // we need to cast block to never because the block type is unknown
        return <BlockComponent key={block.id} {...sectionProperties} block={block as never} />;
      })}
    </div>
  );
};
