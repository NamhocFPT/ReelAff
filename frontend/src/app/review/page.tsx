import { PageHeader } from "@/components/ui/Card";
import { ReviewQueue } from "@/features/review/ReviewQueue";
import { api } from "@/lib/api";

export default async function ReviewPage() {
  const videos = await api.videos();
  return (
    <>
      <PageHeader
        title="Hàng chờ duyệt"
        description="Xem lại từng video trước khi cho phép đăng. Không duyệt = không đăng."
      />
      <ReviewQueue initial={videos} />
    </>
  );
}
