import type { LocaleCode } from '@/features/payload-cms/payload-cms/locales';
import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { PrismaClient } from '@/lib/prisma/client';
import type { ITXClientDenyList } from '@prisma/client/runtime/client';
import type { Metadata } from 'next';
import type { Config } from 'next-i18n-router/dist/types';
import type { CollectionConfig, Config as PayloadConfig } from 'payload';
import type React from 'react';

export enum Cookie {
  DESIGN_MODE = 'design-mode',
  HAS_LOGGED_IN = 'has-logged-in',
  ANALYTICS_CONSENT = 'conveniat-analytics-consent',
  LOCALE_COOKIE = 'next-locale',
  SKIP_PUSH_NOTIFICATION = 'skip-push-notification',
  HAS_SKIPPED_AUTH = 'has-skipped-auth',
  OFFLINE_CONTENT_HANDLED = 'skip-offline-content',
  FORM_UPLOADER = 'form-uploader',
}

export enum Header {
  DESIGN_MODE = 'x-design-mode',
  MIDDLEWARE_REWRITES = 'x-middleware-rewrite',
  /** Marks the pages the service worker downloads for offline use, which nobody opened. */
  OFFLINE_DOWNLOAD = 'x-offline-download',
}

interface I18nConfig extends Config {
  localeCookie: string;
}

export const i18nConfig: I18nConfig = {
  // Only the locales this deployment actually serves — see `enabledLocales`. The `Locale` type
  // below stays the full set, so localized content keeps a stable shape across deployments.
  locales: enabledLocales,
  defaultLocale: LOCALE.DE,
  localeCookie: Cookie.LOCALE_COOKIE,
  serverSetCookie: 'always',
};

export type Locale = LocaleCode;
export type StaticTranslationString = Record<Locale, string>;
export type NavigationMode = 'top-nav' | 'side-nav';

export interface SearchParameters {
  [key: string]: string | string[];
}

export interface LocalizedPageType {
  locale: Locale;
  searchParams?: Promise<SearchParameters>;
}

export type LocalizedCollectionPage = LocalizedPageType & {
  slugs: string[];
  renderInPreviewMode: boolean;
  /**
   * Set when a shared preview link unlocked the preview: the one document whose draft may be
   * shown. Undefined for an editor, who may open every draft.
   */
  previewDocumentId: string | undefined;
};

export type LocalizedCollectionComponent = React.FC<LocalizedCollectionPage> & {
  generateMetadata?: (parameters: {
    locale: Locale;
    slugs: string[] | undefined;
    isPreview?: boolean;
    previewDocumentId?: string | undefined;
  }) => Promise<Metadata>;
};

export interface RoutableCollectionConfig {
  urlPrefix: {
    [locale in Locale]: string;
  };
  /** The collection configuration that should be used to render the page. */
  payloadCollection: CollectionConfig;
}

export type RoutableCollectionConfigs = (CollectionConfig | RoutableCollectionConfig)[];

export type RoutableConfig = Omit<PayloadConfig, 'collections'> & {
  collections?: RoutableCollectionConfigs;
};

export type PrismaClientOrTransaction = Omit<PrismaClient, ITXClientDenyList>;

// Define the shape of the context value
export interface StarContextType {
  isStarred: (id: string) => boolean;
  toggleStar: (id: string) => void;
  starredEntries: Set<string>;
  syncStars: () => Promise<void>;
}
