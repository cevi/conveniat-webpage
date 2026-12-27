/**
 * @jest-environment jsdom
 */

import { moveBetweenTableCells } from '@/features/payload-cms/payload-cms/utils/table-cell-keyboard';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';

const field = (name: string): HTMLInputElement => screen.getByRole('textbox', { name });

/** Presses a key in a field; tells whether the browser still does what the key normally does. */
const press = (name: string, key: string, init: KeyboardEventInit = {}): boolean => {
  const event = createEvent.keyDown(field(name), { key, ...init });
  fireEvent(field(name), event);
  return !event.defaultPrevented;
};

const focusAt = (name: string, start: number, end = start): void => {
  field(name).focus();
  field(name).setSelectionRange(start, end);
};

describe('moveBetweenTableCells', () => {
  beforeEach(() => {
    render(
      <table>
        <tbody>
          {['Uster', 'Meilen', 'Bülach'].map((hof) => (
            <tr key={hof}>
              <td>{hof}</td>
              {['Mo', 'Di', 'Mi'].map((day) => (
                <td key={day}>
                  <input
                    aria-label={`${hof} ${day}`}
                    defaultValue={hof === 'Bülach' ? '' : '12'}
                    onKeyDown={moveBetweenTableCells}
                  />
                  <button type="button">Zurück</button>
                </td>
              ))}
              <td>36</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  });

  it.each([
    ['ArrowUp', {}, 'Uster Di'],
    ['ArrowDown', {}, 'Bülach Di'],
    ['Enter', {}, 'Bülach Di'],
    ['Enter', { shiftKey: true }, 'Uster Di'],
  ])('%s %j moves between the rows, wherever the caret is', (key, init, target) => {
    focusAt('Meilen Di', 1);
    expect(press('Meilen Di', key, init)).toBe(false);
    expect(document.activeElement).toBe(field(target));
  });

  it('selects the number it arrives at, so typing replaces it', () => {
    focusAt('Meilen Di', 2);
    press('Meilen Di', 'ArrowUp');
    expect([field('Uster Di').selectionStart, field('Uster Di').selectionEnd]).toEqual([0, 2]);
  });

  it.each([
    ['ArrowLeft', 0, 0, 'Meilen Mo'],
    ['ArrowRight', 2, 2, 'Meilen Mi'],
    ['ArrowLeft', 0, 2, 'Meilen Mo'],
    ['ArrowRight', 0, 2, 'Meilen Mi'],
  ])('%s with the selection %i to %i moves to the next field', (key, start, end, target) => {
    focusAt('Meilen Di', start, end);
    press('Meilen Di', key);
    expect(document.activeElement).toBe(field(target));
  });

  it('leaves an empty field in both directions', () => {
    focusAt('Bülach Di', 0);
    press('Bülach Di', 'ArrowLeft');
    expect(document.activeElement).toBe(field('Bülach Mo'));
    press('Bülach Mo', 'ArrowRight');
    expect(document.activeElement).toBe(field('Bülach Di'));
  });

  it.each([
    ['ArrowLeft', {}, 1, 1],
    ['ArrowRight', {}, 1, 1],
    ['ArrowLeft', {}, 0, 1],
    ['ArrowLeft', { shiftKey: true }, 0, 0],
    ['ArrowDown', { altKey: true }, 0, 0],
    ['ArrowRight', { ctrlKey: true }, 2, 2],
    ['Enter', { isComposing: true }, 2, 2],
    ['Home', {}, 1, 1],
    ['Tab', {}, 1, 1],
  ])('leaves %s %j with the selection %i to %i to the text field', (key, init, start, end) => {
    focusAt('Meilen Di', start, end);
    expect(press('Meilen Di', key, init)).toBe(true);
    expect(document.activeElement).toBe(field('Meilen Di'));
  });

  it.each([
    ['Uster Mo', 'ArrowUp'],
    ['Uster Mo', 'ArrowLeft'],
    ['Bülach Mi', 'Enter'],
    ['Bülach Mi', 'ArrowRight'],
  ])('stays in %s at the edge of the table on %s', (name, key) => {
    focusAt(name, 0, field(name).value.length);
    press(name, key);
    expect(document.activeElement).toBe(field(name));
  });
});
