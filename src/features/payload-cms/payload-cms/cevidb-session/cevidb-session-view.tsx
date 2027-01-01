import { findAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import {
  LOG_PATIENCE_MS,
  waitAtMost,
} from '@/features/payload-cms/payload-cms/audit-log/wait-at-most';
import { CeviDatabaseSessionActions } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-actions';
import { CEVI_DATABASE_SESSION_ENTITY } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-endpoints';
import { ceviDatabaseSessionTexts as texts } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-texts';
import {
  FactRow,
  FactsPanel,
} from '@/features/payload-cms/payload-cms/components/shared/facts-panel';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { readRememberedUntil } from '@/features/payload-cms/payload-cms/utils/cevidb-browser-cookie';
import type { CeviDatabaseSessionStatus } from '@/features/payload-cms/payload-cms/utils/cevidb-session-status';
import { readCeviDatabaseSessionStatus } from '@/features/payload-cms/payload-cms/utils/cevidb-session-status';
import { redis } from '@/lib/db/redis';
import { HITOBITO_CONFIG } from '@/lib/hitobito';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import { Banner, Gutter, Pill, SetStepNav } from '@payloadcms/ui';
import type { DocumentViewServerProps } from 'payload';
import type React from 'react';

const SLUG = 'registration-management';

const logger = createLogger('cevidb-session');

const formatTime = (date: Date | string, locale: Locale): string =>
  new Date(date).toLocaleString(locale === 'en' ? 'en-GB' : `${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

interface LastSave {
  at?: Date;
  by?: string;
}

const readLastSave = async (): Promise<LastSave> => {
  try {
    const where = { entity: CEVI_DATABASE_SESSION_ENTITY, action: 'updated' };
    const [event] = await findAuditEvents(where, 1);
    return event === undefined ? {} : { at: event.createdAt, by: event.actorName };
  } catch (error: unknown) {
    logger.warn('Who stored the Cevi.DB session could not be read', { error });
    return {};
  }
};

/** Who stored the cookie and when, from the audit log. Empty when the log does not answer. */
const loadLastSave = (): Promise<LastSave> => waitAtMost(readLastSave(), LOG_PATIENCE_MS, {});

const PILL_STYLES = { alive: 'success', expired: 'error', unreachable: 'warning' } as const;

const SessionState: React.FC<{
  hasCookie: boolean;
  status: CeviDatabaseSessionStatus | undefined;
  locale: Locale;
}> = ({ hasCookie, status, locale }) => {
  if (!hasCookie || status === undefined) {
    return (
      <Pill pillStyle="light-gray" size="small">
        {texts[hasCookie ? 'unchecked' : 'noCookie'][locale]}
      </Pill>
    );
  }
  const { state, since, checkedAt } = status;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Pill pillStyle={PILL_STYLES[state]} size="small">
        {texts[state][locale]}
      </Pill>
      <span className="text-(--theme-elevation-600)">
        {state === 'alive'
          ? `${texts.checkedAt[locale]} ${formatTime(checkedAt, locale)}`
          : `${texts.since[locale]} ${formatTime(since, locale)}`}
      </span>
    </div>
  );
};

const Remembered: React.FC<{ until: Date | undefined; locale: Locale }> = ({ until, locale }) => {
  if (until === undefined) return <span className="text-(--theme-elevation-400)">–</span>;
  const label = until > new Date() ? texts.rememberedUntil : texts.rememberedEnded;
  return `${label[locale]} ${formatTime(until, locale)}`;
};

/**
 * The page of the Cevi.DB session, in place of Payload's form: whether the stored session works,
 * and what can be done with it. The cookie itself never leaves the server.
 */
const CeviDatabaseSessionView = async ({
  initPageResult,
}: DocumentViewServerProps): Promise<React.ReactElement> => {
  const { payload, i18n } = initPageResult.req;
  const locale = getAdminLocale(i18n);
  const settings = await payload.findGlobal({ slug: SLUG, context: { internal: true } });
  const cookie = (settings.browserCookie ?? '').trim();
  const hasCookie = cookie !== '';
  const savedAt = settings.updatedAt ?? '';
  const [status, lastSave] = hasCookie
    ? await Promise.all([readCeviDatabaseSessionStatus(redis, savedAt), loadLastSave()])
    : [];

  return (
    <>
      <SetStepNav nav={[{ label: texts.title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{texts.title[locale]}</h1>
        <p className="mb-6 max-w-3xl text-(--theme-elevation-600)">{texts.intro[locale]}</p>
        {status?.state === 'expired' && <Banner type="error">{texts.expiredBanner[locale]}</Banner>}
        {!hasCookie && <Banner type="error">{texts.noCookieBanner[locale]}</Banner>}
        <FactsPanel
          header={
            <>
              <h2 className="m-0 text-lg font-semibold">{texts.session[locale]}</h2>
              <CeviDatabaseSessionActions
                hasCookie={hasCookie}
                url={`${payload.config.routes.api}/globals/${SLUG}`}
                host={URL.parse(HITOBITO_CONFIG.baseUrl)?.host ?? 'db.cevi.ch'}
                locale={locale}
              />
            </>
          }
        >
          <FactRow label={texts.state[locale]}>
            <SessionState hasCookie={hasCookie} status={status} locale={locale} />
          </FactRow>
          {hasCookie && (
            <>
              <FactRow label={texts.stored[locale]}>
                {formatTime(lastSave?.at ?? savedAt, locale)}
                {lastSave?.by !== undefined && ` ${texts.storedBy[locale]} ${lastSave.by}`}
              </FactRow>
              <FactRow
                label={texts.remembered[locale]}
                hint={<InfoHint locale={locale}>{texts.rememberedHint[locale]}</InfoHint>}
              >
                <Remembered until={readRememberedUntil(cookie)} locale={locale} />
              </FactRow>
            </>
          )}
          <FactRow label={texts.usedFor[locale]}>{texts.uses[locale]}</FactRow>
        </FactsPanel>
      </Gutter>
    </>
  );
};

export default CeviDatabaseSessionView;
