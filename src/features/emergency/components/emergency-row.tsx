import { IconTile } from '@/components/ui/icon-tile';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { Phone } from 'lucide-react';
import type React from 'react';

/** Red is the emergency, violet the psychological help, `neutral` the app's brand green. */
export type EmergencyTone = 'danger' | 'care' | 'neutral';

const TILE_CLASS: Record<EmergencyTone, string> = {
  danger: 'bg-danger-soft text-danger',
  care: 'bg-[#F6EBF8] text-[#7A1F8A]',
  neutral: '',
};

const CALL_CLASS: Record<EmergencyTone, string> = {
  danger: 'bg-danger hover:bg-danger-text',
  care: 'bg-[#7A1F8A] hover:bg-[#641772]',
  neutral: 'bg-conveniat-green hover:bg-green-700',
};

/** The rows of a card of the emergency page, divided by a line that starts at the text. */
export const EMERGENCY_ROW_CLASS =
  'relative flex items-center not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:left-16 not-first:before:z-1 not-first:before:h-px not-first:before:bg-line';

/** What a row of the emergency page says: its icon, its title and one line under it. */
export const EmergencyRowBody: React.FC<{
  icon: LucideIcon;
  tone: EmergencyTone;
  title: string;
  sub: string;
}> = ({ icon, tone, title, sub }) => (
  <>
    <IconTile icon={icon} className={TILE_CLASS[tone]} />
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] leading-5 font-semibold text-green-900">{title}</span>
      <span className="mt-px block text-[13px] leading-[18px] text-green-700">{sub}</span>
    </span>
  </>
);

/** The round phone at the end of a row that dials. */
export const CallCircle: React.FC<{ tone: EmergencyTone }> = ({ tone }) => (
  <span
    className={cn(
      'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors',
      CALL_CLASS[tone],
    )}
  >
    <Phone className="h-5 w-5" aria-hidden="true" />
  </span>
);

/** The phone as a button of its own, for a row that opens something when tapped. */
export const CallButton: React.FC<{ href: string; label: string; tone: EmergencyTone }> = ({
  href,
  label,
  tone,
}) => (
  <a
    href={href}
    aria-label={label}
    className="focus-visible:focus-surface-filled mr-3.5 shrink-0 rounded-full"
  >
    <CallCircle tone={tone} />
  </a>
);
