import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { RuntimeConfig } from "@/server/config/runtime-mode";
import { AppApi } from "@/shared/api";

export const HealthGroupLive = HttpApiBuilder.group(AppApi, "health", (handlers) =>
  Effect.gen(function* () {
    const config = yield* RuntimeConfig;

    return handlers.handle("check", () =>
      Effect.succeed({
        status: "ok" as const,
        mode: config.mode,
        model: config.model,
        timestamp: new Date().toISOString(),
      }),
    );
  }),
);
