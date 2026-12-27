'use client';

import { Card } from '@/components/ui/card';
import type { HofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofDashboardInfo } from '@/features/hof-dashboard/api/hof-dashboard-infos';
import { AreaIcon } from '@/features/hof-dashboard/components/dashboard-ui';
import { DocumentLinks } from '@/features/hof-dashboard/components/document-links';
import type { HofDashboardAreaInfo } from '@/features/hof-dashboard/constants';
import { translate } from '@/features/hof-dashboard/texts';
import { LexicalRichTextSection } from '@/features/payload-cms/components/content-blocks/lexical-rich-text-section';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronDown } from 'lucide-react';
import type React from 'react';
import { useId, useState } from 'react';

/** The icon of the info's tab, its title, and what it is about in a line. */
const Head: React.FC<{ info: HofDashboardInfo; area: HofDashboardAreaInfo | undefined }> = ({
  info,
  area,
}) => (
  <>
    {area !== undefined && <AreaIcon icon={area.icon} />}
    <span className="min-w-0 flex-1">
      <span className="block text-base leading-snug font-medium text-green-900">{info.title}</span>
      {info.summary !== undefined && (
        <span className="block text-sm text-pretty text-green-700">{info.summary}</span>
      )}
    </span>
  </>
);

const InfoRow: React.FC<{
  info: HofDashboardInfo;
  area: HofDashboardAreaInfo | undefined;
  locale: Locale;
}> = ({ info, area, locale }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (info.body === undefined && info.documents.length === 0) {
    return (
      <li className="flex min-h-12 items-center gap-3 px-4 py-2">
        <Head info={info} area={area} />
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600"
        onClick={() => setOpen(!open)}
      >
        <Head info={info} area={area} />
        <ChevronDown
          aria-hidden
          className={cn('h-4 w-4 shrink-0 text-green-400 transition', open && 'rotate-180')}
        />
      </button>
      <div id={id} hidden={!open} className="space-y-4 px-4 pt-1 pb-4">
        {info.body !== undefined && (
          <div className="[&_li]:text-green-900 [&_p]:text-green-900">
            <LexicalRichTextSection richTextSection={info.body} locale={locale} />
          </div>
        )}
        {info.documents.length > 0 && <DocumentLinks documents={info.documents} locale={locale} />}
      </div>
    </li>
  );
};

/** What there is to know with nothing to hand in, under the forms and folded up. */
export const InfoList: React.FC<{
  data: Pick<HofDashboardData, 'infos' | 'areas'>;
  locale: Locale;
}> = ({ data: { infos = [], areas }, locale }) => {
  const headingId = useId();
  if (infos.length === 0) return <></>;
  return (
    <section aria-labelledby={headingId} className="max-w-3xl space-y-2">
      <h3 id={headingId} className="text-base font-semibold text-green-900">
        {translate('infos', locale)}
      </h3>
      <Card as="ul" divided className="overflow-clip">
        {infos.map((info) => (
          <InfoRow
            key={info.id}
            info={info}
            area={areas.find(({ id }) => id === info.area)}
            locale={locale}
          />
        ))}
      </Card>
    </section>
  );
};
