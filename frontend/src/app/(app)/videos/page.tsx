import { PageHeader } from "@/components/ui/Card";
import { VideoLibrary } from "@/features/storyboard/VideoLibrary";

export default function VideosPage() {
  return (
    <>
      <PageHeader title="Video" description="Reels dựng bằng Remotion (template ReviewNhanh), chia theo từng cảnh" />
      <VideoLibrary />
    </>
  );
}
