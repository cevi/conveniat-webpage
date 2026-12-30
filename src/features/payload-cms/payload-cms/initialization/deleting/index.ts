import type { CollectionSlug, Payload } from 'payload';

export const deleteDatabase = async (payload: Payload): Promise<void> => {
  const slugs_to_delete: CollectionSlug[] = [
    'generic-page',
    'forms',
    'documents',
    'form-submissions',
    'images',
    'permissions',
    'push-notification-subscriptions',
    'camp-map-annotations',
    'problem-lists',
    'camp-schedule-entry',
    'search-collection',
    'timeline',
    'timelineCategory',
    'users',
    'go',
    'hof-regions',
    'hoefe',
    'hof-dashboard-log',
  ];

  for (const slug of slugs_to_delete) {
    await payload.delete({
      collection: slug,
      trash: true,
      where: { _id: { exists: true } },
    });
  }
};
