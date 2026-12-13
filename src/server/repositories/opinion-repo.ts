import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import {
  type CreateOpinionPayload,
  type CreateOpinionResponse,
  type OpinionPlotSummary,
  type OpinionPoint,
  REASON_OPTIONS,
  ReasonId,
} from "@/shared/domain/opinion";
import { ConflictError, StorageError } from "@/shared/errors";

const OpinionRow = Schema.Struct({
  request_id: Schema.String,
  case_id: Schema.String,
  judge_id: Schema.NullOr(Schema.String),
  edition: Schema.String,
  reason_ids: Schema.String,
  memo: Schema.NullOr(Schema.String),
  plot_x: Schema.Number,
  plot_y: Schema.Number,
  cluster_label: Schema.String,
  created_at: Schema.String,
});

const PLOT_AXIS_X = {
  negative: "個人の権利・暮らしへの影響",
  positive: "制度設計・司法と立法の役割",
} as const;

const PLOT_AXIS_Y = {
  negative: "残る疑問・再検討したい点",
  positive: "結論の根拠・理由の納得感",
} as const;

const mapStorageError = (cause: unknown) =>
  new StorageError({
    message: cause instanceof Error ? cause.message : "Database operation failed",
  });

const parseReasonIds = (raw: string): ReadonlyArray<ReasonId> => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set<string>(REASON_OPTIONS.map((item) => item.id));
    return parsed.filter(
      (item): item is ReasonId => typeof item === "string" && validIds.has(item),
    );
  } catch {
    return [];
  }
};

const toOpinionPoint = (row: typeof OpinionRow.Type): OpinionPoint => ({
  requestId: row.request_id,
  caseId: row.case_id,
  judgeId: row.judge_id,
  reasons: parseReasonIds(row.reason_ids),
  memo: row.memo,
  plotX: row.plot_x,
  plotY: row.plot_y,
  clusterLabel: row.cluster_label,
  createdAt: row.created_at,
});

const summarizeRows = (rows: ReadonlyArray<typeof OpinionRow.Type>): OpinionPlotSummary => {
  const points = rows.map(toOpinionPoint);
  const counts = new Map<ReasonId, number>();
  for (const option of REASON_OPTIONS) {
    counts.set(option.id, 0);
  }
  for (const point of points) {
    for (const reasonId of point.reasons) {
      counts.set(reasonId, (counts.get(reasonId) ?? 0) + 1);
    }
  }
  return {
    total: points.length,
    axisX: PLOT_AXIS_X,
    axisY: PLOT_AXIS_Y,
    reasonCounts: REASON_OPTIONS.map((option) => ({
      id: option.id,
      count: counts.get(option.id) ?? 0,
    })),
    points,
  };
};

export interface ComputedPlotCoordinates {
  readonly plotX: number;
  readonly plotY: number;
  readonly clusterLabel: string;
}

export interface OpinionRepositoryService {
  readonly getPlot: (filter: {
    readonly caseId: string;
    readonly judgeId?: string;
    readonly edition?: string;
  }) => Effect.Effect<OpinionPlotSummary, StorageError>;
  readonly submit: (
    input: CreateOpinionPayload,
    coordinates: ComputedPlotCoordinates,
  ) => Effect.Effect<CreateOpinionResponse, ConflictError | StorageError>;
}

const sameReasons = (a: ReadonlyArray<ReasonId>, b: ReadonlyArray<ReasonId>): boolean =>
  a.length === b.length && a.every((item) => b.includes(item));

export class OpinionRepository extends Context.Service<
  OpinionRepository,
  OpinionRepositoryService
>()("@recourt/OpinionRepository") {
  static readonly layer = Layer.effect(
    OpinionRepository,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const findByRequestId = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: OpinionRow,
        execute: (requestId) => sql`
          SELECT
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          FROM opinion_submissions
          WHERE request_id = ${requestId}
        `,
      });

      const findByCaseAll = SqlSchema.findAll({
        Request: Schema.String,
        Result: OpinionRow,
        execute: (caseId) => sql`
          SELECT
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          FROM opinion_submissions
          WHERE case_id = ${caseId}
          ORDER BY created_at DESC
          LIMIT 200
        `,
      });

      const findByCaseAndJudge = SqlSchema.findAll({
        Request: Schema.Struct({ caseId: Schema.String, judgeId: Schema.String }),
        Result: OpinionRow,
        execute: ({ caseId, judgeId }) => sql`
          SELECT
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          FROM opinion_submissions
          WHERE case_id = ${caseId} AND judge_id = ${judgeId}
          ORDER BY created_at DESC
          LIMIT 200
        `,
      });

      const getPlot: OpinionRepositoryService["getPlot"] = Effect.fn("OpinionRepository.getPlot")(
        function* (filter) {
          const rows =
            filter.judgeId && filter.judgeId.length > 0
              ? yield* findByCaseAndJudge({
                  caseId: filter.caseId,
                  judgeId: filter.judgeId,
                }).pipe(Effect.mapError(mapStorageError))
              : yield* findByCaseAll(filter.caseId).pipe(Effect.mapError(mapStorageError));

          const filtered =
            filter.edition && filter.edition.length > 0
              ? rows.filter((row) => row.edition === filter.edition)
              : rows;

          return summarizeRows(filtered);
        },
      );

      const submit: OpinionRepositoryService["submit"] = Effect.fn("OpinionRepository.submit")(
        function* (input, coordinates) {
          const normalizedMemo =
            input.memo && input.memo.trim().length > 0 ? input.memo.trim() : null;
          const existing = yield* findByRequestId(input.requestId).pipe(
            Effect.mapError(mapStorageError),
          );

          if (Option.isSome(existing)) {
            const current = existing.value;
            const currentReasons = parseReasonIds(current.reason_ids);
            const matches =
              current.case_id === input.caseId &&
              current.judge_id === input.judgeId &&
              current.edition === input.edition &&
              current.memo === normalizedMemo &&
              sameReasons(currentReasons, input.reasons);

            if (!matches) {
              return yield* new ConflictError({
                message: "同じ送信IDで異なる内容が既に登録されています。",
              });
            }

            const summary = yield* getPlot({
              caseId: input.caseId,
              ...(input.judgeId ? { judgeId: input.judgeId } : {}),
              edition: input.edition,
            });

            return {
              status: "existing" as const,
              point: toOpinionPoint(current),
              summary,
            };
          }

          const createdAt = new Date().toISOString();
          const reasonJson = JSON.stringify(input.reasons);

          yield* sql`
            INSERT INTO opinion_submissions (
              request_id, case_id, judge_id, edition, reason_ids, memo,
              plot_x, plot_y, cluster_label, created_at
            ) VALUES (
              ${input.requestId},
              ${input.caseId},
              ${input.judgeId},
              ${input.edition},
              ${reasonJson},
              ${normalizedMemo},
              ${coordinates.plotX},
              ${coordinates.plotY},
              ${coordinates.clusterLabel},
              ${createdAt}
            )
          `.pipe(Effect.mapError(mapStorageError));

          const point: OpinionPoint = {
            requestId: input.requestId,
            caseId: input.caseId,
            judgeId: input.judgeId,
            reasons: input.reasons,
            memo: normalizedMemo,
            plotX: coordinates.plotX,
            plotY: coordinates.plotY,
            clusterLabel: coordinates.clusterLabel,
            createdAt,
          };

          const summary = yield* getPlot({
            caseId: input.caseId,
            ...(input.judgeId ? { judgeId: input.judgeId } : {}),
            edition: input.edition,
          });

          return {
            status: "created" as const,
            point,
            summary,
          };
        },
      );

      return OpinionRepository.of({ getPlot, submit });
    }),
  );
}
