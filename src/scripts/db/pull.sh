#!/bin/bash

# This script pulls the database state from the remote infrastructure (via the tunnel)
# and restores it into the local Docker containers.

set -e

# Ensure we are in the project root
cd "$(dirname "$0")/../../.."

# Load .env for local credentials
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

echo "----------------------------------------------------------"
echo "DB PULL: Remote -> Local"
echo "Make sure your tunnel is open (pnpm db:tunnel-prod/dev)"
echo "----------------------------------------------------------"

echo "INFO: Pulling Postgres..."
POSTGRES_ID=$(docker compose ps -q postgres)
if [ -z "$POSTGRES_ID" ]; then
  echo "ERROR: Local Postgres container is not running. Start it first with 'docker compose up -d postgres'."
  exit 1
fi
read -s -p "Enter Remote Postgres Password: " PGPASSWORD_REMOTE; echo
docker run -i --rm --network host -e PGPASSWORD=$PGPASSWORD_REMOTE postgres:17 \
  pg_dump -h localhost -p 5433 -U conveniat27 --clean --if-exists --no-owner --no-privileges conveniat27 | \
docker exec -i $POSTGRES_ID psql -U $POSTGRES_USER -d $POSTGRES_DB

echo "INFO: Pulling MongoDB..."
MONGO_ID=$(docker compose ps -q mongo)
if [ -z "$MONGO_ID" ]; then
  echo "ERROR: Local MongoDB container is not running. Start it first with 'docker compose up -d mongo'."
  exit 1
fi
read -r -s -p "Enter Remote MongoDB Password (login 'operator'): " MONGO_PASSWORD_REMOTE; echo
export MONGO_PASSWORD_REMOTE
# The config file keeps the password out of the process list. Only the `conveniat` database is
# copied: a dump of the whole server carries its logins.
docker run -i --rm --network host -e MONGO_PASSWORD_REMOTE mongo:9.0.9 sh -c '
  umask 077
  printf "password: %s\n" "$MONGO_PASSWORD_REMOTE" > /tmp/login.yaml
  exec mongodump --config /tmp/login.yaml --username operator --authenticationDatabase admin \
    --host localhost --port 27018 --db conveniat --archive' | \
docker exec -i $MONGO_ID mongorestore --archive --drop

echo "SUCCESS: Remote state pulled to local."
