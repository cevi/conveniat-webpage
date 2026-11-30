'use client';

import {
  findingsByPath,
  groupFindingsByField,
  replaceUniqueInLexical,
  replaceUniqueInText,
  type ProofreadField,
  type ProofreadFinding,
  type ProofreadResponse,
} from '@/features/payload-cms/payload-cms/utils/proofread';
import type { Config } from '@/features/payload-cms/payload-types';
import { useConfig, useDocumentInfo, useForm } from '@payloadcms/ui';
import { useCallback, useEffect, useState } from 'react';

export type ProofreadState =
  | { kind: 'loading' }
  /** The deployment has no Gemini key, so the dialog shows nothing. */
  | { kind: 'off' }
  | { kind: 'failed' }
  | { kind: 'done'; fields: ProofreadField[]; truncated: boolean };

export type ProofreadHandling = 'applied' | 'dismissed';

export interface Proofread {
  state: ProofreadState;
  /** What the editor did with a finding, by its id. Findings not in here are open. */
  handled: ReadonlyMap<string, ProofreadHandling>;
  /**
   * Writes the suggestions into the form. Returns the findings it could not apply, because the
   * text changed meanwhile and the place is no longer unique: the editor fixes those in the field.
   */
  apply: (findings: ProofreadFinding[]) => ProofreadFinding[];
  dismiss: (finding: ProofreadFinding) => void;
  /** Takes a dismissal back, so the finding is open again. */
  restore: (finding: ProofreadFinding) => void;
  /** Checks the text again after a failed check. */
  retry: () => void;
}

/** The value of a field with a finding fixed, or undefined when its place is not unique. */
const replaceIn = (value: unknown, finding: ProofreadFinding): unknown => {
  const { fieldType, original, suggestion } = finding;
  if (fieldType === 'richText') return replaceUniqueInLexical(value, original, suggestion);
  return typeof value === 'string' ? replaceUniqueInText(value, original, suggestion) : undefined;
};

/**
 * Proofreads the unsaved form state of `locale` with Gemini when the component using it mounts,
 * and again on `retry`. The publish dialog mounts it on every opening, and closing the dialog
 * cancels a check still running.
 */
export const useProofread = (
  locale: Config['locale'],
  /** Told while the check runs, so the dialog can say that it would publish without one. */
  onCheckingChange: (checking: boolean) => void,
): Proofread => {
  const { collectionSlug, globalSlug } = useDocumentInfo();
  const { config } = useConfig();
  const { getData, getDataByPath, dispatchFields, setModified } = useForm();
  const [state, setState] = useState<ProofreadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [handled, setHandled] = useState<ReadonlyMap<string, ProofreadHandling>>(new Map());

  const url = `${config.serverURL}${config.routes.api}/proofread`;

  useEffect(() => {
    const controller = new AbortController();
    const run = async (): Promise<void> => {
      try {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection: collectionSlug,
            global: globalSlug,
            locale,
            data: getData(),
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          setState({ kind: 'failed' });
          return;
        }
        const result = (await response.json()) as ProofreadResponse;
        if (result.status === 'disabled') {
          setState({ kind: 'off' });
          return;
        }
        const findings = Array.isArray(result.findings) ? result.findings : [];
        setState({
          kind: 'done',
          // placed once, in the text that was checked: applying a fix moves the others
          fields: groupFindingsByField(findings, (path) => getDataByPath(path)),
          truncated: result.truncated === true,
        });
      } catch {
        if (!controller.signal.aborted) setState({ kind: 'failed' });
      }
    };
    void run();
    return (): void => controller.abort();
  }, [attempt, collectionSlug, getData, getDataByPath, globalSlug, locale, url]);

  const checking = state.kind === 'loading';
  useEffect(() => {
    onCheckingChange(checking);
  }, [checking, onCheckingChange]);
  // the dialog closing unmounts the check, which must not leave the next dialog thinking one runs
  useEffect(() => (): void => onCheckingChange(false), [onCheckingChange]);

  const retry = useCallback((): void => {
    setState({ kind: 'loading' });
    setAttempt((previous) => previous + 1);
  }, []);

  const markHandled = useCallback(
    (findings: ProofreadFinding[], handling: ProofreadHandling): void => {
      setHandled((previous) => {
        const next = new Map(previous);
        for (const { id } of findings) next.set(id, handling);
        return next;
      });
    },
    [],
  );

  const apply = useCallback(
    (findings: ProofreadFinding[]): ProofreadFinding[] => {
      const applied: ProofreadFinding[] = [];
      // per field, because the form shows a dispatched value only after the next render
      for (const [path, ofField] of findingsByPath(findings)) {
        const current: unknown = getDataByPath(path);
        let value = current;
        for (const finding of ofField) {
          const next = replaceIn(value, finding);
          if (next === undefined) continue;
          value = next;
          applied.push(finding);
        }
        if (value === current) continue;
        dispatchFields({
          type: 'UPDATE',
          path,
          value,
          // the rich text editor only picks up a value from outside when its initial value
          // changes as well
          ...(ofField[0]?.fieldType === 'richText' ? { initialValue: value } : {}),
        });
      }
      if (applied.length > 0) {
        setModified(true);
        markHandled(applied, 'applied');
      }
      return findings.filter((finding) => !applied.includes(finding));
    },
    [dispatchFields, getDataByPath, markHandled, setModified],
  );

  const dismiss = useCallback(
    (finding: ProofreadFinding): void => markHandled([finding], 'dismissed'),
    [markHandled],
  );

  const restore = useCallback((finding: ProofreadFinding): void => {
    setHandled((previous) => {
      const next = new Map(previous);
      next.delete(finding.id);
      return next;
    });
  }, []);

  return { state, handled, apply, dismiss, restore, retry };
};
