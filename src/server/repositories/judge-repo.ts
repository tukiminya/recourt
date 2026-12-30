import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import {
  type JudgeCaseEntry,
  type JudgeDetail,
  type JudgeSummary,
  OpinionKind,
  type TopicItem,
} from "@/shared/domain/judge";
import { NotFoundError, StorageError } from "@/shared/errors";

const JudgeListRow = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  reading: Schema.String,
  court_name: Schema.String,
  bio: Schema.String,
  case_count: Schema.Number,
  individual_opinion_count: Schema.Number,
});

const JudgeCaseRow = Schema.Struct({
  case_id: Schema.String,
  title: Schema.String,
  question: Schema.String,
  decision_date: Schema.String,
  case_number: Schema.String,
  edition: Schema.String,
  conclusion: Schema.String,
  conclusion_page_start: Schema.Number,
  conclusion_page_end: Schema.Number,
  pdf_url: Schema.String,
  detail_url: Schema.String,
  opinion_kind: OpinionKind,
  opinion_summary: Schema.String,
  page_start: Schema.Number,
  page_end: Schema.Number,
});

const CaseTopicRow = Schema.Struct({
  case_id: Schema.String,
  topic_id: Schema.String,
  label: Schema.String,
});

const mapStorageError = (cause: unknown) =>
  new StorageError({
    message: cause instanceof Error ? cause.message : "Database operation failed",
  });

const toJudgeSummary = (row: typeof JudgeListRow.Type): JudgeSummary => ({
  id: row.id,
  name: row.name,
  reading: row.reading,
  courtName: row.court_name,
  bio: row.bio,
  caseCount: row.case_count,
  individualOpinionCount: row.individual_opinion_count,
});

export interface JudgeRepositoryService {
  readonly list: Effect.Effect<ReadonlyArray<JudgeSummary>, StorageError>;
  readonly getById: (judgeId: string) => Effect.Effect<JudgeDetail, NotFoundError | StorageError>;
  readonly exists: (judgeId: string) => Effect.Effect<boolean, StorageError>;
}

export class JudgeRepository extends Context.Service<JudgeRepository, JudgeRepositoryService>()(
  "@recourt/JudgeRepository",
) {
  static readonly layer = Layer.effect(
    JudgeRepository,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const findAllJudges = SqlSchema.findAll({
        Request: Schema.Void,
        Result: JudgeListRow,
        execute: () => sql`
          SELECT
            j.id,
            j.name,
            j.reading,
            j.court_name,
            j.bio,
            COUNT(jco.case_id) AS case_count,
            COALESCE(SUM(CASE WHEN jco.opinion_kind != 'majority' THEN 1 ELSE 0 END), 0) AS individual_opinion_count
          FROM judges j
          LEFT JOIN judge_case_opinions jco ON jco.judge_id = j.id
          LEFT JOIN cases c ON c.id = jco.case_id AND c.status = 'ready'
          GROUP BY j.id
          ORDER BY j.reading ASC
        `,
      });

      const findJudgeById = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: JudgeListRow,
        execute: (judgeId) => sql`
          SELECT
            j.id,
            j.name,
            j.reading,
            j.court_name,
            j.bio,
            COUNT(jco.case_id) AS case_count,
            COALESCE(SUM(CASE WHEN jco.opinion_kind != 'majority' THEN 1 ELSE 0 END), 0) AS individual_opinion_count
          FROM judges j
          LEFT JOIN judge_case_opinions jco ON jco.judge_id = j.id
          LEFT JOIN cases c ON c.id = jco.case_id AND c.status = 'ready'
          WHERE j.id = ${judgeId}
          GROUP BY j.id
        `,
      });

      const findCasesForJudge = SqlSchema.findAll({
        Request: Schema.String,
        Result: JudgeCaseRow,
        execute: (judgeId) => sql`
          SELECT
            c.id AS case_id,
            c.title,
            c.question,
            c.decision_date,
            c.case_number,
            c.edition,
            c.conclusion,
            c.conclusion_page_start,
            c.conclusion_page_end,
            c.pdf_url,
            c.detail_url,
            jco.opinion_kind,
            jco.summary AS opinion_summary,
            jco.page_start,
            jco.page_end
          FROM judge_case_opinions jco
          INNER JOIN cases c ON c.id = jco.case_id
          WHERE jco.judge_id = ${judgeId} AND c.status = 'ready'
          ORDER BY c.decision_date DESC, c.id ASC
        `,
      });

      const findAllCaseTopics = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CaseTopicRow,
        execute: () => sql`
          SELECT ct.case_id, t.id AS topic_id, t.label
          FROM case_topics ct
          INNER JOIN topics t ON t.id = ct.topic_id
          ORDER BY t.label ASC
        `,
      });

      const findJudgeIdOnly = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: Schema.Struct({ id: Schema.String }),
        execute: (judgeId) => sql`
          SELECT id
          FROM judges
          WHERE id = ${judgeId}
        `,
      });

      const list: JudgeRepositoryService["list"] = findAllJudges(undefined).pipe(
        Effect.map((rows) => rows.map(toJudgeSummary)),
        Effect.mapError(mapStorageError),
      );

      const getById: JudgeRepositoryService["getById"] = Effect.fn("JudgeRepository.getById")(
        function* (judgeId) {
          const maybeJudge = yield* findJudgeById(judgeId).pipe(Effect.mapError(mapStorageError));
          if (Option.isNone(maybeJudge)) {
            return yield* new NotFoundError({
              resource: "judge",
              id: judgeId,
              message: "指定された裁判官の公開資料が見つかりませんでした。",
            });
          }

          const [caseRows, topicRows] = yield* Effect.all([
            findCasesForJudge(judgeId).pipe(Effect.mapError(mapStorageError)),
            findAllCaseTopics(undefined).pipe(Effect.mapError(mapStorageError)),
          ]);

          const topicsByCase = new Map<string, Array<TopicItem>>();
          for (const row of topicRows) {
            const listForCase = topicsByCase.get(row.case_id) ?? [];
            listForCase.push({ id: row.topic_id, label: row.label });
            topicsByCase.set(row.case_id, listForCase);
          }

          const cases: ReadonlyArray<JudgeCaseEntry> = caseRows.map((row) => ({
            caseId: row.case_id,
            title: row.title,
            question: row.question,
            decisionDate: row.decision_date,
            caseNumber: row.case_number,
            edition: row.edition,
            conclusion: row.conclusion,
            conclusionPageStart: row.conclusion_page_start,
            conclusionPageEnd: row.conclusion_page_end,
            pdfUrl: row.pdf_url,
            detailUrl: row.detail_url,
            topics: topicsByCase.get(row.case_id) ?? [],
            opinionKind: row.opinion_kind,
            opinionSummary: row.opinion_summary,
            pageStart: row.page_start,
            pageEnd: row.page_end,
          }));

          return {
            judge: toJudgeSummary(maybeJudge.value),
            cases,
          };
        },
      );

      const exists: JudgeRepositoryService["exists"] = (judgeId) =>
        findJudgeIdOnly(judgeId).pipe(Effect.map(Option.isSome), Effect.mapError(mapStorageError));

      return JudgeRepository.of({ list, getById, exists });
    }),
  );
}
