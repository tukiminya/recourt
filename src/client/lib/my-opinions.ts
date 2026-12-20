import { useCallback, useState } from "react";

const STORAGE_PREFIX = "recourt:my-opinions:v1:";
const MAX_STORED_IDS = 50;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const readStoredIds = (fullKey: string): ReadonlyArray<string> => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && UUID_PATTERN.test(item))
      .slice(-MAX_STORED_IDS);
  } catch {
    return [];
  }
};

/**
 * Keeps only this browser's submitted opinion requestIds per (caseId, edition)
 * in localStorage so highlight state survives reload without sending any user identifier.
 */
export function useMyOpinionIds(caseId: string, edition: string) {
  const fullKey = `${STORAGE_PREFIX}${caseId}:${edition}`;

  const [state, setState] = useState<{
    readonly key: string;
    readonly ids: ReadonlyArray<string>;
  }>(() => ({
    key: fullKey,
    ids: readStoredIds(fullKey),
  }));

  const currentIds = state.key === fullKey ? state.ids : readStoredIds(fullKey);

  const addOpinionId = useCallback(
    (requestId: string) => {
      if (!UUID_PATTERN.test(requestId)) return;
      setState((prev) => {
        const base = prev.key === fullKey ? prev.ids : readStoredIds(fullKey);
        if (base.includes(requestId)) {
          return prev.key === fullKey ? prev : { key: fullKey, ids: base };
        }
        const next = [...base, requestId].slice(-MAX_STORED_IDS);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(fullKey, JSON.stringify(next));
          } catch {
            // Ignore storage quota / privacy mode errors
          }
        }
        return { key: fullKey, ids: next };
      });
    },
    [fullKey],
  );

  return { myRequestIds: currentIds, addOpinionId };
}
