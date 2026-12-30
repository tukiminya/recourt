import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { JudgeRepository } from "@/server/repositories/judge-repo";
import { AppApi } from "@/shared/api";

export const JudgesGroupLive = HttpApiBuilder.group(AppApi, "judges", (handlers) =>
  Effect.gen(function* () {
    const repo = yield* JudgeRepository;

    return handlers
      .handle("list", () => repo.list)
      .handle("getById", ({ params }) => repo.getById(params.judgeId));
  }),
);
