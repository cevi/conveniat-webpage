'use client';

import { useAuthStatus } from '@/hooks/use-auth-status';
import { writePreference } from '@/lib/preferences';
import type React from 'react';
import { useEffect } from 'react';

/** Keeps in mind that somebody is logged in on this device, see the preference `has-logged-in`. */
export const RememberLogin: React.FC = () => {
  const isLoggedIn = useAuthStatus() === 'authenticated';

  useEffect(() => {
    if (isLoggedIn) writePreference('has-logged-in', true);
  }, [isLoggedIn]);

  return <></>;
};
