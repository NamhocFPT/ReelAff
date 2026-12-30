import { PageHeader } from "@/components/ui/Card";
import { MusicLibraryPage } from "@/features/sound/SoundLibrary";

export const metadata = { title: "Nhạc nền · ReelAff" };

export default function MusicPage() {
  return (
    <>
      <PageHeader title="Nhạc nền" description="Nhạc nền dùng chung cho mọi video: nghe thử, đánh dấu, tạo danh sách riêng." />
      <MusicLibraryPage />
    </>
  );
}
