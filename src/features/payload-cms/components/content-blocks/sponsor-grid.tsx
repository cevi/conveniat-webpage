import { LinkComponent } from '@/components/ui/link-component';
import type { LinkFieldDataType } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import { getImageAltInLocale } from '@/features/payload-cms/payload-cms/utils/images-meta-fields';
import {
  getURLForLinkField,
  openURLInNewTab,
} from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import type { Image as ImageType } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import ImageNode from 'next/image';
import type React from 'react';

export interface SponsorGridSponsor {
  id?: string | null;
  image?: ImageType | string | null;
  name?: string | null;
  linkField?: LinkFieldDataType;
}

export interface SponsorGridTier {
  id?: string | null;
  title?: string;
  columnsDesktop: '2' | '3' | '4' | '5' | '6';
  sponsors: SponsorGridSponsor[];
}

export interface SponsorGridType {
  tiers: SponsorGridTier[];
}

const gridColsMap: Record<SponsorGridTier['columnsDesktop'], string> = {
  '2': 'grid-cols-1 sm:grid-cols-2',
  '3': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  '4': 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  '5': 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  '6': 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6',
};

/** The widest a card gets in `gridColsMap`, in a content column of at most 1120px. */
const imageSizesMap: Record<SponsorGridTier['columnsDesktop'], string> = {
  '2': '(min-width: 1024px) 560px, (min-width: 640px) 50vw, 100vw',
  '3': '(min-width: 1024px) 373px, (min-width: 640px) 50vw, 100vw',
  '4': '(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw',
  '5': '(min-width: 1024px) 224px, (min-width: 640px) 33vw, 50vw',
  '6': '(min-width: 1024px) 187px, (min-width: 640px) 25vw, 50vw',
};

const SponsorCard: React.FC<{
  sponsor: SponsorGridSponsor;
  imageSizes: string;
  locale: Locale;
}> = ({ sponsor, imageSizes, locale }) => {
  const url = getURLForLinkField(sponsor.linkField, locale);
  const image =
    typeof sponsor.image === 'object' && sponsor.image !== null ? sponsor.image : undefined;

  let innerContent: React.ReactNode;
  if (image?.url) {
    innerContent = (
      <div className="relative size-full">
        <ImageNode
          src={image.url}
          alt={getImageAltInLocale(locale, image)}
          fill
          sizes={imageSizes}
          className="object-contain p-2 transition-transform duration-500 group-hover:scale-105"
        />
      </div>
    );
  } else if (sponsor.name !== undefined && sponsor.name !== null && sponsor.name !== '') {
    innerContent = (
      <span className="font-heading text-conveniat-green p-2 text-center text-base font-bold whitespace-pre-line transition-transform duration-500 group-hover:scale-105 sm:text-lg md:text-xl">
        {sponsor.name}
      </span>
    );
  }

  const cardContent = (
    <div className="group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-white p-4 shadow-xs transition-all duration-300 hover:border-gray-200 hover:shadow-md md:p-6">
      {innerContent}
    </div>
  );

  if (sponsor.linkField !== undefined && url !== undefined && url !== '') {
    return (
      <LinkComponent
        href={url}
        openInNewTab={openURLInNewTab(sponsor.linkField)}
        hideExternalIcon
        className="block no-underline"
      >
        {cardContent}
      </LinkComponent>
    );
  }

  return cardContent;
};

export const SponsorGrid: React.FC<SponsorGridType & { locale: Locale }> = ({ tiers, locale }) => {
  return (
    <div className="flex flex-col gap-12 py-4">
      {tiers.map((tier, index) => (
        <div key={tier.id ?? index} className="flex flex-col gap-6">
          {tier.title !== undefined && tier.title !== '' && (
            <h3 className="font-heading text-conveniat-green text-xl font-bold md:text-2xl">
              {tier.title}
            </h3>
          )}
          <div className={cn('grid gap-4 md:gap-6', gridColsMap[tier.columnsDesktop])}>
            {tier.sponsors.map((sponsor, sponsorIndex) => (
              <SponsorCard
                key={sponsor.id ?? sponsorIndex}
                sponsor={sponsor}
                imageSizes={imageSizesMap[tier.columnsDesktop]}
                locale={locale}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
