import { isNewerBuildServing, rolloutRefusalText } from '@/lib/newest-build';
import { defineCounter } from '@/lib/telemetry/metrics';
import type { ProxyModule } from '@/proxy/types';
import { createLogger } from '@/utils/server-logger';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const logger = createLogger('proxy:outdated-build-write');

/** Set by nginx on the requests it can send to another replica, see nginx/nginx.conf. */
const CAN_HAND_OVER_HEADER = 'x-can-hand-over';

/** The location in nginx/nginx.conf that sends the request to the other replicas. */
const NEWEST_BUILD_LOCATION = '@newest_build';

/**
 * The refused request leaves no trace in Tempo, so this is the only place that shows how many
 * writes met a rollout.
 */
const handedOverCounter = defineCounter({
  scope: 'outdated-build-write',
  name: 'outdated_build_writes_refused_total',
  description: 'Writes a replica of the previous build refused, for nginx to replay on the newest',
});

/**
 * Whether `request` may change a CMS document over the API. tRPC stays out, because it carries the
 * chat and the emergency alerts, which must never be refused, and so does the login. A DELETE
 * stores no document, so it cannot lose a field.
 */
const isApiWrite = ({ method, nextUrl: { pathname } }: NextRequest): boolean =>
  (method === 'POST' || method === 'PATCH') &&
  pathname.startsWith('/api/') &&
  !pathname.startsWith('/api/trpc/') &&
  !pathname.startsWith('/api/auth/');

/**
 * Refuses a write to the API while a newer build serves requests, see {@link isNewerBuildServing}
 * for what it would delete. `X-Accel-Redirect` makes nginx send the same request to the newest
 * build, so the browser only sees this answer when no replica took the write. Its shape is the
 * one of Payload's errors, which the admin panel shows as a toast.
 */
export const outdatedBuildWriteProxy: ProxyModule = (next) => {
  return async (request, event, response) => {
    if (
      !request.headers.has(CAN_HAND_OVER_HEADER) ||
      !isApiWrite(request) ||
      !(await isNewerBuildServing())
    ) {
      return next(request, event, response);
    }

    logger.debug('Handing a write over to the newest build');
    handedOverCounter.add(1);
    return NextResponse.json(
      { errors: [{ message: rolloutRefusalText(request.cookies) }] },
      {
        status: 503,
        headers: { 'X-Accel-Redirect': NEWEST_BUILD_LOCATION, 'Retry-After': '60' },
      },
    );
  };
};
