import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import CaseLoopWorkspace from "@/client/features/reading/CaseLoopWorkspace";
import { trackLandingOnce } from "@/client/lib/metrics";
import { caseDetailQueryOptions } from "@/client/lib/queries";

interface CasePageSearch {
  topics: string;
  judgeId: string | undefined;
}

export const Route = createFileRoute("/cases/$caseId")({
  validateSearch: (search: Record<string, unknown>): CasePageSearch => ({
    topics: typeof search.topics === "string" ? search.topics.slice(0, 600) : "",
    judgeId:
      typeof search.judgeId === "string" && search.judgeId.length > 0 && search.judgeId.length <= 80
        ? search.judgeId
        : undefined,
  }),
  component: CaseDetailPage,
});

function CaseDetailPage() {
  const { caseId } = Route.useParams();
  const { judgeId } = Route.useSearch();

  useEffect(() => {
    trackLandingOnce({ caseId, ...(judgeId ? { judgeId } : {}) });
  }, [caseId, judgeId]);

  const query = useQuery(caseDetailQueryOptions(caseId));

  if (query.isPending) {
    return (
      <main className="mx-auto max-w-[1160px] px-5 py-10">
        <div className="h-96 animate-pulse rounded-2xl bg-[#f4f7ff]" />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="mx-auto max-w-[1160px] px-5 py-20 text-center">
        <h1 className="text-xl font-bold text-[#18233d]">この判例の資料が見つかりませんでした。</h1>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-recourt-brandblue underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          裁判官から探すへ戻る
        </Link>
      </main>
    );
  }

  return (
    <main className="bg-[#f7f9ff] px-5 py-8">
      <div className="mx-auto max-w-[1160px] space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4a597a] hover:text-recourt-brandblue"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          裁判官から探すへ戻る
        </Link>

        <CaseLoopWorkspace key={query.data.id} courtCase={query.data} focusJudgeId={judgeId} />
      </div>
    </main>
  );
}
