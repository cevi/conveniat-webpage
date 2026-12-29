import { checkConceptText, loadPictureKeys } from '@/features/concepts/api/check-concept-text';
import { takeConceptUploads } from '@/features/concepts/api/concept-uploads';
import { HOLDS_CONCEPT_LOCK, withConceptLock } from '@/features/concepts/api/concept-version';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { canEditConcepts } from '@/features/concepts/payload-cms/concept-access';
import { keyContextOf } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { PayloadRequest } from 'payload';

/**
 * Publishes the newest draft of a concept page or takes the page offline, for the
 * `setPublishingStatus` tool. The pages are in German only and have Payload's own status, one per
 * document instead of one per language.
 *
 * @returns what happened, or why nothing did, starting with "Error:"
 */
export const setConceptPublished = async (
  request: PayloadRequest,
  { id, locale, published }: { id: string; locale: string; published: boolean },
): Promise<string> => {
  const { payload, user } = request;
  if (locale !== 'de') return 'Error: concept pages are in German only, pass locale "de".';
  if (!canEditConcepts({ req: request }) || !user) {
    return 'Error: only a full admin may publish concept pages.';
  }
  const where = { id: { equals: id } };
  const findDraft = async (): Promise<ConceptPage | undefined> => {
    const { docs } = await payload.find({
      collection: 'concept-pages',
      where,
      depth: 0,
      limit: 1,
      draft: true,
    });
    return docs[0];
  };
  const draft = await findDraft();
  if (draft === undefined) return `Error: no document ${id} in concept-pages.`;
  const { docs: stored } = await payload.find({
    collection: 'concept-pages',
    where,
    depth: 0,
    limit: 1,
  });
  const [live] = stored;
  const isLive = live?._status === 'published';

  if (published && isLive && draft._status === 'published') {
    return `concept-pages/${id} is already published, nothing changed.`;
  }
  if (!published && !isLive) return `concept-pages/${id} is not published, nothing changed.`;

  // A fresh local request, like every publishing of this tool: a write that carries the MCP
  // request is always saved as a draft.
  const write = {
    collection: 'concept-pages',
    id,
    depth: 0,
    user,
    overrideAccess: false,
    // so the audit log knows the key
    context: { ...keyContextOf(request), ...HOLDS_CONCEPT_LOCK },
  } as const;
  // Several big pictures take longer than the lock lasts, so they are taken over before it.
  let uploadProblems: ConceptProblem[] = [];
  if (published) {
    const uploaded = await loadPictureKeys(payload, id);
    const missing = parseConcept(draft.topics)
      .pictures.map(({ key }) => key)
      .filter((key) => !uploaded.has(key));
    uploadProblems = await takeConceptUploads(payload, user, id, missing);
  }
  const outcome = await withConceptLock(draft.slug, async () => {
    if (!published) {
      // the text of the draft goes with it, which nobody but a full admin sees offline
      await payload.update({ ...write, draft: false, data: { _status: 'draft' } });
      return `Unpublished concept-pages/${id}.`;
    }
    // the update publishes the newest draft, which can be another one by now
    const newest = await findDraft();
    const problems = [
      ...uploadProblems,
      ...(await checkConceptText(payload, id, newest?.topics ?? [])),
    ];
    if (problems.length > 0) {
      return `Error: not published. ${problems.map(({ message }) => message.en).join(' ')}`;
    }
    await payload.update({
      ...write,
      draft: false,
      data: { _status: 'published' },
      context: { ...write.context, isViaMcp: true },
    });
    return `Published concept-pages/${id} at ${CONCEPT_PATH}/${draft.slug}.`;
  });
  return outcome ?? 'Error: somebody else is changing this page right now. Try again in a moment.';
};
