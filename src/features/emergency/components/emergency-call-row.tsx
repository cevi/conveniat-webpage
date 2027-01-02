'use client';

import { SetOfflineDataAge } from '@/components/offline-banner';
import { Card } from '@/components/ui/card';
import { listRowClassName } from '@/components/ui/list-row';
import { BUILT_IN_EMERGENCY_PHONE_NUMBER } from '@/config/emergency-phone-number';
import { CallCircle, EmergencyRowBody } from '@/features/emergency/components/emergency-row';
import {
  callText,
  emergencyCallText,
  operationsCentreText,
} from '@/features/emergency/emergency-texts';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import type React from 'react';

/** Dials the Einsatzzentrale, or 112 where its number is not known. */
export const EmergencyCallRow: React.FC<{
  operationsCentreNumber: string | undefined;
  locale: Locale;
}> = ({ operationsCentreNumber, locale }) => {
  const number = operationsCentreNumber ?? '112';
  const name = (operationsCentreNumber === undefined ? emergencyCallText : operationsCentreText)[
    locale
  ];
  return (
    <Card>
      {/* the whole row dials, so a shaking thumb hits it */}
      <a
        href={phoneNumberToTelHref(number)}
        aria-label={`${name}, ${number}: ${callText[locale]}`}
        className={cn(listRowClassName(), 'min-h-[62px] px-3.5')}
      >
        <EmergencyRowBody icon={Phone} tone="danger" title={name} sub={number} />
        <CallCircle tone="danger" />
      </a>
    </Card>
  );
};

/** The same row with the number this phone loaded last, or the one of the build, for a page that has nothing else to show. */
export const SavedEmergencyCallRow: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  // eslint-disable-next-line unicorn/no-useless-undefined
  const { data, dataUpdatedAt } = useQuery(trpc.emergency.getAlertSettings.queryOptions(undefined));
  return (
    <>
      <SetOfflineDataAge fetchedAt={[dataUpdatedAt]} locale={locale} />
      <EmergencyCallRow
        operationsCentreNumber={data?.emergencyPhoneNumber ?? BUILT_IN_EMERGENCY_PHONE_NUMBER}
        locale={locale}
      />
    </>
  );
};
