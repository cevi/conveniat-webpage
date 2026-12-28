/**
 * @jest-environment jsdom
 */

import { AdminAreasList } from '@/features/payload-cms/payload-cms/components/admin-areas-list';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@payloadcms/ui', () => ({
  Pill: ({ children }: { children: React.ReactNode }): React.ReactElement => (
    <span>{children}</span>
  ),
  TextInput: ({
    placeholder,
    value,
    onChange,
  }: {
    placeholder: string;
    value: string;
    onChange: React.ChangeEventHandler<HTMLInputElement>;
  }): React.ReactElement => <input placeholder={placeholder} value={value} onChange={onChange} />,
}));

const row = (
  label: string,
): { key: string; href: string; label: string; readOnly: boolean; external: boolean } => ({
  key: label,
  href: `/admin/${label}`,
  label,
  readOnly: false,
  external: false,
});

const areas = [
  {
    key: 'webpage',
    name: 'Webseite',
    description: '',
    groups: [{ key: 'media', name: 'Medien', rows: [row('Bilder'), row('Dokumente')] }],
  },
  {
    key: 'app',
    name: 'App',
    description: '',
    groups: [{ key: 'story', name: 'Story', rows: [row('Figuren'), row('Story-Bilder')] }],
  },
];

const linksFor = (term: string): (string | null)[] => {
  fireEvent.change(screen.getByPlaceholderText('Eintrag suchen'), { target: { value: term } });
  return screen.queryAllByRole('link').map((link) => link.textContent);
};

describe('AdminAreasList', () => {
  beforeEach(() => {
    render(<AdminAreasList areas={areas} locale="de" />);
  });

  it('finds entries of every area by a part of their name', () => {
    expect(linksFor(' bild')).toEqual(['Bilder', 'Story-Bilder']);
  });

  it('shows the whole group when its name matches', () => {
    expect(linksFor('story')).toEqual(['Figuren', 'Story-Bilder']);
    expect(screen.queryByText('Webseite')).toBeNull();
  });

  it('says so when nothing matches, and shows everything again once cleared', () => {
    expect(linksFor('xyz')).toEqual([]);
    expect(screen.getByRole('status').textContent).toContain('Kein Eintrag');
    expect(linksFor('')).toHaveLength(4);
  });
});
