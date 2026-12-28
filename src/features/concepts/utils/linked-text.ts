import type { ConceptInline } from '@/features/concepts/types';

const ADDRESS = /(https?:\/\/[^\s<>"«»“”]+)/i;
/** What ends the sentence around an address rather than the address. */
const SENTENCE_END = /[.,;:!?'’…]$/;

/** The address without the end of its sentence or the bracket it stands in. */
const trimAddress = (address: string): string => {
  const isInBracket =
    address.endsWith(')') && address.split(')').length > address.split('(').length;
  return isInBracket || SENTENCE_END.test(address) ? trimAddress(address.slice(0, -1)) : address;
};

/** What a person typed as running text whose web addresses are links. Nothing else is formatted. */
export const linkedText = (text: string): ConceptInline[] =>
  text
    .split(ADDRESS)
    .flatMap((part, index): ConceptInline[] => {
      // split keeps the captured addresses at the odd indices
      const address = index % 2 === 1 ? trimAddress(part) : '';
      if (!URL.canParse(address)) return [{ type: 'text', value: part }];
      return [
        { type: 'link', href: new URL(address).href, children: [{ type: 'text', value: address }] },
        { type: 'text', value: part.slice(address.length) },
      ];
    })
    .filter((node) => node.type !== 'text' || node.value !== '');
