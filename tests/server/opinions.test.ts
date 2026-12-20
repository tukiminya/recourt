import { assert, describe, it as vitestIt, layer } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiTest } from "effect/http-api";
import { SqlClient } from "effect/sql";
import { AppApiLive, HandlersLive, makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { AI_MODEL_ID, RuntimeConfig } from "@/server/config/runtime-mode";
import { OpinionRepository, PLOT_POINTS_LIMIT } from "@/server/repositories/opinion-repo";
import { AiService } from "@/server/services/ai";
import { RateLimiter } from "@/server/services/rate-limit";
import { AppApi } from "@/shared/api";
import { TestSqlLive } from "../helpers/db";

const TestConfigLive = Layer.succeed(RuntimeConfig, {
  mode: "mock",
  model: AI_MODEL_ID,
  aiGatewayApiKey: undefined,
  metricsEnabled: false,
});

const TestReposLive = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
const TestAiAndLawLive = makeAiAndLawLayer("mock").pipe(
  Layer.provide(Layer.mergeAll(TestConfigLive, TestReposLive)),
);
const TestRateLimiterLive = RateLimiter.makeMemoryLayer({ opinionSubmitMax: 30 });

const TestApiLayer = HandlersLive.pipe(
  Layer.provide(
    Layer.mergeAll(TestConfigLive, TestReposLive, TestAiAndLawLive, TestRateLimiterLive),
  ),
  Layer.provideMerge(HttpServer.layerServices),
  Layer.provideMerge(TestSqlLive),
  Layer.provideMerge(TestReposLive),
);

const makeTestClient = HttpApiTest.groups(AppApi, ["opinions"]);

const makeUuid = (index: number): string =>
  `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;

const makeOpinionWebHandler = (opinionSubmitMax: number) => {
  const configLayer = Layer.succeed(RuntimeConfig, {
    mode: "mock",
    model: AI_MODEL_ID,
    aiGatewayApiKey: undefined,
    metricsEnabled: false,
  });
  const reposLayer = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
  const aiAndLawLayer = makeAiAndLawLayer("mock").pipe(
    Layer.provide(Layer.mergeAll(configLayer, reposLayer)),
  );
  const rateLimiterLayer = RateLimiter.makeMemoryLayer({
    opinionSubmitMax,
    opinionSubmitWindowSec: 60,
  });
  const fullLayer = Layer.mergeAll(configLayer, reposLayer, aiAndLawLayer, rateLimiterLayer);
  return HttpRouter.toWebHandler(AppApiLive.pipe(Layer.provide(fullLayer)), {
    disableLogger: true,
  });
};

layer(TestApiLayer, { buildPerTest: true })("Recourt Opinions & 2D Plot API", (it) => {
  it.effect("submits anonymous opinion with memo, computes 2D plot, and enforces idempotency", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;

      const initialPlot = yield* client.opinions.getPlot({
        query: { caseId: "married-surnames-2021" },
      });
      assert.strictEqual(initialPlot.total, 0);
      assert.deepStrictEqual(initialPlot.points, []);

      const requestId = "11111111-1111-4111-8111-111111111111";
      const created = yield* client.opinions.submit({
        payload: {
          requestId,
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          edition: "2026-11-06.1",
          reasons: ["rights", "impact"],
          memo: "当事者の暮らしへの影響と個人の尊厳を重視した。",
        },
      });

      assert.strictEqual(created.status, "created");
      assert.strictEqual(created.summary.total, 1);
      assert.isTrue(created.point.plotX >= -1 && created.point.plotX <= 1);
      assert.isTrue(created.point.plotY >= -1 && created.point.plotY <= 1);
      assert.isTrue(created.point.clusterLabel.length > 0);

      // Idempotent retry returns existing without duplicating
      const retried = yield* client.opinions.submit({
        payload: {
          requestId,
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          edition: "2026-11-06.1",
          reasons: ["rights", "impact"],
          memo: "当事者の暮らしへの影響と個人の尊厳を重視した。",
        },
      });
      assert.strictEqual(retried.status, "existing");
      assert.strictEqual(retried.summary.total, 1);

      // Same requestId with different content returns 409 Conflict
      const conflictExit = yield* Effect.exit(
        client.opinions.submit({
          payload: {
            requestId,
            caseId: "married-surnames-2021",
            judgeId: "uga-katsuya",
            edition: "2026-11-06.1",
            reasons: ["institutions"],
            memo: "別の内容",
          },
        }),
      );
      assert.isTrue(Exit.isFailure(conflictExit));

      // Second opinion from another perspective spreads on the plot
      const second = yield* client.opinions.submit({
        payload: {
          requestId: "22222222-2222-4222-8222-222222222222",
          caseId: "married-surnames-2021",
          judgeId: "miura-mamoru",
          edition: "2026-11-06.1",
          reasons: ["institutions", "reasoning"],
          memo: "国会による立法との役割分担の視点が興味深い。",
        },
      });
      assert.strictEqual(second.status, "created");
      assert.isTrue(second.point.plotX > created.point.plotX);

      const allPlot = yield* client.opinions.getPlot({
        query: { caseId: "married-surnames-2021" },
      });
      assert.strictEqual(allPlot.total, 2);

      const ugaOnlyPlot = yield* client.opinions.getPlot({
        query: { caseId: "married-surnames-2021", judgeId: "uga-katsuya" },
      });
      assert.strictEqual(ugaOnlyPlot.total, 1);
    }),
  );

  it.effect("aggregates all rows via SQL when more than 200 submissions exist", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const client = yield* makeTestClient;

      const totalRows = 205;
      for (let i = 1; i <= totalRows; i += 1) {
        const judgeId = i <= 150 ? "uga-katsuya" : "miura-mamoru";
        const reasons = i % 2 === 0 ? ["rights", "impact"] : ["institutions"];
        yield* sql`
          INSERT INTO opinion_submissions (
            request_id, case_id, judge_id, edition, reason_ids, memo,
            plot_x, plot_y, cluster_label, created_at
          ) VALUES (
            ${makeUuid(i)},
            'married-surnames-2021',
            ${judgeId},
            '2026-11-06.1',
            ${JSON.stringify(reasons)},
            NULL,
            0.1,
            0.2,
            '検証クラスタ',
            ${new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString()}
          )
        `;
      }

      // Also insert one row from a different edition to confirm SQL-level edition filter.
      yield* sql`
        INSERT INTO opinion_submissions (
          request_id, case_id, judge_id, edition, reason_ids, memo,
          plot_x, plot_y, cluster_label, created_at
        ) VALUES (
          ${makeUuid(999)},
          'married-surnames-2021',
          'uga-katsuya',
          '2026-01-01.1',
          ${JSON.stringify(["undecided"])},
          NULL,
          0.0,
          0.0,
          '旧版データ',
          ${new Date(Date.UTC(2026, 11, 2, 0, 0, 0)).toISOString()}
        )
      `;

      const summary = yield* client.opinions.getPlot({
        query: { caseId: "married-surnames-2021", edition: "2026-11-06.1" },
      });

      assert.strictEqual(summary.total, totalRows);
      assert.strictEqual(summary.points.length, PLOT_POINTS_LIMIT);
      assert.strictEqual(summary.reasonCounts.find((r) => r.id === "rights")?.count, 102);
      assert.strictEqual(summary.reasonCounts.find((r) => r.id === "impact")?.count, 102);
      assert.strictEqual(summary.reasonCounts.find((r) => r.id === "institutions")?.count, 103);
      assert.strictEqual(summary.reasonCounts.find((r) => r.id === "undecided")?.count, 0);

      const ugaSummary = yield* client.opinions.getPlot({
        query: {
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          edition: "2026-11-06.1",
        },
      });
      assert.strictEqual(ugaSummary.total, 150);
    }),
  );

  it.effect("handles concurrent idempotent retries atomically without 500 errors", () =>
    Effect.gen(function* () {
      const opinionRepo = yield* OpinionRepository;
      const sql = yield* SqlClient.SqlClient;

      const payload = {
        requestId: "99999999-9999-4999-8999-999999999999",
        caseId: "married-surnames-2021",
        judgeId: "uga-katsuya",
        edition: "2026-11-06.1",
        reasons: ["rights"] as const,
        memo: "同時リトライ検証",
      };
      const coords = { plotX: -0.5, plotY: 0.2, clusterLabel: "個人の権利・尊厳を重視" };

      const results = yield* Effect.all(
        [
          opinionRepo.submit(payload, coords),
          opinionRepo.submit(payload, coords),
          opinionRepo.submit(payload, coords),
        ],
        { concurrency: "unbounded" },
      );

      const createdCount = results.filter((r) => r.status === "created").length;
      const existingCount = results.filter((r) => r.status === "existing").length;
      assert.strictEqual(createdCount, 1);
      assert.strictEqual(existingCount, 2);

      const rows = yield* sql`SELECT COUNT(*) AS cnt FROM opinion_submissions`;
      assert.strictEqual((rows[0] as { cnt: number }).cnt, 1);
    }),
  );

  it.effect("does not store IP addresses or personal identifiers in opinion_submissions", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const client = yield* makeTestClient;

      yield* client.opinions.submit({
        payload: {
          requestId: "77777777-7777-4777-8777-777777777777",
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          edition: "2026-11-06.1",
          reasons: ["reasoning"],
          memo: "匿名性の確認テスト",
        },
      });

      const columns = yield* sql<{ name: string }>`PRAGMA table_info(opinion_submissions)`;
      const columnNames = columns.map((col) => col.name.toLowerCase());
      const forbiddenColumns = [
        "ip",
        "ip_address",
        "client_ip",
        "cf_connecting_ip",
        "user_agent",
        "cookie",
        "fingerprint",
        "email",
        "user_id",
        "session_id",
      ];
      for (const forbidden of forbiddenColumns) {
        assert.isFalse(columnNames.includes(forbidden));
      }

      const rows = yield* sql`SELECT * FROM opinion_submissions`;
      assert.strictEqual(rows.length, 1);
      assert.isFalse(JSON.stringify(rows[0]).includes("203.0.113.42"));
    }),
  );

  it.effect("rejects invalid reason counts, duplicate reasons, and overly long memos", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;

      const emptyReasons = yield* Effect.exit(
        client.opinions.submit({
          payload: {
            requestId: "33333333-3333-4333-8333-333333333333",
            caseId: "married-surnames-2021",
            judgeId: null,
            edition: "2026-11-06.1",
            reasons: [],
            memo: null,
          },
        }),
      );
      assert.isTrue(Exit.isFailure(emptyReasons));

      const duplicateReasons = yield* Effect.exit(
        client.opinions.submit({
          payload: {
            requestId: "44444444-4444-4444-8444-444444444444",
            caseId: "married-surnames-2021",
            judgeId: null,
            edition: "2026-11-06.1",
            reasons: ["rights", "rights"],
            memo: null,
          },
        }),
      );
      assert.isTrue(Exit.isFailure(duplicateReasons));

      const tooLongMemo = yield* Effect.exit(
        client.opinions.submit({
          payload: {
            requestId: "55555555-5555-4555-8555-555555555555",
            caseId: "married-surnames-2021",
            judgeId: null,
            edition: "2026-11-06.1",
            reasons: ["rights"],
            memo: "あ".repeat(201),
          },
        }),
      );
      assert.isTrue(Exit.isFailure(tooLongMemo));
    }),
  );
});

describe("Opinions HTTP headers, edition check, rate limit, and live AI fallback", () => {
  vitestIt(
    "returns Cache-Control: no-store, rejects edition mismatch with 409, and enforces 429 rate limit",
    async () => {
      const web = makeOpinionWebHandler(2);
      try {
        // GET /api/opinions/plot returns Cache-Control: no-store
        const plotRes = await web.handler(
          new Request("http://localhost/api/opinions/plot?caseId=married-surnames-2021"),
        );
        assert.strictEqual(plotRes.status, 200);
        assert.strictEqual(plotRes.headers.get("cache-control"), "no-store");

        // Edition mismatch returns 409
        const mismatchRes = await web.handler(
          new Request("http://localhost/api/opinions", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
            body: JSON.stringify({
              requestId: makeUuid(1001),
              caseId: "married-surnames-2021",
              judgeId: "uga-katsuya",
              edition: "1999-01-01.1",
              reasons: ["rights"],
              memo: null,
            }),
          }),
        );
        assert.strictEqual(mismatchRes.status, 409);

        // Empty edition returns 400
        const emptyEditionRes = await web.handler(
          new Request("http://localhost/api/opinions", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
            body: JSON.stringify({
              requestId: makeUuid(1002),
              caseId: "married-surnames-2021",
              judgeId: "uga-katsuya",
              edition: "   ",
              reasons: ["rights"],
              memo: null,
            }),
          }),
        );
        assert.strictEqual(emptyEditionRes.status, 400);

        // First two valid submissions succeed (201)
        const firstRes = await web.handler(
          new Request("http://localhost/api/opinions", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.42" },
            body: JSON.stringify({
              requestId: makeUuid(1003),
              caseId: "married-surnames-2021",
              judgeId: "uga-katsuya",
              edition: "2026-11-06.1",
              reasons: ["rights"],
              memo: null,
            }),
          }),
        );
        assert.strictEqual(firstRes.status, 201);
        assert.strictEqual(firstRes.headers.get("cache-control"), "no-store");

        const secondRes = await web.handler(
          new Request("http://localhost/api/opinions", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.42" },
            body: JSON.stringify({
              requestId: makeUuid(1004),
              caseId: "married-surnames-2021",
              judgeId: "miura-mamoru",
              edition: "2026-11-06.1",
              reasons: ["institutions"],
              memo: null,
            }),
          }),
        );
        assert.strictEqual(secondRes.status, 201);

        // Third submission from the same IP hits rate limit (429 + Retry-After)
        const limitedRes = await web.handler(
          new Request("http://localhost/api/opinions", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.42" },
            body: JSON.stringify({
              requestId: makeUuid(1005),
              caseId: "married-surnames-2021",
              judgeId: "tokura-saburo",
              edition: "2026-11-06.1",
              reasons: ["reasoning"],
              memo: null,
            }),
          }),
        );
        assert.strictEqual(limitedRes.status, 429);
        assert.isTrue(Number(limitedRes.headers.get("retry-after")) >= 1);
      } finally {
        await web.dispose();
      }
    },
  );

  vitestIt(
    "uses deterministic coordinates in live layer when AI_GATEWAY_API_KEY is unset",
    async () => {
      const liveConfigLayer = Layer.succeed(RuntimeConfig, {
        mode: "live",
        model: AI_MODEL_ID,
        aiGatewayApiKey: undefined,
        metricsEnabled: true,
      });
      const reposLayer = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
      const aiLayer = makeAiAndLawLayer("live").pipe(
        Layer.provide(Layer.mergeAll(liveConfigLayer, reposLayer)),
      );

      const coords = await Effect.runPromise(
        Effect.gen(function* () {
          const ai = yield* AiService;
          return yield* ai.computeOpinionPlot({
            requestId: makeUuid(2001),
            caseTitle: "結婚するときの、ふたりの氏",
            caseConclusion: "合憲",
            reasons: ["rights"],
            memo: "個人の権利を重視したい",
          });
        }).pipe(Effect.provide(aiLayer)),
      );

      assert.isTrue(coords.plotX >= -1 && coords.plotX <= 1);
      assert.isTrue(coords.plotY >= -1 && coords.plotY <= 1);
      assert.isTrue(coords.clusterLabel.length > 0);
    },
  );
});
