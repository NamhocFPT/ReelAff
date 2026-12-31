import { Suspense } from "react";

import { PageHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/PageState";
import { CharacterStudio } from "@/features/characters/CharacterStudio";

export default function CharactersPage() {
  return (
    <>
      <PageHeader
        title="Nhân vật & chuỗi"
        description="Lưu nhiều nhân vật gốc của kênh, chọn người dẫn mặc định và gom video thành chuỗi (kể chuyện liền mạch hoặc theo chủ đề) để các tập giữ cùng nhân vật, giọng và phong cách."
      />
      <Suspense fallback={<PageSkeleton cards={2} />}>
        <CharacterStudio />
      </Suspense>
    </>
  );
}
