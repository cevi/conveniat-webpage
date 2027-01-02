import type { ConceptUser } from '@/features/concepts/api/concept-viewer';
import { maySeeConcept } from '@/features/concepts/api/concept-viewer';
import type { ConceptVariant } from '@/features/concepts/types';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { BasePayload } from 'payload';

/**
 * The variants of a page this person may open, the page itself among them and the one the others
 * belong to first. Empty when there is nothing to switch to. A guest link opens one page, so a
 * guest gets none.
 */
export const loadConceptVariants = async (
  payload: BasePayload,
  page: ConceptPage,
  { user, isPreview }: { user: ConceptUser | undefined; isPreview: boolean },
): Promise<ConceptVariant[]> => {
  if (user === undefined || !maySeeConcept(page, user)) return [];
  const { variantOf } = page;
  const mainId = (typeof variantOf === 'object' ? variantOf?.id : variantOf) ?? page.id;
  const belongsTogether = {
    or: [{ id: { equals: mainId } }, { variantOf: { equals: mainId } }],
  };
  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: isPreview
      ? belongsTogether
      : { and: [belongsTogether, { _status: { equals: 'published' } }] },
    draft: isPreview,
    depth: 0,
    pagination: false,
    sort: 'createdAt',
  });
  const variants = docs
    .filter((other) => maySeeConcept(other, user))
    .toSorted((one, other) => Number(other.id === mainId) - Number(one.id === mainId))
    .map(({ slug, title, variantLabel }) => ({
      slug,
      label: typeof variantLabel === 'string' && variantLabel !== '' ? variantLabel : title,
    }));
  return variants.length > 1 ? variants : [];
};
