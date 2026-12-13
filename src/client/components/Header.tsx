import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import RecourtLogo from "@/client/components/RecourtLogo";
import { healthQueryOptions } from "@/client/lib/queries";

export default function Header() {
  const health = useQuery(healthQueryOptions());

  return (
    <header className="sticky top-0 z-30 border-b border-[#e4eaf1] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-4 px-5">
        <div className="flex items-center gap-6">
          <Link to="/" search={{ view: "judges", topics: "", q: "" }} className="flex items-center">
            <RecourtLogo variant="header" className="h-5 fill-recourt-brandblue" />
          </Link>

          <nav aria-label="入口ナビゲーション" className="hidden items-center gap-5 sm:flex">
            <Link
              to="/"
              search={{ view: "judges", topics: "", q: "" }}
              className="text-xs font-medium text-[#4a597a] hover:text-recourt-brandblue"
            >
              裁判官から探す
            </Link>
            <Link
              to="/"
              search={{ view: "topics", topics: "", q: "" }}
              className="text-xs font-medium text-[#4a597a] hover:text-recourt-brandblue"
            >
              判決トピックから探す
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {health.data ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                health.data.mode === "mock"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
              title={`Model: ${health.data.model}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health.data.mode === "mock" ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              {health.data.mode === "mock" ? "MOCK MODE" : `LIVE · ${health.data.model}`}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
