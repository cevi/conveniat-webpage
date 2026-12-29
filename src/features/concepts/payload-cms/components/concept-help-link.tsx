import { environmentVariables } from '@/config/environment-variables';
import { findPublishedConcept, maySeeConcept } from '@/features/concepts/api/concept-viewer';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { topicAnchor } from '@/features/concepts/markdown/anchors';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptHelpTopic } from '@/features/concepts/payload-cms/concept-help-topics';
import { conceptHelpTopicsOf } from '@/features/concepts/payload-cms/concept-help-topics';
import { getUserGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { StaticTranslationString } from '@/types/types';
import { Button } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import type { BasePayload, ServerProps } from 'payload';
import type React from 'react';

const label: StaticTranslationString = {
  de: 'Anleitung und Info',
  en: 'Guide and info',
  fr: 'Guide et infos',
};

/** The first topic that is on its page right now and that the user may read. */
const findReadableTopic = async (
  topics: readonly ConceptHelpTopic[],
  payload: BasePayload,
  user: ServerProps['user'],
): Promise<{ url: string; title: string } | undefined> => {
  const reader = { group_ids: getUserGroups(user).map(({ id }) => id) };
  for (const { page: slug, topic: key } of topics) {
    const page = await findPublishedConcept(payload, slug);
    if (page === undefined || !maySeeConcept(page, reader)) continue;
    const stored = page.topics?.filter((topic) => topic.key === key);
    const [topic] = visibleTopics(parseConcept(stored));
    if (topic === undefined) continue;
    return { url: `${CONCEPT_PATH}/${slug}#${topicAnchor(key)}`, title: topic.title };
  }
  return undefined;
};

/**
 * The button in the header of an admin page that opens the topic of a concept page explaining it.
 * It is missing where nothing explains the page to this user, so it never leads to a refusal.
 */
const ConceptHelpLink = async ({
  i18n,
  params,
  payload,
  user,
}: ServerProps): Promise<React.ReactElement | undefined> => {
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) return undefined;
  const segments = params?.['segments'];
  const topics = conceptHelpTopicsOf(Array.isArray(segments) ? segments : []);
  const topic = await findReadableTopic(topics, payload, user);
  if (topic === undefined) return undefined;

  const text = label[getAdminLocale(i18n)];
  return (
    <Button
      el="anchor"
      url={topic.url}
      newTab
      buttonStyle="pill"
      size="small"
      margin={false}
      icon={<ExternalLinkIcon aria-hidden />}
      aria-label={`${text}: ${topic.title}`}
    >
      {text}
    </Button>
  );
};

export default ConceptHelpLink;
