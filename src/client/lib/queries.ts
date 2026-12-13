import { queryOptions } from "@tanstack/react-query";
import { runApi } from "@/client/lib/api-client";

export const healthQueryOptions = () =>
  queryOptions({
    queryKey: ["health"] as const,
    queryFn: () => runApi((client) => client.health.check()),
    staleTime: 60_000,
  });

export const judgesQueryOptions = () =>
  queryOptions({
    queryKey: ["judges"] as const,
    queryFn: () => runApi((client) => client.judges.list()),
  });

export const judgeDetailQueryOptions = (judgeId: string) =>
  queryOptions({
    queryKey: ["judges", judgeId] as const,
    queryFn: () => runApi((client) => client.judges.getById({ params: { judgeId } })),
  });

export const topicsQueryOptions = () =>
  queryOptions({
    queryKey: ["topics"] as const,
    queryFn: () => runApi((client) => client.cases.listTopics()),
  });

export const casesQueryOptions = (topics: ReadonlyArray<string>, q: string) =>
  queryOptions({
    queryKey: ["cases", [...topics].toSorted().join(","), q.trim()] as const,
    queryFn: () =>
      runApi((client) =>
        client.cases.list({
          query: {
            ...(topics.length > 0 ? { topics: topics.join(",") } : {}),
            ...(q.trim().length > 0 ? { q: q.trim() } : {}),
          },
        }),
      ),
  });

export const caseDetailQueryOptions = (caseId: string) =>
  queryOptions({
    queryKey: ["cases", "detail", caseId] as const,
    queryFn: () => runApi((client) => client.cases.getById({ params: { caseId } })),
  });

export const opinionPlotQueryOptions = (caseId: string, judgeId?: string, edition?: string) =>
  queryOptions({
    queryKey: ["opinions", "plot", caseId, judgeId ?? "all", edition ?? "all"] as const,
    queryFn: () =>
      runApi((client) =>
        client.opinions.getPlot({
          query: {
            caseId,
            ...(judgeId ? { judgeId } : {}),
            ...(edition ? { edition } : {}),
          },
        }),
      ),
  });

export const lawLookupQueryOptions = (lawTitle: string, article?: string | null) =>
  queryOptions({
    queryKey: ["laws", "lookup", lawTitle, article ?? ""] as const,
    queryFn: () =>
      runApi((client) =>
        client.laws.lookup({
          query: {
            lawTitle,
            ...(article ? { article } : {}),
          },
        }),
      ),
    staleTime: 10 * 60_000,
    retry: false,
  });
