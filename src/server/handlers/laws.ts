import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { EGovLawService } from "@/server/services/egov-law";
import { AppApi } from "@/shared/api";
import { ValidationError } from "@/shared/errors";

export const LawsGroupLive = HttpApiBuilder.group(AppApi, "laws", (handlers) =>
  Effect.gen(function* () {
    const egovLaw = yield* EGovLawService;

    return handlers.handle("lookup", ({ query }) => {
      const lawTitle = query.lawTitle.trim();
      if (lawTitle.length === 0 || lawTitle.length > 100) {
        return Effect.fail(new ValidationError({ message: "法令名を正しく指定してください。" }));
      }
      return egovLaw.lookup({
        lawTitle,
        articleNumber: query.article?.trim() || null,
      });
    });
  }),
);
