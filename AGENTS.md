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

| Begriff                                    | Bedeutung                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **conveniat27**                            | Lagername, konsequent überall so geschrieben.                                                                                                                                                                                                                                                                                                                                                             |
| **Cevi.DB**                                | Die Mitgliederdatenbank des Cevi, genau so geschrieben. Läuft auf der Software Hitobito, was nur im Code vorkommt.                                                                                                                                                                                                                                                                                        |
| **Abteilung**                              | Eine lokale Cevi-Abteilung, z.B. Abteilung Uster, Abteilung St. Gallen. Je nach Region auch Ortsgruppe genannt; conveniat27 verwendet in seiner Kommunikation ausschliesslich Abteilung.                                                                                                                                                                                                                  |
| **der Cevi**                               | Gemeint ist der Verein, deshalb _der_ Cevi.                                                                                                                                                                                                                                                                                                                                                               |
| **Hof** (Höfe)                             | Kleinste organisatorische und räumliche Einheit von Abteilungen auf dem Platz, aus einer oder mehreren Cevi-Abteilungen.                                                                                                                                                                                                                                                                                  |
| **Quartier** (Quartiere)                   | Nächstgrössere Einheit aus mehreren Höfen. Das Gesamtlager hat 8 Quartiere à ca. 500 Personen; dort laufen alle Blöcke, die nicht auf Stufe Hof geplant und umgesetzt werden.                                                                                                                                                                                                                             |
| **Quartierverantwortliche (QV)**           | Verantwortliche Person eines Quartiers.                                                                                                                                                                                                                                                                                                                                                                   |
| **Gesamtlager**                            | Alle regulären Teilnehmenden und Leitenden, über alle Quartiere. Gemeinsame Aktivitäten wie Rollenspiele oder Stadtleben finden auf dieser Stufe statt.                                                                                                                                                                                                                                                   |
| **Abteilungsverantwortliche Person (AVP)** | Hof-Verantwortliche/r: jeder Hof hat eine/n sowie eine Stellvertretung, die den Kontakt zwischen Kernteam und Hof sicherstellen. In der Cevi.DB ist die AVP Adressverwalter/in der Gruppe des Hofs, was das Hof-Dashboard öffnet; nach der Anmeldung zum Hauptlager ist sie zudem Hauptleitung (`Event::Role::Leader`) des Hof-Lagers, so zeigt sie das Adressbuch an. Wer eines von beiden ist, ist AVP. |
| **Hof-J+S-Hauptleitung**                   | Jeder Hof ist ein eigenes J+S-Lager und wird von ihr geleitet. Idealerweise dieselbe Person wie die AVP.                                                                                                                                                                                                                                                                                                  |
| **Hofcoach**                               | J+S-Coach eines Hofs: prüft und nimmt das Hofprogramm ab und meldet dem Gesamtcoach, dass es den J+S-Standards entspricht.                                                                                                                                                                                                                                                                                |
| **Kernteam**                               | Das OK des conveniat27; die Leitung jedes Ressorts ist darin vertreten.                                                                                                                                                                                                                                                                                                                                   |
| **Lageverfolgungszentrum (LVZ)**           | Verfolgt während des Lagers die Lage auf dem Platz.                                                                                                                                                                                                                                                                                                                                                       |
| **Ressortmitglied**                        | Person, die in einem Ressort mitarbeitet.                                                                                                                                                                                                                                                                                                                                                                 |
| **FUSI**                                   | Ressort Fundraising, Sponsoring und Interaction.                                                                                                                                                                                                                                                                                                                                                          |
| **KOMA**                                   | Ressort Kommunikation und Marketing.                                                                                                                                                                                                                                                                                                                                                                      |
| **PROST!**                                 | Ressort Programm (und Story).                                                                                                                                                                                                                                                                                                                                                                             |
| **Hofprogramm (HP)**                       | Programm, das die Höfe organisieren.                                                                                                                                                                                                                                                                                                                                                                      |
| **Ressortprogramm (RP)**                   | Programm, das das Ressort Programm organisiert.                                                                                                                                                                                                                                                                                                                                                           |
| **Externes Programm (EP)**                 | Programm ausserhalb des Lagergeländes, z.B. Tageswanderung, Wald, Ausflüge, Badesee.                                                                                                                                                                                                                                                                                                                      |
| **Events (EVN)**                           | Grossveranstaltungen des ganzen conveniat27: Konzerte, Tagesstart/-schluss, RS, Stadtleben, Schlussabend, Eröffnungs-/Abschlussfeier.                                                                                                                                                                                                                                                                     |
| **Leitendenevent**                         | Anlass, an dem Leitende und Helfende teilnehmen dürfen.                                                                                                                                                                                                                                                                                                                                                   |
| **Helfende/r**                             | Schläft, isst und lebt nicht bei einer Abteilung und steht für die ganze Dauer des Einsatzes als Helfer/in zur Verfügung. Kommt gratis ins Lager und stellt dafür die ganze Zeit als Arbeitszeit zur Verfügung (8 h pro Tag).                                                                                                                                                                             |
| **Schichteinsätze**                        | Helfereinsätze, die Abteilungen mit eigenen Personen für bestimmte Aufgaben und Zeiten während des Lagers übernehmen.                                                                                                                                                                                                                                                                                     |
| **Definitive Anmeldung**                   | Ab Winter 2025/2026 melden sich die Abteilungen definitiv an und melden dabei auch ihre Höfe.                                                                                                                                                                                                                                                                                                             |
| **Teilnahmeprognose**                      | Die Schätzung der Teilnehmenden aus dem Sommer 2025.                                                                                                                                                                                                                                                                                                                                                      |
| **Aufbaulager Infrastruktur**              | 12.07.–23.07.2027, für den Aufbau der allgemeinen Infrastruktur.                                                                                                                                                                                                                                                                                                                                          |
| **Aufbaulager Höfe**                       | 21.07.–23.07.2027, Aufbaulager der Abteilungen.                                                                                                                                                                                                                                                                                                                                                           |
| **Scharniertag (Leitendentag)**            | 03.08.2027, ein Tag für Leitende und Helfende; die Kinder sind nicht mehr auf dem Platz.                                                                                                                                                                                                                                                                                                                  |
| **Abbaulager Höfe**                        | 04.08.–06.08.2027, Abbaulager der Abteilungen, nach dem Scharniertag.                                                                                                                                                                                                                                                                                                                                     |
| **Abbaulager Infrastruktur**               | 03.08.–15.08.2027, für den Abbau der allgemeinen Infrastruktur.                                                                                                                                                                                                                                                                                                                                           |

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

The admin panel looks like Payload, because editors should not have to learn a second design.
Wherever `@payloadcms/ui` has a piece for the job, use it: `Button`, `Pill`, `Banner`, `TextInput`,
`FieldLabel`, `Gutter`, `ShimmerEffect`, `toast`, and its drawers and modals. Colour everything else
with Payload's theme variables, like `text-(--theme-elevation-500)`, so dark mode follows. shadcn/ui
belongs to the public site, not to `/admin`. The one exception is the emergency alerts page, which
has the look of shadcn/ui on Payload's theme variables, because people work in it like in an app.
Before you replace an edit view, try a `ui` field, a tab or `admin.position: 'sidebar'`. A replaced
view loses the document controls, and delete with them.
Tailwind is fine for layout, but a Payload class that is also a Tailwind utility, like `table`,
gets the utility's styles instead.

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

Every right comes from a role, and a role is held through a Cevi.DB group. `roles.ts` is the only
place that reads the group settings, so a new right is a role or a named set of roles there, never
a group id in a rule and never a second list of groups to keep in sync. On top of the settings,
the full admins give a Cevi.DB group a role, or a level (Ansehen, Bearbeiten, Verwalten) on a
single collection or global, in `/admin/access-overview`. Those rights are documents in
`access-grants`, only ever add to what the rules allow, and never open what no role opens.
`applyAccessGrants` puts them in front of every rule, so a collection needs nothing for it. What
holds a credential, like the MCP keys, the Cevi.DB session and the links in the sent mails, or the
data of users under another name, like the stored exports, goes on `NEVER_GRANTED` there, next to
the page of the emergency alerts, whose data follows the roles alone, and the role of the full
admins stays in the environment. Everybody who can open the admin panel manages their own MCP
keys and a full admin all of them (`mcp-key-access.ts`); a key acts with the rights of whoever
created it, but reads nothing about a person: over MCP every collection is closed except the ones
listed in `mcp-hides-people.ts`, a field with an address takes `notOverMcp`, and our own tools
leave names out. A hook or a component that checks a role to
decide what an editor gets has to ask `getGrantedLevel` as well: `hideLeaderNotes` shows why, a
field that a hook takes away is emptied by the next save. Roles add up: a rule must
not require two roles at once, because nobody can then tell from a person's groups what they may
do. `canOpenAdminPanel` decides who gets into `/admin` and grants nothing else.
A person's groups are stored at login and with every session renewal, and `syncAccessGroupMembers`
reads the members of the groups with rights every hour. It covers only the groups the API token may
read in full, those in the layer of "conveniat27" (4331), so put a new group with rights there.
`/admin/access-overview` renders every Cevi.DB group and any person against the real rules, so
open it after you change one and check the group you meant to change, and no other.

Who changed a right, opened or exported billing data, opened a private chat, or saved something in
the admin panel is in the audit log, `payload-cms/audit-log`, read at `/admin/audit-log`.
`auditLogPlugin` covers every collection and global, so a new one needs nothing. What goes around
Payload's own operations does: an endpoint that hands out billing data goes through
`auditedBillingEndpoints`, and a change of rights through `withAuditEvent`, which writes the entry
first and refuses the change when it cannot. Every request with a valid MCP key is an entry as
well, reads and refused ones included, written by `mcp-audit-log.ts` before anything runs; a new
tool of ours goes into the list there. The requests without a valid key are only counted, by
`mcp-refused-requests.ts`, and get one entry an hour together: anybody can send them, and nobody
can delete the entries. A private chat reaches somebody who is not a member of
it through `openPrivateChat` alone, which takes a reason, writes the entry and only then answers
with the messages: nothing else, the live stream included, may hand a private chat to an admin. An
entry holds ids and the names of fields, never a value, an address or a search text; the
explanation typed for a private chat is the one free text. The table refuses updates, and deletes
before two years; a new kind of entry is a new literal in `audit-events.ts`, not a migration.

Inside the app, chat membership is the other source of rights: what someone may do in a chat
comes from their membership of it, not from a role. The forum adds two more of the same kind,
deliberately: the piket schedule, whose entries for forum chats let whoever is on duty change
posts for the length of the shift, and a forward, which lets whoever a post was forwarded to, a
person or the holders of a function, see it, reply and change its status until it is done or
handed back. All three are decided in `resolveForumModerator`, next to the one role among them,
the LVZ in `roles.ts`; every change they allow is written to the forum protocol, and
`/admin/access-overview` lists them as their own rows. The Kernteam of a forum topic is its
admins, and editors do not name them: they pick functions from "Funktionen und Adressbuch" on
the topic, and whoever holds one is made admin by `forum-kernteam.ts`, so the Kernteam follows
Cevi.DB. A private question to a topic's Kernteam is a chat of its own (`FORUM_CONVERSATION`),
so who reads it is who is a member of it. Do not hide content inside a chat others belong to:
the posts of a topic that wait for approval or that a moderator hid are the one exception, and
every procedure that reads, counts, pushes or publishes them asks `forum-visibility.ts`. A new
right outside the app is still a role in `roles.ts`. Whom someone may start a chat with is
`getContactFilter`, where one role adds people: the Helferpool reaches everyone enrolled in a
Schichteinsatz.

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

## The app's design language

Every screen of the app speaks one design language. Programm, the detail page of a block and the
Karte are its reference; read them before you build a screen, and copy from them rather than
inventing. The admin panel is not part of it, it has its own, see below.

Shared styles first. The colours are named by role in `src/app/tailwind.config.ts`: `bg-page`,
`border-line`, `text-heading`, `bg-tint` and `border-tint-line` for soft brand green, `bg-chip`,
`bg-quiet` for neutral grey, and `live` for what is running and for warnings. The pieces live in
`src/components/ui`: `SectionLabel`, `IconTile`, `EmptyState`, `Card`, the `primary`, `quiet` and
`outlined` button variants with the `touch` and `touchIcon` sizes, `BottomSheet`,
`ShareLinkButton` and the `StarButton`. A hex value in a component is a token that does not exist yet; add it to the config
by its role once a second screen needs it, not before.

- **Surfaces.** The page is `bg-page` with no background mark. A card is white, 14px radius,
  `border-line`, without shadow. A soft card is `bg-quiet`. A list is rows divided by a line, not a
  stack of bordered cards. Facts sit in one card, each row behind an `IconTile`.
- **Type.** Headings are Montserrat in `text-heading`, a page title 28px extra bold. Body text is
  Inter at 15px, secondary text `text-green-700`, muted text `text-green-500` and never lighter.
  A section starts with a `SectionLabel`, not with a bold sentence.
- **Colour.** Brand green marks the one primary action of a view, the selected day and the user's
  own Quartier. Orange (`live`) means "now" and nothing else: the line of now, what is running.
  Red is the Notfall tab and screens, and with the `danger` tokens everything that went wrong, is
  blocked or overdue, or destroys something: errors, a full shift, an overdue loan, leaving,
  removing, deleting, the required-field asterisk. A delete that cannot be undone for everyone
  also says what it deletes. A notice that is only good to know is neutral, `bg-quiet` with an
  icon. The favourite star is amber. Each programme category keeps its colour, and one that would
  read as red is shifted to pink. Each Quartier keeps its house colour from its banner, Kitsune's
  dark red included: it is the house's identity, not a warning (`src/components/quartier`).
- **Controls.** Touch targets are at least 44×44px. At most one `primary` button per view, the
  rest `quiet` or `outlined`. A button repeated on every row of a list is never the primary one,
  not even on the first row: rows of the same kind rank equal, so each row's action is `outlined`
  or `quiet`, and a view that is mostly such a list may have no primary button at all. A
  destructive action is `outlined` in red (`danger`) and either asks before it acts or can
  be undone right after. A segmented control takes its track and segments
  from `src/components/ui/segmented-control.ts`. A text field takes its frame from
  `src/components/ui/field.ts` and a search is `AppSearchBar`: 44px, 12px radius, a search filled
  grey and a form field white with a line, both focused by the same green ring. A field never
  styles its own border, radius or focus. Chips are small and square on
  `bg-chip`, the user's own one filled brand green; pills are round and outlined.
- **Header.** App titles sit on the left, next to the menu. A page puts its buttons on the right
  with `SetHeaderActions`, as 44px icons, instead of adding a bar of its own. The app footer is
  shared by every screen; a change to it is its own pull request.
- **Content before decoration.** Say a fact once: the start time in the timeline's time column,
  not again on the card. Hide a description that only repeats the title. Lead with what concerns
  the user, such as the slot of their own Quartier, and list the rest under it. Show what comes
  next. "Now" is the camp's time, Europe/Zurich, never the phone's timezone.
- **Accessibility.** Every icon-only button has an `aria-label`, a toggle and the chosen segment
  of a segmented control have `aria-pressed`, the current page and day have `aria-current`. Text
  reaches 4.5:1 contrast. Use real buttons and links, never a clickable `div`.
- **Phones.** Lists scroll natively and snap; content follows the finger and is there before it
  is released. A choice or a set of filters that belongs to the page opens in the shared
  `BottomSheet`, over the dimmed page, and so does a menu of actions on one item, like the long
  press on a message, a chat or a member in the chat. What is about something on a page that stays
  in use, a place on the map, opens in the same `BottomSheet` with `modal={false}`: at its peek,
  without dimming, so the map and the selected pin stay in sight and take every touch, and pulled
  up for the rest. The one floating button is a screen's main action where its list scrolls under it, like
  "Neuer Chat"; nothing else floats over content the user needs, except a map's controls.
- **Desktops.** The same choice may open as a popup under the button that opened it: pass that
  button to the shared `BottomSheet` as its `anchor`, and it is a popup from Tailwind's `xl` up
  and a sheet below. There is one component for both, never a popover or dropdown of its own,
  and nothing floats on a phone. A menu of actions on one item may expand in place there instead
  of floating. The sheet with `modal={false}` is a 380px panel there, docked to the left of the
  map, so the map beside it stays open.

## The admin panel's design language

Every custom page and panel in `/admin` speaks one design language. `/admin/access-overview` is its
reference: read `views/access-overview-*.tsx` and `components/access-overview` before you build or
change one, and copy from them. The base is Payload's own look, see "Conventions" above; these rules
say how to use it.

- **Page.** `Gutter`, then the `h1` in `text-3xl font-bold`, then one or two sentences in
  `text-(--theme-elevation-600)` that say what the page is for. `SetStepNav` names it in the
  breadcrumb. Several questions on one page are tabs in the URL, not one long scroll.
- **Depth.** White on white with thin lines reads as flat. Content sits in a panel: `border` in
  `--theme-elevation-150`, `rounded-(--style-radius-m)`, `shadow-sm` on `--theme-elevation-0`, with a
  bar on top in `--theme-elevation-50` that holds its title and its main action. Panels stand
  `mt-6` or `gap-6` apart. Do not put a panel in a panel.
- **Facts.** What is known of one thing is a `FactsPanel` with a `FactRow` per fact, the label on the
  left. No loose lines of text under a title, and no box of its own for a single fact.
  An explanation longer than a few words goes behind an `InfoHint` next to the label.
- **Lists.** The same kind of thing several times is a table: Payload's `Table`, or a grid with the
  columns of the header when rows open. What repeats in every row becomes a column heading. Groups
  that open are Payload's `Collapsible`. An empty cell is a muted `–`, an empty list says what is
  missing and what to do about it.
- **Buttons.** One `primary` per view, small, in the bar of what it acts on. Adding to a list is
  `buttonStyle="icon-label"` with `icon="plus"`, `iconStyle="with-border"` and `iconPosition="left"`
  under that list, as Payload's arrays do it. Changing a row is `icon-label` with `icon="edit"`. Other
  small actions are `pill`. `secondary` stands next to a `primary`, like a cancel, and never alone.
  A `pill` button next to a `Pill` looks like one; use an icon there.
- **States.** A state or a level is a `Pill`, and the stronger it is, the stronger its style:
  `light-gray`, `light`, `dark`. `warning`, `error` and `success` only for what they say. A name that
  leads somewhere is a link, not a pill.
- **Forms.** Payload's `TextInput`, `ReactSelect`, `FieldLabel` and `DatePicker`, never a bare
  `input` or `select`. Changing one thing opens a `Drawer`, and what cannot be undone asks in a
  `ConfirmationModal`. Success is a `toast`, an error a `Banner` next to what failed.
- **Words.** Say a fact once. Editors read German first: no names of settings, collections or
  environment variables, unless the reader is a full admin who has to act on them.
- **Links.** A link out of the admin panel names its target, like "Cevi.DB Gruppe 121", opens a new
  tab and carries `ExternalLinkIcon`. It does not read "hier öffnen" next to the thing it means.
- **Every size and theme.** Check 1240px, 390px and dark. The page never scrolls sideways; a wide
  table scrolls inside its panel. `Table` gives cells 150px at least, which hides the last column on
  a phone, so `AccessAreaRights` lifts that.

## Git and pull requests

Branch from `dev`. `dev` is protected too, so everything reaching it goes through a pull request
with `eslint`, `typecheck` and the test suite green — no size of change is small enough to push
straight to it. `typecheck` is Prettier, the Payload artifact check and `tsc` in one job.
`main` is protected the same way, and releases merge `dev` into `main` without squashing.
Do not bump the version in `package.json` yourself. Every merge into `main` accumulates in one
open release pull request that release-please keeps up to date. Its version comes from the commit
titles since the last tag: `feat:` a minor, `fix:`, `perf:` and `chore(deps):` a patch, a `!` or a
`BREAKING CHANGE:` footer a major. Other types release nothing and stay out of the changelog.
Merging that pull request tags the release and builds production. A merge into `main` on its own
builds nothing. The release then opens a pull request that merges `main` back into `dev`, so `dev`
carries the new version and the next release pull request is not out of date with its base. It
auto-merges once the checks are green and only wants you when the merge conflicts.

The concept pages and the Anleitungen at `/konzepte` live in the CMS, so no check notices when the
code moves away from them. Before a release, go through what changed since the last tag and compare
it with every page that shows or explains a changed screen, in the app or in `/admin`. Read the
pages with the MCP tools `getConceptList` and `getConcept`. Where a screenshot, a GIF or a step no
longer fits, take the picture again from the code of the release with invented content, and correct
the text. Save it as a draft: it goes live when I say so, once the release is on production. Write
into the description of the release pull request which pages you checked and which wait as a draft,
or that no page is affected. A release without that line is not ready to merge.

A concept page describes the app and nothing else: what it does today, which features are missing, and
where it differs from what the Ressort wants in its own concept. A difference belongs on the page only
when one side of it is the app, like a form that asks for more than their concept does. Never list
where their own papers contradict each other, that is theirs to sort out. Missing or outdated content,
on the website, on the map or in their documents, goes on the page only when I ask for it.

Pictures for a concept page or an Anleitung follow one rule, which `CONCEPT_FORMAT` in
`src/features/concepts/mcp/concept-format.ts` spells out for whoever writes through MCP: a blue
square is a step the page explains, a pink bubble is a comment a reader wrote. Take the screenshot
bare and let `:::schritte` draw the numbers, never the picture itself. A GIF carries no steps, shows
one action in at most ten seconds, and starts on a frame that makes sense alone. When something set in
the admin panel shows in the app, the GIF has both side by side, the admin panel on the left and the
app on the right, so the reader sees what the change does. Make one per task, with the few steps in
words below it, instead of a long text or two separate screenshots. Pink stands for
what readers wrote, their comments, answers and ticks, and for nothing else, on the page and in the
PDF: the white sheet is the concept, the pink notes beside it are not. What a reader wrote never goes
into the sheet as a quote; the decision it led to does, as text of the concept. Readers change the text
of a published page themselves, several at once, so read a topic again before you change it. All colours of the page are
pastels with darker text of the same tone; a full colour is for the one primary button. Change the rule there and
in `concept-styles.ts` together.

Write conventional commit titles in plain language, like `fix(chat): unread badge clears on
reopen`.

Never open a pull request unless I asked for one. One concern per pull request. If the description
says "also", split it.

Request a second Greptile review of a pull request only when a human explicitly tells you to.
Pushing fixes for the findings of the first one is not a reason to ask for another.

The test workflow runs on every pull request, whatever it is based on, because a required check
that never reports would leave a stacked pull request pending forever. For the same reason a
check is never filtered by path: a pull request that changes only the changelog, the release-please
manifest and the version in `package.json` still starts both workflows, and the `eslint` and test
jobs run, find nothing but a release in the diff and skip their remaining steps.

## Taste

Write the smallest change that makes the behaviour obvious. Complexity belongs in the Payload
converters, the cache handler and the tRPC boundary. Feature code and components stay boring.

Comments say why, and they move when the code moves.

Users run this on cheap phones over camp wifi. Weigh every dependency, animation and round trip
against that.

If a rule here fights the task in front of you, say so and ask. Do not break it quietly.

## Testing the native app against a local instance

The native app ([`cevi/conveniat27-app`](https://github.com/cevi/conveniat27-app)) is a React Native
WebView around `/entrypoint?app-mode=true`; its shell, push bridge and offline retry live in the
private [`cevi/app-core`](https://github.com/cevi/app-core). Anything that behaves differently in
the app (app mode, the user agent, the push bridge, a cold start) can be tested without an Android
SDK on the host: the emulator runs in Docker, the APK is built in Docker, and both the native app
and the installed PWA are driven over adb and the Chrome DevTools protocol. Every step below runs
unattended. Needs Docker, read access to `/dev/kvm`, and `gh` logged in with access to both repos.

**1. Run the webpage.** `pnpm dev` serves `http://localhost:3000` with the fake Cevi.DB login on
`http://localhost:3001`. The service worker is off in development; for offline or cold-start work
use `docker compose --profile service-worker up --build` instead, same ports.

**2. Start the emulator.** The device reaches the host through `adb reverse` and a `socat` in the
container, so it sees the same `http://localhost:3000` and `:3001` as a desktop browser.
`localhost` is a secure context, so the service worker and PWA install work; `10.0.2.2` would not
be one, and inside this container it is not the host anyway.

```bash
docker run -d --name c27-android-emu --device /dev/kvm --add-host=host.docker.internal:host-gateway \
  -p 127.0.0.1:6080:6080 -p 127.0.0.1:5037:15037 -p 127.0.0.1:9222:19222 \
  -e EMULATOR_DEVICE="Samsung Galaxy S10" -e WEB_VNC=true budtmo/docker-android:emulator_14.0
e() { docker exec c27-android-emu "$@"; }
until [ "$(e adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do sleep 5; done
docker exec -d c27-android-emu socat TCP-LISTEN:15037,fork,reuseaddr TCP:127.0.0.1:5037  # adb server
docker exec -d c27-android-emu socat TCP-LISTEN:19222,fork,reuseaddr TCP:127.0.0.1:9222  # DevTools
for p in 3000 3001; do
  docker exec -d c27-android-emu socat TCP-LISTEN:$p,bind=127.0.0.1,fork,reuseaddr TCP:host.docker.internal:$p
  e adb reverse tcp:$p tcp:$p
done
for k in window_animation_scale transition_animation_scale animator_duration_scale; do
  e adb shell settings put global $k 0
done
```

`http://localhost:6080` shows the screen in a browser (noVNC). Rules learned the hard way:

- One adb server per emulator: the container's. A second server on the host fights it for the
  emulator's adbd until the device goes offline for good. Host tools use the container's server
  with `ADB_SERVER_SOCKET=tcp:127.0.0.1:5037`.
- The image does not survive `docker restart`; the device process exits. Recreate the container.
- Right after a fresh boot Google Play services restarts and Android kills apps that use its font
  provider, ours included (`depends on provider ... in dying proc`). Launch again.
- The image ships Chrome and WebView 113, older than what participants run. Logic bugs reproduce,
  rendering and API support may not.

**3. Build the APK for the local instance.** The app's environments are hard coded in
`Conveniat27App/src/config/appConfig.ts`. Point `testing` at the local instance and allow cleartext
in the `screengrab` build type (bundled JS, debug signed, debuggable, so its WebView is open to
DevTools). Never commit these two edits. `@cevi/app-core` resolves over SSH, so the build rewrites
GitHub URLs to HTTPS with the `gh` token. Since React Native 0.88 the app needs Node 24.12 or
newer, which the build image does not ship. Yarn fetches one package at a time: the nested install
that builds `@cevi/app-core` shares yarn's cache, and in parallel the two corrupted `firebase` in it.

```bash
gh repo clone cevi/conveniat27-app /tmp/c27app -- --depth 1
cd /tmp/c27app/Conveniat27App
sed -i "s#testing: '[^']*'#testing: 'http://localhost:3000/entrypoint?app-mode=true'#" src/config/appConfig.ts
sed -i 's#usesCleartextTraffic: "false"#usesCleartextTraffic: "true"#' android/app/build.gradle
docker run --rm -e GH_TOKEN="$(gh auth token)" -v /tmp/c27app:/work -v c27-gradle-cache:/root/.gradle \
  reactnativecommunity/react-native-android:latest bash -euc '
    git config --global url."https://x-access-token:$GH_TOKEN@github.com/".insteadOf ssh://git@github.com/
    curl -fsSL https://nodejs.org/dist/v24.12.0/node-v24.12.0-linux-x64.tar.gz | tar -xz -C /opt
    export PATH=/opt/node-v24.12.0-linux-x64/bin:$PATH && npm i -g yarn@1.22.22 >/dev/null
    cd /work/Conveniat27App
    yarn install --frozen-lockfile --network-concurrency 1 --mutex file:/tmp/yarn-mutex
    yarn generate:app-info
    cd android && ./gradlew assembleScreengrab -PreactNativeArchitectures=x86_64 --no-daemon'
docker cp android/app/build/outputs/apk/screengrab/app-screengrab.apk c27-android-emu:/tmp/app.apk
docker exec c27-android-emu adb install -r /tmp/app.apk
```

The first build downloads the SDK platform and takes several minutes, later ones two to three with
the Gradle volume.

**4. Launch and attach DevTools.** The deep link `conveniat27://env=testing` switches the app to
the local instance and persists. A WebView's DevTools socket carries the process id, so look it up
after every launch. Only one DevTools client can attach to a WebView at a time.

```bash
PKG=ch.cevi.conveniat27.conveniat27app; e() { docker exec c27-android-emu "$@"; }
e adb shell am force-stop $PKG
e adb shell am start -W -a android.intent.action.VIEW -d conveniat27://env=testing $PKG
PID=$(e adb shell pidof $PKG | tr -d '\r')
e adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
curl -s 127.0.0.1:9222/json/list   # the page should be http://localhost:3000/...
```

For the PWA, open `http://localhost:3000/entrypoint?app-mode=true` in the emulator's Chrome, install
it from the menu, and forward `localabstract:chrome_devtools_remote` instead. Without Play services
Chrome installs a standalone shortcut rather than a WebAPK; it runs through the same worker.

**5. Drive it.** Node 24 has `fetch` and `WebSocket` built in, so a page needs no Playwright:

```js
// /tmp/cdp.mjs — node /tmp/cdp.mjs '<expression>' evaluates in the localhost page behind :9222
const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const page = pages.find((p) => p.type === 'page' && p.url.startsWith('http://localhost:300'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => (ws.onopen = resolve));
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id !== 1) return;
  const { result, exceptionDetails } = message.result;
  console.log(
    JSON.stringify(exceptionDetails ? exceptionDetails.exception?.description : result.value),
  );
  ws.close();
};
ws.send(
  JSON.stringify({
    id: 1,
    method: 'Runtime.evaluate',
    params: { expression: process.argv[2], awaitPromise: true, returnByValue: true },
  }),
);
```

Click by visible text or a selector, and wait for text instead of sleeping. The onboarding speaks
the device's locale, and `innerText` applies `text-transform`, so a section label reads
`SCHNELLZUGRIFF`. The fake login page lists one `button[name=user_id]` per test user: `1` is
"Admin Conveniat v/o Letmein", `3` is "Benutzer Nr. 3 v/o NoAccess" without groups. On Android the
login runs inside the WebView, so after the click the page returns to `localhost:3000` signed in.
Take screenshots with `docker exec c27-android-emu adb exec-out screencap -p > shot.png`.

**6. Bad networks.** The emulator's traffic to the local instance leaves the container as requests
to ports 3000 and 3001, so shape those ports only; filtering by address would also slow adb and
DevTools, whose replies go to the same host.

```bash
docker run -d --rm --name c27-netem --network container:c27-android-emu --cap-add NET_ADMIN \
  nicolaka/netshoot sleep infinity
n() { docker exec c27-netem "$@"; }
n tc qdisc add dev eth0 root handle 1: prio bands 3 priomap 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
n tc qdisc add dev eth0 parent 1:3 handle 30: netem delay 2000ms 500ms loss 40%
for p in 3000 3001; do n tc filter add dev eth0 parent 1: protocol ip prio 1 u32 match ip dport $p 0xffff flowid 1:3; done
n tc qdisc del dev eth0 root   # back to normal
```

`loss 100%` is Wi-Fi without uplink, the case airplane mode does not reproduce. For a cold start,
`am force-stop` the app first; that also stops its service worker.

**7. Clean up.** `docker rm -f c27-netem c27-android-emu`. Stop only what you started.

**Agent tooling.** The adb-plus-CDP recipe above is what was verified on 2026-10-30. Against this
setup [`mobile-mcp`](https://github.com/mobile-next/mobile-mcp) connected through
`ADB_SERVER_SOCKET` and gave screenshots, coordinate taps and app install, clear and launch, but its
element listing failed on every screen, and
[`chrome-devtools-mcp`](https://github.com/ChromeDevTools/chrome-devtools-mcp) attached to the
WebView socket without listing its page. Prefer stable selectors to coordinates, and put a flow
that has to stay green into a committed test rather than re-exploring it every run.

### With the T3 Code Device panel

T3 Code has a Device panel of its own (`device_list`, `device_open`, the `agent-device` CLI),
switched on per environment under Settings > Integrations > Devices. It drives the AVDs of a device
host's own Android SDK, not the Docker emulator, and the user watches the screen live. Verified on
2026-10-30 through onboarding, the fake login and the dashboard. Use it when the machine has T3 Code
and an Android SDK; keep the Docker emulator for everything else and for bad networks (step 6).

- `device_list` names the hosts; `local` is the machine T3 Code runs on. `device_open` boots the
  AVD and returns an `agent-device` command bound to it. That command runs on the device host and
  talks to a daemon there; the emulator sits under the host's normal adb server, so plain `adb`
  works next to it for installs, forwards and logs.
- `device_open` needs `ffmpeg` with the `libx264` encoder on the host's PATH for the panel's video.
  A static build dropped into `~/.local/bin` is enough, without a restart.
- The webpage can run on another machine. Tunnel it to free ports on the device host and map them
  back to the ports the app expects, so the device still sees `localhost:3000` and `:3001`:
  `ssh -N -L 23000:localhost:3000 -L 23001:localhost:3001 <webpage-host>`, then
  `adb reverse tcp:3000 tcp:23000` and `adb reverse tcp:3001 tcp:23001`. The fake login is reached
  by the server through `HITOBITO_BASE_URL` and by the browser through `HITOBITO_FORWARD_URL`, so
  only the latter has to stay `http://localhost:3001` when the webpage runs on moved ports.
- Build the APK as in step 3, then `agent-device install ch.cevi.conveniat27.conveniat27app <apk>`,
  `adb shell pm clear ch.cevi.conveniat27.conveniat27app` for a fresh onboarding, and
  `agent-device open ch.cevi.conveniat27.conveniat27app conveniat27://env=testing`.
- `agent-device snapshot -i` shows a bare `[webview]` until the page has loaded, then lists its
  buttons and text as `@eN` refs; `press @eN --settle` and `wait text "..."` work on them.
  `find text "..."` without an action taps the match. The fake login's buttons all read `Login`, so
  pick a user through DevTools.
- `agent-device cdp` attaches to a Metro or Hermes runtime, not to a WebView. For DevTools forward
  the WebView socket as in step 4, with the host's `adb` and a free local port if 9222 is taken.
- The push step reports push as blocked until the permission is granted with
  `agent-device settings permission grant notifications` and the app is relaunched with
  `agent-device open <package> --relaunch`. `agent-device back` on the dashboard leaves the app.
- Close the device with `device_close`; remove the `adb reverse` rules and the tunnel you added.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
