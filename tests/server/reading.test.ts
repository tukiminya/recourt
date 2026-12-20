import { assert, describe, it as vitestIt } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { AI_MODEL_ID, resolveRuntimeMode, RuntimeConfig } from "@/server/config/runtime-mode";
import { handleReadingSse, matchReadingSseRoute } from "@/server/handlers/reading-sse";
import type { ReadingStreamEvent } from "@/shared/domain/reading";
import { detectLawSpans } from "@/shared/law-parser";
import { TestSqlLive } from "../helpers/db";

const parseSseBody = (raw: string): ReadonlyArray<ReadingStreamEvent> =>
  raw
    .split("\n\n")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n"),
    )
    .filter((payload) => payload.length > 0)
    .map((payload) => JSON.parse(payload) as ReadingStreamEvent);

describe("Runtime mode resolution (mock flag / Vite dev / override)", () => {
  vitestIt("uses mock when Vite env is dev by default", () => {
    assert.strictEqual(resolveRuntimeMode({ isViteDev: true, appEnv: "production" }), "mock");
  });

  vitestIt("uses mock when RECOURT_MOCK=true even in production", () => {
    assert.strictEqual(
      resolveRuntimeMode({ recourtMock: "true", appEnv: "production", isViteDev: false }),
      "mock",
    );
  });

  vitestIt("allows RECOURT_MOCK=false to override Vite dev for live verification", () => {
    assert.strictEqual(
      resolveRuntimeMode({ recourtMock: "false", isViteDev: true, appEnv: "dev" }),
      "live",
    );
    assert.strictEqual(resolveRuntimeMode({ viteMockEnv: "false", isViteDev: true }), "live");
  });

  vitestIt("uses live in production when mock flag is unset", () => {
    assert.strictEqual(
      resolveRuntimeMode({ recourtMock: "", appEnv: "production", isViteDev: false }),
      "live",
    );
  });
});

describe("Law span detection for hover popover", () => {
  vitestIt("detects constitution, civil code, and special act article references", () => {
    const text =
      "民法第750条および戸籍法第74条が日本国憲法第24条に適合するかが争われた。性同一性障害特例法第3条も参照。";
    const spans = detectLawSpans(text);

    assert.strictEqual(spans.length, 4);
    assert.strictEqual(spans[0]?.mention.lawTitle, "民法");
    assert.strictEqual(spans[0]?.mention.articleNumber, "750");
    assert.strictEqual(spans[1]?.mention.lawTitle, "戸籍法");
    assert.strictEqual(spans[1]?.mention.articleNumber, "74");
    assert.strictEqual(spans[2]?.mention.lawTitle, "日本国憲法");
    assert.strictEqual(spans[2]?.mention.articleNumber, "24");
    assert.strictEqual(
      spans[3]?.mention.lawTitle,
      "性同一性障害者の性別の取扱いの特例に関する法律",
    );
    assert.strictEqual(spans[3]?.mention.articleNumber, "3");
  });
});

describe("SSE reading explain & chat (Step 01 & Step 04 re-discussion loop)", () => {
  const ServicesLayer = (() => {
    const configLayer = Layer.succeed(RuntimeConfig, {
      mode: "mock",
      model: AI_MODEL_ID,
      aiGatewayApiKey: undefined,
      metricsEnabled: false,
    });
    const reposLayer = RepositoriesLive.pipe(Layer.provide(TestSqlLive));
    const aiLawLayer = makeAiAndLawLayer("mock").pipe(
      Layer.provide(Layer.mergeAll(configLayer, reposLayer)),
    );
    return Layer.mergeAll(configLayer, reposLayer, aiLawLayer);
  })();

  vitestIt("streams explain paragraphs with citations, law mentions, and tool logs", async () => {
    const req = new Request("http://localhost/api/cases/married-surnames-2021/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "overview",
        depth: "standard",
        judgeId: "uga-katsuya",
      }),
    });

    const route = matchReadingSseRoute(req);
    assert.isNotNull(route);
    if (!route) return;

    const response = await Effect.runPromise(
      handleReadingSse(req, route).pipe(Effect.provide(ServicesLayer)),
    );
    assert.strictEqual(response.status, 200);
    assert.isTrue(response.headers.get("Content-Type")?.includes("text/event-stream") ?? false);

    const events = parseSseBody(await response.text());
    assert.isTrue(events.some((e) => e.type === "tool"));
    const paragraphs = events.filter((e) => e.type === "paragraph");
    assert.isTrue(paragraphs.length >= 1);
    assert.isTrue(
      paragraphs.some(
        (e) => e.type === "paragraph" && e.paragraph.lawMentions.some((m) => m.lawTitle === "民法"),
      ),
    );
    assert.isTrue(events.some((e) => e.type === "done" && e.mode === "mock"));
  });

  vitestIt("streams re-discussion chat referencing plot context from Step 04", async () => {
    const req = new Request("http://localhost/api/cases/gender-recognition-2023/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "reason",
        depth: "standard",
        messages: [{ role: "user", content: "外観要件について反対意見はどう見ていますか？" }],
        reDiscussion: {
          clusterLabel: "個人の権利・尊厳を重視",
          reasonIds: ["rights", "impact"],
          memo: "身体への侵襲を受けない自由を重視したい",
          plotX: -0.65,
          plotY: 0.2,
        },
      }),
    });

    const route = matchReadingSseRoute(req);
    assert.isNotNull(route);
    if (!route) return;

    const response = await Effect.runPromise(
      handleReadingSse(req, route).pipe(Effect.provide(ServicesLayer)),
    );
    assert.strictEqual(response.status, 200);

    const events = parseSseBody(await response.text());
    const paragraphs = events.filter((e) => e.type === "paragraph");
    assert.isTrue(
      paragraphs.some(
        (e) => e.type === "paragraph" && e.paragraph.text.includes("個人の権利・尊厳を重視"),
      ),
    );
    assert.isTrue(events.some((e) => e.type === "done" && e.mode === "mock"));
  });
});
