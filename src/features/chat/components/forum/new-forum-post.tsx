'use client';

import { ForumComposer } from '@/features/chat/components/forum/forum-composer';
import { ProblemReportForm } from '@/features/chat/components/forum/problem-report-form';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { PICKED_PARAMETER } from '@/lib/problem-report-texts';
import { usePathname, useSearchParams } from 'next/navigation';
import type React from 'react';
import { useMemo, useState } from 'react';

/** One post that is being written, from the first word until it is sent. */
interface Writing {
  /** another number is another post, with an empty form and an id of its own */
  id: number;
  /** the address the form was last opened with */
  address: string;
  /** every address this post had: picking another spot on the map changes it */
  addresses: readonly string[];
}

/**
 * Which post the page is writing. Next.js keeps the page after it was left, with what was typed:
 * right for somebody who only looked at another post or picked a spot on the map, and wrong for
 * the next report at another place.
 */
const useWriting = (): {
  id: number;
  parameters: URLSearchParams;
  startOver: () => void;
} => {
  const pathname = usePathname();
  const parameters = useSearchParams();
  const address = parameters.toString();
  const [writing, setWriting] = useState<Writing>({ id: 0, address, addresses: [address] });

  // while the page is hidden, the address is the one of another page
  const isOpen = pathname.endsWith('/app/forum/new');
  if (isOpen && address !== writing.address) {
    const isSamePost =
      parameters.get(PICKED_PARAMETER) === '1' || writing.addresses.includes(address);
    setWriting({
      id: isSamePost ? writing.id : writing.id + 1,
      address,
      addresses: isSamePost ? [...new Set([...writing.addresses, address])] : [address],
    });
  }

  const ownParameters = useMemo(() => new URLSearchParams(writing.address), [writing.address]);
  const startOver = (): void =>
    // a post that arrives late leaves the one that is being written by now alone
    setWriting((current) =>
      current.id === writing.id
        ? { id: current.id + 1, address: current.address, addresses: [current.address] }
        : current,
    );
  return { id: writing.id, parameters: ownParameters, startOver };
};

/**
 * Writing a new post: the short form for a problem somebody reports at a place of the map, else
 * the composer with everything the forum offers.
 */
export const NewForumPost: React.FC = () => {
  const { id, parameters, startOver } = useWriting();
  // the draft is on the device alone: the form that hydrates is the server's empty one, and a new
  // one with the draft takes its place
  const isHydrated = useIsHydrated();
  const isReport = parameters.get('report') === '1' && parameters.get('private') !== '1';
  const Form = isReport ? ProblemReportForm : ForumComposer;
  return (
    <Form
      key={`${id}-${isHydrated ? 'ready' : 'hydrating'}`}
      parameters={parameters}
      onStartOver={startOver}
    />
  );
};
