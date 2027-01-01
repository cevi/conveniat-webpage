import { featureFlagTexts as texts } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-page-texts';
import type { Locale } from '@/types/types';
import { BookOpenIcon } from 'lucide-react';
import type React from 'react';

/** The section of the guide about one flag; missing where the reader cannot open the guide. */
export const GuideLink: React.FC<{
  guideUrl: string | undefined;
  section: string;
  name: string;
  locale: Locale;
}> = ({ guideUrl, section, name, locale }) => {
  if (guideUrl === undefined) return <></>;
  const label = `${texts.guide[locale]}: ${name}`;
  return (
    <a
      href={`${guideUrl}#thema-${section}`}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={label}
      className="inline-flex text-(--theme-elevation-500) hover:text-(--theme-elevation-800)"
    >
      <BookOpenIcon className="size-4" aria-hidden />
    </a>
  );
};
