import { PageHeader } from "@/components/ui/Card";
import { FreeVideoForm } from "@/features/freeform/FreeVideoForm";

export default function FreeVideoPage() {
  return (
    <>
      <PageHeader
        title="Tạo video tự do"
        description="Không cần sản phẩm: chọn chủ đề, bối cảnh và nhân vật, Vẹt lên ý tưởng và viết kịch bản cho Fanpage."
      />
      <FreeVideoForm />
    </>
  );
}
