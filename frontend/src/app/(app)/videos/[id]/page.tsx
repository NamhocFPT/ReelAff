import { notFound } from "next/navigation";

import { PageHeader } from "@/components/ui/Card";
import { StoryboardView } from "@/features/storyboard/StoryboardView";

export default async function StoryboardPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return (
    <>
      <PageHeader title="Phân cảnh" description="Duyệt từng cảnh, tạo giọng đọc và ảnh xem trước, thử lại riêng cảnh lỗi." />
      <StoryboardView videoId={id} />
    </>
  );
}
