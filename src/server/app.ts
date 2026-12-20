import { Layer } from "effect";
import { HttpServer } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import type { RuntimeMode } from "@/server/config/runtime-mode";
import { CasesGroupLive } from "@/server/handlers/cases";
import { HealthGroupLive } from "@/server/handlers/health";
import { JudgesGroupLive } from "@/server/handlers/judges";
import { LawsGroupLive } from "@/server/handlers/laws";
import { MetricsGroupLive } from "@/server/handlers/metrics";
import { OpinionsGroupLive } from "@/server/handlers/opinions";
import { CaseRepository } from "@/server/repositories/case-repo";
import { JudgeRepository } from "@/server/repositories/judge-repo";
import { LawCacheRepository } from "@/server/repositories/law-cache-repo";
import { MetricsRepository } from "@/server/repositories/metrics-repo";
import { OpinionRepository } from "@/server/repositories/opinion-repo";
import { AiService } from "@/server/services/ai";
import { EGovLawService } from "@/server/services/egov-law";
import { AppApi } from "@/shared/api";

export const RepositoriesLive = Layer.mergeAll(
  JudgeRepository.layer,
  CaseRepository.layer,
  OpinionRepository.layer,
  LawCacheRepository.layer,
  MetricsRepository.layer,
);

export const makeAiAndLawLayer = (mode: RuntimeMode) => {
  if (mode === "mock") {
    return Layer.mergeAll(EGovLawService.mockLayer, AiService.mockLayer);
  }
  const egovLive = EGovLawService.liveLayer;
  const aiLive = AiService.liveLayer.pipe(Layer.provide(egovLive));
  return Layer.mergeAll(egovLive, aiLive);
};

export const HandlersLive = Layer.mergeAll(
  HealthGroupLive,
  JudgesGroupLive,
  CasesGroupLive,
  OpinionsGroupLive,
  LawsGroupLive,
  MetricsGroupLive,
);

export const AppApiLive = HttpApiBuilder.layer(AppApi).pipe(
  Layer.provide(HandlersLive),
  Layer.provide(HttpServer.layerServices),
);
