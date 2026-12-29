import { replaceUmlautsAndAccents } from '@/utils/replace-umlauts-and-accents';
import { ReactDOMServer } from 'next/dist/server/route-modules/app-page/vendored/ssr/entrypoints';
import type { ReactNode } from 'react';

/**
 * Converts a ReactNode to a string that can be used as an anchor reference.
 *
 * @example
 * - nodeToAnchorReference('Hello World') // 'hello-world'
 * - nodeToAnchorReference(<h1>Hello World</h1>) // 'hello-world'
 *
 * @param node - The ReactNode to convert
 * @returns {string | undefined} The anchor reference or undefined if the node is undefined
 */
export const nodeToAnchorReference = (node: ReactNode): string | undefined => {
  const stringifiedNode = ReactDOMServer.renderToString(node);
  if (stringifiedNode === '') return undefined;

  return replaceUmlautsAndAccents(stringifiedNode)
    .replaceAll(/\s+/g, '-') // Replace spaces with hyphens
    .replaceAll(/[^a-z0-9-]/g, ''); // Remove non-alphanumerics (except hyphen)
};
