import { assert, describe, it as vitestIt, layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiTest } from "effect/http-api";
import { SqlClient } from "effect/sql";
import { AppApiLive, HandlersLive, makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { AI_MODEL_ID, resolveMetricsEnabled, RuntimeConfig } from "@/server/config/runtime-mode";
import { formatJstDay } from "@/server/repositories/metrics-repo";
import { RateLimiter } from "@/server/services/rate-limit";
import { AppApi } from "@/shared/api";
import { normalizeSourceTag } from "@/shared/domain/metrics";
import { TestSqlLive } from "../helpers/db";

const TestEnabledConfigLive = Layer.succeed(RuntimeConfig, {
  mode: "live",
  model: AI_MODEL_ID,
  aiGatewayApiKey: undefined,
  metricsEnabled: true,
});

const TestReposLive = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
const TestAiAndLawLive = makeAiAndLawLayer("mock").pipe(
  Layer.provide(Layer.mergeAll(TestEnabledConfigLive, TestReposLive)),
);
const TestRateLimiterLive = RateLimiter.makeMemoryLayer({
  opinionSubmitMax: 30,
  metricsIngestMax: 120,
});

const TestMetricsLayer = HandlersLive.pipe(
  Layer.provide(
    Layer.mergeAll(TestEnabledConfigLive, TestReposLive, TestAiAndLawLive, TestRateLimiterLive),
  ),
  Layer.provideMerge(HttpServer.layerServices),
  Layer.provideMerge(TestSqlLive),
  Layer.provideMerge(TestReposLive),
);

const makeTestClient = HttpApiTest.groups(AppApi, ["metrics", "opinions"]);

const makeMetricsWebHandler = (options: {
  readonly metricsEnabled: boolean;
  readonly metricsIngestMax?: number;
}) => {
  const configLayer = Layer.succeed(RuntimeConfig, {
    mode: options.metricsEnabled ? "live" : "mock",
    model: AI_MODEL_ID,
    aiGatewayApiKey: undefined,
    metricsEnabled: options.metricsEnabled,
  });
  const reposLayer = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
  const aiAndLawLayer = makeAiAndLawLayer("mock").pipe(
    Layer.provide(Layer.mergeAll(configLayer, reposLayer)),
  );
  const rateLimiterLayer = RateLimiter.makeMemoryLayer({
    opinionSubmitMax: 30,
    metricsIngestMax: options.metricsIngestMax ?? 120,
    metricsIngestWindowSec: 60,
  });
  const fullLayer = Layer.mergeAll(configLayer, reposLayer, aiAndLawLayer, rateLimiterLayer);
  return HttpRouter.toWebHandler(AppApiLive.pipe(Layer.provide(fullLayer)), {
    disableLogger: true,
  });
};

describe("Funnel metrics helpers", () => {
  vitestIt("normalizes source tags via whitelist and defaults unknown values to other", () => {
    assert.strictEqual(normalizeSourceTag(undefined), "direct");
    assert.strictEqual(normalizeSourceTag("  "), "direct");
    assert.strictEqual(normalizeSourceTag("x"), "x");
    assert.strictEqual(normalizeSourceTag("Twitter"), "x");
    assert.strictEqual(normalizeSourceTag("bluesky"), "sns");
    assert.strictEqual(normalizeSourceTag("university"), "univ");
    assert.strictEqual(normalizeSourceTag("https://evil.example/foo?bar=1"), "other");
    assert.strictEqual(normalizeSourceTag("arbitrary-user-input"), "other");
  });

  vitestIt("resolves metricsEnabled flag with live default and explicit override", () => {
    assert.strictEqual(resolveMetricsEnabled({ mode: "mock" }), false);
    assert.strictEqual(resolveMetricsEnabled({ mode: "live" }), true);
    assert.strictEqual(resolveMetricsEnabled({ mode: "mock", metricsEnabledFlag: "true" }), true);
    assert.strictEqual(resolveMetricsEnabled({ mode: "live", metricsEnabledFlag: "false" }), false);
  });

  vitestIt("formats day in JST (UTC+9)", () => {
    assert.strictEqual(formatJstDay(new Date("2026-12-20T14:59:59.000Z")), "2026-12-20");
    assert.strictEqual(formatJstDay(new Date("2026-12-20T15:00:00.000Z")), "2026-12-21");
  });
});

layer(TestMetricsLayer, { buildPerTest: true })("Anonymous daily funnel metrics DB", (it) => {
  it.effect("atomically increments counters, rounds unknown sourceTag, and omits PII", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;
      const sql = yield* SqlClient.SqlClient;

      // Increment landing twice with alias "twitter" -> stored under "x" with count = 2
      const first = yield* client.metrics.record({
        payload: {
          eventName: "landing",
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          sourceTag: "twitter",
        },
      });
      const second = yield* client.metrics.record({
        payload: {
          eventName: "landing",
          caseId: "married-surnames-2021",
          judgeId: "uga-katsuya",
          sourceTag: "x",
        },
      });
      assert.strictEqual(first.recorded, true);
      assert.strictEqual(second.recorded, true);

      // Unknown URL source tag is rounded to "other" without persisting the raw URL
      yield* client.metrics.record({
        payload: {
          eventName: "case_view",
          caseId: "married-surnames-2021",
          edition: "2026-11-06.1",
          sourceTag: "https://example.com/private?token=secret",
        },
      });

      yield* client.metrics.record({
        payload: {
          eventName: "opinion_section_view",
          caseId: "married-surnames-2021",
          edition: "2026-11-06.1",
          sourceTag: "qr",
        },
      });

      const columns = yield* sql<{ name: string }>`PRAGMA table_info(funnel_daily_counts)`;
      const columnNames = columns.map((c) => c.name.toLowerCase());
      for (const forbidden of [
        "ip",
        "ip_address",
        "user_agent",
        "cookie",
        "fingerprint",
        "referer",
        "referrer",
        "session_id",
        "user_id",
      ]) {
        assert.isFalse(columnNames.includes(forbidden));
      }

      const rows = yield* sql<{
        event_name: string;
        source_tag: string;
        count: number;
      }>`
        SELECT event_name, source_tag, count
        FROM funnel_daily_counts
        ORDER BY event_name ASC
      `;

      assert.strictEqual(rows.length, 3);
      assert.deepStrictEqual(
        rows.find((r) => r.event_name === "landing"),
        { event_name: "landing", source_tag: "x", count: 2 },
      );
      assert.deepStrictEqual(
        rows.find((r) => r.event_name === "case_view"),
        { event_name: "case_view", source_tag: "other", count: 1 },
      );
      assert.deepStrictEqual(
        rows.find((r) => r.event_name === "opinion_section_view"),
        { event_name: "opinion_section_view", source_tag: "qr", count: 1 },
      );
      assert.isFalse(JSON.stringify(rows).includes("secret"));
    }),
  );

  it.effect("counts opinion_submit once on created and never on idempotent retry or 409", () =>
    Effect.gen(function* () {
      const client = yield* makeTestClient;
      const sql = yield* SqlClient.SqlClient;

      const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const validPayload = {
        requestId,
        caseId: "married-surnames-2021",
        judgeId: "uga-katsuya",
        edition: "2026-11-06.1",
        reasons: ["rights"] as const,
        memo: "計測突合テスト",
        sourceTag: "twitter",
      };

      const created = yield* client.opinions.submit({ payload: validPayload });
      assert.strictEqual(created.status, "created");

      // Idempotent retry must NOT increment opinion_submit again
      const retried = yield* client.opinions.submit({ payload: validPayload });
      assert.strictEqual(retried.status, "existing");

      // Conflicting payload (409) must NOT increment opinion_submit
      yield* Effect.exit(
        client.opinions.submit({
          payload: { ...validPayload, reasons: ["institutions"] },
        }),
      );

      // Invalid payload (400) must NOT increment opinion_submit
      yield* Effect.exit(
        client.opinions.submit({
          payload: {
            ...validPayload,
            requestId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            reasons: [],
          },
        }),
      );

      const metricRows = yield* sql<{ count: number; source_tag: string }>`
        SELECT count, source_tag
        FROM funnel_daily_counts
        WHERE event_name = 'opinion_submit'
      `;
      const submissionRows = yield* sql<{ cnt: number }>`
        SELECT COUNT(*) AS cnt FROM opinion_submissions
      `;

      assert.strictEqual(metricRows.length, 1);
      assert.strictEqual(metricRows[0]?.source_tag, "x");
      assert.strictEqual(metricRows[0]?.count, 1);
      assert.strictEqual(submissionRows[0]?.cnt, 1);
    }),
  );
});

describe("Funnel metrics HTTP validation, skip guards, and rate limiting", () => {
  vitestIt("rejects invalid eventName, unknown case/judge, and invalid edition", async () => {
    const web = makeMetricsWebHandler({ metricsEnabled: true });
    try {
      const serverOnlyEvent = await web.handler(
        new Request("http://localhost/api/metrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: "opinion_submit", caseId: "married-surnames-2021" }),
        }),
      );
      assert.strictEqual(serverOnlyEvent.status, 400);
      assert.strictEqual(serverOnlyEvent.headers.get("cache-control"), "no-store");

      const unknownEvent = await web.handler(
        new Request("http://localhost/api/metrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: "click_anything" }),
        }),
      );
      assert.strictEqual(unknownEvent.status, 400);

      const unknownCase = await web.handler(
        new Request("http://localhost/api/metrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: "case_view", caseId: "no-such-case" }),
        }),
      );
      assert.strictEqual(unknownCase.status, 400);

      const unknownJudge = await web.handler(
        new Request("http://localhost/api/metrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: "landing", judgeId: "no-such-judge" }),
        }),
      );
      assert.strictEqual(unknownJudge.status, 400);

      const badEdition = await web.handler(
        new Request("http://localhost/api/metrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: "case_view", edition: "invalid-edition" }),
        }),
      );
      assert.strictEqual(badEdition.status, 400);
    } finally {
      await web.dispose();
    }
  });

  vitestIt(
    "skips recording when metricsEnabled is false or x-recourt-metrics-skip is set, and enforces 429",
    async () => {
      const disabled = makeMetricsWebHandler({ metricsEnabled: false });
      try {
        const res = await disabled.handler(
          new Request("http://localhost/api/metrics", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ eventName: "landing" }),
          }),
        );
        assert.strictEqual(res.status, 202);
        assert.strictEqual(((await res.json()) as { recorded: boolean }).recorded, false);
      } finally {
        await disabled.dispose();
      }

      const limited = makeMetricsWebHandler({ metricsEnabled: true, metricsIngestMax: 2 });
      try {
        const skipRes = await limited.handler(
          new Request("http://localhost/api/metrics", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "cf-connecting-ip": "198.51.100.1",
              "x-recourt-metrics-skip": "1",
            },
            body: JSON.stringify({ eventName: "landing" }),
          }),
        );
        assert.strictEqual(skipRes.status, 202);
        assert.strictEqual(((await skipRes.json()) as { recorded: boolean }).recorded, false);

        const secondRes = await limited.handler(
          new Request("http://localhost/api/metrics", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.1" },
            body: JSON.stringify({ eventName: "landing" }),
          }),
        );
        assert.strictEqual(secondRes.status, 202);

        const blockedRes = await limited.handler(
          new Request("http://localhost/api/metrics", {
            method: "POST",
            headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.1" },
            body: JSON.stringify({ eventName: "landing" }),
          }),
        );
        assert.strictEqual(blockedRes.status, 429);
        assert.isTrue(Number(blockedRes.headers.get("retry-after")) >= 1);
      } finally {
        await limited.dispose();
      }
    },
  );
});
