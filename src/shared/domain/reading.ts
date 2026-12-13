import { Schema } from "effect";
import { LawMention } from "./law";

export const ReadingSection = Schema.Literals(["overview", "background", "issue", "reason"]);
export type ReadingSection = typeof ReadingSection.Type;

export const ReadingDepth = Schema.Literals(["short", "standard", "detailed"]);
export type ReadingDepth = typeof ReadingDepth.Type;

export const READING_SECTIONS: ReadonlyArray<{
  key: ReadingSection;
  label: string;
  title: string;
}> = [
  { key: "overview", label: "全体像", title: "この裁判で確かめること" },
  { key: "background", label: "背景", title: "何があった？" },
  { key: "issue", label: "争点", title: "何が争われた？" },
  { key: "reason", label: "判断理由", title: "なぜそう判断した？" },
];

export const READING_DEPTHS: ReadonlyArray<{ key: ReadingDepth; label: string }> = [
  { key: "short", label: "短く" },
  { key: "standard", label: "標準" },
  { key: "detailed", label: "詳しく" },
];

export const ReadingCitation = Schema.Struct({
  passageKey: Schema.String,
  page: Schema.Number,
  excerpt: Schema.String,
  pdfUrl: Schema.String,
});
export type ReadingCitation = typeof ReadingCitation.Type;

export const ReadingParagraph = Schema.Struct({
  kind: Schema.Literals(["judgment", "explanation", "unavailable"]),
  text: Schema.String,
  citations: Schema.Array(ReadingCitation),
  lawMentions: Schema.Array(LawMention),
});
export type ReadingParagraph = typeof ReadingParagraph.Type;

export const ChatMessage = Schema.Struct({
  role: Schema.Literals(["user", "assistant"]),
  content: Schema.String,
});
export type ChatMessage = typeof ChatMessage.Type;

export const ReDiscussionContext = Schema.Struct({
  clusterLabel: Schema.String,
  reasonIds: Schema.Array(Schema.String),
  memo: Schema.NullOr(Schema.String),
  plotX: Schema.Number,
  plotY: Schema.Number,
});
export type ReDiscussionContext = typeof ReDiscussionContext.Type;

export const ExplainRequest = Schema.Struct({
  section: ReadingSection,
  depth: ReadingDepth,
  judgeId: Schema.optional(Schema.String),
});
export type ExplainRequest = typeof ExplainRequest.Type;

export const ChatRequest = Schema.Struct({
  section: ReadingSection,
  depth: ReadingDepth,
  judgeId: Schema.optional(Schema.String),
  messages: Schema.Array(ChatMessage),
  reDiscussion: Schema.optional(ReDiscussionContext),
});
export type ChatRequest = typeof ChatRequest.Type;

export type ReadingStreamEvent =
  | { readonly type: "tool"; readonly toolName: string; readonly label: string }
  | { readonly type: "paragraph"; readonly paragraph: ReadingParagraph }
  | { readonly type: "done"; readonly mode: "mock" | "live" }
  | { readonly type: "error"; readonly message: string };
