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

Who changed a right, read personal data, was refused it, opened a private chat, logged in, or
saved something in the admin panel is in the audit log, `payload-cms/audit-log`, read at
`/admin/audit-log`. Every entry holds the time in UTC, the person and the roles they had then, the
way in (`admin`, `app`, `mcp`, `login`), the trace id of the request, and the outcome: `done`,
`failed`, or `denied`. Where the request came from is kept like for a login, see "Logins and
sessions": the entry holds the network of the address and the browser in `details.origin`, and the
full address goes to `AuditAddress` for 90 days.

`auditLogPlugin` covers every collection and global, so a new one needs nothing for its saves. Its
reads need a decision: `COLLECTION_PERSONAL_DATA` in `personal-data.ts` says of every collection
whether it holds personal data, and one that is missing counts as if it did. For those, every read
under somebody's rules is an entry (`overrideAccess` is our own code and is left out): a document
once an hour per person, a list on every request with how many it showed, how many matched, up to
1000 of their ids, the page, the limit, the sort and the filter with each value replaced by a hash,
and the pages of an export of the import-export plugin as `exported`. Their files are recorded
when they are served, and a 401 or 403 of Payload on them is an entry with the outcome `denied`.

The procedures of the app that show people other than the caller are in
`PERSONAL_DATA_PROCEDURES` of `src/trpc/middleware/audit-personal-data.ts`, with the paths of the
answer where the ids of the people are. Each answer is an entry with those ids, except the same
answer to the same person within the hour, which shows nobody new; a `FORBIDDEN` or `UNAUTHORIZED`
of one of them is a refusal. A new procedure that shows people goes in there, and names the
Postgres models it reads them from. `PRISMA_MODEL_PERSONAL_DATA` says of every model whether it
holds personal data and how its reads are accounted for, and `personal-data-coverage.test.ts`
fails for a model nobody decided on, and for an `audited` model no procedure names, like
`collection-personal-data.test.ts` for a collection. `admin.getAlertReporter` writes its own entry, which says whether the emergency number was
shown. Form files served by `/api/form-file` are recorded there. A page of the admin panel that
shows people outside Payload's collections, like `/admin/sessions` and `/admin/blocked-people`,
calls `recordPeopleShown` with their ids, and its model is `admin-page`. Refusals are counted per person
or address and place in Redis, and within an hour only the first, the tenth, the hundredth and so
on are written, each with the count, so a scanner cannot fill the table.

What goes around Payload's own operations needs its own entry: an endpoint that hands out billing
data goes through `auditedBillingEndpoints`, and a change of rights through `withAuditEvent`,
which writes the entry first and refuses the change when it cannot. Those two, a bill file and the
export of the log fail closed; every other entry fails open: reads and refusals are queued and
written in batches a moment later by `queueAuditEvent`, and an entry that cannot be made or
written is logged and counted in `audit_log_write_failures_total`, never thrown at the request.
Every request with a valid MCP key is an entry as well, reads and refused ones included, written
by `mcp-audit-log.ts` before anything runs; a new tool of ours goes into the list there. The
requests without a valid key are only counted, by `mcp-refused-requests.ts`, and get one entry an
hour together. A private chat reaches somebody who is not a member of it through `openPrivateChat`
alone, which takes a reason, writes the entry and only then answers with the messages: nothing
else, the live stream included, may hand a private chat to an admin. A feature flag gets an entry
each time it is switched, `switched-on` or `switched-off` as its page shows it; a switch works
while the log does not, because it is there for emergencies.

An entry holds ids, counts and the names of fields, never a value or a search text; where a
request came from is the one thing it keeps about a person beyond ids, and the explanation typed
for a private chat the one free text. A new kind of entry is a new literal in `audit-events.ts`,
not a migration. Every entry also goes to Loki as a log line of `audit-log.event` at `info`,
whatever `LOG_LEVEL` says, with the same ids and the full address but without the typed
explanation; it carries the trace id like every log line. Loki keeps it for less than 90 days. An
entry still queued when a replica stops is in Loki only.

### Reading it after a breach

Find the attacker's entries by person or time on the page, or in Loki: datasource
`loki-conveniat27-prod`, filter `| logger_name="audit-log.event"`, the address is
`client_address`. The filter "ID" finds a person both as the target of an entry and among the ids
of a list. The export as CSV holds the ids of every entry; the people an attacker saw are the union
of the target ids and the `ids` of their `opened`, `listed` and `exported` entries, and `count`
says when a list held more than the 1000 ids it names. An id of `app/wristband.getHofWristbandList`
is a bill participant, an id of `admin/blocked-people` a Cevi.DB id, an id of `collections/<slug>`
a document of that collection, every other id a user. A trace id leads to the request in Tempo, which keeps a quarter of them for seven days, and
the time and address to the access log of Traefik.

### Protecting the audit log

The table refuses updates, and deletes before two years, by a trigger. It belongs to the role
`audit_log_owner`, which nobody logs in as; the app writes through the role `audit_log_writer`,
which may insert and select and call `audit_event_delete_expired`, the one way to delete. Only the
owner of a table may turn off or drop its trigger. A superuser may do anything, so the app must
connect as a role of its own that is no superuser and no member of `audit_log_owner`, and
migrations run as the superuser. A migration that changes `AuditEvent` has to run as a superuser.
`AuditAddress` stays the app's, because its rows go after 90 days.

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
and go with the log after two years. The full address sits in its own table, `AuditAddress`, for
90 days (`AUDIT_ADDRESS_DAYS`, as long as GitHub's security log shows it), and the nightly cleanup
of the audit log deletes it: the audit log refuses updates, so it cannot hold a value that has to
go earlier. The admin panel shows the full address while it is there, the network after. Whether a
device is new is decided on the families and the country, so a browser update or a new address
at home stays silent. The country comes from DB-IP's IP to Country Lite (CC BY 4.0), which the
image fetches at build time; the report page names the source, as the licence asks.

Logins that start admin mode are watched (`login-watch.ts`), by somebody `getAdminPanelGroupIds`
lets in, a group given a single entry included. Logins in the app and on the website are only
recorded, and only watched logins count as seen devices. A watched login with a browser, system or
country not seen from that person in
90 days is pushed to them, mailed when no device takes pushes, never through the queue of
background mail and at most three times a day. A country missing on either side does not count.
The mail and the page of its link show the IP address, so the person can recognise their own
network; the stored copy of the mail in `outgoing-emails` keeps the network only. Somebody without
any watched login gets a silent baseline. The full admins hear of such a login when it is at night
or from abroad, and of every report, at most ten times a day together. A report revokes the
session in Redis, and the `jwt` callback ends it at its next request, revoking the refresh token
at Cevi.DB once.

Cevi.DB hands out a new refresh token at every refresh and refuses the old one. When it refuses a
refresh token younger than its lifetime, another copy of the session cookie refreshed first, so
the session is revoked in Redis and every copy ends (`reason: 'reused'`). A cookie that only lost
a response ends as it would anyway.

A logout revokes the session in Redis as well, because only its answer removes the cookie and the
answer can get lost. The same request ends the push subscriptions of the device, which the cookie
`signing-out-device` names. While a device sends that cookie, every replica asks Redis about its
session instead of trusting its last look for a minute.

What session X did: its entries in the audit log, then the entries of the same `actorId` between
its `login` and its `logout` or `session-ended`, and in Tempo `{ span.auth.session_id = "X" }` for
the requests that checked it, with `user.id` on the tRPC spans of the same person. Saves in the
admin panel carry the person, not the session, so two sessions of one person at once are told
apart by time and by Tempo only.

## Blocked people

A full admin blocks a person on their page under `/admin/collections/users`, and
`/admin/blocked-people` lists everybody who is blocked. A block is a row of `UserBlock` in Postgres
(`src/features/next-auth/user-blocks`), keyed by the Cevi.DB id, so it outlives a merge of two
users, and a merge blocks both ids when one of them is. It has no end date and ends when a full
admin takes it back. Nobody can block themselves. The `signIn` callback refuses the login and the
`jwt` callback ends running sessions; the chat stream, the push queue and the MCP keys ask for
themselves, because none of them goes through the session callbacks again. Whatever else you let run
on a stored user has to ask `isUserBlocked` too. Every replica keeps the list in memory and reads it
again after ten seconds. While Postgres is down the last list counts, so an outage logs nobody out.
A replica that never read the list refuses new logins until it has. The reason is in the row alone,
for the full admins: the blocked person reads a fixed text with the support address, and the entries
`user-blocked` and `user-unblocked` leave the reason out. What the person wrote, booked and signed
up for stays.

## Admin mode

The Auth.js session lasts for days and serves the app; admin mode is a second session on the
server for the office work (`src/features/next-auth/admin-mode`). Only a Cevi.DB login that the
admin panel asked for starts it: "Admin-Login starten" posts to `/api/auth/admin-mode`, which keeps
a one-time request in Redis and a cookie for five minutes, and sends the login with
`prompt=login`, so Cevi.DB asks for the password. The callback opens a row of `AdminSession` in
Postgres and puts its id into the new token (`admin_session_id`); a fresh browser needs that one
login only. Cevi.DB sends no `auth_time`, so the fresh password cannot be proven, only asked for.
Admin mode lasts `ADMIN_MODE_HOURS` (8) and ends after `ADMIN_MODE_IDLE_MINUTES` (60) without a
request, with "Admin-Login beenden", the logout, a report, or when Cevi.DB gives no role of the
admin panel any more. Every request with the id reads the row from Redis, Postgres when Redis does
not have it, and counts as without admin mode when neither answers. A use from another country than
the login is an entry and an alert to the full admins, and the session goes on. Ended rows are
deleted 90 days after they ran out. `/admin/sessions`, linked from the menu in the header, lists the open
sessions with a button that ends each with the reason `revoked`: somebody in admin mode sees their
own, a full admin everybody's, and the entry names the full admin who ended somebody else's.

Without admin mode the session and Payload leave groups out, in the two places a request learns
them (`admin-mode-groups.ts`): `session.user.group_ids` lacks `OFFICE_ROLES` and groups given single
entries, and Payload's `req.user.groups` lacks every group of the admin panel, so `/admin`, the REST
and GraphQL API and Payload's endpoints need admin mode for every role. A group is left out with the
single entries given to it, but a role that needs no admin mode stays, because the checks in
`roles.ts` read it from every group of the person: ask a role there, never a group id. What a role needs admin
mode for is one table, `ADMIN_MODE_NEEDED_FOR`, and a new role fails the type check until it says so. A page that
refuses somebody who only lacks admin mode says that, see `lacksOnlyAdminMode` and the Hof dashboard. The duties, Einsatzzentrale,
Sicherheit, LVZ, material team and Helferpool, come from their own groups and work in the app
without it; the duty lists in `roles.ts` leave the full admins out, and a full admin with a duty is
in its group. Read the acting person's roles from the session or `req.user`, never from a user you
loaded yourself, or the check skips admin mode. Who belongs to a group reads
`session.user.member_group_ids`: the pages restricted to groups, the audiences of the concept pages
and the Höfe. Who belongs to a role, like a channel's audience or who is alerted, reads the stored
users, which keep their groups. The entries `admin-mode-started`, `admin-mode-ended` with its
reason and `admin-mode-country-changed` stand on the app session, next to its login.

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
