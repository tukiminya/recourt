import RecourtLogo from "@/client/components/RecourtLogo";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-[#e4eaf1] bg-[#f8fafe]">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-4 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <RecourtLogo variant="footer" className="h-6 fill-[#3b4768]" />
          <p className="mt-3 max-w-xl text-xs leading-[1.8] text-[#5c6a88]">
            再考裁は、裁判官の関与判例・個別意見と判決資料をたどり、議論を循環させるためのプラットフォームです。
            裁判官のスコア化・ランキング・投票先の推薦は行いません。
          </p>
        </div>
        <p className="text-xs text-[#73809e]">再考裁 | Web・VRChat 共通4ステップ循環モデル</p>
      </div>
    </footer>
  );
}
