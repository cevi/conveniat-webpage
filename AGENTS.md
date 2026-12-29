# conveniat27

conveniat27 is the website and the app of the conveniat27 camp. One Next.js 16 App Router
deployment serves the public site, the installed PWA, and the Payload CMS admin panel that editors
use to write the content. The same codebase ships a second time as konekta, built from `main` and
dispatched to `cevi/konekta-webpage` by `.github/workflows/konekta-build.yml`, with fewer locales
and a different set of feature flags.

<!-- Cyrill: the section below is my draft of your voice, written from what you have actually
enforced in this repo. Rewrite it in your own words or delete it. Claude Code strips block-level
HTML comments before loading this file, so this note costs no context. -->

## A note from the maintainer

I would rather read a small diff that fixes the cause than a large one that routes around it. If a
bug needs a workaround in three call sites, you have not found it yet.

Do not add an abstraction for a second case that has not arrived. Do not keep complexity because it
is already there. When a CMS-shaped question comes up and the answer changes the data model, ask me
instead of guessing, because editors live with that decision for years and a migration is expensive.

Logging and tracing are part of the product here, not decoration. I have spent real evenings reading
Loki because someone logged at the wrong level.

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

## Glossary

- **you** is the agent reading this file.
- **editor** is a person writing content at `/admin`. They cannot deploy. They inherit whatever you
  make brittle in the CMS.
- **user** is a camp participant on a phone, often with no signal.
- **deployment** is one built instance, either conveniat27 with all locales or konekta with German
  and French.
- **feature** is a module under `src/features/`.
- **block** is a Payload block, a content unit an editor places on a page, paired with a React
  converter.
- **the stack** is the local Docker Compose environment. Mongo, Postgres, Redis, SeaweedFS, a fake OAuth
  server, and Grafana with Loki, Tempo and Prometheus.

### Camp terms

These are the words conveniat27 uses with its people. Use them in every user-facing German string,
in the CMS labels and in the examples you give, and prefer them over the Cevi.DB role names: an
editor reads "AVP", not "Adressverwalter". Examples name real Höfe, like "Cevi Uster" or "Züri 11",
not invented ones like "Hof Süd".

The member database is **Cevi.DB**, written exactly like that, in every label, help text, button and
message a user or an editor reads. Never "Hitobito", "CeviDB" or "Cevi DB" there. Hitobito is the
software Cevi.DB runs on; keep that name in code, identifiers, logs, spans and comments.

## What has to keep working

Offline. The service worker, the precached shell and the persisted query cache are features, and
`e2e/offline-*.spec.ts` exists because they keep breaking.

Editor control. Pages come from Payload. A change that renders correctly but drops a CMS field is
still wrong.

Three locales. Every string an editor does not own is a `StaticTranslationString` with `de`, `fr`
and `en`. German is the fallback and the prefix-less locale, so a deployment without it cannot
serve a page. See `src/features/payload-cms/payload-cms/locales.ts`.

Two deployments from one tree. Put deployment differences behind a feature flag or an env value,
never behind a hostname check inside a component.

Usable logs. Server code logs through a logger at a level that matches how often the line fires.

## Ways to break things

**Confusing the host and container dependency trees.** A named Docker volume mounts over
`node_modules` inside the `payload` container, so the host tree and the container tree are separate
installs. Installing on the host changes nothing the container runs, and every worktree using the
default Compose project name shares that one volume. When the container is up, run package manager
commands in it with `docker compose exec payload pnpm ...`, which does not depend on the generated
container name.

**Regenerating Payload artifacts in the wrong environment.** CI hashes
`src/features/payload-cms/payload-types.ts` and `src/app/(payload)/admin/importMap.js`, regenerates
both, and fails on any difference. Generate them with the same feature flags and enabled locales CI
uses, and commit the result with your change.

**Pointing destructive commands at a remote database.** `pnpm db:seed` resets, and it is local
only. The `db:tunnel-*` scripts open real databases, so read through them and nothing else unless
I asked for exactly that.

**Force pushing.** Your feature branches are yours. Coordinate on `dev`. Never on `main`, which is
protected anyway.

**Widening an import boundary to silence ESLint.** A failing `import/no-restricted-paths` means the
code is in the wrong place. Move the shared part. Do not add an exception.

**Leaving a Payload access operation undeclared.** Payload fills in whatever you omit with
`Boolean(user)`, and a user here is every camp participant who has logged in through Cevi.DB, not
an editor. An omitted `create` is a collection any participant can write over the REST API, and it
reads as an intentional blank in the config. Declare all four.

## Environment

Use pnpm. Never npm, yarn or bun. Node 24.

Two TypeScript versions are installed. `tsc`, and with it `pnpm typecheck`, is TypeScript 7, from the
package `@typescript/native`. The package `typescript` is TypeScript 6, because ESLint needs its
JavaScript API. `pnpm build` runs `pnpm typecheck` first and turns off the type check of `next build`,
so never build with `next build` alone.

Non-interactive shells do not load NVM, so prepend the Node binary directory before running package
manager or git commands:

```bash
export PATH="$HOME/.nvm/versions/node/v24.11.1/bin:$PATH"
```

`pnpm dev` starts the Compose dependencies and runs Next.js on the host. `docker compose --profile
dev up` runs Payload in a container instead, on port 3000, with Prisma Studio on 51212 and metrics
on 9464. The service worker is off in normal development, so exercise it with `docker compose
--profile service-worker up --watch --build`.

Local configuration comes from `.env`, starting from `.env.example`. The Redis and filesystem cache
handler is disabled in development, where Next.js uses its in-memory cache.

Stop only what you started, and only by a process id you captured yourself.

## Verifying

A fresh clone or worktree lacks the gitignored Prisma client, `src/build.ts` and `.env`, and
`typecheck` fails on dozens of missing modules without them. Run `pnpm setup:worktree` first, and
again after a rebase that changed `prisma/schema`. T3 Code runs it when it creates a worktree.

Run the local checks before you call a task done or write a commit:

```bash
pnpm verify
```

It runs `prettier:changed`, `typecheck`, `lint:changed` and `test:changed`, in that order. Do not skip
it and do not substitute a narrower check for it. The `:changed` scripts look only at the files that
differ from `origin/dev` and, for the tests, at every suite that imports one of them. They check
everything when a config, the lockfile or the Prisma schema changed. CI always checks the whole
project.

When you change a type or a signature that many files use, run `pnpm lint:check` as well, because the
lint error can land in a file you did not touch.

Only one worktree verifies at a time. When `pnpm verify` prints that it is waiting, another worktree
holds the lock: let it wait, with a timeout long enough for both runs.

Format with `pnpm prettier`, never `npx prettier` or a global binary.

Jest covers unit and integration tests. Playwright lives behind `pnpm test:e2e` and is not part of
`verify`, so run it yourself when you touch caching, the service worker, or offline behaviour.

If `pnpm test` fails in files you never opened, check for stale agent worktrees. `jest.config.ts`
ignores `worktrees/` and `.claude/` for that reason.

Test behaviour someone can observe. A test that restates the implementation earns nothing.

## Every surface a change touches

Most defects here are correct on the one path someone tried. Walk this list and say which entries
applied.

**Locales.** All three, in the same commit. A page or layout that receives `locale` uses it.
Server components under `[locale]/[design]` otherwise read it from the URL with
`getRouteLocale()`. tRPC, Route Handlers and the other root layouts, which root params do not
reach, use `getLocaleFromCookies()`. Client components use `useCurrentLocale(i18nConfig)` from
`@/hooks/use-current-locale`.

**Both deployments.** konekta serves German and French with its own flags. A change gated on
nothing ships to both.

**The CMS round trip.** Two artifacts with two different triggers. Any schema change to a
collection, global, block or field needs `pnpm generate:types`. Any change to a referenced admin
component needs `pnpm generate:importmap`, or the admin panel cannot resolve it. Run both when you
are unsure, and commit the result. A changed block field also needs a restart of the running Payload
process. Until it restarts, Payload strips the new field from the data the renderer receives, which
looks exactly like a rendering bug and wastes an hour.

**Our patches of Payload.** `patches/` changes three Payload packages. After every change to the
CMS, a new Payload version as much as a collection, global, block, field or plugin option, check
that each patch still does its job, and say in the pull request what you checked. pnpm stops the
install when a patch no longer applies, but not when it applies and Payload now works around it.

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

**Draft and preview.** Preview bypasses `'use cache'` through the `?preview=true` and
`?preview-token=...` parameters. We do not use `draftMode()`, because its cookie would disable
caching across the admin panel. Drafts also skip field validation, so the renderer sees values the
CMS would have rejected. Handle missing and malformed input.

**Caching.** Page data flows through `'use cache'` helpers and the custom cache handler, with
`cacheComponents: true` in `next.config.ts`. Adding a request-bound read inside a cached path
changes what can be cached. Say so when you do it.
`'use cache: remote'` gains nothing here: it uses the same Redis handler as `'use cache'`. On
Next.js 16.5 we measured entries being reused across deployments, although its docs say they are
not, but never by a function that imports `payload` or `@/config/environment-variables`, and that
is every CMS helper.

**The client cache.** Browsers restore yesterday's persisted TanStack query blob from IndexedDB
after your deploy. Read new fields defensively or you crash returning users.

**Reverse states.** If you added a way in, add the way out and the way to see it.

**Server against browser.** Server code uses the logger. Browser and service worker code keeps
`console.*` and cannot read `process.env`, because the Serwist build inlines nothing.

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

`eslint.config.mjs` enforces the direction with `import/no-restricted-paths`. `src/app` imports from
`src/features`, and both import from the shared directories. Nothing goes the other way. Features do
not import each other, with `payload-cms`, `next-auth` and `billing-core` open to everyone.
`billing-core` is what the camp bills and the Besuchstag bills share: the QR reference, the
payment ledger and the bank import. It imports no feature but `payload-cms`. The Cevi.DB client lives
in `src/lib/hitobito`, so every feature reaches it without an exception.

## Conventions

camelCase for variables and functions, PascalCase for components and interfaces, UPPER_SNAKE_CASE
for constants. JSDoc on exported functions and classes. ES modules and `fetch`, never `require`.

TypeScript is strict. Annotate parameters and return types. Reach for `unknown` and narrow it rather
than `any`. Import React as a type with `import type React from 'react'`.

Server code never calls `console.log`, `info`, `debug` or `trace`, and ESLint blocks it. Use
`req.payload.logger` when a Payload request is in scope, otherwise `createLogger(name)` from
`@/utils/server-logger`. Anything firing per request, per render or per cache write is `debug`.
Logs carry IDs, never names, addresses or message content. Each ID is a field of its own, like
`'outgoing_email.id'`, and the message is a fixed text.
`console.error` is not a way to make a debug line reach Loki. Three of them once produced 82% of a
day's error volume and made the error rate meaningless.

Metrics go through `@/lib/telemetry/metrics`: `defineCounter`, `defineUpDownCounter`,
`defineHistogram` and `defineObservableGauges`, never `metrics.getMeter()`, which ESLint blocks.
The JS metrics API has no proxy for a provider that is not registered yet, so a meter taken
before `sdk.start()` records nothing for the life of the process, and the helper binds on first
use instead. The name is the one Prometheus scrapes, because the dashboards and alerts query it:
a counter ends in `_total`, a histogram in `_seconds` or `_bytes`, and the unit follows from that.
Every histogram names its buckets for what it measures. Attribute values come from small fixed
sets, typed as a union of literals: an id, a path or an error message is a series per value. A
renamed metric or label breaks a panel in `cevi/cevi-tools-infrastructure` without an error, so
change the dashboard in the same breath.

ESLint cannot tell a client file from a server one, so `no-console` covers all of `src`, and the
browser files that need `console` are listed by name in `eslint.config.mjs`. Add a browser file
there when it needs one. A server file on that list is the same mistake as widening an import
boundary.

No hardcoded user-facing strings. Declare a `StaticTranslationString` and index it by locale. Both
that type and `i18nConfig` come from `@/types/types`.

A router never sends a sentence. When it refuses a call the user should hear about, it throws a
reason with its parameters, through the thrower its feature builds with `createErrorThrower` from
`@/trpc/error-formatter`. The texts sit in the feature's `error-texts.ts`, which the routers and the
components share, and the browser translates the reason with `userErrorMessage(error, locale,
texts)` from `@/utils/user-error-message`. The server knows the locale only from a cookie, and the
page may be in another one. Anything thrown without a reason reaches the user as the fallback, so
an English message never does. Branch on the reason, never on the message.

A refusal a legitimate client can trigger gets a reason, and that includes the offline outbox
replaying a send and a stale persisted cache, not only what the current UI offers. A refusal of a
call our own client never makes, like an image or a message of another chat, is
`invariantError(code, message)` from the same file, thrown from a rate-limited procedure: no text
to translate, and the tRPC route logs it at `warn`, because a hit is a client bug or someone
probing. A bare `TRPCError` predates this
split; when you touch one, decide which of the two it is.

Style with Tailwind and combine classes with `cn()` from `@/utils/tailwindcss-override`. No template literals for
class names. Icons come from `lucide-react` and nowhere else.

Components are Server Components until they need state, effects or browser APIs. Keep effect logic
in a named hook instead of inlining `useEffect` in a component.

Declare access on a collection or global for every operation — `read`, `create`, `update` and
`delete`, or `read` and `update` on a global. There is no safe default to fall back on, see above.
Write `() => false` where nothing but the local API should write, and `() => true` where the answer
really is everybody.

Say who with a named rule from `access-rules/roles.ts`, not an inline group check: `isFullAdmin`,
`hasAdminOrWebAccess`, `hasEditorialAccess` for admin, web core team and translation team,
`isEditor` for those three and the program team, `canAccessBilling` for the billing team.
`hasAccessToThisHelper({ requiredRoles })` is for a combination that has no name yet; the second
time you write the same list, name it in `roles.ts` instead. A rule may return a `Where` to narrow
to single documents, which is how `ProgramTeamAccessForGenericPage` lets the program team reach
the pages it was named on.

`admin.hidden` is not access control. It keeps an entry out of the sidebar and nothing more, so give
the entry a real rule as well and keep the two saying the same thing.

A browser upload goes straight to the bucket through `createPresignedUploadUrl` from
`@/lib/presigned-urls`, with an `UploadPolicy` naming the allowed types and the largest size. It
signs the type and the size into the URL and picks the object name. ESLint keeps the presigner out
of every other file; a failing `no-restricted-imports` there means the upload needs a policy, not
an exception. Check the object again once it is uploaded, and delete it when you refuse it.

Client components fetch and mutate through tRPC. Do not add new Server Actions. This is about
data flowing to and from the client: server components still read Payload directly, which is what
keeps preview, drafts and content resolution working. The eight files that already use `'use server'`
stay as they are, and Payload admin components are a standing exception where tRPC is not
reachable. Name queries `getThing` and `getThingList`, mutations `createThing`, `updateThing`
and `deleteThing`, and anything else after what it does, like `archiveChat`.

## Git and pull requests

Branch from `dev`. `dev` is protected too, so everything reaching it goes through a pull request
with `eslint`, `typecheck` and the test suite green — no size of change is small enough to push
straight to it. `typecheck` is Prettier, the Payload artifact check and `tsc` in one job.
`main` is protected the same way, and releases merge `dev` into `main` without squashing.

Write conventional commit titles in plain language, like `fix(chat): unread badge clears on
reopen`.

Never open a pull request unless I asked for one. One concern per pull request. If the description
says "also", split it.

Request a second Greptile review of a pull request only when a human explicitly tells you to.
Pushing fixes for the findings of the first one is not a reason to ask for another.

## Taste

Write the smallest change that makes the behaviour obvious. Complexity belongs in the Payload
converters, the cache handler and the tRPC boundary. Feature code and components stay boring.

Comments say why, and they move when the code moves.

Users run this on cheap phones over camp wifi. Weigh every dependency, animation and round trip
against that.

If a rule here fights the task in front of you, say so and ask. Do not break it quietly.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
