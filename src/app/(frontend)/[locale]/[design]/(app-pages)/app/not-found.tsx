import { NotFound } from '@/app/(frontend)/(not-found)/not-found';
import { getRouteLocale } from '@/utils/get-route-locale';
import type React from 'react';

/**
 * A page of the app that calls `notFound()` stays inside the app, with the way back to Home. An
 * old link is often the first address a visitor opens, before any cookie names their language.
 */
const AppNotFound: React.FC = () => <NotFound locale={getRouteLocale()} />;

export default AppNotFound;
