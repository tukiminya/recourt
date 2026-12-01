import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ReviewCatalog, ReviewCase, ReviewJudge } from "@recourt/types";
import { shareReviewReasons } from "./api-client";
import {
  readReflection,
  saveReflection,
  type ReasonSelection,
  type ReflectionSubmission,
} from "./reflection-storage";

export function useReflectionDraft(key: string) {
  const [memo, setMemo] = useState("");
  const [reasons, setReasons] = useState<ReasonSelection>([]);
  const [hasSavedReasons, setHasSavedReasons] = useState(false);
  const [submission, setSubmission] = useState<ReflectionSubmission>(null);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    try {
      const draft = readReflection(key);
      if (draft) {
        setMemo(draft.memo);
        setSubmission(draft.submission);
        setReasons(draft.reasons ?? []);
        setHasSavedReasons(Boolean(draft.reasons?.length));
      }
    } catch {
      setStatus("保存済みのメモを読み込めませんでした。この画面では引き続き書けます。");
    }
    setLoaded(true);
  }, [key]);
  function persist(nextMemo: string, nextSubmission = submission) {
    return saveReflection(key, { memo: nextMemo, submission: nextSubmission });
  }
  function saveReasons() {
    const saved = saveReflection(key, { reasons });
    if (saved) setHasSavedReasons(reasons.length > 0);
    return saved;
  }
  return {
    memo,
    setMemo,
    reasons: submission?.reasons ?? reasons,
    setReasons,
    hasSavedReasons,
    saveReasons,
    submission,
    setSubmission,
    loaded,
    status,
    setStatus,
    persist,
  };
}

export function useReasonSharing({
  catalog,
  judge,
  courtCase,
  draft,
}: {
  catalog: ReviewCatalog;
  judge: ReviewJudge;
  courtCase: ReviewCase;
  draft: ReturnType<typeof useReflectionDraft>;
}) {
  const { reasons } = draft;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  const queryClient = useQueryClient();
  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || draft.submission?.sent || !draft.loaded || reasons.length === 0) return;
    const next = draft.submission ?? {
      requestId: crypto.randomUUID(),
      reasons: [...reasons],
      sent: false,
    };
    draft.setSubmission(next);
    draft.persist(draft.memo, next);
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      await shareReviewReasons(judge.id, {
        requestId: next.requestId,
        reasons: next.reasons,
        caseId: courtCase.id,
        catalogVersion: catalog.version,
      });
      const sent = { ...next, sent: true };
      draft.setSubmission(sent);
      latestDraft.current.persist(latestDraft.current.memo, sent);
      void queryClient.invalidateQueries({
        queryKey: ["review-reasons", catalog.version, judge.id, courtCase.id],
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "送信できませんでした。同じ内容でもう一度お試しください。",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return { saving, error, share };
}
