# Errors, metrics and uploads

## Errors a router throws

A router never sends a sentence. When it refuses a call the user should hear about, it throws a
reason with its parameters, through the thrower its feature builds with `createErrorThrower` from
`@/trpc/error-formatter`. The texts sit in the feature's `error-texts.ts`, which the routers and the
components share, and the browser translates the reason with
`userErrorMessage(error, locale, texts)` from `@/utils/user-error-message`. The server knows the
locale only from a cookie, and the page may be in another one. Anything thrown without a reason
reaches the user as the fallback, so an English message never does. Branch on the reason, never on
the message.

A refusal a legitimate client can trigger gets a reason, and that includes the offline outbox
replaying a send and a stale persisted cache, not only what the current UI offers. A refusal of a
call our own client never makes, like an image or a message of another chat, is
`invariantError(code, message)` from the same file, thrown from a rate-limited procedure: no text to
translate, and the tRPC route logs it at `warn`, because a hit is a client bug or someone probing. A
bare `TRPCError` stays for a missing session, a missing role in the middleware and a server fault.
Any other one predates this split; when you touch it, decide which of the two it is.

## Metrics

Metrics go through `@/lib/telemetry/metrics`: `defineCounter`, `defineUpDownCounter`,
`defineHistogram` and `defineObservableGauges`, never `metrics.getMeter()`, which ESLint blocks. The
JS metrics API has no proxy for a provider that is not registered yet, so a meter taken before
`sdk.start()` records nothing for the life of the process, and the helper binds on first use
instead. The name is the one Prometheus scrapes, because the dashboards and alerts query it: a
counter ends in `_total`, a histogram in `_seconds` or `_bytes`, and the unit follows from that.
Every histogram names its buckets for what it measures. Attribute values come from small fixed sets,
typed as a union of literals: an id, a path or an error message is a series per value. A renamed
metric or label breaks a panel in `cevi/cevi-tools-infrastructure` without an error, so change the
dashboard in the same breath.

## Browser uploads

A browser upload goes straight to the bucket through `createPresignedUploadUrl` from
`@/lib/presigned-urls`, with an `UploadPolicy` naming the allowed types and the largest size. It
signs the type and the size into the URL and picks the object name. ESLint keeps the presigner out
of every other file; a failing `no-restricted-imports` there means the upload needs a policy, not an
exception. A file too large for one request goes through `startPresignedMultipartUpload` from the
same file. Check the object again once it is uploaded, and delete it when you refuse it.
