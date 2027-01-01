import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintConfigPrettier from 'eslint-config-prettier';
import progress from 'eslint-plugin-file-progress';
import nodePlugin from 'eslint-plugin-n';
import noRelativeImportPaths from 'eslint-plugin-no-relative-import-paths';
import reactNamingConvention from 'eslint-plugin-react-naming-convention';
import eslintPluginUnicorn from 'eslint-plugin-unicorn';
import { defineConfig, globalIgnores } from 'eslint/config';
import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript-eslint';

const PRESIGNING_IMPORTS = [
  {
    name: '@aws-sdk/s3-request-presigner',
    message:
      'Sign through createPresignedUploadUrl or createPresignedDownloadUrl from @/lib/presigned-urls.',
  },
  {
    name: '@/lib/s3',
    importNames: ['s3ClientPublic'],
    message:
      'Only @/lib/presigned-urls signs for the browser. Use s3Client for server-side requests.',
  },
];

const METRICS_IMPORT = {
  name: '@opentelemetry/api',
  importNames: ['metrics'],
  message:
    'Define instruments through defineCounter, defineHistogram and the rest of @/lib/telemetry/metrics.',
};

const LOCALE_HOOK_IMPORT = {
  name: 'next-i18n-router/client',
  importNames: ['useCurrentLocale'],
  message: "Import useCurrentLocale from '@/hooks/use-current-locale' instead.",
};

const TOAST_IMPORT = {
  name: 'sonner',
  message:
    "Import toast from '@/components/ui/toast', the app's toasts in its own style; in the admin panel use toast from '@payloadcms/ui'.",
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const features_folder = [
  'next-auth',
  'chat',
  'map',
  'schedule',
  'onboarding',
  'service-worker',
  'emergency',
  'marketing',
  'payload-cms',
  'settings',
  'image-submission',
  'admin',
  'permissions',
  'push-notifications',
  'push-tracking',
  'auth',
  'billing',
  'billing-core',
  'native-push',
  'presence',
  'photo-contest',
  'material',
  'hof-dashboard',
  'visit-day',
  'wristbands',
  'story',
  'concepts',
];

const featuresDirectory = path.join(__dirname, 'src', 'features');
const featuresFiles = await fs.promises.readdir(featuresDirectory);
const stats = await Promise.all(
  featuresFiles.map((file) => fs.promises.stat(path.join(featuresDirectory, file))),
);
const featuresFolders = featuresFiles.filter((file, index) => stats[index].isDirectory());
const featuresFoldersSet = new Set(featuresFolders);
const featuresSet = new Set(features_folder);
const missingFeatures = [...featuresFoldersSet].filter((feature) => !featuresSet.has(feature));
if (missingFeatures.length > 0) {
  throw new Error(
    `Missing features in the features array: ${missingFeatures.join(', ')}.
    Consider adding them to the features_folder array in eslint.config.mjs!`,
  );
}

const config = defineConfig([
  // 1. Base Configs
  ...ts.configs.recommendedTypeChecked,

  {
    // A disable that no longer suppresses anything fails lint, so none outlive their rule. The
    // fix scripts in package.json leave directives alone (`--fix-type` without `directive`),
    // because removing one by hand is where its `-- reason` is kept as a plain comment.
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },

  ...nextVitals,
  ...nextTs,
  eslintPluginUnicorn.configs['flat/recommended'],
  progress.configs.recommended,

  // 2. Global Rule Overrides
  {
    rules: {
      'unicorn/prevent-abbreviations': [
        'error',
        {
          allowList: {
            params: true, // parameters
            ctx: true, // context in trpc
            args: true, // arguments
            props: true, // properties
            db: true, // database
            tx: true, // transaction
            val: true, // value
            env: true, // environment

            // Next.js functions
            generateStaticParams: true,
            dynamicParams: true,
          },
        },
      ],
      'unicorn/no-array-reduce': 'off',
      // Prisma, Payload, React and the web APIs give null its own meaning: in a Prisma filter
      // null matches SQL NULL, where undefined drops the filter. tsc decides where null belongs:
      // `strictNullChecks` and `exactOptionalPropertyTypes` reject `deletedAt: undefined` in a
      // Prisma filter. Payload's `Where` values are untyped, so `equals: null` there is the
      // reviewer's to check.
      'unicorn/no-null': 'off',

      // Other global rules
      'prefer-const': 'error',
      'no-shadow': 'error',
      'no-nested-ternary': 'error',
      semi: 'error',
      'no-control-regex': 'warn',
      'no-useless-escape': 'warn',
    },
  },

  // 3. Node.js specific rules
  {
    plugins: { n: nodePlugin },
    rules: { 'n/no-process-env': ['error'] },
    ignores: [
      'src/config/environment-variables.ts', // ignore the env extractor
      'next.config.ts', // ignore NextJS config
      'src/features/service-worker/**/*.ts', // ignore service worker
    ],
  },

  // 3b. Logging: prefer the shared logger over console.*
  //
  // `console.log`/`info`/`debug`/`trace` are not bridged into Loki (see
  // `src/utils/otel-console-bridge.ts`), so they are invisible in Grafana and
  // cannot be levelled per environment. Server code should use
  // `createLogger` from `@/utils/server-logger`, or `req.payload.logger` where a
  // Payload request is in scope. `warn`/`error` stay allowed: the console bridge
  // ships those as a safety net for failures nobody routed properly.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-console': ['error', { allow: ['warn', 'error'] }] },
    ignores: [
      // Permanent: no server logger exists in these contexts.
      'src/features/service-worker/**', // browser / service-worker context
      'src/components/service-worker/**', // browser / service-worker context
      'src/utils/service-worker-utils.ts', // browser context
      'src/scripts/**', // CLI scripts — stdout is the user interface
      'src/utils/startup-banner.ts', // prints a banner, not log records
      // Builds the OpenTelemetry pipeline the server logger writes into, so it cannot log through it.
      'src/tracing.ts',
      'src/instrumentation-node.ts',
      // Developer progress output; seedDatabase returns early unless NODE_ENV is development.
      'src/features/payload-cms/payload-cms/initialization/seeding/**',
      '**/__tests__/**',

      // Browser code: no server logger runs there, so it keeps console.*. A glob cannot tell a
      // client file from a server one, so each is listed by name. Add a browser file here when
      // it needs console; never a server file.
      'src/app/(onboarding)/entrypoint/page.tsx',
      'src/app/global-error.tsx',
      'src/features/chat/components/chat-view/message/index.tsx',
      'src/features/chat/hooks/use-archive-chat-mutation.ts',
      'src/features/chat/hooks/use-chats.ts',
      'src/features/chat/hooks/use-offline-queue-processor.ts',
      'src/features/chat/hooks/use-update-chat-mutation.ts',
      'src/features/emergency/components/emergency-component.tsx',
      'src/features/onboarding/hooks/use-onboarding.ts',
      'src/features/payload-cms/payload-cms/components/live-preview-restorer.tsx',
      'src/features/payload-cms/payload-cms/shared-fields/map-polygon/map-polygon-field.tsx',
      'src/hooks/use-native-push.ts',
      'src/lib/chat-sync.ts',
      'src/lib/posthog-client.ts',
      'src/utils/login-handler.ts',
      'src/utils/report-page-error.ts',
    ],
  },

  // 4. Consolidated TypeScript & React Custom Rules
  // These rules are applied *on top of* the Next.js defaults.

  // 3c. Presigned URLs: one module signs them all
  //
  // A URL signed by hand accepts any content type and any size, because the presigner signs
  // neither by default. `src/lib/presigned-urls.ts` binds an upload to a policy, so a new
  // upload goes through it instead of getting its own signing code.
  //
  // A meter taken from `metrics` before `sdk.start()` stays a no-op for the life of the process.
  // `src/lib/telemetry/metrics.ts` binds every instrument on first use instead; tests register
  // their own provider and keep the import.
  //
  // `next-i18n-router` reads the locale cookie in the browser and only the pathname on the
  // server, so its hook renders a prefix-less URL in two languages and hydration fails.
  // `@/hooks/use-current-locale` wraps it.
  //
  // One block per file set, each naming every restriction that applies there: a later
  // `no-restricted-imports` entry replaces an earlier one for the same file instead of adding
  // to it.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/lib/presigned-urls.ts',
      'src/hooks/use-current-locale.ts',
      'src/components/ui/toast.tsx',
      'src/lib/telemetry/metrics.ts',
      'src/**/__tests__/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...PRESIGNING_IMPORTS, LOCALE_HOOK_IMPORT, TOAST_IMPORT, METRICS_IMPORT] },
      ],
    },
  },
  {
    files: ['src/lib/telemetry/metrics.ts', 'src/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...PRESIGNING_IMPORTS, LOCALE_HOOK_IMPORT, TOAST_IMPORT] },
      ],
    },
  },
  {
    files: ['src/lib/presigned-urls.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [LOCALE_HOOK_IMPORT, TOAST_IMPORT, METRICS_IMPORT] },
      ],
    },
  },
  {
    files: ['src/hooks/use-current-locale.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...PRESIGNING_IMPORTS, TOAST_IMPORT, METRICS_IMPORT] },
      ],
    },
  },
  {
    // the one place the toast library is used
    files: ['src/components/ui/toast.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...PRESIGNING_IMPORTS, LOCALE_HOOK_IMPORT, METRICS_IMPORT] },
      ],
    },
  },

  // 3d. Payload queries say how many documents they want
  //
  // `payload.find` returns ten documents unless told otherwise, and nothing in the result looks
  // truncated. A query that needs every match sets `pagination: false`; one that needs a single
  // document or a page sets `limit`.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.property.name="find"] > ObjectExpression.arguments:has(> Property[key.name="collection"]):not(:has(> Property[key.name=/^(limit|pagination)$/]))',
          message:
            'payload.find returns only 10 documents by default. Set `pagination: false` to get every match, or an explicit `limit`.',
        },
      ],
    },
  },

  // typescript-eslint naming conventions
  {
    // we check typescript naming conventions only for typescript files
    files: ['**/*.{ts}', '**/*.{tsx}'],
    rules: { '@typescript-eslint/naming-convention': 'warn' },
  },

  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-naming-convention': reactNamingConvention,
      'no-relative-import-paths': noRelativeImportPaths,
    },
    // We no longer need languageOptions here, nextTs handles it.
    rules: {
      // react-naming-convention recommended rules
      'react-naming-convention/filename-extension': ['warn', 'as-needed'],
      'react-naming-convention/use-state': 'warn',

      // react-hooks (already in nextVitals, but explicit overrides are fine)
      'react-hooks/exhaustive-deps': 'error',
      'react-hooks/rules-of-hooks': 'error',

      // no-relative-import-paths
      'no-relative-import-paths/no-relative-import-paths': [
        'error',
        { allowSameFolder: false, rootDir: 'src', prefix: '@' },
      ],

      // All other custom TS/React rules
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/require-array-sort-compare': 'error',
      '@typescript-eslint/no-unused-vars': 'error',

      // stricter rules for type checking
      '@typescript-eslint/consistent-type-definitions': 'error',
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          disallowTypeAnnotations: false,
        },
      ],
      '@typescript-eslint/consistent-type-assertions': 'error',
      '@typescript-eslint/explicit-function-return-type': 'error',

      'react/no-unstable-nested-components': 'error',
      'react/destructuring-assignment': 'error',

      'react/jsx-boolean-value': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',

      '@typescript-eslint/no-unsafe-enum-comparison': 'error',
      '@typescript-eslint/prefer-promise-reject-errors': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/prefer-for-of': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'warn',
      '@typescript-eslint/prefer-optional-chain': 'error',
      '@typescript-eslint/restrict-plus-operands': [
        'error',
        {
          allowAny: false,
          allowBoolean: false,
          allowNullish: false,
          allowNumberAndString: false,
          allowRegExp: false,
        },
      ],
      '@typescript-eslint/restrict-template-expressions': 'error',
      '@typescript-eslint/strict-boolean-expressions': [
        'warn',
        {
          allowNumber: false,
          allowString: false,
        },
      ],
      '@typescript-eslint/use-unknown-in-catch-callback-variable': 'error',

      semi: 'error',
      'no-control-regex': 'warn',
      'no-useless-escape': 'warn',
      '@typescript-eslint/no-deprecated': 'warn',
      'unicorn/no-array-reduce': 'off',

      // import rules (from next/core-web-vitals)
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            // enforce unidirectional codebase:
            // payload-cms may import every feature. billing-core holds what the camp bills and
            // the Besuchstag bills share, the QR reference and the one payment ledger, so every
            // feature may import it; it imports no feature but payload-cms itself.
            ...features_folder
              .filter((feature) => feature !== 'payload-cms')
              .map((feature) => ({
                target: `./src/features/${feature}`,
                from: './src/features',
                except: [...new Set([`./${feature}`, './payload-cms', './billing-core'])],
                message: `Do not import from ${feature} directly, use the shared modules instead.`,
              })),

            // enforce unidirectional codebase:
            // e.g. src/app can import from src/features but not the other way around
            {
              target: './src/features',
              from: './src/app',
              message: 'Features should not import from app directory.',
            },

            // src/features and src/app can import from these shared modules but not the other way around
            {
              target: [
                './src/components',
                './src/hooks',
                './src/lib',
                './src/types',
                './src/utils',
              ],
              from: ['./src'],
              except: [
                './features/payload-cms', // payload-cms can be imported from anywhere
                './features/next-auth', // next-auth can be imported from anywhere
                './components',
                './hooks',
                './lib',
                './types',
                './utils',
                './config',
                './context',
                './trpc',
                './schemas',
              ],
            },
          ],
        },
      ],
    },
  },

  // 4b. Payload migrations keep the names Payload gives them
  //
  // `payload migrate:create` names a migration `YYYYMMDD_HHMMSS_name.ts`, records that name in
  // the database, and regenerates `index.ts` with relative imports, so neither can follow the
  // project style without breaking the next generated migration.
  {
    files: ['src/features/payload-cms/payload-cms/migrations/*.ts'],
    rules: { 'unicorn/filename-case': 'off' },
  },

  // 5. Prettier (Disables all conflicting formatting rules)
  eslintConfigPrettier,

  // 6. Global Ignores
  globalIgnores([
    // Default ignores from eslint-config-next
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',

    // Worktrees
    '*-worktree/**',
    '**/*-worktree/**',
    'worktrees/**',
    '**/worktrees/**',

    // this config file
    'eslint.config.mjs',

    // Custom project ignores
    '**/payload-types.ts',
    '**/(payload)/admin/*/not-found.tsx',
    '**/(payload)/admin/*/page.tsx',
    '**/(payload)/layout.tsx',
    'src/build.ts',
    'src/lib/prisma', // auto generated by prisma

    // js files
    'src/app/(payload)/admin/importMap.js',
    'src/features/payload-cms/payload-cms/migrations/index.ts', // generated by payload migrate:create
    'postcss.config.js',
    '**/*.cjs',

    // Worktrees
    '**/*-worktree/**',

    // code coverage
    'coverage/**',

    // observability tools
    'observability/**',

    // service worker
    'public/sw.js',
    'public/sw.js.map',
    'public/maplibre-gl-worker*.js',
    'public/heic-to-*.js',
    'serwist.config.js',

    // release script, installed apart from the app
    '.github/release-please/**',
  ]),
]);

export default config;
