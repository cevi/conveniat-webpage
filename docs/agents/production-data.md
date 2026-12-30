# Production data

conveniat27.ch holds the real camp. The first Leitende get the app at the beginning of March 2027, and
nothing somebody tried out may be left in it by then.

## Tests stay off production

Test on your local stack or on the test environment, `conveniat27.cevi.tools`. This holds for every
test, also for a rehearsal with people at a retraite: move the programme, the Schichteinsätze or the
story to the days of the rehearsal there, never on production.

On production the programme, the Schichteinsätze and the story stand on the days of the camp in
summer 2027. An entry on another day is a leftover of a test.

## Writing to production

Only when the maintainer asked for exactly that change:

1. Take a backup and restore it once into a throwaway container.
2. Run the script without writing first and read what it would change.
3. Keep the ids of what it created, changed and deleted, next to the backup.
4. Export the result and compare it with the plan.
