'use client';

import {
  applyFindings,
  findingsByPath,
  groupFindingsByField,
  undoFindings,
  type ProofreadField,
  type ProofreadFinding,
  type ProofreadResponse,
} from '@/features/payload-cms/payload-cms/utils/proofread';
import type { Config } from '@/features/payload-cms/payload-types';
import { useConfig, useDocumentInfo, useForm } from '@payloadcms/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type ProofreadState =
  | { kind: 'loading' }
  /** The deployment has no Gemini key, so the dialog shows nothing. */
  | { kind: 'off' }
  | { kind: 'failed' }
  | { kind: 'done'; fields: ProofreadField[]; truncated: boolean };

export type ProofreadHandling = 'applied' | 'dismissed';

/** One thing the editor did: a click on "apply all" handles several findings at once. */
export interface ProofreadAction {
  handling: ProofreadHandling;
  findings: ProofreadFinding[];
}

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
  /** What the editor did last, if it is not undone. */
  lastAction: ProofreadAction | undefined;
  /**
   * Opens findings again, with the text they had. Returns those it could not undo, because the
   * text changed meanwhile: the editor fixes those in the field.
   */
  undo: (findings: ProofreadFinding[]) => ProofreadFinding[];
  /** Checks the text again after a failed check. */
  retry: () => void;
}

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
  const [history, setHistory] = useState<ProofreadAction[]>([]);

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

  const handled = useMemo(
    (): ReadonlyMap<string, ProofreadHandling> =>
      new Map(
        history.flatMap(({ findings, handling }) =>
          findings.map(({ id }) => [id, handling] as const),
        ),
      ),
    [history],
  );

  const writeField = useCallback(
    (path: string, value: unknown, { fieldType }: ProofreadFinding): void => {
      dispatchFields({
        type: 'UPDATE',
        path,
        value,
        // the rich text editor only picks up a value from outside when its initial value
        // changes as well
        ...(fieldType === 'richText' ? { initialValue: value } : {}),
      });
      setModified(true);
    },
    [dispatchFields, setModified],
  );

  const apply = useCallback(
    (findings: ProofreadFinding[]): ProofreadFinding[] => {
      const applied: ProofreadFinding[] = [];
      // per field, because the form shows a dispatched value only after the next render
      for (const [path, ofField] of findingsByPath(findings)) {
        const result = applyFindings(getDataByPath(path), ofField);
        const [first] = result.applied;
        if (first === undefined) continue;
        writeField(path, result.value, first);
        applied.push(...result.applied);
      }
      if (applied.length > 0) {
        setHistory((previous) => [...previous, { handling: 'applied', findings: applied }]);
      }
      return findings.filter((finding) => !applied.includes(finding));
    },
    [getDataByPath, writeField],
  );

  const dismiss = useCallback(
    (finding: ProofreadFinding): void =>
      setHistory((previous) => [...previous, { handling: 'dismissed', findings: [finding] }]),
    [],
  );

  const undo = useCallback(
    (findings: ProofreadFinding[]): ProofreadFinding[] => {
      const applied = history.flatMap((action) =>
        action.handling === 'applied' ? action.findings : [],
      );
      const failed: ProofreadFinding[] = [];
      const undoneByPath = findingsByPath(findings.filter((finding) => applied.includes(finding)));
      for (const field of state.kind === 'done' ? state.fields : []) {
        const { path, value: checked } = field;
        const undone = undoneByPath.get(path) ?? [];
        const [first] = undone;
        if (first === undefined) continue;
        const value = undoFindings(
          { checked, current: getDataByPath(path) },
          applied.filter((finding) => finding.path === path),
          undone,
        );
        if (value === undefined) failed.push(...undone);
        else writeField(path, value, first);
      }
      const isUndone = (finding: ProofreadFinding): boolean =>
        findings.includes(finding) && !failed.includes(finding);
      setHistory((previous) =>
        previous
          .map((action) => ({
            ...action,
            findings: action.findings.filter((finding) => !isUndone(finding)),
          }))
          .filter((action) => action.findings.length > 0),
      );
      return failed;
    },
    [getDataByPath, history, state, writeField],
  );

  return { state, handled, lastAction: history.at(-1), apply, dismiss, undo, retry };
};
