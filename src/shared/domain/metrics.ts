import { Schema } from "effect";

export const CLIENT_FUNNEL_EVENTS = ["landing", "case_view", "opinion_section_view"] as const;
export type ClientFunnelEventName = (typeof CLIENT_FUNNEL_EVENTS)[number];

export const FUNNEL_EVENTS = [
  "landing",
  "case_view",
  "opinion_section_view",
  "opinion_submit",
] as const;
export type FunnelEventName = (typeof FUNNEL_EVENTS)[number];

export const ALLOWED_SOURCE_TAGS = [
  "direct",
  "x",
  "sns",
  "univ",
  "friend",
  "qr",
  "poster",
  "mitou",
  "github",
  "other",
] as const;
export type SourceTag = (typeof ALLOWED_SOURCE_TAGS)[number];

const ALLOWED_SOURCE_TAG_SET = new Set<string>(ALLOWED_SOURCE_TAGS);

const SOURCE_TAG_ALIASES: Readonly<Record<string, SourceTag>> = {
  twitter: "x",
  line: "sns",
  instagram: "sns",
  threads: "sns",
  bluesky: "sns",
  university: "univ",
};

export const normalizeSourceTag = (raw?: string | null): SourceTag => {
  if (!raw) return "direct";
  const normalized = raw.trim().toLowerCase();
  if (normalized.length === 0) return "direct";
  if (ALLOWED_SOURCE_TAG_SET.has(normalized)) {
    return normalized as SourceTag;
  }
  return SOURCE_TAG_ALIASES[normalized] ?? "other";
};

export const RecordMetricPayload = Schema.Struct({
  eventName: Schema.String,
  caseId: Schema.optional(Schema.String),
  judgeId: Schema.optional(Schema.String),
  edition: Schema.optional(Schema.String),
  sourceTag: Schema.optional(Schema.String),
});
export type RecordMetricPayload = typeof RecordMetricPayload.Type;

export const RecordMetricResponse = Schema.Struct({
  recorded: Schema.Boolean,
});
export type RecordMetricResponse = typeof RecordMetricResponse.Type;
