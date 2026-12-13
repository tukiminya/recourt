import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { CaseRepository } from "@/server/repositories/case-repo";
import { OpinionRepository } from "@/server/repositories/opinion-repo";
import { AiService } from "@/server/services/ai";
import { AppApi } from "@/shared/api";
import { ValidationError } from "@/shared/errors";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const OpinionsGroupLive = HttpApiBuilder.group(AppApi, "opinions", (handlers) =>
  Effect.gen(function* () {
    const opinionRepo = yield* OpinionRepository;
    const caseRepo = yield* CaseRepository;
    const aiService = yield* AiService;

    return handlers
      .handle("getPlot", ({ query }) => {
        const caseId = query.caseId.trim();
        if (caseId.length === 0) {
          return Effect.fail(new ValidationError({ message: "caseId を指定してください。" }));
        }
        return opinionRepo.getPlot({
          caseId,
          ...(query.judgeId ? { judgeId: query.judgeId.trim() } : {}),
          ...(query.edition ? { edition: query.edition.trim() } : {}),
        });
      })
      .handle("submit", ({ payload }) =>
        Effect.gen(function* () {
          if (!UUID_PATTERN.test(payload.requestId)) {
            return yield* new ValidationError({
              message: "送信IDの形式が正しくありません。",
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
          if (payload.judgeId && !courtCase.opinions.some((op) => op.judgeId === payload.judgeId)) {
            return yield* new ValidationError({
              message: "指定された裁判官はこの判例の資料に含まれていません。",
            });
          }

          const coordinates = yield* aiService.computeOpinionPlot({
            requestId: payload.requestId,
            caseTitle: courtCase.title,
            caseConclusion: courtCase.conclusion,
            reasons: payload.reasons,
            memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo : null,
          });

          return yield* opinionRepo.submit(
            {
              ...payload,
              memo: trimmedMemo && trimmedMemo.length > 0 ? trimmedMemo : null,
            },
            coordinates,
          );
        }),
      );
  }),
);
