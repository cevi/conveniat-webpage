'use client';

import {
  useProofread,
  type ProofreadAction,
  type ProofreadHandling,
} from '@/features/payload-cms/payload-cms/hooks/use-proofread';
import type {
  ProofreadCategory,
  ProofreadField,
  ProofreadFinding,
} from '@/features/payload-cms/payload-cms/utils/proofread';
import type { Config } from '@/features/payload-cms/payload-types';
import type { StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Button } from '@payloadcms/ui';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

const checkingString: StaticTranslationString = {
  de: 'KI prüft den Text …',
  fr: "L'IA vérifie le texte …",
  en: 'AI is checking the text …',
};

const checkingHintString: StaticTranslationString = {
  de: 'Dauert meist 15 bis 20 Sekunden.',
  fr: 'Prend généralement 15 à 20 secondes.',
  en: 'Usually takes 15 to 20 seconds.',
};

const retryString: StaticTranslationString = {
  de: 'Erneut prüfen',
  fr: 'Vérifier à nouveau',
  en: 'Check again',
};

const oneFindingString: StaticTranslationString = {
  de: 'Hinweis',
  fr: 'remarque',
  en: 'suggestion',
};

const manyFindingsString: StaticTranslationString = {
  de: 'Hinweise',
  fr: 'remarques',
  en: 'suggestions',
};

const cleanString: StaticTranslationString = {
  de: 'Keine Tipp- oder Grammatikfehler gefunden.',
  fr: 'Aucune faute de frappe ni de grammaire trouvée.',
  en: 'No typos or grammar mistakes found.',
};

const cleanPartString: StaticTranslationString = {
  de: 'Im geprüften Teil keine Tipp- oder Grammatikfehler gefunden.',
  fr: 'Aucune faute de frappe ni de grammaire dans la partie vérifiée.',
  en: 'No typos or grammar mistakes in the checked part.',
};

const truncatedString: StaticTranslationString = {
  de: 'Der Text ist länger, als eine Prüfung liest: sein Ende wurde nicht geprüft.',
  fr: "Le texte est plus long qu'une vérification ne peut lire : sa fin n'a pas été vérifiée.",
  en: 'The text is longer than one check reads: its end was not checked.',
};

const allHandledString: StaticTranslationString = {
  de: 'Alle Hinweise erledigt.',
  fr: 'Toutes les remarques sont traitées.',
  en: 'All suggestions handled.',
};

const failedString: StaticTranslationString = {
  de: 'Die KI-Korrektur hat nicht geantwortet, der Text ist ungeprüft.',
  fr: "La correction IA n'a pas répondu, le texte n'est pas vérifié.",
  en: 'AI proofreading did not answer, the text is unchecked.',
};

const inOneFieldString: StaticTranslationString = {
  de: 'in einem Feld',
  fr: 'dans un champ',
  en: 'in one field',
};

const inFieldsString = (count: number): StaticTranslationString => ({
  de: `in ${count} Feldern`,
  fr: `dans ${count} champs`,
  en: `in ${count} fields`,
});

const applyAllString: StaticTranslationString = {
  de: 'Alle übernehmen',
  fr: 'Tout appliquer',
  en: 'Apply all',
};

const applyAllHintString: StaticTranslationString = {
  de: 'Ohne Stilvorschläge und Stellen, die nur im Feld geändert werden können',
  fr: 'Sauf les remarques de style et celles à corriger dans le champ',
  en: 'Except style suggestions and places that can only be changed in the field',
};

const footnoteString: StaticTranslationString = {
  de: 'Vorschläge von Gemini, bitte prüfen. Übernommene Änderungen werden mit veröffentlicht.',
  fr: 'Suggestions de Gemini, à vérifier. Les corrections appliquées sont publiées avec le document.',
  en: 'Suggestions by Gemini, please check them. Applied changes are published with the document.',
};

const applyString: StaticTranslationString = {
  de: 'Übernehmen',
  fr: 'Appliquer',
  en: 'Apply',
};

const dismissString: StaticTranslationString = {
  de: 'Ignorieren',
  fr: 'Ignorer',
  en: 'Dismiss',
};

const handlingStrings: Record<ProofreadHandling, StaticTranslationString> = {
  applied: { de: 'Übernommen', fr: 'Appliqué', en: 'Applied' },
  dismissed: { de: 'Ignoriert', fr: 'Ignoré', en: 'Dismissed' },
};

// not "Annuler" in French, which is what closes the dialog
const undoString: StaticTranslationString = {
  de: 'Rückgängig',
  fr: 'Défaire',
  en: 'Undo',
};

/** Names what would be undone, like "Rückgängig: 5 Hinweise, übernommen". */
const undoLastString = ({ handling, findings }: ProofreadAction): StaticTranslationString => {
  const phrase = (locale: Config['locale']): string => {
    const noun = findings.length === 1 ? oneFindingString[locale] : manyFindingsString[locale];
    return `${undoString[locale]}: ${findings.length} ${noun}, ${handlingStrings[handling][locale].toLowerCase()}`;
  };
  return { de: phrase('de'), fr: phrase('fr'), en: phrase('en') };
};

const previousString: StaticTranslationString = {
  de: 'Vorheriger Hinweis',
  fr: 'Remarque précédente',
  en: 'Previous suggestion',
};

const nextString: StaticTranslationString = {
  de: 'Nächster Hinweis',
  fr: 'Remarque suivante',
  en: 'Next suggestion',
};

const positionString = (position: number, count: number): StaticTranslationString => ({
  de: `${position} von ${count}`,
  fr: `${position} sur ${count}`,
  en: `${position} of ${count}`,
});

const jumpString: StaticTranslationString = {
  de: 'Zum Feld',
  fr: 'Aller au champ',
  en: 'Go to field',
};

const categoryStrings: Record<ProofreadCategory, StaticTranslationString> = {
  spelling: { de: 'Rechtschreibung', fr: 'Orthographe', en: 'Spelling' },
  grammar: { de: 'Grammatik', fr: 'Grammaire', en: 'Grammar' },
  glossary: { de: 'Begriff', fr: 'Terme', en: 'Term' },
  style: { de: 'Stil', fr: 'Style', en: 'Style' },
};

/** Scrolls the field of a finding into view, once the dialog is gone. */
const scrollToField = (path: string): void => {
  requestAnimationFrame(() => {
    const field =
      document.querySelector<HTMLElement>(`#field-${CSS.escape(path.replaceAll('.', '__'))}`) ??
      document.querySelector<HTMLElement>(`[data-field-path="${CSS.escape(path)}"]`);
    field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    field?.focus({ preventScroll: true });
  });
};

const Notice: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({
  icon,
  children,
}) => (
  <div className="flex items-start gap-2 rounded-md bg-(--theme-elevation-50) px-3 py-2.5 text-sm text-(--theme-elevation-800)">
    <span className="mt-0.5 shrink-0">{icon}</span>
    <span>{children}</span>
  </div>
);

const IconButton: React.FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({
  label,
  onClick,
  children,
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-(--theme-elevation-800) hover:bg-(--theme-elevation-100)"
  >
    {children}
  </button>
);

/** Keeps the selected mark in view while the editor works through the list. */
const useScrolledIntoView = (selected: boolean): React.RefObject<HTMLButtonElement | null> => {
  const reference = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected) reference.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  return reference;
};

/**
 * A finding in its sentence: what is there struck out, followed by what would replace it. A
 * handled one shows the text that is there now, and can still be selected to undo that.
 */
const Mark: React.FC<{
  finding: ProofreadFinding;
  handling: ProofreadHandling | undefined;
  selected: boolean;
  onSelect: () => void;
}> = ({ finding, handling, selected, onSelect }) => {
  const reference = useScrolledIntoView(selected);
  return (
    <button
      ref={reference}
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'cursor-pointer rounded-sm border-0 bg-transparent p-0 text-left text-inherit',
        { 'outline-2 outline-offset-1 outline-(--theme-success-500)': selected },
      )}
    >
      {handling === 'applied' && finding.suggestion.trim() !== '' && (
        <span className="underline decoration-(--theme-success-500) underline-offset-2">
          {finding.suggestion}
        </span>
      )}
      {/* a deletion leaves nothing to click, so what is gone stays, struck out */}
      {handling === 'applied' && finding.suggestion.trim() === '' && (
        <del className="text-(--theme-elevation-600) decoration-(--theme-success-500)">
          {finding.original}
        </del>
      )}
      {handling === 'dismissed' && (
        <span className="underline decoration-dotted underline-offset-2">{finding.original}</span>
      )}
      {handling === undefined && (
        <>
          <del className="rounded-sm bg-(--theme-error-100) px-0.5 text-(--theme-error-750)">
            {finding.original}
          </del>{' '}
          <ins className="rounded-sm bg-(--theme-success-100) px-0.5 text-(--theme-success-750) no-underline">
            {finding.suggestion}
          </ins>
        </>
      )}
    </button>
  );
};

/**
 * What is wrong with the selected finding, and what to do about it. It stands below the text
 * instead of in it, so its buttons are always in view and stay under the pointer.
 */
const FindingCard: React.FC<{
  finding: ProofreadFinding;
  handling: ProofreadHandling | undefined;
  /** Where the finding stands among the open ones, from 1. */
  position: number;
  openCount: number;
  locale: Config['locale'];
  onApply: () => void;
  onDismiss: () => void;
  onUndo: () => void;
  onJump: () => void;
  onPrevious: () => void;
  onNext: () => void;
}> = ({
  finding,
  handling,
  position,
  openCount,
  locale,
  onApply,
  onDismiss,
  onUndo,
  onJump,
  onPrevious,
  onNext,
}) => (
  <div className="mt-2 rounded-md border border-(--theme-elevation-150) px-3 py-2 text-xs">
    {/* room for two lines, so the buttons do not move with the length of the reason */}
    <p className="m-0 min-h-8 leading-4 text-(--theme-elevation-800)">
      <span className="font-semibold">{categoryStrings[finding.category][locale]}</span>
      {finding.explanation !== '' && `: ${finding.explanation}`}
    </p>
    <div className="mt-2 flex items-center gap-2">
      {handling === undefined ? (
        <>
          <Button
            buttonStyle="primary"
            size="small"
            margin={false}
            onClick={finding.applicable ? onApply : onJump}
          >
            {finding.applicable ? applyString[locale] : jumpString[locale]}
          </Button>
          <Button buttonStyle="secondary" size="small" margin={false} onClick={onDismiss}>
            {dismissString[locale]}
          </Button>
        </>
      ) : (
        <>
          <Button buttonStyle="secondary" size="small" margin={false} onClick={onUndo}>
            {undoString[locale]}
          </Button>
          <span className="text-(--theme-elevation-600)">{handlingStrings[handling][locale]}</span>
        </>
      )}
      {(openCount > 1 || (handling !== undefined && openCount > 0)) && (
        <div className="ml-auto flex items-center text-(--theme-elevation-600)">
          <IconButton label={previousString[locale]} onClick={onPrevious}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </IconButton>
          {handling === undefined && (
            <span className="whitespace-nowrap">{positionString(position, openCount)[locale]}</span>
          )}
          <IconButton label={nextString[locale]} onClick={onNext}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </IconButton>
        </div>
      )}
    </div>
  </div>
);

const FieldExcerpts: React.FC<{
  field: ProofreadField;
  handled: ReadonlyMap<string, ProofreadHandling>;
  selected: ProofreadFinding | undefined;
  onSelect: (finding: ProofreadFinding) => void;
}> = ({ field, handled, selected, onSelect }) => (
  <section>
    <h4 className="m-0 mb-1 text-xs font-normal text-(--theme-elevation-600)">{field.label}</h4>
    <div className="flex flex-col gap-1">
      {field.excerpts.map((pieces, index) => (
        <div
          key={index}
          className="rounded-md bg-(--theme-elevation-50) px-3 py-2.5 text-sm leading-relaxed text-(--theme-elevation-800)"
        >
          <p className="m-0 break-words whitespace-pre-line">
            {pieces.map((piece) =>
              typeof piece === 'string' ? (
                piece
              ) : (
                <Mark
                  key={piece.id}
                  finding={piece}
                  handling={handled.get(piece.id)}
                  selected={piece.id === selected?.id}
                  onSelect={() => onSelect(piece)}
                />
              ),
            )}
          </p>
        </div>
      ))}
    </div>
  </section>
);

/** Nothing is left to decide. A clean result says so only for the text that was checked. */
const DoneNotice: React.FC<{
  locale: Config['locale'];
  anyHandled: boolean;
  truncated: boolean;
}> = ({ locale, anyHandled, truncated }) =>
  truncated ? (
    <Notice icon={<Info className="h-4 w-4" aria-hidden />}>
      {anyHandled ? allHandledString[locale] : cleanPartString[locale]} {truncatedString[locale]}
    </Notice>
  ) : (
    <Notice icon={<CircleCheck className="h-4 w-4 text-(--theme-success-500)" aria-hidden />}>
      {anyHandled ? allHandledString[locale] : cleanString[locale]}
    </Notice>
  );

/**
 * The proofreading inside the publish dialog: the findings marked in the text of their fields.
 * It never keeps the editor from publishing, neither while it runs nor when it fails.
 */
export const ProofreadPanel: React.FC<{
  locale: Config['locale'];
  /** Closes the dialog, so the editor can fix a finding in its field. */
  onClose: () => void;
  onCheckingChange: (checking: boolean) => void;
}> = ({ locale, onClose, onCheckingChange }) => {
  const { state, handled, lastAction, apply, dismiss, undo, retry } = useProofread(
    locale,
    onCheckingChange,
  );
  const [selectedId, setSelectedId] = useState<string | undefined>();

  if (state.kind === 'off') return <></>;

  if (state.kind === 'loading') {
    return (
      <div
        className="rounded-md bg-(--theme-elevation-50) px-3 py-2.5"
        aria-live="polite"
        aria-busy
      >
        <span className="flex items-center gap-2 text-sm text-(--theme-elevation-800)">
          <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
          {checkingString[locale]}
        </span>
        <div className="mt-3 h-2.5 rounded-sm bg-(--theme-elevation-100)" />
        <div className="mt-2 h-2.5 w-2/3 rounded-sm bg-(--theme-elevation-100)" />
        <p className="m-0 mt-3 text-xs text-(--theme-elevation-600)">
          {checkingHintString[locale]}
        </p>
      </div>
    );
  }

  if (state.kind === 'failed') {
    return (
      <div
        className="flex items-start gap-2 rounded-md border-l-4 border-(--theme-warning-500) bg-(--theme-warning-50) px-3 py-2.5 text-sm text-(--theme-elevation-800)"
        aria-live="polite"
      >
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-(--theme-warning-600)" aria-hidden />
        <span className="flex-1">{failedString[locale]}</span>
        <Button buttonStyle="secondary" size="small" margin={false} onClick={retry}>
          {retryString[locale]}
        </Button>
      </div>
    );
  }

  // in the order they stand on screen, so handling one moves on to the one below it
  const findings = state.fields
    .flatMap(({ excerpts }) => excerpts.flat())
    .filter((piece) => typeof piece !== 'string');
  const openFindings = findings.filter(({ id }) => !handled.has(id));

  if (findings.length === 0) {
    return <DoneNotice locale={locale} anyHandled={false} truncated={state.truncated} />;
  }

  const selected = findings.find(({ id }) => id === selectedId) ?? openFindings[0];
  const selectedIndex = selected === undefined ? -1 : findings.indexOf(selected);
  const isOther = (finding: ProofreadFinding): boolean =>
    finding !== selected && !handled.has(finding.id);
  const nextOpen =
    findings.slice(selectedIndex + 1).find((finding) => isOther(finding)) ??
    findings.find((finding) => isOther(finding));
  const previousOpen =
    findings.slice(0, Math.max(0, selectedIndex)).findLast((finding) => isOther(finding)) ??
    findings.findLast((finding) => isOther(finding));

  const jumpTo = (finding: ProofreadFinding): void => {
    onClose();
    scrollToField(finding.path);
  };

  const undoAll = (undone: ProofreadFinding[]): void => {
    const [failed] = undo(undone);
    if (failed === undefined) setSelectedId(undone[0]?.id);
    else jumpTo(failed);
  };

  // a style suggestion is a matter of judgement, so it is never applied unseen
  const applicable = openFindings.filter(
    (finding) => finding.applicable && finding.category !== 'style',
  );
  const fieldCount = new Set(openFindings.map(({ path }) => path)).size;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2 text-sm text-(--theme-elevation-800)">
        {openFindings.length === 0 ? (
          <div className="min-w-0 flex-1">
            <DoneNotice locale={locale} anyHandled truncated={state.truncated} />
          </div>
        ) : (
          <span aria-live="polite" className="min-w-0 flex-1">
            <span className="font-semibold">
              {openFindings.length}{' '}
              {openFindings.length === 1 ? oneFindingString[locale] : manyFindingsString[locale]}
            </span>{' '}
            <span className="text-(--theme-elevation-600)">
              {fieldCount === 1 ? inOneFieldString[locale] : inFieldsString(fieldCount)[locale]}
            </span>
          </span>
        )}
        {applicable.length > 1 && (
          <span title={applyAllHintString[locale]} className="shrink-0">
            <Button
              buttonStyle="secondary"
              size="small"
              margin={false}
              onClick={() => {
                apply(applicable);
                setSelectedId(undefined);
              }}
            >
              {applyAllString[locale]}
            </Button>
          </span>
        )}
      </div>
      <div className="flex max-h-[35vh] flex-col gap-3 overflow-y-auto">
        {state.fields.map((field) => (
          <FieldExcerpts
            key={field.path}
            field={field}
            handled={handled}
            selected={selected}
            onSelect={(finding) => setSelectedId(finding.id)}
          />
        ))}
      </div>
      {selected !== undefined && (
        <FindingCard
          finding={selected}
          handling={handled.get(selected.id)}
          position={openFindings.indexOf(selected) + 1}
          openCount={openFindings.length}
          locale={locale}
          onApply={() => {
            if (apply([selected]).length > 0) jumpTo(selected);
            else setSelectedId(nextOpen?.id);
          }}
          onDismiss={() => {
            dismiss(selected);
            setSelectedId(nextOpen?.id);
          }}
          onUndo={() => undoAll([selected])}
          onJump={() => jumpTo(selected)}
          onPrevious={() => setSelectedId(previousOpen?.id)}
          onNext={() => setSelectedId(nextOpen?.id)}
        />
      )}
      <div className="mt-3 flex min-h-8 items-start gap-2">
        <p className="m-0 min-w-0 flex-1 text-xs text-(--theme-elevation-600)">
          {state.truncated ? `${truncatedString[locale]} ` : ''}
          {footnoteString[locale]}
        </p>
        {/* not next to "apply all", whose place it would take under the pointer once that is gone */}
        {/* the card offers to undo a handled finding itself, and a second undo would be ambiguous */}
        {lastAction !== undefined && (selected === undefined || !handled.has(selected.id)) && (
          <button
            type="button"
            title={undoLastString(lastAction)[locale]}
            aria-label={undoLastString(lastAction)[locale]}
            onClick={() => undoAll(lastAction.findings)}
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 text-xs text-(--theme-elevation-800) hover:bg-(--theme-elevation-100)"
          >
            <Undo2 className="h-4 w-4" aria-hidden />
            {undoString[locale]}
          </button>
        )}
      </div>
    </div>
  );
};
