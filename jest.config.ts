import type { Config } from 'jest';

const config: Config = {
  coverageDirectory: 'coverage',
  coverageProvider: 'v8',
  testEnvironment: 'node',

  // Jest's default cache sits in os.tmpdir(), one folder per checkout, and nothing removes it.
  // Inside node_modules it goes away with the worktree.
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // maplibre-gl 6 ships ESM only and its `exports` map has no `require` condition, which
    // Jest's CommonJS resolver needs. Point it at the ESM entry directly.
    '^maplibre-gl$': '<rootDir>/node_modules/maplibre-gl/dist/maplibre-gl.mjs',
  },

  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],

  transform: {
    '^.+\\.m?(t|j)sx?$': [
      '@swc/jest',
      {
        jsc: {
          transform: {
            react: {
              runtime: 'automatic',
            },
          },
        },
      },
    ],
  },

  // `fractional-indexing` (pulled in by @tanstack/db), `file-type` with the tokenizers it
  // reads files through, `superjson` with `copy-anything`, `thumbhash`, `serwist`, `@mapbox/vector-tile` with
  // `pbf`, and the Markdown parser of the concept pages (`mdast-util-from-markdown` with what it imports) ship untranspiled ESM, and so does `payload`
  transformIgnorePatterns: [
    String.raw`/node_modules/(?!(\.pnpm|@t3-oss|fractional-indexing|file-type|strtok3|token-types|uint8array-extras|@tokenizer|@borewit|superjson|copy-anything|thumbhash|serwist|@serwist|@mapbox|pbf|mdast-util-[^/]+|micromark[^/]*|unist-util-[^/]+|decode-named-character-reference|character-entities[^/]*|devlop|dequal|ccount|markdown-table|longest-streak|zwitch|escape-string-regexp|payload|@payloadcms|uuid)/)`,
  ],

  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/.next/',
    '<rootDir>/e2e/',
    '<rootDir>/worktrees/',
    // Agent worktrees live here. They are full checkouts, so without this a plain
    // `pnpm test` runs every stale copy of the suite - playwright specs included -
    // and reports failures that belong to code the working tree does not contain.
    '<rootDir>/.claude/',
  ],
};

export default config;
