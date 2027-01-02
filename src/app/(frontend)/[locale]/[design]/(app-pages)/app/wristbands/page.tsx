import { WristbandsView } from '@/features/wristbands/components/wristbands-view';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { Locale } from '@/types/types';
import type { Metadata } from 'next';
import type React from 'react';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  return { title: APP_SCREEN_NAMES.wristbands[locale] };
};

const WristbandsPage: React.FC = () => <WristbandsView />;

export default WristbandsPage;
