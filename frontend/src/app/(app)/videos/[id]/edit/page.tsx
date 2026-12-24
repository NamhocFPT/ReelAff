import { notFound } from "next/navigation";

import { PageHeader } from "@/components/ui/Card";
import { EditorView } from "@/features/editor/EditorView";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return (
    <>
      <PageHeader title="Chỉnh sửa video" description="Xem trước, sửa chữ, nhãn dán, thứ tự cảnh và nhạc nền, rồi dựng lại riêng phần đã đổi." />
      <EditorView videoId={id} />
    </>
  );
}
