import { Suspense } from "react";

import { PageHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/PageState";
import { CreateWizard } from "@/features/create/CreateWizard";

export default function CreatePage() {
  return (
    <>
      <PageHeader
        title="Tạo video"
        description="Một quy trình cho mọi cách tạo: từ sản phẩm, chủ đề tự do, video mẫu hay bản nháp — tự làm từng bước, tự động 1 bấm hoặc hàng loạt. Video luôn dừng ở Duyệt, không tự đăng."
      />
      <Suspense fallback={<PageSkeleton cards={2} />}>
        <CreateWizard />
      </Suspense>
    </>
  );
}
