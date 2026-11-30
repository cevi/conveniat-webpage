'use client';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { REGION_NAMES } from '@/config/regions';
import type { HofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofOverviewRow } from '@/features/hof-dashboard/api/hof-overview';
import { AreaView } from '@/features/hof-dashboard/components/area-view';
import {
  AccountButton,
  DashboardHeader,
  HofSwitch,
  ResponsibleLine,
  type Crumb,
} from '@/features/hof-dashboard/components/dashboard-header';
import {
  DashboardSkeleton,
  HofSkeleton,
  ResponsibleLineSkeleton,
} from '@/features/hof-dashboard/components/dashboard-skeleton';
import { DashboardTabList } from '@/features/hof-dashboard/components/dashboard-tabs';
import {
  AreaIcon,
  Panel,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { DocumentsView } from '@/features/hof-dashboard/components/documents-view';
import { HofOverviewTable } from '@/features/hof-dashboard/components/hof-overview-table';
import { MaterialOrdersView } from '@/features/hof-dashboard/components/material-orders-view';
import { OverviewView } from '@/features/hof-dashboard/components/overview-view';
import { RegionView } from '@/features/hof-dashboard/components/region-view';
import {
  MATERIAL_AREA,
  type HofDashboardArea,
  type HofDashboardAreaInfo,
} from '@/features/hof-dashboard/constants';
import { useRememberedHofId } from '@/features/hof-dashboard/hooks/use-remembered-hof-id';
import { useScrollToForm } from '@/features/hof-dashboard/hooks/use-scroll-to-form';
import { useTabInAddress } from '@/features/hof-dashboard/hooks/use-tab-in-address';
import { hasUnsavedWork } from '@/features/hof-dashboard/hooks/use-warn-before-leaving';
import { translate } from '@/features/hof-dashboard/texts';
import {
  getSubmissionProgress,
  isOpen,
  type SubmissionProgress,
} from '@/features/hof-dashboard/utils/submission-progress';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import { HitobitoNextAuthUserSchema } from '@/types/hitobito-next-auth-user';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import { FileText, LayoutGrid } from 'lucide-react';
import { signIn, useSession } from 'next-auth/react';
import type React from 'react';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

/**
 * A section of one Hof's dashboard: `overview`, `documents`, or the id of a tab of the
 * settings in between.
 */
type Tab = string;

const tabIdsOf = (areas: readonly HofDashboardAreaInfo[]): Tab[] => [
  'overview',
  ...areas.map((area) => area.id),
  'documents',
];

/** The view beside the regions, for a region manager who also opens Höfe. */
const HOF_VIEW = 'hof';

const NO_AREAS: HofDashboardAreaInfo[] = [];

/** What a reviewer can look at: every Hof (`hoefe`), the material `orders`, or one Hof's tabs. */
type ReviewerScreen = string;

const Message: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Panel className="space-y-4 text-base text-green-800">{children}</Panel>
);

// next-auth navigates to Cevi.DB itself. With `redirect: false` it answers `undefined` whenever
// it cannot load its providers, a second tap during the first redirect for one, so there is no
// response to read a URL from.
const signInWithCeviDatabase = async (): Promise<void> => {
  await signIn('cevi-db', { callbackUrl: globalThis.location.href });
};

/** Where every form stands today, by form id. */
const useProgress = (
  data: HofDashboardData | undefined,
): Record<string, SubmissionProgress> | undefined =>
  useMemo(() => {
    if (data === undefined) return;
    const now = new Date();
    return Object.fromEntries(
      data.forms.map((form) => [
        form.id,
        getSubmissionProgress(
          {
            mode: form.mode,
            deadline: form.deadline,
            statuses: form.entries.map((entry) => entry.status),
            closed: form.closed || form.finalized,
          },
          now,
        ),
      ]),
    );
  }, [data]);

const RetryMessage: React.FC<{ locale: Locale; onRetry: () => void }> = ({ locale, onRetry }) => (
  <Message>
    <p>{translate(globalThis.navigator.onLine ? 'loadError' : 'offline', locale)}</p>
    <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onRetry}>
      {translate('retry', locale)}
    </button>
  </Message>
);

/** One Hof's dashboard data, shared by its sections and the line under its name. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- tRPC's query result
const useHofDashboard = (hofId: string, locale: Locale) => {
  const trpc = useTRPC();
  return useQuery(
    trpc.hofDashboard.getHofDashboard.queryOptions(
      { hofId, locale },
      {
        // a reviewer's answer should reach the Hof within a look away; the app's defaults
        // would keep showing what was loaded until the next full reload
        staleTime: 30_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        // nothing here works offline, and yesterday's shape of it must not render after a deploy
        meta: { persist: false },
      },
    ),
  );
};

/** The Hof's responsible people under its name, once its dashboard has loaded. */
const HofResponsible: React.FC<{ hofId: string; locale: Locale }> = ({ hofId, locale }) => {
  const dashboard = useHofDashboard(hofId, locale);
  if (dashboard.isLoading) return <ResponsibleLineSkeleton />;
  if (dashboard.data === undefined) return <></>;
  return <ResponsibleLine people={dashboard.data.responsible} locale={locale} />;
};

/** One Hof's dashboard: its sections as a row of tabs, with what is open behind each. */
const DashboardForHof: React.FC<{
  hofId: string;
  tab: Tab;
  onTab: (tab: Tab) => void;
  locale: Locale;
}> = ({ hofId, tab, onTab, locale }) => {
  const [scrollTarget, setScrollTarget] = useState<string>();
  // the form an area shows, by area, so a look at another section keeps the choice
  const [chosenForms, setChosenForms] = useState<Partial<Record<HofDashboardArea, string>>>({});
  const clearScrollTarget = useCallback(() => setScrollTarget(undefined), []);
  const root = useRef<HTMLDivElement>(null);
  useScrollToForm(root, scrollTarget, clearScrollTarget);

  const dashboard = useHofDashboard(hofId, locale);
  const progress = useProgress(dashboard.data);

  if (dashboard.isLoading) return <HofSkeleton locale={locale} />;
  if (dashboard.data === undefined || progress === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void dashboard.refetch()} />;
  }
  const data = dashboard.data;

  const openForm = (area: HofDashboardArea, formId: string): void => {
    setChosenForms((chosen) => ({ ...chosen, [area]: formId }));
    onTab(area);
    setScrollTarget(formId);
  };
  const areaView = (area: HofDashboardAreaInfo): React.ReactNode => (
    <AreaView
      area={area}
      data={data}
      progress={progress}
      selectedFormId={chosenForms[area.id]}
      onSelect={(formId) => openForm(area.id, formId)}
      locale={locale}
    />
  );
  const tabIds = tabIdsOf(data.areas);
  const panels: Record<Tab, React.ReactNode> = {
    overview: (
      <OverviewView
        data={data}
        progress={progress}
        locale={locale}
        onOpen={openForm}
        onOpenArea={onTab}
        onOpenDocuments={() => onTab('documents')}
      />
    ),
    ...Object.fromEntries(data.areas.map((area) => [area.id, areaView(area)])),
    documents: <DocumentsView data={data} progress={progress} locale={locale} />,
  };
  const areaOf = (id: Tab): HofDashboardAreaInfo | undefined =>
    data.areas.find((area) => area.id === id);
  const tabLabel = (id: Tab): string => {
    if (id === 'overview') return translate('tabOverview', locale);
    if (id === 'documents') return translate('tabDocuments', locale);
    return areaOf(id)?.label[locale] ?? id;
  };
  const marker = (id: Tab): React.ReactNode => {
    const area = areaOf(id);
    if (area !== undefined) return <AreaIcon icon={area.icon} />;
    if (id === 'documents') return <FileText className="h-4 w-4" aria-hidden />;
    return <LayoutGrid className="h-4 w-4" aria-hidden />;
  };

  return (
    <div ref={root}>
      <TabGroup
        // a tab removed since the address named it opens the overview
        selectedIndex={Math.max(0, tabIds.indexOf(tab))}
        onChange={(index) => onTab(tabIds[index] ?? 'overview')}
        className="space-y-6"
      >
        <DashboardTabList
          tabs={tabIds.map((id) => {
            // what the Hof still has to hand in or revise behind an area's tab
            const open = data.forms.filter((form) => {
              const formProgress = progress[form.id];
              return form.area === id && formProgress !== undefined && isOpen(formProgress);
            }).length;
            return {
              label: tabLabel(id),
              marker: marker(id),
              open,
              openLabel: translate('openCount', locale, { n: open }),
            };
          })}
          label={translate('tabs', locale)}
        />
        {/* kept mounted, so what was typed into an open form survives a look at another tab */}
        <TabPanels className="@container min-w-0">
          {tabIds.map((id) => (
            <TabPanel key={id} unmount={false}>
              {panels[id]}
            </TabPanel>
          ))}
        </TabPanels>
      </TabGroup>
    </div>
  );
};

/** Whether the other Hof may replace this one's dashboard, and with it what was not saved. */
const maySwitch = (locale: Locale): boolean =>
  !hasUnsavedWork() || globalThis.confirm(translate('discardUnsaved', locale));

/** The last step of the path to a Hof: its name, or the switch where there is more than one. */
const hofCrumb = (
  hof: { id: string; name: string },
  hoefe: { id: string; name: string }[],
  onSwitch: (hofId: string) => void,
  locale: Locale,
): Crumb => ({
  label: hof.name,
  control:
    hoefe.length > 1 ? (
      <HofSwitch
        hoefe={hoefe}
        value={hof.id}
        onChange={(hofId) => {
          if (maySwitch(locale)) onSwitch(hofId);
        }}
        locale={locale}
      />
    ) : undefined,
});

/** The dashboard of a Hof's own people: their Hof, or a choice of theirs. */
const DashboardForAdministrator: React.FC<{
  hoefe: { id: string; name: string }[];
  areas: HofDashboardAreaInfo[];
  account: React.ReactNode;
  locale: Locale;
}> = ({ hoefe, areas, account, locale }) => {
  const tabIds = useMemo(() => tabIdsOf(areas), [areas]);
  const [tab, setTab] = useTabInAddress(tabIds, 'overview');
  const [selectedHofId, setSelectedHofId] = useRememberedHofId();
  const hof = hoefe.find((candidate) => candidate.id === selectedHofId) ?? hoefe[0];
  if (hof === undefined) return <></>;

  return (
    <div className="space-y-6">
      <DashboardHeader
        crumbs={[hofCrumb(hof, hoefe, setSelectedHofId, locale)]}
        subline={<HofResponsible hofId={hof.id} locale={locale} />}
        account={account}
        locale={locale}
      />
      <DashboardForHof key={hof.id} hofId={hof.id} tab={tab} onTab={setTab} locale={locale} />
    </div>
  );
};

/** The two views of the Ressort over every Hof, as a segmented control under its header. */
const ReviewerTabs: React.FC<{
  screen: 'hoefe' | 'orders';
  onScreen: (screen: 'hoefe' | 'orders') => void;
  locale: Locale;
}> = ({ screen, onScreen, locale }) => (
  <nav
    aria-label={translate('reviewerViews', locale)}
    className={cn(segmentedTrackClassName, 'w-fit max-w-full overflow-x-auto')}
  >
    {(['hoefe', 'orders'] as const).map((candidate) => (
      <button
        key={candidate}
        type="button"
        aria-current={candidate === screen ? 'page' : undefined}
        className={cn(
          segmentClassName(candidate === screen),
          'shrink-0 px-4 text-sm font-semibold',
        )}
        onClick={() => onScreen(candidate)}
      >
        {translate(candidate === 'hoefe' ? 'allHoefe' : 'materialOrders', locale)}
      </button>
    ))}
  </nav>
);

/**
 * The dashboard of the Ressorts: every Hof and the material orders, and from there one Hof's
 * dashboard, where they answer what it handed in. The address names the screen, so the back
 * button returns from a Hof to the list.
 */
const DashboardForReviewer: React.FC<{
  hoefe: { id: string; name: string }[];
  rows: HofOverviewRow[];
  areas: HofDashboardAreaInfo[];
  account: React.ReactNode;
  locale: Locale;
}> = ({ hoefe, rows, areas, account, locale }) => {
  const screens = useMemo((): ReviewerScreen[] => ['hoefe', 'orders', ...tabIdsOf(areas)], [areas]);
  const [screen, setScreen] = useTabInAddress(screens, 'hoefe');
  const [selectedHofId, setSelectedHofId] = useRememberedHofId();
  const hof = hoefe.find((candidate) => candidate.id === selectedHofId) ?? hoefe[0];

  const openHof = (hofId: string, area?: HofDashboardArea): void => {
    setSelectedHofId(hofId);
    setScreen(area ?? 'overview');
    globalThis.scrollTo({ top: 0 });
  };
  const toList = (): void => {
    if (maySwitch(locale)) setScreen('hoefe');
  };

  if (screen === 'hoefe' || screen === 'orders' || hof === undefined) {
    const list = screen === 'orders' ? 'orders' : 'hoefe';
    const title = translate(list === 'orders' ? 'materialOrders' : 'allHoefe', locale);
    return (
      <div className="space-y-6">
        <DashboardHeader
          crumbs={[{ label: title }]}
          badge={translate('reviewerView', locale)}
          account={account}
          locale={locale}
        />
        <ReviewerTabs screen={list} onScreen={setScreen} locale={locale} />
        {list === 'orders' ? (
          <MaterialOrdersView
            onOpenHof={(hofId) => openHof(hofId, MATERIAL_AREA)}
            locale={locale}
          />
        ) : (
          <HofOverviewTable hoefe={rows} areas={areas} onOpen={openHof} locale={locale} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeader
        crumbs={[
          { label: translate('allHoefe', locale), onClick: toList },
          hofCrumb(hof, hoefe, setSelectedHofId, locale),
        ]}
        subline={<HofResponsible hofId={hof.id} locale={locale} />}
        badge={translate('reviewerView', locale)}
        account={account}
        locale={locale}
      />
      <DashboardForHof key={hof.id} hofId={hof.id} tab={screen} onTab={setScreen} locale={locale} />
    </div>
  );
};

/** The dashboard of the Höfe a user opens, as their own people or as a reviewer. */
const DashboardForUser: React.FC<{ account: React.ReactNode; locale: Locale }> = ({
  account,
  locale,
}) => {
  const trpc = useTRPC();
  const hoefe = useQuery(
    trpc.hofDashboard.getMyHofList.queryOptions(undefined, {
      // a Hof the user was given or lost since the last visit
      refetchOnMount: true,
      meta: { persist: false },
    }),
  );
  // for the reviewers every Hof at a glance; empty for a Hof's own people
  const overview = useQuery(
    trpc.hofDashboard.getHofOverview.queryOptions(undefined, {
      staleTime: 30_000,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      meta: { persist: false },
    }),
  );
  // the regions the user manages, none for nearly everyone
  const regions = useQuery(
    trpc.hofDashboard.getRegionOverviewList.queryOptions(
      { locale },
      {
        staleTime: 60_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        meta: { persist: false },
      },
    ),
  );
  const [view, setView] = useState<string>();

  if (hoefe.isLoading || overview.isLoading || regions.isLoading) {
    return <DashboardSkeleton locale={locale} />;
  }
  if (hoefe.data === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void hoefe.refetch()} />;
  }
  // without any Hof the regions are all there may be, so a failed load must not read as no access
  if (hoefe.data.length === 0 && regions.data === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void regions.refetch()} />;
  }
  const managed = regions.data ?? [];
  if (hoefe.data.length === 0 && managed.length === 0) {
    return (
      <Message>
        <p>{translate('noAccess', locale)}</p>
      </Message>
    );
  }

  // without the overview a tab the address names opens the overview; the tabs still show
  const areas = overview.data?.areas ?? NO_AREAS;
  // a link to a tab of a Hof opens the Hof, whatever else its reader is
  const opensHof =
    view === undefined
      ? hoefe.data.length > 0 && globalThis.location.hash !== ''
      : view === HOF_VIEW;
  const region =
    opensHof && hoefe.data.length > 0
      ? undefined
      : (managed.find((candidate) => candidate.key === view) ?? managed[0]);
  const views = [
    ...managed.map(({ key }) => ({
      id: key,
      label: translate('regionTitle', locale, { region: REGION_NAMES[key][locale] }),
    })),
    ...(hoefe.data.length > 0 ? [{ id: HOF_VIEW, label: translate('hofDashboards', locale) }] : []),
  ];

  return (
    <div className="space-y-6">
      {views.length > 1 && managed.length > 0 && (
        <nav
          aria-label={translate('regionViews', locale)}
          className={cn(segmentedTrackClassName, 'w-fit max-w-full overflow-x-auto')}
        >
          {views.map(({ id, label }) => {
            const current = id === (region?.key ?? HOF_VIEW);
            return (
              <button
                key={id}
                type="button"
                aria-current={current ? 'page' : undefined}
                className={cn(segmentClassName(current), 'shrink-0 px-4 text-sm font-semibold')}
                onClick={() => {
                  if (region !== undefined || maySwitch(locale)) setView(id);
                }}
              >
                {label}
              </button>
            );
          })}
        </nav>
      )}
      {region !== undefined && (
        <>
          <DashboardHeader
            crumbs={[
              {
                label: translate('regionTitle', locale, {
                  region: REGION_NAMES[region.key][locale],
                }),
              },
            ]}
            badge={translate('regionView', locale)}
            account={account}
            locale={locale}
          />
          <RegionView key={region.key} region={region} locale={locale} />
        </>
      )}
      {/* without the overview a reviewer still reaches every Hof, through the choice of Höfe */}
      {region === undefined &&
        (overview.data?.isReviewer === true ? (
          <DashboardForReviewer
            hoefe={hoefe.data}
            rows={overview.data.hoefe}
            areas={areas}
            account={account}
            locale={locale}
          />
        ) : (
          <DashboardForAdministrator
            hoefe={hoefe.data}
            areas={areas}
            account={account}
            locale={locale}
          />
        ))}
    </div>
  );
};

const HofDashboardContent: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { data: session } = useSession();
  const status = useAuthStatus();

  if (status === 'loading') return <DashboardSkeleton locale={locale} />;
  if (status === 'unauthenticated') {
    return (
      <Message>
        <p>{translate('loginRequired', locale)}</p>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          onClick={() => void signInWithCeviDatabase()}
        >
          {translate('login', locale)}
        </button>
      </Message>
    );
  }
  const user = HitobitoNextAuthUserSchema.safeParse(session?.user).data;
  const name = user?.name ?? user?.email ?? '';
  return (
    <DashboardForUser
      account={
        user !== undefined && name !== '' ? (
          <AccountButton userId={user.uuid} name={name} locale={locale} />
        ) : undefined
      }
      locale={locale}
    />
  );
};

/**
 * The Hof dashboard as an editor places it on a page: the address administrators of a Hof
 * hand in its plans, order material and follow what the Ressorts say; the Ressorts see every
 * Hof and answer them. Signed-out visitors are asked to sign in; nothing is fetched for them,
 * since the tRPC client answers a 401 with a sign out and a redirect.
 *
 * Laid out by container queries: the block may sit in a content column narrower than the
 * viewport, or in a two-column block.
 */
export const HofDashboard: React.FC = () => (
  <div className="@container/dashboard">
    <HofDashboardContent />
  </div>
);
