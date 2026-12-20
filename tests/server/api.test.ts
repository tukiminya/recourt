import { assert, layer } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import { HttpServer } from "effect/http";
import { HttpApiTest } from "effect/http-api";
import { HandlersLive, makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { AI_MODEL_ID, RuntimeConfig } from "@/server/config/runtime-mode";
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

const TestApiLayer = HandlersLive.pipe(
  Layer.provide(
    Layer.mergeAll(TestConfigLive, TestReposLive, TestAiAndLawLive, RateLimiter.makeMemoryLayer()),
  ),
  Layer.provideMerge(HttpServer.layerServices),
);

const makeTestClient = HttpApiTest.groups(AppApi, ["health", "judges", "cases", "laws"]);

layer(TestApiLayer, { buildPerTest: true })("Recourt Core API", (it) => {
  it.effect("returns health status with mock mode and meta/muse-ember model", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;
      const result = yield* client.health.check();

      assert.strictEqual(result.status, "ok");
      assert.strictEqual(result.mode, "mock");
      assert.strictEqual(result.model, "meta/muse-ember");
      assert.isTrue(Number.isFinite(Date.parse(result.timestamp)));
    }),
  );

  it.effect("unifies judge entry and topic entry on the same Supreme Court cases", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;

      const judges = yield* client.judges.list();
      assert.strictEqual(judges.length, 3);
      assert.isTrue(judges.some((j) => j.id === "uga-katsuya"));

      const uga = yield* client.judges.getById({ params: { judgeId: "uga-katsuya" } });
      assert.strictEqual(uga.judge.name, "宇賀 克也");
      assert.strictEqual(uga.cases.length, 3);

      const topics = yield* client.cases.listTopics();
      assert.isTrue(topics.some((t) => t.id === "marriage" && t.caseCount === 1));

      const marriageCases = yield* client.cases.list({ query: { topics: "marriage" } });
      assert.strictEqual(marriageCases.length, 1);
      assert.strictEqual(marriageCases[0]?.id, "married-surnames-2021");

      // Both judge entry and topic entry point to the exact same case detail
      assert.isTrue(uga.cases.some((c) => c.caseId === marriageCases[0]?.id));

      const detail = yield* client.cases.getById({
        params: { caseId: "married-surnames-2021" },
      });
      assert.strictEqual(detail.opinions.length, 3);
      assert.isTrue(detail.passages.length >= 3);
    }),
  );

  it.effect("filters cases by keyword search and returns 404 for unknown IDs", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;

      const keywordMatches = yield* client.cases.list({ query: { q: "国民審査" } });
      assert.strictEqual(keywordMatches.length, 1);
      assert.strictEqual(keywordMatches[0]?.id, "overseas-review-2022");

      const missingJudge = yield* Effect.exit(
        client.judges.getById({ params: { judgeId: "unknown-judge" } }),
      );
      assert.isTrue(Exit.isFailure(missingJudge));

      const missingCase = yield* Effect.exit(
        client.cases.getById({ params: { caseId: "unknown-case" } }),
      );
      assert.isTrue(Exit.isFailure(missingCase));
    }),
  );

  it.effect("looks up laws and articles via mock e-Gov service including aliases", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;

      const civilCode = yield* client.laws.lookup({
        query: { lawTitle: "民法", article: "750" },
      });
      assert.strictEqual(civilCode.lawTitle, "民法");
      assert.strictEqual(civilCode.articleNumber, "750");
      assert.strictEqual(civilCode.source, "mock");
      assert.isTrue(civilCode.excerpt.includes("夫又は妻の氏"));

      const constitution = yield* client.laws.lookup({
        query: { lawTitle: "憲法", article: "24" },
      });
      assert.strictEqual(constitution.lawTitle, "日本国憲法");
      assert.strictEqual(constitution.articleNumber, "24");

      const missingLaw = yield* Effect.exit(
        client.laws.lookup({ query: { lawTitle: "存在しない架空の法令" } }),
      );
      assert.isTrue(Exit.isFailure(missingLaw));
    }),
  );
});
