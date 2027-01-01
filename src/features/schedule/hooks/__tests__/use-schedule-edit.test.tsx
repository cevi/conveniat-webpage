/**
 * @jest-environment jsdom
 */
import type { UseScheduleEditReturn } from '@/features/schedule/hooks/use-schedule-edit';
import { useScheduleEdit } from '@/features/schedule/hooks/use-schedule-edit';
import type { CourseStatus } from '@/features/schedule/types/course-status';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { act, renderHook, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
const mockToast = { success: jest.fn(), error: jest.fn() };
jest.mock('@/components/ui/toast', () => ({
  toast: {
    success: (text: string): unknown => mockToast.success(text),
    error: (text: string): unknown => mockToast.error(text),
  },
}));

const status = {
  isAdmin: true,
  enrolledCount: 4,
  maxParticipants: 12,
  editing: {
    updatedAt: '2027-01-01T10:00:00.000Z',
    locationId: 'forest',
    description: { markdown: 'On construit.', locale: 'fr', isEditable: true },
    targetGroup: { markdown: 'Alle', locale: 'de', isEditable: true },
  },
} as unknown as CourseStatus;

const UPDATE = 'schedule.updateCourseDetails';
const AUDIENCE = 'schedule.getRelocationAudience';

let server: TestTrpc;
const startEdit = (
  handlers: Record<string, ProcedureHandler>,
): { current: UseScheduleEditReturn } => {
  server = createTestTrpc(handlers);
  const { result } = renderHook(
    () =>
      useScheduleEdit({
        courseId: 'bridge',
        locale: 'de',
        courseStatus: status,
        placeTitleOf: () => 'Am Fluss',
      }),
    { wrapper: server.wrapper },
  );
  act(() => result.current.handleStartEdit());
  return result;
};
const change = (
  result: { current: UseScheduleEditReturn },
  data: Partial<UseScheduleEditReturn['editData']>,
): void => {
  act(() => result.current.setEditData((before) => ({ ...before, ...data })));
  act(() => result.current.handleSave());
};
const sent = (): unknown[] =>
  server.calls.filter(({ path }) => path === UPDATE).map(({ input }) => input);

beforeEach(() => jest.clearAllMocks());

describe('the edit of a block by its organiser', () => {
  it('sends only what changed, each text in its own language', async () => {
    const result = startEdit({ [UPDATE]: () => ({ notified: undefined }) });
    change(result, { targetGroup: 'Ab 12 Jahren', maxParticipants: 0 });

    await waitFor(() => expect(result.current.isEditing).toBe(false));
    expect(sent()).toEqual([
      {
        courseId: 'bridge',
        updatedAt: '2027-01-01T10:00:00.000Z',
        notifyPeople: false,
        targetGroup: { markdown: 'Ab 12 Jahren', locale: 'de' },
        maxParticipants: null,
      },
    ]);
    expect(mockToast.success).toHaveBeenCalledWith('Erfolgreich gespeichert');
  });

  it('closes without a request when nothing changed', () => {
    const result = startEdit({});
    act(() => result.current.handleSave());

    expect(result.current.isEditing).toBe(false);
    expect(server.calls).toEqual([]);
  });

  it('asks before it saves a new place, and sends the push the organiser chose', async () => {
    const result = startEdit({
      [AUDIENCE]: () => ({ affected: 23, reached: 21 }),
      [UPDATE]: () => ({ notified: 21 }),
    });
    change(result, { locationId: 'river' });

    await waitFor(() =>
      expect(result.current.relocation).toEqual({ affected: 23, reached: 21, place: 'Am Fluss' }),
    );
    expect(sent()).toEqual([]);

    act(() => result.current.handleRelocationAnswer(true));
    await waitFor(() => expect(result.current.isEditing).toBe(false));
    expect(sent()).toEqual([expect.objectContaining({ locationId: 'river', notifyPeople: true })]);
    expect(mockToast.success).toHaveBeenCalledWith('Gespeichert. Der Push geht an 21 Personen.');
  });

  it('keeps the edit open when the question is closed', async () => {
    const result = startEdit({ [AUDIENCE]: () => ({ affected: 1, reached: 1 }) });
    change(result, { locationId: 'river' });
    await waitFor(() => expect(result.current.relocation).toBeDefined());

    act(() => result.current.handleRelocationClose());
    expect(result.current.isEditing).toBe(true);
    expect(result.current.editData.locationId).toBe('river');
    expect(sent()).toEqual([]);
  });

  it('saves a new place without asking when a push would reach nobody', async () => {
    const result = startEdit({
      [AUDIENCE]: () => ({ affected: 2, reached: 0 }),
      [UPDATE]: () => ({ notified: undefined }),
    });
    change(result, { locationId: 'river' });

    await waitFor(() => expect(result.current.isEditing).toBe(false));
    expect(sent()).toEqual([expect.objectContaining({ notifyPeople: false })]);
  });

  it('says that the place is saved when only the push failed', async () => {
    const result = startEdit({
      [AUDIENCE]: () => ({ affected: 2, reached: 2 }),
      [UPDATE]: () => ({ notified: 'failed' }),
    });
    change(result, { locationId: 'river' });
    await waitFor(() => expect(result.current.relocation).toBeDefined());
    act(() => result.current.handleRelocationAnswer(true));

    await waitFor(() => expect(result.current.isEditing).toBe(false));
    expect(mockToast.error).toHaveBeenCalledWith(
      'Der neue Ort ist gespeichert, aber der Push konnte nicht gesendet werden.',
    );
  });

  it('keeps what was typed when somebody else saved the block meanwhile', async () => {
    const result = startEdit({
      [UPDATE]: () => {
        throw testTrpcError('CONFLICT', { reason: 'entryChangedMeanwhile' });
      },
    });
    change(result, { description: 'Neu' });

    await waitFor(() => expect(result.current.editError).toMatch(/geändert/));
    expect(result.current.isEditing).toBe(true);
    expect(result.current.editData.description).toBe('Neu');
  });

  it('refuses a limit below the people enrolled without asking the server', () => {
    const result = startEdit({});
    change(result, { maxParticipants: 3 });

    expect(result.current.editError).toBeDefined();
    expect(server.calls).toEqual([]);
  });
});
