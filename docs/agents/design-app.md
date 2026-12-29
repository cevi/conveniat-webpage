# The app's design language

Every screen of the app speaks one design language. Programm, the detail page of a block and the
Karte are its reference; read them before you build a screen, and copy from them rather than
inventing. Name the screen you copy before you build. A form an editor could maintain is a Payload form
with its form blocks, not one of its own in code. The admin panel is not part of it, it has its own, see
[design-admin.md](design-admin.md).

Shared styles first. The colours are named by role in `src/app/tailwind.config.ts`: `bg-page`,
`border-line`, `text-heading`, `bg-tint` and `border-tint-line` for soft brand green, `bg-chip`,
`bg-quiet` for neutral grey, and `live` for what is running now. The pieces live in
`src/components/ui`: `SectionLabel`, `IconTile`, `EmptyState`, `Card`, the `primary`, `quiet` and
`outlined` button variants with the `touch` and `touchIcon` sizes, `BottomSheet` and
`ShareLinkButton`. The `StarButton` is in `src/components/star`. A hex value in a component is a
token that does not exist yet; add it to the config by its role once a second screen needs it, not
before.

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
  with `SetHeaderActions`, as 44px icons, instead of adding a bar of its own. The app
  footer, the main menu, the entrypoint pages and `src/components/ui` are shared: change them only
  when the task asks for it, and then in a pull request of their own.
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
- **Loading.** A loading state has the size and layout of what replaces it, so nothing moves when the
  data arrives. When a skeleton shifts the page, fix its size, do not remove it.
- **Desktops.** The same choice may open as a popup under the button that opened it: pass that
  button to the shared `BottomSheet` as its `anchor`, and it is a popup from Tailwind's `xl` up
  and a sheet below. There is one component for both, never a popover or dropdown of its own,
  and nothing floats on a phone. A menu of actions on one item may expand in place there instead
  of floating. The sheet with `modal={false}` is a 380px panel there, docked to the left of the
  map, so the map beside it stays open.
