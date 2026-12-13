import type { LawMention } from "./domain/law";

export interface LawAliasEntry {
  readonly canonicalTitle: string;
  readonly aliases: ReadonlyArray<string>;
}

export const KNOWN_LAW_ALIASES: ReadonlyArray<LawAliasEntry> = [
  {
    canonicalTitle: "日本国憲法",
    aliases: ["日本国憲法", "憲法"],
  },
  {
    canonicalTitle: "性同一性障害者の性別の取扱いの特例に関する法律",
    aliases: ["性同一性障害者の性別の取扱いの特例に関する法律", "性同一性障害特例法", "特例法"],
  },
  {
    canonicalTitle: "最高裁判所裁判官国民審査法",
    aliases: ["最高裁判所裁判官国民審査法", "国民審査法"],
  },
  {
    canonicalTitle: "民法",
    aliases: ["民法"],
  },
  {
    canonicalTitle: "戸籍法",
    aliases: ["戸籍法"],
  },
  {
    canonicalTitle: "国家賠償法",
    aliases: ["国家賠償法"],
  },
  {
    canonicalTitle: "公職選挙法",
    aliases: ["公職選挙法"],
  },
  {
    canonicalTitle: "刑法",
    aliases: ["刑法"],
  },
  {
    canonicalTitle: "刑事訴訟法",
    aliases: ["刑事訴訟法"],
  },
  {
    canonicalTitle: "民事訴訟法",
    aliases: ["民事訴訟法"],
  },
  {
    canonicalTitle: "行政事件訴訟法",
    aliases: ["行政事件訴訟法"],
  },
  {
    canonicalTitle: "労働基準法",
    aliases: ["労働基準法"],
  },
  {
    canonicalTitle: "消費者契約法",
    aliases: ["消費者契約法"],
  },
];

export const normalizeLawTitle = (rawTitle: string): string => {
  const trimmed = rawTitle.trim();
  for (const entry of KNOWN_LAW_ALIASES) {
    if (entry.aliases.includes(trimmed)) {
      return entry.canonicalTitle;
    }
  }
  return trimmed;
};

const toHalfWidthDigits = (value: string): string =>
  value.replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

export const normalizeArticleNumber = (raw?: string | null): string | null => {
  if (!raw) return null;
  const half = toHalfWidthDigits(raw.trim());
  const match = half.match(/(\d+(?:の\d+)?)/);
  return match?.[1] ?? null;
};

const LAW_NAME_ALTERNATIVES = KNOWN_LAW_ALIASES.flatMap((entry) => entry.aliases)
  .toSorted((a, b) => b.length - a.length)
  .map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const ARTICLE_SUFFIX =
  "(?:第([0-9０-９]+(?:の[0-9０-９]+)?)条(?:第[0-9０-９]+項)?(?:第[0-9０-９]+号)?)?";

// Pass 1: Known laws & aliases (always matched cleanly without swallowing preceding hiragana)
const KNOWN_LAW_PATTERN = new RegExp(`(${LAW_NAME_ALTERNATIVES})${ARTICLE_SUFFIX}`, "g");

// Pass 2: Generic kanji/katakana law names not already covered by pass 1
const GENERIC_LAW_PATTERN = new RegExp(`([一-龥ァ-ヶ]{2,14}(?:法律|法))${ARTICLE_SUFFIX}`, "g");

const EXCLUDED_FALSE_POSITIVES = new Set([
  "方法",
  "司法",
  "立法",
  "違法",
  "適法",
  "合法",
  "手法",
  "文法",
  "無法",
  "憲法上",
  "法廷",
  "法的",
  "法制度",
  "法令",
  "法律",
  "現法",
  "旧法",
  "新法",
  "同法",
  "本法",
]);

export interface DetectedLawSpan {
  readonly start: number;
  readonly end: number;
  readonly mention: LawMention;
}

export const detectLawSpans = (
  text: string,
  extraMentions: ReadonlyArray<LawMention> = [],
): ReadonlyArray<DetectedLawSpan> => {
  const spans: Array<DetectedLawSpan> = [];

  const overlapsExisting = (start: number, end: number): boolean =>
    spans.some((span) => !(end <= span.start || start >= span.end));

  // Pass 1: Known laws & aliases
  for (const match of text.matchAll(KNOWN_LAW_PATTERN)) {
    const full = match[0];
    const rawLawName = match[1];
    const rawArticle = match[2];
    const start = match.index;
    if (start === undefined || !rawLawName) continue;
    const end = start + full.length;
    if (overlapsExisting(start, end)) continue;

    spans.push({
      start,
      end,
      mention: {
        label: full,
        lawTitle: normalizeLawTitle(rawLawName),
        articleNumber: normalizeArticleNumber(rawArticle),
      },
    });
  }

  // Pass 2: Generic law names
  for (const match of text.matchAll(GENERIC_LAW_PATTERN)) {
    const full = match[0];
    const rawLawName = match[1];
    const rawArticle = match[2];
    const start = match.index;
    if (start === undefined || !rawLawName) continue;
    if (EXCLUDED_FALSE_POSITIVES.has(rawLawName)) continue;
    if (rawLawName.length <= 2) continue;
    const end = start + full.length;
    if (overlapsExisting(start, end)) continue;

    spans.push({
      start,
      end,
      mention: {
        label: full,
        lawTitle: normalizeLawTitle(rawLawName),
        articleNumber: normalizeArticleNumber(rawArticle),
      },
    });
  }

  // Pass 3: Extra mentions explicitly supplied by AI
  for (const mention of extraMentions) {
    if (!mention.label) continue;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const idx = text.indexOf(mention.label, searchFrom);
      if (idx === -1) break;
      const end = idx + mention.label.length;
      if (!overlapsExisting(idx, end)) {
        spans.push({
          start: idx,
          end,
          mention: {
            label: mention.label,
            lawTitle: normalizeLawTitle(mention.lawTitle),
            articleNumber: normalizeArticleNumber(mention.articleNumber),
          },
        });
      }
      searchFrom = end;
    }
  }

  return spans.toSorted((a, b) => a.start - b.start);
};

export const extractLawMentionsFromText = (text: string): ReadonlyArray<LawMention> => {
  const seen = new Set<string>();
  const results: Array<LawMention> = [];
  for (const span of detectLawSpans(text)) {
    const key = `${span.mention.lawTitle}:${span.mention.articleNumber ?? ""}:${span.mention.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(span.mention);
  }
  return results;
};
