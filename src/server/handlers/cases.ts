import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { CaseRepository } from "@/server/repositories/case-repo";
import { AppApi } from "@/shared/api";

export const CasesGroupLive = HttpApiBuilder.group(AppApi, "cases", (handlers) =>
  Effect.gen(function* () {
    const repo = yield* CaseRepository;

    return handlers
      .handle("listTopics", () => repo.listTopics)
      .handle("list", ({ query }) => {
        const topics = query.topics
          ? query.topics
              .split(",")
              .map((item) => item.trim())
              .filter((item) => item.length > 0)
          : [];
        return repo.list({
          topics,
          ...(query.q !== undefined ? { query: query.q } : {}),
        });
      })
      .handle("getById", ({ params }) => repo.getById(params.caseId));
  }),
);
