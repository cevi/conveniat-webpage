# Access and audit log

## Roles and grants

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
read in full, those in the layer of "conveniat27" (4331, `CEVIDB_TOKEN_LAYER_ID`), so put a new group
with rights there.
`/admin/access-overview` renders every Cevi.DB group and any person against the real rules, so
open it after you change one and check the group you meant to change, and no other.

To give a role one more collection, write a rule for that collection. Never add the role to a wider
set, like the editors: it gets everything else they can open. Then try it logged in as that role, and
as one that must not get in.

## Audit log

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
explanation typed for a private chat is the one free text. A feature flag gets an entry each time it is
switched, `switched-on` or `switched-off` as its page shows it; a switch works while the log does not,
because it is there for emergencies. The table refuses updates, and deletes
before two years; a new kind of entry is a new literal in `audit-events.ts`, not a migration.

## Logins and sessions

Every login with Cevi.DB is an entry of the area `login` on the entity `sessions`, whose target is
the token's `session_id`, so one session's entries are `/admin/audit-log?target=<session_id>`.
`login` is written after the response by `session-audit.ts`, `logout` by the `signOut` event,
`session-ended` when Cevi.DB refuses the refresh token, and `login-reported` and `session-revoked`
when the owner presses "Das war ich nicht" on `/login/report`. A callback that fails, through a
refused code, a missing profile, a failed state or PKCE check or a login declined at Cevi.DB, is a
`login-failed` without a person; anybody can call the callback, so at most five an hour per
address and a hundred an hour in all get an entry, and `auth_failed_logins_unrecorded_total`
counts the rest. Entries about a login are the one place the log keeps something about a person
beyond ids: the network of the IP address (`networkOf`: IPv4 `/24`, IPv6 `/48`), its country and
the city when the GeoIP file has one, the `User-Agent` header (cut to 512 characters) and the
families of browser and system read from it, never a token or a cookie. They are personal data
and go with the log after two years. The full address sits in its own table, `LoginAddress`, for
90 days (`LOGIN_ADDRESS_DAYS`, as long as GitHub's security log shows it), and the nightly cleanup
of the audit log deletes it: the audit log refuses updates, so it cannot hold a value that has to
go earlier. The admin panel shows the full address while it is there, the network after. Whether a
device is new is decided on the families and the country, so a browser update or a new address
at home stays silent. The country comes from DB-IP's IP to Country Lite (CC BY 4.0), which the
image fetches at build time; the report page names the source, as the licence asks.

Coming into the admin panel is watched (`login-watch.ts`) for somebody `getAdminPanelGroupIds`
lets in, a group given a single entry included. A login whose Auth.js callback cookie returns to
`/admin` is watched at once, and its token carries `admin_panel_login`. A session that started in
the app or on the website is watched at its first request to `/admin` that is a use of it:
a page load, or a fetch of the router from a page of the admin panel, never a prefetch (Next.js
hides `next-router-prefetch` from the proxy and the route, so a CMS link to `/admin` in view on
another page is told apart by the `Referer`, and the browser's own by `Sec-Purpose`): the proxy's session check
lets the `jwt` callback see that request (`noteAdminPanelVisit`), and the check runs after the
response under an entry `admin-panel-opened`, once per session through a flag in Redis. Logins in
the app and on the website are otherwise only recorded, and only watched entries count as seen
devices. A watched entry with a browser, system or country not seen from that person in 90 days
is pushed to them, mailed when no device takes pushes, never through the queue of background mail
and at most three times a day. A country missing on either side does not count. The mail and the
page of its link show the IP address, so the person can recognise their own network. Somebody
without any watched entry gets a silent baseline. The full admins hear of such a login when it is
at night or from abroad, and of every report, at most ten times a day together. A report revokes
the session in Redis, and the `jwt` callback ends it at its next request, revoking the refresh
token at Cevi.DB once.

What session X did: its entries in the audit log, then the entries of the same `actorId` between
its `login` and its `logout` or `session-ended`, and in Tempo `{ span.auth.session_id = "X" }` for
the requests that checked it, with `user.id` on the tRPC spans of the same person. Saves in the
admin panel carry the person, not the session, so two sessions of one person at once are told
apart by time and by Tempo only.

## Rights inside the app

The mobile number a person leaves for emergencies is in a table of its own, `EmergencyPhoneNumber`, so
that no query of a `User` carries it along. We promise its owner that only the Einsatzzentrale sees it,
and only with an alarm of theirs: `admin.getAlertReporter` is the one place that reads it for somebody
else, for `EMERGENCY_HANDLER_ROLES` alone. Do not show it in a contact list, a chat or an export.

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
