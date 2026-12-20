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

export const PLOT_POINTS_LIMIT = 200;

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

const InsertedRequestIdRow = Schema.Struct({
  request_id: Schema.String,
});

const OpinionCountsRow = Schema.Struct({
  total: Schema.Number,
  rights_count: Schema.Number,
  reasoning_count: Schema.Number,
  institutions_count: Schema.Number,
  impact_count: Schema.Number,
  undecided_count: Schema.Number,
});

const PlotFilter = Schema.Struct({
  caseId: Schema.String,
  judgeId: Schema.NullOr(Schema.String),
  edition: Schema.NullOr(Schema.String),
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

const buildSummary = (
  counts: typeof OpinionCountsRow.Type,
  rows: ReadonlyArray<typeof OpinionRow.Type>,
): OpinionPlotSummary => {
  const countMap: Record<ReasonId, number> = {
    rights: counts.rights_count,
    reasoning: counts.reasoning_count,
    institutions: counts.institutions_count,
    impact: counts.impact_count,
    undecided: counts.undecided_count,
  };
  return {
    total: counts.total,
    axisX: PLOT_AXIS_X,
    axisY: PLOT_AXIS_Y,
    reasonCounts: REASON_OPTIONS.map((option) => ({
      id: option.id,
      count: countMap[option.id],
    })),
    points: rows.map(toOpinionPoint),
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

      const aggregateCounts = SqlSchema.findOneOption({
        Request: PlotFilter,
        Result: OpinionCountsRow,
        execute: ({ caseId, judgeId, edition }) => sql`
          SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (
              WHERE EXISTS (SELECT 1 FROM json_each(reason_ids) WHERE value = 'rights')
            ) AS rights_count,
            COUNT(*) FILTER (
              WHERE EXISTS (SELECT 1 FROM json_each(reason_ids) WHERE value = 'reasoning')
            ) AS reasoning_count,
            COUNT(*) FILTER (
              WHERE EXISTS (SELECT 1 FROM json_each(reason_ids) WHERE value = 'institutions')
            ) AS institutions_count,
            COUNT(*) FILTER (
              WHERE EXISTS (SELECT 1 FROM json_each(reason_ids) WHERE value = 'impact')
            ) AS impact_count,
            COUNT(*) FILTER (
              WHERE EXISTS (SELECT 1 FROM json_each(reason_ids) WHERE value = 'undecided')
            ) AS undecided_count
          FROM opinion_submissions
          WHERE case_id = ${caseId}
            AND (${judgeId} IS NULL OR judge_id = ${judgeId})
            AND (${edition} IS NULL OR edition = ${edition})
        `,
      });

      const findSamplePoints = SqlSchema.findAll({
        Request: PlotFilter,
        Result: OpinionRow,
        execute: ({ caseId, judgeId, edition }) => sql`
          SELECT
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          FROM opinion_submissions
          WHERE case_id = ${caseId}
            AND (${judgeId} IS NULL OR judge_id = ${judgeId})
            AND (${edition} IS NULL OR edition = ${edition})
          ORDER BY created_at DESC, request_id DESC
          LIMIT ${PLOT_POINTS_LIMIT}
        `,
      });

      const insertIgnore = SqlSchema.findOneOption({
        Request: Schema.Struct({
          requestId: Schema.String,
          caseId: Schema.String,
          judgeId: Schema.NullOr(Schema.String),
          edition: Schema.String,
          reasonJson: Schema.String,
          memo: Schema.NullOr(Schema.String),
          plotX: Schema.Number,
          plotY: Schema.Number,
          clusterLabel: Schema.String,
          createdAt: Schema.String,
        }),
        Result: InsertedRequestIdRow,
        execute: (row) => sql`
          INSERT INTO opinion_submissions (
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          ) VALUES (
            ${row.requestId},
            ${row.caseId},
            ${row.judgeId},
            ${row.edition},
            ${row.reasonJson},
            ${row.memo},
            ${row.plotX},
            ${row.plotY},
            ${row.clusterLabel},
            ${row.createdAt}
          )
          ON CONFLICT (request_id) DO NOTHING
          RETURNING request_id
        `,
      });

      const getPlot: OpinionRepositoryService["getPlot"] = Effect.fn("OpinionRepository.getPlot")(
        function* (filter) {
          const normalizedFilter: typeof PlotFilter.Type = {
            caseId: filter.caseId,
            judgeId: filter.judgeId && filter.judgeId.length > 0 ? filter.judgeId : null,
            edition: filter.edition && filter.edition.length > 0 ? filter.edition : null,
          };

          const [countsOption, sampleRows] = yield* Effect.all([
            aggregateCounts(normalizedFilter).pipe(Effect.mapError(mapStorageError)),
            findSamplePoints(normalizedFilter).pipe(Effect.mapError(mapStorageError)),
          ]);

          const counts: typeof OpinionCountsRow.Type = Option.isSome(countsOption)
            ? countsOption.value
            : {
                total: 0,
                rights_count: 0,
                reasoning_count: 0,
                institutions_count: 0,
                impact_count: 0,
                undecided_count: 0,
              };

          return buildSummary(counts, sampleRows);
        },
      );

      const submit: OpinionRepositoryService["submit"] = Effect.fn("OpinionRepository.submit")(
        function* (input, coordinates) {
          const normalizedMemo =
            input.memo && input.memo.trim().length > 0 ? input.memo.trim() : null;
          const createdAt = new Date().toISOString();
          const reasonJson = JSON.stringify(input.reasons);

          const inserted = yield* insertIgnore({
            requestId: input.requestId,
            caseId: input.caseId,
            judgeId: input.judgeId,
            edition: input.edition,
            reasonJson,
            memo: normalizedMemo,
            plotX: coordinates.plotX,
            plotY: coordinates.plotY,
            clusterLabel: coordinates.clusterLabel,
            createdAt,
          }).pipe(Effect.mapError(mapStorageError));

          if (Option.isNone(inserted)) {
            const existing = yield* findByRequestId(input.requestId).pipe(
              Effect.mapError(mapStorageError),
            );

            if (Option.isNone(existing)) {
              return yield* new ConflictError({
                message: "同じ送信IDで競合が発生しました。ページを再読み込みしてお試しください。",
              });
            }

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
