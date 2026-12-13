import { assert, layer } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import { HttpServer } from "effect/http";
import { HttpApiTest } from "effect/http-api";
import { HandlersLive, makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { AI_MODEL_ID, RuntimeConfig } from "@/server/config/runtime-mode";
import { AppApi } from "@/shared/api";
import { TestSqlLive } from "../helpers/db";

const TestConfigLive = Layer.succeed(RuntimeConfig, {
  mode: "mock",
  model: AI_MODEL_ID,
  aiGatewayApiKey: undefined,
});

const TestReposLive = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
const TestAiAndLawLive = makeAiAndLawLayer("mock").pipe(
  Layer.provide(Layer.mergeAll(TestConfigLive, TestReposLive)),
);

const TestApiLayer = HandlersLive.pipe(
  Layer.provide(Layer.mergeAll(TestConfigLive, TestReposLive, TestAiAndLawLive)),
  Layer.provideMerge(HttpServer.layerServices),
);

const makeTestClient = HttpApiTest.groups(AppApi, ["opinions"]);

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
