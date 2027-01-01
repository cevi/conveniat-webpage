import { environmentVariables } from '@/config/environment-variables';
import { findPublishedConcept, maySeeConcept } from '@/features/concepts/api/concept-viewer';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { topicAnchor } from '@/features/concepts/markdown/anchors';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptHelpEntry } from '@/features/concepts/payload-cms/components/concept-help-menu';
import { ConceptHelpMenu } from '@/features/concepts/payload-cms/components/concept-help-menu';
import type { ConceptHelpTopic } from '@/features/concepts/payload-cms/concept-help-topics';
import { conceptHelpTopicsOf } from '@/features/concepts/payload-cms/concept-help-topics';
import { CONCEPT_PAGE_NAMES } from '@/features/concepts/payload-cms/concept-page-names';
import { getUserGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Button } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import type { BasePayload, ServerProps } from 'payload';
import type React from 'react';

const label: StaticTranslationString = {
  de: 'Anleitung und Info',
  en: 'Guide and info',
  fr: 'Guide et infos',
};

/** On a phone, where the button shares the header with the one of the admin login. */
const shortLabel: StaticTranslationString = { de: 'Info', en: 'Info', fr: 'Infos' };

/** The topics that are on their page right now and that the user may read. */
const findReadableTopics = async (
  topics: readonly ConceptHelpTopic[],
  payload: BasePayload,
  user: ServerProps['user'],
  locale: Locale,
): Promise<ConceptHelpEntry[]> => {
  const reader = { group_ids: getUserGroups(user).map(({ id }) => id) };
  const entries = await Promise.all(
    topics.map(async ({ page: slug, topic: key }) => {
      const page = await findPublishedConcept(payload, slug);
      if (page === undefined || !maySeeConcept(page, reader)) return [];
      const stored = page.topics?.filter((topic) => topic.key === key);
      return visibleTopics(parseConcept(stored)).map(({ title }) => ({
        url: `${CONCEPT_PATH}/${slug}#${topicAnchor(key)}`,
        pageName: CONCEPT_PAGE_NAMES[slug][locale],
        title,
      }));
    }),
  );
  return entries.flat();
};

/**
 * The button in the header of an admin page that opens the topic of a concept page explaining it,
 * or a menu when there are several. It is missing where nothing explains the page to this user, so
 * it never leads to a refusal.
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
  const locale = getAdminLocale(i18n);
  const entries = await findReadableTopics(topics, payload, user, locale);
  const [topic] = entries;
  if (topic === undefined) return undefined;

  const text = label[locale];
  const visibleText = (
    <>
      <span className="max-md:sr-only">{text}</span>
      <span className="md:hidden" aria-hidden>
        {shortLabel[locale]}
      </span>
    </>
  );
  if (entries.length > 1) return <ConceptHelpMenu label={visibleText} entries={entries} />;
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
      {visibleText}
    </Button>
  );
};

export default ConceptHelpLink;
