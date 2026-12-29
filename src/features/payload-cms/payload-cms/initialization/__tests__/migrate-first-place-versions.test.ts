import { migrateFirstPlaceVersions } from '@/features/payload-cms/payload-cms/initialization/migrate-first-place-versions';
import type { BasePayload } from 'payload';

type Document = Record<string, unknown>;

const updatedAt = new Date('2026-08-01T10:00:00Z');

/** A payload over raw Mongo collections in memory; new versions are added to `versions`. */
const payloadOf = (places: Document[], versions: Document[]): BasePayload =>
  ({
    db: {
      collections: { 'camp-map-annotations': { collection: { find: () => places } } },
      versions: {
        'camp-map-annotations': {
          collection: {
            countDocuments: ({ parent }: Document) =>
              Promise.resolve(versions.filter((version) => version['parent'] === parent).length),
            insertOne: (document: Document) => Promise.resolve(versions.push(document)),
          },
        },
      },
    },
    logger: { info: jest.fn() },
  }) as unknown as BasePayload;

describe('migrateFirstPlaceVersions', () => {
  it('stores a place as it is, with values the schema no longer offers', async () => {
    const versions: Document[] = [];
    const place = { title: { de: 'Hauptbühne' }, color: '#16a672', icon: { de: 'MapPin' } };

    await migrateFirstPlaceVersions(payloadOf([{ _id: 'a', ...place, updatedAt }], versions));

    expect(versions).toEqual([
      { parent: 'a', version: { ...place, updatedAt }, createdAt: updatedAt, updatedAt, __v: 0 },
    ]);
  });

  it('adds nothing on a second run or to a place that has a version', async () => {
    const versions: Document[] = [{ parent: 'a' }];
    const payload = payloadOf(
      [
        { _id: 'a', updatedAt },
        { _id: 'b', updatedAt },
      ],
      versions,
    );

    expect(await migrateFirstPlaceVersions(payload)).toBe(1);
    expect(await migrateFirstPlaceVersions(payload)).toBe(0);
    expect(versions.map(({ parent }) => parent)).toEqual(['a', 'b']);
  });
});
