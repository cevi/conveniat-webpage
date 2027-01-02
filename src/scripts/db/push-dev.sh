#!/bin/bash

# This script pushes the local database state to the remote DEVELOPMENT infrastructure.
# IT DOES NOT SUPPORT PRODUCTION FOR SAFETY REASONS.

# Ensure we are in the project root
cd "$(dirname "$0")/../../.."

echo "----------------------------------------------------------"
echo "DB PUSH: Local -> Remote DEV"
echo "Make sure your tunnel is open (pnpm db:tunnel-dev)"
echo "----------------------------------------------------------"

read -p "DANGER: This will OVERWRITE the remote DEV stack (Postgres + Mongo). Continue? (y/N) " confirm
if [[ ! $confirm == [yY] ]]; then
  echo "ABORTED."
  exit 1
fi

set -e

# Load .env
if [ -f .env ]; then
  eval "$(node -e '
    const fs = require("fs");
    if (fs.existsSync(".env")) {
      for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
        if (match) {
          const rawVal = match[2].trim().replace(/^["\x27]|["\x27]$/g, "");
          console.log(`export ${match[1]}=${JSON.stringify(rawVal)}`);
        }
      }
    }
  ')"
else
  echo "ERROR: .env file not found!"
  exit 1
fi

echo "INFO: Pushing Postgres to Dev..."
POSTGRES_ID=$(docker compose ps -q postgres)
if [ -z "$POSTGRES_ID" ]; then
  echo "ERROR: Local Postgres container is not running. Start it first with 'docker compose up -d postgres'."
  exit 1
fi
read -s -p "Enter Remote Dev PG Password: " PGPASSWORD_REMOTE; echo
docker exec -i $POSTGRES_ID pg_dump -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --no-owner --no-privileges | \
docker run -i --rm --network host -e PGPASSWORD=$PGPASSWORD_REMOTE postgres:18 \
  psql -h localhost -p 5433 -U conveniat27 -d conveniat27

echo "INFO: Pushing MongoDB to Dev..."
MONGO_ID=$(docker compose ps -q mongo)
if [ -z "$MONGO_ID" ]; then
  echo "ERROR: Local MongoDB container is not running. Start it first with 'docker compose up -d mongo'."
  exit 1
fi
read -r -s -p "Enter Remote Dev MongoDB Password (login 'operator'): " MONGO_PASSWORD_REMOTE; echo
export MONGO_PASSWORD_REMOTE
# The config file keeps the password out of the process list. Only the `conveniat` database is
# copied: a dump of the whole server carries its logins, and restoring those with --drop
# replaces the ones on dev, which locks the website out.
docker exec -i $MONGO_ID mongodump --db conveniat --archive | \
docker run -i --rm --network host -e MONGO_PASSWORD_REMOTE mongo:9.0.9 sh -c '
  umask 077
  printf "password: %s\n" "$MONGO_PASSWORD_REMOTE" > /tmp/login.yaml
  exec mongorestore --config /tmp/login.yaml --username operator --authenticationDatabase admin \
    --host localhost --port 27018 --nsInclude "conveniat.*" --archive --drop'

echo "SUCCESS: Local state pushed to remote DEV."
