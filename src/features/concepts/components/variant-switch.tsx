import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { useConcept } from '@/features/concepts/components/concept-context';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/**
 * Goes from one variant of a concept to another. Each is a page with answers of its own. The links
 * load it as a new document: after a soft navigation Next.js keeps the old page hidden in this one,
 * and everything here that looks up a section or a note in the document would find that one.
 */
export const VariantSwitch: React.FC = () => {
  const { page, past } = useConcept();
  // the history is the one of this page
  if (page.variants.length === 0 || past !== undefined) return;
  return (
    <nav
      aria-label={conceptText('variants', page.locale)}
      className={cn(segmentedTrackClassName, 'mb-[18px] w-full sm:w-fit sm:max-w-full')}
    >
      {page.variants.map(({ slug, label }) => (
        <a
          key={slug}
          href={`${CONCEPT_PATH}/${slug}${page.isReadOnly ? '?preview=true' : ''}`}
          aria-current={slug === page.slug ? 'page' : undefined}
          className={cn(
            segmentClassName(slug === page.slug),
            'flex-1 px-[10px] text-[14px] font-semibold sm:flex-initial sm:px-[16px]',
          )}
        >
          <span className="truncate">{label}</span>
        </a>
      ))}
    </nav>
  );
};
