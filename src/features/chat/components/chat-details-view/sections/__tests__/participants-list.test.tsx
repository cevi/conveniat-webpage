/**
 * @jest-environment jsdom
 */
import type { DetailsParticipant } from '@/features/chat/components/chat-details-view/sections/participants-list';
import { ParticipantsList } from '@/features/chat/components/chat-details-view/sections/participants-list';
import { render, screen } from '@testing-library/react';

const person = (id: string, language: DetailsParticipant['language']): DetailsParticipant => ({
  id,
  name: id,
  chatPermission: 'MEMBER',
  description: `Hof ${id}`,
  language,
});

it('names the language of the members who do not share the reader’s, and not the reader’s own', () => {
  render(
    <ParticipantsList
      // the reader's phone is in German while their account still says French
      participants={[person('me', 'fr'), person('lea', 'fr'), person('nils', 'de')]}
      currentUser="me"
      onAdd={undefined}
      actionFor={() => {}}
      locale="de"
    />,
  );

  expect(screen.getByText('Hof lea · Französisch')).toBeTruthy();
  expect(screen.getByText('Hof nils')).toBeTruthy();
  expect(screen.getByText('Hof me')).toBeTruthy();
});

it('reads the language after the name of somebody a tap writes to', () => {
  render(
    <ParticipantsList
      participants={[person('lea', 'fr')]}
      currentUser="me"
      onAdd={undefined}
      actionFor={() => ({ kind: 'message', run: jest.fn() })}
      locale="de"
    />,
  );

  expect(screen.getByRole('button', { name: 'Nachricht an lea' })).toHaveAccessibleDescription(
    'Hof lea · Französisch',
  );
});
