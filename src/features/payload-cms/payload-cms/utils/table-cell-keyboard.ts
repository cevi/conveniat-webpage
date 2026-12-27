import type React from 'react';

/** Rows and columns a key moves by; undefined when the key belongs to the text field. */
const stepOf = (
  event: React.KeyboardEvent<HTMLInputElement>,
): [rows: number, columns: number] | undefined => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing) return;
  if (event.key === 'Enter') return [event.shiftKey ? -1 : 1, 0];
  // Shift and an arrow select text
  if (event.shiftKey) return;

  const { selectionStart: start, selectionEnd: end, value } = event.currentTarget;
  const isAllSelected = start === 0 && end === value.length;
  const isCaret = start === end;
  switch (event.key) {
    case 'ArrowUp': {
      return [-1, 0];
    }
    case 'ArrowDown': {
      return [1, 0];
    }
    case 'ArrowLeft': {
      return isAllSelected || (isCaret && start === 0) ? [0, -1] : undefined;
    }
    case 'ArrowRight': {
      return isAllSelected || (isCaret && end === value.length) ? [0, 1] : undefined;
    }
    default: {
      return;
    }
  }
};

/**
 * Moves between the text fields of a table like a spreadsheet: up, down, Enter and Shift+Enter
 * always, left and right once the caret has nowhere left to go in the text. The number arrived at
 * is selected, so typing replaces it. At the edge of the table the focus stays.
 *
 * The table keeps its native role and every field and button its place in the Tab order. The grid
 * role would take the arrow keys away from the caret.
 */
export const moveBetweenTableCells = (event: React.KeyboardEvent<HTMLInputElement>): void => {
  const step = stepOf(event);
  const cell = event.currentTarget.closest('td');
  const row = cell?.closest('tr');
  const body = row?.closest('tbody');
  if (step === undefined || !cell || !row || !body) return;

  const [rows, columns] = step;
  const target =
    body.rows[row.sectionRowIndex + rows]?.cells[cell.cellIndex + columns]?.querySelector('input');
  if (!target) return;
  event.preventDefault();
  target.focus();
  target.select();
};
