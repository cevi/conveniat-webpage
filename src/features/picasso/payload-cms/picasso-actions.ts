'use server';

import { isEditor } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { createSamplePlanInput } from '@/features/picasso/constants';
import {
  mapPayloadBlockToDomain,
  mapPayloadPlanToDomain,
} from '@/features/picasso/payload-cms/picasso-mappers';
import type { PicassoBlock, PicassoPlan } from '@/features/picasso/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { headers } from 'next/headers';
import { createLocalReq, getPayload, type Payload, type TypedUser } from 'payload';
import { z } from 'zod';

const logger = createLogger('picasso:actions');

export type PicassoActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface AuthenticatedContext {
  payload: Payload;
  user: TypedUser;
}

/**
 * Every server action is a public HTTP endpoint, so we always resolve the Payload user from the
 * request cookies and verify `isEditor`, then pass `overrideAccess: false` + `user` to Payload.
 */
const authenticateEditor = async (): Promise<AuthenticatedContext | undefined> => {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return undefined;
  const request = await createLocalReq({ user }, payload);
  if (!isEditor({ req: request })) return undefined;
  return { payload, user };
};

const phaseSchema = z.enum(['aufbau', 'lager', 'abbau']);
const categorySchema = z.enum([
  'bau',
  'programm',
  'logistik',
  'verpflegung',
  'sicherheit',
  'leitung',
  'abbau',
  'reserve',
]);
const statusSchema = z.enum(['geplant', 'bestaetigt', 'kritisch', 'erledigt']);

const materialSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(200),
  quantity: z.number().min(0).max(1_000_000),
  unit: z.string().trim().min(1).max(40),
  notes: z.string().max(500).optional(),
});

const daySchema = z.object({
  id: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  label: z.string().trim().min(1).max(120),
  phase: phaseSchema,
  notes: z.string().max(500).optional(),
});

const coordinatesSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .optional();

const blockPayloadSchema = z.object({
  id: z.string().optional(),
  dayId: z.string().trim().min(1).max(100),
  dayDate: z.string().max(20).optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).default(''),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  phase: phaseSchema,
  category: categorySchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  requiredStaff: z.number().int().min(0).max(10_000),
  responsiblePerson: z.string().max(200).default(''),
  location: z.string().max(300).default(''),
  locationCoordinates: coordinatesSchema,
  materials: z.array(materialSchema).default([]),
  status: statusSchema,
  notes: z.string().max(5000).optional(),
});

const planUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  location: z.string().max(200).default(''),
  description: z.string().max(5000).default(''),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  defaultStaffPerBlock: z.number().int().min(0).max(10_000),
  days: z.array(daySchema),
});

const createPlanSchema = planUpdateSchema.extend({
  blocks: z.array(blockPayloadSchema).optional(),
});

export const loadAllPicassoPlans = async (
  payload: Payload,
  user: TypedUser,
): Promise<PicassoPlan[]> => {
  const [plansResult, blocksResult] = await Promise.all([
    payload.find({
      collection: 'picasso-plans',
      pagination: false,
      sort: '-updatedAt',
      depth: 0,
      overrideAccess: false,
      user,
    }),
    payload.find({
      collection: 'picasso-blocks',
      pagination: false,
      sort: 'dayDate',
      depth: 0,
      overrideAccess: false,
      user,
    }),
  ]);

  return plansResult.docs.map((planDocument) =>
    mapPayloadPlanToDomain(planDocument, blocksResult.docs),
  );
};

export const createPicassoPlanAction = async (
  input: z.input<typeof createPlanSchema>,
): Promise<PicassoActionResult<PicassoPlan>> => {
  const auth = await authenticateEditor();
  if (!auth) return { ok: false, error: 'Keine Berechtigung für den Picasso-Planer.' };

  const parsed = createPlanSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Ungültige Plan-Daten. Bitte prüfe Name, Zeitfenster und Tage.' };
  }

  try {
    const { blocks = [], ...planData } = parsed.data;
    const dayDateById = new Map(planData.days.map((day) => [day.id, day.date]));

    const createdPlan = await auth.payload.create({
      collection: 'picasso-plans',
      overrideAccess: false,
      user: auth.user,
      data: {
        name: planData.name,
        location: planData.location,
        description: planData.description,
        startHour: planData.startHour,
        endHour: planData.endHour,
        defaultStaffPerBlock: planData.defaultStaffPerBlock,
        days: planData.days.map((day) => ({
          dayId: day.id,
          date: day.date,
          label: day.label,
          phase: day.phase,
          notes: day.notes ?? null,
        })),
      },
    });

    const createdBlocks = [];
    for (const block of blocks) {
      const createdBlock = await auth.payload.create({
        collection: 'picasso-blocks',
        overrideAccess: false,
        user: auth.user,
        data: {
          plan: createdPlan.id,
          dayId: block.dayId,
          dayDate: block.dayDate ?? dayDateById.get(block.dayId) ?? '',
          title: block.title,
          description: block.description,
          startTime: block.startTime,
          endTime: block.endTime,
          phase: block.phase,
          category: block.category,
          color: block.color,
          requiredStaff: block.requiredStaff,
          responsiblePerson: block.responsiblePerson,
          location: block.location,
          locationCoordinates: {
            latitude: block.locationCoordinates?.latitude ?? null,
            longitude: block.locationCoordinates?.longitude ?? null,
          },
          materials: block.materials.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            notes: item.notes ?? null,
          })),
          status: block.status,
          notes: block.notes ?? null,
        },
      });
      createdBlocks.push(createdBlock);
    }

    return { ok: true, data: mapPayloadPlanToDomain(createdPlan, createdBlocks) };
  } catch (error) {
    logger.error('Failed to create picasso plan', { error });
    return { ok: false, error: 'Plan konnte nicht in MongoDB gespeichert werden.' };
  }
};

export const createSamplePicassoPlanAction = async (): Promise<
  PicassoActionResult<PicassoPlan>
> => {
  const sample = createSamplePlanInput();
  return createPicassoPlanAction(sample);
};

export const updatePicassoPlanAction = async (
  planId: string,
  input: z.input<typeof planUpdateSchema>,
): Promise<PicassoActionResult<PicassoPlan>> => {
  const auth = await authenticateEditor();
  if (!auth) return { ok: false, error: 'Keine Berechtigung für den Picasso-Planer.' };

  const parsed = planUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Ungültige Plan-Einstellungen. Bitte prüfe die Eingaben.' };
  }

  try {
    const planData = parsed.data;
    const validDayIds = new Set(planData.days.map((day) => day.id));
    const dayDateById = new Map(planData.days.map((day) => [day.id, day.date]));

    const updatedPlan = await auth.payload.update({
      collection: 'picasso-plans',
      id: planId,
      overrideAccess: false,
      user: auth.user,
      data: {
        name: planData.name,
        location: planData.location,
        description: planData.description,
        startHour: planData.startHour,
        endHour: planData.endHour,
        defaultStaffPerBlock: planData.defaultStaffPerBlock,
        days: planData.days.map((day) => ({
          dayId: day.id,
          date: day.date,
          label: day.label,
          phase: day.phase,
          notes: day.notes ?? null,
        })),
      },
    });

    // Clean up blocks whose day was removed, and keep dayDate in sync for surviving blocks.
    const existingBlocks = await auth.payload.find({
      collection: 'picasso-blocks',
      where: { plan: { equals: planId } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      user: auth.user,
    });

    const survivingBlocks = [];
    for (const blockDocument of existingBlocks.docs) {
      if (!validDayIds.has(blockDocument.dayId)) {
        await auth.payload.delete({
          collection: 'picasso-blocks',
          id: blockDocument.id,
          overrideAccess: false,
          user: auth.user,
        });
        continue;
      }
      const nextDayDate = dayDateById.get(blockDocument.dayId) ?? '';
      if (blockDocument.dayDate === nextDayDate) {
        survivingBlocks.push(blockDocument);
      } else {
        const syncedBlock = await auth.payload.update({
          collection: 'picasso-blocks',
          id: blockDocument.id,
          overrideAccess: false,
          user: auth.user,
          data: { dayDate: nextDayDate },
        });
        survivingBlocks.push(syncedBlock);
      }
    }

    return { ok: true, data: mapPayloadPlanToDomain(updatedPlan, survivingBlocks) };
  } catch (error) {
    logger.error('Failed to update picasso plan', { error, planId });
    return { ok: false, error: 'Plan konnte nicht aktualisiert werden.' };
  }
};

export const deletePicassoPlanAction = async (
  planId: string,
): Promise<PicassoActionResult<{ deletedId: string }>> => {
  const auth = await authenticateEditor();
  if (!auth) return { ok: false, error: 'Keine Berechtigung für den Picasso-Planer.' };

  try {
    const existingBlocks = await auth.payload.find({
      collection: 'picasso-blocks',
      where: { plan: { equals: planId } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      user: auth.user,
    });

    for (const blockDocument of existingBlocks.docs) {
      await auth.payload.delete({
        collection: 'picasso-blocks',
        id: blockDocument.id,
        overrideAccess: false,
        user: auth.user,
      });
    }

    await auth.payload.delete({
      collection: 'picasso-plans',
      id: planId,
      overrideAccess: false,
      user: auth.user,
    });

    return { ok: true, data: { deletedId: planId } };
  } catch (error) {
    logger.error('Failed to delete picasso plan', { error, planId });
    return { ok: false, error: 'Plan konnte nicht gelöscht werden.' };
  }
};

export const savePicassoBlockAction = async (
  planId: string,
  input: z.input<typeof blockPayloadSchema>,
): Promise<PicassoActionResult<PicassoBlock>> => {
  const auth = await authenticateEditor();
  if (!auth) return { ok: false, error: 'Keine Berechtigung für den Picasso-Planer.' };

  const parsed = blockPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Ungültige Block-Daten. Bitte prüfe Titel und Zeiten.' };
  }

  try {
    const { id, dayDate, ...blockData } = parsed.data;
    const documentData = {
      plan: planId,
      dayId: blockData.dayId,
      dayDate: dayDate ?? '',
      title: blockData.title,
      description: blockData.description,
      startTime: blockData.startTime,
      endTime: blockData.endTime,
      phase: blockData.phase,
      category: blockData.category,
      color: blockData.color,
      requiredStaff: blockData.requiredStaff,
      responsiblePerson: blockData.responsiblePerson,
      location: blockData.location,
      locationCoordinates: {
        latitude: blockData.locationCoordinates?.latitude ?? null,
        longitude: blockData.locationCoordinates?.longitude ?? null,
      },
      materials: blockData.materials.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        notes: item.notes ?? null,
      })),
      status: blockData.status,
      notes: blockData.notes ?? null,
    };

    const savedDocument =
      id !== undefined && id.trim() !== ''
        ? await auth.payload.update({
            collection: 'picasso-blocks',
            id,
            overrideAccess: false,
            user: auth.user,
            data: documentData,
          })
        : await auth.payload.create({
            collection: 'picasso-blocks',
            overrideAccess: false,
            user: auth.user,
            data: documentData,
          });

    return { ok: true, data: mapPayloadBlockToDomain(savedDocument) };
  } catch (error) {
    logger.error('Failed to save picasso block', { error, planId });
    return { ok: false, error: 'Block konnte nicht in MongoDB gespeichert werden.' };
  }
};

export const deletePicassoBlockAction = async (
  blockId: string,
): Promise<PicassoActionResult<{ deletedId: string }>> => {
  const auth = await authenticateEditor();
  if (!auth) return { ok: false, error: 'Keine Berechtigung für den Picasso-Planer.' };

  try {
    await auth.payload.delete({
      collection: 'picasso-blocks',
      id: blockId,
      overrideAccess: false,
      user: auth.user,
    });
    return { ok: true, data: { deletedId: blockId } };
  } catch (error) {
    logger.error('Failed to delete picasso block', { error, blockId });
    return { ok: false, error: 'Block konnte nicht gelöscht werden.' };
  }
};
