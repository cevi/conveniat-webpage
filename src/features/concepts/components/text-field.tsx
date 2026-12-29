'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName, textButtonClassName } from '@/features/concepts/components/concept-styles';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { conceptText } from '@/features/concepts/texts';
import { movePosition } from '@/features/concepts/utils/merge-text';
import type { OpenTextField, TextFieldKind } from '@/features/concepts/utils/text-session';
import { fieldValue } from '@/features/concepts/utils/text-session';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { Bold, FileText, Link } from 'lucide-react';
import type React from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';

const LIST_LINE = /^(\s*)(?:([-*+])|(\d+)([.)]))\s+(.*)$/;

/** What Enter does: the next item in a list, or a new paragraph. An empty item ends its list. */
const withLineBreak = (value: string, at: number): { value: string; cursor: number } => {
  const lineStart = value.lastIndexOf('\n', at - 1) + 1;
  const [, space = '', bullet, number, dot = '.', text = ''] =
    LIST_LINE.exec(value.slice(lineStart, at)) ?? [];
  const put = (from: number, insert: string): { value: string; cursor: number } => ({
    value: value.slice(0, from) + insert + value.slice(at),
    cursor: from + insert.length,
  });
  if (bullet === undefined && number === undefined) return put(at, '\n\n');
  if (text === '') return put(lineStart, '\n');
  return put(at, `\n${space}${bullet ?? `${Number(number) + 1}${dot}`} `);
};

/** What cannot stand in a piece of one line, in a cell of a table or on an arrow. */
const allowedText = (value: string, kind: TextFieldKind): string => {
  if (kind === 'text') return value;
  const line = value.replaceAll(/\s*\n\s*/g, ' ');
  if (kind === 'cell') return line.replaceAll('|', '/');
  // behind the colon begins the box the arrow leads to
  return kind === 'label' ? line.replaceAll(':', '') : line;
};

/** Keeps the cursor where it was in the text when others write before it. */
const useSteadyCursor = (
  value: string,
): {
  field: React.RefObject<HTMLTextAreaElement | null>;
  note: (value: string, start: number, end: number) => void;
} => {
  const field = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef({ value, start: value.length, end: value.length });
  useLayoutEffect(() => {
    const { value: before, start, end } = cursor.current;
    if (before === value) return;
    const next = {
      value,
      start: movePosition(before, value, start, 'before'),
      end: movePosition(before, value, end, 'before'),
    };
    cursor.current = next;
    if (document.activeElement === field.current) {
      field.current?.setSelectionRange(next.start, next.end);
    }
  }, [value]);
  useEffect(() => {
    field.current?.focus();
    const { length } = field.current?.value ?? '';
    field.current?.setSelectionRange(length, length);
  }, []);
  return {
    field,
    note: (next, start, end): void => {
      cursor.current = { value: next, start, end };
    },
  };
};

const statusText = (field: OpenTextField, locale: Locale): string => {
  if (field.status === 'failed') {
    const reason = userErrorMessage(field.error, locale, conceptErrorTexts);
    return `${conceptText('notSaved', locale)} ${reason}`;
  }
  if (fieldValue(field).trim() === '') return conceptText('emptyField', locale);
  return conceptText(field.status, locale);
};

/** The open piece of text. It is saved while somebody types and shows what others put in. */
export const TextField: React.FC<{ open: OpenTextField; label: string }> = ({ open, label }) => {
  const { page, editor } = useConcept();
  const { session } = editor;
  const { locale } = page;
  const value = fieldValue(open);
  const { field, note } = useSteadyCursor(value);

  const change = (next: string, start: number, end = start): void => {
    const text = allowedText(next, open.kind);
    note(text, start, end);
    session.type(text);
    // set by hand where the browser did not type it itself
    requestAnimationFrame(() => field.current?.setSelectionRange(start, end));
  };
  /** Puts marks around the selected text, or around an example to write over. */
  const wrap = (before: string, after: string, example = ''): void => {
    const { selectionStart = 0, selectionEnd = 0 } = field.current ?? {};
    const selected =
      selectionStart === selectionEnd ? example : value.slice(selectionStart, selectionEnd);
    const start = selectionStart + before.length;
    change(
      value.slice(0, selectionStart) + before + selected + after + value.slice(selectionEnd),
      start,
      start + selected.length,
    );
    field.current?.focus();
  };
  const pressKey = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && open.kind !== 'text')) {
      event.preventDefault();
      session.close();
      return;
    }
    if (event.key === 'b' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      wrap('**', '**');
      return;
    }
    const { selectionStart, selectionEnd } = event.currentTarget;
    if (event.key === 'Enter' && !event.shiftKey && selectionStart === selectionEnd) {
      event.preventDefault();
      const next = withLineBreak(value, selectionStart);
      change(next.value, next.cursor);
    }
  };

  return (
    <span className="font-body mt-[4px] mb-[14px] block rounded-[8px] border-2 border-[#5f8bd0] bg-white p-[8px] text-[15px] font-normal text-[#22322a]">
      <textarea
        ref={field}
        aria-label={label}
        value={value}
        rows={1}
        className="block field-sizing-content w-full resize-none bg-transparent px-[4px] py-[2px] leading-[1.55] outline-none"
        onChange={({ target }) => {
          note(allowedText(target.value, open.kind), target.selectionStart, target.selectionEnd);
          session.type(allowedText(target.value, open.kind));
        }}
        onSelect={({ currentTarget }) =>
          note(value, currentTarget.selectionStart, currentTarget.selectionEnd)
        }
        onKeyDown={pressKey}
        onCompositionStart={() => session.setComposing(true)}
        onCompositionEnd={() => session.setComposing(false)}
        onBlur={() => session.setComposing(false)}
      />
      <span className="mt-[6px] flex flex-wrap items-center gap-x-[6px] gap-y-[4px] border-t border-[#dbe3de] pt-[6px]">
        <button
          type="button"
          aria-label={conceptText('bold', locale)}
          title={conceptText('bold', locale)}
          className="hover:bg-quiet grid h-[44px] w-[44px] place-items-center rounded-[8px] sm:h-[34px] sm:w-[34px]"
          onClick={() => wrap('**', '**')}
        >
          <Bold aria-hidden="true" className="h-[16px] w-[16px]" />
        </button>
        <button
          type="button"
          aria-label={conceptText('link', locale)}
          title={conceptText('link', locale)}
          className="hover:bg-quiet grid h-[44px] w-[44px] place-items-center rounded-[8px] sm:h-[34px] sm:w-[34px]"
          onClick={() => wrap('[', '](https://)')}
        >
          <Link aria-hidden="true" className="h-[16px] w-[16px]" />
        </button>
        <button
          type="button"
          aria-label={conceptText('source', locale)}
          title={conceptText('source', locale)}
          className="hover:bg-quiet grid h-[44px] w-[44px] place-items-center rounded-[8px] sm:h-[34px] sm:w-[34px]"
          onClick={() => wrap('[Quelle: ', '](https://)', conceptText('sourceExample', locale))}
        >
          <FileText aria-hidden="true" className="h-[16px] w-[16px]" />
        </button>
        <span
          role={open.status === 'failed' ? 'alert' : 'status'}
          className={cn(
            mutedClassName,
            'min-w-[120px] flex-1',
            open.status === 'failed' && 'text-danger-text',
          )}
        >
          {statusText(open, locale)}
        </span>
        {open.status === 'failed' && (
          <button
            type="button"
            className={cn(textButtonClassName, 'text-[#53655b]')}
            onClick={session.discard}
          >
            {conceptText('discard', locale)}
          </button>
        )}
        <Button
          type="button"
          variant="primary"
          size="touch"
          className="h-[44px] sm:h-[34px]"
          onClick={session.close}
        >
          {conceptText('editDone', locale)}
        </Button>
      </span>
    </span>
  );
};
