import { PageHeader } from "@/components/ui/Card";
import { ReferencesView } from "@/features/references/ReferencesView";

export const metadata = { title: "Học từ video mẫu — ReelAff" };

export default function ReferencesPage() {
  return (
    <>
      <PageHeader
        title="Học từ video mẫu"
        description="Dán link YouTube, tải video hoặc dán lời thoại: AI rút ra cấu trúc, nhịp độ, cách mở đầu và kêu gọi — rồi viết nội dung MỚI theo giọng Vẹt cho sản phẩm / chủ đề của bạn."
      />
      <ReferencesView />
    </>
  );
}
