import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { CaseDetail, CaseSummary, TopicSummary } from "./domain/case";
import { JudgeDetail, JudgeSummary } from "./domain/judge";
import { LawLookupResponse } from "./domain/law";
import { RecordMetricPayload, RecordMetricResponse } from "./domain/metrics";
import { CreateOpinionPayload, CreateOpinionResponse, OpinionPlotSummary } from "./domain/opinion";
import {
  ConflictError,
  ExternalApiError,
  NotFoundError,
  RateLimitError,
  StorageError,
  ValidationError,
} from "./errors";

export const HealthResponse = Schema.Struct({
  status: Schema.Literal("ok"),
  mode: Schema.Literals(["mock", "live"]),
  model: Schema.String,
  timestamp: Schema.String,
});
export type HealthResponse = typeof HealthResponse.Type;

export const HealthGroup = HttpApiGroup.make("health").add(
  HttpApiEndpoint.get("check", "/health", {
    success: HealthResponse,
  }),
);

export const JudgesGroup = HttpApiGroup.make("judges").add(
  HttpApiEndpoint.get("list", "/judges", {
    success: Schema.Array(JudgeSummary),
    error: StorageError,
  }),
  HttpApiEndpoint.get("getById", "/judges/:judgeId", {
    params: { judgeId: Schema.String },
    success: JudgeDetail,
    error: [NotFoundError, StorageError],
  }),
);

export const CasesGroup = HttpApiGroup.make("cases").add(
  HttpApiEndpoint.get("listTopics", "/topics", {
    success: Schema.Array(TopicSummary),
    error: StorageError,
  }),
  HttpApiEndpoint.get("list", "/cases", {
    query: {
      topics: Schema.optional(Schema.String),
      q: Schema.optional(Schema.String),
    },
    success: Schema.Array(CaseSummary),
    error: StorageError,
  }),
  HttpApiEndpoint.get("getById", "/cases/:caseId", {
    params: { caseId: Schema.String },
    success: CaseDetail,
    error: [NotFoundError, StorageError],
  }),
);

export const OpinionsGroup = HttpApiGroup.make("opinions").add(
  HttpApiEndpoint.get("getPlot", "/opinions/plot", {
    query: {
      caseId: Schema.String,
      judgeId: Schema.optional(Schema.String),
      edition: Schema.optional(Schema.String),
    },
    success: OpinionPlotSummary,
    error: [ValidationError, StorageError],
  }),
  HttpApiEndpoint.post("submit", "/opinions", {
    payload: CreateOpinionPayload,
    success: CreateOpinionResponse.pipe(HttpApiSchema.status(201)),
    error: [ValidationError, NotFoundError, ConflictError, RateLimitError, StorageError],
  }),
);

export const LawsGroup = HttpApiGroup.make("laws").add(
  HttpApiEndpoint.get("lookup", "/laws/lookup", {
    query: {
      lawTitle: Schema.String,
      article: Schema.optional(Schema.String),
    },
    success: LawLookupResponse,
    error: [ValidationError, NotFoundError, ExternalApiError, StorageError],
  }),
);

export const MetricsGroup = HttpApiGroup.make("metrics").add(
  HttpApiEndpoint.post("record", "/metrics", {
    payload: RecordMetricPayload,
    success: RecordMetricResponse.pipe(HttpApiSchema.status(202)),
    error: [ValidationError, RateLimitError, StorageError],
  }),
);

export const AppApi = HttpApi.make("recourt")
  .add(HealthGroup, JudgesGroup, CasesGroup, OpinionsGroup, LawsGroup, MetricsGroup)
  .prefix("/api");
