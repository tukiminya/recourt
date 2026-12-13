import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import {
  type CaseDetail,
  type CaseJudgeOpinion,
  type CasePassage,
  type CaseSummary,
  type TopicSummary,
} from "@/shared/domain/case";
import { OpinionKind, type TopicItem } from "@/shared/domain/judge";
import { NotFoundError, StorageError } from "@/shared/errors";

const TopicRow = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  case_count: Schema.Number,
});

const CaseRow = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  question: Schema.String,
  summary: Schema.String,
  decision_date: Schema.String,
  case_number: Schema.String,
  court_name: Schema.String,
  conclusion: Schema.String,
  conclusion_page_start: Schema.Number,
  conclusion_page_end: Schema.Number,
  pdf_url: Schema.String,
  detail_url: Schema.String,
  edition: Schema.String,
});

const CaseTopicRow = Schema.Struct({
  case_id: Schema.String,
  topic_id: Schema.String,
  label: Schema.String,
});

const CaseOpinionRow = Schema.Struct({
  case_id: Schema.String,
  judge_id: Schema.String,
  judge_name: Schema.String,
  judge_reading: Schema.String,
  opinion_kind: OpinionKind,
  summary: Schema.String,
  page_start: Schema.Number,
  page_end: Schema.Number,
});

const PassageRow = Schema.Struct({
  id: Schema.String,
  passage_key: Schema.String,
  page: Schema.Number,
  content: Schema.String,
});

const mapStorageError = (cause: unknown) =>
  new StorageError({
    message: cause instanceof Error ? cause.message : "Database operation failed",
  });

export interface CaseRepositoryService {
  readonly listTopics: Effect.Effect<ReadonlyArray<TopicSummary>, StorageError>;
  readonly list: (filters: {
    readonly topics?: ReadonlyArray<string>;
    readonly query?: string;
  }) => Effect.Effect<ReadonlyArray<CaseSummary>, StorageError>;
  readonly getById: (caseId: string) => Effect.Effect<CaseDetail, NotFoundError | StorageError>;
  readonly exists: (caseId: string) => Effect.Effect<boolean, StorageError>;
}

export class CaseRepository extends Context.Service<CaseRepository, CaseRepositoryService>()(
  "@recourt/CaseRepository",
) {
  static readonly layer = Layer.effect(
    CaseRepository,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const findAllTopics = SqlSchema.findAll({
        Request: Schema.Void,
        Result: TopicRow,
        execute: () => sql`
          SELECT t.id, t.label, COUNT(c.id) AS case_count
          FROM topics t
          INNER JOIN case_topics ct ON ct.topic_id = t.id
          INNER JOIN cases c ON c.id = ct.case_id AND c.status = 'ready'
          GROUP BY t.id, t.label
          ORDER BY case_count DESC, t.label ASC
        `,
      });

      const findAllReadyCases = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CaseRow,
        execute: () => sql`
          SELECT
            id, title, question, summary, decision_date, case_number, court_name,
            conclusion, conclusion_page_start, conclusion_page_end,
            pdf_url, detail_url, edition
          FROM cases
          WHERE status = 'ready'
          ORDER BY decision_date DESC, id ASC
        `,
      });

      const findCaseById = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: CaseRow,
        execute: (caseId) => sql`
          SELECT
            id, title, question, summary, decision_date, case_number, court_name,
            conclusion, conclusion_page_start, conclusion_page_end,
            pdf_url, detail_url, edition
          FROM cases
          WHERE id = ${caseId} AND status = 'ready'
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

      const findAllCaseOpinions = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CaseOpinionRow,
        execute: () => sql`
          SELECT
            jco.case_id,
            j.id AS judge_id,
            j.name AS judge_name,
            j.reading AS judge_reading,
            jco.opinion_kind,
            jco.summary,
            jco.page_start,
            jco.page_end
          FROM judge_case_opinions jco
          INNER JOIN judges j ON j.id = jco.judge_id
          ORDER BY j.reading ASC
        `,
      });

      const findPassagesByCase = SqlSchema.findAll({
        Request: Schema.String,
        Result: PassageRow,
        execute: (caseId) => sql`
          SELECT id, passage_key, page, content
          FROM case_passages
          WHERE case_id = ${caseId}
          ORDER BY page ASC, passage_key ASC
        `,
      });

      const listTopics: CaseRepositoryService["listTopics"] = findAllTopics(undefined).pipe(
        Effect.map((rows) =>
          rows.map((row) => ({
            id: row.id,
            label: row.label,
            caseCount: row.case_count,
          })),
        ),
        Effect.mapError(mapStorageError),
      );

      const list: CaseRepositoryService["list"] = Effect.fn("CaseRepository.list")(
        function* (filters) {
          const [cases, topicRows, opinionRows] = yield* Effect.all([
            findAllReadyCases(undefined).pipe(Effect.mapError(mapStorageError)),
            findAllCaseTopics(undefined).pipe(Effect.mapError(mapStorageError)),
            findAllCaseOpinions(undefined).pipe(Effect.mapError(mapStorageError)),
          ]);

          const topicsByCase = new Map<string, Array<TopicItem>>();
          for (const row of topicRows) {
            const listForCase = topicsByCase.get(row.case_id) ?? [];
            listForCase.push({ id: row.topic_id, label: row.label });
            topicsByCase.set(row.case_id, listForCase);
          }

          const judgesByCase = new Map<
            string,
            Array<{ id: string; name: string; opinionKind: OpinionKind }>
          >();
          for (const row of opinionRows) {
            const listForCase = judgesByCase.get(row.case_id) ?? [];
            listForCase.push({
              id: row.judge_id,
              name: row.judge_name,
              opinionKind: row.opinion_kind,
            });
            judgesByCase.set(row.case_id, listForCase);
          }

          const selectedTopics = (filters.topics ?? [])
            .map((t) => t.trim())
            .filter((t) => t.length > 0);
          const normalizedQuery = filters.query?.trim().toLowerCase() ?? "";

          const scored = cases
            .map((row) => {
              const caseTopics = topicsByCase.get(row.id) ?? [];
              const topicMatches =
                selectedTopics.length === 0
                  ? 1
                  : caseTopics.filter(
                      (topic) =>
                        selectedTopics.includes(topic.id) || selectedTopics.includes(topic.label),
                    ).length;

              if (selectedTopics.length > 0 && topicMatches === 0) {
                return null;
              }

              if (normalizedQuery.length > 0) {
                const haystack = [
                  row.title,
                  row.question,
                  row.summary,
                  row.case_number,
                  row.conclusion,
                  ...caseTopics.map((t) => t.label),
                ]
                  .join(" ")
                  .toLowerCase();
                if (!haystack.includes(normalizedQuery)) {
                  return null;
                }
              }

              const summary: CaseSummary = {
                id: row.id,
                title: row.title,
                question: row.question,
                summary: row.summary,
                decisionDate: row.decision_date,
                caseNumber: row.case_number,
                courtName: row.court_name,
                edition: row.edition,
                topics: caseTopics,
                judges: judgesByCase.get(row.id) ?? [],
              };

              return { summary, topicMatches };
            })
            .filter((item): item is { summary: CaseSummary; topicMatches: number } => item !== null)
            .toSorted((a, b) => {
              if (b.topicMatches !== a.topicMatches) return b.topicMatches - a.topicMatches;
              if (b.summary.decisionDate !== a.summary.decisionDate) {
                return b.summary.decisionDate.localeCompare(a.summary.decisionDate);
              }
              return a.summary.id.localeCompare(b.summary.id);
            });

          return scored.map((item) => item.summary);
        },
      );

      const getById: CaseRepositoryService["getById"] = Effect.fn("CaseRepository.getById")(
        function* (caseId) {
          const maybeCase = yield* findCaseById(caseId).pipe(Effect.mapError(mapStorageError));
          if (Option.isNone(maybeCase)) {
            return yield* new NotFoundError({
              resource: "case",
              id: caseId,
              message: "指定された判例の資料が見つかりませんでした。",
            });
          }

          const [topicRows, opinionRows, passageRows] = yield* Effect.all([
            findAllCaseTopics(undefined).pipe(Effect.mapError(mapStorageError)),
            findAllCaseOpinions(undefined).pipe(Effect.mapError(mapStorageError)),
            findPassagesByCase(caseId).pipe(Effect.mapError(mapStorageError)),
          ]);

          const topics: ReadonlyArray<TopicItem> = topicRows
            .filter((row) => row.case_id === caseId)
            .map((row) => ({ id: row.topic_id, label: row.label }));

          const opinions: ReadonlyArray<CaseJudgeOpinion> = opinionRows
            .filter((row) => row.case_id === caseId)
            .map((row) => ({
              judgeId: row.judge_id,
              judgeName: row.judge_name,
              judgeReading: row.judge_reading,
              opinionKind: row.opinion_kind,
              summary: row.summary,
              pageStart: row.page_start,
              pageEnd: row.page_end,
            }));

          const passages: ReadonlyArray<CasePassage> = passageRows.map((row) => ({
            id: row.id,
            passageKey: row.passage_key,
            page: row.page,
            content: row.content,
          }));

          const row = maybeCase.value;
          return {
            id: row.id,
            title: row.title,
            question: row.question,
            summary: row.summary,
            decisionDate: row.decision_date,
            caseNumber: row.case_number,
            courtName: row.court_name,
            conclusion: row.conclusion,
            conclusionPageStart: row.conclusion_page_start,
            conclusionPageEnd: row.conclusion_page_end,
            pdfUrl: row.pdf_url,
            detailUrl: row.detail_url,
            edition: row.edition,
            topics,
            opinions,
            passages,
          };
        },
      );

      const exists: CaseRepositoryService["exists"] = (caseId) =>
        findCaseById(caseId).pipe(Effect.map(Option.isSome), Effect.mapError(mapStorageError));

      return CaseRepository.of({ listTopics, list, getById, exists });
    }),
  );
}
