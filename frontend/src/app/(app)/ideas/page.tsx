import { Suspense } from "react";

import { PageHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/PageState";
import { IdeasView } from "@/features/ideas/IdeasView";

export default function IdeasPage() {
  return (
    <>
      <PageHeader title="Ý tưởng" description="Vẹt lên ý tưởng theo hồ sơ kênh, viết kịch bản rồi chia cảnh" />
      <Suspense fallback={<PageSkeleton />}>
        <IdeasView />
      </Suspense>
    </>
  );
}
