import { NotFound } from '@/app/(frontend)/(not-found)/not-found';
import { PreviewErrorInPreview } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error-in-preview';
import { DesignCodes } from '@/utils/design-codes';
import { getRouteLocale } from '@/utils/get-route-locale';
import { design as rootDesignGetter } from 'next/root-params';
import type React from 'react';

// Next generates no root params for us, see `getRouteLocale`
const rootDesign = rootDesignGetter as () => Promise<string | undefined>;

/**
 * What a CMS page that calls `notFound()` shows. Most missing pages never get here: the proxy
 * rewrites them to `~not-found`, so that they answer 404. It leaves the home page and previews
 * alone.
 *
 * Next.js renders this into the data of every CMS page. Locale and design therefore come from the
 * path, a cookie or header read would keep each page out of its prerendered shell.
 */
const CmsPageNotFound: React.FC = async () => (
  <PreviewErrorInPreview>
    <NotFound
      locale={getRouteLocale()}
      inAppDesign={(await rootDesign()) === DesignCodes.APP_DESIGN}
    />
  </PreviewErrorInPreview>
);

export default CmsPageNotFound;
