import { Context, Layer } from "effect";

export const AI_MODEL_ID = "meta/muse-ember";

export type RuntimeMode = "mock" | "live";

declare const RECOURT_MOCK_ENV: string | undefined;

export interface RuntimeModeInput {
  readonly recourtMock?: string | undefined;
  readonly viteMockEnv?: string | undefined;
  readonly appEnv?: string | undefined;
  readonly isViteDev?: boolean | undefined;
}

/**
 * Determines whether mock providers should be used.
 * Rules:
 * 1. Explicit flag wins: RECOURT_MOCK="true" -> mock, RECOURT_MOCK="false" -> live (allows overriding dev)
 * 2. Otherwise, Vite dev environment (import.meta.env.DEV) or APP_ENV="dev" -> mock
 * 3. Otherwise -> live (Vercel AI Gateway + e-Gov Law API)
 */
export const resolveRuntimeMode = (input: RuntimeModeInput): RuntimeMode => {
  const rawFlag = (input.recourtMock?.trim() || input.viteMockEnv?.trim() || "").toLowerCase();
  if (rawFlag === "true" || rawFlag === "1") {
    return "mock";
  }
  if (rawFlag === "false" || rawFlag === "0") {
    return "live";
  }
  if (input.appEnv === "dev" || input.isViteDev === true) {
    return "mock";
  }
  return "live";
};

export const resolveMetricsEnabled = (input: {
  readonly metricsEnabledFlag?: string | undefined;
  readonly mode: RuntimeMode;
}): boolean => {
  const raw = input.metricsEnabledFlag?.trim().toLowerCase() ?? "";
  if (raw === "true" || raw === "1") {
    return true;
  }
  if (raw === "false" || raw === "0") {
    return false;
  }
  return input.mode === "live";
};

export interface RuntimeConfigService {
  readonly mode: RuntimeMode;
  readonly model: string;
  readonly aiGatewayApiKey: string | undefined;
  readonly metricsEnabled: boolean;
}

export class RuntimeConfig extends Context.Service<RuntimeConfig, RuntimeConfigService>()(
  "@recourt/RuntimeConfig",
) {
  static readonly fromEnv = (env: {
    readonly RECOURT_MOCK?: string | undefined;
    readonly RECOURT_METRICS_ENABLED?: string | undefined;
    readonly APP_ENV?: string | undefined;
    readonly AI_GATEWAY_API_KEY?: string | undefined;
  }) => {
    const viteMockEnv = typeof RECOURT_MOCK_ENV === "string" ? RECOURT_MOCK_ENV : undefined;
    const isViteDev = Boolean(import.meta.env?.DEV);

    const mode = resolveRuntimeMode({
      recourtMock: env.RECOURT_MOCK,
      viteMockEnv,
      appEnv: env.APP_ENV,
      isViteDev,
    });
    const metricsEnabled = resolveMetricsEnabled({
      metricsEnabledFlag: env.RECOURT_METRICS_ENABLED,
      mode,
    });

    return Layer.succeed(RuntimeConfig, {
      mode,
      model: AI_MODEL_ID,
      aiGatewayApiKey: env.AI_GATEWAY_API_KEY,
      metricsEnabled,
    });
  };
}
