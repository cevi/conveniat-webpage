-- AlterTable
ALTER TABLE "AuditEvent" ADD COLUMN     "traceId" TEXT;

-- CreateIndex
CREATE INDEX "AuditEvent_traceId_idx" ON "AuditEvent"("traceId");

-- The full address of every kind of entry
ALTER TABLE "LoginAddress" RENAME TO "AuditAddress";
ALTER TABLE "AuditAddress" RENAME CONSTRAINT "LoginAddress_pkey" TO "AuditAddress_pkey";
ALTER INDEX "LoginAddress_createdAt_idx" RENAME TO "AuditAddress_createdAt_idx";

-- The audit log belongs to a role nobody logs in as. Whoever only holds `audit_log_writer` may add
-- and read entries, and delete those past their retention through `audit_event_delete_expired`,
-- but can neither change nor delete one, nor turn off or drop the trigger that refuses it, which
-- only the owner of a table may. A superuser can still do anything, so the app must not connect as
-- one: see "Protecting the audit log" in `docs/agents/access-and-audit.md`.
DO $$
DECLARE
  previous_owner NAME;
BEGIN
  IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'Run this migration as a superuser: it hands the audit log to the role audit_log_owner';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'audit_log_owner') THEN
    CREATE ROLE audit_log_owner NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'audit_log_writer') THEN
    CREATE ROLE audit_log_writer NOLOGIN;
  END IF;

  -- whoever owned the table so far is the app, unless it connects as a superuser, and goes on writing
  SELECT tableowner INTO previous_owner
    FROM pg_tables WHERE schemaname = current_schema() AND tablename = 'AuditEvent';
  EXECUTE format('GRANT audit_log_writer TO %I', previous_owner);
END
$$;

-- Deletes what is older than the retention and returns how many; the trigger checks the age again.
CREATE FUNCTION "audit_event_delete_expired"(cutoff TIMESTAMP(3)) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path FROM CURRENT AS $$
DECLARE
  deleted INTEGER;
BEGIN
  DELETE FROM "AuditEvent"
    WHERE "createdAt" < LEAST(cutoff, (now() AT TIME ZONE 'UTC') - INTERVAL '2 years');
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

ALTER TABLE "AuditEvent" OWNER TO audit_log_owner;
ALTER FUNCTION "audit_event_append_only"() OWNER TO audit_log_owner;
ALTER FUNCTION "audit_event_delete_expired"(TIMESTAMP(3)) OWNER TO audit_log_owner;

REVOKE ALL ON TABLE "AuditEvent" FROM PUBLIC;
GRANT SELECT, INSERT ON TABLE "AuditEvent" TO audit_log_writer;
REVOKE ALL ON FUNCTION "audit_event_append_only"() FROM PUBLIC;
REVOKE ALL ON FUNCTION "audit_event_delete_expired"(TIMESTAMP(3)) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "audit_event_delete_expired"(TIMESTAMP(3)) TO audit_log_writer;
