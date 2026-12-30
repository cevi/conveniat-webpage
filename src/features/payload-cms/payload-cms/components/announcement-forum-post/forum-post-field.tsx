'use client';

import {
  parseForumPostLink,
  type ForumPostLink,
} from '@/features/payload-cms/payload-cms/components/announcement-forum-post/parse-forum-post-link';
import {
  useChosenForumPost,
  useForumPostSearch,
} from '@/features/payload-cms/payload-cms/components/announcement-forum-post/use-forum-post-requests';
import type { ForumPostOption } from '@/features/payload-cms/payload-cms/endpoints/announcement-forum-post';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { forumKindLabel, forumPostPath, forumStatusLabel } from '@/lib/forum-shared';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  Banner,
  Button,
  FieldDescription,
  FieldLabel,
  ReactSelect,
  useField,
  useFormFields,
  useTranslation,
  type ReactSelectOption,
} from '@payloadcms/ui';
import { ExternalLinkIcon, MessageCircle, SearchIcon } from 'lucide-react';
import type { TextFieldClientComponent } from 'payload';
import type React from 'react';
import { useEffect, useState } from 'react';
import { components, type ControlProps, type OptionProps } from 'react-select';

const texts = {
  placeholder: {
    de: 'Titel suchen oder Link einfügen',
    en: 'Search a title or paste a link',
    fr: 'Chercher un titre ou coller un lien',
  },
  searching: { de: 'Suche …', en: 'Searching …', fr: 'Recherche …' },
  noMatch: {
    de: 'Kein Beitrag gefunden. Es erscheinen nur öffentliche Beiträge aus deinen Themen.',
    en: 'No post found. Only public posts of your own topics are listed.',
    fr: 'Aucune publication trouvée. Seules les publications publiques de tes thèmes apparaissent.',
  },
  searchFailed: {
    de: 'Die Suche hat nicht geklappt. Versuche es nochmals.',
    en: 'The search did not work. Try again.',
    fr: 'La recherche a échoué. Réessaie.',
  },
  chatLink: {
    de: 'Dieser Link führt in einen Chat, nicht zu einem Beitrag im Forum.',
    en: 'This link leads to a chat, not to a post in the forum.',
    fr: 'Ce lien mène à un chat, pas à une publication du forum.',
  },
  otherLink: {
    de: 'Dieser Link führt nicht zu einem Beitrag im Forum.',
    en: 'This link does not lead to a post in the forum.',
    fr: 'Ce lien ne mène pas à une publication du forum.',
  },
  unknownPost: {
    de: 'Diesen Beitrag gibt es nicht, oder er ist nicht öffentlich.',
    en: 'This post does not exist, or it is not public.',
    fr: 'Cette publication n’existe pas ou n’est pas publique.',
  },
  loading: { de: 'Beitrag wird geladen …', en: 'Loading the post …', fr: 'Chargement …' },
  loadFailed: {
    de: 'Der Beitrag konnte nicht geladen werden.',
    en: 'The post could not be loaded.',
    fr: 'La publication n’a pas pu être chargée.',
  },
  unnamedPost: { de: 'Beitrag im Forum', en: 'Post in the forum', fr: 'Publication du forum' },
  gone: {
    de: 'Er wurde gelöscht, oder du siehst ihn nicht.',
    en: 'It was deleted, or you cannot see it.',
    fr: 'Elle a été supprimée, ou tu ne peux pas la voir.',
  },
  open: { de: 'Beitrag im Forum öffnen', en: 'Open the post', fr: 'Ouvrir la publication' },
  remove: { de: 'Beitrag entfernen', en: 'Remove the post', fr: 'Retirer la publication' },
  answered: { de: 'Beantwortet', en: 'Answered', fr: 'Répondu' },
} satisfies Record<string, StaticTranslationString>;

const commentsLabel = (count: number): StaticTranslationString => ({
  de: `${String(count)} ${count === 1 ? 'Antwort' : 'Antworten'}`,
  en: `${String(count)} ${count === 1 ? 'reply' : 'replies'}`,
  fr: `${String(count)} ${count === 1 ? 'réponse' : 'réponses'}`,
});

const hiddenFromSomeLabel = (topic: string): StaticTranslationString => ({
  de: `Das Thema «${topic}» sehen nicht alle in diesem Kanal. Die anderen sehen die Karte ohne Titel.`,
  en: `Not everybody in this channel sees the topic “${topic}”. The others see the card without a title.`,
  fr: `Le thème «${topic}» n’est pas visible pour tout le canal. Les autres voient la carte sans titre.`,
});

/** "Programm · Frage · Beantwortet" */
const describePost = (post: ForumPostOption, locale: Locale): string => {
  const parts = [post.topicName, forumKindLabel[post.kind][locale]];
  if (post.kind === 'QUESTION' && post.answered) parts.push(texts.answered[locale]);
  else if (post.kind === 'PROBLEM') parts.push(forumStatusLabel[post.status][locale]);
  else if (post.commentCount > 0) parts.push(commentsLabel(post.commentCount)[locale]);
  return parts.join(' · ');
};

type PostSelectOption = ReactSelectOption<string> & { label: string; description: string };

const PostOption: React.FC<OptionProps<PostSelectOption>> = ({ data, ...properties }) => (
  <components.Option {...properties} data={data}>
    {data.label}
    <span className="block text-(--theme-elevation-500)">{data.description}</span>
  </components.Option>
);

/** Payload's own look of the control, with a magnifier that says one can type here. */
const SearchControl: React.FC<ControlProps<PostSelectOption>> = ({ children, ...properties }) => (
  <components.Control {...properties} className="flex-nowrap!">
    <SearchIcon className="mr-2 size-4 shrink-0 text-(--theme-elevation-500)" aria-hidden />
    {children}
  </components.Control>
);

/** An arrow would promise a list to choose from; one types here. */
const NoIndicator: React.FC = () => <></>;

const linkErrors = { chat: texts.chatLink, other: texts.otherLink };

const ForumPostPicker: React.FC<{
  inputId: string;
  channel: string;
  disabled: boolean;
  locale: Locale;
  onPick: (id: string) => void;
}> = ({ inputId, channel, disabled, locale, onPick }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  // stays when the field loses the focus and with it its text, until something else is typed
  const [link, setLink] = useState<ForumPostLink | undefined>();

  const found = useForumPostSearch(isOpen && link === undefined ? search : undefined);
  const linkedId = link?.kind === 'post' ? link.id : undefined;
  const linked = useChosenForumPost(linkedId, channel);
  const linkedPost = linked.status === 'done' ? linked.data.post : undefined;

  useEffect(() => {
    if (linkedPost !== undefined && linkedPost !== null) onPick(linkedPost.id);
  }, [linkedPost, onPick]);

  const handleInput = (text: string): void => {
    setSearch(text);
    if (text !== '') setLink(parseForumPostLink(text));
  };

  const linkError = (): StaticTranslationString | undefined => {
    if (link === undefined) return undefined;
    if (link.kind !== 'post') return linkErrors[link.kind];
    if (linked.status === 'failed') return texts.loadFailed;
    return linkedPost === null ? texts.unknownPost : undefined;
  };
  const error = linkError();

  const emptyMessage = (): string => {
    if (error !== undefined) return error[locale];
    if (link !== undefined) return texts.loading[locale];
    if (found.status === 'loading') return texts.searching[locale];
    return (found.status === 'failed' ? texts.searchFailed : texts.noMatch)[locale];
  };

  const options: PostSelectOption[] =
    link === undefined && found.status === 'done'
      ? found.data.posts.map((post) => ({
          value: post.id,
          label: post.title,
          description: describePost(post, locale),
        }))
      : [];

  return (
    <>
      <ReactSelect
        inputId={inputId}
        disabled={disabled}
        isSearchable
        isClearable={false}
        isLoading={
          isOpen && error === undefined && options.length === 0 && found.status === 'loading'
        }
        components={{ Option: PostOption, Control: SearchControl, DropdownIndicator: NoIndicator }}
        // the server searches, by more than the title
        filterOption={() => true}
        noOptionsMessage={emptyMessage}
        onChange={(option) => {
          const picked = Array.isArray(option) ? option[0] : option;
          if (typeof picked?.value === 'string') onPick(picked.value);
        }}
        onInputChange={handleInput}
        onMenuOpen={() => setIsOpen(true)}
        onMenuClose={() => setIsOpen(false)}
        options={options}
        placeholder={texts.placeholder[locale]}
        showError={error !== undefined}
      />
      {error !== undefined && (
        <Banner type="error" className="mt-2 mb-0">
          {error[locale]}
        </Banner>
      )}
    </>
  );
};

const ChosenPost: React.FC<{
  id: string;
  channel: string;
  disabled: boolean;
  locale: Locale;
  onRemove: () => void;
}> = ({ id, channel, disabled, locale, onRemove }) => {
  const chosen = useChosenForumPost(id, channel);
  const post = chosen.status === 'done' ? chosen.data.post : undefined;

  const description = (): string => {
    if (chosen.status === 'loading') return texts.loading[locale];
    if (chosen.status === 'failed') return texts.loadFailed[locale];
    return post === undefined || post === null ? texts.gone[locale] : describePost(post, locale);
  };

  return (
    <>
      <div className="mt-1.5 flex items-center gap-3 rounded-(--style-radius-s) border border-(--theme-elevation-150) bg-(--theme-input-bg) px-4 py-2.5 shadow-sm">
        <MessageCircle className="size-4.5 shrink-0 text-(--theme-elevation-600)" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold wrap-anywhere">
            {post?.title ?? texts.unnamedPost[locale]}
          </div>
          <div className="text-(--theme-elevation-500)">{description()}</div>
        </div>
        {post !== undefined && post !== null && (
          <a
            href={forumPostPath(id)}
            target="_blank"
            rel="noreferrer"
            aria-label={texts.open[locale]}
            title={texts.open[locale]}
            className="flex size-8 shrink-0 items-center justify-center text-(--theme-elevation-600) hover:text-(--theme-text)"
          >
            <ExternalLinkIcon className="size-4" aria-hidden />
          </a>
        )}
        {!disabled && (
          <Button
            buttonStyle="icon-label"
            icon="x"
            round
            margin={false}
            aria-label={texts.remove[locale]}
            tooltip={texts.remove[locale]}
            onClick={onRemove}
          />
        )}
      </div>
      {chosen.status === 'done' && chosen.data.isHiddenFromSome && (
        <Banner type="warning" className="mt-2 mb-0">
          {hiddenFromSomeLabel(post?.topicName ?? '')[locale]}
        </Banner>
      )}
    </>
  );
};

/**
 * The forum post an announcement points to: a search by title that takes a pasted link as well,
 * and once a post is chosen, which one it is. Says when a part of the channel cannot see it.
 */
export const ForumPostField: TextFieldClientComponent = ({ field, path, readOnly }) => {
  const { i18n } = useTranslation();
  const locale = getAdminLocale(i18n);
  const { value, setValue } = useField<string | null>({ path });
  const channel = useFormFields(([fields]) => fields['channel']?.value);
  const channelId = typeof channel === 'string' ? channel : '';
  const inputId = `field-${path.replaceAll('.', '__')}`;
  const isChosen = typeof value === 'string' && value !== '';

  return (
    <div className="field-type" id="field-forum-post">
      <FieldLabel
        {...(isChosen ? {} : { htmlFor: inputId })}
        {...(field.label === undefined ? {} : { label: field.label })}
      />
      {isChosen ? (
        <ChosenPost
          id={value}
          channel={channelId}
          disabled={readOnly === true}
          locale={locale}
          onRemove={() => setValue(null)}
        />
      ) : (
        <ForumPostPicker
          inputId={inputId}
          channel={channelId}
          disabled={readOnly === true}
          locale={locale}
          onPick={setValue}
        />
      )}
      {field.admin?.description !== undefined && (
        <FieldDescription path={path} description={field.admin.description} />
      )}
    </div>
  );
};
