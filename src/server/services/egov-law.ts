import { Context, Effect, Layer, Option } from "effect";
import { LawCacheRepository } from "@/server/repositories/law-cache-repo";
import type { LawLookupResponse } from "@/shared/domain/law";
import { ExternalApiError, NotFoundError, type StorageError } from "@/shared/errors";
import { normalizeArticleNumber, normalizeLawTitle } from "@/shared/law-parser";

const EGOV_API_BASE = "https://laws.e-gov.go.jp/api/2";

export interface LawSearchCandidate {
  readonly lawId: string;
  readonly lawTitle: string;
  readonly lawNum: string;
  readonly egovUrl: string;
}

export interface EGovLawServiceContract {
  readonly search: (
    title: string,
  ) => Effect.Effect<ReadonlyArray<LawSearchCandidate>, ExternalApiError>;
  readonly lookup: (input: {
    readonly lawTitle: string;
    readonly articleNumber?: string | null;
  }) => Effect.Effect<LawLookupResponse, NotFoundError | ExternalApiError | StorageError>;
}

interface MockLawArticle {
  readonly title: string;
  readonly excerpt: string;
}

interface MockLawRecord {
  readonly lawId: string;
  readonly lawTitle: string;
  readonly lawNum: string;
  readonly overview: string;
  readonly articles: Record<string, MockLawArticle>;
}

const MOCK_LAWS: ReadonlyArray<MockLawRecord> = [
  {
    lawId: "321CONSTITUTION",
    lawTitle: "日本国憲法",
    lawNum: "昭和二十一年憲法",
    overview:
      "国民主権・基本的人権の尊重・平和主義を基本原理とする日本の最高法規です。裁判所の違憲審査権や最高裁判所裁判官の国民審査も定めています。",
    articles: {
      "13": {
        title: "個人の尊重・幸福追求権",
        excerpt:
          "すべて国民は、個人として尊重される。生命、自由及び幸福追求に対する国民の権利については、公共の福祉に反しない限り、立法その他の国政の上で、最大の尊重を必要とする。",
      },
      "14": {
        title: "法の下の平等",
        excerpt:
          "すべて国民は、法の下に平等であつて、人種、信条、性別、社会的身分又は門地により、政治的、経済的又は社会的関係において、差別されない。",
      },
      "15": {
        title: "公務員の選定罷免権・普通選挙",
        excerpt:
          "公務員を選定し、及びこれを罷免することは、国民固有の権利である。公務員の選挙については、成年者による普通選挙を保障する。",
      },
      "24": {
        title: "家族生活における個人の尊厳と両性の平等",
        excerpt:
          "婚姻は、両性の合意のみに基いて成立し、夫婦が同等の権利を有することを基本として、相互の協力により、維持されなければならない。配偶者の選択、財産権、相続、住居の選定、離婚並びに婚姻及び家族に関するその他の事項に関しては、法律は、個人の尊厳と両性の本質的平等に立脚して、制定されなければならない。",
      },
      "79": {
        title: "最高裁判所の構成と国民審査",
        excerpt:
          "最高裁判所の裁判官の任命は、その任命後初めて行はれる衆議院議員総選挙の際国民の審査に付し、その後十年を経過した後初めて行はれる衆議院議員総選挙の際更に審査に付し、その後も同様とする。",
      },
    },
  },
  {
    lawId: "129AC0000000089",
    lawTitle: "民法",
    lawNum: "明治二十九年法律第八十九号",
    overview:
      "私人間における財産関係（契約・所有権・不法行為等）および家族関係（婚姻・親子・相続等）の基本ルールを定める法律です。",
    articles: {
      "750": {
        title: "夫婦の氏",
        excerpt: "夫婦は、婚姻の際に定めるところに従い、夫又は妻の氏を称する。",
      },
    },
  },
  {
    lawId: "322AC0000000224",
    lawTitle: "戸籍法",
    lawNum: "昭和二十二年法律第二百二十四号",
    overview: "日本国民の出生、婚姻、死亡などの身分関係を公証する戸籍制度の手続を定める法律です。",
    articles: {
      "74": {
        title: "婚姻の届出",
        excerpt:
          "婚姻をしようとする者は、次に掲げる事項を届書に記載して、その旨を届け出なければならない。一 夫婦が称する氏 二 その他法務省令で定める事項",
      },
    },
  },
  {
    lawId: "415AC1000000111",
    lawTitle: "性同一性障害者の性別の取扱いの特例に関する法律",
    lawNum: "平成十五年法律第百十一号",
    overview:
      "性同一性障害者について、一定の要件を満たす場合に家庭裁判所の審判によって法令上の性別の取扱いを変更できる特例を定める法律です。",
    articles: {
      "3": {
        title: "性別の取扱いの変更の審判",
        excerpt:
          "家庭裁判所は、性同一性障害者であつて次の各号のいずれにも該当するものについて、その者の請求により、性別の取扱いの変更の審判をすることができる。（1号: 18歳以上、2号: 現に婚姻していないこと、3号: 現に未成年の子がいないこと、4号: 生殖腺がないこと又は生殖腺の機能を永続的に欠く状態にあること、5号: その身体について他の性別に係る身体の性器に係る部分に近似する外観を備えていること）",
      },
    },
  },
  {
    lawId: "322AC0000000136",
    lawTitle: "最高裁判所裁判官国民審査法",
    lawNum: "昭和二十二年法律第百三十六号",
    overview:
      "日本国憲法第79条に基づき、最高裁判所裁判官の国民審査の実施方法・投票手続・効力等を定める法律です。2022年最高裁判決を受け、在外審査制度が整備されました。",
    articles: {
      "4": {
        title: "審査の期日及び方法",
        excerpt:
          "国民審査は、衆議院議員総選挙の期日に、投票により行う。罷免を可とする裁判官については投票用紙の該当欄に×印を記載する。",
      },
    },
  },
  {
    lawId: "322AC0000000125",
    lawTitle: "国家賠償法",
    lawNum: "昭和二十二年法律第百二十五号",
    overview:
      "国または公共団体の公権力の行使等により違法に損害を受けた国民に対する賠償責任を定める法律です。",
    articles: {
      "1": {
        title: "公権力の行使に基づく損害の賠償責任",
        excerpt:
          "国又は公共団体の公権力の行使に当る公務員が、その職務を行うについて、故意又は過失によつて違法に他人に損害を加えたときは、国又は公共団体が、これを賠償する責に任ずる。",
      },
    },
  },
];

const toEgovUrl = (lawId: string): string => `https://laws.e-gov.go.jp/law/${lawId}`;

const findMockLaw = (lawTitle: string): MockLawRecord | undefined => {
  const canonical = normalizeLawTitle(lawTitle);
  return (
    MOCK_LAWS.find((law) => law.lawTitle === canonical) ??
    MOCK_LAWS.find((law) => law.lawTitle.includes(canonical) || canonical.includes(law.lawTitle))
  );
};

interface EgovLawsResponse {
  readonly laws?: ReadonlyArray<{
    readonly law_info?: {
      readonly law_id?: string;
      readonly law_num?: string;
    };
    readonly revision_info?: {
      readonly law_title?: string;
    };
    readonly current_revision_info?: {
      readonly law_title?: string;
    };
  }>;
}

const collectTextFromNode = (node: unknown, depth = 0): string => {
  if (depth > 16 || node === null || node === undefined) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) {
    return node.map((item) => collectTextFromNode(item, depth + 1)).join("");
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    if ("children" in record) {
      return collectTextFromNode(record.children, depth + 1);
    }
    return Object.entries(record)
      .filter(([key]) => !key.startsWith("@") && key !== "tag" && key !== "attr")
      .map(([, val]) => collectTextFromNode(val, depth + 1))
      .join("");
  }
  return "";
};

const findArticleInTree = (
  node: unknown,
  articleNum: string,
  depth = 0,
): { readonly title: string | null; readonly text: string } | null => {
  if (depth > 18 || node === null || node === undefined) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findArticleInTree(item, articleNum, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    const attr = record.attr as Record<string, unknown> | undefined;
    const tag = record.tag;
    const numAttr =
      (typeof attr?.Num === "string" ? attr.Num : undefined) ??
      (typeof record["@Num"] === "string" ? record["@Num"] : undefined);

    if (
      (tag === "Article" || "ArticleTitle" in record || "ArticleCaption" in record) &&
      numAttr !== undefined
    ) {
      const normalized = numAttr.replace(/_/g, "の");
      if (normalized === articleNum || numAttr === articleNum) {
        const text = collectTextFromNode(record).replace(/\s+/g, " ").trim();
        if (text.length > 0) {
          return { title: `第${articleNum}条`, text: text.slice(0, 600) };
        }
      }
    }

    for (const value of Object.values(record)) {
      const found = findArticleInTree(value, articleNum, depth + 1);
      if (found) return found;
    }
  }
  return null;
};

const searchLiveEgov: EGovLawServiceContract["search"] = (title) =>
  Effect.tryPromise({
    try: async () => {
      const canonical = normalizeLawTitle(title);
      const url = new URL(`${EGOV_API_BASE}/laws`);
      url.searchParams.set("law_title", canonical);
      url.searchParams.set("limit", "5");

      const response = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`e-Gov API /laws returned status ${response.status}`);
      }

      const payload = (await response.json()) as EgovLawsResponse;
      const laws = payload.laws ?? [];
      return laws
        .map((item): LawSearchCandidate | null => {
          const lawId = item.law_info?.law_id;
          const resolvedTitle =
            item.current_revision_info?.law_title ?? item.revision_info?.law_title;
          if (!lawId || !resolvedTitle) return null;
          return {
            lawId,
            lawTitle: resolvedTitle,
            lawNum: item.law_info?.law_num ?? "",
            egovUrl: toEgovUrl(lawId),
          };
        })
        .filter((item): item is LawSearchCandidate => item !== null);
    },
    catch: (cause) =>
      new ExternalApiError({
        service: "e-gov-law-api",
        message: cause instanceof Error ? cause.message : "e-Gov 法令検索に失敗しました。",
      }),
  });

export class EGovLawService extends Context.Service<EGovLawService, EGovLawServiceContract>()(
  "@recourt/EGovLawService",
) {
  static readonly mockLayer = Layer.succeed(EGovLawService, {
    search: (title) =>
      Effect.sync(() => {
        const canonical = normalizeLawTitle(title);
        const matches = MOCK_LAWS.filter(
          (law) =>
            law.lawTitle.includes(canonical) ||
            canonical.includes(law.lawTitle) ||
            law.overview.includes(title),
        );
        return matches.map((law) => ({
          lawId: law.lawId,
          lawTitle: law.lawTitle,
          lawNum: law.lawNum,
          egovUrl: toEgovUrl(law.lawId),
        }));
      }),

    lookup: ({ lawTitle, articleNumber }) =>
      Effect.gen(function* () {
        const normalizedTitle = normalizeLawTitle(lawTitle);
        const normalizedArticle = normalizeArticleNumber(articleNumber);
        const record = findMockLaw(normalizedTitle);

        if (!record) {
          return yield* new NotFoundError({
            resource: "law",
            id: lawTitle,
            message: `法令「${lawTitle}」のモックデータが見つかりませんでした。`,
          });
        }

        const article = normalizedArticle ? record.articles[normalizedArticle] : undefined;
        return {
          lawId: record.lawId,
          lawTitle: record.lawTitle,
          lawNum: record.lawNum,
          articleNumber: normalizedArticle,
          articleTitle: article?.title ?? null,
          excerpt: article
            ? `第${normalizedArticle}条（${article.title}）: ${article.excerpt}`
            : record.overview,
          egovUrl: toEgovUrl(record.lawId),
          source: "mock" as const,
        };
      }),
  });

  static readonly liveLayer = Layer.effect(
    EGovLawService,
    Effect.gen(function* () {
      const cache = yield* LawCacheRepository;
      const search = searchLiveEgov;

      const lookup: EGovLawServiceContract["lookup"] = Effect.fn("EGovLawService.lookup")(
        function* ({ lawTitle, articleNumber }) {
          const normalizedTitle = normalizeLawTitle(lawTitle);
          const normalizedArticle = normalizeArticleNumber(articleNumber);
          const cacheKey = `v2:${normalizedTitle}:${normalizedArticle ?? "overview"}`;

          const cached = yield* cache.get(cacheKey);
          if (Option.isSome(cached)) {
            return cached.value;
          }

          const candidates = yield* search(normalizedTitle);
          const bestMatch =
            candidates.find((item) => item.lawTitle === normalizedTitle) ?? candidates[0];

          if (!bestMatch) {
            return yield* new NotFoundError({
              resource: "law",
              id: lawTitle,
              message: `e-Gov 法令APIで「${lawTitle}」が見つかりませんでした。`,
            });
          }

          const articleResult = yield* Effect.tryPromise({
            try: async (): Promise<{
              readonly articleTitle: string | null;
              readonly excerpt: string;
            }> => {
              const url = new URL(
                `${EGOV_API_BASE}/law_data/${encodeURIComponent(bestMatch.lawId)}`,
              );
              url.searchParams.set("json_format", "light");
              url.searchParams.set("omit_amendment_suppl_provision", "true");
              if (normalizedArticle) {
                const egovNum = normalizedArticle.replace(/の/g, "_");
                url.searchParams.set("elm", `MainProvision-Article[${egovNum}]`);
              }

              const response = await fetch(url.toString(), {
                headers: { Accept: "application/json" },
              });

              if (response.ok) {
                const body = (await response.json()) as Record<string, unknown>;
                const fullText = body.law_full_text ?? body;
                if (normalizedArticle) {
                  const found = findArticleInTree(fullText, normalizedArticle);
                  if (found) {
                    return { articleTitle: found.title, excerpt: found.text };
                  }
                }
                const plain = collectTextFromNode(fullText).replace(/\s+/g, " ").trim();
                if (plain.length > 0) {
                  return {
                    articleTitle: normalizedArticle ? `第${normalizedArticle}条` : null,
                    excerpt: plain.slice(0, 420),
                  };
                }
              }

              return {
                articleTitle: normalizedArticle ? `第${normalizedArticle}条` : null,
                excerpt: `${bestMatch.lawTitle}（${bestMatch.lawNum}）。詳細は e-Gov 法令検索の原文ページで確認できます。`,
              };
            },
            catch: (cause) =>
              new ExternalApiError({
                service: "e-gov-law-api",
                message:
                  cause instanceof Error ? cause.message : "e-Gov 法令本文の取得に失敗しました。",
              }),
          });

          const entry = {
            lawId: bestMatch.lawId,
            lawTitle: bestMatch.lawTitle,
            lawNum: bestMatch.lawNum,
            articleNumber: normalizedArticle,
            articleTitle: articleResult.articleTitle,
            excerpt: articleResult.excerpt,
            egovUrl: bestMatch.egovUrl,
          };

          yield* cache.set(cacheKey, entry);

          return {
            ...entry,
            source: "egov" as const,
          };
        },
      );

      return EGovLawService.of({ search, lookup });
    }),
  );
}
