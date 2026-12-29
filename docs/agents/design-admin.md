# The admin panel's design language

Every custom page and panel in `/admin` speaks one design language. `/admin/access-overview` is its
reference: read `views/access-overview-*.tsx` and `components/access-overview` before you build or
change one, and copy from them. The base is Payload's own look, see "The base" below; these rules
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

## The base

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
