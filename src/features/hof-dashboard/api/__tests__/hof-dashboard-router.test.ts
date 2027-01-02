import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

const mockData = jest.fn();
const mockWithdraw = jest.fn();
const mockReview = jest.fn();
const mockComment = jest.fn();
const mockOverview = jest.fn();
const mockAcceptArea = jest.fn();
const mockMaterialOrders = jest.fn();
const mockRegions = jest.fn();
const mockAuditLog = jest.fn();

const HOEFE = [
  { id: 'hof-nord', name: 'Hof Nord', groupId: '990001' },
  { id: 'hof-sued', name: 'Hof Süd', groupId: '990002' },
];

/** Hof Nord's address administrators, as the login stored their Cevi.DB roles. */
const HOF_NORD_ADMINS = new Set(['user-8', 'web-avp']);
const mockPayload = {
  findByID: jest.fn(({ id }: { id: string }) =>
    Promise.resolve({
      groups: HOF_NORD_ADMINS.has(id)
        ? [{ id: 990_001, role_class: 'Group::MitgliederorganisationExterne::Adressverwalter' }]
        : [],
    }),
  ),
  // settings never saved with tabs
  findGlobal: jest.fn(() => Promise.resolve({})),
  find: jest.fn(({ where }: { where?: { groupId: { in: string[] } } }) =>
    Promise.resolve({
      docs: HOEFE.filter((hof) => where === undefined || where.groupId.in.includes(hof.groupId)),
    }),
  ),
};

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: (): Promise<unknown> => Promise.resolve(mockPayload) }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): Record<string, jest.Mock> => ({ debug: jest.fn(), warn: jest.fn() }),
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    FEATURE_ENABLE_HOF_DASHBOARD: true,
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [542],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [543],
    CEVIDB_GROUP_PROGRAM_TEAM: [544],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [
      { region: 'region_bern', groupId: 801 },
      { region: 'region_basel', groupId: 802 },
    ],
  },
}));
jest.mock('@/features/hof-dashboard/api/hof-dashboard-data', () => ({
  getHofDashboardData: (...parameters: unknown[]): unknown => mockData(...parameters),
}));
jest.mock('@/features/hof-dashboard/api/hof-dashboard-mutations', () => ({
  withdrawHofSubmission: (...parameters: unknown[]): unknown => mockWithdraw(...parameters),
  reviewHofSubmission: (...parameters: unknown[]): unknown => mockReview(...parameters),
  commentHofSubmission: (...parameters: unknown[]): unknown => mockComment(...parameters),
  acceptHofArea: (...parameters: unknown[]): unknown => mockAcceptArea(...parameters),
}));
jest.mock('@/features/hof-dashboard/api/audit-log', () => ({
  MAX_AUDIT_EVENTS: 2000,
  getAuditLog: (...parameters: unknown[]): unknown => mockAuditLog(...parameters),
}));
jest.mock('@/features/hof-dashboard/api/material-orders', () => ({
  getMaterialOrders: (...parameters: unknown[]): unknown => mockMaterialOrders(...parameters),
}));
jest.mock('@/features/hof-dashboard/api/hof-overview', () => ({
  getHofOverview: (...parameters: unknown[]): unknown => mockOverview(...parameters),
}));
jest.mock('@/features/hof-dashboard/api/region-overview', () => ({
  getRegionOverviews: (...parameters: unknown[]): unknown => mockRegions(...parameters),
}));
// see admin-router-access.test.ts: a direct caller never serializes anything
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { hofDashboardRouter } from '@/features/hof-dashboard/api/hof-dashboard-router';
import { DEFAULT_HOF_DASHBOARD_AREAS } from '@/features/hof-dashboard/constants';

const createCaller = createCallerFactory(hofDashboardRouter);

const { environmentVariables } = jest.requireMock<{
  environmentVariables: { FEATURE_ENABLE_HOF_DASHBOARD: boolean };
}>('@/config/environment-variables');

const callerAs = (user?: unknown): ReturnType<typeof createCaller> =>
  createCaller({ user, prisma: {}, locale: 'de' } as unknown as Context);

const hofNordAdmin = callerAs({ uuid: 'user-8', group_ids: [990_001] });
// the session's name already reads "First Last v/o Cevi name"
const regionManager = callerAs({ uuid: 'region-1', group_ids: [801] });
const reviewer = callerAs({ uuid: 'web-1', name: 'Sara Keller v/o Biber', group_ids: [542] });
const reviewingAvp = callerAs({ uuid: 'web-avp', group_ids: [542, 990_001] });

beforeEach(() => {
  jest.clearAllMocks();
  environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD = true;
  mockData.mockResolvedValue({ hof: { id: 'hof-sued', name: 'Hof Süd' } });
  mockOverview.mockResolvedValue({ forms: [], hoefe: [] });
  mockAcceptArea.mockResolvedValue(2);
});

describe('hofDashboardRouter', () => {
  it('lists only the Höfe a Hof administrator administers', async () => {
    await expect(hofNordAdmin.getMyHofList()).resolves.toEqual([
      { id: 'hof-nord', name: 'Hof Nord' },
    ]);
  });

  it("refuses another Hof's dashboard before reading it", async () => {
    await expect(hofNordAdmin.getHofDashboard({ hofId: 'hof-sued' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mockData).not.toHaveBeenCalled();
  });

  it("refuses to withdraw another Hof's submission before touching it", async () => {
    await expect(
      hofNordAdmin.deleteSubmission({ hofId: 'hof-sued', submissionId: 'sub-1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('withdraws a submission of the own Hof', async () => {
    await hofNordAdmin.deleteSubmission({ hofId: 'hof-nord', submissionId: 'sub-1' });
    expect(mockWithdraw).toHaveBeenCalledWith(
      { id: 'hof-nord', name: 'Hof Nord' },
      'sub-1',
      expect.objectContaining({ id: 'user-8' }),
    );
  });

  it('opens the own Hof in the language asked for, and not as a reviewer', async () => {
    await hofNordAdmin.getHofDashboard({ hofId: 'hof-nord', locale: 'fr' });
    expect(mockData).toHaveBeenCalledWith('hof-nord', 'fr', false);
  });

  it("falls back to the reader's language without one asked for", async () => {
    await hofNordAdmin.getHofDashboard({ hofId: 'hof-nord' });
    expect(mockData).toHaveBeenCalledWith('hof-nord', 'de', false);
  });

  it('shows a region manager their own region and no other', async () => {
    mockRegions.mockResolvedValue([]);
    await regionManager.getRegionOverviewList({ locale: 'fr' });
    expect(mockRegions).toHaveBeenCalledWith(['region_bern'], 'fr');
  });

  it('shows no region to a Hof or a reviewer', async () => {
    mockRegions.mockResolvedValue([]);
    await hofNordAdmin.getRegionOverviewList({ locale: 'de' });
    await reviewer.getRegionOverviewList({ locale: 'de' });
    expect(mockRegions.mock.calls).toEqual([
      [[], 'de'],
      [[], 'de'],
    ]);
  });

  it('opens no Hof to a region manager, nor what the reviewers do', async () => {
    mockPayload.findByID.mockResolvedValueOnce({ groups: [] });
    await expect(regionManager.getHofDashboard({ hofId: 'hof-nord' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      regionManager.updateSubmissionReview({ hofId: 'hof-nord', submissionId: 'a' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(regionManager.getMaterialOrderList()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(regionManager.getHofOverview()).resolves.toMatchObject({ hoefe: [] });
  });

  it('tells an admin without the admin login that it is missing, and nobody else', async () => {
    const admin = callerAs({ uuid: 'admin-1', group_ids: [], member_group_ids: [541] });
    await expect(admin.getHofOverview()).resolves.toMatchObject({
      isReviewer: false,
      needsAdminMode: true,
      hoefe: [],
    });
    expect(mockOverview).not.toHaveBeenCalled();
    await expect(hofNordAdmin.getHofOverview()).resolves.toMatchObject({ needsAdminMode: false });
  });

  it('lets a reviewer open any Hof, as a reviewer', async () => {
    await reviewer.getHofDashboard({ hofId: 'hof-sued' });
    expect(mockData).toHaveBeenCalledWith('hof-sued', 'de', true);
  });

  it('lets a reviewer open a Hof they are AVP of as its AVP, and no other that way', async () => {
    await reviewingAvp.getHofDashboard({ hofId: 'hof-nord', asAvp: true });
    expect(mockData).toHaveBeenLastCalledWith('hof-nord', 'de', false);
    await reviewingAvp.getHofDashboard({ hofId: 'hof-nord' });
    expect(mockData).toHaveBeenLastCalledWith('hof-nord', 'de', true);
    await reviewingAvp.deleteSubmission({ hofId: 'hof-nord', submissionId: 'sub-1' });
    expect(mockWithdraw).toHaveBeenCalledWith(
      { id: 'hof-nord', name: 'Hof Nord' },
      'sub-1',
      expect.objectContaining({ id: 'web-avp' }),
    );

    await expect(
      reviewingAvp.getHofDashboard({ hofId: 'hof-sued', asAvp: true }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      reviewingAvp.deleteSubmission({ hofId: 'hof-sued', submissionId: 'sub-1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(reviewingAvp.getHofOverview()).resolves.toMatchObject({
      ownHoefe: [{ id: 'hof-nord', name: 'Hof Nord' }],
    });
  });

  it('leaves the review to the reviewers, and withdrawing to the Hof', async () => {
    const review = { hofId: 'hof-nord', submissionId: 'plan-2' };
    await expect(
      hofNordAdmin.updateSubmissionReview({ ...review, status: 'accepted' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      hofNordAdmin.addSubmissionComment({ ...review, comment: 'Ich prüfe mich selbst' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockComment).not.toHaveBeenCalled();
    await expect(
      reviewer.deleteSubmission({ hofId: 'hof-nord', submissionId: 'plan-2' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockReview).not.toHaveBeenCalled();
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it("stores a reviewer's status and comment, signed with their name", async () => {
    await reviewer.updateSubmissionReview({
      hofId: 'hof-sued',
      submissionId: 'sued-plan',
      status: 'revisionRequired',
      comment: 'Bitte ergänzen',
    });
    expect(mockReview).toHaveBeenCalledWith({
      hof: { id: 'hof-sued', name: 'Hof Süd' },
      submissionId: 'sued-plan',
      status: 'revisionRequired',
      comment: 'Bitte ergänzen',
      // not final unless the reviewer says so
      final: false,
      reviewer: { id: 'web-1', name: 'Sara Keller v/o Biber' },
    });
  });

  it('takes accepting it and marking it final', async () => {
    await reviewer.updateSubmissionReview({
      hofId: 'hof-sued',
      submissionId: 'sued-order',
      status: 'accepted',
      final: true,
    });
    expect(mockReview).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'accepted', final: true }),
    );
  });

  it('refuses a status the Ressort does not give', async () => {
    await expect(
      reviewer.updateSubmissionReview({
        hofId: 'hof-sued',
        submissionId: 'sued-plan',
        status: 'submitted' as 'accepted',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockReview).not.toHaveBeenCalled();
  });

  it("stores a reviewer's comment, trimmed and signed with their name", async () => {
    await reviewer.addSubmissionComment({
      hofId: 'hof-sued',
      submissionId: 'sued-plan',
      comment: '  Sieht gut aus.\n',
    });
    expect(mockComment).toHaveBeenCalledWith({
      hof: { id: 'hof-sued', name: 'Hof Süd' },
      submissionId: 'sued-plan',
      comment: 'Sieht gut aus.',
      reviewer: { id: 'web-1', name: 'Sara Keller v/o Biber' },
    });
  });

  it('refuses an empty comment', async () => {
    await expect(
      reviewer.addSubmissionComment({ hofId: 'hof-sued', submissionId: 'sued-plan', comment: ' ' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockComment).not.toHaveBeenCalled();
  });

  it("gives a Hof's own people the tabs but no overview of the Höfe", async () => {
    await expect(hofNordAdmin.getHofOverview()).resolves.toEqual({
      isReviewer: false,
      needsAdminMode: false,
      areas: DEFAULT_HOF_DASHBOARD_AREAS,
      hoefe: [],
    });
    expect(mockOverview).not.toHaveBeenCalled();
  });

  it('gives a reviewer the overview of every Hof', async () => {
    await expect(reviewer.getHofOverview()).resolves.toEqual({
      isReviewer: true,
      areas: DEFAULT_HOF_DASHBOARD_AREAS,
      forms: [],
      hoefe: [],
      ownHoefe: [],
    });
    expect(mockOverview).toHaveBeenCalledWith(
      [
        { id: 'hof-nord', name: 'Hof Nord' },
        { id: 'hof-sued', name: 'Hof Süd' },
      ],
      'de',
    );
  });

  it("gives a Hof's own people the log of their Hof, and of no other", async () => {
    mockAuditLog.mockResolvedValue({ events: [], total: 0 });
    const input = { locale: 'de', limit: 100 } as const;
    await hofNordAdmin.getAuditLogList({ ...input, hofId: 'hof-nord' });
    expect(mockAuditLog).toHaveBeenCalledTimes(1);
    expect(mockAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        hoefe: [{ id: 'hof-nord', name: 'Hof Nord' }],
        ofOneHof: true,
        isReviewer: false,
      }),
    );
    await expect(
      hofNordAdmin.getAuditLogList({ ...input, hofId: 'hof-sued' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(hofNordAdmin.getAuditLogList(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockAuditLog).toHaveBeenCalledTimes(1);
  });

  it("keeps every Hof's material orders from a Hof's own people", async () => {
    await expect(hofNordAdmin.getMaterialOrderList()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mockMaterialOrders).not.toHaveBeenCalled();
  });

  it("gives a reviewer the material orders of every Hof, in the reader's language", async () => {
    mockMaterialOrders.mockResolvedValue([]);
    await expect(reviewer.getMaterialOrderList()).resolves.toEqual([]);
    expect(mockMaterialOrders).toHaveBeenCalledWith(
      [
        { id: 'hof-nord', name: 'Hof Nord' },
        { id: 'hof-sued', name: 'Hof Süd' },
      ],
      'de',
    );
  });

  it("leaves accepting a Hof's area at once to the reviewers", async () => {
    await expect(
      hofNordAdmin.acceptHofArea({ hofId: 'hof-nord', area: 'program' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockAcceptArea).not.toHaveBeenCalled();
  });

  it("accepts a Hof's area at once, signed with the reviewer's name", async () => {
    await expect(
      reviewer.acceptHofArea({ hofId: 'hof-sued', area: 'infrastructure' }),
    ).resolves.toBe(2);
    expect(mockAcceptArea).toHaveBeenCalledWith({
      hof: { id: 'hof-sued', name: 'Hof Süd' },
      area: 'infrastructure',
      locale: 'de',
      reviewer: { id: 'web-1', name: 'Sara Keller v/o Biber' },
    });
  });

  it('answers nothing of the dashboard while it is switched off', async () => {
    environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD = false;
    await expect(hofNordAdmin.getMyHofList()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(hofNordAdmin.getHofDashboard({ hofId: 'hof-nord' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      hofNordAdmin.deleteSubmission({ hofId: 'hof-nord', submissionId: 'sub-1' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(mockData).not.toHaveBeenCalled();
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('still lists the Höfe for forms while the dashboard is switched off', async () => {
    environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD = false;
    await expect(callerAs().getHofList()).resolves.toHaveLength(2);
  });

  it('asks someone signed out to sign in', async () => {
    await expect(callerAs().getMyHofList()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(callerAs().getHofDashboard({ hofId: 'hof-nord' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    await expect(
      callerAs().deleteSubmission({ hofId: 'hof-nord', submissionId: 'sub-1' }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('lets anyone list the Höfe by name for a form, signed in or not', async () => {
    await expect(callerAs().getHofList()).resolves.toEqual([
      { id: 'hof-nord', name: 'Hof Nord' },
      { id: 'hof-sued', name: 'Hof Süd' },
    ]);
  });
});
