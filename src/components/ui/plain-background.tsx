import type React from 'react';

/**
 * Keeps the Cevi mark off the website's background while the page it is on is shown: for a
 * working surface, such as a dashboard. The app has no mark on any page. Goes anywhere on the
 * page; a CMS block gets it from WORKING_SURFACE_BLOCKS in section-wrapper.tsx.
 *
 * A marker for CSS, not state: it has to be right in the prerendered HTML, before any script ran.
 */
export const PlainBackground: React.FC = () => <span hidden data-plain-background />;
