import type { ComputedPlotCoordinates } from "@/server/repositories/opinion-repo";
import type { ReasonId } from "@/shared/domain/opinion";

const REASON_VECTORS: Record<ReasonId, { readonly x: number; readonly y: number }> = {
  rights: { x: -0.68, y: 0.25 },
  impact: { x: -0.58, y: -0.18 },
  reasoning: { x: 0.12, y: 0.65 },
  institutions: { x: 0.72, y: 0.15 },
  undecided: { x: 0.05, y: -0.68 },
};

const hashSeed = (value: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const pickClusterLabel = (
  reasons: ReadonlyArray<ReasonId>,
  plotX: number,
  plotY: number,
): string => {
  if (reasons.includes("undecided") || plotY <= -0.35) {
    return "論点をさらに深掘り・再検討";
  }
  if (plotX <= -0.25 && plotY >= 0) {
    return "個人の権利・尊厳を重視";
  }
  if (plotX <= -0.25 && plotY < 0) {
    return "当事者の暮らしへの影響を懸念";
  }
  if (plotX >= 0.25 && plotY >= 0) {
    return "制度設計と司法・立法の役割を重視";
  }
  if (plotX >= 0.25 && plotY < 0) {
    return "制度の枠組みと今後の立法課題に注目";
  }
  return "判断の理由と根拠の筋道を検証";
};

export const computeDeterministicPlot = (input: {
  readonly requestId: string;
  readonly reasons: ReadonlyArray<ReasonId>;
  readonly memo: string | null;
}): ComputedPlotCoordinates => {
  const activeReasons = input.reasons.length > 0 ? input.reasons : (["undecided"] as const);
  let sumX = 0;
  let sumY = 0;

  for (const reason of activeReasons) {
    const vector = REASON_VECTORS[reason];
    sumX += vector.x;
    sumY += vector.y;
  }

  let x = sumX / activeReasons.length;
  let y = sumY / activeReasons.length;

  const memo = input.memo ?? "";
  if (/国会|立法|制度|三権分立|枠組み/.test(memo)) x += 0.18;
  if (/権利|自由|個人|当事者|暮らし|生活|平等/.test(memo)) x -= 0.18;
  if (/納得|妥当|根拠|理由|理解/.test(memo)) y += 0.16;
  if (/疑問|わから|難し|懸念|もっと|反対|違憲/.test(memo)) y -= 0.16;

  // Deterministic jitter from requestId so points with identical reasons spread out cleanly
  const h1 = hashSeed(`${input.requestId}:x`);
  const h2 = hashSeed(`${input.requestId}:y`);
  const jitterX = ((h1 % 1000) / 1000 - 0.5) * 0.18;
  const jitterY = ((h2 % 1000) / 1000 - 0.5) * 0.18;

  const plotX = Number(clamp(x + jitterX, -0.92, 0.92).toFixed(3));
  const plotY = Number(clamp(y + jitterY, -0.92, 0.92).toFixed(3));

  return {
    plotX,
    plotY,
    clusterLabel: pickClusterLabel(activeReasons, plotX, plotY),
  };
};
