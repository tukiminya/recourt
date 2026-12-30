import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import type { FunnelEventName, SourceTag } from "@/shared/domain/metrics";
import { StorageError } from "@/shared/errors";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** Returns YYYY-MM-DD in Asia/Tokyo (JST). */
export const formatJstDay = (date: Date = new Date()): string =>
  new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);

const mapStorageError = (cause: unknown) =>
  new StorageError({
    message: cause instanceof Error ? cause.message : "Database operation failed",
  });

export interface FunnelIncrementInput {
  readonly day?: string;
  readonly eventName: FunnelEventName;
  readonly caseId?: string;
  readonly judgeId?: string;
  readonly edition?: string;
  readonly sourceTag: SourceTag;
}

export interface MetricsRepositoryService {
  readonly increment: (input: FunnelIncrementInput) => Effect.Effect<void, StorageError>;
}

export class MetricsRepository extends Context.Service<
  MetricsRepository,
  MetricsRepositoryService
>()("@recourt/MetricsRepository") {
  static readonly layer = Layer.effect(
    MetricsRepository,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const increment: MetricsRepositoryService["increment"] = Effect.fn(
        "MetricsRepository.increment",
      )(function* (input) {
        const day = input.day ?? formatJstDay();
        const caseId = input.caseId ?? "";
        const judgeId = input.judgeId ?? "";
        const edition = input.edition ?? "";

        yield* sql`
          INSERT INTO funnel_daily_counts (
            day, event_name, case_id, judge_id, edition, source_tag, count
          ) VALUES (
            ${day},
            ${input.eventName},
            ${caseId},
            ${judgeId},
            ${edition},
            ${input.sourceTag},
            1
          )
          ON CONFLICT (day, event_name, case_id, judge_id, edition, source_tag)
          DO UPDATE SET count = count + 1
        `.pipe(Effect.mapError(mapStorageError));
      });

      return MetricsRepository.of({ increment });
    }),
  );
}
