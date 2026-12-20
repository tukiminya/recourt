import { createGateway } from "@ai-sdk/gateway";
import { generateText, Output, stepCountIs, tool } from "ai";
import { Context, Effect, Layer } from "effect";
import { z } from "zod";
import { AI_MODEL_ID, RuntimeConfig } from "@/server/config/runtime-mode";
import type { ComputedPlotCoordinates } from "@/server/repositories/opinion-repo";
import { EGovLawService } from "@/server/services/egov-law";
import { computeDeterministicPlot } from "@/server/services/plot-mapper";
import type { CaseDetail } from "@/shared/domain/case";
import { OPINION_KIND_LABELS } from "@/shared/domain/judge";
import type { LawMention } from "@/shared/domain/law";
import { REASON_LABEL_MAP, type ReasonId } from "@/shared/domain/opinion";
import {
  type ChatMessage,
  type ReadingCitation,
  type ReadingDepth,
  type ReadingParagraph,
  type ReadingSection,
  type ReadingStreamEvent,
  type ReDiscussionContext,
} from "@/shared/domain/reading";
import { ExternalApiError } from "@/shared/errors";
import {
  extractLawMentionsFromText,
  normalizeArticleNumber,
  normalizeLawTitle,
} from "@/shared/law-parser";

export interface ReadingGenerationInput {
  readonly courtCase: CaseDetail;
  readonly section: ReadingSection;
  readonly depth: ReadingDepth;
  readonly judgeId?: string | undefined;
  readonly messages?: ReadonlyArray<ChatMessage> | undefined;
  readonly reDiscussion?: ReDiscussionContext | undefined;
  readonly signal?: AbortSignal | undefined;
}

export interface OpinionPlotInput {
  readonly requestId: string;
  readonly caseTitle: string;
  readonly caseConclusion: string;
  readonly reasons: ReadonlyArray<ReasonId>;
  readonly memo: string | null;
}

export interface AiServiceContract {
  readonly streamReading: (
    input: ReadingGenerationInput,
    onEvent: (event: ReadingStreamEvent) => void,
  ) => Effect.Effect<void, ExternalApiError>;
  readonly computeOpinionPlot: (input: OpinionPlotInput) => Effect.Effect<ComputedPlotCoordinates>;
}

const SECTION_LABELS: Record<ReadingSection, string> = {
  overview: "全体像",
  background: "背景",
  issue: "争点",
  reason: "判断理由",
};

const DEPTH_INSTRUCTIONS: Record<ReadingDepth, string> = {
  short: "短く、全体で2〜3文・最大2段落に絞って要点を説明します。",
  standard: "標準の詳しさで、3〜4段落・各段落160字程度を目安に整理します。",
  detailed: "詳しく、背景・争点・個別意見の違いまで4〜6段落・各段落220字程度で丁寧に説明します。",
};

const buildCitations = (
  courtCase: CaseDetail,
  passageKeys: ReadonlyArray<string>,
): ReadonlyArray<ReadingCitation> => {
  const uniqueKeys = [...new Set(passageKeys)];
  const citations: Array<ReadingCitation> = [];
  for (const key of uniqueKeys) {
    const passage = courtCase.passages.find((item) => item.passageKey === key);
    if (!passage) continue;
    citations.push({
      passageKey: passage.passageKey,
      page: passage.page,
      excerpt: passage.content,
      pdfUrl: `${courtCase.pdfUrl}#page=${passage.page}`,
    });
  }
  return citations;
};

const mergeLawMentions = (
  text: string,
  provided: ReadonlyArray<{
    readonly label: string;
    readonly lawTitle: string;
    readonly articleNumber?: string | null | undefined;
  }>,
): ReadonlyArray<LawMention> => {
  const fromText = extractLawMentionsFromText(text);
  const seen = new Set(fromText.map((m) => `${m.label}:${m.lawTitle}:${m.articleNumber ?? ""}`));
  const merged: Array<LawMention> = [...fromText];

  for (const item of provided) {
    if (!text.includes(item.label)) continue;
    const mention: LawMention = {
      label: item.label,
      lawTitle: normalizeLawTitle(item.lawTitle),
      articleNumber: normalizeArticleNumber(item.articleNumber),
    };
    const key = `${mention.label}:${mention.lawTitle}:${mention.articleNumber ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(mention);
  }
  return merged;
};

const buildSystemPrompt = (input: ReadingGenerationInput): string => {
  const focusJudge = input.judgeId
    ? input.courtCase.opinions.find((op) => op.judgeId === input.judgeId)
    : undefined;

  const lines = [
    "あなたは「再考裁（Recourt）」の日本語の判例読解・議論ガイドです。",
    "利用者が裁判や裁判官の判断を自分で理解し、多角的に考えられるよう支援します。裁判官への評価点や投票先の推薦は一切行いません。",
    "提供された判例資料・原文パッセージだけを判決の根拠とし、当事者の主張・法廷意見・補足意見・反対意見を明確に区別してください。",
    "法令名や条文に言及する際は、提供されている e-Gov 法令検索ツール（searchLaw / getLawArticle）を使って正確な条文を確認し、本文中に「民法第750条」「日本国憲法第24条」のように明記したうえで lawMentions にも含めてください。",
    `表示中の項目: ${SECTION_LABELS[input.section]}。`,
    `詳しさの方針: ${DEPTH_INSTRUCTIONS[input.depth]}`,
    "各段落は kind を 'judgment'（判例本文に基づく説明）、'explanation'（一般的な法制度や視点の整理）、'unavailable'（資料から確認できない事項）のいずれかに分類してください。",
    "kind='judgment' の段落には、提供された passages に存在する passageKey のみを passageKeys に指定してください。",
  ];

  if (focusJudge) {
    lines.push(
      `現在注目している裁判官: ${focusJudge.judgeName}（${OPINION_KIND_LABELS[focusJudge.opinionKind]}）。この裁判官の立場と他の意見との違いにも触れてください。`,
    );
  }

  if (input.reDiscussion) {
    const reasonLabels = input.reDiscussion.reasonIds
      .map((id) => REASON_LABEL_MAP[id as ReasonId] ?? id)
      .join("・");
    lines.push(
      `【再議論モード】利用者はプロット上の意見分布から「${input.reDiscussion.clusterLabel}」（重視した論点: ${reasonLabels || "未指定"}${input.reDiscussion.memo ? ` / 視点メモ: 「${input.reDiscussion.memo}」` : ""}）という視点を起点に再議論しています。この視点を尊重しつつ、対照的な論点や関連する個別意見・条文もあわせて提示してください。`,
    );
  }

  return lines.join("\n");
};

const generatedReadingSchema = z.object({
  paragraphs: z
    .array(
      z.object({
        kind: z.enum(["judgment", "explanation", "unavailable"]),
        text: z.string().min(1),
        passageKeys: z.array(z.string()).default([]),
        lawMentions: z
          .array(
            z.object({
              label: z.string(),
              lawTitle: z.string(),
              articleNumber: z.string().nullable().optional(),
            }),
          )
          .default([]),
      }),
    )
    .min(1)
    .max(6),
});

const plotOutputSchema = z.object({
  plotX: z.number().min(-0.95).max(0.95),
  plotY: z.number().min(-0.95).max(0.95),
  clusterLabel: z.string().min(2).max(28),
});

const buildMockParagraphs = (input: ReadingGenerationInput): ReadonlyArray<ReadingParagraph> => {
  const { courtCase, section, depth, judgeId, messages, reDiscussion } = input;
  const focusOpinion = judgeId
    ? courtCase.opinions.find((op) => op.judgeId === judgeId)
    : undefined;
  const firstPassage = courtCase.passages[0];
  const middlePassage = courtCase.passages[Math.min(1, courtCase.passages.length - 1)];
  const decisionPassage = courtCase.passages[Math.min(2, courtCase.passages.length - 1)];
  const individualPassages = courtCase.passages.slice(3);

  const makeParagraph = (
    kind: ReadingParagraph["kind"],
    text: string,
    passageKeys: ReadonlyArray<string>,
  ): ReadingParagraph => ({
    kind,
    text,
    citations: buildCitations(courtCase, passageKeys),
    lawMentions: extractLawMentionsFromText(text),
  });

  if (messages && messages.length > 0) {
    const lastUserMessage = messages.toReversed().find((m) => m.role === "user")?.content ?? "";
    const paragraphs: Array<ReadingParagraph> = [];

    if (reDiscussion) {
      const reasonText = reDiscussion.reasonIds
        .map((id) => REASON_LABEL_MAP[id as ReasonId] ?? id)
        .join("・");
      paragraphs.push(
        makeParagraph(
          "explanation",
          `プロット上の視点「${reDiscussion.clusterLabel}」（重視した論点: ${reasonText || "複数の論点"}）を踏まえて、「${lastUserMessage.slice(0, 60)}」について整理します。`,
          [],
        ),
      );
    }

    const answerText = focusOpinion
      ? `「${lastUserMessage.slice(0, 50)}」に関連して、${courtCase.title}（${courtCase.caseNumber}）では、法廷意見は「${courtCase.conclusion}」と判断しました。一方、${focusOpinion.judgeName}裁判官は${OPINION_KIND_LABELS[focusOpinion.opinionKind]}として「${focusOpinion.summary}」と述べています。`
      : `「${lastUserMessage.slice(0, 50)}」に関連して、${courtCase.title}（${courtCase.caseNumber}）では「${courtCase.conclusion}」と判断されました。${middlePassage?.content ?? courtCase.summary}`;

    paragraphs.push(
      makeParagraph(
        "judgment",
        answerText,
        [middlePassage?.passageKey, decisionPassage?.passageKey].filter((v): v is string =>
          Boolean(v),
        ),
      ),
    );

    if (depth !== "short") {
      const dissenting = courtCase.opinions.filter((op) => op.opinionKind !== "majority");
      if (dissenting.length > 0) {
        const diffText = dissenting
          .map(
            (op) =>
              `${op.judgeName}裁判官（${OPINION_KIND_LABELS[op.opinionKind]}）: ${op.summary}`,
          )
          .join(" ");
        paragraphs.push(
          makeParagraph(
            "judgment",
            `個別意見との違いを見ると、${diffText}`,
            individualPassages.map((p) => p.passageKey).slice(0, 2),
          ),
        );
      }
      paragraphs.push(
        makeParagraph(
          "explanation",
          "文章中の下線付き法令名にカーソルを合わせると、e-Gov 法令情報から条文の抜粋を確認できます。さらに別の角度から比べたい論点があれば続けて質問してください。",
          [],
        ),
      );
    }

    return paragraphs;
  }

  const sectionParagraphs: Array<ReadingParagraph> = [];
  if (section === "overview") {
    sectionParagraphs.push(
      makeParagraph(
        "judgment",
        `この裁判（${courtCase.caseNumber}・${courtCase.decisionDate}）の問いは「${courtCase.question}」です。${courtCase.conclusion}`,
        [decisionPassage?.passageKey ?? firstPassage?.passageKey].filter((v): v is string =>
          Boolean(v),
        ),
      ),
    );
    if (depth !== "short") {
      sectionParagraphs.push(
        makeParagraph(
          "judgment",
          courtCase.summary,
          [firstPassage?.passageKey, middlePassage?.passageKey].filter((v): v is string =>
            Boolean(v),
          ),
        ),
      );
    }
  } else if (section === "background") {
    sectionParagraphs.push(
      makeParagraph(
        "judgment",
        firstPassage?.content ?? courtCase.summary,
        firstPassage ? [firstPassage.passageKey] : [],
      ),
    );
    if (depth !== "short" && middlePassage) {
      sectionParagraphs.push(
        makeParagraph("judgment", middlePassage.content, [middlePassage.passageKey]),
      );
    }
  } else if (section === "issue") {
    sectionParagraphs.push(
      makeParagraph(
        "judgment",
        `主な争点は「${courtCase.question}」という点にあります。${middlePassage?.content ?? courtCase.summary}`,
        [middlePassage?.passageKey].filter((v): v is string => Boolean(v)),
      ),
    );
    if (depth !== "short") {
      sectionParagraphs.push(
        makeParagraph(
          "explanation",
          "同じ事実関係や条文を前にしても、「個人の権利・自由の制約をどこまで許すか」と「国会による立法・制度整備との役割分担をどう考えるか」の比重によって裁判官の意見が分かれることがあります。",
          [],
        ),
      );
    }
  } else {
    sectionParagraphs.push(
      makeParagraph(
        "judgment",
        decisionPassage?.content ?? courtCase.conclusion,
        [decisionPassage?.passageKey].filter((v): v is string => Boolean(v)),
      ),
    );
    if (focusOpinion) {
      sectionParagraphs.push(
        makeParagraph(
          "judgment",
          `${focusOpinion.judgeName}裁判官（${OPINION_KIND_LABELS[focusOpinion.opinionKind]}）の立場: ${focusOpinion.summary}`,
          individualPassages.map((p) => p.passageKey).slice(0, 2),
        ),
      );
    } else if (depth !== "short" && individualPassages.length > 0) {
      for (const passage of individualPassages.slice(0, depth === "detailed" ? 2 : 1)) {
        sectionParagraphs.push(makeParagraph("judgment", passage.content, [passage.passageKey]));
      }
    }
  }

  if (depth === "detailed") {
    const compareText = courtCase.opinions
      .map(
        (op) =>
          `${op.judgeName}裁判官は${OPINION_KIND_LABELS[op.opinionKind]}（p.${op.pageStart}-${op.pageEnd}）`,
      )
      .join("、");
    sectionParagraphs.push(
      makeParagraph(
        "explanation",
        `関与した裁判官の立場を俯瞰すると、${compareText}となっています。気になる法令名をホバーして条文を確かめたうえで、下のステップからご自身の重視した論点をプロットしてみてください。`,
        [],
      ),
    );
  }

  return sectionParagraphs;
};

export class AiService extends Context.Service<AiService, AiServiceContract>()(
  "@recourt/AiService",
) {
  static readonly mockLayer = Layer.succeed(AiService, {
    streamReading: (input, onEvent) =>
      Effect.sync(() => {
        const paragraphs = buildMockParagraphs(input);
        const firstLaw = paragraphs.flatMap((p) => p.lawMentions)[0];
        if (firstLaw) {
          onEvent({
            type: "tool",
            toolName: "getLawArticle",
            label: `e-Gov 法令参照（モック）: ${firstLaw.label}`,
          });
        }
        for (const paragraph of paragraphs) {
          onEvent({ type: "paragraph", paragraph });
        }
        onEvent({ type: "done", mode: "mock" });
      }),

    computeOpinionPlot: (input) =>
      Effect.logInfo("opinion_plot.computed").pipe(
        Effect.annotateLogs({
          plotEngine: "deterministic",
          reason: "mock_mode",
          runtimeMode: "mock",
        }),
        Effect.as(computeDeterministicPlot(input)),
      ),
  });

  static readonly liveLayer = Layer.effect(
    AiService,
    Effect.gen(function* () {
      const config = yield* RuntimeConfig;
      const egovLaw = yield* EGovLawService;

      const getModel = () => {
        const gateway = createGateway(
          config.aiGatewayApiKey ? { apiKey: config.aiGatewayApiKey } : {},
        );
        return gateway(config.model || AI_MODEL_ID);
      };

      const streamReading: AiServiceContract["streamReading"] = (input, onEvent) =>
        Effect.tryPromise({
          try: async () => {
            const model = getModel();

            const searchLawTool = tool({
              description: "e-Gov 法令APIから法令名で法令ID・法令番号を検索します。",
              inputSchema: z.object({
                title: z.string().min(1).describe("検索する法令名（例: 民法、日本国憲法、戸籍法）"),
              }),
              execute: async ({ title }) => {
                onEvent({
                  type: "tool",
                  toolName: "searchLaw",
                  label: `e-Gov 法令検索: ${title}`,
                });
                const results = await Effect.runPromise(
                  egovLaw.search(title).pipe(Effect.catch(() => Effect.succeed([]))),
                );
                return { candidates: results };
              },
            });

            const getLawArticleTool = tool({
              description: "e-Gov 法令APIから特定の法令・条文の概要と抜粋を取得します。",
              inputSchema: z.object({
                lawTitle: z.string().min(1).describe("法令名（例: 民法、日本国憲法）"),
                articleNumber: z
                  .string()
                  .nullable()
                  .optional()
                  .describe("条文番号（例: '750', '24'）。条文を特定しない場合は null"),
              }),
              execute: async ({ lawTitle, articleNumber }) => {
                const label = articleNumber ? `${lawTitle} 第${articleNumber}条` : lawTitle;
                onEvent({
                  type: "tool",
                  toolName: "getLawArticle",
                  label: `e-Gov 条文参照: ${label}`,
                });
                const result = await Effect.runPromise(
                  egovLaw
                    .lookup({ lawTitle, articleNumber: articleNumber ?? null })
                    .pipe(Effect.catch(() => Effect.succeed(null))),
                );
                return result ?? { found: false, lawTitle, articleNumber: articleNumber ?? null };
              },
            });

            const contextPayload = {
              case: {
                id: input.courtCase.id,
                title: input.courtCase.title,
                question: input.courtCase.question,
                decisionDate: input.courtCase.decisionDate,
                caseNumber: input.courtCase.caseNumber,
                conclusion: input.courtCase.conclusion,
                opinions: input.courtCase.opinions.map((op) => ({
                  judgeName: op.judgeName,
                  opinionKind: OPINION_KIND_LABELS[op.opinionKind],
                  summary: op.summary,
                  pages: `${op.pageStart}-${op.pageEnd}`,
                })),
              },
              passages: input.courtCase.passages.map((p) => ({
                passageKey: p.passageKey,
                page: p.page,
                content: p.content,
              })),
            };

            const conversationLines = (input.messages ?? [])
              .slice(-12)
              .map((m) => `${m.role === "user" ? "利用者" : "ガイド"}: ${m.content}`)
              .join("\n");

            const userPrompt =
              conversationLines.length > 0
                ? `判例資料:\n${JSON.stringify(contextPayload)}\n\nこれまでの会話:\n${conversationLines}\n\n利用者の最後の質問に答えてください。`
                : `判例資料:\n${JSON.stringify(contextPayload)}\n\n項目「${SECTION_LABELS[input.section]}」を説明してください。`;

            const result = await generateText({
              model,
              system: buildSystemPrompt(input),
              prompt: userPrompt,
              tools: {
                searchLaw: searchLawTool,
                getLawArticle: getLawArticleTool,
              },
              stopWhen: stepCountIs(4),
              output: Output.object({
                schema: generatedReadingSchema,
              }),
              ...(input.signal ? { abortSignal: input.signal } : {}),
            });

            const generated = result.output;
            for (const raw of generated.paragraphs) {
              const citations = buildCitations(input.courtCase, raw.passageKeys);
              const kind =
                raw.kind === "judgment" && citations.length === 0 ? "explanation" : raw.kind;
              const paragraph: ReadingParagraph = {
                kind,
                text: raw.text,
                citations,
                lawMentions: mergeLawMentions(raw.text, raw.lawMentions),
              };
              onEvent({ type: "paragraph", paragraph });
            }
            onEvent({ type: "done", mode: "live" });
          },
          catch: (cause) =>
            new ExternalApiError({
              service: "vercel-ai-gateway",
              message:
                cause instanceof Error ? cause.message : "AI 読解の生成中にエラーが発生しました。",
            }),
        });

      const computeOpinionPlot: AiServiceContract["computeOpinionPlot"] = (input) => {
        if (!config.aiGatewayApiKey?.trim()) {
          return Effect.logInfo("opinion_plot.computed").pipe(
            Effect.annotateLogs({
              plotEngine: "deterministic",
              reason: "ai_gateway_key_unset",
              runtimeMode: config.mode,
            }),
            Effect.as(computeDeterministicPlot(input)),
          );
        }

        return Effect.tryPromise({
          try: async () => {
            const model = getModel();
            const reasonLabels = input.reasons.map((id) => REASON_LABEL_MAP[id]).join("、");
            const result = await generateText({
              model,
              system: [
                "あなたは判例に対する市民の多様な意見を2次元マップ上に配置する分析器です。",
                "賛否や優劣をスコア化するのではなく、意見の観点の広がりを可視化します。",
                "X軸 (-0.95〜0.95): 負=個人の権利・暮らしへの影響重視 / 正=制度設計・司法と立法の役割重視",
                "Y軸 (-0.95〜0.95): 負=残る疑問・再検討したい点が多い / 正=結論の根拠・理由の筋道への納得感が高い",
                "clusterLabel には15文字前後の日本語でその視点の特徴を表すラベルを付けてください。",
              ].join("\n"),
              prompt: JSON.stringify({
                caseTitle: input.caseTitle,
                caseConclusion: input.caseConclusion,
                selectedReasons: reasonLabels,
                memo: input.memo ?? "",
              }),
              output: Output.object({
                schema: plotOutputSchema,
              }),
            });

            return {
              plotX: Number(result.output.plotX.toFixed(3)),
              plotY: Number(result.output.plotY.toFixed(3)),
              clusterLabel: result.output.clusterLabel,
            };
          },
          catch: () => "fallback" as const,
        }).pipe(
          Effect.tap(() =>
            Effect.logInfo("opinion_plot.computed").pipe(
              Effect.annotateLogs({
                plotEngine: "ai_gateway",
                runtimeMode: config.mode,
                model: config.model || AI_MODEL_ID,
              }),
            ),
          ),
          Effect.catch(() =>
            Effect.logInfo("opinion_plot.computed").pipe(
              Effect.annotateLogs({
                plotEngine: "deterministic",
                reason: "ai_gateway_fallback",
                runtimeMode: config.mode,
              }),
              Effect.as(computeDeterministicPlot(input)),
            ),
          ),
        );
      };

      return AiService.of({ streamReading, computeOpinionPlot });
    }),
  );
}
