# Our patches of Payload

`patches/` changes three Payload packages. After every change to the CMS, a new Payload version as
much as a collection, global, block, field or plugin option, check that each patch still does its
job, and say in the pull request what you checked. pnpm stops the install when a patch no longer
applies, but not when it applies and Payload now works around it.

- `payload`: publishing one language pairs the rows of arrays and blocks by id, so every text stays
  on its row. `publish-one-locale.test.ts` runs the patched function. For a new kind of nested
  field, add a case there.
- `payload`: with a `fallbackLocale`, a list saved empty in a language shows the German one, as an
  empty text does. Payload stores `[]` for a language that is saved before the list has rows.
  `empty-list-falls-back.test.ts` reads a document through the patched function.
- `payload`: a REST request without `?locale=` is about German, as in the Local API. The delete
  dialog of the admin panel sends none, and without the patch Payload stores the empty list of a
  localized field without its language, which Mongo refuses. `request-without-locale.test.ts` runs
  the patched function.
- `payload`: a write to a global passes `overrideAccess` on to the checks of its fields, as a write
  to a collection does. Without the patch the seed cannot link a page in the main menu, because the
  link is checked with the rights of a visitor. `global-write-checks-links.test.ts` runs the patched
  function.
- `@payloadcms/plugin-mcp`: the schemas of the MCP tools are built once per config and language,
  because building them blocks the server. No test covers it. Call `/api/mcp` twice, the second
  answer is fast, and look at the schema of the tool you changed. A schema that depends on anything
  else of the request, like the person, must not be kept this way.
- `@payloadcms/next`: a list grouped by a select field shows the label of the option, not its
  value. No test covers it. Group such a list in the admin panel, in German and in French.

With a new version, compare the patched files with the new source, and drop a patch once Payload
has the fix itself.

## Our patch of Next.js

- `next`: one link with `prefetch={true}` no longer makes other links request the same page in an
  endless loop (#3031, vercel/next.js#104095). No test covers it. The loop only shows in a
  production build, on the first visits after a start with empty caches. Drop the patch once a
  release of Next.js has the fix. Until then, still add no `prefetch={true}` to a link.
