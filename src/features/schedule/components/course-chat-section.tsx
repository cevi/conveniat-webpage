import { FactRow } from '@/components/ui/fact-row';
import { SectionLabel } from '@/components/ui/section-label';
import type { CourseStatus } from '@/features/schedule/types/course-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { MessageSquare } from 'lucide-react';
import type React from 'react';

const labels = {
  title: { de: 'Gruppenchat', en: 'Group chat', fr: 'Chat de groupe' },
  open: {
    de: 'Gruppenchat öffnen',
    en: 'Open the group chat',
    fr: 'Ouvrir le chat de groupe',
  },
  organisersWrite: {
    de: 'Nur die Organisatoren schreiben.',
    en: 'Only the organisers write.',
    fr: 'Seuls les organisateurs écrivent.',
  },
  everyoneWrites: {
    de: 'Alle Angemeldeten schreiben.',
    en: 'Everybody enrolled writes.',
    fr: 'Toutes les personnes inscrites écrivent.',
  },
  membersHidden: {
    de: 'Die Angemeldeten sehen einander nicht.',
    en: 'The enrolled people do not see each other.',
    fr: 'Les personnes inscrites ne se voient pas.',
  },
} satisfies Record<string, StaticTranslationString>;

/** The way to the group chat of a block for its organisers, and who writes and who is seen there. */
export const CourseChatSection: React.FC<{
  courseStatus: CourseStatus | undefined;
  locale: Locale;
}> = ({ courseStatus, locale }) => {
  if (courseStatus?.chatId === undefined) return <></>;
  const { chatId, chatMode, chatShowsMembers } = courseStatus;
  return (
    <section>
      <SectionLabel>{labels.title[locale]}</SectionLabel>
      <div className="border-line mt-2 overflow-hidden rounded-[14px] border bg-white">
        <FactRow
          icon={MessageSquare}
          title={labels.open[locale]}
          sub={[
            chatMode === 'organisers' && labels.organisersWrite[locale],
            chatMode === 'everyone' && labels.everyoneWrites[locale],
            chatShowsMembers === false && labels.membersHidden[locale],
          ]
            .filter(Boolean)
            .join(' ')}
          href={`/app/chat/${chatId}`}
        />
      </div>
    </section>
  );
};
