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
