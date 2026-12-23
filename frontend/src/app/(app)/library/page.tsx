import { PageHeader } from "@/components/ui/Card";
import { SceneLibrary } from "@/features/library/SceneLibrary";

export const metadata = { title: "Thư viện cảnh · ReelAff" };

export default function LibraryPage() {
  return (
    <>
      <PageHeader title="Thư viện cảnh" description="Mẫu cảnh Remotion + linh vật vẹt dùng xuyên suốt các video" />
      <SceneLibrary />
    </>
  );
}
