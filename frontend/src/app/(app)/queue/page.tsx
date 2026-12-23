import { PageHeader } from "@/components/ui/Card";
import { QueueView } from "@/features/queue/QueueView";

export default async function QueuePage({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  const { video } = await searchParams;
  const id = Number(video);
  return (
    <>
      <PageHeader
        title="Hàng đợi đăng"
        description="Duyệt video, chọn giờ đăng (giờ Việt Nam), kiểm tra caption và bình luận đầu tiên. Tới giờ hệ thống tự đăng lên Fanpage."
      />
      <QueueView focus={Number.isFinite(id) && id > 0 ? id : undefined} />
    </>
  );
}
