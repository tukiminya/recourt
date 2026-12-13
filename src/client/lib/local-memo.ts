import { useCallback, useState } from "react";

const STORAGE_PREFIX = "recourt:local-memo:v1:";

const readStoredMemo = (fullKey: string): string => {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(fullKey) ?? "";
  } catch {
    return "";
  }
};

export function useLocalMemo(storageKey: string) {
  const fullKey = `${STORAGE_PREFIX}${storageKey}`;

  const [state, setState] = useState<{
    readonly key: string;
    readonly value: string;
    readonly savedAt: string | null;
  }>(() => ({
    key: fullKey,
    value: readStoredMemo(fullKey),
    savedAt: null,
  }));

  const currentValue = state.key === fullKey ? state.value : readStoredMemo(fullKey);
  const currentSavedAt = state.key === fullKey ? state.savedAt : null;

  const updateMemo = useCallback(
    (nextValue: string) => {
      let timestamp: string | null = null;
      if (typeof window !== "undefined") {
        try {
          if (nextValue.trim().length === 0) {
            window.localStorage.removeItem(fullKey);
          } else {
            window.localStorage.setItem(fullKey, nextValue);
          }
          timestamp = new Date().toLocaleTimeString("ja-JP", {
            hour: "2-digit",
            minute: "2-digit",
          });
        } catch {
          // Ignore storage quota / privacy mode errors
        }
      }
      setState({ key: fullKey, value: nextValue, savedAt: timestamp });
    },
    [fullKey],
  );

  return { memo: currentValue, updateMemo, savedAt: currentSavedAt };
}
