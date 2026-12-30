import { Schema } from "effect";

export const ReasonId = Schema.Literals([
  "rights",
  "reasoning",
  "institutions",
  "impact",
  "undecided",
]);
export type ReasonId = typeof ReasonId.Type;

export const REASON_OPTIONS: ReadonlyArray<{
  readonly id: ReasonId;
  readonly label: string;
  readonly description: string;
}> = [
  {
    id: "rights",
    label: "権利や自由の保障",
    description: "憲法上の権利・個人の尊厳・平等を重視した",
  },
  {
    id: "reasoning",
    label: "判断の理由・説明",
    description: "法廷意見や個別意見の論理の筋道に注目した",
  },
  {
    id: "institutions",
    label: "司法と立法の役割",
    description: "裁判所が判断すべき範囲と国会の立法裁量を考えた",
  },
  {
    id: "impact",
    label: "暮らしへの影響",
    description: "当事者や社会の日常に及ぶ具体的な影響を重視した",
  },
  {
    id: "undecided",
    label: "まだ考えたいこと",
    description: "結論を急がず、他の視点や根拠をさらに確かめたい",
  },
];

export const REASON_LABEL_MAP: Record<ReasonId, string> = {
  rights: "権利や自由の保障",
  reasoning: "判断の理由・説明",
  institutions: "司法と立法の役割",
  impact: "暮らしへの影響",
  undecided: "まだ考えたいこと",
};

export const CreateOpinionPayload = Schema.Struct({
  requestId: Schema.String,
  caseId: Schema.String,
  judgeId: Schema.NullOr(Schema.String),
  edition: Schema.String,
  reasons: Schema.Array(ReasonId),
  memo: Schema.NullOr(Schema.String),
  sourceTag: Schema.optional(Schema.String),
});
export type CreateOpinionPayload = typeof CreateOpinionPayload.Type;

export const OpinionPoint = Schema.Struct({
  requestId: Schema.String,
  caseId: Schema.String,
  judgeId: Schema.NullOr(Schema.String),
  reasons: Schema.Array(ReasonId),
  memo: Schema.NullOr(Schema.String),
  plotX: Schema.Number,
  plotY: Schema.Number,
  clusterLabel: Schema.String,
  createdAt: Schema.String,
});
export type OpinionPoint = typeof OpinionPoint.Type;

export const ReasonCount = Schema.Struct({
  id: ReasonId,
  count: Schema.Number,
});
export type ReasonCount = typeof ReasonCount.Type;

export const OpinionPlotSummary = Schema.Struct({
  total: Schema.Number,
  axisX: Schema.Struct({
    negative: Schema.String,
    positive: Schema.String,
  }),
  axisY: Schema.Struct({
    negative: Schema.String,
    positive: Schema.String,
  }),
  reasonCounts: Schema.Array(ReasonCount),
  points: Schema.Array(OpinionPoint),
});
export type OpinionPlotSummary = typeof OpinionPlotSummary.Type;

export const CreateOpinionResponse = Schema.Struct({
  status: Schema.Literals(["created", "existing"]),
  point: OpinionPoint,
  summary: OpinionPlotSummary,
});
export type CreateOpinionResponse = typeof CreateOpinionResponse.Type;
