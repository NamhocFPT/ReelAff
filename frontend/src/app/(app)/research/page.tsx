import { PageHeader } from "@/components/ui/Card";
import { ResearchView } from "@/features/research/ResearchView";

export const metadata = { title: "Nghiên cứu · ReelAff" };

export default function ResearchPage() {
  return (
    <>
      <PageHeader title="Nghiên cứu YouTube" description="Tìm video nhiều view, quét ngách tìm kênh nhỏ nổi bật, phân tích và so sánh kênh, đo từ khoá, đọc bình luận và chấm điểm kịch bản. Mọi kết quả lưu vào Lịch sử." />
      <ResearchView />
    </>
  );
}
