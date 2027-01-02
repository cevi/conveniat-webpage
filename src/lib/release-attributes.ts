/** What `create_build_info.sh` writes for a part of the build identity it could not find out. */
const UNKNOWN_REFS: ReadonlySet<string> = new Set(['unknown', 'detached']);

/**
 * The resource attributes that say which release this process runs, so traces, logs and the span
 * metrics can be split by it. The keys are OpenTelemetry's: `service.version` is the one the
 * collector and Tempo read as a dimension.
 *
 * Grafana marks deploys from the `service_version` label they get on `target_info`.
 *
 * A commit or ref the build did not know leaves its attribute off: `detached` is neither a branch
 * nor a tag, which is what `vcs.ref.head.name` holds.
 */
export function releaseAttributes(build: {
  version: string;
  git: { branch: string; hash: string };
}): Record<string, string> {
  const attributes: Record<string, string> = { 'service.version': build.version };
  if (!UNKNOWN_REFS.has(build.git.hash)) attributes['vcs.ref.head.revision'] = build.git.hash;
  if (!UNKNOWN_REFS.has(build.git.branch)) attributes['vcs.ref.head.name'] = build.git.branch;
  return attributes;
}
