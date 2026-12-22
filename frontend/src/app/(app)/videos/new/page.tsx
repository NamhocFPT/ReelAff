import { PageHeader } from "@/components/ui/Card";
import { CreateVideoForm } from "@/features/storyboard/CreateVideoForm";

export default async function NewVideoPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const id = Number(product);
  return (
    <>
      <PageHeader title="Tạo video" description="Viết kịch bản, hệ thống tự chia thành từng cảnh để bạn duyệt trước khi tạo." />
      <CreateVideoForm productId={Number.isFinite(id) && id > 0 ? id : undefined} />
    </>
  );
}
