import Link from "next/link";

import { PageHeader } from "@/components/ui/Card";
import { AutoView } from "@/features/auto/AutoView";
import { BatchView } from "@/features/auto/BatchView";

export default async function AutoPage({ searchParams }: { searchParams: Promise<{ product?: string; run?: string; tab?: string }> }) {
  const { product, run, tab } = await searchParams;
  const num = (v?: string) => (Number(v) > 0 ? Number(v) : undefined);
  const batch = tab === "batch";
  const tabCls = (on: boolean) => `rounded-full px-5 py-2 text-sm font-semibold ${on ? "bg-primary text-on-accent" : "bg-surface text-muted hover:text-text"}`;
  return (
    <>
      <PageHeader
        title="Tự động tạo video"
        description="Chọn sản phẩm hoặc chủ đề, AI lo ý tưởng, kịch bản, chia cảnh, giọng đọc, phụ đề và dựng video. Video dừng ở bước chờ bạn duyệt, không tự đăng."
      />
      <nav aria-label="Cách tạo" className="mb-6 flex gap-2">
        <Link href="/auto" aria-current={!batch ? "page" : undefined} className={tabCls(!batch)}>
          Một video
        </Link>
        <Link href="/auto?tab=batch" aria-current={batch ? "page" : undefined} className={tabCls(batch)}>
          Hàng loạt
        </Link>
      </nav>
      {batch ? <BatchView /> : <AutoView productId={num(product)} runId={num(run)} />}
    </>
  );
}
