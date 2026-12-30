import { canManageHelperShifts } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { HofShiftQuotaGrid } from '@/features/payload-cms/payload-cms/components/hof-shift-quota-grid';
import { loadQuotaGrid } from '@/features/payload-cms/payload-cms/endpoints/hof-shift-quota-endpoints';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { StaticTranslationString } from '@/types/types';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, SetStepNav } from '@payloadcms/ui';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const title: StaticTranslationString = {
  de: 'Schicht-Kontingente',
  en: 'Shift quotas',
  fr: 'Quotas de services',
};

const intro: StaticTranslationString = {
  de: 'Wie viele Schichteinsätze jeder Hof pro Tag übernehmen muss, verteilt nach der Zahl seiner Leitenden. Zwei Einsätze einer Person zählen doppelt. Die AVP sorgt dafür, dass ihr Hof das Kontingent erfüllt, und sieht den Stand in der App. Mehr Anmeldungen sind erlaubt.',
  en: 'How many shifts each Hof has to take on per day, spread by the number of its leaders. Two shifts of one person count twice. The AVP makes sure their Hof meets the quota and sees where it stands in the app. More enrolments are allowed.',
  fr: 'Combien de services chaque Hof doit assurer par jour, répartis selon le nombre de ses responsables. Deux services d’une même personne comptent deux fois. L’AVP veille à ce que son Hof remplisse le quota et voit l’avancement dans l’app. Davantage d’inscriptions sont permises.',
};

/**
 * Admin view at `/admin/schicht-kontingente`: the Helferpool sets what each Hof takes on per
 * camp day. The quotas live in Postgres, beside the enrolments they are counted against, and
 * the grid writes them through the endpoints of the Schichteinsätze.
 */
export default async function HofShiftQuotaView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  if (!canManageHelperShifts({ req })) redirect(payload.config.routes.admin);
  const locale = getAdminLocale(i18n);
  const grid = await loadQuotaGrid(req);

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      {...(user ? { user } : {})}
      {...(viewActions === undefined ? {} : { viewActions })}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{title[locale]}</h1>
        <p className="mb-6 max-w-3xl text-(--theme-elevation-600)">{intro[locale]}</p>
        <HofShiftQuotaGrid initialGrid={grid} locale={locale} />
      </Gutter>
    </DefaultTemplate>
  );
}
