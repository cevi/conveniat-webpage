# Releases and concept pages

## Releases

A release merges `dev` into `main` with a merge commit, never squashed: the version and the changelog
come from the single commit titles.

Do not bump the version in `package.json` yourself. Every merge into `main` accumulates in one open
release pull request that release-please keeps up to date. Its version comes from the commit titles
since the last tag: `feat:` a minor, `fix:`, `perf:` and `chore(deps):` or `chore(deps-dev):` a
patch, a `!` or a `BREAKING CHANGE:` footer a major. Other types release nothing and stay out of the
changelog. Merging that pull request tags the release and builds production. A merge into `main` on
its own builds nothing. The release then opens a pull request that merges `main` back into `dev`, so
`dev` carries the new version and the next release pull request is not out of date with its base. It
auto-merges once the checks are green and only wants you when the merge conflicts.

## Before a release

The concept pages and the guides ("Anleitung") at `/konzepte` live in the CMS, so no check notices
when the code moves away from them. Before a release, go through what changed since the last tag and compare
it with every page that shows or explains a changed screen, in the app or in `/admin`. Read the
pages with the MCP tools `getConceptList` and `getConcept`. Where a screenshot, a GIF or a step no
longer fits, take the picture again from the code of the release with invented content, and correct
the text. Save it as a draft: it goes live when I say so, once the release is on production. Write
into the description of the release pull request which pages you checked and which wait as a draft,
or that no page is affected. A release without that line is not ready to merge.

No deployment migrates its Postgres database, which holds the chats, the forum and the enrolments. Before
the release-please pull request is merged, because that merge builds production, do this for
conveniat27 and for konekta, each with its own database:

1. Check for open migrations from the code of the release, with `pnpm exec prisma migrate status`. How
   to reach each database is in the README under "Migrate Production Database".
2. Apply them with `pnpm exec prisma migrate deploy`. This writes to production, so an agent does it
   only when I asked for it.
3. Write into the description of the pull request that merges `dev` into `main` which migrations each of
   the two got, or that none was open. A release without that line is not ready to merge.

The old version runs on the migrated database until the new one has replaced it, so a migration has to
work with both. Add a column as optional or with a default. Remove one in two releases: the first takes it
out of the code and marks it `@ignore` in `prisma/schema`, because Prisma otherwise still reads it in every
query, and the second drops it. A rename is a new column and the removal of the old one.

## Concept pages

A concept page describes the app and nothing else: what it does today, which features are missing, and
where it differs from what the Ressort wants in its own concept. A difference belongs on the page only
when one side of it is the app, like a form that asks for more than their concept does. Never list
where their own papers contradict each other, that is theirs to sort out. Missing or outdated content,
on the website, on the map or in their documents, goes on the page only when I ask for it.

A flow, like who does what with a report, is a `:::ablauf` block and never a picture of a diagram:
readers comment on every box, label and arrow of it, change its texts in place, and it fits a phone.

A picture of a feature the app does not have yet carries the word ENTWURF across it, in red `#c8102e`
at 13% opacity, Montserrat 800, tilted by 27 degrees: twice on a phone screen, once on an admin screen.
No other colour, no small repeated pattern, and no sentence that says it is a draft. It is part of the
picture, the one thing drawn into it besides the pointer of a GIF.

A page that names another concept page links to the topic it means, not to the top of the page, and as
a source: `[Quelle: Konzept Ressort Sicherheit, Warnstufen](https://conveniat27.ch/konzepte/sicherheit#thema-warnstufen)`.

A second version of a concept, like a wider one the Ressort has not agreed to yet, is a page of its own
with "Variante von" set in the admin panel. Both pages then show a switch at the top, and the answers
to one never mix with those to the other. Publish it when I say so, as until then only I see the switch.

Pictures for a concept page or a guide follow one rule, which `CONCEPT_FORMAT` in
`src/features/concepts/mcp/concept-format.ts` spells out for whoever writes through MCP: a blue
square is a step the page explains, a pink bubble is a comment a reader wrote. Take the screenshot
bare and let `:::schritte` draw the numbers, never the picture itself. A GIF carries no steps, shows
one action in at most ten seconds, and starts on a frame that makes sense alone. When something set in
the admin panel shows in the app, the GIF has both side by side, the admin panel on the left and the
app on the right, so the reader sees what the change does. Make one per task, with the few steps in
words below it, instead of a long text or two separate screenshots.

Every GIF of a click flow shows the pointer, a mouse on the admin panel and a finger on the phone.
Playwright records neither, so draw it in: visible from the first frame, moving to its target, with a
ring on the click. When both screens are side by side, both have their own pointer, and the app
changes because the finger taps, never by itself. After the tap the finger moves off the text it
covers. Look at a few frames of the finished GIF before you upload it.

Pink stands for
what readers wrote, their comments, answers and ticks, and for nothing else, on the page and in the
PDF: the white sheet is the concept, the pink notes beside it are not. What a reader wrote never goes
into the sheet as a quote; the decision it led to does, as text of the concept. Readers change the text
of a published page themselves, several at once, so read a topic again before you change it. All colours of the page are
pastels with darker text of the same tone; a full colour is for the one primary button. Change the rule there and
in `concept-styles.ts` together.

A screen of the app is always shown in the app design, with the tab bar at the bottom, never in the
website design with the round logo at the top. Opening `/app/...` in a plain browser gives the website
design, and `/entrypoint?app-mode=true` changes only that one page while service workers are blocked. In
Playwright, send the header the service worker of the installed app adds, and check the answer before
you keep the picture:

```js
await context.route(`${origin}/**`, (route) =>
  route.continue({ headers: { ...route.request().headers(), 'x-app-mode': 'true' } }),
);
const response = await page.goto(`${origin}/app/schedule`);
// 'design-mode-web' is the website
if (response.headers()['x-design-mode'] !== 'design-mode-app')
  throw new Error('not the app design');
```

## Checks on a release pull request

The test workflow runs on every pull request, whatever it is based on, because a required check
that never reports would leave a stacked pull request pending forever. For the same reason a
check is never filtered by path: a pull request that changes only the changelog, the release-please
manifest and the version in `package.json` still starts both workflows, and the `eslint` and test
jobs run, find nothing but a release in the diff and skip their remaining steps.
