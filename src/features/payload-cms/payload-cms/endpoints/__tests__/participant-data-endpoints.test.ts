jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [112],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [108],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [109],
  },
}));

jest.mock('@/lib/read-feature-flags', () => ({ readFeatureFlag: jest.fn() }));

const mockEnrollment = {
  findMany: jest.fn(),
  count: jest.fn(),
  upsert: jest.fn(),
  deleteMany: jest.fn(),
};
/** How often MongoDB had been asked when the transaction opened, and when it ended. */
const mockAsked = { find: jest.fn(), atStart: -1, atEnd: -1 };
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    // read lazily: a module on the import path touches the client before `mockEnrollment` exists
    get enrollment(): unknown {
      return mockEnrollment;
    },
    user: { upsert: jest.fn() },
    $transaction: async (run: (tx: unknown) => unknown): Promise<unknown> => {
      mockAsked.atStart = mockAsked.find.mock.calls.length;
      const result = await run({
        enrollment: mockEnrollment,
        user: { findUnique: jest.fn().mockResolvedValue({ hofIds: [] }) },
        $executeRaw: jest.fn(),
      });
      mockAsked.atEnd = mockAsked.find.mock.calls.length;
      return result;
    },
  },
}));

import {
  campScheduleOrganiserExportHandler,
  helperShiftOrganiserExportHandler,
} from '@/features/payload-cms/payload-cms/endpoints/course-organiser-export';
import { courseParticipantsExportHandler } from '@/features/payload-cms/payload-cms/endpoints/course-participants-export';
import { handleParticipantMutation } from '@/features/payload-cms/payload-cms/endpoints/course-participants-manager';
import { helperAvailabilityExportHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-availability-export';
import { helperJobsPdfReportHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-jobs-pdf-report';
import { helperReportFormsHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-report-forms';
import { helperShiftParticipationExportHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-shift-participation-export';
import type { PayloadHandler, PayloadRequest } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const TRANSLATION_TEAM = 106;
const PROGRAM_TEAM = 107;
const BILLING = 900;
const HELPER_POOL = 112;
/** A camp participant: logged in through Cevi.DB, in no group that reaches the admin panel. */
const PARTICIPANT = 4242;

interface RequestOptions {
  groupId: number;
  url: string;
  method?: string;
  id?: string;
}

const createRequest = ({
  groupId,
  url,
  method = 'GET',
  id,
}: RequestOptions): { request: PayloadRequest; find: jest.Mock; findByID: jest.Mock } => {
  const find = jest.fn().mockResolvedValue({ docs: [] });
  const findByID = jest.fn();
  return {
    find,
    findByID,
    request: {
      url,
      method,
      routeParams: id === undefined ? {} : { id },
      user: { id: 'u1', groups: [{ id: groupId }] },
      payload: { find, findByID, logger: { error: jest.fn() } },
    } as unknown as PayloadRequest,
  };
};

const endpoints: {
  name: string;
  handler: PayloadHandler;
  request: Omit<RequestOptions, 'groupId'>;
}[] = [
  {
    name: 'helper shift participation export',
    handler: helperShiftParticipationExportHandler,
    request: { url: 'http://localhost/api/helper-shifts/participation-export' },
  },
  {
    name: 'helper shift organiser export',
    handler: helperShiftOrganiserExportHandler,
    request: { url: 'http://localhost/api/helper-shifts/organiser-export' },
  },
  {
    name: 'programme organiser export',
    handler: campScheduleOrganiserExportHandler,
    request: { url: 'http://localhost/api/camp-schedule-entry/organiser-export' },
  },
  {
    name: 'course participants export',
    handler: courseParticipantsExportHandler,
    request: { url: 'http://localhost/api/camp-schedule-entry/c1/participants-export', id: 'c1' },
  },
  {
    name: 'enrolment of a participant',
    handler: handleParticipantMutation,
    request: {
      url: 'http://localhost/api/helper-shifts/c1/participants',
      method: 'POST',
      id: 'c1',
    },
  },
  {
    name: 'removal of a participant',
    handler: handleParticipantMutation,
    request: {
      url: 'http://localhost/api/helper-shifts/c1/participants?userId=u2',
      method: 'DELETE',
      id: 'c1',
    },
  },
  {
    name: 'helper jobs PDF report',
    handler: helperJobsPdfReportHandler,
    request: { url: 'http://localhost/api/helper-jobs/report/pdf?formId=f1' },
  },
  {
    name: 'helper availability export',
    handler: helperAvailabilityExportHandler,
    request: { url: 'http://localhost/api/helper-jobs/report/availability?formId=f1' },
  },
  {
    name: 'helper report forms',
    handler: helperReportFormsHandler,
    request: { url: 'http://localhost/api/helper-jobs/report/forms' },
  },
];

const sectionWith = (blockType: string): unknown => ({
  formSection: {
    fields: [
      { blockType: 'text', name: 'firstName' },
      { blockType, name: 'job', dateRangeCategory: 'main' },
    ],
  },
});

/** What the export answers the Helferpool for a course with one enrolled person. */
const readEnrolled = async (format: string): Promise<string> => {
  const { request, find } = createRequest({
    groupId: HELPER_POOL,
    url: `http://localhost/api/helper-shifts/c1/participants-export?format=${format}`,
    id: 'c1',
  });
  find.mockImplementation(({ collection }: { collection: string }) => ({
    docs:
      collection === 'users'
        ? [{ id: 'u2', fullName: 'Anna Muster', email: 'anna@example.com' }]
        : [],
  }));
  const response = await courseParticipantsExportHandler(request);
  return response.text();
};

const FIRST_SLOT = { date: '2027-07-20T10:00:00.000Z', time: '09:00 - 11:00' };

/**
 * Enrols u2 by hand in the Schichteinsatz c1, which has two places.
 *
 * @param otherEnrolment another entry u2 is enrolled in
 */
const enrolByHand = async ({
  taken = 0,
  cancelledAt,
  otherEnrolment,
}: {
  taken?: number;
  cancelledAt?: string;
  otherEnrolment?: { courseType: 'SHIFT' | 'PROGRAM'; time: string };
}): Promise<Response> => {
  const { request, find, findByID } = createRequest({
    groupId: HELPER_POOL,
    url: 'http://localhost/api/helper-shifts/c1/participants',
    method: 'POST',
    id: 'c1',
  });
  mockAsked.find = find;
  findByID.mockImplementation(({ collection }: { collection: string }) =>
    collection === 'users'
      ? { id: 'u2', fullName: 'Anna Muster' }
      : { id: 'c1', participants_max: 2, cancelledAt, timeslot: FIRST_SLOT },
  );
  mockEnrollment.count.mockResolvedValue(taken);
  if (otherEnrolment !== undefined) {
    mockEnrollment.findMany.mockResolvedValue([
      { courseId: 'c2', courseType: otherEnrolment.courseType },
    ]);
    find.mockResolvedValue({
      docs: [{ title: 'Abwasch', timeslot: { ...FIRST_SLOT, time: otherEnrolment.time } }],
    });
  }
  return handleParticipantMutation(
    Object.assign(request, { json: () => Promise.resolve({ userId: 'u2' }) }),
  );
};

describe('the endpoints that hand out participant data', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnrollment.findMany.mockResolvedValue([]);
  });

  describe.each(endpoints)('$name', ({ handler, request: options }) => {
    it.each([
      ['the translation team', TRANSLATION_TEAM],
      ['the program team', PROGRAM_TEAM],
      ['the billing team', BILLING],
      ['a participant', PARTICIPANT],
    ])('refuses %s without reading or writing anything', async (_, groupId) => {
      const { request, find, findByID } = createRequest({ ...options, groupId });

      const response = await handler(request);

      expect(response.status).toBe(401);
      expect(find).not.toHaveBeenCalled();
      expect(findByID).not.toHaveBeenCalled();
      for (const operation of Object.values(mockEnrollment)) {
        expect(operation).not.toHaveBeenCalled();
      }
    });
  });

  it.each(endpoints.filter(({ request }) => request.url.includes('/api/helper-')))(
    'refuses the web core team the $name',
    async ({ handler, request: options }) => {
      const { request, find } = createRequest({ ...options, groupId: WEB_CORE_TEAM });

      const response = await handler(request);

      expect(response.status).toBe(401);
      expect(find).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['helpers of the shifts', helperShiftParticipationExportHandler, 'helper-shifts', HELPER_POOL],
    ['organisers of the shifts', helperShiftOrganiserExportHandler, 'helper-shifts', HELPER_POOL],
    [
      'organisers of the programme',
      campScheduleOrganiserExportHandler,
      'camp-schedule-entry',
      FULL_ADMIN,
    ],
  ])('counts no hours of a cancelled entry for the %s', async (_, handler, collection, groupId) => {
    const { request, find } = createRequest({
      groupId,
      url: `http://localhost/api/${collection}/export`,
    });

    const response = await handler(request);

    expect(response.status).toBe(200);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection, where: { cancelledAt: { exists: false } } }),
    );
  });

  it('lets the Helferpool remove a participant', async () => {
    const { request } = createRequest({
      groupId: HELPER_POOL,
      url: 'http://localhost/api/helper-shifts/c1/participants?userId=u2',
      method: 'DELETE',
      id: 'c1',
    });

    const response = await handleParticipantMutation(request);

    expect(response.status).toBe(200);
    expect(mockEnrollment.deleteMany).toHaveBeenCalledWith({
      where: { courseId: 'c1', userId: 'u2', courseType: 'SHIFT' },
    });
  });

  it.each([
    ['full', { taken: 2 }, { reason: 'full' }],
    ['cancelled', { cancelledAt: '2027-07-01T10:00:00.000Z' }, { reason: 'cancelled' }],
    [
      'at the time of another Schichteinsatz of the person',
      { otherEnrolment: { courseType: 'SHIFT' as const, time: '10:00 - 12:00' } },
      { reason: 'shift_conflict', conflict: 'Abwasch' },
    ],
    [
      'at the time of a Programmblock of the person',
      { otherEnrolment: { courseType: 'PROGRAM' as const, time: '10:00 - 12:00' } },
      { reason: 'programme_conflict', conflict: 'Abwasch' },
    ],
  ])('says why nobody is enrolled by hand in an entry that is %s', async (_, entry, answer) => {
    const response = await enrolByHand(entry);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(answer);
    expect(mockEnrollment.upsert).not.toHaveBeenCalled();
  });

  it('enrols a person by hand next to an entry at another time', async () => {
    const response = await enrolByHand({
      taken: 1,
      otherEnrolment: { courseType: 'SHIFT', time: '14:00 - 16:00' },
    });

    expect(response.status).toBe(200);
    expect(mockEnrollment.upsert).toHaveBeenCalled();
    // everybody who wants a place waits for the lock of the transaction, so MongoDB comes first
    expect(mockAsked).toMatchObject({ atStart: 1, atEnd: 1 });
  });

  it.each([
    ['a full admin', FULL_ADMIN],
    ['the web core team', WEB_CORE_TEAM],
  ])('lets %s read the participants of a course', async (_, groupId) => {
    const { request, find } = createRequest({
      groupId,
      url: 'http://localhost/api/camp-schedule-entry/c1/participants-export?format=json',
      id: 'c1',
    });

    const response = await courseParticipantsExportHandler(request);

    expect(response.status).toBe(200);
    expect(mockEnrollment.findMany).toHaveBeenCalled();
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'users' }));
  });

  it('gives the email of a participant in the files, not in the list on the screen', async () => {
    mockEnrollment.findMany.mockResolvedValue([{ userId: 'u2', user: { name: 'Anna Muster' } }]);
    const list = await readEnrolled('json');
    expect(list).toContain('Anna Muster');
    expect(list).not.toContain('anna@example.com');
    expect(await readEnrolled('csv')).toContain('anna@example.com');
  });

  it('lets the Helferpool remove a participant of a Schichteinsatz', async () => {
    const { request } = createRequest({
      groupId: HELPER_POOL,
      url: 'http://localhost/api/helper-shifts/c1/participants?userId=u2',
      method: 'DELETE',
      id: 'c1',
    });

    const response = await handleParticipantMutation(request);

    expect(response.status).toBe(200);
    expect(mockEnrollment.deleteMany).toHaveBeenCalledWith({
      where: { courseId: 'c1', userId: 'u2', courseType: 'SHIFT' },
    });
  });

  it('keeps the Helferpool out of the participants of a Programmblock', async () => {
    const { request } = createRequest({
      groupId: HELPER_POOL,
      url: 'http://localhost/api/camp-schedule-entry/c1/participants-export?format=json',
      id: 'c1',
    });

    const response = await courseParticipantsExportHandler(request);

    expect(response.status).toBe(401);
    expect(mockEnrollment.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ['availability export', helperAvailabilityExportHandler, 'availability'],
    ['PDF report', helperJobsPdfReportHandler, 'pdf'],
  ])('lets the Helferpool build the %s of a helper form', async (_, handler, path) => {
    const { request, find, findByID } = createRequest({
      groupId: HELPER_POOL,
      url: `http://localhost/api/helper-jobs/report/${path}?formId=f1`,
    });
    findByID.mockResolvedValue({ id: 'f1', sections: [] });

    const response = await handler(request);

    expect(response.status).not.toBe(401);
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'form-submissions' }));
  });

  it('lists only the helper forms to the Helferpool, and reads no submission for it', async () => {
    const { request, find } = createRequest({
      groupId: HELPER_POOL,
      url: 'http://localhost/api/helper-jobs/report/forms',
    });
    find.mockResolvedValue({
      docs: [
        { id: 'helpers', title: 'Helfende', sections: [sectionWith('jobSelection')] },
        { id: 'visitors', title: 'Besuchstag', sections: [sectionWith('text')] },
        { id: 'draft', title: 'Entwurf' },
      ],
    });

    const response = await helperReportFormsHandler(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      forms: [
        { id: 'helpers', title: 'Helfende', answerFields: ['firstName', 'job', 'job_zeitraum'] },
      ],
    });
    expect(find).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'form-submissions' }),
    );
  });
});
