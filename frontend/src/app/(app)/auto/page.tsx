import { PageHeader } from "@/components/ui/Card";
import { AutoView } from "@/features/auto/AutoView";

export default async function AutoPage({ searchParams }: { searchParams: Promise<{ product?: string; run?: string }> }) {
  const { product, run } = await searchParams;
  const num = (v?: string) => (Number(v) > 0 ? Number(v) : undefined);
  return (
    <>
      <PageHeader
        title="Tự động tạo video"
        description="Chọn sản phẩm hoặc chủ đề, AI lo ý tưởng, kịch bản, chia cảnh, giọng đọc, phụ đề và dựng video. Video dừng ở bước chờ bạn duyệt, không tự đăng."
      />
      <AutoView productId={num(product)} runId={num(run)} />
    </>
  );
}
