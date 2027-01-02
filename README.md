# conveniat27 - Official Website

[![Visit Live Site](https://img.shields.io/badge/Live%20Site-conveniat27.ch-blue)](https://conveniat27.ch)

This repository contains the source code for the official website as well as the official app of conveniat27, built with
Next.js and Payload CMS.

## Table of Contents

- [Core Technologies](#core-technologies)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Key Concepts](#key-concepts)
- [Database Maintenance](#database-maintenance)
- [SSH Tunneling / Troubleshooting](#ssh-tunneling--troubleshooting)
- [License](#license)

## Core Technologies

- **Framework:** [Next.js](https://nextjs.org/) (App Router)
- **TRPC:** [tRPC](https://trpc.io/) (for type-safe API routes)
- **CMS:** [Payload CMS](https://payloadcms.com/) (Headless, Self-hosted)
- **Language:** [TypeScript](https://www.typescriptlang.org/) (with strict type checking)
- **UI:** [React](https://react.dev/), [shadcn/ui](https://ui.shadcn.com/),
  [Tailwind CSS](https://tailwindcss.com/), [Headless UI](https://headlessui.com/)
- **Icons:** [Lucide React](https://lucide.dev/)
- **Database:** [MongoDB](https://www.mongodb.com/) (self-hosted),
  [SeaweedFS](https://seaweedfs.com/) (S3-compatible object storage, self-hosted),
  [PostgreSQL](https://www.postgresql.org/) (self-hosted)
- **PWA:** [Serwist](https://serwist.pages.dev/) (for Service Worker management)
- **Code Quality:** [ESLint](https://eslint.org/), [Prettier](https://prettier.io/)
- **Development Environment:** [Docker](https://www.docker.com/) (Devcontainer)

## Prerequisites

Ensure you have the following installed on your system:

- [Git](https://git-scm.com/)
- [Docker](https://www.docker.com/) & Docker Compose
- An IDE that supports Devcontainers (e.g., [VS Code](https://code.visualstudio.com/) with the Dev Containers
  extension, [WebStorm](https://www.jetbrains.com/webstorm/)).

## Getting Started

### Launch Project Locally (Devcontainer Recommended)

1. Clone the repository
2. Copy the `.env.example` file to `.env` and fill empty values.
3. Open the project using the provided devconatiner inside your IDE (VSCode or Webstorm are tested).
4. Start Developing using the following commands:
   ```bash
   docker compose up --build
   ```
   The above command launches a local development server with hot-reloading enabled.
   You can open the website on `http://localhost:3000`.

### Local Development Commands

- **Install Dependencies:** `pnpm install`
- **Start Development Server:** `docker compose up --build` (this uses the default `dev` profile defined in `.env`)
- **Stop Development Server:** `docker compose down`
- **Clear Database & Volumes:** To completely reset the database and remove Docker volumes (useful for reseeding):
  ```bash
  docker compose down --volumes
  ```
  After running this, you'll need to restart the server with `docker compose up --build` to re-initialize and
  potentially re-seed the database based on Payload's configuration.
- **Clear the Turbopack Cache:** Compiled pages stay in the `next-cache` volume, so a restart does not compile them
  again. If the dev server serves something stale, run `docker compose down` and
  `docker volume rm <project>_next-cache`; this keeps the databases.
- **Postgres Schema:** The dev container applies the Prisma migrations when it starts (`prisma migrate deploy`), the
  same way CI and the deployments do. A schema change therefore needs its migration, see
  [Migrate Production Database](#migrate-production-database). A local Postgres created by the earlier
  `prisma db push` setup has no migration history, and the container stops with Prisma's error `P3005`. Remove that
  volume once with `docker compose down` and `docker volume rm <project>_postgres-18-data` (`docker volume ls` shows the
  name); this drops the local chat data only.
- **Postgres Version:** Postgres cannot read the files of another major version, so the volume carries the version in its
  name. After a move to a new major version the local Postgres starts empty; fill it with `pnpm db:seed`, which resets
  all local databases, or with `pnpm db:pull`. `docker volume rm <project>_postgress-data` removes the data of
  version 17.

### Observability Stack

The project includes an optional observability stack (Prometheus, Grafana, Loki, Tempo).
To start the project with these tools enabled locally:

```bash
docker compose --profile observability up --build
```

### Accessing the Payload Admin Panel

Once the development server is running, you can typically access the Payload CMS admin interface at:
`http://localhost:3000/admin` (or your configured admin route)

## Project Structure

The project structure is influenced by Next.js App Router conventions and principles from Bulletproof React, emphasizing
modularity and maintainability.

### Folder Overview

```plaintext
public/         # Static assets (images, fonts, etc.)
src/
|
+-- app/              # Next.js App Router: Layouts, Pages, Route Handlers
|   |-- (entrypoint)/ # Entrypoint for the APP (manually localized)
|   |-- (payload)/    # Routes related to Payload Admin UI
|   |-- (frontend)/   # Routes for the main website frontend / app
|
+-- components/       # Globally shared React components
|
+-- config/           # Global application configurations (e.g., exported env vars)
|
+-- features/         # Feature-based modules (self-contained units of functionality)
|   |-- service-worker/ # Serwist service worker logic
|   |-- payload-cms/    # Payload CMS specific configurations, collections, globals, hooks
|   +-- ...             # Other features
|
+-- hooks/            # Globally shared React hooks
|
+-- lib/              # Globally shared utility functions, libraries, clients
|
+-- types/            # Globally shared TypeScript types and interfaces
|
+-- utils/            # Globally shared low-level utility functions
```

### Feature-Based Modularity

- Most application logic resides within the `src/features` directory.
- Each sub-directory in `src/features` represents a distinct feature (e.g., `chat`, `map`, `payload-cms`).
- **Encapsulation:** Code within a feature folder should primarily relate to that specific feature.
- **Structure within Features:** A feature can internally have its own `components`, `hooks`, `api`, `types`, `utils`
  subdirectories, scoped to that feature.
- **Import Restrictions:** ESLint rules (`import/no-restricted-paths` in `eslint.config.mjs`) enforce unidirectional
  dependencies:
  - `app` can import from `features` and shared directories (`components`, `hooks`, etc.).
  - `features` can import from shared directories but _cannot_ import from `app`.
  - Features generally should _not_ import directly from other features, promoting loose coupling. Exceptions are
    explicitly defined (e.g., `payload-cms` and `next-auth` can be imported more broadly).
  - Shared directories (`components`, `hooks`, `lib`, `types`, `utils`) should not import from `app` or `features`.
- **Payload CMS Exception:** The `payload-cms` feature is central and can be imported by other parts of the application
  as it defines the core data structures / content types used throughout the app.

This structure aids scalability, maintainability, and team collaboration by keeping concerns separated.

## Key Concepts

### Page Rendering

A core aspect of this project is that most frontend pages are generated based on data managed within Payload
CMS.

1. **CMS Configuration (`src/features/payload-cms/payload.config.ts`, `src/features/payload-cms/settings`):** Defines
   data structures (Collections, Globals) and their fields. Collections might represent page types, blog posts, etc.
2. **Routing (`src/app/(frontend)/[locale]/(payload-pages)/[...slugs]/page.tsx`):** This dynamic route catches most
   frontend URL paths.
3. **Route Resolution:** The application resolves the incoming URL (`slugs`) against Collections and Globals defined in
   Payload CMS (via the `src/features/payload-cms/routeResolutionTable.ts`).
4. **Layout & Component Mapping:** Once the corresponding CMS data is found for a URL, a specific page layout (
   `src/features/payload-cms/page-layouts`) is rendered. Complex CMS fields (like Blocks or Rich Text) are mapped
   to React components using converters (`src/features/payload-cms/converters`).

To improve performance, calls to Payload CMS are cached server-side using Next.js `'use cache'` functionality.

### Live Preview Architecture

Payload CMS's built-in Live Preview is supported by bypassing the Next.js cache when the `?preview=true` search parameter is present.
Unlike the standard Payload documentation recommendations, this project avoids using Next.js `draftMode()` completely. Because the frontend and the Payload Admin UI share the same robust Next.js application (same domain), enabling `draftMode()` would propagate the `__prerender_bypass` cookie to the Admin Panel, globally disabling caching and severely downgrading the Payload UI performance.

Instead, the `preview` search parameter acts as a manual trigger within server components (like `GenericPage`) to swap from `'use cache'` memoized database functions into direct, uncached Payload database fetches, enabling real-time iframe updates while keeping the rest of the Admin Panel fast. Both admin previews and token-based shared preview links utilize stateless URL parameters (`?preview=true` and `?preview-token=...`) instead of stateful Next.js draft mode cookies.

#### Preview Mode Activation

The preview bar (the dark banner at the top of the frontend) is **not** shown to every admin by default. It is gated behind a **session cookie** (`payload-admin-visited`):

1. **Cookie is set** when an admin visits any page under `/admin` (via the `SetPreviewSessionCookie` client component in the admin layout).
2. **Banner appears** on the frontend only if the session cookie is present AND the user has admin panel access.
3. **Dismissing the banner** (via the ✕ button) deletes the session cookie, hiding the banner until the admin visits `/admin` again.
4. **Browser close** clears the session cookie automatically (no `max-age` / `expires`).

This design ensures that admins browsing the public site are not distracted by preview controls unless they have actively entered the admin panel during their current session.

#### Guest Preview Links

External reviewers without admin accounts can preview draft content via **signed preview tokens** (`?preview=true&preview-token=...`). These tokens are validated server-side (JWT-style) and are independent of the session cookie mechanism.

A token is signed for one document and opens the draft of that document only. The id is read from the token, never from the URL, and every page layout compares it with the document it resolved before it renders. Any other draft answers with the "preview is not available" page.

### Redis

Production runs two Redis instances. `redis` (`REDIS_URL`) holds the state: locks, revoked sessions, rate limits and the time each cache tag was last flushed. It evicts nothing and writes every change to disk. `redis-cache` (`CACHE_REDIS_URL`) holds only the `'use cache'` entries, evicts the least recently used ones when it is full, and starts empty. Never store anything else there. Without `CACHE_REDIS_URL` both share `REDIS_URL`.

### Caching in Development

In development mode (`NODE_ENV=development`), the custom cache handler (Redis/FileSystem) is **disabled**. Next.js uses its default in-memory cache in development.

### Progressive Web App (PWA)

This application utilizes [Serwist](https://serwist.pages.dev/) (`@serwist/next`) to implement Service Worker
functionality, enabling PWA features:

- **Offline Access:** Pre-cached pages (like the `/~offline` page) and potentially other assets allow basic
  functionality
  when the user is offline.
- **Caching:** Improves performance by caching assets and network requests.
- **Reliability:** Provides a more resilient user experience on flaky networks.

### Service Worker in Development

By default, the Service Worker is **disabled** during local development (`docker compose up`) to prevent caching issues
with Hot Module Replacement (HMR).

To enable the Service Worker locally and simulate a production-like environment (including file watching and
rebuilding), use the `service-worker` profile:

```bash
docker compose --profile service-worker up --watch --build
```

This uses `docker watch` to sync file changes and trigger rebuilds, leveraging the Turbopack file system cache for
faster subsequent builds.

## Code Quality & Conventions

Maintaining code quality and consistency is crucial.

### TypeScript Strictness

The project enforces strict TypeScript settings (`tsconfig.json`), including:
`strict`, `strictNullChecks`, `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, etc. This helps
catch errors at compile time and improves code reliability.

### Linting and Formatting

- **ESLint (`eslint.config.mjs`):** Used for identifying and reporting on patterns in JavaScript/TypeScript code.
  Includes rules from `eslint:recommended`, `typescript-eslint`, `unicorn`, `react-hooks`, `next/core-web-vitals`, and
  custom rules for conventions and import restrictions.
- **Prettier:** Used for automatic code formatting to ensure a consistent style. It runs on its own with
  `pnpm prettier`; `eslint-config-prettier` only switches off the ESLint rules that would fight it.
- **Run Checks:**
  ```bash
  # Run type checking
  pnpm typecheck

  # Run ESLint checks and fix issues
  pnpm lint

  # Run all local checks (Typecheck, and Prettier, ESLint and Tests for the changed files)
  pnpm verify
  ```

### Import Restrictions

As mentioned in the [Project Structure](#project-structure) section, ESLint rules strictly enforce module boundaries to
maintain a clean and understandable architecture. Path aliases (`@/*`, `@payload-config`) defined in `tsconfig.json` are
used for cleaner imports.

## UI Component Library

- **[shadcn/ui](https://ui.shadcn.com/):** Provides beautifully designed, accessible components built on Radix UI and
  Tailwind CSS. Components are typically copied into the project (`src/components/ui`) rather than installed as a
  dependency.
- **[Headless UI](https://headlessui.com/):** Used for unstyled, accessible UI components providing underlying logic for
  elements like modals, dropdowns, etc.
- **[Lucide React](https://lucide.dev/):** Provides a wide range of clean and consistent SVG icons.

## Environment Variables

- Configuration is managed via environment variables.
- `.env.example` serves as a template listing the required variables.
- Create a `.env` file (copied from `.env.example`) for local development. **Never commit `.env` files to Git.**
- Populate `.env` with necessary credentials (database URLs, API keys, secrets, etc.).

## Build Production Bundle

The easiest way to build the page into a production ready bundle is to build the same image
the deployment runs. This builds the Next.js application and Payload CMS in one step.

```bash
docker build -t conveniat27-webpage .
```

`docker-compose.prod.yml` is not this. It is a copy of the deployed stack, kept so the
deployment can be read alongside the code, and it names host paths that only exist on the
server.

However, you can also build the application manually using the following commands.
Please ensure that you have deleted `node_modules`, `src/lib/prisma/*`, and `.next`
before running the commands to ensure a clean build.

Also make sure that you DON'T have any `.env` file in the root of the project, as this will
cause issues with the build process.

```bash
# Export environment variables
export $(grep -v '^#' .env | grep '^NEXT_PUBLIC_' | xargs)
export BUILD_TARGET="production"
export NODE_ENV="production"
export DISABLE_SERVICE_WORKER="true" # speeds up build process (optional)

# Install dependencies
pnpm install

# Create build info file
bash create_build_info.sh

# Generate Prisma client
npx prisma generate --no-hints

# Build the Next.js application, including the cache handler bundle next.config.ts resolves
pnpm build
```

### Analyse Bundle Size

`next analyze` compiles the production bundle with Turbopack and serves an interactive report of its
modules and chunks. It does not produce a build you can run.

```bash
pnpm analyze
```

## Git Workflow

We follow a standard Git workflow for managing changes:

1. **Branching:** Create a new branch for each (bigger) feature or bug fix.
   - Use descriptive names (e.g., `feature/new-header`, `bugfix/fix-footer`).
   - For small changes, you can commit directly to the `dev` branch.
   - For larger features, create a feature branch from `dev` and merge it back when complete.
   - You are allowed to force push to your feature branches. However, if multiple developers are collaborating on the
     same feature branch, always coordinate and communicate with your teammates before force pushing, as it can
     overwrite others' work. Avoid force pushing to `dev`, and never force push to `main`.
2. **Pull Requests:** When ready, open a pull request (PR) against the `dev` branch.
   - Ensure the PR description is clear about the changes made.
   - Request reviews from team members.
   - Once approved, we merge the PR into `dev`.
3. **Releases:** When ready to deploy, merge `dev` into `main` through a pull request.
   - We do not use squash merging for releases, instead, we use regular merging to preserve commit history.
   - release-please then opens or updates the release pull request, titled `chore(main): release x.y.z`. Merging it
     writes the changelog, creates the tag and the GitHub release, and the release is what builds the production images.
   - `feat:` titles make a minor release, `fix:`, `perf:` and `chore(deps):` a patch, and a `!` or a `BREAKING CHANGE:`
     footer a major, while other types such as `docs:`, `refactor:`, `ci:` and plain `chore:` release nothing.
   - Dependabot security updates always target `main`. Merge them as they come. They wait in the release pull request
     until the next release.
   - After every release, we merge `main` back into `dev`, so `dev` carries the new version and the changelog.
   - We may squash merge features into `dev` to keep the history clean.
4. **Hotfixes:** For urgent fixes, create a hotfix branch from `main`, apply the fix, and merge it into `main` through a
   pull request. Merging the release pull request afterwards ships it, then merge `main` back into `dev`. Hotfix
   branches should be named like `hotfix/fix-issue`.

### Pre-Commit Hook

To use the linter to clean up the staged files, install the pre-commit hook:

```
git config core.hooksPath .githooks
```

## Migrate Production Database

The following commands are used to generate and apply migrations to the postgreSQL database.
Here you can find
an [in-depth guide](https://www.prisma.io/docs/orm/prisma-migrate/understanding-prisma-migrate/mental-model) on how to
use Prisma Migrate.

```bash
###############################################
# Generate and apply migrations to remote databases
###############################################
# 1. Establish SSH Tunnel (separate terminal)
pnpm db:tunnel-dev # or pnpm db:tunnel-prod

# 2. Set password (for the remote database)
export DB_PASSWORD=

# 3. Connect via the tunnel on localhost:5433
# (Note: 5433 is used for the tunnel, 5432 is for your local instance)
export CHAT_DATABASE_URL="postgres://conveniat27:$DB_PASSWORD@localhost:5433/conveniat27"

# for konekta
pnpm db:tunnel-konekta
export DB_PASSWORD=
export CHAT_DATABASE_URL="postgres://konekta:$DB_PASSWORD@localhost:5433/konekta"

# Check status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema

# Create/Apply migrations
npx prisma migrate dev # for dev
npx prisma migrate deploy # for prod
```

### Database Maintenance

If you see warnings about **collation version mismatch** (e.g.,
`The database was created using collation version 2.36, but the operating system provides version 2.41`), you need to
update the collation version to match the current OS.

Run the following SQL command against the database:

```sql
ALTER
DATABASE conveniat27 REFRESH COLLATION VERSION;
```

SSH into the server and run the following command to execute the SQL command:

### Production (conveniat.ch)

If asked for a password for the user conveniat27, use the production database password.

```bash
docker run --rm -it --network conveniat_backend-net postgres:18 \
  psql -h conveniat_postgres -U conveniat27 -d conveniat27 -c "ALTER DATABASE conveniat27 REFRESH COLLATION VERSION;"
```

### Development (conveniat27.cevi.tools)

If asked for a password for the user conveniat27, use the development database password.

```bash
docker run --rm -it --network conveniat-dev_backend-net postgres:18 \
  psql -h conveniat-dev_postgres -U conveniat27 -d conveniat27 -c "ALTER DATABASE conveniat27 REFRESH COLLATION VERSION;"
```

### Interactive SQL Console

To open an interactive `psql` shell (instead of running a single command), simply omit the `-c` argument:

**Production:**

```bash
docker run --rm -it --network conveniat_backend-net postgres:18 \
  psql -h conveniat_postgres -U conveniat27 -d conveniat27
```

**Development:**

```bash
docker run --rm -it --network conveniat-dev_backend-net postgres:18 \
  psql -h conveniat-dev_postgres -U conveniat27 -d conveniat27
```

### Connect from Localhost

To directly connect to the database from your local machine, use the provided script to open an **SSH Tunnel**. This
tunnel supports both Postgres (local 5433) and MongoDB (local 27018).

#### Open Tunnel:

The tunnel runs in the foreground and forwards traffic to the remote infrastructure.

```bash
pnpm db:tunnel-prod  # For Production
pnpm db:tunnel-dev   # For Development
pnpm db:tunnel-konekta  # For konekta.ch
```

#### MongoDB login

The deployed MongoDBs need a login, the local one does not. From a laptop, use the login `operator`; every instance has
its own password, which is in the password manager. `mongosh` asks for it:

```bash
docker run --rm -it --network host mongo:9.0.9 \
  mongosh 'mongodb://operator@localhost:27018/conveniat?authSource=admin'
```

#### Migrations

A deployed instance runs its pending Payload migrations itself when it starts. To look at them or run them from a
laptop, open the tunnel and pass the login in `DATABASE_URI`. `read` keeps the password out of the shell history:

```bash
read -rs MONGO_PASSWORD
DATABASE_URI="mongodb://operator:$MONGO_PASSWORD@localhost:27018/conveniat?authSource=admin" \
  pnpm payload migrate:status
```

### Synchronize Database

You can easily sync the entire database state (Postgres + MongoDB) between your local environment and the remote
servers.

#### Pull (Remote -> Local)

Copies the state from the remote database to your local Docker instance.

1. Open a tunnel (see above).
2. Run the pull command:
   ```bash
   pnpm db:pull
   ```
3. Follow the prompts for the remote database passwords.

#### Push (Local -> Remote DEV)

Updates the remote **Development** state with your local data. **Safety confirmation required.**

1. Open the **dev** tunnel: `pnpm db:tunnel-dev`.
2. Run the push command:
   ```bash
   pnpm db:push-dev
   ```

### SSH Tunneling / Troubleshooting

If you encounter errors when opening a tunnel, follow these steps:

#### "Bind for 127.0.0.1:5433 failed: port is already allocated"

This usually happens because a previous tunnel container is still running on the remote host. The updated commands above
automatically attempt to stop the existing container (`db-tunnel-prod` or `db-tunnel-dev`) before starting a new one.

#### Manual Cleanup

If the automatic stopping fails, SSH into the host and run:

```bash
docker rm -f db-tunnel-prod  # or db-tunnel-dev
```

#### Signal Propagation

The scripts use the `-t` flag in SSH and `--init` flag in Docker to ensure that when you press `Ctrl+C` on your local
machine, the signal is propagated correctly to the remote container, allowing it to exit and clean itself up (via
`--rm`).

**How this works:**

- The tunnel script starts a forwarder container on the manager node.
- It maps local ports (`5433` for PG, `27018` for Mongo) to the manager, which in turn forwards to the internal network.
- The sync scripts use `pg_dump`/`psql` and `mongodump`/`mongorestore` to stream data over these ports.
- Your local machine tunnels to the manager's mapped ports.

## License

This project is licensed under the [MIT](LICENSE.md) License — see the `LICENSE` file for details.
