import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import type { LawLookupResponse } from "@/shared/domain/law";
import { StorageError } from "@/shared/errors";

const LawCacheRow = Schema.Struct({
  cache_key: Schema.String,
  law_id: Schema.String,
  law_title: Schema.String,
  law_num: Schema.String,
  article_number: Schema.NullOr(Schema.String),
  article_title: Schema.NullOr(Schema.String),
  excerpt: Schema.String,
  egov_url: Schema.String,
  fetched_at: Schema.String,
  expires_at: Schema.String,
});

const mapStorageError = (cause: unknown) =>
  new StorageError({
    message: cause instanceof Error ? cause.message : "Law cache operation failed",
  });

export interface LawCacheEntry {
  readonly lawId: string;
  readonly lawTitle: string;
  readonly lawNum: string;
  readonly articleNumber: string | null;
  readonly articleTitle: string | null;
  readonly excerpt: string;
  readonly egovUrl: string;
}

export interface LawCacheRepositoryService {
  readonly get: (cacheKey: string) => Effect.Effect<Option.Option<LawLookupResponse>, StorageError>;
  readonly set: (
    cacheKey: string,
    entry: LawCacheEntry,
    ttlMs?: number,
  ) => Effect.Effect<void, StorageError>;
}

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class LawCacheRepository extends Context.Service<
  LawCacheRepository,
  LawCacheRepositoryService
>()("@recourt/LawCacheRepository") {
  static readonly layer = Layer.effect(
    LawCacheRepository,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const findByKey = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: LawCacheRow,
        execute: (cacheKey) => sql`
          SELECT
            cache_key, law_id, law_title, law_num, article_number,
            article_title, excerpt, egov_url, fetched_at, expires_at
          FROM law_cache
          WHERE cache_key = ${cacheKey}
        `,
      });

      const get: LawCacheRepositoryService["get"] = Effect.fn("LawCacheRepository.get")(
        function* (cacheKey) {
          const maybeRow = yield* findByKey(cacheKey).pipe(Effect.mapError(mapStorageError));
          if (Option.isNone(maybeRow)) {
            return Option.none();
          }

          const row = maybeRow.value;
          if (Date.parse(row.expires_at) <= Date.now()) {
            return Option.none();
          }

          return Option.some({
            lawId: row.law_id,
            lawTitle: row.law_title,
            lawNum: row.law_num,
            articleNumber: row.article_number,
            articleTitle: row.article_title,
            excerpt: row.excerpt,
            egovUrl: row.egov_url,
            source: "cache" as const,
          });
        },
      );

      const set: LawCacheRepositoryService["set"] = Effect.fn("LawCacheRepository.set")(function* (
        cacheKey,
        entry,
        ttlMs = DEFAULT_TTL_MS,
      ) {
        const now = Date.now();
        const fetchedAt = new Date(now).toISOString();
        const expiresAt = new Date(now + ttlMs).toISOString();

        yield* sql`
            INSERT OR REPLACE INTO law_cache (
              cache_key, law_id, law_title, law_num, article_number,
              article_title, excerpt, egov_url, fetched_at, expires_at
            ) VALUES (
              ${cacheKey},
              ${entry.lawId},
              ${entry.lawTitle},
              ${entry.lawNum},
              ${entry.articleNumber},
              ${entry.articleTitle},
              ${entry.excerpt},
              ${entry.egovUrl},
              ${fetchedAt},
              ${expiresAt}
            )
          `.pipe(Effect.mapError(mapStorageError));
      });

      return LawCacheRepository.of({ get, set });
    }),
  );
}
