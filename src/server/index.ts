import { env } from "cloudflare:workers";
import { D1Client } from "@effect/sql-d1";
import { Effect, Layer, ManagedRuntime, Scheduler } from "effect";
import { HttpRouter } from "effect/http";
import { AppApiLive, makeAiAndLawLayer, RepositoriesLive } from "@/server/app";
import { RuntimeConfig } from "@/server/config/runtime-mode";
import { handleReadingSse, matchReadingSseRoute } from "@/server/handlers/reading-sse";

import { type CloudflareRateLimitBinding, RateLimiter } from "@/server/services/rate-limit";

type WorkerEnv = Cloudflare.Env & {
  readonly AI_GATEWAY_API_KEY?: string;
  readonly RECOURT_MOCK?: string;
  readonly RECOURT_METRICS_ENABLED?: string;
  readonly APP_ENV?: string;
  readonly OPINION_LIMIT?: CloudflareRateLimitBinding;
  readonly METRICS_LIMIT?: CloudflareRateLimitBinding;
  readonly OPINION_RATE_LIMIT_MAX?: string;
  readonly OPINION_RATE_LIMIT_WINDOW_SEC?: string;
  readonly METRICS_RATE_LIMIT_MAX?: string;
  readonly METRICS_RATE_LIMIT_WINDOW_SEC?: string;
};

const SyncSchedulerLive = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));

const buildRuntime = (workerEnv: WorkerEnv) => {
  const configLayer = RuntimeConfig.fromEnv(workerEnv);
  const resolvedMode = Effect.runSync(
    Effect.gen(function* () {
      const cfg = yield* RuntimeConfig;
      return cfg.mode;
    }).pipe(Effect.provide(configLayer)),
  );

  const sqlLayer = D1Client.layer({ db: workerEnv.DB });
  const reposLayer = RepositoriesLive.pipe(Layer.provide(sqlLayer));
  const aiAndLawLayer = makeAiAndLawLayer(resolvedMode).pipe(
    Layer.provide(Layer.mergeAll(configLayer, reposLayer)),
  );
  const rateLimiterLayer = RateLimiter.fromEnv(workerEnv);
  const fullServicesLayer = Layer.mergeAll(
    configLayer,
    reposLayer,
    aiAndLawLayer,
    rateLimiterLayer,
  );

  const webAppLayer = AppApiLive.pipe(
    Layer.provide(fullServicesLayer),
    Layer.provideMerge(SyncSchedulerLive),
  );

  return {
    apiHandler: HttpRouter.toWebHandler(webAppLayer),
    sseRuntime: ManagedRuntime.make(fullServicesLayer),
  };
};

let cachedRuntime: ReturnType<typeof buildRuntime> | null = null;

const getRuntime = (workerEnv: WorkerEnv) => {
  if (!cachedRuntime) {
    cachedRuntime = buildRuntime(workerEnv);
  }
  return cachedRuntime;
};

export default {
  fetch: (request: Request, runtimeEnv?: WorkerEnv) => {
    const activeEnv = (runtimeEnv ?? env) as WorkerEnv;
    const runtime = getRuntime(activeEnv);

    const sseRoute = matchReadingSseRoute(request);
    if (sseRoute) {
      return runtime.sseRuntime.runPromise(handleReadingSse(request, sseRoute));
    }

    return runtime.apiHandler.handler(request);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
