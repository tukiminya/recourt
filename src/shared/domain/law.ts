import { Schema } from "effect";

export const LawMention = Schema.Struct({
  label: Schema.String,
  lawTitle: Schema.String,
  articleNumber: Schema.NullOr(Schema.String),
});
export type LawMention = typeof LawMention.Type;

export const LawLookupSource = Schema.Literals(["egov", "cache", "mock"]);
export type LawLookupSource = typeof LawLookupSource.Type;

export const LawLookupResponse = Schema.Struct({
  lawId: Schema.String,
  lawTitle: Schema.String,
  lawNum: Schema.String,
  articleNumber: Schema.NullOr(Schema.String),
  articleTitle: Schema.NullOr(Schema.String),
  excerpt: Schema.String,
  egovUrl: Schema.String,
  source: LawLookupSource,
});
export type LawLookupResponse = typeof LawLookupResponse.Type;
