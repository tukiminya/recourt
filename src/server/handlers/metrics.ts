import { Effect } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { RuntimeConfig } from "@/server/config/runtime-mode";
import { CaseRepository } from "@/server/repositories/case-repo";
import { JudgeRepository } from "@/server/repositories/judge-repo";
import { formatJstDay, MetricsRepository } from "@/server/repositories/metrics-repo";
import { extractClientRateLimitKey, RateLimiter } from "@/server/services/rate-limit";
import { AppApi } from "@/shared/api";
import {
  CLIENT_FUNNEL_EVENTS,
  type ClientFunnelEventName,
  normalizeSourceTag,
} from "@/shared/domain/metrics";
import { RateLimitError, ValidationError } from "@/shared/errors";

const CLIENT_EVENT_SET = new Set<string>(CLIENT_FUNNEL_EVENTS);
const SLUG_PATTERN = /^[a-z0-9-]{1,100}$/;
const EDITION_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]{1,3}$/;

const withNoStore = HttpEffect.appendPreResponseHandler((_req, res) =>
  Effect.succeed(HttpServerResponse.setHeader(res, "cache-control", "no-store")),
);

export const MetricsGroupLive = HttpApiBuilder.group(AppApi, "metrics", (handlers) =>
  Effect.gen(function* () {
    const config = yield* RuntimeConfig;
    const caseRepo = yield* CaseRepository;
    const judgeRepo = yield* JudgeRepository;
    const metricsRepo = yield* MetricsRepository;
    const rateLimiter = yield* RateLimiter;

    return handlers.handle("record", ({ payload, request }) =>
      Effect.gen(function* () {
        yield* withNoStore;

        if (!CLIENT_EVENT_SET.has(payload.eventName)) {
          return yield* new ValidationError({
            message: "計測イベント名が不正です。",
          });
        }
        const eventName = payload.eventName as ClientFunnelEventName;

        const caseId = payload.caseId?.trim() ?? "";
        if (caseId.length > 0) {
          if (!SLUG_PATTERN.test(caseId)) {
            return yield* new ValidationError({ message: "caseId の形式が不正です。" });
          }
          const exists = yield* caseRepo.exists(caseId);
          if (!exists) {
            return yield* new ValidationError({ message: "指定された caseId は存在しません。" });
          }
        }

        const judgeId = payload.judgeId?.trim() ?? "";
        if (judgeId.length > 0) {
          if (!SLUG_PATTERN.test(judgeId)) {
            return yield* new ValidationError({ message: "judgeId の形式が不正です。" });
          }
          const exists = yield* judgeRepo.exists(judgeId);
          if (!exists) {
            return yield* new ValidationError({ message: "指定された judgeId は存在しません。" });
          }
        }

        const edition = payload.edition?.trim() ?? "";
        if (edition.length > 0 && !EDITION_PATTERN.test(edition)) {
          return yield* new ValidationError({ message: "edition の形式が不正です。" });
        }

        const clientKey = extractClientRateLimitKey(request.headers);
        const limit = yield* rateLimiter.check("metrics_ingest", clientKey);
        if (!limit.allowed) {
          yield* HttpEffect.appendPreResponseHandler((_req, res) =>
            Effect.succeed(
              HttpServerResponse.setHeader(res, "retry-after", String(limit.retryAfterSeconds)),
            ),
          );
          return yield* new RateLimitError({
            message: "リクエストが多すぎます。少し待ってからお試しください。",
            retryAfterSeconds: limit.retryAfterSeconds,
          });
        }

        if (!config.metricsEnabled || request.headers["x-recourt-metrics-skip"] === "1") {
          return { recorded: false };
        }

        yield* metricsRepo.increment({
          day: formatJstDay(),
          eventName,
          caseId,
          judgeId,
          edition,
          sourceTag: normalizeSourceTag(payload.sourceTag),
        });

        return { recorded: true };
      }),
    );
  }),
);
