'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName } from '@/features/concepts/components/concept-styles';
import { useMayEdit } from '@/features/concepts/components/edit-bar';
import { useIntro } from '@/features/concepts/hooks/use-intro';
import { useModal } from '@/features/concepts/hooks/use-modal';
import type { ConceptTextKey } from '@/features/concepts/texts';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import {
  CircleHelp,
  ClipboardCheck,
  MessageCircleQuestion,
  MessageSquarePlus,
  PencilLine,
} from 'lucide-react';
import type React from 'react';

/** A screenshot with a comment on it, in the colours the page uses for both. */
const IntroPicture: React.FC = () => (
  <svg viewBox="0 0 320 120" aria-hidden="true" className="block h-auto w-full">
    <rect width="320" height="120" rx="10" fill="#e4eae6" />
    <rect x="34" y="16" width="96" height="120" rx="9" fill="#fff" stroke="#cfd9d3" />
    <rect x="44" y="28" width="50" height="7" rx="3.5" fill="#9fb0a6" />
    <rect x="44" y="44" width="76" height="24" rx="5" fill="#dfe7e2" />
    <rect x="44" y="76" width="76" height="6" rx="3" fill="#dfe7e2" />
    <rect x="44" y="88" width="58" height="6" rx="3" fill="#dfe7e2" />
    <path d="M98 60V47a13 13 0 1 1 13 13Z" fill="#f9dcea" stroke="#cf6fa3" strokeWidth="1.5" />
    <text x="111" y="51.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#7d1f55">
      1
    </text>
    <path d="m99 62 5 17 4-6 7-2Z" fill="#22322a" stroke="#fff" strokeWidth="1.5" />
    <path d="M128 47h30" stroke="#cf6fa3" strokeWidth="1.5" strokeDasharray="3 3" />
    <rect x="160" y="26" width="126" height="54" rx="10" fill="#fdf3f8" stroke="#efc9dc" />
    <circle cx="177" cy="42" r="7" fill="#f0bdd6" />
    <rect x="190" y="39" width="54" height="6" rx="3" fill="#cf6fa3" />
    <rect x="171" y="56" width="102" height="5" rx="2.5" fill="#e3aac7" />
    <rect x="171" y="66" width="70" height="5" rx="2.5" fill="#e3aac7" />
  </svg>
);

const Row: React.FC<{ icon: LucideIcon; title: ConceptTextKey; hint: ConceptTextKey }> = ({
  icon: Icon,
  title,
  hint,
}) => {
  const { locale } = useConcept().page;
  return (
    <li className="grid grid-cols-[24px_minmax(0,1fr)] gap-[12px]">
      <Icon aria-hidden="true" className="mt-[1px] h-[21px] w-[21px] text-[#23704a]" />
      <div>
        <p className="text-heading leading-[1.35] font-bold">{conceptText(title, locale)}</p>
        <p className={cn(mutedClassName, 'text-[14.5px] leading-[1.4]')}>
          {conceptText(hint, locale)}
        </p>
      </div>
    </li>
  );
};

const IntroDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { page } = useConcept();
  const mayEdit = useMayEdit();
  const dialog = useModal();
  const { locale, viewer, pictures, numbers, tasks } = page;
  const title = conceptText('introTitle', locale);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        // the dark ground around the dialog
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto max-h-[94dvh] w-[460px] max-w-[94vw] overflow-y-auto overscroll-contain rounded-[16px] bg-white text-[15px] leading-[1.5] text-[#22322a] shadow-2xl backdrop:bg-[#1c2923]/60 max-sm:mb-0 max-sm:w-screen max-sm:max-w-none max-sm:rounded-b-none"
    >
      <div className="grid gap-[16px] p-[18px] max-sm:pb-[max(18px,env(safe-area-inset-bottom))] sm:p-[24px]">
        {pictures.length > 0 && <IntroPicture />}
        <h2 className="text-heading font-body text-[21px] leading-[1.25] font-bold">{title}</h2>
        <ul className="grid gap-[13px]">
          {pictures.length > 0 && (
            <Row icon={MessageSquarePlus} title="introPictures" hint="introPicturesHint" />
          )}
          {Object.keys(numbers).length > 0 && (
            <Row icon={MessageCircleQuestion} title="introQuestions" hint="introQuestionsHint" />
          )}
          {tasks.length > 0 && viewer.kind === 'user' && (
            <Row icon={ClipboardCheck} title="introTasks" hint="introTasksHint" />
          )}
          {mayEdit && <Row icon={PencilLine} title="introText" hint="introTextHint" />}
        </ul>
        <Button
          variant="primary"
          size="touch"
          className="h-[46px] w-full"
          autoFocus
          onClick={() => dialog.current?.close()}
        >
          {conceptText('introStart', locale)}
        </Button>
      </div>
    </dialog>
  );
};

/** Shows how to take part, on the first visit by itself and later with the button. */
export const Intro: React.FC = () => {
  const { locale } = useConcept().page;
  const { isOpen, open, close } = useIntro();
  return (
    <>
      <Button
        variant="outlined"
        size="touchIcon"
        className="h-[44px] w-[44px]"
        aria-label={conceptText('introTitle', locale)}
        title={conceptText('introTitle', locale)}
        onClick={open}
      >
        <CircleHelp aria-hidden="true" />
      </Button>
      {isOpen && <IntroDialog onClose={close} />}
    </>
  );
};
