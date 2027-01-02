/** A piece of running text. Links are checked when the text is parsed, see `parse-topic.ts`. */
export type ConceptInline =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'break' }
  | { type: 'strong'; children: ConceptInline[] }
  | { type: 'emphasis'; children: ConceptInline[] }
  | { type: 'link'; href: string; children: ConceptInline[] }
  | ConceptReference
  /** what the history shows as put in or taken out, see `compare-topics.ts` */
  | { type: ConceptChange; children: ConceptInline[] };

/** The document something in the text comes from, like the original concept. */
export interface ConceptReference {
  type: 'reference';
  /** left out for a document that has no address, which is shown all the same */
  href?: string;
  title: string;
  /** where in the document, like "10.1.3" */
  chapter?: string;
}

/** What happened to a part of a text between two states of it. */
export type ConceptChange = 'added' | 'removed';

/** Where in the Markdown of its topic something stands, from the first letter to behind the last. */
export interface ConceptSource {
  start: number;
  end: number;
}

/** A picture of the page by its fixed name, with the caption the text gives it. */
export interface ConceptPicture {
  key: string;
  caption: string;
  /** where a click on the picture and its caption leads, checked like every other link */
  href?: string;
  /** where the caption is written */
  source?: ConceptSource | undefined;
  change?: ConceptChange;
  /** the caption with what changed in it */
  captionChange?: ConceptInline[];
}

/** Where on a picture a step points, in percent of its width and height. */
export interface ConceptMark {
  x: number;
  y: number;
  /** a frame around an area; without a size the mark is a point */
  width?: number;
  height?: number;
}

export interface ConceptStep {
  children: ConceptBlock[];
  marks: ConceptMark[];
}

/** A cell of a table with where it is written; an empty one has no place. */
export interface ConceptCell {
  children: ConceptInline[];
  source?: ConceptSource | undefined;
}

/** A box of a flow. One with an accent is about whom the page is written for. */
export interface ConceptFlowBox extends ConceptCell {
  isAccent?: boolean;
}

/** An answer that leads to a box of its own beside the question. */
export interface ConceptFlowAnswer {
  label: ConceptCell;
  box: ConceptFlowBox;
  /** the index of the earlier step it leads back to */
  back?: number;
}

/** A step of a flow. One with answers is a question. */
export interface ConceptFlowStep {
  box: ConceptFlowBox;
  answers: ConceptFlowAnswer[];
  /** the answer that leads on to the next step */
  next?: ConceptCell;
}

/** A block of a text. One that readers can change on the page knows where it is written. */
export type ConceptBlock = (
  | { type: 'paragraph'; children: ConceptInline[] }
  | { type: 'heading'; level: 3 | 4; anchor: string; children: ConceptInline[] }
  | { type: 'list'; ordered: boolean; start: number; items: ConceptBlock[][] }
  | { type: 'table'; header: ConceptCell[]; rows: ConceptCell[][] }
  | { type: 'quote'; children: ConceptBlock[] }
  | { type: 'code'; value: string }
  | { type: 'divider' }
  | { type: 'pictures'; pictures: ConceptPicture[] }
  | { type: 'steps'; picture: ConceptPicture; intro: ConceptBlock[]; steps: ConceptStep[] }
  | { type: 'flow'; steps: ConceptFlowStep[] }
  | ConceptQuestion
  | ConceptTask
  | { type: 'appTeam'; children: ConceptBlock[] }
) & { source?: ConceptSource | undefined; change?: ConceptChange };

export interface ConceptQuestion {
  type: 'question';
  key: string;
  archived: boolean;
  title: string;
  /** the title with what changed in it */
  titleChange?: ConceptInline[];
  titleSource?: ConceptSource | undefined;
  children: ConceptBlock[];
}

export interface ConceptTask {
  type: 'task';
  key: string;
  archived: boolean;
  title: ConceptInline[];
  titleSource?: ConceptSource | undefined;
  children: ConceptBlock[];
}

export interface ConceptTopic {
  key: string;
  title: string;
  /** the title with what changed in it */
  titleChange?: ConceptInline[];
  titleSource?: ConceptSource | undefined;
  blocks: ConceptBlock[];
}

export type ConceptQuestionState = 'open' | 'answered' | 'closed';

/** An answer or a comment, as the page shows it to one viewer. */
export interface ConceptEntry {
  id: string;
  /** full name, "Vorname Nachname v/o Ceviname" */
  by: string;
  isGuest: boolean;
  /** written by Claude through the MCP key of the person in `by` */
  isViaClaude: boolean;
  at: string;
  isEdited: boolean;
  text: string;
  /** whether the viewer wrote it and may change or delete it */
  isOwn: boolean;
  /** an entry of an old state whose author deleted it later; nothing else of it is known */
  isDeleted?: boolean;
}

/** Who ticked a task or marked something as "geklärt", and when. The name may be kept back. */
export interface ConceptClosing {
  at: string;
  by?: string;
  isViaClaude: boolean;
}

export interface ConceptQuestionFeedback {
  id: string;
  key: string;
  number: number;
  state: ConceptQuestionState;
  closed?: ConceptClosing;
  entries: ConceptEntry[];
}

export interface ConceptTaskFeedback {
  key: string;
  done?: ConceptClosing;
}

export interface PictureDimensions {
  width: number;
  height: number;
  /** a GIF, which can be paused */
  isAnimated: boolean;
}

/** What a comment on a picture and one on a passage of the text have in common. */
interface ConceptComment {
  id: string;
  /** counted over the whole page, so a number is one comment */
  number: number;
  closed?: ConceptClosing;
  entries: ConceptEntry[];
}

/** A numbered comment on a spot of a picture. */
export interface ConceptPin extends ConceptComment {
  picture: string;
  /** in percent of the picture */
  x: number;
  y: number;
  /** the topic that showed the picture when the comment was written */
  topic: string;
}

/** A numbered comment on a passage of the text. */
export interface ConceptPassage extends ConceptComment {
  /** the key of the topic, or `TASKS_PLACE` */
  place: string;
  quote: string;
  /** the letters before the quote, without spaces, see `passage.ts` */
  before: string;
  /** whether the text no longer says what the comment is about */
  isChanged: boolean;
}

/** Who last changed the text of a topic. */
export interface ConceptTextChanger extends ConceptClosing {
  isGuest: boolean;
  isOwn: boolean;
  /** whether they are at it right now */
  isWriting: boolean;
}

/** A piece of a changed text: what stayed, what was put in or what was taken out. */
export interface ConceptTextPart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** What happened at one point of a page's history. */
export type ConceptHistoryEvent =
  /** the oldest state that is known of a page that is older than its history */
  | 'start'
  | 'published'
  | 'restored'
  | 'textChanged'
  | 'topicsAdded'
  | 'topicsRemoved'
  /** the title of the page or the order of its topics */
  | 'outlineChanged'
  | 'answered'
  | 'commented'
  | 'replied'
  | 'entryChanged'
  | 'entryDeleted'
  | 'settled'
  | 'reopened'
  | 'taskDone'
  | 'taskReopened';

/** A point of the history: everything one person changed at that moment. */
export interface ConceptHistoryStop {
  id: string;
  at: string;
  event: ConceptHistoryEvent;
  /** left out for whoever may not see it */
  by?: string;
  isGuest: boolean;
  isViaClaude: boolean;
  /** the topics whose text or place changed */
  topics: { key: string; title: string }[];
  /** the changes of the texts, each of which can be taken back */
  changes: { id: string; topic: string }[];
  /** the question or comment it is about; `id` is the item of a comment */
  item?:
    // a question that is off the page has no number
    | { kind: 'question'; key: string; number: number | undefined }
    | { kind: 'pin'; id: string; number: number };
  /** from when the state is that was brought back */
  restoredFrom?: string;
}

export interface ConceptHistory {
  /** the oldest first */
  stops: ConceptHistoryStop[];
  /** from when on every state is stored in full; undefined when all of them are */
  exactSince?: string;
}

/** Everything people wrote and ticked on a page, as far as the viewer may see it. */
export interface ConceptFeedback {
  /** when the published text was published, to notice a newer one */
  publishedAt: string | undefined;
  questions: ConceptQuestionFeedback[];
  tasks: ConceptTaskFeedback[];
  pins: ConceptPin[];
  passages: ConceptPassage[];
  /** the last change of every topic, by its key */
  textChanges: Record<string, ConceptTextChanger>;
}

/** Who looks at a page, resolved on the server for every request. */
export type ConceptViewer =
  | { kind: 'user'; userId: string; name: string; isFullAdmin: boolean }
  | {
      kind: 'guest';
      linkId: string;
      /** hash of a secret only this browser has, so a guest changes their own entries alone */
      guestId: string;
      seesOthers: boolean;
    };

/** One variant of a concept, as the switch at the top of its page names it. */
export interface ConceptVariant {
  slug: string;
  label: string;
}
