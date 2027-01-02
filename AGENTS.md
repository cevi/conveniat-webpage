# conveniat27

conveniat27 is the website and the app of the conveniat27 camp. One Next.js 16 App Router deployment
serves the public site, the installed PWA, and the Payload CMS admin panel that editors use to write
the content. The same codebase ships a second time as konekta, built from every release and
dispatched to `cevi/konekta-webpage` by `.github/workflows/konekta-build.yml`, in German and French
only and with a different set of feature flags.

## A note from the maintainer

I would rather read a small diff that fixes the cause than a large one that routes around it. If a
bug needs a workaround in three call sites, you have not found it yet.

Do not add an abstraction for a second case that has not arrived. Do not keep complexity because it
is already there. Complexity belongs in the Payload converters, the cache handler and the tRPC
boundary; feature code and components stay boring.

When a CMS-shaped question comes up and the answer changes the data model, ask me instead of
guessing. Editors live with that decision for years and a migration is expensive.

Logging and tracing are part of the product. I have spent real evenings reading Loki because someone
logged at the wrong level.

Users run this on cheap phones over camp wifi, often with no signal. Weigh every dependency,
animation and round trip against that.

If a rule here fights the task in front of you, say so and ask. Do not break it quietly.

## Read before you start

These files hold the rules for one area each. Before you plan or write anything in an area, read its
file in full. Where this file touches the same topic, it gives only the headline.

- **Camp words.** Before German text, a CMS label, or a camp term like Hof, AVP, LVZ or Kernteam:
  [camp-glossary.md](docs/agents/camp-glossary.md).
- **App UI.** Before you build or change any UI of the app, like a screen, a sheet, a form, a list or a
  component in `src/components/ui`: [design-app.md](docs/agents/design-app.md).
- **Admin panel.** Before you build or change anything an editor sees in `/admin`, like a page, a
  panel, a field, a list cell or an edit view: [design-admin.md](docs/agents/design-admin.md).
- **Rights and audit log.** Before you add a collection or a global, a field that holds personal data
  or a credential, or a billing endpoint, and before you touch a role, an access rule, a hook or a
  component that checks a role, an MCP key or tool, the audit log, whom someone may chat with, the
  piket schedule, or a procedure that handles chat messages or forum posts:
  [access-and-audit.md](docs/agents/access-and-audit.md).
- **Our patches.** Before you change a collection, global, block, field or plugin option, or the
  Payload or the Next.js version: [payload-patches.md](docs/agents/payload-patches.md).
- **Server code.** Before you add or change a tRPC procedure, show an error in a component, add or
  rename a metric, build a browser upload, or add, rename or remove an environment variable or a
  feature flag: [server-code.md](docs/agents/server-code.md).
- **Releases and `/konzepte`.** Before you prepare or merge a release, change a CI workflow or
  `src/features/concepts`, or write a page, a screenshot or a GIF for a concept or a guide:
  [concepts-and-releases.md](docs/agents/concepts-and-releases.md).
- **Production data.** Before you try anything out on a deployed instance, or write to production:
  [production-data.md](docs/agents/production-data.md).
- **Native app.** Before you test the native app, the PWA on Android, or a bad network:
  [native-app-testing.md](docs/agents/native-app-testing.md).

## Words

An editor writes content at `/admin`, cannot deploy, and inherits whatever you make brittle. A user
is a Leitende, a Helfende or a member of a Ressort on a phone, and everybody who logs in through
Cevi.DB is one. The Teilnehmende, the children of the camp, do not use the app: never name them as its
readers or writers.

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
  fails on dozens of missing modules.
- `pnpm dev` starts the Compose dependencies and runs Next.js on the host, without the service worker
  and with an in-memory cache. `docker compose --profile dev up` runs Payload in a container instead,
  `docker compose --profile service-worker up --watch --build` runs the service worker.
- `NEXT_PUBLIC_NAVIGATION_MODE` picks the menu: `top-nav`, the default, is what conveniat27 runs,
  `side-nav` is konekta's. Take every desktop screenshot, GIF and mockup of conveniat27 with
  `top-nav`. A wide, mostly empty panel on the left means the instance runs the wrong menu.
- Never build with `next build` alone: it skips the type check, `pnpm build` runs it first.
- `tsc` is TypeScript 7. The package `typescript` is version 6, because ESLint needs its API.
- Stop only what you started, and only by a process id you captured yourself.

**The host and the container have separate dependency trees.** A named volume, one per Compose
project, mounts over `node_modules` in the `payload` container. Installing on the host changes
nothing the container runs. When the container is up, use `docker compose exec payload pnpm ...`.

**`pnpm db:seed` resets the database** and is local only. It runs in the container of the main
checkout, whichever worktree you call it from. `pnpm db:push-dev` overwrites the remote dev
databases, and the `db:tunnel-*` scripts open real ones: read through a tunnel and nothing else,
unless I asked for exactly that. Payload stores in Mongo; the chats, the forum and the audit log are
in Postgres, through Prisma.

**Never test on production.** conveniat27.ch holds the real camp, and what you star, book, post or
move there reaches real people. Test on your local stack or on the test environment,
`conveniat27.cevi.tools`. Write to production only when I asked for exactly that change.

## Verifying

Run this once, when the work is finished, and again only if you changed something after it. Do not
substitute a narrower check:

```bash
pnpm verify
```

It runs `prettier:changed`, `typecheck`, `lint:changed` and `test:changed` on what differs from
`origin/dev`, and on everything when a config, the lockfile or the Prisma schema changed. CI always
checks the whole project.

- Before you call UI work done, open every screen and state you changed: at 390px with touch and at
  1240px, on a cold load, and as the role that uses it. List in your reply what you opened, and what
  you could not.
- Say a check passed only after you read its result, and commit finished work only when `pnpm verify`
  passed.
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

**Both deployments.** A change gated on nothing ships to both. Put a difference behind a feature
flag or an env value, never behind a hostname check inside a component. A new one of either needs a
decision for the page of the feature flags in `/admin`, and a secret is never shown there.

**The CMS round trip.** A change that renders correctly but drops a CMS field is still wrong.

- A changed collection, global, block or field needs `pnpm generate:types`, a changed reference to an
  admin component `pnpm generate:importmap`. Run both when you are unsure and commit the result. CI
  regenerates `payload-types.ts` and `importMap.js` without a `.env` and fails on any difference.
- A changed block field needs a restart of the running Payload process. Until then Payload strips the
  field from what the renderer receives, which looks exactly like a rendering bug.

**Our patches of Payload.** After a change to the CMS schema, a plugin option or the Payload
version, check each patch and say in the pull request what you checked.

**Draft and preview.** Preview bypasses `'use cache'` through `?preview=true` and
`?preview-token=...`. We do not use `draftMode()`, because its cookie would disable caching across
the admin panel. Drafts skip field validation, so the renderer has to handle missing and malformed
input.

**Caching.** Page data flows through `'use cache'` helpers and the custom cache handler, with
`cacheComponents: true`. A request-bound read inside a cached path changes what can be cached, so
say so when you add one. `'use cache: remote'` gains nothing, it uses the same Redis handler. On
Next.js 16.5 we measured entries being reused across deployments, although its docs say they are
not, but never by a function that imports `payload` or `@/config/environment-variables`, and that is
every CMS helper.

**Reverse states.** If you added a way in, add the way out and the way to see it.

## Where code lives

`src/app` imports from `src/features`, and both import from the shared directories. Nothing goes the
other way. Features do not import each other, except `payload-cms` and `billing-core`, which every
feature may import. `payload-cms` may import any feature, and the shared directories may import
`payload-cms` and `next-auth`. `billing-core` is what the camp bills and the Besuchstag bills share,
and imports no feature but `payload-cms`. The Cevi.DB client lives in `src/lib/hitobito`.
`src/proxy.ts` is what Next.js called `middleware.ts` before version 16.

A failing `import/no-restricted-paths` means the code is in the wrong place. Move the shared part.
Do not add an exception.

## Conventions

**Code.** ES modules, never `require`, and `fetch` for HTTP. UPPER_SNAKE_CASE for constants. JSDoc
on exported functions and classes. Comments say why, and they move when the code moves.

**Components.** Server Components until they need state, effects or browser APIs. Effect logic goes
in a named hook, not inline in a component. Style with Tailwind, combine classes with `cn()` from
`@/utils/tailwindcss-override`, no template literals. Icons come from `lucide-react` alone. The app
uses `src/components/ui` and the colour roles in `src/app/tailwind.config.ts`, the website shares
the components and follows the colours of the blocks around it, `/admin` uses `@payloadcms/ui` and
Payload's theme variables.

**Data.** Client components fetch and mutate through tRPC; server components read Payload directly,
which keeps preview and drafts working. Add no new Server Actions. The files that already use
`'use server'` stay, and Payload admin components are an exception where tRPC is not reachable. Name
queries `getThing` and `getThingList`, mutations `createThing`, `updateThing` and `deleteThing`, and
anything else after what it does, like `archiveChat`.

**Errors.** A router never sends a sentence, and a component never shows `error.message`.

**Logs.** Server code uses `req.payload.logger` when a Payload request is in scope, otherwise
`createLogger(name)` from `@/utils/server-logger`. Anything per request, per render or per cache
write is `debug`. The message is a fixed text and each ID a field of its own, like
`'outgoing_email.id'`; names, addresses and message content never appear. `console.error` is not a
way to make a debug line reach Loki: three of them once produced 82% of a day's error volume.

Browser and service worker code keeps `console.*`. ESLint cannot tell a browser file from a server
file, so list a new browser file that needs `console` by name in `eslint.config.mjs`, and never a
server file. Browser code reads env values through `@/config/environment-variables`. The service
worker must not import that module: its `process.env` holds only what `serwist.config.js` inlines,
`NEXT_PUBLIC_*` and `NODE_ENV`.

**Access.** Declare every operation: `read`, `create`, `update` and `delete` on a collection, `read`
and `update` on a global. Payload would open an omitted one to every logged-in participant.
`buildSecureConfig` closes that with defaults for website content, which are still too wide for
billing, personal or admin-only data. Write `() => false` where only the local API should write, and
`() => true` where the answer really is everybody.

- Say who with a named rule from `access-rules/roles.ts`, never a group id or a second list of
  groups.
- `admin.hidden` is not access control. It keeps an entry out of the sidebar and nothing more, so
  give the entry a real rule as well and keep the two saying the same thing.
- A private chat reaches somebody who is not a member of it through `openPrivateChat` alone.

## Git and pull requests

- Branch from `dev`. `dev` and `main` are protected: everything goes through a pull request with green
  checks, however small. Force push your own feature branches only.
- Never open a pull request unless I asked for one. One concern per pull request. If the description
  says "also", split it.
- Write conventional commit titles in plain language, like
  `fix(chat): unread badge clears on reopen`. The type decides the next
  version, so never bump it in `package.json` yourself.
- Request a second Greptile review only when a human explicitly tells you to, not because you pushed
  fixes for the first one.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
