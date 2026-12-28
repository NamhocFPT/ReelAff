import { PageHeader } from "@/components/ui/Card";
import { AutopilotView } from "@/features/autopilot/AutopilotView";

export default function AutopilotPage() {
  return (
    <>
      <PageHeader
        title="Lái tự động"
        description="Tự lên lịch nội dung tuần, tự tạo video tới bước Chờ duyệt. Bạn chỉ cần duyệt, hệ thống đăng đúng giờ."
      />
      <AutopilotView />
    </>
  );
}
