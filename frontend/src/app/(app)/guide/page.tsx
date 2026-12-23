import { PageHeader } from "@/components/ui/Card";
import { GuideView } from "@/features/guide/GuideView";

export default function GuidePage() {
  return (
    <>
      <PageHeader title="Hướng dẫn sử dụng" description="Việc bạn cần chọn / chỉnh tay và việc hệ thống tự làm, từ ý tưởng tới khi Reel lên Fanpage." />
      <GuideView />
    </>
  );
}
