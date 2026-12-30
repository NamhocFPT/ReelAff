import { PageHeader } from "@/components/ui/Card";
import { VoiceLibrary } from "@/features/sound/SoundLibrary";

export const metadata = { title: "Giọng đọc · ReelAff" };

export default function VoicesPage() {
  return (
    <>
      <PageHeader title="Giọng đọc" description="Các giọng đọc có sẵn (VieNeu): nghe thử và đặt giọng mặc định. Giọng cho từng nhân vật chọn ở Nhân vật." />
      <VoiceLibrary />
    </>
  );
}
