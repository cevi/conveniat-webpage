import {
  EMERGENCY_READER_ROLES,
  hasAccessToThis,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { EmergencyCounter } from '@/features/payload-cms/payload-cms/widgets/emergency-counter';
import type { WidgetServerProps } from 'payload';

/**
 * The open emergency alerts. Whoever may not read them gets no card, also when a dashboard they
 * once arranged names it: a zero would read as «no alert is open».
 */
export default function EmergencyWidget({ req }: WidgetServerProps): React.ReactElement | null {
  if (!hasAccessToThis({ req, requiredRoles: EMERGENCY_READER_ROLES })) return null;
  return <EmergencyCounter />;
}
