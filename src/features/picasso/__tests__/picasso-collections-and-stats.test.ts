jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

import { isEditor } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { createSamplePlanInput } from '@/features/picasso/constants';
import { PicassoBlocksCollection } from '@/features/picasso/payload-cms/picasso-blocks-collection';
import { PicassoPlansCollection } from '@/features/picasso/payload-cms/picasso-plans-collection';
import type { PicassoPlan } from '@/features/picasso/types';
import {
  computePeakStaffForBlocks,
  computeProjectSummary,
  wgs84ToLv95,
} from '@/features/picasso/utils/time-and-stats';

describe('Picasso Payload CMS collections', () => {
  it('declares all four CRUD access operations explicitly as isEditor on picasso-plans', () => {
    expect(PicassoPlansCollection.access).toEqual({
      read: isEditor,
      create: isEditor,
      update: isEditor,
      delete: isEditor,
    });
  });

  it('declares all four CRUD access operations explicitly as isEditor on picasso-blocks', () => {
    expect(PicassoBlocksCollection.access).toEqual({
      read: isEditor,
      create: isEditor,
      update: isEditor,
      delete: isEditor,
    });
  });
});

describe('Picasso calculations and coordinates', () => {
  it('computes simultaneous peak staffing accurately for overlapping blocks', () => {
    const sample = createSamplePlanInput();
    const dayOneBlocks = sample.blocks
      .filter((block) => block.dayId === 'day-aufbau-1')
      .map((block, index) => ({ ...block, id: `b-${index}` }));

    // 08:00-11:30 (8) overlaps 10:00-13:00 (6) -> peak 14 simultaneous staff
    expect(computePeakStaffForBlocks(dayOneBlocks)).toBe(14);
  });

  it('aggregates materials and project totals across the sample Ulrichen plan', () => {
    const sample = createSamplePlanInput();
    const plan: PicassoPlan = {
      id: 'plan-test',
      name: sample.name,
      location: sample.location,
      description: sample.description,
      startHour: sample.startHour,
      endHour: sample.endHour,
      defaultStaffPerBlock: sample.defaultStaffPerBlock,
      days: sample.days,
      blocks: sample.blocks.map((block, index) => ({ ...block, id: `b-${index}` })),
    };

    const summary = computeProjectSummary(plan);
    expect(summary.totalDays).toBe(6);
    expect(summary.totalBlocks).toBe(sample.blocks.length);
    expect(summary.overallPeakStaff).toBe(20);

    // Absperrband appears twice (6 Rolle + 4 Rolle = 10 Rolle)
    const tape = summary.materialSummaries.find((item) => item.name === 'Absperrband');
    expect(tape?.totalQuantity).toBe(10);
    expect(tape?.occurrences).toHaveLength(2);
  });

  it('converts Ulrichen WGS84 coordinates into plausible Swiss LV95 coordinates', () => {
    const lv95 = wgs84ToLv95({ latitude: 46.5015, longitude: 8.3035 });
    expect(lv95.east).toBeGreaterThan(2_665_000);
    expect(lv95.east).toBeLessThan(2_667_000);
    expect(lv95.north).toBeGreaterThan(1_150_000);
    expect(lv95.north).toBeLessThan(1_151_500);
  });
});
