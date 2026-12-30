import fs from "node:fs";
import path from "node:path";
import { assert, describe, it } from "@effect/vitest";

const rootDir = path.resolve(import.meta.dirname, "../..");

const readSource = (relativePath: string): string =>
  fs.readFileSync(path.join(rootDir, relativePath), "utf8");

describe("Core flow visibility and preserved deep links / AI Gateway", () => {
  it("hides TopicCaseExplorer from the home route and header navigation", () => {
    const indexRoute = readSource("src/client/routes/index.tsx");
    const header = readSource("src/client/components/Header.tsx");

    assert.isFalse(indexRoute.includes("TopicCaseExplorer"));
    assert.isTrue(indexRoute.includes("JudgeExplorer"));
    assert.isFalse(header.includes("判決トピックから探す"));
  });

  it("hides CaseGuidePanel and CaseChatPanel from CaseLoopWorkspace", () => {
    const workspace = readSource("src/client/features/reading/CaseLoopWorkspace.tsx");
    const loopStepper = readSource("src/client/components/LoopStepper.tsx");

    assert.isFalse(workspace.includes("CaseGuidePanel"));
    assert.isFalse(workspace.includes("CaseChatPanel"));
    assert.isFalse(workspace.includes("onAskAboutLaw"));
    assert.isFalse(workspace.includes("onStartReDiscussion"));
    assert.isTrue(workspace.includes("courtCase.edition"));
    assert.isFalse(loopStepper.includes("rediscuss"));
  });

  it("keeps deep link routes and AI Gateway / computeOpinionPlot intact", () => {
    const routeTree = readSource("src/client/routeTree.gen.ts");
    const aiService = readSource("src/server/services/ai.ts");
    const packageJson = readSource("package.json");

    assert.isTrue(routeTree.includes("'/'"));
    assert.isTrue(routeTree.includes("'/cases/$caseId'"));
    assert.isTrue(routeTree.includes("'/judges/$judgeId'"));
    assert.isTrue(aiService.includes("@ai-sdk/gateway"));
    assert.isTrue(aiService.includes("computeOpinionPlot"));
    assert.isTrue(packageJson.includes("@ai-sdk/gateway"));
  });
});
