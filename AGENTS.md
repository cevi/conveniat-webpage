# conveniat27

conveniat27 is the website and the app of the conveniat27 camp. One Next.js 16 App Router
deployment serves the public site, the installed PWA, and the Payload CMS admin panel that editors
use to write the content. The same codebase ships a second time as konekta, built from `main` and
dispatched to `cevi/konekta-webpage` by `.github/workflows/konekta-build.yml`, with fewer locales
and a different set of feature flags.

## A note from the maintainer

I would rather read a small diff that fixes the cause than a large one that routes around it. If a
bug needs a workaround in three call sites, you have not found it yet.

Do not add an abstraction for a second case that has not arrived. Do not keep complexity because it
is already there. Complexity belongs in the Payload converters, the cache handler and the tRPC
boundary; feature code and components stay boring.

When a CMS-shaped question comes up and the answer changes the data model, ask me instead of
guessing. Editors live with that decision for years and a migration is expensive.

Logging and tracing are part of the product. I have spent real evenings reading Loki because
someone logged at the wrong level.

Users run this on cheap phones over camp wifi, often with no signal. Weigh every dependency,
animation and round trip against that.

If a rule here fights the task in front of you, say so and ask. Do not break it quietly.

## Read before you start

These files hold the rules for one area each. Before you plan or write anything in an area, read
its file in full. This file does not repeat what is in them.

- **Camp words.** Before German text, a CMS label, or a camp term like Hof, AVP, LVZ or Kernteam:
  [camp-glossary.md](docs/agents/camp-glossary.md).
- **App screens.** Before you build or change a screen of the app or the website:
  [design-app.md](docs/agents/design-app.md).
- **Admin panel.** Before you build or change a page, panel or field component in `/admin`:
  [design-admin.md](docs/agents/design-admin.md).
- **Rights and audit log.** Before you touch a role, an access rule, `access-grants`, an MCP key or
  tool, the audit log, a billing export, or who sees what in a chat or the forum:
  [access-and-audit.md](docs/agents/access-and-audit.md).
- **Releases and `/konzepte`.** Before you prepare a release, or write a page, a screenshot or a GIF
  for a concept or an Anleitung: [concepts-and-releases.md](docs/agents/concepts-and-releases.md).
- **Native app.** Before you test the native app, the PWA on Android, or a bad network:
  [native-app-testing.md](docs/agents/native-app-testing.md).

## Words

- **Editor**: writes content at `/admin`, cannot deploy, and inherits whatever you make brittle.
- **User**: a camp participant on a phone. Everybody who logs in through Cevi.DB is one.
- **Deployment**: one built instance, conveniat27 with `de`, `fr` and `en`, or konekta with `de` and `fr`.
- **Feature**: a module under `src/features/`.
- **Block**: a Payload block an editor places on a page, paired with a React converter.
- **The stack**: the local Docker Compose environment.

Use the camp's words in every German text, CMS label and example, before the Cevi.DB role names: an
editor reads "AVP", not "Adressverwalter". Examples name real Höfe, like "Cevi Uster" or "Züri 11".

The member database is written **Cevi.DB** wherever a user or an editor reads it, never "Hitobito",
"CeviDB" or "Cevi DB". Hitobito is the software it runs on; keep that name in code, identifiers,
logs, spans and comments.

## Environment

Use pnpm, never npm, yarn or bun, and Node 24. Non-interactive shells do not load NVM:

```bash
export PATH="$HOME/.nvm/versions/node/v24.11.1/bin:$PATH"
```

- `pnpm setup:worktree` creates the gitignored Prisma client, `src/build.ts` and `.env`. Run it in a
  fresh clone or worktree, and after a rebase that changed `prisma/schema`. Without it `typecheck`
  fails on dozens of missing modules. T3 Code runs it when it creates a worktree.
- `pnpm dev` starts the Compose dependencies and runs Next.js on the host, without the service worker
  and with the in-memory cache of Next.js.
- `docker compose --profile dev up` runs Payload in a container on port 3000, with Prisma Studio on
  51212 and metrics on 9464.
- `docker compose --profile service-worker up --watch --build` runs the service worker.
- `pnpm build` runs `pnpm typecheck` first and turns off the type check of `next build`, so never
  build with `next build` alone.
- `tsc` is TypeScript 7, from `@typescript/native`. The package `typescript` is TypeScript 6, because
  ESLint needs its JavaScript API.
- Stop only what you started, and only by a process id you captured yourself.

**The host and the container have separate dependency trees.** A named volume mounts over
`node_modules` in the `payload` container, and every worktree with the default Compose project name
shares it. Installing on the host changes nothing the container runs. When the container is up, use
`docker compose exec payload pnpm ...`.

**`pnpm db:seed` resets the database** and is local only. The `db:tunnel-*` scripts open real
databases: read through them and nothing else, unless I asked for exactly that.

## Verifying

Run this before you call a task done or write a commit, and do not substitute a narrower check:

```bash
pnpm verify
```

It runs `prettier:changed`, `typecheck`, `lint:changed` and `test:changed` on what differs from
`origin/dev`, and on everything when a config, the lockfile or the Prisma schema changed. CI always
checks the whole project.

- When it prints that it is waiting, another worktree holds the lock. Let it wait, with a timeout
  long enough for both runs.
- When you change a type or a signature that many files use, run `pnpm lint:check` as well: the
  error can land in a file you did not touch.
- Playwright, `pnpm test:e2e`, is not part of it. Run it when you touch caching, the service worker
  or offline behaviour.
- Format with `pnpm prettier`, never `npx prettier` or a global binary.
- If tests fail in files you never opened, look for stale agent worktrees. `jest.config.ts` ignores
  `worktrees/` and `.claude/` for that reason.
- Test behaviour someone can observe. A test that restates the implementation earns nothing.

## Every surface a change touches

Most defects here are correct on the one path someone tried. Walk this list and say which entries
applied.

**Offline.** The service worker, the precached shell and the persisted query cache are features, and
`e2e/offline-*.spec.ts` exists because they keep breaking.

**The client cache.** Browsers restore yesterday's persisted TanStack query blob from IndexedDB
after your deploy. Read new fields defensively or you crash returning users.

**Locales.** Every string an editor does not own is a `StaticTranslationString` with `de`, `fr` and
`en`, all in the same commit, indexed by locale. The type and `i18nConfig` come from
`@/types/types`. German is the fallback and the prefix-less locale, see
`src/features/payload-cms/payload-cms/locales.ts`. Where the locale comes from:

- A page or layout that receives `locale` uses it.
- Other server components under `[locale]/[design]`: `getRouteLocale()`.
- tRPC, Route Handlers and the other root layouts, which root params do not reach:
  `getLocaleFromCookies()`.
- Client components: `useCurrentLocale(i18nConfig)` from `@/hooks/use-current-locale`.

**Both deployments.** A change gated on nothing ships to both. Put a difference behind a feature flag
or an env value, never behind a hostname check inside a component.

**The CMS round trip.** A change that renders correctly but drops a CMS field is still wrong.

- A changed collection, global, block or field needs `pnpm generate:types`, a changed reference to an
  admin component `pnpm generate:importmap`. Run both when you are unsure and commit the result. CI
  regenerates `payload-types.ts` and `importMap.js` and fails on any difference, so generate them
  with the feature flags and locales CI uses.
- A changed block field needs a restart of the running Payload process. Until then Payload strips the
  field from what the renderer receives, which looks exactly like a rendering bug.

**Our patches of Payload.** `patches/` changes three Payload packages. After every change to the CMS,
a new Payload version as much as a collection, global, block, field or plugin option, check that
each patch still does its job, and say in the pull request what you checked. pnpm stops the install
when a patch no longer applies, but not when it applies and Payload now works around it.

- `payload`: publishing one language pairs the rows of arrays and blocks by id, so every text stays
  on its row. `publish-one-locale.test.ts` runs the patched function. For a new kind of nested
  field, add a case there.
- `@payloadcms/plugin-mcp`: the schemas of the MCP tools are built once per config and language,
  because building them blocks the server. No test covers it. Call `/api/mcp` twice, the second
  answer is fast, and look at the schema of the tool you changed. A schema that depends on anything
  else of the request, like the person, must not be kept this way.
- `@payloadcms/next`: a list grouped by a select field shows the label of the option, not its
  value. No test covers it. Group such a list in the admin panel, in German and in French.

With a new version, compare the patched files with the new source, and drop a patch once Payload
has the fix itself.

**Draft and preview.** Preview bypasses `'use cache'` through `?preview=true` and
`?preview-token=...`. We do not use `draftMode()`, because its cookie would disable caching across
the admin panel. Drafts skip field validation, so the renderer has to handle missing and malformed
input.

**Caching.** Page data flows through `'use cache'` helpers and the custom cache handler, with
`cacheComponents: true`. A request-bound read inside a cached path changes what can be cached, so
say so when you add one. `'use cache: remote'` gains nothing: it uses the same Redis handler, and no
function that imports `payload` or `@/config/environment-variables`, which is every CMS helper, has
its entries reused across deployments.

**Reverse states.** If you added a way in, add the way out and the way to see it.

## Where code lives

```plaintext
src/
├── app/          # App Router: (frontend), (onboarding), (payload), api
├── features/     # domain modules: chat, billing, map, schedule, payload-cms, and others
├── components/   # shared UI, shadcn/ui and Headless UI
├── hooks/  lib/  types/  utils/  config/  context/  schemas/  trpc/
├── proxy.ts      # Next.js 16 renamed middleware.ts to proxy.ts
└── instrumentation.ts, tracing.ts
```

`src/app` imports from `src/features`, and both import from the shared directories. Nothing goes the
other way. Features do not import each other, except `payload-cms`, `next-auth` and `billing-core`,
which are open to everyone. `billing-core` is what the camp bills and the Besuchstag bills share,
and imports no feature but `payload-cms`. The Cevi.DB client lives in `src/lib/hitobito`.

A failing `import/no-restricted-paths` means the code is in the wrong place. Move the shared part.
Do not add an exception.

## Conventions

**TypeScript.** Strict. Annotate parameters and return types, and narrow `unknown` where you would
reach for `any`. `import type React from 'react'`. ES modules and `fetch`, never `require`.
camelCase, PascalCase for components and interfaces, UPPER_SNAKE_CASE for constants. JSDoc on
exported functions and classes. Comments say why, and they move when the code moves.

**Components.** Server Components until they need state, effects or browser APIs. Effect logic goes
in a named hook, not inline in a component. Style with Tailwind, combine classes with `cn()` from
`@/utils/tailwindcss-override`, no template literals. Icons come from `lucide-react` alone. The app
and the website use `src/components/ui` and the colour roles in `src/app/tailwind.config.ts`; `/admin`
uses `@payloadcms/ui` and Payload's theme variables.

**Data.** Client components fetch and mutate through tRPC; server components read Payload directly,
which keeps preview and drafts working. Add no new Server Actions. The files that already use
`'use server'` stay, and Payload admin components are an exception where tRPC is not reachable. Name
queries `getThing` and `getThingList`, mutations `createThing`, `updateThing` and `deleteThing`, and
anything else after what it does, like `archiveChat`.

**Errors.** A router never sends a sentence, and code branches on the reason, never on the message.

- A refusal a legitimate client can trigger throws a reason with its parameters. That includes the
  offline outbox replaying a send and a stale persisted cache. Throw it with the thrower the feature
  builds from `createErrorThrower` in `@/trpc/error-formatter`, put the texts in the feature's
  `error-texts.ts`, and translate in the browser with `userErrorMessage(error, locale, texts)` from
  `@/utils/user-error-message`. The server knows the locale only from a cookie, and the page may be
  in another one. Anything thrown without a reason reaches the user as the fallback.
- A refusal of a call our own client never makes, like a message of another chat, is
  `invariantError(code, message)` from the same file, thrown from a rate-limited procedure. The tRPC
  route logs it at `warn`, because a hit is a client bug or someone probing.
- A bare `TRPCError` predates this split. When you touch one, decide which of the two it is.

**Logs.** Server code uses `req.payload.logger` when a Payload request is in scope, otherwise
`createLogger(name)` from `@/utils/server-logger`. Anything per request, per render or per cache
write is `debug`. The message is a fixed text and each ID a field of its own, like
`'outgoing_email.id'`; names, addresses and message content never appear. `console.error` is not a
way to make a debug line reach Loki: three of them once produced 82% of a day's error volume.

Browser and service worker code keeps `console.*` and cannot read `process.env`, because the Serwist
build inlines nothing. ESLint cannot tell the two apart, so list a new browser file that needs
`console` by name in `eslint.config.mjs`, and never a server file.

**Metrics.** Use `defineCounter`, `defineUpDownCounter`, `defineHistogram` and
`defineObservableGauges` from `@/lib/telemetry/metrics`, never `metrics.getMeter()`: a meter taken
before `sdk.start()` records nothing for the life of the process. The name is the one Prometheus
scrapes: a counter ends in `_total`, a histogram in `_seconds` or `_bytes`. Every histogram names its
buckets. Attribute values are a union of literals; an id, a path or an error message is a series per
value. A renamed metric or label breaks a panel in `cevi/cevi-tools-infrastructure` without an
error, so change the dashboard in the same breath.

**Uploads.** A browser upload goes straight to the bucket through `createPresignedUploadUrl` from
`@/lib/presigned-urls`, with an `UploadPolicy` naming the allowed types and the largest size. A
failing `no-restricted-imports` there means the upload needs a policy, not an exception. Check the
object again once it is uploaded, and delete it when you refuse it.

**Access.** Declare every operation: `read`, `create`, `update` and `delete` on a collection, `read`
and `update` on a global. Payload fills in what you omit with `Boolean(user)`, which is every camp
participant, so an omitted `create` is a collection any of them can write over the REST API. Write
`() => false` where only the local API should write, and `() => true` where the answer really is
everybody.

- Say who with a named rule from `access-rules/roles.ts`, never a group id: `isFullAdmin`,
  `hasAdminOrWebAccess`, `hasEditorialAccess` for admin, web core team and translation team,
  `isEditor` for those three and the program team, `canAccessBilling` for the billing team.
  `hasAccessToThisHelper({ requiredRoles })` is for a combination without a name; the second time you
  write the same list, name it in `roles.ts`. A rule may return a `Where` to narrow to single
  documents, like `ProgramTeamAccessForGenericPage`.
- `admin.hidden` is not access control. It keeps an entry out of the sidebar and nothing more, so
  give the entry a real rule as well and keep the two saying the same thing.
- A private chat reaches somebody who is not a member of it through `openPrivateChat` alone.

## Git and pull requests

- Branch from `dev`. `dev` and `main` are protected: everything goes through a pull request with
  `eslint`, `typecheck` (Prettier, the Payload artifact check and `tsc`) and the tests green, however
  small. Releases merge `dev` into `main` without squashing. Force push your own feature branches
  only.
- Never open a pull request unless I asked for one. One concern per pull request. If the description
  says "also", split it.
- Write conventional commit titles in plain language, like `fix(chat): unread badge clears on
reopen`. The type decides the next version and the changelog. Never bump the version in
  `package.json` yourself.
- Request a second Greptile review only when a human explicitly tells you to. Pushing fixes for the
  findings of the first one is not a reason.
- A release pull request is ready to merge once its description says which `/konzepte` pages you
  checked and which wait as a draft, or that no page is affected.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
