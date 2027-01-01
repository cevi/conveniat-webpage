import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { featureFlagTexts as texts } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-page-texts';
import { FlagPanel, FlagRow } from '@/features/payload-cms/payload-cms/feature-flags/flag-panel';
import { GuideLink } from '@/features/payload-cms/payload-cms/feature-flags/guide-link';
import type {
  ServerSetting,
  ServerSettingGroup,
} from '@/features/payload-cms/payload-cms/feature-flags/server-settings';
import { listServerSettings } from '@/features/payload-cms/payload-cms/feature-flags/server-settings';
import type { Locale } from '@/types/types';
import { Banner, Pill } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const COLUMNS =
  'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(6rem,15rem)]';

const SettingValue: React.FC<{
  value: ServerSetting['value'];
  group: ServerSettingGroup['id'];
  locale: Locale;
}> = ({ value, group, locale }) => {
  if (typeof value === 'string') return <span className="break-all">{value}</span>;
  // what is only for testing is nothing to be glad about when it is on
  const styleWhenOn = group === 'testing' ? 'warning' : 'success';
  return (
    <Pill size="small" pillStyle={value ? styleWhenOn : 'light-gray'}>
      {texts[value ? 'on' : 'off'][locale]}
    </Pill>
  );
};

/** What the server was started with, to read and not to change. */
export const ServerSettingsList: React.FC<{
  guideUrl: string | undefined;
  adminRoute: string;
  locale: Locale;
}> = ({ guideUrl, adminRoute, locale }) => (
  <>
    <Banner type="default">
      {texts.readOnly[locale]}
      {guideUrl !== undefined && (
        <>
          {' '}
          <a
            href={`${guideUrl}#thema-env--so-aendert-man-ein-env-flag`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline underline-offset-2"
          >
            {texts.howToChange[locale]}
            <ExternalLinkIcon className="size-3.5" aria-hidden />
          </a>
        </>
      )}
    </Banner>
    {listServerSettings(locale).map(({ id, title, hint, settings }) => (
      <FlagPanel
        key={id}
        title={
          <>
            {title[locale]}
            {hint !== undefined && <InfoHint locale={locale}>{hint[locale]}</InfoHint>}
          </>
        }
        headings={[
          texts.variable[locale],
          texts[id === 'values' || id === 'build' ? 'value' : 'state'][locale],
        ]}
        columns={COLUMNS}
      >
        {settings.map(({ label, description, variables, value, guide }) => (
          <FlagRow key={variables.join(',')} columns={COLUMNS}>
            <div className="min-w-0">
              <span className="flex items-center gap-1.5 font-semibold">
                {label[locale]}
                <GuideLink
                  guideUrl={guideUrl}
                  section={guide}
                  name={label[locale]}
                  locale={locale}
                />
              </span>
              {description !== undefined && (
                <span className="block text-sm text-(--theme-elevation-600)">
                  {description[locale]}
                </span>
              )}
            </div>
            <code className="bg-transparent p-0 text-xs break-all text-(--theme-elevation-600) max-md:order-3 max-md:col-span-2">
              {variables.join(', ')}
            </code>
            <div className="max-md:max-w-40 max-md:text-right">
              <SettingValue value={value} group={id} locale={locale} />
            </div>
          </FlagRow>
        ))}
      </FlagPanel>
    ))}
    <p className="mt-6 mb-0 max-w-3xl text-(--theme-elevation-600)">
      {texts.neverShown[locale]}{' '}
      <Link href={`${adminRoute}/access-overview`} className="underline underline-offset-2">
        {texts.accessOverview[locale]}
      </Link>
      .
    </p>
  </>
);
