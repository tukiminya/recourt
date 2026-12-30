import { Schema } from "effect";
import { OpinionKind, TopicItem } from "./judge";

export const TopicSummary = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  caseCount: Schema.Number,
});
export type TopicSummary = typeof TopicSummary.Type;

export const CaseSummary = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  question: Schema.String,
  summary: Schema.String,
  decisionDate: Schema.String,
  caseNumber: Schema.String,
  courtName: Schema.String,
  edition: Schema.String,
  topics: Schema.Array(TopicItem),
  judges: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      opinionKind: OpinionKind,
    }),
  ),
});
export type CaseSummary = typeof CaseSummary.Type;

export const CasePassage = Schema.Struct({
  id: Schema.String,
  passageKey: Schema.String,
  page: Schema.Number,
  content: Schema.String,
});
export type CasePassage = typeof CasePassage.Type;

export const CaseJudgeOpinion = Schema.Struct({
  judgeId: Schema.String,
  judgeName: Schema.String,
  judgeReading: Schema.String,
  opinionKind: OpinionKind,
  summary: Schema.String,
  pageStart: Schema.Number,
  pageEnd: Schema.Number,
});
export type CaseJudgeOpinion = typeof CaseJudgeOpinion.Type;

export const CaseDetail = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  question: Schema.String,
  summary: Schema.String,
  decisionDate: Schema.String,
  caseNumber: Schema.String,
  courtName: Schema.String,
  conclusion: Schema.String,
  conclusionPageStart: Schema.Number,
  conclusionPageEnd: Schema.Number,
  pdfUrl: Schema.String,
  detailUrl: Schema.String,
  edition: Schema.String,
  topics: Schema.Array(TopicItem),
  opinions: Schema.Array(CaseJudgeOpinion),
  passages: Schema.Array(CasePassage),
});
export type CaseDetail = typeof CaseDetail.Type;
