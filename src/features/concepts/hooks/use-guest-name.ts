'use client';

import { MAX_GUEST_NAME_LENGTH } from '@/features/concepts/constants';
import { useSyncExternalStore } from 'react';

/** Who a guest says they are. It is kept in this browser and sent along with every entry. */
export interface GuestName {
  firstName: string;
  lastName: string;
  ceviName: string;
}

const STORAGE_KEY = 'concept-guest-name';
const listeners = new Set<() => void>();

let read: { raw: string | null; name: GuestName | undefined } = { raw: null, name: undefined };

const parse = (raw: string | null): GuestName | undefined => {
  try {
    const value = JSON.parse(raw ?? 'null') as Partial<Record<keyof GuestName, unknown>> | null;
    const part = (key: keyof GuestName): string => {
      const text = value?.[key];
      return typeof text === 'string' ? text.trim().slice(0, MAX_GUEST_NAME_LENGTH) : '';
    };
    const name = {
      firstName: part('firstName'),
      lastName: part('lastName'),
      ceviName: part('ceviName'),
    };
    return name.firstName === '' || name.lastName === '' ? undefined : name;
  } catch {
    return undefined;
  }
};

/** The name this browser knows, for a text that is sent outside of a component. */
export const readGuestName = (): GuestName | undefined => {
  let { raw } = read;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // without storage the name lives as long as the page
  }
  if (read.raw !== raw) read = { raw, name: parse(raw) };
  return read.name;
};

const noName = (): undefined => undefined;

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useGuestName = (): {
  name: GuestName | undefined;
  save: (name: GuestName) => void;
} => {
  const name = useSyncExternalStore(subscribe, readGuestName, noName);
  const save = (next: GuestName): void => {
    const raw = JSON.stringify(next);
    read = { raw, name: parse(raw) };
    try {
      localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // see `readGuestName`
    }
    for (const listener of listeners) listener();
  };
  return { name, save };
};
