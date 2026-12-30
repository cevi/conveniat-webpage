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
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    // read lazily: a module on the import path touches the client before `mockEnrollment` exists
    get enrollment(): unknown {
      return mockEnrollment;
    },
    user: { upsert: jest.fn() },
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

/** What the export answers a full admin for a course with one enrolled person. */
const readEnrolled = async (format: string): Promise<string> => {
  const { request, find } = createRequest({
    groupId: FULL_ADMIN,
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
    ['helpers of the shifts', helperShiftParticipationExportHandler, 'helper-shifts'],
    ['organisers of the shifts', helperShiftOrganiserExportHandler, 'helper-shifts'],
    ['organisers of the programme', campScheduleOrganiserExportHandler, 'camp-schedule-entry'],
  ])('counts no hours of a cancelled entry for the %s', async (_, handler, collection) => {
    const { request, find } = createRequest({
      groupId: FULL_ADMIN,
      url: `http://localhost/api/${collection}/export`,
    });

    const response = await handler(request);

    expect(response.status).toBe(200);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection, where: { cancelledAt: { exists: false } } }),
    );
  });

  it('lets a full admin remove a participant', async () => {
    const { request } = createRequest({
      groupId: FULL_ADMIN,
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
