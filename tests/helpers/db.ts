import fs from "node:fs";
import path from "node:path";
import { SqliteClient } from "@effect/sql-sqlite-node";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

const migrationsDir = path.resolve(import.meta.dirname, "../../migrations");

const applyMigrations = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .toSorted();

  for (const file of files) {
    const content = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const statements = content
      .split(";")
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);

    for (const statement of statements) {
      yield* sql.unsafe(statement);
    }
  }
});

/**
 * In-memory SQLite layer that applies every SQL file in `migrations/`.
 * Provides the same `SqlClient` service as `@effect/sql-d1` in production.
 */
export const TestSqlLive = Layer.effectDiscard(applyMigrations).pipe(
  Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })),
);
