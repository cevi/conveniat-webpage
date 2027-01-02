'use client';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { REGION_NAMES } from '@/config/regions';
import type { HofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofOverviewForm, HofOverviewRow } from '@/features/hof-dashboard/api/hof-overview';
import { AdminModeNeeded } from '@/features/hof-dashboard/components/admin-mode-needed';
import { AuditLogView } from '@/features/hof-dashboard/components/audit-log-view';
import {
  AccountButton,
  DashboardHeader,
  HofSwitch,
  ResponsibleLine,
  RoleBadge,
  RoleSwitch,
  type Crumb,
} from '@/features/hof-dashboard/components/dashboard-header';
import {
  DashboardSkeleton,
  HofSkeleton,
  ResponsibleLineSkeleton,
} from '@/features/hof-dashboard/components/dashboard-skeleton';
import {
  Panel,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { DocumentsView } from '@/features/hof-dashboard/components/documents-view';
import { FormListView, ReviewListView } from '@/features/hof-dashboard/components/form-list-view';
import { FormView } from '@/features/hof-dashboard/components/form-view';
import { HofGrid, NEW_GRID } from '@/features/hof-dashboard/components/hof-grid';
import { InfoList } from '@/features/hof-dashboard/components/info-list';
import {
  MaterialOrdersView,
  NEW_MATERIAL,
} from '@/features/hof-dashboard/components/material-orders-view';
import { RegionView } from '@/features/hof-dashboard/components/region-view';
import { RetryMessage } from '@/features/hof-dashboard/components/retry-message';
import { ReviewQueue, type ReviewDrafts } from '@/features/hof-dashboard/components/review-queue';
import { TimelineView } from '@/features/hof-dashboard/components/timeline-view';
import { MATERIAL_AREA, type HofDashboardAreaInfo } from '@/features/hof-dashboard/constants';
import { useAcceptHofArea } from '@/features/hof-dashboard/hooks/use-accept-hof-area';
import { useHofDashboard } from '@/features/hof-dashboard/hooks/use-hof-dashboard';
import {
  useRememberedHofId,
  useRememberedRole,
} from '@/features/hof-dashboard/hooks/use-remembered';
import { useScrollToForm } from '@/features/hof-dashboard/hooks/use-scroll-to-form';
import {
  formOfTab,
  formTab,
  orderOfTab,
  orderTab,
  reviewOfTab,
  reviewTab,
  useTabInAddress,
  type TabInAddress,
} from '@/features/hof-dashboard/hooks/use-tab-in-address';
import {
  hasUnsavedWork,
  useWarnBeforeLeaving,
} from '@/features/hof-dashboard/hooks/use-warn-before-leaving';
import { translate, type TextKey } from '@/features/hof-dashboard/texts';
import {
  roleIdOf,
  roleToOpen,
  type DashboardRole,
} from '@/features/hof-dashboard/utils/dashboard-roles';
import type { FormWithProgress } from '@/features/hof-dashboard/utils/hof-timeline';
import {
  getSubmissionProgress,
  isOpen,
  type SubmissionProgress,
} from '@/features/hof-dashboard/utils/submission-progress';
import { waitingEntries } from '@/features/hof-dashboard/utils/waiting-entries';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useLogin } from '@/hooks/use-login';
import { useTRPC } from '@/trpc/client';
import { HitobitoNextAuthUserSchema } from '@/types/hitobito-next-auth-user';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { CheckCheck } from 'lucide-react';
import { useSession } from 'next-auth/react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import { useQuery } from '@tanstack/react-query';

/**
 * What of one Hof is shown: one of its views, a form, or an area of the settings, which opens the
 * form to look at first there.
 */
type Tab = string;

/** The views of one Hof beside its forms. */
const HOF_VIEWS = ['overview', 'timeline', 'documents', 'hof-log'] as const;

type HofView = (typeof HOF_VIEWS)[number];

const HOF_VIEW_LABELS = {
  overview: 'viewList',
  timeline: 'viewTimeline',
  documents: 'tabDocuments',
  'hof-log': 'auditLog',
} as const satisfies Record<HofView, TextKey>;

const tabIdsOf = (areas: readonly HofDashboardAreaInfo[]): Tab[] => [
  ...HOF_VIEWS,
  ...areas.map((area) => area.id),
];

const NO_AREAS: HofDashboardAreaInfo[] = [];

/** What a reviewer looks at over every Hof: the Höfe, what waits for them, or the orders. */
const REVIEWER_LISTS = ['hoefe', 'review', 'orders', 'log'] as const;

type ReviewerList = (typeof REVIEWER_LISTS)[number];

const REVIEWER_LIST_LABELS = {
  hoefe: 'allHoefe',
  review: 'filterToReview',
  orders: 'material',
  log: 'auditLog',
} as const satisfies Record<ReviewerList, TextKey>;

/** A list over every Hof, a submission in the inbox, or one Hof's tabs. */
type ReviewerScreen = string;

/** The lists, then a submission of the inbox, then a Hof, then one of its forms. */
const reviewerDepth = (screen: ReviewerScreen): number => {
  if (formOfTab(screen) !== undefined) return 3;
  if (reviewOfTab(screen) !== undefined || orderOfTab(screen) !== undefined) return 1;
  return (REVIEWER_LISTS as readonly string[]).includes(screen) ? 0 : 2;
};

const Message: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Panel className="space-y-4 text-base text-green-800">{children}</Panel>
);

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

/** The Hof's responsible people under its name, once its dashboard has loaded. */
const HofResponsible: React.FC<{ hofId: string; asAvp: boolean; locale: Locale }> = ({
  hofId,
  asAvp,
  locale,
}) => {
  const dashboard = useHofDashboard(hofId, asAvp, locale);
  if (dashboard.isLoading) return <ResponsibleLineSkeleton />;
  if (dashboard.data === undefined) return <></>;
  return <ResponsibleLine people={dashboard.data.responsible} locale={locale} />;
};

/** Keeps the chosen view in sight where the choice is wider than the screen. */
const useShowCurrentView = (nav: RefObject<HTMLElement | null>, current: string): void => {
  useEffect(() => {
    const chosen = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (chosen === null || chosen === undefined) return;
    nav.current?.scrollTo({ left: chosen.offsetLeft - 16 });
  }, [nav, current]);
};

/** A choice between views, as a segmented control under the header. */
const ViewSwitch = <T extends string>({
  views,
  current,
  label,
  onChange,
}: {
  views: { id: T; name: string; count?: number }[];
  current: T;
  label: string;
  onChange: (view: T) => void;
}): React.ReactNode => {
  const nav = useRef<HTMLElement>(null);
  useShowCurrentView(nav, current);
  return (
    <nav
      ref={nav}
      aria-label={label}
      className={cn(segmentedTrackClassName, 'w-fit max-w-full overflow-x-auto')}
    >
      {views.map(({ id, name, count = 0 }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? 'page' : undefined}
          className={cn(
            segmentClassName(id === current),
            'shrink-0 px-2.5 text-sm font-semibold sm:px-4',
          )}
          onClick={() => onChange(id)}
        >
          {name}
          {count > 0 && <span className="ml-1 font-normal tabular-nums sm:ml-1.5">{count}</span>}
        </button>
      ))}
    </nav>
  );
};

/** Every form with where it stands, area by area, as every view lists them. */
const entriesOf = (
  data: HofDashboardData | undefined,
  progress: Record<string, SubmissionProgress> | undefined,
): FormWithProgress[] =>
  (data?.areas ?? []).flatMap((area) =>
    (data?.forms ?? []).flatMap((form): FormWithProgress[] => {
      const formProgress = progress?.[form.id];
      return form.area !== area.id || formProgress === undefined
        ? []
        : [{ form, progress: formProgress }];
    }),
  );

/**
 * Names the form an area's link opened: which one it is to look at first changes with every
 * answer, and the one on screen must not.
 */
const usePinnedForm = (tab: Tab, formId: string | undefined, replace: (tab: Tab) => void): void => {
  useEffect(() => {
    if (formId !== undefined && formOfTab(tab) === undefined) replace(formTab(formId));
  }, [tab, formId, replace]);
};

/** Back on a list, by whichever way, moves the focus to the row of the form that was open. */
const useFocusRow = (root: RefObject<HTMLElement | null>, formId: string | undefined): void => {
  const left = useRef<string>(undefined);
  useEffect(() => {
    if (formId === undefined && left.current !== undefined) {
      root.current
        ?.querySelector<HTMLElement>(`[data-opens="${CSS.escape(left.current)}"]`)
        ?.focus();
    }
    left.current = formId;
  }, [root, formId]);
};

/**
 * The form a tab opens: the one it names, or the one to look at first of the area it names, for
 * a reviewer the first one that waits, for the Hof the first one still open.
 */
const formIdOf = (
  tab: Tab,
  entries: readonly FormWithProgress[],
  isReviewer: boolean,
): string | undefined => {
  const named = formOfTab(tab);
  if (named !== undefined) return entries.find(({ form }) => form.id === named)?.form.id;
  const ofArea = entries.filter(({ form }) => form.area === tab);
  const first = isReviewer ? ofArea.find(({ form }) => waitingEntries(form).length > 0) : undefined;
  return (first ?? ofArea.find(({ progress }) => isOpen(progress)) ?? ofArea[0])?.form.id;
};

/** Accepts all of a Hof at once but its material orders, confirmed one by one. Asks in place. */
const AcceptHof: React.FC<{ data: HofDashboardData; locale: Locale }> = ({ data, locale }) => {
  const { accept, pendingHofId } = useAcceptHofArea(locale);
  const [asking, setAsking] = useState(false);
  const pending = pendingHofId !== undefined;
  const focusOnMount = useCallback((button: HTMLButtonElement | null) => button?.focus(), []);
  const areas = data.forms.flatMap((form) =>
    form.area === MATERIAL_AREA ? [] : waitingEntries(form).map(() => form.area),
  );
  if (areas.length === 0) return <></>;
  if (!asking) {
    return (
      <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setAsking(true)}>
        <CheckCheck aria-hidden />
        {translate('acceptArea', locale)}
      </button>
    );
  }
  return (
    <div role="group" className="bg-quiet basis-full space-y-3 rounded-xl px-5 py-4">
      <p className="text-base text-pretty text-green-900">
        {translate('acceptHofQuestion', locale, { n: areas.length, hof: data.hof.name })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={pending}
          onClick={() =>
            void accept(data.hof.id, [...new Set(areas)]).finally(() => setAsking(false))
          }
        >
          {translate('acceptArea', locale)}
        </button>
        <button
          type="button"
          // the button that asked is gone, so the focus lands on the safe answer
          ref={focusOnMount}
          className={SECONDARY_BUTTON_CLASS}
          disabled={pending}
          onClick={() => setAsking(false)}
        >
          {translate('cancel', locale)}
        </button>
      </div>
    </div>
  );
};

/**
 * One Hof's dashboard: its forms as a list or on the way to the camp, and its documents; a form
 * opens beside the list of all of them.
 */
const DashboardForHof: React.FC<{
  hofId: string;
  /** As its AVP, for a reviewer who is both. */
  asAvp: boolean;
  address: TabInAddress;
  locale: Locale;
}> = ({ hofId, asAvp, address: { tab, select, replace, back }, locale }) => {
  const [scrollTarget, setScrollTarget] = useState<string>();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  // the view a form was opened from here, for the way back
  const [cameFrom, setCameFrom] = useState<HofView>();
  const clearScrollTarget = useCallback(() => setScrollTarget(undefined), []);
  const root = useRef<HTMLDivElement>(null);
  useScrollToForm(root, scrollTarget, clearScrollTarget);

  const dashboard = useHofDashboard(hofId, asAvp, locale);
  const progress = useProgress(dashboard.data);
  const entries = useMemo(() => entriesOf(dashboard.data, progress), [dashboard.data, progress]);
  const formId = formIdOf(tab, entries, dashboard.data?.isReviewer === true);
  useFocusRow(root, formId);
  usePinnedForm(tab, formId, replace);

  if (dashboard.isLoading) return <HofSkeleton locale={locale} />;
  if (dashboard.data === undefined || progress === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void dashboard.refetch()} />;
  }
  const data = dashboard.data;
  // a form or area removed since the address named it opens the list
  const view = HOF_VIEWS.find((candidate) => candidate === tab) ?? 'overview';
  // also the one the address named, which nobody opened from here
  if (formId !== undefined && !opened.has(formId)) setOpened(new Set([...opened, formId]));

  const openForm = (id: string): void => {
    if (formId === undefined) setCameFrom(view);
    select(formTab(id));
    setScrollTarget(id);
  };
  const backToList = (): void => {
    if (cameFrom === undefined) replace('overview');
    else back(cameFrom);
    setCameFrom(undefined);
  };
  const shared = { entries, onOpen: openForm, locale };

  return (
    <div ref={root} className="@container min-w-0">
      {formId === undefined && (
        <div className="space-y-6">
          <ViewSwitch
            views={HOF_VIEWS.map((id) => ({ id, name: translate(HOF_VIEW_LABELS[id], locale) }))}
            current={view}
            label={translate('reviewerViews', locale)}
            onChange={select}
          />
          {view === 'overview' && !data.isReviewer && (
            <FormListView areas={data.areas} {...shared} />
          )}
          {view === 'overview' && data.isReviewer && (
            <ReviewListView
              areas={data.areas}
              acceptAll={<AcceptHof data={data} locale={locale} />}
              {...shared}
            />
          )}
          {view === 'overview' && <InfoList data={data} locale={locale} />}
          {view === 'hof-log' && (
            <AuditLogView
              hofId={data.hof.id}
              onOpen={({ form }) => form !== undefined && openForm(form.id)}
              locale={locale}
            />
          )}
          {view === 'timeline' && (
            <TimelineView deadlines={data.deadlines} isReviewer={data.isReviewer} {...shared} />
          )}
          {view === 'documents' && (
            <DocumentsView data={data} progress={progress} locale={locale} />
          )}
        </div>
      )}
      <FormView data={data} currentId={formId} openedIds={opened} onBack={backToList} {...shared} />
    </div>
  );
};

/** Whether the other Hof may replace this one's dashboard, and with it what was not saved. */
const maySwitch = (locale: Locale, kept = 0): boolean =>
  !hasUnsavedWork(kept) || globalThis.confirm(translate('discardUnsaved', locale));

/** The last step of the path to a Hof: its name, or the switch where there is more than one. */
const hofCrumb = (
  hof: { id: string; name: string },
  hoefe: { id: string; name: string }[],
  onSwitch: (hofId: string) => void,
  locale: Locale,
  kept = 0,
): Crumb => ({
  label: hof.name,
  control:
    hoefe.length > 1 ? (
      <HofSwitch
        hoefe={hoefe}
        value={hof.id}
        onChange={(hofId) => {
          if (maySwitch(locale, kept)) onSwitch(hofId);
        }}
        locale={locale}
      />
    ) : undefined,
});

/** The dashboard of a Hof's own people: their Hof, or a choice of theirs. */
const DashboardForAdministrator: React.FC<{
  hoefe: { id: string; name: string }[];
  /** Asked of the server only for a reviewer: anyone else has no other view of a Hof. */
  asAvp: boolean;
  areas: HofDashboardAreaInfo[];
  account: React.ReactNode;
  locale: Locale;
}> = ({ hoefe, asAvp, areas, account, locale }) => {
  const tabIds = useMemo(() => tabIdsOf(areas), [areas]);
  const address = useTabInAddress(tabIds, 'overview');
  const [selectedHofId, setSelectedHofId] = useRememberedHofId();
  const hof = hoefe.find((candidate) => candidate.id === selectedHofId) ?? hoefe[0];
  if (hof === undefined) return <></>;

  return (
    <div className="space-y-6">
      <DashboardHeader
        crumbs={[hofCrumb(hof, hoefe, setSelectedHofId, locale)]}
        subline={<HofResponsible hofId={hof.id} asAvp={asAvp} locale={locale} />}
        account={account}
        locale={locale}
      />
      <DashboardForHof
        key={hof.id}
        hofId={hof.id}
        asAvp={asAvp}
        address={address}
        locale={locale}
      />
    </div>
  );
};

/**
 * The dashboard of the Ressorts: every Hof, what waits for them and the material orders, and
 * from there one Hof's dashboard, where they answer what it handed in. The address names the
 * screen, so the back button returns from a Hof to the list.
 */
const DashboardForReviewer: React.FC<{
  hoefe: { id: string; name: string }[];
  rows: HofOverviewRow[];
  forms: HofOverviewForm[];
  areas: HofDashboardAreaInfo[];
  account: React.ReactNode;
  locale: Locale;
}> = ({ hoefe, rows, forms, areas, account, locale }) => {
  const screens = useMemo((): ReviewerScreen[] => [...REVIEWER_LISTS, ...tabIdsOf(areas)], [areas]);
  const address = useTabInAddress(screens, 'hoefe', reviewerDepth);
  const { tab: screen, select } = address;
  const [selectedHofId, setSelectedHofId] = useRememberedHofId();
  const hof = hoefe.find((candidate) => candidate.id === selectedHofId) ?? hoefe[0];

  const openHof = (hofId: string, tab = 'overview'): void => {
    setSelectedHofId(hofId);
    select(tab);
    globalThis.scrollTo({ top: 0 });
  };
  // comments half written in the inbox, kept over a look at a Hof or the grid
  const [drafts, setDrafts] = useState<ReviewDrafts>({});
  const drafted = Object.values(drafts).some((draft) => draft.trim() !== '');
  useWarnBeforeLeaving(drafted);
  const keptParts = drafted ? 1 : 0;
  const toList = (): void => {
    if (maySwitch(locale, keptParts)) select('hoefe');
  };
  const [grid, setGrid] = useState(NEW_GRID);
  const [material, setMaterial] = useState(NEW_MATERIAL);
  const keepDraft = (id: string, text: string): void =>
    setDrafts((texts) => ({ ...texts, [id]: text }));
  const { replace } = address;
  const dropOrder = useCallback(() => replace('orders'), [replace]);

  const submissionId = reviewOfTab(screen);
  const order = orderOfTab(screen);
  // the list it goes back to shows the form of the order
  if (order !== undefined && order.formId !== material.formId) {
    setMaterial({ ...material, formId: order.formId });
  }
  const namedList = ((): ReviewerList | undefined => {
    if (submissionId !== undefined) return 'review';
    if (order !== undefined) return 'orders';
    return REVIEWER_LISTS.find((candidate) => candidate === screen);
  })();
  if (namedList !== undefined || hof === undefined) {
    const list = namedList ?? 'hoefe';
    const toReview = rows.reduce(
      (sum, row) => sum + Object.values(row.areas).reduce((ofRow, { toReview: n }) => ofRow + n, 0),
      0,
    );
    return (
      <div className="space-y-6">
        <DashboardHeader crumbs={[]} account={account} locale={locale} />
        <ViewSwitch
          views={REVIEWER_LISTS.map((id) => ({
            id,
            name: translate(REVIEWER_LIST_LABELS[id], locale),
            count: id === 'review' ? toReview : 0,
          }))}
          current={list}
          label={translate('reviewerViews', locale)}
          onChange={(next) => {
            // only a Hof that was opened is come back from
            setGrid({ ...grid, openedId: undefined, scrollTop: 0 });
            select(next);
          }}
        />
        {list === 'log' && (
          <AuditLogView
            onOpen={({ hof: of, form }) =>
              of !== undefined && openHof(of.id, form && formTab(form.id))
            }
            locale={locale}
          />
        )}
        {list === 'orders' && (
          <MaterialOrdersView
            order={order}
            onOrder={(next) => {
              if (next === undefined) address.back('orders');
              else select(orderTab(next.formId, next.hofId));
              globalThis.scrollTo({ top: 0 });
            }}
            onUnknownOrder={dropOrder}
            onOpenHof={(hofId, formId) => openHof(hofId, formTab(formId))}
            memory={material}
            onRemember={setMaterial}
            drafts={drafts}
            onDraft={keepDraft}
            locale={locale}
          />
        )}
        {list === 'review' && (
          <ReviewQueue
            chosenId={submissionId}
            onChoose={(id) => {
              if (id !== undefined) select(reviewTab(id));
              else if (submissionId !== undefined) address.back('review');
            }}
            onOpenHof={(hofId, form) => openHof(hofId, formTab(form.id))}
            drafts={drafts}
            onDraft={keepDraft}
            locale={locale}
          />
        )}
        {list === 'hoefe' && (
          <HofGrid
            hoefe={rows}
            forms={forms}
            onOpen={(hofId, form) => openHof(hofId, form && formTab(form.id))}
            memory={grid}
            onRemember={setGrid}
            locale={locale}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeader
        crumbs={[
          { label: translate('allHoefe', locale), onClick: toList },
          hofCrumb(hof, hoefe, setSelectedHofId, locale, keptParts),
        ]}
        subline={<HofResponsible hofId={hof.id} asAvp={false} locale={locale} />}
        account={account}
        locale={locale}
      />
      <DashboardForHof
        key={hof.id}
        hofId={hof.id}
        asAvp={false}
        address={address}
        locale={locale}
      />
    </div>
  );
};

/** The dashboard in each role a user has: their Höfe, every Hof as a reviewer, or a region. */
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
  const [chosenRole, setChosenRole] = useState<string>();
  const [rememberedRole, rememberRole] = useRememberedRole();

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
    // it alone knows whether the admin login is all that is missing
    if (overview.data === undefined) {
      return <RetryMessage locale={locale} onRetry={() => void overview.refetch()} />;
    }
    return (
      <div className="space-y-6">
        <DashboardHeader crumbs={[]} account={account} locale={locale} />
        {overview.data.needsAdminMode === true ? (
          <AdminModeNeeded locale={locale} />
        ) : (
          <Message>
            <p>{translate('noAccess', locale)}</p>
          </Message>
        )}
      </div>
    );
  }

  // without the overview a tab the address names opens the overview; the tabs still show
  const areas = overview.data?.areas ?? NO_AREAS;
  const isReviewer = overview.data?.isReviewer === true;
  // without the overview a reviewer still reaches every Hof, through the choice of Höfe
  const ownHoefe = isReviewer ? (overview.data?.ownHoefe ?? []) : hoefe.data;
  const roles: DashboardRole[] = [
    ...managed.map(({ key }): DashboardRole => ({ kind: 'region', region: key })),
    ...(isReviewer && hoefe.data.length > 0 ? [{ kind: 'reviewer' } as const] : []),
    ...(ownHoefe.length > 0 ? [{ kind: 'avp' } as const] : []),
  ];
  const role = roleToOpen(roles, {
    chosen: chosenRole,
    remembered: rememberedRole,
    linksToHof: globalThis.location.hash !== '',
  });
  if (role === undefined) return <></>;

  const roleName = (candidate: DashboardRole): string => {
    if (candidate.kind === 'reviewer') return translate('reviewerView', locale);
    if (candidate.kind === 'avp') return translate('avpView', locale);
    return translate('regionTitle', locale, { region: REGION_NAMES[candidate.region][locale] });
  };
  const roleSwitch =
    roles.length > 1 ? (
      <RoleSwitch
        roles={roles.map((candidate) => ({
          id: roleIdOf(candidate),
          name: roleName(candidate),
        }))}
        value={roleIdOf(role)}
        onChange={(roleId) => {
          if (!maySwitch(locale)) return;
          // what the address names belongs to the Hof of the other role
          const { pathname, search } = globalThis.location;
          globalThis.history.replaceState(undefined, '', `${pathname}${search}`);
          setChosenRole(roleId);
          rememberRole(roleId);
        }}
        locale={locale}
      />
    ) : undefined;
  const signedIn = (
    <>
      {roleSwitch}
      {roleSwitch === undefined && role.kind !== 'avp' && (
        <RoleBadge>
          {translate(role.kind === 'reviewer' ? 'reviewerView' : 'regionView', locale)}
        </RoleBadge>
      )}
      {account}
    </>
  );

  if (role.kind === 'reviewer') {
    return (
      <DashboardForReviewer
        hoefe={hoefe.data}
        rows={overview.data?.hoefe ?? []}
        // missing from a server of before the grid, which answers while a release rolls out
        forms={overview.data?.forms ?? []}
        areas={areas}
        account={signedIn}
        locale={locale}
      />
    );
  }
  if (role.kind === 'avp') {
    return (
      <DashboardForAdministrator
        hoefe={ownHoefe}
        asAvp={isReviewer}
        areas={areas}
        account={signedIn}
        locale={locale}
      />
    );
  }
  const region = managed.find(({ key }) => key === role.region);
  if (region === undefined) return <></>;
  return (
    <div className="space-y-6">
      <DashboardHeader
        crumbs={[
          {
            label: roleName(role),
            // the choice of roles says it too, where it is wide enough to
            control:
              roleSwitch === undefined ? undefined : (
                <span aria-current="page" className="text-heading font-semibold lg:hidden">
                  {roleName(role)}
                </span>
              ),
          },
        ]}
        account={signedIn}
        locale={locale}
      />
      <RegionView key={region.key} region={region} locale={locale} />
    </div>
  );
};

const HofDashboardContent: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { data: session } = useSession();
  const status = useAuthStatus();
  const { login, isConnecting } = useLogin();

  if (status === 'loading') return <DashboardSkeleton locale={locale} />;
  if (status === 'unauthenticated') {
    return (
      <Message>
        <p>{translate('loginRequired', locale)}</p>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={isConnecting}
          onClick={() => login()}
        >
          <LoginButtonContent isConnecting={isConnecting} locale={locale}>
            {translate('login', locale)}
          </LoginButtonContent>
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
