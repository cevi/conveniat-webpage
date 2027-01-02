import { isRegionKey, type RegionKey } from '@/config/regions';
import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

/** Reads a comma-separated list of Cevi.DB group ids. */
const parseGroupIds = (value: string): number[] =>
  value
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

/** Reads a comma-separated list of `region:group id`; a region may name several groups. */
const parseRegionGroups = (value: string): { region: RegionKey; groupId: number }[] =>
  value.split(',').flatMap((entry) => {
    const [region = '', groupId = ''] = entry.trim().split(':');
    return isRegionKey(region) ? parseGroupIds(groupId).map((id) => ({ region, groupId: id })) : [];
  });

/** The groups of a role every deployment has to name. */
const groupIds = z.string().transform(parseGroupIds);

/** The groups of a role a deployment may leave out, which leaves the role without a holder. */
const optionalGroupIds = z.string().default('').transform(parseGroupIds);

export const environmentVariables = createEnv({
  /*
   * Server-side environment variables, not available on the client.
   * Will throw if you access these variables on the client.
   */
  server: {
    DATABASE_URI: z.url(),
    CHAT_DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    // Read by `src/cache-handlers`, which Next.js loads outside this module.
    CACHE_REDIS_URL: z.url().optional(),
    PAYLOAD_SECRET: z.string().min(5),
    APP_HOST_URL: z.url(),
    NODE_ENV: z.string().default('development'),
    NEXTAUTH_URL: z.url(),
    AUTH_TRUST_HOST: z.string().transform((value) => value === 'true'),
    NEXTAUTH_SECRET: z.string().min(5),
    JWT_SECRET: z.string().min(5),
    HITOBITO_BASE_URL: z.url(),
    HITOBITO_FORWARD_URL: z.url(),
    API_TOKEN: z.string().default(''),
    /**
     * The Cevi.DB layer the API token was made for, whose people it may all see. Required with an
     * API token: Cevi.DB shortens the list of any other group without saying so, and without this
     * the sync of the rights and of the Adressverwalter stops with an error.
     */
    CEVIDB_TOKEN_LAYER_ID: z
      .string()
      .regex(/^\d{0,6}$/)
      .default(''),
    // Destructive: resets every participant to `new` and overwrites their PDFs and
    // invoice numbers. Off unless a deployment opts in explicitly.
    BILLING_ALLOW_REGENERATE_ALL: z
      .string()
      .optional()
      .transform((value) => value === 'true'),
    BREVO_API_KEY: z.string().optional(),
    GOOGLE_TRANSLATE_API_KEY: z.string().optional(),
    // switches on the proofreading in the publish dialog
    GEMINI_API_KEY: z.string().optional(),
    FIREBASE_SERVICE_ACCOUNT_KEY_PATH: z.string().optional(),
    /**
     * The TURN relays voice calls fall back to when two phones cannot reach each other
     * directly, comma separated, e.g. `turn:turn.example.ch:3478?transport=udp`. Unset, calls
     * only connect directly. The secret is coturn's `static-auth-secret`, which signs the
     * short-lived credentials handed out per call.
     */
    CALL_TURN_URLS: z.string().optional(),
    CALL_TURN_SECRET: z.string().min(16).optional(),
    /**
     * The Einsatzleitsystem (ELS) the emergency alerts go to, e.g. `https://zentrale.example.ch`,
     * without `/api/v1`. HTTPS only, plain HTTP is taken for `localhost` alone. Checked where
     * it is used rather than here, so that a wrong value switches the sending off instead of
     * stopping the server. The sending itself is switched on in the admin panel, see
     * `elsWebhookEnabled` in `@/lib/feature-flags`.
     */
    ELS_WEBHOOK_URL: z.string().optional(),
    /** The bearer token the ELS handed over. A secret: never stored in Payload or logged. */
    ELS_WEBHOOK_TOKEN: z.string().optional(),

    // Access control: the Cevi.DB groups that hold each role, see `access-rules/roles.ts`
    CEVIDB_GROUP_FULL_ADMIN: groupIds,
    CEVIDB_GROUP_WEB_CORE_TEAM: groupIds,
    CEVIDB_GROUP_TRANSLATION_TEAM: groupIds,
    CEVIDB_GROUP_PROGRAM_TEAM: groupIds,

    /**
     * optional: Cevi.DB groups of the billing team, which opens the admin panel for the billing
     * and nothing else. Without it, nobody reaches the billing.
     */
    BILLING_ADMIN_GROUP_ID: optionalGroupIds,

    /** optional: without it, only full admins run the material depot */
    CEVIDB_GROUP_MATERIAL_TEAM: optionalGroupIds,

    /**
     * optional: Cevi.DB groups of the Lageverfolgungszentrum, which runs the forum all year and
     * reads the emergency alerts. Without it, only the full admins do.
     */
    CEVIDB_GROUP_LVZ: optionalGroupIds,

    /**
     * optional: Cevi.DB groups of the Helferpool, who plan the Schichteinsätze and the quota of
     * each Hof. Without it, only the full admins do.
     */
    CEVIDB_GROUP_HELPER_POOL: optionalGroupIds,

    /**
     * optional: the Cevi.DB group whose tree the camp functions are synced from, e.g. the
     * Projektleitung. Without it, nobody gets a function.
     */
    CEVIDB_FUNCTIONS_ROOT_GROUP_ID: z
      .string()
      .regex(/^\d{0,6}$/)
      .default(''),

    /**
     * optional: Cevi.DB groups whose members review the Hof dashboard, e.g. the Ressorts
     * Infrastruktur and Programm. Grants the dashboard only, not the admin panel.
     */
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: optionalGroupIds,

    /**
     * optional: the Cevi.DB group of the region managers of each region, who see on the Hof
     * dashboard where the Höfe of their region stand, e.g.
     * `region_bern:4801,region_basel:4802`. See `REGION_KEYS` for the names of the regions.
     */
    CEVIDB_GROUP_REGION_MANAGERS: z
      .string()
      .default('')
      // a typo would leave a region without its managers, and nobody would notice
      .refine(
        (value) =>
          value.trim() === '' ||
          value.split(',').every((entry) => {
            const [region, groupId] = entry.trim().split(':');
            return isRegionKey(region) && /^\d{1,6}$/.test(groupId ?? '');
          }),
        { error: 'Expected a comma-separated list of region:group id' },
      )
      .transform(parseRegionGroups),

    /**
     * optional: Cevi.DB groups of the Einsatzzentrale, who answer and close the alerts, plan the
     * emergency piket and are alerted while nobody is on it. Without it, only the full admins
     * answer and plan, and an alert with nobody on piket reaches nobody.
     */
    CEVIDB_GROUP_EMERGENCY_CENTER: optionalGroupIds,

    /**
     * optional: Cevi.DB groups of the Ressort Sicherheit, who write the emergency cards and
     * questions and read the alerts and the NFC wristbands. Without it, only full admins write them.
     */
    CEVIDB_GROUP_SAFETY_TEAM: optionalGroupIds,

    /**
     * optional: Cevi.DB groups of the Ressort International, who read and answer the concept pages
     * shared with them.
     */
    CEVIDB_GROUP_INTERNATIONAL_TEAM: optionalGroupIds,

    /**
     * optional: Cevi.DB groups of the Ressort Logistik, who read and answer the concept pages
     * shared with them.
     */
    CEVIDB_GROUP_LOGISTICS_TEAM: optionalGroupIds,

    CEVI_DB_CLIENT_ID: z.string().min(1),
    CEVI_DB_CLIENT_SECRET: z.string().min(1),
    /**
     * "Gültigkeit Refresh Token (Tage)" of this deployment's OAuth application in Cevi.DB, whose
     * own default is 7. A session lives as long, so never set it higher than Cevi.DB has it.
     */
    CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS: z.coerce.number().int().min(1).default(7),
    /**
     * How long admin mode lasts after the Cevi.DB login that started it, see
     * `src/features/next-auth/admin-mode`. Fractions are allowed, to try it out locally.
     */
    ADMIN_MODE_HOURS: z.coerce.number().positive().default(8),
    /** After how many minutes without a request admin mode ends. */
    ADMIN_MODE_IDLE_MINUTES: z.coerce.number().positive().default(60),
    S3_ACCESS_KEY_ID: z.string().min(5),
    S3_SECRET_ACCESS_KEY: z.string().min(5),
    S3_BUCKET_NAME: z.string().min(5),
    /**
     * Bucket for bill PDFs. Optional: unset means they stay in `S3_BUCKET_NAME`
     * alongside every other upload, which is where they are today. The bucket has to
     * exist before this is set — nothing creates it.
     */
    S3_BILL_PDF_BUCKET_NAME: z.string().min(3).optional(),
    /**
     * Bucket for the files handed in with forms, kept apart from the public uploads. Optional:
     * unset means they stay in `S3_BUCKET_NAME`. The bucket has to exist before this is set;
     * the next start moves the existing form files into it.
     */
    S3_FORM_FILE_BUCKET_NAME: z.string().min(3).optional(),
    // Holds the attachments of mails waiting in the outgoing queue, until they are sent.
    S3_MAIL_ATTACHMENT_BUCKET_NAME: z.string().min(3).optional(),
    S3_HOST: z.url(),
    S3_PUBLIC_HOST: z.url(),
    ENABLE_NODEMAILER: z.string().transform((value) => value === 'true'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    // How many queued mails (bills, reminders, reports) may leave per rolling hour. The
    // rest of the mail server's hourly limit stays free for mail somebody is waiting for,
    // like a form confirmation.
    BACKGROUND_EMAIL_HOURLY_LIMIT: z.coerce.number().int().min(1).default(50),
    /**
     * The GeoIP database that names the country, and with a city database the city, of a login.
     * The image ships DB-IP's IP to Country Lite (CC BY 4.0), fetched at build time. Without a
     * file at this path every login is from an unknown place.
     */
    GEOIP_DATABASE_PATH: z.string().default('/app/geoip/dbip-country-lite.mmdb'),
    VAPID_PRIVATE_KEY: z.string().min(5),
    FEATURE_ENABLE_APP_FEATURE: z.string().transform((value) => value === 'true'),
    FEATURE_ENABLE_WORKFLOWS: z
      .string()
      .transform((value) => value === 'true')
      .default(true),
    FEATURE_ENABLE_REGISTRATION_MANAGEMENT: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    FEATURE_ENABLE_PRESENCE_TRACKING: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    FEATURE_ENABLE_MATERIAL_MANAGEMENT: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    FEATURE_ENABLE_HOF_DASHBOARD: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    FEATURE_ENABLE_NFC_WRISTBANDS: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    /** the story for Leitende and the Challenges in the app, see `src/features/story` */
    FEATURE_ENABLE_STORY: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    /** the concept pages of the Ressorts at `/konzepte`, see `src/features/concepts` */
    FEATURE_ENABLE_CONCEPT_PAGES: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    /**
     * The key the write password of every NFC wristband is derived from. Required once the
     * wristbands are on, and fixed from the first band programmed: changing it locks every
     * programmed band against the app. Generate with `openssl rand -hex 32`.
     */
    NFC_TAG_SECRET: z.string().min(32).optional(),
    /**
     * Accepts bands without NXP's originality signature, like the cheap stickers used for
     * testing. Never on a deployment that hands out real bands.
     */
    NFC_ALLOW_UNSIGNED_TAGS: z
      .string()
      .transform((value) => value === 'true')
      .default(false),
    // the Besuchstag registration of conveniat27; konekta has no Besuchstag
    FEATURE_ENABLE_VISIT_DAY: z
      .string()
      .transform((value) => value === 'true')
      .default(false),

    /** the places of the camp map as a WMTS and a WMS for other maps, like map.geo.admin.ch */
    FEATURE_ENABLE_CAMP_MAP_WMTS: z
      .string()
      .transform((value) => value === 'true')
      .default(false),

    // Map Config
    CAMP_MAP_INITIAL_ZOOM: z.coerce.number(),
    CAMP_MAP_INITIAL_MAP_CENTER: z.string(),
    // degrees clockwise from north, so a long campsite can fill a portrait screen
    CAMP_MAP_INITIAL_BEARING: z.coerce.number().default(0),
    APP_SUPPORT_EMAIL: z.email(),
  },
  /*
   * Environment variables available on the client (and server).
   *
   * 💡 You'll get type errors if these are not prefixed with NEXT_PUBLIC_.
   */
  client: {
    NEXT_PUBLIC_APP_HOST_URL: z.url(),
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string(),
    NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_HOST: z.url(),
    NEXT_PUBLIC_ENABLE_CON27_SHORT_URLS: z.boolean(),
    /**
     * Comma separated list of the locales this deployment serves, e.g. `de,fr`.
     *
     * Unset means "all locales" (conveniat27); the konekta deployment restricts it to German
     * and French. German is always kept, it is the default and fallback locale.
     *
     * This is a build time flag: it is inlined into the client bundle, because the language
     * switchers are client components. It is read in
     * `@/features/payload-cms/payload-cms/locales`, not through this module — that module has to
     * stay dependency free for the proxy (middleware) bundle.
     */
    NEXT_PUBLIC_ENABLED_LOCALES: z.string().optional(),
    NEXT_PUBLIC_DISABLE_SERWIST: z.boolean().default(false),
    NEXT_PUBLIC_HITOBITO_API_URL: z.url().optional(),
    /**
     * The deployment's app in the App Store and on Google Play, offered to a browser on the app
     * pages. A build time value, set per deployment; unset hides the store's button, and with
     * neither set the deployment offers no app at all (konekta).
     */
    NEXT_PUBLIC_APP_STORE_URL: z.url().optional(),
    NEXT_PUBLIC_PLAY_STORE_URL: z.url().optional(),
    /** Read through `@/config/emergency-phone-number`, which the service worker can import too. */
    NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER: z.string().optional(),
    /**
     * The website's menu: `top-nav` (conveniat27, and the default) or `side-nav` (konekta).
     *
     * A build time value, not a feature flag: the root layout draws it into the shell that
     * `next build` prerenders, and the build cannot read Redis. A runtime flag left that shell
     * with the build's default, so the first request to every page after a deploy showed the
     * other menu.
     */
    NEXT_PUBLIC_NAVIGATION_MODE: z.enum(['top-nav', 'side-nav']),
  },

  experimental__runtimeEnv: {
    NEXT_PUBLIC_APP_HOST_URL: process.env['NEXT_PUBLIC_APP_HOST_URL'],
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'],
    NEXT_PUBLIC_POSTHOG_KEY: process.env['NEXT_PUBLIC_POSTHOG_KEY'],
    NEXT_PUBLIC_POSTHOG_HOST: process.env['NEXT_PUBLIC_POSTHOG_HOST'],
    NEXT_PUBLIC_ENABLE_CON27_SHORT_URLS:
      process.env['NEXT_PUBLIC_ENABLE_CON27_SHORT_URLS'] === 'true',
    NEXT_PUBLIC_ENABLED_LOCALES: process.env['NEXT_PUBLIC_ENABLED_LOCALES'],
    NEXT_PUBLIC_DISABLE_SERWIST: process.env['NEXT_PUBLIC_DISABLE_SERWIST'] === 'true',
    NEXT_PUBLIC_HITOBITO_API_URL: process.env['NEXT_PUBLIC_HITOBITO_API_URL'],
    NEXT_PUBLIC_APP_STORE_URL: process.env['NEXT_PUBLIC_APP_STORE_URL'],
    NEXT_PUBLIC_PLAY_STORE_URL: process.env['NEXT_PUBLIC_PLAY_STORE_URL'],
    NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER: process.env['NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER'],
    // compared here, not defaulted by the schema: the production build skips validation
    NEXT_PUBLIC_NAVIGATION_MODE:
      process.env['NEXT_PUBLIC_NAVIGATION_MODE'] === 'side-nav' ? 'side-nav' : 'top-nav',
  },

  /**
   * By default, this library will feed the environment variables directly to
   * the Zod validator.
   *
   * This means that if you have an empty string for a value that is supposed
   * to be a number (e.g. `PORT=` in a ".env" file), Zod will incorrectly flag
   * it as a type mismatch violation. Additionally, if you have an empty string
   * for a value that is supposed to be a string with a default value (e.g.
   * `DOMAIN=` in an ".env" file), the default value will never be applied.
   *
   * In order to solve these issues, we recommend that all new projects
   * explicitly specify this option as true.
   */
  emptyStringAsUndefined: true,

  // we don't want to validate the env variables during a production build
  // env variables for production are not available during the build time
  skipValidation:
    process.env['BUILD_TARGET'] === 'production' || process.env['CHECK_ENV_VARIABLES'] === 'false',
});
