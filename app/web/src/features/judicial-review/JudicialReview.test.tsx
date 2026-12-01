// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reviewCatalog } from "@recourt/api/review-catalog";
import { reviewReasons } from "@recourt/types";
import JudgeExplorer from "./JudgeExplorer";
import { CaseDossier } from "./JudgeReadingExperience";
import ReflectionWorkspace from "./ReflectionWorkspace";
import { fetchReviewReasons, shareReviewReasons } from "./api-client";

vi.mock("./api-client", () => ({ fetchReviewReasons: vi.fn(), shareReviewReasons: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
    search,
  }: {
    children: React.ReactNode;
    params?: { id: string };
    search?: Record<string, string>;
  }) => <a href={`/judges/${params?.id ?? ""}?${new URLSearchParams(search)}`}>{children}</a>,
}));
const judge = reviewCatalog.judges[0];
const courtCase = reviewCatalog.cases[0];
beforeEach(() => {
  vi.mocked(fetchReviewReasons).mockResolvedValue({
    total: 0,
    reasons: reviewReasons.map(({ id }) => ({ id, count: 0 })),
  });
  vi.mocked(shareReviewReasons).mockResolvedValue();
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mountReflection() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ReflectionWorkspace catalog={reviewCatalog} judge={judge} courtCase={courtCase} />
    </QueryClientProvider>,
  );
}

describe("judge-first reading", () => {
  it("searches and resets the directory, and links a selected topic to the matching versioned case", () => {
    render(<JudgeExplorer />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "宇賀" } });
    expect(screen.getAllByRole("link", { name: "判断をたどる" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "結婚と家族" }));
    const href = screen.getByRole("link", { name: "判断をたどる" }).getAttribute("href")!;
    expect(href).toContain("married-surnames-2021");
    expect(href).toContain(reviewCatalog.version);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "掲載されていない人" } });
    expect(screen.getByText("一致する裁判官の資料はありません。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "条件をリセット" }));
    expect(screen.getAllByRole("link", { name: "判断をたどる" })).toHaveLength(3);
  });
  it("distinguishes a dissent from disagreement with the unconstitutionality ruling and links its source", () => {
    render(<CaseDossier catalog={reviewCatalog} judge={judge} courtCase={courtCase} />);
    const opinion = screen.getByRole("article", { name: `${judge.name}の反対意見` });
    expect(within(opinion).getByText(/違憲判断には賛同/)).toBeTruthy();
    expect(
      within(opinion)
        .getByRole("link", { name: /原文で確かめる/ })
        .getAttribute("href"),
    ).toBe(`${courtCase.pdfUrl}#page=31`);
    expect(shareReviewReasons).not.toHaveBeenCalled();
  });
  it("keeps an opinion that agrees with the outcome separate from a dissent", () => {
    const marriage = reviewCatalog.cases.find((item) => item.id === "married-surnames-2021")!;
    render(<CaseDossier catalog={reviewCatalog} judge={judge} courtCase={marriage} />);
    const opinion = screen.getByRole("article", { name: "三浦 守の意見（結論に賛同）" });
    expect(within(opinion).getByText(/違憲と考えつつ/)).toBeTruthy();
  });
});

describe("anonymous reflections", () => {
  it("updates the server-backed distribution only after an explicit submission", async () => {
    const view = mountReflection();
    await screen.findByText(/0件の投稿/);
    const rights = screen.getByRole<HTMLInputElement>("checkbox", { name: "権利や自由の保障" });
    const submit = screen.getByRole<HTMLButtonElement>("button", { name: "回答を匿名で送信" });
    expect(submit.disabled).toBe(true);
    fireEvent.click(rights);
    expect(submit.disabled).toBe(false);
    expect(shareReviewReasons).not.toHaveBeenCalled();
    expect(screen.getByText(/0件の投稿/)).toBeTruthy();

    vi.mocked(fetchReviewReasons).mockResolvedValue({
      total: 1,
      reasons: reviewReasons.map(({ id }) => ({ id, count: Number(id === "rights") })),
    });
    fireEvent.click(submit);
    await screen.findByText("回答を送信しました。");
    expect(await screen.findByText(/1件の投稿/)).toBeTruthy();
    expect(shareReviewReasons).toHaveBeenCalledTimes(1);

    view.unmount();
    mountReflection();
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "権利や自由の保障" }).checked,
    ).toBe(false);
    expect(await screen.findByText(/1件の投稿/)).toBeTruthy();
    expect(shareReviewReasons).toHaveBeenCalledTimes(1);
  });

  it("uploads only selected reasons and reuses the submission ID after a lost response", async () => {
    vi.mocked(shareReviewReasons).mockRejectedValueOnce(new Error("通信が途切れました。"));
    mountReflection();
    fireEvent.click(screen.getByRole("checkbox", { name: "権利や自由の保障" }));
    fireEvent.click(screen.getByRole("button", { name: "回答を匿名で送信" }));
    await screen.findByText("通信が途切れました。");
    expect(
      screen.getByRole<HTMLFieldSetElement>("group", { name: "重視した論点を選ぶ" }).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "同じ論点をもう一度送信" }));
    await screen.findByText("回答を送信しました。");
    const calls = vi.mocked(shareReviewReasons).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[0]).toEqual([
      judge.id,
      {
        requestId: expect.any(String),
        reasons: ["rights"],
        caseId: courtCase.id,
        catalogVersion: reviewCatalog.version,
      },
    ]);
  });

  it("reports an unavailable distribution without presenting it as zero submissions", async () => {
    vi.mocked(fetchReviewReasons).mockRejectedValue(new Error("集計を取得できませんでした。"));
    mountReflection();
    expect(await screen.findByText("集計を取得できませんでした。")).toBeTruthy();
    expect(screen.queryByText(/0件の投稿/)).toBeNull();
    expect(screen.getByRole("checkbox", { name: "権利や自由の保障" })).toBeTruthy();
  });
});
