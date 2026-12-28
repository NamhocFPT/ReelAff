import { PageHeader } from "@/components/ui/Card";
import { StudioView } from "@/features/studio/StudioView";

export const metadata = { title: "Xưởng sản xuất · ReelAff" };

export default function StudioPage() {
  return (
    <>
      <PageHeader title="Xưởng sản xuất" description="Cả chu trình trên một bảng: ý tưởng → viết → dựng → duyệt → lên lịch → đăng. Chọn nhiều video để duyệt, xếp lịch, lưu trữ hoặc xoá cùng lúc." />
      <StudioView />
    </>
  );
}
