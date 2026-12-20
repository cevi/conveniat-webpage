import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import type React from 'react';

interface OnboardingLayoutProperties {
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const OnboardingLayout: React.FC<OnboardingLayoutProperties> = ({ children, footer }) => {
  return (
    <div className="flex w-full max-w-sm flex-col items-center">
      {/* Card Section */}
      <div className="border-line flex min-h-[300px] w-full flex-col items-center justify-center rounded-[14px] border bg-white p-8 text-center">
        <CenteredConveniatLogo />
        {children}
      </div>

      {/* Footer Section (Skip Button) - Outside Card */}
      {footer && <div className="mt-6">{footer}</div>}
    </div>
  );
};
