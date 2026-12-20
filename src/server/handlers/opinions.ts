import { Effect } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { RuntimeConfig } from "@/server/config/runtime-mode";
import { CaseRepository } from "@/server/repositories/case-repo";
import { formatJstDay, MetricsRepository } from "@/server/repositories/metrics-repo";
import { OpinionRepository } from "@/server/repositories/opinion-repo";
import { AiService } from "@/server/services/ai";
import { extractClientRateLimitKey, RateLimiter } from "@/server/services/rate-limit";
import { AppApi } from "@/shared/api";
import { normalizeSourceTag } from "@/shared/domain/metrics";
import { ConflictError, RateLimitError, ValidationError } from "@/shared/errors";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const withNoStore = HttpEffect.appendPreResponseHandler((_req, res) =>
  Effect.succeed(HttpServerResponse.setHeader(res, "cache-control", "no-store")),
);

export const OpinionsGroupLive = HttpApiBuilder.group(AppApi, "opinions", (handlers) =>
  Effect.gen(function* () {
    const config = yield* RuntimeConfig;
    const opinionRepo = yield* OpinionRepository;
    const caseRepo = yield* CaseRepository;
    const metricsRepo = yield* MetricsRepository;
    const aiService = yield* AiService;
    const rateLimiter = yield* RateLimiter;

    return handlers
      .handle("getPlot", ({ query }) =>
        Effect.gen(function* () {
          yield* withNoStore;
          const caseId = query.caseId.trim();
          if (caseId.length === 0) {
            return yield* new ValidationError({ message: "caseId を指定してください。" });
          }
          return yield* opinionRepo.getPlot({
            caseId,
            ...(query.judgeId ? { judgeId: query.judgeId.trim() } : {}),
            ...(query.edition ? { edition: query.edition.trim() } : {}),
          });
        }),
      )
      .handle("submit", ({ payload, request }) =>
        Effect.gen(function* () {
          yield* withNoStore;

          if (!UUID_PATTERN.test(payload.requestId)) {
            return yield* new ValidationError({
              message: "送信IDの形式が正しくありません。",
            });
          }
          const normalizedEdition = payload.edition.trim();
          if (normalizedEdition.length === 0) {
            return yield* new ValidationError({
              message: "資料の版（edition）を指定してください。",
            });
          }
          if (payload.reasons.length === 0 || payload.reasons.length > 3) {
            return yield* new ValidationError({
              message: "重視した論点は1つ以上3つ以下で選んでください。",
            });
          }
          if (new Set(payload.reasons).size !== payload.reasons.length) {
            return yield* new ValidationError({
              message: "重複した論点は送信できません。",
            });
          }
          const trimmedMemo = payload.memo?.trim() ?? null;
          if (trimmedMemo && trimmedMemo.length > 200) {
            return yield* new ValidationError({
              message: "視点メモは200文字以内で入力してください。",
            });
          }

          const courtCase = yield* caseRepo.getById(payload.caseId);
          if (normalizedEdition !== courtCase.edition) {
            return yield* new ConflictError({
              message:
                "指定された資料の版（edition）が現在の公開版と一致しません。ページを再読み込みしてお試しください。",
            });
          }
          if (payload.judgeId && !courtCase.opinions.some((op) => op.judgeId === payload.judgeId)) {
            return yield* new ValidationError({
              message: "指定された裁判官はこの判例の資料に含まれていません。",
            });
          }

          const clientKey = extractClientRateLimitKey(request.headers);
          const limit = yield* rateLimiter.check("opinion_submit", clientKey);
          if (!limit.allowed) {
            yield* HttpEffect.appendPreResponseHandler((_req, res) =>
              Effect.succeed(
                HttpServerResponse.setHeader(res, "retry-after", String(limit.retryAfterSeconds)),
              ),
            );
            return yield* new RateLimitError({
              message: "送信が続いています。少し待ってからお試しください。",
              retryAfterSeconds: limit.retryAfterSeconds,
            });
          }

          const coordinates = yield* aiService.computeOpinionPlot({
            requestId: payload.requestId,
            caseTitle: courtCase.title,
            caseConclusion: courtCase.conclusion,
            reasons: payload.reasons,
            memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo : null,
          });

          const result = yield* opinionRepo.submit(
            {
              ...payload,
              edition: normalizedEdition,
              memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo : null,
            },
            coordinates,
          );

          if (
            result.status === "created" &&
            config.metricsEnabled &&
            request.headers["x-recourt-metrics-skip"] !== "1"
          ) {
            yield* metricsRepo
              .increment({
                day: formatJstDay(),
                eventName: "opinion_submit",
                caseId: payload.caseId,
                judgeId: payload.judgeId ?? "",
                edition: normalizedEdition,
                sourceTag: normalizeSourceTag(payload.sourceTag),
              })
              .pipe(Effect.catch(() => Effect.void));
          }

          return result;
        }),
      );
  }),
);
