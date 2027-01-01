import { CookieSettingsButton } from '@/components/footer/cookie-settings-button';
import { FooterGraphic } from '@/components/footer/footer-graphics';
import { NativeAppVersionInfo } from '@/components/native-app-version-info';
import { CeviSchweiz } from '@/components/svg-logos/cevi-schweiz';
import { LinkComponent } from '@/components/ui/link-component';
import { getFooterCached } from '@/features/payload-cms/api/cached-globals';
import {
  getImageAltInLocale,
  getRelativeImageUrl,
} from '@/features/payload-cms/payload-cms/utils/images-meta-fields';
import {
  getURLForLinkField,
  openURLInNewTab,
} from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import type { Locale, StaticTranslationString } from '@/types/types';
import { getBuildInfo } from '@/utils/get-build-info';
import { ForceDynamicOnBuild } from '@/utils/is-pre-rendering';
import { cn } from '@/utils/tailwindcss-override';
import { SiInstagram, SiYoutube } from '@icons-pack/react-simple-icons';
import { cacheLife, cacheTag } from 'next/cache';
import ImageNode from 'next/image';
import type React from 'react';
import { Fragment } from 'react';

interface Arguments {
  children: React.ReactNode;
}

// children pass through the cache untouched, so a client button can sit in the cached link row
const FooterLayoutCached: React.FC<{ locale: Locale; children?: React.ReactNode }> = async ({
  locale,
  children,
}) => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'footer');

  const { minimalFooterMenu, socialLinks, sponsors } = await getFooterCached(locale);

  const instagramLink = socialLinks?.instagram;
  const youTubeLink = socialLinks?.youtube;

  const instagramAriaLabel: StaticTranslationString = {
    de: 'Folge uns auf Instagram',
    en: 'Follow us on Instagram',
    fr: 'Suivez-nous sur Instagram',
  };

  const youTubeAriaLabel: StaticTranslationString = {
    de: 'Abonniere unseren YouTube-Kanal',
    en: 'Subscribe to our YouTube channel',
    fr: 'Abonnez-vous à notre chaîne YouTube',
  };

  return (
    <>
      {/* the row wraps rather than scrolling a small phone sideways; a label only breaks when it
          alone is wider than the screen, and then hyphenated in the page's language */}
      <div className="mb-2 flex flex-wrap justify-center gap-x-5 text-sm md:text-xs">
        {minimalFooterMenu?.map((footerMenuElement) => (
          <Fragment key={footerMenuElement.id}>
            <LinkComponent
              href={getURLForLinkField(footerMenuElement.linkField, locale) ?? ''}
              openInNewTab={openURLInNewTab(footerMenuElement.linkField)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center text-center hyphens-auto"
            >
              {footerMenuElement.label}
            </LinkComponent>
          </Fragment>
        ))}
        {children}
      </div>

      {sponsors !== undefined && sponsors !== null && sponsors.length > 0 && (
        <div className="mt-6 mb-4 flex flex-wrap items-center justify-center gap-4">
          {sponsors.map((sponsor) => {
            const url = getURLForLinkField(sponsor.linkField, locale);
            const image =
              typeof sponsor.logo === 'object' && sponsor.logo !== null ? sponsor.logo : undefined;
            const name = sponsor.name as string | undefined;

            if (!image?.url && !name) return <Fragment key={sponsor.id} />;

            let innerContent: React.ReactNode;
            if (image?.url) {
              innerContent = (
                <div className="relative size-full">
                  <ImageNode
                    src={getRelativeImageUrl(image.url)}
                    alt={getImageAltInLocale(locale, image)}
                    fill
                    sizes="(max-width: 639px) 80px, 160px"
                    className="object-contain"
                  />
                </div>
              );
            } else if (name !== undefined && name !== '') {
              innerContent = (
                <span className="font-heading text-conveniat-green p-1 text-center text-xs font-bold whitespace-pre-line sm:text-sm">
                  {name}
                </span>
              );
            }

            const cardContent = (
              <div className="flex aspect-square w-24 items-center justify-center overflow-hidden rounded bg-white p-2 sm:w-32">
                {innerContent}
              </div>
            );

            if (sponsor.linkField !== undefined && url !== undefined && url !== '') {
              return (
                <LinkComponent
                  key={sponsor.id}
                  href={url}
                  openInNewTab={openURLInNewTab(sponsor.linkField)}
                  hideExternalIcon
                  className="block no-underline"
                >
                  {cardContent}
                </LinkComponent>
              );
            }

            return <Fragment key={sponsor.id}>{cardContent}</Fragment>;
          })}
        </div>
      )}

      <div className="mb-2 flex items-center justify-center gap-2">
        {instagramLink !== null && instagramLink !== undefined && (
          <LinkComponent
            href={instagramLink}
            hideExternalIcon
            openInNewTab
            rel="noopener noreferrer"
            className="flex size-11 items-center justify-center rounded-full transition-colors duration-200"
            aria-label={instagramAriaLabel[locale]}
          >
            <SiInstagram className="h-5 w-5" />
          </LinkComponent>
        )}

        {youTubeLink !== null && youTubeLink !== undefined && (
          <LinkComponent
            href={youTubeLink}
            hideExternalIcon
            openInNewTab
            rel="noopener noreferrer"
            className="flex size-11 items-center justify-center rounded-full transition-colors duration-200"
            aria-label={youTubeAriaLabel[locale]}
          >
            {/* the logo spans its whole viewBox, so its anti-aliased sides fall outside the box */}
            <SiYoutube className="h-5 w-5 overflow-visible" />
          </LinkComponent>
        )}
      </div>
    </>
  );
};

// cached functions must be async
// eslint-disable-next-line @typescript-eslint/require-await
const FooterCopyrightText: React.FC = async () => {
  'use cache';
  const year = new Date().getFullYear();
  const copyright = `© ${year} · conveniat27`;

  return (
    <span className="font-heading mt-[32px] text-center text-[22px] leading-[24x] font-bold">
      {copyright}
    </span>
  );
};

const footerCopyrightText: StaticTranslationString = {
  de: 'vom',
  fr: 'de',
  en: 'from',
};

export const FooterBuildInfoText: React.FC<Arguments> = ({ children }: Arguments) => {
  return <span className="text-[12px] leading-[16px] font-light">{children}</span>;
};

export const FooterCopyrightArea: React.FC<{
  locale: Locale;
  inAppDesign: boolean;
}> = async ({ locale, inAppDesign }) => {
  const build = await getBuildInfo(locale);

  return (
    <>
      <div className="mb-[-8px] w-full">
        <FooterGraphic />
      </div>
      <div
        className={cn(
          'flex',
          'w-full',
          'flex-col',
          'items-center',
          'justify-center',
          'bg-green-600',
          'text-green-200',
          'pb-6',
          { 'pb-16': inAppDesign },
        )}
      >
        <FooterCopyrightText />
        <div className="mb-[20px] max-w-full px-6">
          <CeviSchweiz className="h-12 w-56 max-w-full" />
        </div>
        <div className="mb-[16px] flex w-full flex-col px-6 text-center">
          <ForceDynamicOnBuild>
            <FooterLayoutCached locale={locale}>
              {!inAppDesign && <CookieSettingsButton locale={locale} />}
            </FooterLayoutCached>
          </ForceDynamicOnBuild>

          {/* The build info may not be available in (local) development mode */}
          {!inAppDesign && build !== undefined && (
            <>
              <FooterBuildInfoText>
                Version {build.version}
                <NativeAppVersionInfo />
              </FooterBuildInfoText>
              <FooterBuildInfoText>
                Build {build.git.hash} {footerCopyrightText[locale]} {build.timestamp}
              </FooterBuildInfoText>
            </>
          )}
        </div>
      </div>
    </>
  );
};
