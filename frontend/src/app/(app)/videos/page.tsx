import { PageHeader } from "@/components/ui/Card";
import { TABS, type LibraryTab } from "@/features/videos/filters";
import { VideoLibrary } from "@/features/videos/VideoLibrary";

export default async function VideosPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initial = TABS.some((t) => t.key === tab) ? (tab as LibraryTab) : "all";
  return (
    <>
      <PageHeader
        title="Kho video"
        description="Mọi video ở một chỗ: bản nháp, đang dựng, chờ duyệt, đã lên lịch, đã đăng. Bấm “Mở tiến trình” để làm tiếp bước còn dở."
      />
      <VideoLibrary initialTab={initial} />
    </>
  );
}
