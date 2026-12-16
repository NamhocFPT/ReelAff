import { PageHeader } from "@/components/ui/Card";
import { ReviewQueue } from "@/features/review/ReviewQueue";

export default function ReviewPage() {
  return (
    <>
      <PageHeader
        title="Hàng chờ duyệt"
        description="Xem lại từng video trước khi cho phép đăng. Không duyệt = không đăng."
      />
      <ReviewQueue />
    </>
  );
}
