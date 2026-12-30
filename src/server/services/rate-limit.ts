import { Context, Effect, Layer } from "effect";

export interface CloudflareRateLimitBinding {
  readonly limit: (options: { readonly key: string }) => Promise<{ readonly success: boolean }>;
}

export type RateLimitScope = "opinion_submit" | "metrics_ingest";

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export interface RateLimiterService {
  readonly check: (scope: RateLimitScope, clientKey: string) => Effect.Effect<RateLimitDecision>;
}

export const DEFAULT_OPINION_RATE_LIMIT_MAX = 30;
export const DEFAULT_OPINION_RATE_LIMIT_WINDOW_SEC = 60;
export const DEFAULT_METRICS_RATE_LIMIT_MAX = 120;
export const DEFAULT_METRICS_RATE_LIMIT_WINDOW_SEC = 60;

const MAX_MEMORY_ENTRIES = 10_000;

interface ScopeRule {
  readonly max: number;
  readonly windowSeconds: number;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
};

/**
 * Extracts an ephemeral rate-limit key from incoming request headers.
 * This value is used only for in-memory / Cloudflare Rate Limiting checks
 * and must NEVER be persisted to D1 or written to logs.
 */
export const extractClientRateLimitKey = (headers: Record<string, string | undefined>): string => {
  const cfIp = headers["cf-connecting-ip"]?.trim();
  if (cfIp && cfIp.length > 0) return cfIp;

  const forwarded = headers["x-forwarded-for"]?.split(",")[0]?.trim();
  if (forwarded && forwarded.length > 0) return forwarded;

  return "local";
};

const makeMemoryChecker = (rules: Record<RateLimitScope, ScopeRule>) => {
  const buckets = new Map<string, MemoryBucket>();

  const pruneExpired = (nowMs: number) => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAtMs <= nowMs) {
        buckets.delete(key);
      }
    }
    if (buckets.size >= MAX_MEMORY_ENTRIES) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
  };

  return (scope: RateLimitScope, clientKey: string): RateLimitDecision => {
    const rule = rules[scope];
    const nowMs = Date.now();
    const bucketKey = `${scope}:${clientKey}`;
    const existing = buckets.get(bucketKey);

    if (!existing || existing.resetAtMs <= nowMs) {
      if (buckets.size >= MAX_MEMORY_ENTRIES) {
        pruneExpired(nowMs);
      }
      buckets.set(bucketKey, {
        count: 1,
        resetAtMs: nowMs + rule.windowSeconds * 1000,
      });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (existing.count >= rule.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  };
};

export interface MemoryRateLimiterOptions {
  readonly opinionSubmitMax?: number;
  readonly opinionSubmitWindowSec?: number;
  readonly metricsIngestMax?: number;
  readonly metricsIngestWindowSec?: number;
}

export interface RateLimiterEnv {
  readonly OPINION_LIMIT?: CloudflareRateLimitBinding | undefined;
  readonly METRICS_LIMIT?: CloudflareRateLimitBinding | undefined;
  readonly OPINION_RATE_LIMIT_MAX?: string | undefined;
  readonly OPINION_RATE_LIMIT_WINDOW_SEC?: string | undefined;
  readonly METRICS_RATE_LIMIT_MAX?: string | undefined;
  readonly METRICS_RATE_LIMIT_WINDOW_SEC?: string | undefined;
}

export class RateLimiter extends Context.Service<RateLimiter, RateLimiterService>()(
  "@recourt/RateLimiter",
) {
  static readonly makeMemoryLayer = (options?: MemoryRateLimiterOptions) => {
    const rules: Record<RateLimitScope, ScopeRule> = {
      opinion_submit: {
        max: options?.opinionSubmitMax ?? DEFAULT_OPINION_RATE_LIMIT_MAX,
        windowSeconds: options?.opinionSubmitWindowSec ?? DEFAULT_OPINION_RATE_LIMIT_WINDOW_SEC,
      },
      metrics_ingest: {
        max: options?.metricsIngestMax ?? DEFAULT_METRICS_RATE_LIMIT_MAX,
        windowSeconds: options?.metricsIngestWindowSec ?? DEFAULT_METRICS_RATE_LIMIT_WINDOW_SEC,
      },
    };
    const checkMemory = makeMemoryChecker(rules);

    return Layer.succeed(RateLimiter, {
      check: (scope, clientKey) => Effect.sync(() => checkMemory(scope, clientKey)),
    });
  };

  static readonly fromEnv = (env: RateLimiterEnv) => {
    const rules: Record<RateLimitScope, ScopeRule> = {
      opinion_submit: {
        max: parsePositiveInt(env.OPINION_RATE_LIMIT_MAX, DEFAULT_OPINION_RATE_LIMIT_MAX),
        windowSeconds: parsePositiveInt(
          env.OPINION_RATE_LIMIT_WINDOW_SEC,
          DEFAULT_OPINION_RATE_LIMIT_WINDOW_SEC,
        ),
      },
      metrics_ingest: {
        max: parsePositiveInt(env.METRICS_RATE_LIMIT_MAX, DEFAULT_METRICS_RATE_LIMIT_MAX),
        windowSeconds: parsePositiveInt(
          env.METRICS_RATE_LIMIT_WINDOW_SEC,
          DEFAULT_METRICS_RATE_LIMIT_WINDOW_SEC,
        ),
      },
    };
    const bindings: Partial<Record<RateLimitScope, CloudflareRateLimitBinding>> = {
      ...(env.OPINION_LIMIT ? { opinion_submit: env.OPINION_LIMIT } : {}),
      ...(env.METRICS_LIMIT ? { metrics_ingest: env.METRICS_LIMIT } : {}),
    };
    const checkMemory = makeMemoryChecker(rules);

    return Layer.succeed(RateLimiter, {
      check: (scope, clientKey) => {
        const binding = bindings[scope];
        if (!binding) {
          return Effect.sync(() => checkMemory(scope, clientKey));
        }
        return Effect.tryPromise({
          try: () => binding.limit({ key: `${scope}:${clientKey}` }),
          catch: () => "rate_limit_binding_error" as const,
        }).pipe(
          Effect.map((outcome) => ({
            allowed: outcome.success,
            retryAfterSeconds: outcome.success ? 0 : rules[scope].windowSeconds,
          })),
          // Fail open if the Cloudflare binding throws unexpectedly so demos stay available.
          Effect.catch(() => Effect.succeed({ allowed: true, retryAfterSeconds: 0 })),
        );
      },
    });
  };
}
