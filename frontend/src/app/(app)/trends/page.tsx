import { PageHeader } from "@/components/ui/Card";
import { TrendsView } from "@/features/trends/TrendsView";

export const metadata = { title: "Xu hướng · ReelAff" };

export default function TrendsPage() {
  return (
    <>
      <PageHeader title="Xu hướng" description="Video YouTube đang hot ở Việt Nam (API chính thức, chỉ đọc). Phân tích video hay rồi xoay mới theo giọng Vẹt hoặc áp dụng cho sản phẩm của bạn." />
      <TrendsView />
    </>
  );
}
