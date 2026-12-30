import { Schema } from "effect";

export const OpinionKind = Schema.Literals(["majority", "concurring", "opinion", "dissenting"]);
export type OpinionKind = typeof OpinionKind.Type;

export const OPINION_KIND_LABELS: Record<OpinionKind, string> = {
  majority: "法廷意見（多数意見）",
  concurring: "補足意見",
  opinion: "意見（結論に賛同）",
  dissenting: "反対意見",
};

export const TopicItem = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
});
export type TopicItem = typeof TopicItem.Type;

export const JudgeSummary = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  reading: Schema.String,
  courtName: Schema.String,
  bio: Schema.String,
  caseCount: Schema.Number,
  individualOpinionCount: Schema.Number,
});
export type JudgeSummary = typeof JudgeSummary.Type;

export const JudgeCaseEntry = Schema.Struct({
  caseId: Schema.String,
  title: Schema.String,
  question: Schema.String,
  decisionDate: Schema.String,
  caseNumber: Schema.String,
  edition: Schema.String,
  conclusion: Schema.String,
  conclusionPageStart: Schema.Number,
  conclusionPageEnd: Schema.Number,
  pdfUrl: Schema.String,
  detailUrl: Schema.String,
  topics: Schema.Array(TopicItem),
  opinionKind: OpinionKind,
  opinionSummary: Schema.String,
  pageStart: Schema.Number,
  pageEnd: Schema.Number,
});
export type JudgeCaseEntry = typeof JudgeCaseEntry.Type;

export const JudgeDetail = Schema.Struct({
  judge: JudgeSummary,
  cases: Schema.Array(JudgeCaseEntry),
});
export type JudgeDetail = typeof JudgeDetail.Type;
