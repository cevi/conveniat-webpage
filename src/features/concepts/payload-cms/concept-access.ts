import { environmentVariables } from '@/config/environment-variables';
import {
  isFullAdmin,
  shouldHideInAdminPanelIfNotAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { ClientUser, PayloadRequest, TypedUser } from 'payload';

/**
 * Full admins alone work on the concept pages in the admin panel and over the REST API. The
 * people a page is for read it at `/konzepte`, where `concept-viewer.ts` decides who sees what.
 */
export const canEditConcepts = ({ req }: { req: PayloadRequest }): boolean =>
  environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES && isFullAdmin({ req });

/** Keeps the collections out of the sidebar of everyone `canEditConcepts` refuses. */
export const hideConcepts = (args: { user: ClientUser | TypedUser | null }): boolean =>
  !environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES ||
  shouldHideInAdminPanelIfNotAdmin(args as Parameters<typeof shouldHideInAdminPanelIfNotAdmin>[0]);

/** What only our own code reads and writes. */
export const noAccess = {
  read: (): boolean => false,
  create: (): boolean => false,
  update: (): boolean => false,
  delete: (): boolean => false,
};
