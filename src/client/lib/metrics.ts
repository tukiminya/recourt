import {
  normalizeSourceTag,
  type ClientFunnelEventName,
  type SourceTag,
} from "@/shared/domain/metrics";

let activeSourceTag: SourceTag | null = null;
let landingSent = false;
const sentCaseViews = new Set<string>();
const sentOpinionSectionViews = new Set<string>();

const resolveSourceTagFromLocation = (): SourceTag => {
  if (typeof window === "undefined") return "direct";
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("ref") ?? params.get("utm_source");
    return normalizeSourceTag(raw);
  } catch {
    return "direct";
  }
};

export const getActiveSourceTag = (): SourceTag => {
  if (activeSourceTag === null) {
    activeSourceTag = resolveSourceTagFromLocation();
  }
  return activeSourceTag;
};

interface SendFunnelInput {
  readonly eventName: ClientFunnelEventName;
  readonly caseId?: string | undefined;
  readonly judgeId?: string | undefined;
  readonly edition?: string | undefined;
}

const sendFunnelMetric = (input: SendFunnelInput): void => {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      eventName: input.eventName,
      ...(input.caseId ? { caseId: input.caseId } : {}),
      ...(input.judgeId ? { judgeId: input.judgeId } : {}),
      ...(input.edition ? { edition: input.edition } : {}),
      sourceTag: getActiveSourceTag(),
    });

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/metrics", blob)) {
        return;
      }
    }

    void fetch("/api/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Metrics must never interrupt reading or opinion submission UX.
  }
};

export const trackLandingOnce = (entry: {
  readonly caseId?: string | undefined;
  readonly judgeId?: string | undefined;
}): void => {
  if (landingSent) return;
  landingSent = true;
  sendFunnelMetric({
    eventName: "landing",
    caseId: entry.caseId,
    judgeId: entry.judgeId,
  });
};

export const trackCaseView = (caseId: string, edition: string, judgeId?: string): void => {
  const key = `${caseId}:${edition}:${judgeId ?? ""}`;
  if (sentCaseViews.has(key)) return;
  sentCaseViews.add(key);
  sendFunnelMetric({
    eventName: "case_view",
    caseId,
    edition,
    judgeId,
  });
};

export const trackOpinionSectionView = (
  caseId: string,
  edition: string,
  judgeId?: string,
): void => {
  const key = `${caseId}:${edition}:${judgeId ?? ""}`;
  if (sentOpinionSectionViews.has(key)) return;
  sentOpinionSectionViews.add(key);
  sendFunnelMetric({
    eventName: "opinion_section_view",
    caseId,
    edition,
    judgeId,
  });
};
