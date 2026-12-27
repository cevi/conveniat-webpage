import { isEditor } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { PicassoPlanerWorkspace } from '@/features/picasso/components/picasso-planer-workspace';
import { loadAllPicassoPlans } from '@/features/picasso/payload-cms/picasso-actions';
import type { StaticTranslationString } from '@/types/types';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, SetStepNav } from '@payloadcms/ui';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const title: StaticTranslationString = {
  de: 'Picasso-Planer',
  en: 'Picasso Planner',
  fr: 'Planificateur Picasso',
};

const PicassoPlanerView: React.FC<AdminViewServerProps> = async ({
  initPageResult,
  params,
  searchParams,
}) => {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;

  if (!user || !isEditor({ req })) {
    redirect(payload.config.routes.admin);
  }

  const locale = getAdminLocale(i18n);
  const initialPlans = await loadAllPicassoPlans(payload, user);

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: title[locale] }]} />
      <Gutter>
        <PicassoPlanerWorkspace
          initialPlans={initialPlans}
          adminRoute={payload.config.routes.admin}
        />
      </Gutter>
    </DefaultTemplate>
  );
};

export default PicassoPlanerView;
