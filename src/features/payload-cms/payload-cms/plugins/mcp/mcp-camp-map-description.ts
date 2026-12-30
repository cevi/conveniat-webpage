/**
 * What an MCP client is told about the places of the camp map, on each of its tools. The names
 * and types of the fields are in the schema of the tool already; this is what the schema cannot
 * say, above all that a write is live at once.
 */
export const campMapDescription = `
Places and areas on the camp map in the conveniat27 app.

LIVE AT ONCE: this collection has no drafts. A create or update shows in the app immediately. An
editor can restore an earlier version in the admin panel, you cannot. Read the document first, show
the user the change with the renderCampMap tool and its \`proposed\` if you have it, and update by
\`id\`, one document at a time.

Kinds (\`annotationType\`):
- "marker" is a pin at one point. Always send \`geometry\` as {"longitude": 8.30, "latitude": 46.50};
  without it the pin lands in the middle of the camp. Needs \`icon\`.
- "polygon" is an area. Send \`polygonCoordinates\` as a list of {"longitude", "latitude"} objects,
  one per corner in order along the outline, at least 3, without repeating the first at the end.
  \`isInteractive\`: false makes it a mere background shape that cannot be tapped.
All coordinates are WGS84 degrees; in Switzerland the longitude is about 6 to 10 and the latitude
about 46 to 48. When read, \`geometry\` comes back as the pair [longitude, latitude].

\`color\` (hex without #): 78909c gray, fbc02d yellow, ff8126 orange, b56aff violet, f848c7 rose,
16a672 green, 1e88e5 blue, f64955 red.
\`icon\`: Tent, Utensils (food), Flag, HelpCircle (info point), Recycle, GlassWater (drinking
water), Stage, Toilet, BriefcaseMedical (first aid).
\`importance\`: high is visible at every zoom level, medium slightly zoomed in, low only fully
zoomed in.
\`openingHours\`: \`time\` is "HH:mm - HH:mm"; a row without \`day\` counts for every
day that has no row of its own. The list is replaced as a whole, so send every row.
\`problemList\`: the id of the list of usual problems people can tap when they report one there, the
same for every place of a kind. Copy it from a place of that kind; an editor writes the lists.
\`hiddenOnDefaultMap\`: true takes a place off the main map, links to it keep working.

Languages: \`title\`, \`description\` and \`icon\` are stored per locale (de, fr, en), everything else
is shared by all of them. An update changes the given \`locale\` and only the fields you send. The
first time you write fr or en for a place, send title, description and icon together, because all
three are required per locale. A place without a translation shows its German texts.

\`description\` is Lexical rich text, with paragraphs, h3 headings, bold, italic and links:
{"root": {"type": "root", "version": 1, "direction": "ltr", "format": "", "indent": 0, "children":
[{"type": "paragraph", "version": 1, "children": [{"type": "text", "version": 1, "text": "..."}]}]}}
`.trim();
