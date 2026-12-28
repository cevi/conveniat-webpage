'use client';

import {
  AreaCollapsible,
  LevelPill,
  toColumn,
} from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import {
  forumRightsTexts as forumTexts,
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { Button, Pill, Table } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

/** A page of the admin panel, or one of the app, which opens in a new tab. */
interface Target {
  label: string;
  href?: string | undefined;
  isInApp?: boolean;
}

/** One right in the forum: on every topic, on one topic, or on one forwarded post. */
export interface ForumRight {
  id: string;
  scope: 'all' | 'topic' | 'post';
  target: Target;
  reason: React.ReactNode;
  /** Where the right is given and taken away, if an admin can do that. */
  change?: Target | undefined;
}

const TargetLink: React.FC<{ target: Target }> = ({ target: { label, href, isInApp = false } }) => {
  if (href === undefined) return label;
  if (!isInApp) return <Link href={href}>{label}</Link>;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {label} <ExternalLinkIcon className="inline size-3.5" aria-hidden />
    </a>
  );
};

const ChangeLink: React.FC<{ change: Target; of: string }> = ({ change, of }) => (
  <Button
    el="link"
    url={change.href ?? ''}
    newTab={change.isInApp ?? false}
    margin={false}
    buttonStyle="icon-label"
    icon="edit"
    iconPosition="left"
    aria-label={`${change.label}: ${of}`}
  >
    {/* on a phone the pencil has to do, the aria-label says the rest */}
    <span className="max-sm:hidden">
      {change.label}
      {change.isInApp === true && (
        <ExternalLinkIcon className="ml-1.5 inline size-3.5" aria-hidden />
      )}
    </span>
  </Button>
);

/** How far the rights reach, for the closed row. */
const Summary: React.FC<{ rights: ForumRight[]; locale: Locale }> = ({ rights, locale }) => {
  const topics = rights.filter((right) => right.scope === 'topic').length;
  const posts = rights.filter((right) => right.scope === 'post').length;
  const moderated = rights.some((right) => right.scope === 'all')
    ? forumTexts.allTopics[locale]
    : `${topics} ${(topics === 1 ? forumTexts.topic : forumTexts.topics)[locale]}`;
  if (rights.length === 0) return <LevelPill level={undefined} locale={locale} />;
  return (
    <>
      {rights.length > posts && (
        <Pill size="small" pillStyle="light">
          {forumTexts.moderate[locale]} · {moderated}
        </Pill>
      )}
      {posts > 0 && (
        <Pill size="small" pillStyle="light-gray">
          {forumTexts.assignment[locale]} · {posts}{' '}
          {(posts === 1 ? forumTexts.post : forumTexts.posts)[locale]}
        </Pill>
      )}
    </>
  );
};

/** What one person may do in the app's forum, as one more area below those of the admin panel. */
export const AccessForumRights: React.FC<{
  rights: ForumRight[];
  /** Where these rights are given, for a person who has none. */
  givenAt: Target[];
  locale: Locale;
}> = ({ rights, givenAt, locale }) => (
  <AreaCollapsible
    title={
      <span className="inline-flex items-center gap-1.5">
        {forumTexts.title[locale]}
        {/* the header is one large button, so the icon has to rise above that */}
        <span className="pointer-events-auto relative z-10 inline-flex font-normal">
          <InfoHint locale={locale}>{forumTexts.explanation[locale]}</InfoHint>
        </span>
      </span>
    }
    summary={<Summary rights={rights} locale={locale} />}
  >
    {rights.length === 0 ? (
      <p className="m-0">
        {forumTexts.none[locale]}{' '}
        {givenAt.map((target, index) => (
          <span key={target.label}>
            {index > 0 && ', '}
            <TargetLink target={target} />
          </span>
        ))}
      </p>
    ) : (
      <Table
        data={rights.map(({ id }) => ({ id }))}
        columns={[
          toColumn(
            'target',
            forumTexts.target[locale],
            rights.map(({ id, target }) => <TargetLink key={id} target={target} />),
          ),
          toColumn(
            'access',
            texts.title[locale],
            rights.map(({ id, scope }) => (
              <Pill key={id} size="small" pillStyle={scope === 'post' ? 'light-gray' : 'light'}>
                {(scope === 'post' ? levelLabels.edit : forumTexts.moderate)[locale]}
              </Pill>
            )),
          ),
          toColumn(
            'reason',
            texts.reason[locale],
            rights.map(({ reason }) => reason),
          ),
          toColumn(
            'change',
            '',
            rights.map(({ id, target, change }) =>
              change === undefined ? (
                <span key={id} className="text-(--theme-elevation-500)">
                  –
                </span>
              ) : (
                <ChangeLink key={id} change={change} of={target.label} />
              ),
            ),
          ),
        ]}
      />
    )}
  </AreaCollapsible>
);
