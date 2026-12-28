import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';

/** Chosen, the chip grows by its cross, which at the end of the row would lie outside the screen. */
const useInSightOnceChosen = (chosen: boolean): React.RefObject<HTMLButtonElement | null> => {
  const reference = useRef<HTMLButtonElement>(null);
  const wasChosen = useRef(chosen);
  useEffect(() => {
    if (chosen && !wasChosen.current) {
      // how it moves, and the space beside it, are the row's
      reference.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    wasChosen.current = chosen;
  }, [chosen]);
  return reference;
};

/**
 * A chip in the row under the map's search. It shows 36px and takes a tap on 44px. Chosen, it is
 * filled and carries a cross: a second tap takes the choice away.
 */
export const MapFilterChip: React.FC<{
  label: string;
  Icon: LucideIcon;
  chosen: boolean;
  onClick: () => void;
  /** the colour of the icon while the chip is not chosen */
  iconClassName?: string;
}> = ({ label, Icon, chosen, onClick, iconClassName = 'text-conveniat-green' }) => {
  const reference = useInSightOnceChosen(chosen);
  return (
    <button
      ref={reference}
      type="button"
      aria-pressed={chosen}
      onClick={onClick}
      className="group pointer-events-auto flex h-[44px] shrink-0 cursor-pointer items-center outline-none"
    >
      <span
        className={cn(
          'group-focus-visible:focus-ring flex h-[36px] items-center gap-[6px] rounded-full border pr-[13px] pl-[11px] text-[14px] font-semibold whitespace-nowrap shadow-[0_1px_5px_rgba(0,0,0,0.12)] transition-colors',
          chosen
            ? 'border-conveniat-green bg-conveniat-green text-white group-hover:bg-green-700'
            : 'border-line group-hover:bg-quiet bg-white text-green-900',
        )}
      >
        <Icon className={cn('h-[17px] w-[17px]', !chosen && iconClassName)} aria-hidden="true" />
        {label}
        {chosen && <X className="-mr-[3px] h-[15px] w-[15px]" aria-hidden="true" />}
      </span>
    </button>
  );
};
